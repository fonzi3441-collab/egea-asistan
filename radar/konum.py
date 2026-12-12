"""Konum çözümleme: "Bornova, İzmir", "Kazımdirik Mahallesi", "38.46, 27.21" veya bir
Google Haritalar linkini aranacak alana (Alan) çevirir.

Sıra: koordinat / harita linki -> Overture idari bölgeler (il, ilçe, mahalle; sınır poligonuyla)
-> OpenStreetMap Nominatim (yedek) -> "bunu mu demek istediniz?" önerileri.
"""
from __future__ import annotations

import difflib
import json
import math
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Optional
from urllib.parse import parse_qs, unquote, urlsplit

import pyarrow as pa
import pyarrow.compute as pc
import requests

from .geometri import PoligonIndeksi, geojson_poligonlar, poligon_alani_km2, poligon_bbox, wkb_poligonlar
from .kaynaklar.http import KULLANICI_AJANI
from .kaynaklar.overture import Overture
from .metin import sade
from .model import Alan, daire_bbox, mesafe_m

TR_KUTU = (25.6, 35.8, 44.9, 42.2)
VARSAYILAN_YARICAP = 1000

TUR_ADI = {
    "country": "ülke", "dependency": "bölge", "region": "il", "county": "ilçe", "localadmin": "belde",
    "locality": "yerleşim yeri", "macrohood": "semt", "neighborhood": "mahalle", "microhood": "mahalle içi bölge",
}
_SINIF_ADI = {"city": "şehir", "town": "ilçe merkezi / kasaba", "village": "köy", "hamlet": "mezra"}
_YEDEK_YARICAP = {"neighborhood": 700, "microhood": 500, "macrohood": 1200, "localadmin": 2500,
                  "county": 6000, "region": 15000}
_SINIF_YARICAP = {"city": 5000, "town": 3000, "village": 1500, "hamlet": 800}

_GENEL_KELIMELER = {
    "mahallesi": "mahalle", "mahalle": "mahalle", "mah": "mahalle", "mh": "mahalle",
    "ilcesi": "ilce", "ilce": "ilce", "ili": "il", "il": "il", "sehri": "il", "merkez": "",
    "koyu": "koy", "koy": "koy", "beldesi": "belde", "belde": "belde", "semti": "", "bolgesi": "",
    "turkiye": "", "turkey": "", "tr": "", "cumhuriyeti": "",
}
_SOKAK_KELIMELERI = {"cad", "cd", "caddesi", "cadde", "sok", "sk", "sokak", "sokagi", "bulvari", "bulvar",
                     "blv", "no", "kat", "daire", "apt"}


class KonumHatasi(ValueError):
    pass


_DIZIN_BELLEK: dict[str, "BolgeDizini"] = {}


def kisa_ad(ad: str) -> str:
    """'Kazımdirik Mahallesi' -> 'Kazımdirik' (mesajlarda doğal dursun diye)."""
    kelimeler = (ad or "").split()
    while len(kelimeler) > 1 and sade(kelimeler[-1]) in _GENEL_KELIMELER:
        kelimeler.pop()
    return " ".join(kelimeler)


# ---------------------------------------------------------------------------
# Koordinat ve harita linki
# ---------------------------------------------------------------------------

def koordinat_coz(metin: str) -> Optional[tuple[float, float]]:
    """'38.4662, 27.2192' / '38,4662 27,2192' / '38.4662;27.2192' -> (lat, lon)"""
    s = (metin or "").strip()
    if not s or not re.fullmatch(r"[\s\d.,;+\-NnEeKkDd°]+", s):
        return None
    s = re.sub(r"[NnEeKkDd°]", " ", s)
    sayilar = re.findall(r"[-+]?\d+(?:[.,]\d+)?", s)
    if len(sayilar) != 2:
        return None
    a, b = (float(x.replace(",", ".")) for x in sayilar)
    if abs(a) > 90 and abs(b) <= 90:
        a, b = b, a
    if abs(a) > 90 or abs(b) > 180:
        return None
    return a, b


def _zoomdan_yaricap(zoom: float, lat: float) -> float:
    metre_piksel = 156543.03 * math.cos(math.radians(lat)) / (2 ** zoom)
    return max(300.0, min(5000.0, metre_piksel * 250))


