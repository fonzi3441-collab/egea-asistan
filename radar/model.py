"""Ortak veri yapıları: İşletme kaydı ve aranan alan."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any, Optional

from .geometri import PoligonIndeksi, poligon_alani_km2
from .telefon import Telefon


@dataclass
class Isletme:
    # --- kaynaktan gelen ham bilgiler ---
    kaynak: str                      # overture | osm | google
    kaynak_id: str
    ad: str
    lat: float
    lon: float
    kategoriler: list[str] = field(default_factory=list)   # ilki ana kategori
    kategori_etiketi: str = ""       # insan okunur ham kategori
    ust_kategori: str = ""           # Overture taksonomisinin en üst grubu (food_and_drink ...)
    adres: str = ""
    semt: str = ""                   # mahalle / semt
    ilce: str = ""
    il: str = ""
    posta_kodu: str = ""
    telefonlar_ham: list[str] = field(default_factory=list)
    e_postalar: list[str] = field(default_factory=list)
    web_adresleri: list[str] = field(default_factory=list)
    sosyal_adresler: list[str] = field(default_factory=list)
    google_puan: Optional[float] = None
    yorum_sayisi: Optional[int] = None
    harita_linki: str = ""
    guven: Optional[float] = None    # Overture güven skoru (0-1)
    durum: str = ""                  # acik | gecici_kapali | kalici_kapali
    marka: str = ""
    kaynaklar: list[str] = field(default_factory=list)
    sektor_ipucu: str = ""           # Google'da hangi sektör sorgusuyla bulunduğu

    # --- işlem sonrası hesaplananlar ---
    telefonlar: list[Telefon] = field(default_factory=list)
    sektor_id: str = ""
    sektor_adi: str = ""
    haric_nedeni: str = ""
    web_durumu: str = ""             # yok | var
    dijital_varlik: str = ""         # "Hiçbiri", "Instagram", "Yemeksepeti, Facebook" ...
    web: str = ""                    # kendi web sitesi
    web_turu: str = ""               # kendi | ucretsiz (wixsite, blogspot gibi alt alan adı)
    eski_site: str = ""              # Google'ın kapattığı business.site adresi
    olasi_site: str = ""             # e-posta alan adından tahmin edilen site (info@firma.com -> firma.com)
    site_degerlendirme: str = ""     # iyi | sorunlu | calismiyor | kontrol_edilmedi | kontrol_edilemedi
    sosyal: dict[str, str] = field(default_factory=dict)     # platform adı -> url
    platformlar: dict[str, str] = field(default_factory=dict)
    site: Optional[dict[str, Any]] = None                     # canlı kontrol sonucu
    skor: int = 0
    oncelik: str = ""
    cozumler: list[dict[str, Any]] = field(default_factory=list)
    mesaj: str = ""
    whatsapp: str = ""
    teklif_dosyasi: str = ""
    notlar: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.kaynaklar:
            self.kaynaklar = [self.kaynak]

    @property
    def telefon(self) -> Optional[Telefon]:
        """Tercih edilen numara: önce cep (WhatsApp), sonra sabit hat."""
        if not self.telefonlar:
            return None
        ceps = [t for t in self.telefonlar if t.mobil]
        normal = [t for t in self.telefonlar if not t.ozel]
        return (ceps or normal or self.telefonlar)[0]

    @property
    def bolge(self) -> str:
        return self.semt or self.ilce or self.il


@dataclass
class Alan:
    """Aranacak bölge: daire, dikdörtgen ya da (varsa) gerçek sınır poligonu."""
    ad: str
    lat: float
    lon: float
    bbox: tuple[float, float, float, float]          # (min_lon, min_lat, max_lon, max_lat)
    tur: str = ""                                    # ilçe, mahalle, koordinat ...
    yaricap_m: Optional[float] = None                # daire araması ise
    poligonlar: list[list[list[tuple[float, float]]]] = field(default_factory=list)  # [poligon][halka][(lon,lat)]
    kaynak: str = ""
    aciklama: str = ""
    alternatifler: list[str] = field(default_factory=list)
    kisa_ad: str = ""                                # mesajlarda kullanılan bölge adı ("Bornova")
    ilce: str = ""                                   # bölge bir ilçe/mahalle ise bağlı olduğu ilçe ve il
    il: str = ""
    _indeks: Any = field(default=None, init=False, repr=False, compare=False)

    @property
    def alan_km2(self) -> float:
        if self.yaricap_m:
            return math.pi * (self.yaricap_m / 1000) ** 2
        if self.poligonlar:
            return poligon_alani_km2(self.poligonlar)
        x0, y0, x1, y1 = self.bbox
        orta = math.radians((y0 + y1) / 2)
        return abs(x1 - x0) * 111.32 * math.cos(orta) * abs(y1 - y0) * 110.57

    def icinde_mi(self, lon: float, lat: float) -> bool:
        x0, y0, x1, y1 = self.bbox
        if not (x0 <= lon <= x1 and y0 <= lat <= y1):
            return False
        if self.yaricap_m:
            return mesafe_m(self.lat, self.lon, lat, lon) <= self.yaricap_m
        if self.poligonlar:
            if self._indeks is None:
                self._indeks = PoligonIndeksi(self.poligonlar)
            return self._indeks.icinde(lon, lat)
        return True


def mesafe_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def _halka_icinde(x: float, y: float, halka: list[tuple[float, float]]) -> bool:
    icinde = False
    n = len(halka)
    j = n - 1
    for i in range(n):
        xi, yi = halka[i]
        xj, yj = halka[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-300) + xi:
            icinde = not icinde
        j = i
    return icinde


def poligon_icinde(x: float, y: float, poligon: list[list[tuple[float, float]]]) -> bool:
    """İlk halka dış sınır, diğerleri delik."""
    if not poligon or not _halka_icinde(x, y, poligon[0]):
        return False
    return not any(_halka_icinde(x, y, delik) for delik in poligon[1:])


def daire_bbox(lat: float, lon: float, yaricap_m: float) -> tuple[float, float, float, float]:
    dlat = yaricap_m / 110574.0
    dlon = yaricap_m / (111320.0 * max(0.05, math.cos(math.radians(lat))))
    return (lon - dlon, lat - dlat, lon + dlon, lat + dlat)
