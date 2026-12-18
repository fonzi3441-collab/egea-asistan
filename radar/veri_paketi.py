"""Web uygulaması için Türkiye geneli veri paketi.

GitHub Actions'ta çalışır: Overture'daki tüm Türkiye işletmelerini, komut satırı aracının kullandığı aynı
adımlardan (sektör, eleme, birleştirme, puan) geçirip ilçe başına küçük JSON dosyalarına yazar. Web
uygulaması yalnızca seçilen ilçenin dosyasını indirir.

Bu modül shapely ve numpy gerektirir (requirements-veri.txt); komut satırı aracı bunlara bağımlı değildir.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import multiprocessing
import re
import shutil
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Callable, Optional, Sequence

from .ayarlar import KOK
from .birlestir import birlestir
from .geometri import poligon_bbox
from .kaynaklar.overture import YER_SUTUNLARI, Overture, satirdan_isletme
from .konum import TR_KUTU, BolgeDizini, bolge_poligonu, kisa_ad
from .metin import sade, slug
from .model import Isletme
from .sektor import Bilgi, haric_nedeni, ortak_site_zincirleri, sektor_belirle
from .skor import skor_hesapla
from .tarama import _hazirla, kontrolsuz_site
from .web import _DIZINLER

Log = Callable[[str], None]

# (ad, üst bölge adı, shapely geometrisi, kara mı)
Sinir = tuple[str, str, Any, bool]

_RESMI_MAHALLE = re.compile(r"\bmah(allesi|\.)?$", re.I)
_MAHALLE_TURLERI = ("neighborhood", "macrohood")
_SINIR_TURLERI = ("region", "county", "neighborhood", "macrohood", "locality")


class _Katman:
    """Bir seviyenin poligonları; her nokta için öncelik anahtarına göre en iyi poligon."""

    def __init__(self, sinirlar: Sequence[Sinir], oncelik: Callable[[Sinir], tuple[int, float]]):
        import numpy as np
        import shapely

        self.sinirlar = list(sinirlar)
        self.agac = shapely.STRtree([s[2] for s in self.sinirlar]) if self.sinirlar else None
        anahtarlar = [oncelik(s) for s in self.sinirlar]
        self.birinci = np.array([a[0] for a in anahtarlar], dtype=np.int64)
        self.ikinci = np.array([a[1] for a in anahtarlar], dtype=float)

    def en_iyi(self, noktalar: Any) -> Any:
        """Her nokta için en iyi poligonun sırası; poligona düşmeyen nokta -1."""
        import numpy as np

        sonuc = np.full(len(noktalar), -1, dtype=np.int64)
        if self.agac is None or not len(noktalar):
            return sonuc
        ni, pi = self.agac.query(noktalar, predicate="intersects")
        if not len(ni):
            return sonuc
        sira = np.lexsort((self.ikinci[pi], self.birinci[pi], ni))
        ni, pi = ni[sira], pi[sira]
        tekil, ilk = np.unique(ni, return_index=True)
        sonuc[tekil] = pi[ilk]
        return sonuc


def _alan(s: Sinir) -> float:
    return float(s[2].area)


class SinirAtayici:
    """Noktaların bulunduğu il, ilçe ve mahalleyi (Overture sınırlarıyla) toplu olarak bulur.

    Mahalle tercihi komut satırındaki SemtBulucu ile aynıdır: önce adı "... Mahallesi" olan, sonra en küçük
    alan. Mahalle sınırı yoksa köy/belde sınırı, o da yoksa 1,5 km içindeki en yakın mahalle merkezi kullanılır.
    """

    def __init__(self, iller: Sequence[Sinir], ilceler: Sequence[Sinir], mahalleler: Sequence[Sinir],
                 koyler: Sequence[Sinir], dizin: Any = None):
        kara_once = lambda s: (0 if s[3] else 1, _alan(s))  # noqa: E731
        self.iller = _Katman(iller, kara_once)
        self.ilceler = _Katman(ilceler, kara_once)
        self.mahalleler = _Katman(
            mahalleler, lambda s: (0 if _RESMI_MAHALLE.search(s[0].strip()) else 1, _alan(s)))
        self.koyler = _Katman(koyler, kara_once)
        self.dizin = dizin
        self.istatistik = {"poligon": 0, "koy": 0, "en_yakin": 0, "yok": 0, "ilce_yok": 0}

    def ata(self, lon: Any, lat: Any) -> list[tuple[str, str, str]]:
        """Her nokta için (il, ilçe, mahalle); bulunamayan alan boş metin. İlçesi yoksa üçü de boş."""
        import shapely

        noktalar = shapely.points(lon, lat)
        ilce_i = self.ilceler.en_iyi(noktalar)
        il_i = self.iller.en_iyi(noktalar)
        mah_i = self.mahalleler.en_iyi(noktalar)
        koy_i = self.koyler.en_iyi(noktalar)
        sonuc: list[tuple[str, str, str]] = []
        for n in range(len(noktalar)):
            if ilce_i[n] < 0:
                self.istatistik["ilce_yok"] += 1
                sonuc.append(("", "", ""))
                continue
            ilce_ad, il_ad = self.ilceler.sinirlar[ilce_i[n]][:2]
            if not il_ad and il_i[n] >= 0:
                il_ad = self.iller.sinirlar[il_i[n]][0]
            mahalle = ""
            if mah_i[n] >= 0:
                mahalle = kisa_ad(self.mahalleler.sinirlar[mah_i[n]][0])
                self.istatistik["poligon"] += 1
            elif koy_i[n] >= 0:
                mahalle = kisa_ad(self.koyler.sinirlar[koy_i[n]][0])
                self.istatistik["koy"] += 1
            elif self.dizin is not None:
                k = self.dizin.en_yakin(float(lat[n]), float(lon[n]), 1500, _MAHALLE_TURLERI)
                if k:
                    mahalle = kisa_ad(k["ad"])
                    self.istatistik["en_yakin"] += 1
            if not mahalle:
                self.istatistik["yok"] += 1
            sonuc.append((il_ad, ilce_ad, mahalle))
        return sonuc

    @classmethod
    def overture(cls, ov: Any, dizin: Any, kutu: tuple[float, float, float, float],
                 log: Log = lambda m: None, is_parcacigi: int = 6) -> "SinirAtayici":
        """Overture division_area'dan Türkiye'nin il, ilçe, mahalle ve köy sınırlarını okur."""
        import pyarrow as pa
        import pyarrow.compute as pc
        import shapely

        kayitlar = {k["id"]: k for k in dizin.kayitlar}
        tema = ov.tema("divisions", "division_area")
        gruplar = tema.kesisen_gruplar(kutu)
        log(f"🗺️  Sınırlar okunuyor ({len(gruplar)} satır grubu)...")

        def oku(g: tuple[str, int, int, int]) -> list[dict[str, Any]]:
            anahtar, boyut, i, _ = g
            t = tema.grup_tablosu(anahtar, boyut, i, ["division_id", "subtype", "class", "country", "geometry"])
            if not t.num_rows or not {"country", "subtype"} <= set(t.column_names):
                return []
            t = t.filter(pc.and_(
                pc.fill_null(pc.equal(t["country"], "TR"), False),
                pc.fill_null(pc.is_in(t["subtype"], value_set=pa.array(list(_SINIR_TURLERI))), False)))
            return t.to_pylist()

        satirlar: list[dict[str, Any]] = []
        with ThreadPoolExecutor(max_workers=is_parcacigi) as havuz:
            for parca in havuz.map(oku, gruplar):
                satirlar.extend(parca)

        katmanlar: dict[str, list[Sinir]] = {t: [] for t in _SINIR_TURLERI}
        for r in satirlar:
            k = kayitlar.get(r.get("division_id") or "")
            if not k or not r.get("geometry"):
                continue
            geom = shapely.from_wkb(r["geometry"])
            if geom is None or geom.is_empty:
                continue
            tur = r["subtype"]
            ust = {"county": k.get("il") or "", "region": ""}.get(tur, k.get("ilce") or "")
            katmanlar[tur].append((k["ad"], ust, geom, (r.get("class") or "land") == "land"))
        log("   Sınırlar: " + ", ".join(f"{t} {len(v)}" for t, v in katmanlar.items()))
        return cls(katmanlar["region"], katmanlar["county"],
                   katmanlar["neighborhood"] + katmanlar["macrohood"], katmanlar["locality"], dizin=dizin)


# ---------------------------------------------------------------------------
# Kayıt biçimleri
# ---------------------------------------------------------------------------

# Web uygulamasının okuduğu ilçe dosyası satırları (sıra önemlidir; web/src/lib/veri.js ile aynı)
ALANLAR = ["id", "ad", "s", "k", "lat", "lon", "m", "a", "t", "e", "w", "wt", "es", "os", "so", "pl", "dz",
           "g", "d", "p"]
HARIC_ALANLAR = ["id", "ad", "s", "k", "lat", "lon", "m", "h"]

# Aşama 1 -> aşama 2 ara dosyalarındaki ham kayıt alanları
HAM_ALANLAR = ("kaynak", "kaynak_id", "ad", "lat", "lon", "kategoriler", "kategori_etiketi", "ust_kategori",
               "adres", "semt", "ilce", "il", "posta_kodu", "telefonlar_ham", "e_postalar", "web_adresleri",
               "sosyal_adresler", "guven", "durum", "marka", "kaynaklar")
_SEMT, _ILCE, _IL = (HAM_ALANLAR.index(a) for a in ("semt", "ilce", "il"))
_PAKET_DESENI = re.compile(r"^\d{4}-\d{2}-\d{2}\.\d+-[0-9a-f]{6}$")


def ham_satir(isl: Isletme) -> list[Any]:
    return [getattr(isl, a) for a in HAM_ALANLAR]


def hamdan_isletme(satir: Sequence[Any]) -> Isletme:
    return Isletme(**dict(zip(HAM_ALANLAR, satir)))


def kayit_kimligi(kaynak_id: str) -> str:
    """Takip anahtarı: Overture UUID'sinin tireleri atılmış ilk 16 karakteri (Firestore belge adı olabilir)."""
    return re.sub(r"[^0-9A-Za-z]", "", kaynak_id or "")[:16]