def harita_linki_coz(url: str, kisa_link_coz: bool = True) -> Optional[dict[str, Any]]:
    """Google Haritalar linkinden {lat, lon, yaricap, ad} çıkarır. Link değilse None."""
    s = (url or "").strip()
    if not re.match(r"^(https?://)?([\w-]+\.)*(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl|g\.co)/", s, re.I):
        return None
    if not s.lower().startswith("http"):
        s = "https://" + s
    host = (urlsplit(s).hostname or "").lower()
    if kisa_link_coz and (host.endswith("goo.gl") or host == "g.co"):
        try:
            r = requests.get(s, allow_redirects=True, timeout=15, headers={"User-Agent": KULLANICI_AJANI}, stream=True)
            s = r.url
            r.close()
        except requests.RequestException as h:
            raise KonumHatasi("Kısa harita linki açılamadı; linkin tamamını (google.com/maps/...) "
                              "veya koordinatı yapıştırın.") from h
    s = unquote(s)
    lat = lon = None
    zoom: Optional[float] = None
    m = re.search(r"!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)", s)
    if m:
        lat, lon = float(m.group(1)), float(m.group(2))
    m2 = re.search(r"@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?", s)
    if m2:
        if lat is None:
            lat, lon = float(m2.group(1)), float(m2.group(2))
        if m2.group(3):
            zoom = float(m2.group(3))
    if lat is None:
        sorgu = parse_qs(urlsplit(s).query)
        for anahtar in ("q", "query", "ll", "center", "destination", "sll"):
            for v in sorgu.get(anahtar, []):
                k = koordinat_coz(v)
                if k:
                    lat, lon = k
                    break
            if lat is not None:
                break
    ad = ""
    m3 = re.search(r"/maps/(?:place|search)/([^/@?]+)", s)
    if m3:
        ad = m3.group(1).replace("+", " ").strip()
    if lat is None:
        if ad:
            return {"ad": ad}
        raise KonumHatasi("Harita linkinde koordinat bulunamadı. Haritada bir noktaya sağ tıklayıp "
                          "koordinatı kopyalayın ve onu yapıştırın.")
    yaricap = _zoomdan_yaricap(zoom, lat) if zoom else VARSAYILAN_YARICAP
    return {"lat": lat, "lon": lon, "yaricap": yaricap, "ad": ad}


# ---------------------------------------------------------------------------
# Overture idari bölge dizini (Türkiye)
# ---------------------------------------------------------------------------

