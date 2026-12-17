"""Web uygulaması için Türkiye geneli veri paketi.

GitHub Actions'ta çalışır: Overture'daki tüm Türkiye işletmelerini, komut satırı aracının kullandığı aynı
adımlardan (sektör, eleme, birleştirme, puan) geçirip ilçe başına küçük JSON dosyalarına yazar. Web
uygulaması yalnızca seçilen ilçenin dosyasını indirir.

Bu modül shapely ve numpy gerektirir (requirements-veri.txt); komut satırı aracı bunlara bağımlı değildir.
"""
from __future__ import annotations

import re
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Sequence

from .konum import kisa_ad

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
