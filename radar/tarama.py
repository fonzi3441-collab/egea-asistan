"""Tarama hattı: konum -> veri kaynakları -> birleştirme -> sektör/eleme -> site kontrolü -> puan."""
from __future__ import annotations

import datetime as dt
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from . import konum
from .birlestir import birlestir
from .kaynaklar import google as google_kaynak
from .kaynaklar import osm as osm_kaynak
from .kaynaklar import overture as overture_kaynak
from .model import Alan, Isletme
from .sektor import Bilgi, cozum_oner, haric_nedeni, ortak_site_zincirleri, sektor_belirle
from .skor import isletmeyi_puanla
from .telefon import ayikla
from .web import degerlendirme, olasi_siteleri_kontrol_et, toplu_kontrol, web_degerlendir

Log = Callable[[str], None]


@dataclass
class Secenekler:
    konum: str
    yaricap: Optional[float] = None
    sektorler: list[str] = field(default_factory=list)
    kaynaklar: list[str] = field(default_factory=list)      # boş = otomatik
    google_anahtari: str = ""
    google_max_istek: int = 60
    site_kontrol: bool = True
    min_guven: float = 0.4
    buyuk_alan: bool = False
    onbellek: Optional[str] = None
    overture_surum: Optional[str] = None
    is_parcacigi: int = 16
    nominatim: bool = True


@dataclass
class Sonuc:
    alan: Alan
    hedefler: list[Isletme]
    haric: list[Isletme]
    istatistik: dict[str, Any]
    kaynaklar: list[str]
    atiflar: list[str]
    uyarilar: list[str]
    tarih: dt.datetime
    sektor_filtresi: list[str]

    @property
    def web_yok(self) -> list[Isletme]:
        return [i for i in self.hedefler if i.web_durumu != "var"]

    @property
    def web_var(self) -> list[Isletme]:
        return [i for i in self.hedefler if i.web_durumu == "var"]


class BuyukAlanHatasi(ValueError):
    def __init__(self, alan: Alan, sinir: float):
        self.alan = alan
        super().__init__(
            f"Seçilen alan çok büyük (~{alan.alan_km2:.0f} km², sınır {sinir:.0f} km²): {alan.ad}. "
            "Daha küçük bir bölge (mahalle/semt) yazın, --yaricap verin ya da --buyuk-alan ile onaylayın.")


UCRETSIZ_ALAN_SORUNU = "Ücretsiz alt alan adı kullanılıyor (kendi alan adınız yok, kurumsal görünmüyor)"


def kontrolsuz_site(i: Isletme) -> None:
    """Site canlı denetlenmediğinde (--site-kontrol-yok, web uygulaması veri paketi) site durumu."""
    i.site = {"durum": "kontrol_edilmedi", "sorunlar": [UCRETSIZ_ALAN_SORUNU] if i.web_turu == "ucretsiz" else []}
    i.site_degerlendirme = degerlendirme(None, i.web_turu)


def _hazirla(bilgi: Bilgi) -> Callable[[Isletme], None]:
    def hazirla(i: Isletme) -> None:
        i.sosyal, i.platformlar, i.eski_site = {}, {}, ""
        i.site_degerlendirme = ""
        web_degerlendir(i, bilgi.web)          # wa.me linklerinden numara da ekler
        i.telefonlar = ayikla(i.telefonlar_ham)
    return hazirla