class BolgeDizini:
    """Türkiye'deki il/ilçe/semt/mahalle noktaları (Overture divisions), önbellekte JSON olarak tutulur."""

    ALANLAR = ("id", "ad", "tur", "sinif", "lon", "lat", "nufus", "atalar", "ilce", "il", "alan_var")

    def __init__(self, kayitlar: list[list[Any]]):
        self.kayitlar = [dict(zip(self.ALANLAR, k)) for k in kayitlar]
        self.adlar: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for k in self.kayitlar:
            for anahtar in _ad_anahtarlari(k["ad"]):
                self.adlar[anahtar].append(k)
        self._izgara: Optional[dict[tuple[int, int], list[dict[str, Any]]]] = None

    @classmethod
    def yukle(cls, ov: Overture, log: Callable[[str], None] = lambda m: None) -> "BolgeDizini":
        yol = ov.onbellek / "overture" / ov.surum / "tr-bolgeler.json"
        if str(yol) in _DIZIN_BELLEK:
            return _DIZIN_BELLEK[str(yol)]
        if yol.is_file():
            dizin = cls(json.loads(yol.read_text(encoding="utf-8")))
            _DIZIN_BELLEK[str(yol)] = dizin
            return dizin
        log("Türkiye il/ilçe/mahalle dizini hazırlanıyor (bir kez yapılır)...")
        tr = lambda t: t.filter(pc.fill_null(pc.equal(t["country"], "TR"), False)) if "country" in t.column_names else t  # noqa: E731
        satirlar = ov.tema("divisions", "division").oku(
            TR_KUTU, ["id", "names", "subtype", "class", "country", "hierarchies", "population"], filtre=tr)
        alanli: set[str] = set()
        try:
            for r in ov.tema("divisions", "division_area").oku(TR_KUTU, ["division_id", "country"], filtre=tr):
                if r.get("division_id"):
                    alanli.add(r["division_id"])
        except Exception as h:  # sınır verisi alınamazsa daire aramasıyla devam edilir
            log(f"Uyarı: bölge sınırları dizini alınamadı ({h}); yarıçapla arama yapılacak.")
        kayitlar = []
        for r in satirlar:
            ad = ((r.get("names") or {}).get("primary") or "").strip()
            b = r.get("bbox") or {}
            if not ad or b.get("xmin") is None or r.get("subtype") == "country":
                continue
            hiyerarsi = (r.get("hierarchies") or [[]])[0] or []
            atalar = [h.get("name") or "" for h in hiyerarsi
                      if h.get("division_id") != r["id"] and h.get("subtype") != "country"]
            ilce = next((h.get("name") or "" for h in hiyerarsi if h.get("subtype") == "county"), "")
            il = next((h.get("name") or "" for h in hiyerarsi if h.get("subtype") == "region"), "")
            kayitlar.append([
                r["id"], ad, r.get("subtype") or "", r.get("class") or "",
                round((b["xmin"] + b["xmax"]) / 2, 6), round((b["ymin"] + b["ymax"]) / 2, 6),
                int(r.get("population") or 0), [a for a in atalar if a], ilce, il, int(r["id"] in alanli),
            ])
        if not kayitlar:
            raise RuntimeError("Overture bölge verisi okunamadı.")
        yol.write_text(json.dumps(kayitlar, ensure_ascii=False), encoding="utf-8")
        dizin = cls(kayitlar)
        _DIZIN_BELLEK[str(yol)] = dizin
        return dizin

    # --- en yakın mahalle/semt ---
    def en_yakin(self, lat: float, lon: float, azami_m: float = 1500,
                 turler: tuple[str, ...] = ("neighborhood", "macrohood", "microhood")) -> Optional[dict[str, Any]]:
        if self._izgara is None:
            self._izgara = defaultdict(list)
            for k in self.kayitlar:
                if k["tur"] in ("neighborhood", "macrohood", "microhood"):
                    self._izgara[(int(k["lat"] / 0.02), int(k["lon"] / 0.02))].append(k)
        gx, gy = int(lat / 0.02), int(lon / 0.02)
        en_iyi, en_iyi_m = None, azami_m
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for k in self._izgara.get((gx + dx, gy + dy), []):
                    if k["tur"] not in turler:
                        continue
                    m = mesafe_m(lat, lon, k["lat"], k["lon"])
                    if m < en_iyi_m:
                        en_iyi, en_iyi_m = k, m
        return en_iyi

    # --- ad araması ---
    def ara(self, metin: str) -> tuple[list[tuple[float, dict[str, Any]]], list[str]]:
        """(puanlı adaylar, eşleşmeyen parçalar). En iyi aday ilk sırada."""
        parcalar, ipucu = self._parcala(metin)
        if not parcalar:
            return [], []
        adaylar: list[tuple[float, dict[str, Any]]] = []
        eslesmeyen: list[str] = []
        for n, parca in enumerate(parcalar):
            kayitlar = self.adlar.get(parca)
            if not kayitlar:
                eslesmeyen.append(parca)
                continue
            digerleri = [p for p in parcalar[n + 1:]]
            for k in kayitlar:
                adaylar.append((self._puan(k, digerleri, ipucu if n == 0 or not adaylar else ""), k))
            break
        adaylar.sort(key=lambda t: -t[0])
        return adaylar, eslesmeyen

    def _parcala(self, metin: str) -> tuple[list[str], str]:
        ipucu = ""
        parcalar: list[str] = []
        for bolum in re.split(r"[,/;]+", metin):
            kelimeler = sade(bolum).split()
            temiz = []
            for k in kelimeler:
                if k in _GENEL_KELIMELER:
                    ipucu = ipucu or _GENEL_KELIMELER[k]
                elif k not in _SOKAK_KELIMELERI and not k.isdigit():
                    temiz.append(k)
            if not temiz:
                continue
            if "," in metin:
                parcalar.append(" ".join(temiz))
                continue
            # Virgül yoksa kelimeleri sözlükteki en uzun adlarla soldan eşle
            i = 0
            while i < len(temiz):
                for j in range(len(temiz), i, -1):
                    aday = " ".join(temiz[i:j])
                    if aday in self.adlar:
                        parcalar.append(aday)
                        i = j
                        break
                else:
                    parcalar.append(temiz[i])
                    i += 1
        return parcalar, ipucu

    @staticmethod
    def _puan(k: dict[str, Any], digerleri: list[str], ipucu: str) -> float:
        p = 100.0
        atalar = {a for x in k["atalar"] for a in _ad_anahtarlari(x)}
        for d in digerleri:
            p += 60 if d in atalar else -40
        tur = k["tur"]
        if ipucu == "mahalle" and tur in ("neighborhood", "macrohood", "microhood"):
            p += 45
        elif ipucu == "ilce" and tur == "county":
            p += 45
        elif ipucu == "il" and tur == "region":
            p += 45
        elif ipucu in ("koy", "belde") and tur in ("locality", "localadmin"):
            p += 45
        p += {"county": 25, "region": 22, "locality": 15, "localadmin": 12, "macrohood": 10,
              "neighborhood": 8, "microhood": 2}.get(tur, 0)
        if k.get("alan_var"):
            p += 20
        p += min(20.0, math.log10(1 + (k.get("nufus") or 0)) * 3)
        return p

    def oneriler(self, metin: str, adet: int = 5) -> list[str]:
        parcalar, _ = self._parcala(metin)
        if not parcalar:
            return []
        yakin = difflib.get_close_matches(parcalar[0], list(self.adlar.keys()), n=adet * 3, cutoff=0.75)
        sonuc = []
        for y in yakin:
            for k in sorted(self.adlar[y], key=lambda k: -(k.get("nufus") or 0))[:1]:
                sonuc.append(kayit_etiketi(k))
        return list(dict.fromkeys(sonuc))[:adet]