def kayit_satiri(i: Isletme, m: int) -> list[Any]:
    so = {k: v for k, v in i.sosyal.items() if k not in _DIZINLER}
    dz = {k: v for k, v in i.sosyal.items() if k in _DIZINLER}
    return [kayit_kimligi(i.kaynak_id), i.ad, i.sektor_id, i.kategori_etiketi, round(i.lat, 5), round(i.lon, 5),
            m, i.adres, [t.e164 for t in i.telefonlar], i.e_postalar[:3], i.web, i.web_turu, i.eski_site,
            i.olasi_site, so, dict(i.platformlar), dz, round(i.guven, 2) if i.guven is not None else None,
            "gecici_kapali" if i.durum == "gecici_kapali" else "", i.skor]


def haric_satiri(i: Isletme, m: int) -> list[Any]:
    return [kayit_kimligi(i.kaynak_id), i.ad, i.sektor_id, i.kategori_etiketi, round(i.lat, 5), round(i.lon, 5),
            m, i.haric_nedeni]


def ilce_isle(isletmeler: list[Isletme], bilgi: Bilgi, ayar: dict[str, Any]
              ) -> tuple[list[Isletme], list[Isletme], list[str]]:
    """Bir ilçenin ham kayıtlarını komut satırı aracındaki sırayla işler (tarama.tara adımları 3, 5, 6, 7;
    canlı site denetimi yok). (hedefler, hariç, sıralı mahalle adları) döndürür."""
    liste = [i for i in isletmeler if i.durum != "kalici_kapali"]
    hazirla = _hazirla(bilgi)
    for i in liste:
        if i.guven is not None:
            i.guven = round(i.guven, 2)  # kararlar kutucukta görünen değerle verilir (JS puanı birebir tutar)
        hazirla(i)
    birlesik, _ = birlestir(liste, hazirla)
    min_guven = float((ayar.get("tarama") or {}).get("min_guven") or 0.4)
    for i in birlesik:
        sektor_belirle(i, bilgi, i.sektor_ipucu)
        i.haric_nedeni = haric_nedeni(i, bilgi, min_guven)
    ortak_site_zincirleri(birlesik, bilgi.zincir_esik)
    hedefler = [i for i in birlesik if not i.haric_nedeni]
    haric = [i for i in birlesik if i.haric_nedeni]
    for i in hedefler:
        if i.web:
            kontrolsuz_site(i)
        i.skor = skor_hesapla(i, bilgi.sektor(i.sektor_id))
    hedefler.sort(key=lambda i: (-i.skor, i.sektor_adi, i.ad))
    haric.sort(key=lambda i: (i.haric_nedeni, i.ad))
    mahalleler = sorted({i.semt for i in birlesik if i.semt}, key=lambda m: (sade(m), m))
    return hedefler, haric, mahalleler


