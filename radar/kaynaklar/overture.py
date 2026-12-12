"""Overture Maps (ücretsiz, açık veri) okuyucu.

Overture verisi Amazon S3'te GeoParquet dosyaları olarak, mekânsal olarak sıralı yayımlanır.
Dosyaların sonundaki istatistiklerden (satır grubu başına bbox) sadece aranan bölgeye düşen
satır grupları HTTP Range istekleriyle indirilir; 12 GB'lık veri setinden birkaç MB okunur.

Lisans: Overture Places CDLA-Permissive-2.0 (bazı kaynaklar ODbL). Çıktılarda atıf verilir.
"""
from __future__ import annotations

import json
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable, Iterable, Optional
from urllib.parse import quote

import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.parquet as pq

from ..model import Alan, Isletme
from .http import HttpParcaDosyasi, onbellek_klasoru, oturum

KOK_URL = "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/"
ATIF = "© Overture Maps Foundation (CDLA-Permissive-2.0; içerdiği OpenStreetMap verisi © OSM katkıcıları, ODbL)"

Kutu = tuple[float, float, float, float]  # (min_lon, min_lat, max_lon, max_lat)


def s3_listele(onek: str, ayrac: str | None = None) -> tuple[list[tuple[str, int]], list[str]]:
    anahtarlar: list[tuple[str, int]] = []
    onekler: list[str] = []
    devam = None
    while True:
        params = {"list-type": "2", "prefix": onek}
        if ayrac:
            params["delimiter"] = ayrac
        if devam:
            params["continuation-token"] = devam
        r = oturum().get(KOK_URL, params=params, timeout=60)
        r.raise_for_status()
        x = r.text
        for blok in re.findall(r"<Contents>(.*?)</Contents>", x, re.S):
            k = re.search(r"<Key>(.*?)</Key>", blok)
            b = re.search(r"<Size>(\d+)</Size>", blok)
            if k and b:
                anahtarlar.append((k.group(1), int(b.group(1))))
        onekler += re.findall(r"<CommonPrefixes>\s*<Prefix>(.*?)</Prefix>", x, re.S)
        m = re.search(r"<NextContinuationToken>(.*?)</NextContinuationToken>", x)
        if "<IsTruncated>true</IsTruncated>" in x and m:
            devam = m.group(1)
        else:
            return anahtarlar, onekler


def son_surum() -> str:
    _, onekler = s3_listele("release/", "/")
    surumler = sorted(o.split("/")[1] for o in onekler if re.fullmatch(r"release/\d{4}-\d{2}-\d{2}\.\d+/", o))
    if not surumler:
        raise RuntimeError("Overture sürüm listesi alınamadı.")
    return surumler[-1]


def _kesisir(a: Kutu, b: Kutu) -> bool:
    return a[0] <= b[2] and a[2] >= b[0] and a[1] <= b[3] and a[3] >= b[1]