def _ad_anahtarlari(ad: str) -> list[str]:
    tam = sade(ad)
    kelimeler = [k for k in tam.split() if k not in _GENEL_KELIMELER]
    kisa = " ".join(kelimeler)
    return list(dict.fromkeys(x for x in (tam, kisa) if x))


def kayit_etiketi(k: dict[str, Any]) -> str:
    tur = TUR_ADI.get(k["tur"], k["tur"])
    if k["tur"] == "locality" and k.get("sinif") in _SINIF_ADI:
        tur = _SINIF_ADI[k["sinif"]]
    yer = ", ".join(dict.fromkeys(x for x in (k.get("ilce"), k.get("il")) if x and x != k["ad"]))
    return f"{k['ad']} ({tur}{', ' + yer if yer else ''})"


def bolge_poligonu(ov: Overture, k: dict[str, Any]) -> list:
    """Bölgenin sınır poligonu (önbellekli). Bulunamazsa boş liste."""
    klasor = ov.onbellek / "overture" / ov.surum / "alanlar"
    klasor.mkdir(parents=True, exist_ok=True)
    yol = klasor / (re.sub(r"[^\w.-]", "_", k["id"]) + ".json")
    if yol.is_file():
        return json.loads(yol.read_text(encoding="utf-8"))
    d = 0.01
    kutu = (k["lon"] - d, k["lat"] - d, k["lon"] + d, k["lat"] + d)
    hedef = k["id"]
    satirlar = ov.tema("divisions", "division_area").oku(
        kutu, ["division_id", "geometry", "class"],
        filtre=lambda t: t.filter(pc.fill_null(pc.equal(t["division_id"], hedef), False)))
    satirlar.sort(key=lambda r: 0 if (r.get("class") or "land") == "land" else 1)
    poligonlar = wkb_poligonlar(satirlar[0]["geometry"]) if satirlar and satirlar[0].get("geometry") else []
    yol.write_text(json.dumps(poligonlar), encoding="utf-8")
    return poligonlar


# ---------------------------------------------------------------------------
# Semt (mahalle) ataması: nokta hangi mahallenin sınırları içinde?
# ---------------------------------------------------------------------------

_SEMT_TURLERI = ("macrohood", "neighborhood")


def _semt_dosyasi(ov: Overture, anahtar: str, i: int):
    ad = re.sub(r"[^\w.-]", "_", anahtar.rsplit("/", 1)[-1])
    return ov.onbellek / "overture" / ov.surum / "semt-sinirlari" / f"{ad}-{i}.json"


