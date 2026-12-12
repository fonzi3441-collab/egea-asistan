"""Fırsat puanı, öncelik etiketi, paket fiyatları ve kişiselleştirilmiş ilk mesaj."""
from __future__ import annotations

import math
from typing import Any

from .ayarlar import PAKETLER
from .metin import kucuk
from .model import Isletme
from .telefon import whatsapp_linki
from .web import _DIZINLER, alan_adi

SICAK, ILIK, SOGUK = "🔥 Sıcak", "🌤️ Ilık", "❄️ Soğuk"


# ---------------------------------------------------------------------------
# Puan
# ---------------------------------------------------------------------------

def skor_hesapla(isl: Isletme, sektor: dict[str, Any]) -> int:
    """0-100 arası "satış fırsatı" puanı: web ihtiyacı + ulaşılabilirlik + işletmenin canlılığı."""
    if isl.web_durumu != "var":
        p = 45 if (isl.eski_site or isl.dijital_varlik == "Hiçbiri") else 42
        if isl.olasi_site:
            p -= 12  # kurumsal e-postası var: sitesi olabilir, önce kontrol edilmeli
    else:
        d = isl.site_degerlendirme
        if d == "calismiyor":
            p = 40
        elif d == "sorunlu":
            p = 18 + min(8, 2 * len((isl.site or {}).get("sorunlar") or [1]))
        elif d == "iyi":
            p = 6
        else:
            p = 10
    tel = isl.telefon
    if tel:
        p += 15
        if tel.mobil:
            p += 5
    elif any(a in isl.sosyal for a in ("Instagram", "Facebook", "WhatsApp")):
        p += 5
    if isl.e_postalar:
        p += 5
    if isl.yorum_sayisi:
        p += min(15, round(5 * math.log10(1 + isl.yorum_sayisi)))
    if (isl.google_puan or 0) >= 4.5:
        p += 3
    p += int(sektor.get("oncelik", 5))
    if isl.guven is not None:
        if isl.guven < 0.5:
            p -= 10
        elif isl.guven < 0.6:
            p -= 5
    if isl.durum == "gecici_kapali":
        p -= 15
    return max(0, min(100, int(p)))


def oncelik_etiketi(skor: int) -> str:
    return SICAK if skor >= 70 else ILIK if skor >= 50 else SOGUK


# ---------------------------------------------------------------------------
# Fiyat
# ---------------------------------------------------------------------------

def _yuvarla(x: float, adim: int, eksi: int, taban: int) -> int:
    return max(taban, int(round(x / adim)) * adim - eksi)


def paket_fiyatlari(sektor: dict[str, Any], ayar: dict[str, Any]) -> dict[str, dict[str, int]]:
    """Taban fiyat × sektör çarpanı, 7.900 / 390 gibi satış dostu rakamlara yuvarlanır."""
    carpan = float(sektor.get("fiyat_carpani") or 1.0)
    taban = ayar["teklif"]["fiyatlar"]
    sonuc = {}
    for p in PAKETLER:
        f = taban.get(p) or {}
        sonuc[p] = {
            "kurulum": _yuvarla(float(f.get("kurulum", 0)) * carpan, 500, 100, 990),
            "aylik": _yuvarla(float(f.get("aylik", 0)) * carpan, 50, 10, 90),
        }
    return sonuc


def para(x: float | int | None, birim: str = "TL") -> str:
    if x is None:
        return ""
    return f"{int(round(x)):,}".replace(",", ".") + (f" {birim}" if birim else "")


def geri_donus_ayi(kurulum: int, aylik_ucret: int, aylik_kazanc: int) -> int | None:
    net = (aylik_kazanc or 0) - (aylik_ucret or 0)
    if net <= 0:
        return None
    return max(1, math.ceil(kurulum / net))


# ---------------------------------------------------------------------------
# Mesaj
# ---------------------------------------------------------------------------

def guzel_ad(ad: str) -> str:
    """'KUAFÖR ŞÜKRÜ HAİR DESİGN' -> 'Kuaför Şükrü Hair Design' (tamamı büyük harfse)."""
    harfler = [c for c in ad if c.isalpha()]
    if len(harfler) < 4 or not all(c.isupper() for c in harfler):
        return ad
    kelimeler = []
    for k in ad.split():
        if len(k) <= 2 and k.isalpha() and k not in ("VE",):
            kelimeler.append(k)  # "AŞ", "VE" vb. kısaltmalar
            continue
        kk = kucuk(k)
        ilk = kk[:1]
        ilk = "İ" if ilk == "i" else ilk.upper()
        kelimeler.append(ilk + kk[1:])
    return " ".join(kelimeler).replace(" Ve ", " ve ")