def ilce_paketi(isletmeler: list[Isletme], bilgi: Bilgi, ayar: dict[str, Any], kod: str, ilce: str, il: str,
                paket: str) -> dict[str, Any]:
    """İlçenin web uygulamasının okuduğu sıkıştırılmış sözlüğü."""
    hedefler, haric, mahalleler = ilce_isle(isletmeler, bilgi, ayar)
    sira = {m: n for n, m in enumerate(mahalleler)}
    return {
        "v": 1, "paket": paket, "kod": kod, "ilce": ilce, "il": il, "mahalleler": mahalleler,
        "alanlar": ALANLAR, "kayitlar": [kayit_satiri(i, sira.get(i.semt, -1)) for i in hedefler],
        "haric_alanlar": HARIC_ALANLAR, "haric": [haric_satiri(i, sira.get(i.semt, -1)) for i in haric],
    }


# ---------------------------------------------------------------------------
# Paket kimliği ve dosya yazımı
# ---------------------------------------------------------------------------

def paket_kimligi(overture_surum: str, kok: Path = KOK) -> str:
    """<overture sürümü>-<hat kodu ve sektör dosyalarının özetinin ilk 6 hex'i>."""
    h = hashlib.sha1()
    dosyalar = sorted([*kok.glob("radar/*.py"), *kok.glob("radar/kaynaklar/*.py"), *kok.glob("veri/*.yaml")])
    for d in dosyalar:
        h.update(d.relative_to(kok).as_posix().encode("utf-8") + b"\0")
        h.update(d.read_bytes() + b"\0")
    return f"{overture_surum}-{h.hexdigest()[:6]}"