def _semt_grubu(ov: Overture, tema: Any, g: tuple[str, int, int, int]) -> list[dict[str, Any]]:
    """division_area'nın bir satır grubundaki Türkiye mahalle/semt sınırları (diskte önbellekli)."""
    anahtar, boyut, i, _ = g
    yol = _semt_dosyasi(ov, anahtar, i)
    if yol.is_file():
        return json.loads(yol.read_text(encoding="utf-8"))
    t = tema.grup_tablosu(anahtar, boyut, i, ["division_id", "subtype", "class", "country", "geometry"])
    if t.num_rows and {"country", "subtype"} <= set(t.column_names):
        t = t.filter(pc.and_(
            pc.fill_null(pc.equal(t["country"], "TR"), False),
            pc.fill_null(pc.is_in(t["subtype"], value_set=pa.array(list(_SEMT_TURLERI))), False)))
    secilen: dict[str, dict[str, Any]] = {}
    for r in t.to_pylist():
        if not r.get("geometry") or not r.get("division_id"):
            continue
        sinif = r.get("class") or "land"
        onceki = secilen.get(r["division_id"])
        if onceki and onceki["sinif"] == "land" and sinif != "land":
            continue
        poligonlar = [[[[round(x, 6), round(y, 6)] for x, y in halka] for halka in p]
                      for p in wkb_poligonlar(r["geometry"])]
        if poligonlar:
            secilen[r["division_id"]] = {"id": r["division_id"], "sinif": sinif,
                                         "bbox": list(poligon_bbox(poligonlar)), "p": poligonlar}
    sonuc = list(secilen.values())
    yol.parent.mkdir(parents=True, exist_ok=True)
    gecici = yol.with_suffix(".tmp")
    gecici.write_text(json.dumps(sonuc, separators=(",", ":")), encoding="utf-8")
    gecici.replace(yol)
    return sonuc


class SemtBulucu:
    """Bir noktanın içinde bulunduğu mahalleyi bulur (Overture mahalle sınırları; ilk seferde bölge başına
    bir kez indirilip önbelleğe alınır). Sınırı olmayan yerlerde en yakın mahalle merkezine düşer."""

    HUCRE = 0.01

    def __init__(self, ov: Overture, dizin: "BolgeDizini", kutu: tuple[float, float, float, float],
                 log: Callable[[str], None] = lambda m: None, is_parcacigi: int = 6):
        self.dizin = dizin
        self.alanlar: list[tuple[dict[str, Any], PoligonIndeksi, list[float], tuple[int, float]]] = []
        self._izgara: dict[tuple[int, int], list[int]] = defaultdict(list)
        satirlar: list[dict[str, Any]] = []
        try:
            tema = ov.tema("divisions", "division_area")
            gruplar = tema.kesisen_gruplar(kutu)
            if any(not _semt_dosyasi(ov, g[0], g[2]).is_file() for g in gruplar):
                log("🏘️  Mahalle sınırları hazırlanıyor (bölge başına bir kez yapılır)...")
            with ThreadPoolExecutor(max_workers=is_parcacigi) as havuz:
                for grup in havuz.map(lambda g: _semt_grubu(ov, tema, g), gruplar):
                    satirlar.extend(grup)
        except Exception as h:  # noqa: BLE001 - sınır yoksa en yakın merkezle devam
            log(f"   (mahalle sınırları alınamadı: {h}; en yakın mahalle merkezi kullanılacak)")
        kayitlar = {k["id"]: k for k in dizin.kayitlar if k["tur"] in _SEMT_TURLERI}
        secilen: dict[str, dict[str, Any]] = {}
        for s in satirlar:
            x0, y0, x1, y1 = s["bbox"]
            if s["id"] not in kayitlar or x0 > kutu[2] or x1 < kutu[0] or y0 > kutu[3] or y1 < kutu[1]:
                continue
            if s["id"] in secilen and secilen[s["id"]]["sinif"] == "land":
                continue
            secilen[s["id"]] = s
        for s in secilen.values():
            k = kayitlar[s["id"]]
            # Resmi "... Mahallesi" kayıtları önce, sonra küçük alan (daha özel bölge)
            resmi = 0 if re.search(r"\bmah(allesi|\.)?$", k["ad"], re.I) else 1
            sira = (resmi, poligon_alani_km2(s["p"]))
            n = len(self.alanlar)
            self.alanlar.append((k, PoligonIndeksi(s["p"]), s["bbox"], sira))
            x0, y0, x1, y1 = s["bbox"]
            for gx in range(int(math.floor(x0 / self.HUCRE)), int(math.floor(x1 / self.HUCRE)) + 1):
                for gy in range(int(math.floor(y0 / self.HUCRE)), int(math.floor(y1 / self.HUCRE)) + 1):
                    self._izgara[(gx, gy)].append(n)

    def bul(self, lon: float, lat: float, yedek: bool = True) -> Optional[dict[str, Any]]:
        """İçinde bulunulan mahalle; yoksa (yedek=True ise) 1,5 km içindeki en yakın mahalle merkezi."""
        hucre = (int(math.floor(lon / self.HUCRE)), int(math.floor(lat / self.HUCRE)))
        en_iyi, en_iyi_sira = None, None
        for n in self._izgara.get(hucre, ()):
            k, indeks, (x0, y0, x1, y1), sira = self.alanlar[n]
            if x0 <= lon <= x1 and y0 <= lat <= y1 and (en_iyi_sira is None or sira < en_iyi_sira) \
                    and indeks.icinde(lon, lat):
                en_iyi, en_iyi_sira = k, sira
        if en_iyi or not yedek:
            return en_iyi
        return self.dizin.en_yakin(lat, lon, 1500, _SEMT_TURLERI)