_SORUN_CUMLESI = (
    ("SSL sertifikası", "sitenizin güvenlik sertifikası hatalı görünüyor, tarayıcılar uyarı veriyor"),
    ("Güvenli bağlantı", "sitenizde güvenli bağlantı (SSL) yok, tarayıcılar 'Güvenli değil' uyarısı gösteriyor"),
    ("Mobil uyumlu", "siteniz telefondan girildiğinde düzgün görünmüyor"),
    ("Kendi web sitesi yok", "web adresiniz doğrudan sosyal medya sayfanıza yönleniyor"),
    ("Ücretsiz alt alan", "siteniz kendi alan adınızda değil, ücretsiz bir alt adreste duruyor"),
    ("Eski teknoloji", "siteniz artık desteklenmeyen eski bir teknolojiyle hazırlanmış"),
    ("Uzun süredir", "siteniz uzun süredir güncellenmemiş görünüyor"),
    ("Yavaş", "siteniz oldukça yavaş açılıyor"),
    ("Google için temel SEO", "sitenizde Google'ın okuduğu temel bilgiler (başlık/açıklama) eksik"),
)


def durum_cumlesi(isl: Isletme) -> str:
    """Mesajdaki {durum}: işletmenin dijital durumuna dair kısa, kibar tespit."""
    if isl.web_durumu != "var":
        if isl.olasi_site:
            return "Google Haritalar'daki kaydınızda web siteniz görünmüyor"
        if isl.eski_site:
            return ("Google'ın ücretsiz işletme sitesi hizmeti (business.site) kapandığı için eski web "
                    "adresiniz artık açılmıyor")
        sosyal = [a for a in isl.sosyal if a not in _DIZINLER]
        if isl.platformlar:
            return f"{next(iter(isl.platformlar))} üzerinden ulaşılabiliyorsunuz ama kendi web siteniz görünmüyor"
        if "Instagram" in sosyal:
            return "Instagram hesabınız var ama Google'da sizi arayanların ulaşabileceği bir web siteniz görünmüyor"
        if sosyal:
            return f"{sosyal[0]} sayfanız var ama bir web siteniz görünmüyor"
        return "Google'da işletmenize ait bir web sitesi göremedim"
    alan = alan_adi(isl.web)
    s = isl.site or {}
    d = s.get("durum")
    if d == "calismiyor":
        return f"web sitenize ({alan}) girmeye çalıştım ama açılmıyor"
    if d == "park":
        return f"web adresiniz ({alan}) şu an boş bir sayfa gösteriyor"
    if d == "yapim":
        return f"web siteniz ({alan}) uzun süredir yapım aşamasında görünüyor"
    if d == "yonlendirme_sosyal":
        return f"web adresiniz ({alan}) doğrudan sosyal medya sayfanıza yönleniyor"
    for sorun in s.get("sorunlar") or []:
        for anahtar, cumle in _SORUN_CUMLESI:
            if sorun.startswith(anahtar):
                return f"web sitenizi ({alan}) inceledim; {cumle}"
    return f"web sitenizi ({alan}) inceledim"


def mesaj_olustur(isl: Isletme, sektor: dict[str, Any], ayar: dict[str, Any], bolge: str = "") -> str:
    sablon = sektor.get("mesaj") or ""
    ajans = ayar.get("ajans") or {}
    degerler = {
        "firma": guzel_ad(isl.ad),
        "bolge": bolge or isl.bolge or "bölgenizdeki",
        "durum": durum_cumlesi(isl),
        "gonderen": ajans.get("yetkili") or "[Adınız]",
        "ajans": ajans.get("ad") or "[Ajansınız]",
    }
    metin = sablon
    for k, v in degerler.items():
        metin = metin.replace("{" + k + "}", str(v))
    ret = (ayar.get("mesaj") or {}).get("ret_satiri") or ""
    if ret:
        metin = metin.rstrip() + "\n" + ret
    return metin


def isletmeyi_puanla(isl: Isletme, sektor: dict[str, Any], ayar: dict[str, Any], bolge: str = "") -> None:
    isl.skor = skor_hesapla(isl, sektor)
    isl.oncelik = oncelik_etiketi(isl.skor)
    isl.mesaj = mesaj_olustur(isl, sektor, ayar, bolge)
    isl.whatsapp = whatsapp_linki(isl.telefon, isl.mesaj)