def _ilce_kodlari(anahtarlar: Sequence[tuple[str, str]]) -> dict[tuple[str, str], str]:
    kodlar: dict[tuple[str, str], str] = {}
    kullanilan: set[str] = set()
    for il, ilce in sorted(anahtarlar):
        taban = f"{slug(il) if il else 'bilinmeyen'}/{slug(ilce)}"
        kod, n = taban, 1
        while kod in kullanilan:
            n += 1
            kod = f"{taban}-{n}"
        kullanilan.add(kod)
        kodlar[(il, ilce)] = kod
    return kodlar


_BILGI: Optional[Bilgi] = None


def _bilgi() -> Bilgi:
    global _BILGI
    if _BILGI is None:
        _BILGI = Bilgi()
    return _BILGI


def _kutu(satirlar: list[list[Any]], lat_i: int, lon_i: int) -> list[float]:
    lats = [r[lat_i] for r in satirlar]
    lons = [r[lon_i] for r in satirlar]
    return [math.floor(min(lons) * 1e4) / 1e4, math.floor(min(lats) * 1e4) / 1e4,
            math.ceil(max(lons) * 1e4) / 1e4, math.ceil(max(lats) * 1e4) / 1e4]


def _ilce_isi(is_: tuple[str, str, str, str, str, str, dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Süreç havuzunda: bir ilçenin ara dosyasını işleyip ilçe dosyasını yazar, özetini döndürür."""
    dosya, kod, ilce, il, paket, klasor, ayar = is_
    with open(dosya, encoding="utf-8") as f:
        isletmeler = [hamdan_isletme(json.loads(x)) for x in f if x.strip()]
    d = ilce_paketi(isletmeler, _bilgi(), ayar, kod=kod, ilce=ilce, il=il, paket=paket)
    if not d["kayitlar"] and not d["haric"]:
        return None
    yol = Path(klasor) / "ilce" / f"{kod}.json"
    yol.parent.mkdir(parents=True, exist_ok=True)
    yol.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    m_i = ALANLAR.index("m")
    sayi = defaultdict(int)
    for r in d["kayitlar"]:
        sayi[r[m_i]] += 1
    return {
        "kod": kod, "ilce": ilce, "il": il, "hedef": len(d["kayitlar"]), "haric": len(d["haric"]),
        "bayt": yol.stat().st_size,
        "kutu": _kutu(d["kayitlar"] + d["haric"], ALANLAR.index("lat"), ALANLAR.index("lon")),
        "mahalleler": [[m, sayi.get(n, 0)] for n, m in enumerate(d["mahalleler"])],
    }


def _havuz(is_parcacigi: int) -> ProcessPoolExecutor:
    return ProcessPoolExecutor(max_workers=is_parcacigi, mp_context=multiprocessing.get_context("spawn"))


def ilceleri_isle(gruplar: dict[tuple[str, str], Path], cikti: Path, paket: str, overture_surum: str,
                  ayar: dict[str, Any], is_parcacigi: int = 4, log: Log = print) -> dict[str, Any]:
    """Aşama 2: her ilçenin ara dosyasından ilçe dosyasını, ardından bolgeler.json ve surum.json'ı yazar."""
    cikti = Path(cikti)
    klasor = cikti / paket
    shutil.rmtree(klasor, ignore_errors=True)
    (klasor / "ilce").mkdir(parents=True)
    kodlar = _ilce_kodlari(list(gruplar))
    isler = [(str(dosya), kodlar[a], a[1], a[0], paket, str(klasor), ayar) for a, dosya in sorted(gruplar.items())]
    log(f"🏙️  {len(isler)} ilçe işleniyor...")
    if is_parcacigi <= 1:
        ozetler = [_ilce_isi(x) for x in isler]
    else:
        with _havuz(is_parcacigi) as havuz:
            ozetler = list(havuz.map(_ilce_isi, isler, chunksize=2))
    ozetler = sorted((o for o in ozetler if o), key=lambda o: o["kod"])

    iller: dict[str, list[Any]] = {}
    for o in ozetler:
        il_kod = o["kod"].split("/")[0]
        if il_kod not in iller:
            iller[il_kod] = [il_kod, o["il"], list(o["kutu"])]
        else:
            k = iller[il_kod][2]
            iller[il_kod][2] = [min(k[0], o["kutu"][0]), min(k[1], o["kutu"][1]),
                                max(k[2], o["kutu"][2]), max(k[3], o["kutu"][3])]
    tarih = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    bolgeler = {
        "v": 1, "paket": paket, "overture": overture_surum, "tarih": tarih,
        "iller": sorted(iller.values(), key=lambda x: (sade(x[1]), x[1])),
        "ilceler": [[o["kod"], o["ilce"], o["kod"].split("/")[0], o["kutu"], o["hedef"], o["haric"], o["bayt"]]
                    for o in ozetler],
        "mahalleler": {o["kod"]: o["mahalleler"] for o in ozetler},
    }
    (klasor / "bolgeler.json").write_text(json.dumps(bolgeler, ensure_ascii=False, separators=(",", ":")),
                                          encoding="utf-8")
    surum = {"paket": paket, "overture": overture_surum, "tarih": tarih,
             "sayilar": {"hedef": sum(o["hedef"] for o in ozetler), "haric": sum(o["haric"] for o in ozetler),
                         "ilce": len(ozetler)}}
    (cikti / "surum.json").write_text(json.dumps(surum, ensure_ascii=False), encoding="utf-8")
    for eski in cikti.iterdir():
        if eski.is_dir() and eski.name != paket and _PAKET_DESENI.match(eski.name):
            shutil.rmtree(eski, ignore_errors=True)
    return surum


# ---------------------------------------------------------------------------
# Aşama 1: Overture'dan oku, sınırlara ata
# ---------------------------------------------------------------------------

_OV: Optional[Overture] = None


def _adres(s: dict[str, Any]) -> str:
    a = (s.get("addresses") or [None])[0] or {}
    sokak = " ".join(str(a.get("freeform") or "").split())
    posta = str(a.get("postcode") or "").strip()
    return ", ".join(x for x in (sokak, posta) if x)


def _grubu_oku(onbellek: str, surum: str, g: tuple[str, int, int, int]) -> tuple[list[list[Any]], list[float],
                                                                                   list[float]]:
    """Süreç havuzunda: bir places satır grubunu okuyup ham kayıtlara çevirir."""
    global _OV
    if _OV is None or _OV.surum != surum:
        _OV = Overture(onbellek, surum)
    anahtar, boyut, i, _ = g
    for deneme in range(4):
        try:
            tablo = _OV.tema("places", "place").grup_tablosu(anahtar, boyut, i, YER_SUTUNLARI + ["bbox"])
            break
        except Exception:  # noqa: BLE001 - ağ hatası: biraz bekleyip yeniden dene
            if deneme == 3:
                raise
            time.sleep(5 * (deneme + 1))
    ham, lon, lat = [], [], []
    for s in tablo.to_pylist():
        isl = satirdan_isletme(s)
        if not isl or isl.durum == "kalici_kapali":
            continue
        isl.adres = _adres(s)
        isl.lat, isl.lon = round(isl.lat, 6), round(isl.lon, 6)
        ham.append(ham_satir(isl))
        lon.append(isl.lon)
        lat.append(isl.lat)
    return ham, lon, lat


def paket_uret(ov: Overture, cikti: Path, ayar: dict[str, Any], log: Log = print, is_parcacigi: int = 4,
               kutu: tuple[float, float, float, float] = TR_KUTU, il_suzgeci: Optional[str] = None) -> dict[str, Any]:
    """Overture'dan veri paketini üretir; surum.json içeriğini döndürür."""
    import numpy as np

    cikti = Path(cikti)
    surum = ov.surum
    paket = paket_kimligi(surum)
    baslangic = time.time()
    log(f"📦 Veri paketi {paket} hazırlanıyor (Overture {surum})...")
    dizin = BolgeDizini.yukle(ov, log)
    if il_suzgeci:
        k = next((k for k in dizin.kayitlar if k["tur"] == "region" and slug(k["ad"]) == il_suzgeci), None)
        if not k:
            raise ValueError(f"İl bulunamadı: {il_suzgeci}")
        kutu = poligon_bbox(bolge_poligonu(ov, k))
    atayici = SinirAtayici.overture(ov, dizin, kutu, log)
    gruplar = ov.tema("places", "place").kesisen_gruplar(kutu)
    gecici = cikti / f".gecici-{paket}"
    shutil.rmtree(gecici, ignore_errors=True)
    gecici.mkdir(parents=True)
    dosyalar: dict[tuple[str, str], Path] = {}
    kayit = bitti = 0
    log(f"🏪 {len(gruplar)} satır grubu okunuyor...")
    with _havuz(is_parcacigi) as havuz:
        isler = [havuz.submit(_grubu_oku, str(ov.onbellek), surum, g) for g in gruplar]
        for is_ in as_completed(isler):
            ham, lon, lat = is_.result()
            bitti += 1
            tampon: dict[tuple[str, str], list[str]] = defaultdict(list)
            for satir, (il, ilce, mahalle) in zip(ham, atayici.ata(np.asarray(lon), np.asarray(lat)) if ham else []):
                if not ilce or (il_suzgeci and slug(il) != il_suzgeci):
                    continue
                satir[_SEMT], satir[_ILCE], satir[_IL] = mahalle, ilce, il
                tampon[(il, ilce)].append(json.dumps(satir, ensure_ascii=False))
            for anahtar, satirlar in tampon.items():
                if anahtar not in dosyalar:
                    dosyalar[anahtar] = gecici / f"{len(dosyalar)}.jsonl"
                with open(dosyalar[anahtar], "a", encoding="utf-8") as f:
                    f.write("\n".join(satirlar) + "\n")
                kayit += len(satirlar)
            if bitti % 10 == 0 or bitti == len(isler):
                log(f"   {bitti}/{len(isler)} satır grubu · {kayit:,} kayıt · {time.time() - baslangic:.0f} sn")
    st = atayici.istatistik
    toplam = max(1, sum(v for k, v in st.items() if k != "ilce_yok"))
    log("   Mahalle ataması: " + ", ".join(f"{k} %{100 * v / toplam:.1f}" for k, v in st.items() if k != "ilce_yok")
        + f" · Türkiye dışı {st['ilce_yok']:,}")
    surum_bilgisi = ilceleri_isle(dosyalar, cikti, paket, surum, ayar, is_parcacigi, log)
    shutil.rmtree(gecici, ignore_errors=True)
    log(f"✅ {surum_bilgisi['sayilar']} · {time.time() - baslangic:.0f} sn")
    return surum_bilgisi