# ---------------------------------------------------------------------------
# Nominatim (yedek)
# ---------------------------------------------------------------------------

def nominatim_ara(metin: str) -> Optional[dict[str, Any]]:
    try:
        r = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": metin, "format": "jsonv2", "limit": 1, "countrycodes": "tr",
                    "polygon_geojson": 1, "accept-language": "tr"},
            headers={"User-Agent": KULLANICI_AJANI}, timeout=20)
        r.raise_for_status()
        sonuc = r.json()
    except (requests.RequestException, ValueError):
        return None
    return sonuc[0] if sonuc else None


# ---------------------------------------------------------------------------
# Ana fonksiyon
# ---------------------------------------------------------------------------

def coz(metin: str, yaricap: float | None = None, ov: Overture | None = None,
        log: Callable[[str], None] = lambda m: None, nominatim: bool = True) -> Alan:
    metin = (metin or "").strip()
    if not metin:
        raise KonumHatasi("Konum boş olamaz.")

    k = koordinat_coz(metin)
    harita = None if k else harita_linki_coz(metin)
    if k or (harita and "lat" in harita):
        lat, lon = k if k else (harita["lat"], harita["lon"])  # type: ignore[index]
        r = float(yaricap or (harita or {}).get("yaricap") or VARSAYILAN_YARICAP)
        ad = (harita or {}).get("ad") or f"{lat:.5f}, {lon:.5f}"
        alan = Alan(ad=ad, lat=lat, lon=lon, bbox=daire_bbox(lat, lon, r), tur="nokta çevresi",
                    yaricap_m=r, kaynak="koordinat", aciklama=f"{lat:.5f}, {lon:.5f} çevresinde {r:.0f} m")
        if ov is not None:
            try:
                dizin = BolgeDizini.yukle(ov, log)
                yakin = dizin.en_yakin(lat, lon, 3000, ("neighborhood", "macrohood")) or dizin.en_yakin(lat, lon, 3000)
                if yakin:
                    alan.kisa_ad = kisa_ad(yakin["ad"])
                    if alan.ad.startswith(f"{lat:.5f}"):
                        alan.ad = f"{kisa_ad(yakin['ad'])} çevresi ({', '.join(x for x in (yakin['ilce'], yakin['il']) if x)})"
            except Exception:
                pass
        return alan
    if harita and "ad" in harita:
        metin = harita["ad"]

    if ov is not None:
        try:
            dizin = BolgeDizini.yukle(ov, log)
        except Exception as h:
            log(f"Uyarı: Overture bölge dizini kullanılamadı ({h}).")
            dizin = None
        if dizin:
            adaylar, eslesmeyen = dizin.ara(metin)
            if adaylar and eslesmeyen and nominatim:
                n = nominatim_ara(metin)
                if n:
                    return _nominatimden_alan(n, yaricap)
            if adaylar:
                en_iyi = adaylar[0][1]
                alan = _kayittan_alan(ov, en_iyi, yaricap, log)
                alan.alternatifler = [kayit_etiketi(k) for _, k in adaylar[1:6]]
                if eslesmeyen:
                    alan.aciklama += f" ('{', '.join(eslesmeyen)}' bulunamadı, daha geniş bölge kullanıldı)"
                return alan

    if nominatim:
        n = nominatim_ara(metin)
        if n:
            return _nominatimden_alan(n, yaricap)

    oneriler = []
    if ov is not None:
        try:
            oneriler = BolgeDizini.yukle(ov, log).oneriler(metin)
        except Exception:
            pass
    ek = ("\nBunu mu demek istediniz: " + "; ".join(oneriler)) if oneriler else ""
    raise KonumHatasi(f"'{metin}' bulunamadı. 'Mahalle, İlçe, İl' biçiminde yazın veya koordinat / "
                      f"Google Haritalar linki verin.{ek}")