class Tema:
    """Bir Overture tema/tipi (ör. places/place) için dosya listesi, satır grubu dizini ve okuma."""

    def __init__(self, surum: str, tema: str, tip: str, onbellek: Path, log: Callable[[str], None]):
        self.surum, self.tema, self.tip, self.log = surum, tema, tip, log
        self.klasor = onbellek / "overture" / surum / f"{tema}-{tip}"
        (self.klasor / "meta").mkdir(parents=True, exist_ok=True)
        self._dizin: Optional[list[dict[str, Any]]] = None
        self._kilit = threading.Lock()
        self.indirilen = 0

    def url(self, anahtar: str) -> str:
        return KOK_URL + quote(anahtar)

    def dosyalar(self) -> list[tuple[str, int]]:
        yol = self.klasor / "dosyalar.json"
        if yol.is_file():
            return [tuple(x) for x in json.loads(yol.read_text(encoding="utf-8"))]  # type: ignore[misc]
        anahtarlar, _ = s3_listele(f"release/{self.surum}/theme={self.tema}/type={self.tip}/")
        anahtarlar = [(k, b) for k, b in anahtarlar if k.endswith(".parquet") or "part-" in k]
        if not anahtarlar:
            raise RuntimeError(f"Overture {self.tema}/{self.tip} dosyaları bulunamadı ({self.surum}).")
        yol.write_text(json.dumps(anahtarlar), encoding="utf-8")
        return anahtarlar

    def meta(self, anahtar: str, boyut: int) -> pq.FileMetaData:
        yol = self.klasor / "meta" / (Path(anahtar).name + ".meta")
        if yol.is_file():
            try:
                return pq.read_metadata(yol)
            except Exception:  # bozuk önbellek
                yol.unlink(missing_ok=True)
        f = HttpParcaDosyasi(self.url(anahtar), boyut)
        md = pq.ParquetFile(f).metadata
        self.indirilen += f.indirilen
        gecici = yol.with_suffix(".tmp")
        md.write_metadata_file(str(gecici))
        gecici.replace(yol)
        return md

    def dizin(self) -> list[dict[str, Any]]:
        """Her dosyanın satır gruplarının kapsadığı kutular (ilk kullanımda oluşturulur, önbelleğe yazılır)."""
        if self._dizin is not None:
            return self._dizin
        yol = self.klasor / "dizin.json"
        if yol.is_file():
            self._dizin = json.loads(yol.read_text(encoding="utf-8"))
            return self._dizin
        dosyalar = self.dosyalar()
        toplam = sum(b for _, b in dosyalar)
        self.log(f"Overture {self.tema} dizini hazırlanıyor ({len(dosyalar)} dosya, "
                 f"{toplam / 1e9:.1f} GB veri setinin sadece özet kısımları okunuyor; bu işlem bir kez yapılır)...")

        def isle(kb: tuple[str, int]) -> dict[str, Any]:
            anahtar, boyut = kb
            md = self.meta(anahtar, boyut)
            return {"anahtar": anahtar, "boyut": boyut, "gruplar": _grup_kutulari(md)}

        with ThreadPoolExecutor(max_workers=8) as havuz:
            self._dizin = list(havuz.map(isle, dosyalar))
        yol.write_text(json.dumps(self._dizin), encoding="utf-8")
        return self._dizin

    def kesisen_gruplar(self, kutu: Kutu) -> list[tuple[str, int, int, int]]:
        sonuc = []
        for d in self.dizin():
            for i, x0, x1, y0, y1, n in d["gruplar"]:
                if _kesisir((x0, y0, x1, y1), kutu):
                    sonuc.append((d["anahtar"], d["boyut"], i, n))
        return sonuc

    def grup_tablosu(self, anahtar: str, boyut: int, i: int, sutunlar: Iterable[str]) -> pa.Table:
        """Bir satır grubunun tamamını (kutuya süzmeden) okur."""
        md = self.meta(anahtar, boyut)
        mevcut = set(md.schema.to_arrow_schema().names)
        f = HttpParcaDosyasi(self.url(anahtar), boyut)
        pf = pq.ParquetFile(f, metadata=md, pre_buffer=True)
        tablo = pf.read_row_group(i, columns=[s for s in sutunlar if s in mevcut])
        with self._kilit:
            self.indirilen += f.indirilen
        return tablo

    def oku(self, kutu: Kutu, sutunlar: Iterable[str], filtre: Callable[[pa.Table], pa.Table] | None = None,
            is_parcacigi: int = 8, ilerleme: Callable[[int, int], None] | None = None) -> list[dict[str, Any]]:
        """Kutuyla kesişen satırları (sözlük listesi olarak) döndürür."""
        gruplar = self.kesisen_gruplar(kutu)
        if not gruplar:
            return []
        istenen = list(dict.fromkeys(list(sutunlar) + ["bbox"]))
        bitti = 0

        def isle(g: tuple[str, int, int, int]) -> list[dict[str, Any]]:
            nonlocal bitti
            anahtar, boyut, i, _ = g
            tablo = _kutuya_sus(self.grup_tablosu(anahtar, boyut, i, istenen), kutu)
            if filtre is not None and tablo.num_rows:
                tablo = filtre(tablo)
            satirlar = tablo.to_pylist()
            with self._kilit:
                bitti += 1
                if ilerleme:
                    ilerleme(bitti, len(gruplar))
            return satirlar

        sonuc: list[dict[str, Any]] = []
        with ThreadPoolExecutor(max_workers=is_parcacigi) as havuz:
            for satirlar in havuz.map(isle, gruplar):
                sonuc.extend(satirlar)
        return sonuc


def _grup_kutulari(md: pq.FileMetaData) -> list[list[float]]:
    yollar = {}
    if md.num_row_groups:
        rg = md.row_group(0)
        for j in range(rg.num_columns):
            yollar[rg.column(j).path_in_schema] = j
    gerekli = ["bbox.xmin", "bbox.xmax", "bbox.ymin", "bbox.ymax"]
    sonuc = []
    for i in range(md.num_row_groups):
        rg = md.row_group(i)
        try:
            ist = {k: rg.column(yollar[k]).statistics for k in gerekli}
            if any(s is None or not s.has_min_max for s in ist.values()):
                raise KeyError
            sonuc.append([i, float(ist["bbox.xmin"].min), float(ist["bbox.xmax"].max),
                          float(ist["bbox.ymin"].min), float(ist["bbox.ymax"].max), rg.num_rows])
        except KeyError:  # istatistik yoksa grubu her sorguda oku
            sonuc.append([i, -180.0, 180.0, -90.0, 90.0, rg.num_rows])
    return sonuc


def _kutuya_sus(tablo: pa.Table, kutu: Kutu) -> pa.Table:
    if not tablo.num_rows or "bbox" not in tablo.column_names:
        return tablo
    b = tablo.column("bbox")
    alan = lambda ad: pc.struct_field(b, ad)  # noqa: E731
    maske = pc.and_(
        pc.and_(pc.greater_equal(alan("xmax"), kutu[0]), pc.less_equal(alan("xmin"), kutu[2])),
        pc.and_(pc.greater_equal(alan("ymax"), kutu[1]), pc.less_equal(alan("ymin"), kutu[3])),
    )
    return tablo.filter(pc.fill_null(maske, False))