def tara(sec: Secenekler, bilgi: Bilgi, ayar: dict[str, Any], log: Log = print,
         ilerleme: Callable[[str, int, int], None] | None = None) -> Sonuc:
    uyarilar: list[str] = []
    ov = overture_kaynak.Overture(sec.onbellek, sec.overture_surum, log)

    # 1) Konum
    alan = konum.coz(sec.konum, sec.yaricap, ov, log, nominatim=sec.nominatim)
    sinir = float(ayar["tarama"].get("buyuk_alan_km2") or 400)
    if alan.alan_km2 > sinir and not sec.buyuk_alan:
        raise BuyukAlanHatasi(alan, sinir)
    log(f"📍 Alan: {alan.aciklama}")
    if alan.alternatifler:
        log("   (Başka eşleşmeler: " + "; ".join(alan.alternatifler[:3]) + " – farklıysa il/ilçe ekleyerek yazın)")

    # 2) Kaynaklar
    kaynaklar = [k.strip().lower() for k in sec.kaynaklar if k.strip()] or ["overture", "osm"]
    otomatik = not sec.kaynaklar
    if sec.google_anahtari and "google" not in kaynaklar:
        kaynaklar.append("google")
    ham: list[Isletme] = []
    kullanilan, atiflar = [], []
    if "overture" in kaynaklar:
        log("🗺️  Overture Maps verisi okunuyor...")
        try:
            liste = overture_kaynak.isletmeleri_getir(
                ov, alan, ilerleme=(lambda a, b: ilerleme("overture", a, b)) if ilerleme else None)
            log(f"   {len(liste)} kayıt bulundu (Overture {ov.surum}).")
            ham += liste
            kullanilan.append("overture")
            atiflar.append(overture_kaynak.ATIF)
        except Exception as h:  # noqa: BLE001
            uyarilar.append(f"Overture verisi alınamadı: {h}")
            log(f"⚠️  Overture verisi alınamadı: {h}")
    if "osm" in kaynaklar:
        log("🗺️  OpenStreetMap verisi okunuyor...")
        try:
            liste = osm_kaynak.isletmeleri_getir(alan, log)
            log(f"   {len(liste)} kayıt bulundu (OpenStreetMap).")
            ham += liste
            kullanilan.append("osm")
            atiflar.append(osm_kaynak.ATIF)
        except Exception as h:  # noqa: BLE001
            mesaj = f"OpenStreetMap verisi alınamadı ({h}); diğer kaynaklarla devam ediliyor."
            log(f"   {mesaj}")
            if not otomatik:
                uyarilar.append(mesaj)
    if "google" in kaynaklar:
        if not sec.google_anahtari:
            uyarilar.append("Google kaynağı seçildi ama API anahtarı yok (--google-anahtar veya GOOGLE_PLACES_API_KEY).")
        else:
            secili = [bilgi.sektor(s) for s in sec.sektorler] if sec.sektorler else sorted(
                [s for s in bilgi.sektorler if s["id"] != "diger"], key=lambda s: -int(s.get("oncelik", 5)))
            sorgular = google_kaynak.sorgu_listesi(secili)
            log(f"🔎 Google Haritalar'da {len(sorgular)} sektör sorgusu yapılıyor (en fazla {sec.google_max_istek} istek)...")
            try:
                liste, istek = google_kaynak.isletmeleri_getir(sec.google_anahtari, alan, sorgular,
                                                              sec.google_max_istek, log)
                log(f"   {len(liste)} kayıt bulundu (Google, {istek} istek).")
                ham += liste
                kullanilan.append("google")
                atiflar.append(google_kaynak.ATIF)
            except google_kaynak.GoogleHatasi as h:
                uyarilar.append(str(h))
                log(f"⚠️  {h}")
    if not kullanilan:
        raise RuntimeError("Hiçbir veri kaynağına ulaşılamadı. İnternet bağlantınızı kontrol edin.\n"
                           + "\n".join(uyarilar))

    # 3) Hazırlık + birleştirme
    hazirla = _hazirla(bilgi)
    for i in ham:
        hazirla(i)
    birlesik, birlesen = birlestir(ham, hazirla)

    # 4) Semt / ilçe tamamlama: alan gerçek sınırla arandıysa ilçe/il (ve mahalle aramasında semt) zaten
    # bellidir; kalanlar için nokta, içinde bulunduğu mahallenin sınırıyla eşleştirilir.
    if alan.poligonlar and not alan.yaricap_m:
        semt_arama = alan.tur in ("semt", "mahalle", "mahalle içi bölge")
        for i in birlesik:
            if semt_arama:
                i.semt = i.semt or alan.kisa_ad
            i.ilce = alan.ilce or i.ilce   # sınırın içindeki her nokta bu ilçe/ildedir
            i.il = alan.il or i.il
    eksik = [i for i in birlesik if not i.semt or not i.ilce or not i.il]
    if eksik:
        try:
            bulucu = konum.SemtBulucu(ov, konum.BolgeDizini.yukle(ov, log), alan.bbox, log)
            for i in eksik:
                k = bulucu.bul(i.lon, i.lat, yedek=False)
                if k and i.kaynak != "google":
                    # Sınırla bulunan ilçe/il, işletmenin kendi yazdığı adresten daha güvenilir
                    i.ilce = k.get("ilce") or i.ilce
                    i.il = k.get("il") or i.il
                k = k or bulucu.bul(i.lon, i.lat)
                if k:
                    i.semt = i.semt or konum.kisa_ad(k["ad"])
                    i.ilce = i.ilce or k.get("ilce", "")
                    i.il = i.il or k.get("il", "")
        except Exception as h:  # noqa: BLE001
            log(f"   (semt bilgisi eklenemedi: {h})")

    # 5) Sektör + eleme
    for i in birlesik:
        sektor_belirle(i, bilgi, i.sektor_ipucu)
        i.haric_nedeni = haric_nedeni(i, bilgi, sec.min_guven)
    ortak_site_zincirleri(birlesik, bilgi.zincir_esik)
    filtre_disi = 0
    if sec.sektorler:
        once = len(birlesik)
        birlesik = [i for i in birlesik if i.sektor_id in sec.sektorler]
        filtre_disi = once - len(birlesik)
    hedefler = [i for i in birlesik if not i.haric_nedeni]
    haric = [i for i in birlesik if i.haric_nedeni]

    # 6) Web sitesi kontrolü
    site_ozeti: dict[str, int] = {}
    olasi = sum(1 for i in hedefler if i.olasi_site)
    if sec.site_kontrol and olasi:
        log(f"🔎 Kurumsal e-postası olan {olasi} işletmenin e-posta alan adındaki site deneniyor...")
        bulunan = olasi_siteleri_kontrol_et(hedefler, bilgi.web, sec.is_parcacigi)
        log(f"   {bulunan} işletmenin aslında web sitesi varmış (haritada yazmıyor).")
    siteli = [i for i in hedefler if i.web]
    if sec.site_kontrol and siteli:
        log(f"🌐 {len(siteli)} web sitesi kontrol ediliyor (açılıyor mu, mobil uyumlu mu, SSL var mı)...")
        site_ozeti = toplu_kontrol(hedefler, bilgi.web, sec.is_parcacigi,
                                   (lambda a, b: ilerleme("site", a, b)) if ilerleme else None)
        if site_ozeti.get("ag_sorunu"):
            uyarilar.append("Web siteleri kontrol edilirken bağlantı kurulamadı; site durumları 'kontrol edilemedi' "
                            "olarak işaretlendi. İnternet bağlantınızı kontrol edip tekrar deneyin.")
    else:
        for i in siteli:
            kontrolsuz_site(i)

    # 7) Çözüm, puan, mesaj
    for i in hedefler:
        s = bilgi.sektor(i.sektor_id)
        i.cozumler = cozum_oner(i, bilgi, adet=None)
        isletmeyi_puanla(i, s, ayar, i.semt or alan.kisa_ad)
    hedefler.sort(key=lambda i: (-i.skor, i.sektor_adi, i.ad))
    haric.sort(key=lambda i: (i.haric_nedeni, i.ad))

    istatistik = _istatistik(ham, birlesik, hedefler, haric, birlesen, filtre_disi, site_ozeti, bilgi)
    return Sonuc(alan=alan, hedefler=hedefler, haric=haric, istatistik=istatistik, kaynaklar=kullanilan,
                 atiflar=atiflar, uyarilar=uyarilar, tarih=dt.datetime.now(), sektor_filtresi=sec.sektorler)