def _kayittan_alan(ov: Overture, k: dict[str, Any], yaricap: float | None, log) -> Alan:
    ad = ", ".join(dict.fromkeys(x for x in (k["ad"], k.get("ilce"), k.get("il")) if x))
    tur = TUR_ADI.get(k["tur"], k["tur"])
    if k["tur"] == "locality" and k.get("sinif") in _SINIF_ADI:
        tur = _SINIF_ADI[k["sinif"]]
    if yaricap:
        return Alan(ad=ad, lat=k["lat"], lon=k["lon"], bbox=daire_bbox(k["lat"], k["lon"], yaricap), tur=tur,
                    yaricap_m=float(yaricap), kaynak="Overture bölgeler", kisa_ad=kisa_ad(k["ad"]),
                    aciklama=f"{ad} merkezli {yaricap:.0f} m yarıçap")
    poligonlar = []
    if k.get("alan_var"):
        try:
            poligonlar = bolge_poligonu(ov, k)
        except Exception as h:
            log(f"Uyarı: {k['ad']} sınırı alınamadı ({h}); yarıçapla aranacak.")
    if poligonlar:
        poligonlar = [[[tuple(n) for n in halka] for halka in p] for p in poligonlar]
        ilce = k["ad"] if k["tur"] == "county" else k.get("ilce") or ""
        il = k["ad"] if k["tur"] == "region" else k.get("il") or ""
        return Alan(ad=ad, lat=k["lat"], lon=k["lon"], bbox=poligon_bbox(poligonlar), tur=tur,
                    poligonlar=poligonlar, kaynak="Overture bölge sınırı", kisa_ad=kisa_ad(k["ad"]),
                    ilce=ilce if k["tur"] != "region" else "", il=il,
                    aciklama=f"{ad} ({tur}) resmi sınırları içinde, ~{poligon_alani_km2(poligonlar):.1f} km²")
    r = _YEDEK_YARICAP.get(k["tur"]) or _SINIF_YARICAP.get(k.get("sinif") or "", 2000)
    return Alan(ad=ad, lat=k["lat"], lon=k["lon"], bbox=daire_bbox(k["lat"], k["lon"], r), tur=tur,
                yaricap_m=float(r), kaynak="Overture bölgeler", kisa_ad=kisa_ad(k["ad"]),
                aciklama=f"{ad} ({tur}) merkezli {r} m yarıçap (sınır verisi yok)")


def _nominatimden_alan(n: dict[str, Any], yaricap: float | None) -> Alan:
    lat, lon = float(n["lat"]), float(n["lon"])
    ad = n.get("display_name", "").split(", Türkiye")[0]
    kisa = (n.get("name") or ad.split(",")[0]).strip()
    if yaricap:
        return Alan(ad=ad, lat=lat, lon=lon, bbox=daire_bbox(lat, lon, yaricap), tur=n.get("type", ""),
                    yaricap_m=float(yaricap), kaynak="OpenStreetMap Nominatim", kisa_ad=kisa,
                    aciklama=f"{ad} merkezli {yaricap:.0f} m yarıçap")
    poligonlar = geojson_poligonlar(n.get("geojson") or {})
    if poligonlar:
        return Alan(ad=ad, lat=lat, lon=lon, bbox=poligon_bbox(poligonlar), tur=n.get("type", ""),
                    poligonlar=poligonlar, kaynak="OpenStreetMap Nominatim", kisa_ad=kisa,
                    aciklama=f"{ad} sınırları içinde, ~{poligon_alani_km2(poligonlar):.1f} km²")
    r = 800.0
    return Alan(ad=ad, lat=lat, lon=lon, bbox=daire_bbox(lat, lon, r), tur=n.get("type", ""), yaricap_m=r,
                kaynak="OpenStreetMap Nominatim", kisa_ad=kisa, aciklama=f"{ad} merkezli {r:.0f} m yarıçap")