class Overture:
    def __init__(self, onbellek: str | Path | None = None, surum: str | None = None,
                 log: Callable[[str], None] = lambda m: None):
        self.onbellek = onbellek_klasoru(onbellek)
        self._surum = surum
        self.log = log
        self._temalar: dict[tuple[str, str], Tema] = {}

    @property
    def surum(self) -> str:
        if not self._surum:
            self._surum = son_surum()
        return self._surum

    def tema(self, tema: str, tip: str) -> Tema:
        anahtar = (tema, tip)
        if anahtar not in self._temalar:
            self._temalar[anahtar] = Tema(self.surum, tema, tip, self.onbellek, self.log)
        return self._temalar[anahtar]


# ---------------------------------------------------------------------------
# Places -> Isletme
# ---------------------------------------------------------------------------

YER_SUTUNLARI = ["id", "names", "confidence", "websites", "emails", "socials", "phones", "brand",
                 "addresses", "sources", "operating_status", "basic_category", "taxonomy", "categories"]

_DURUM = {"open": "acik", "permanently_closed": "kalici_kapali", "temporarily_closed": "gecici_kapali",
          "closed": "kalici_kapali"}


def _al(d: Any, *yol: str) -> Any:
    for k in yol:
        if not isinstance(d, dict):
            return None
        d = d.get(k)
    return d


def _liste(x: Any) -> list[str]:
    if not x:
        return []
    if isinstance(x, (list, tuple)):
        return [str(v) for v in x if v]
    return [str(x)]


def satirdan_isletme(s: dict[str, Any]) -> Optional[Isletme]:
    ad = " ".join(str(_al(s, "names", "primary") or "").split())
    b = s.get("bbox") or {}
    if not ad or b.get("xmin") is None:
        return None
    lon = (float(b["xmin"]) + float(b["xmax"])) / 2
    lat = (float(b["ymin"]) + float(b["ymax"])) / 2

    kategoriler: list[str] = []
    ust = ""
    tax = s.get("taxonomy")
    if isinstance(tax, dict) and tax.get("primary"):
        hiy = _liste(tax.get("hierarchy"))
        kategoriler = [tax["primary"]] + _liste(tax.get("alternates")) + list(reversed(hiy[:-1]))
        ust = hiy[0] if hiy else ""
    elif isinstance(s.get("categories"), dict) and s["categories"].get("primary"):
        kategoriler = [s["categories"]["primary"]] + _liste(s["categories"].get("alternate"))
    if s.get("basic_category"):
        kategoriler.append(str(s["basic_category"]))
    kategoriler = list(dict.fromkeys(k for k in kategoriler if k))

    adres = semt = ilce = il = posta = ""
    adresler = s.get("addresses") or []
    if adresler:
        a = adresler[0] or {}
        sokak = (a.get("freeform") or "").strip()
        ilce = (a.get("locality") or "").strip()
        il = (a.get("region") or "").strip()
        if re.fullmatch(r"\d+|TR-\d+", il or ""):
            il = ""
        posta = (a.get("postcode") or "").strip()
        adres = ", ".join(x for x in (sokak, posta and f"{posta} {ilce}".strip() or ilce, il) if x)

    marka = (_al(s, "brand", "names", "primary") or _al(s, "brand", "wikidata") or "").strip()
    kaynaklar = list(dict.fromkeys(str(_al(k, "dataset") or "") for k in (s.get("sources") or []) if k))
    guven = s.get("confidence")
    return Isletme(
        kaynak="overture",
        kaynak_id=str(s.get("id") or ""),
        ad=ad,
        lat=lat,
        lon=lon,
        kategoriler=kategoriler,
        kategori_etiketi=(kategoriler[0].replace("_", " ") if kategoriler else ""),
        ust_kategori=ust,
        adres=adres,
        semt=semt,
        ilce=ilce,
        il=il,
        posta_kodu=posta,
        telefonlar_ham=_liste(s.get("phones")),
        e_postalar=_liste(s.get("emails")),
        web_adresleri=_liste(s.get("websites")),
        sosyal_adresler=_liste(s.get("socials")),
        harita_linki=f"https://www.google.com/maps/search/?api=1&query={lat:.6f}%2C{lon:.6f}",
        guven=float(guven) if guven is not None else None,
        durum=_DURUM.get(str(s.get("operating_status") or "").lower(), ""),
        marka=marka,
        kaynaklar=["overture"] + [f"overture:{k}" for k in kaynaklar if k],
    )


def isletmeleri_getir(ov: Overture, alan: Alan, ilerleme: Callable[[int, int], None] | None = None) -> list[Isletme]:
    tema = ov.tema("places", "place")
    satirlar = tema.oku(alan.bbox, YER_SUTUNLARI, ilerleme=ilerleme)
    sonuc = []
    for s in satirlar:
        isl = satirdan_isletme(s)
        if isl and alan.icinde_mi(isl.lon, isl.lat):
            sonuc.append(isl)
    return sonuc