def _istatistik(ham, birlesik, hedefler, haric, birlesen, filtre_disi, site_ozeti, bilgi) -> dict[str, Any]:
    sektorler: dict[str, dict[str, Any]] = defaultdict(lambda: {"toplam": 0, "yok": 0, "var": 0, "sicak": 0})
    for i in hedefler:
        s = sektorler[i.sektor_id]
        s["toplam"] += 1
        s["yok" if i.web_durumu != "var" else "var"] += 1
        if i.skor >= 70:
            s["sicak"] += 1
    sira = {s["id"]: n for n, s in enumerate(bilgi.sektorler)}
    return {
        "ham": len(ham),
        "birlesen": birlesen,
        "toplam": len(birlesik),
        "hedef": len(hedefler),
        "haric": len(haric),
        "filtre_disi": filtre_disi,
        "web_yok": sum(1 for i in hedefler if i.web_durumu != "var"),
        "web_var": sum(1 for i in hedefler if i.web_durumu == "var"),
        "telefonlu": sum(1 for i in hedefler if i.telefon),
        "mobil": sum(1 for i in hedefler if i.telefon and i.telefon.mobil),
        "e_postali": sum(1 for i in hedefler if i.e_postalar),
        "sicak": sum(1 for i in hedefler if i.skor >= 70),
        "ilik": sum(1 for i in hedefler if 50 <= i.skor < 70),
        "soguk": sum(1 for i in hedefler if i.skor < 50),
        "site_degerlendirme": dict(Counter(i.site_degerlendirme for i in hedefler if i.web_durumu == "var")),
        "site_ozeti": site_ozeti,
        "haric_nedenleri": dict(Counter(i.haric_nedeni.split(" (")[0] for i in haric).most_common()),
        "sektorler": dict(sorted(sektorler.items(), key=lambda kv: (-kv[1]["toplam"], sira.get(kv[0], 99)))),
    }
