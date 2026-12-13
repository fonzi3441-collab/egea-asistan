"""Çıktı biçimlerinin (Excel, HTML, CSV, JSON, teklif) ortak kullandığı gösterim yardımcıları."""
from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlsplit

from ..ayarlar import PAKETLER
from ..model import Isletme
from ..sektor import Bilgi
from ..skor import guzel_ad, paket_fiyatlari, para
from ..web import DEGERLENDIRME_ADI, SITE_DURUM_ADI, _DIZINLER, alan_adi

TAKIP_DURUMLARI = ["Aranmadı", "Mesaj atıldı", "Arandı – ulaşılamadı", "Görüşüldü", "Teklif verildi",
                   "Kazanıldı ✅", "İlgilenmiyor"]

YASAL_NOT = (
    "Bu liste kamuya açık işletme kayıtlarından (harita verileri) üretilmiştir. İşletmelere ticari "
    "ileti (WhatsApp, SMS, e-posta) gönderirken 6563 sayılı Elektronik Ticaret Kanunu ve İleti Yönetim "
    "Sistemi (İYS) kurallarını, şahıs işletmelerinin bilgileri için KVKK'yı dikkate alın: kısa ve "
    "kişisel yazın, toplu/otomatik gönderim yapmayın, 'RET' diyenleri bir daha aramayın. Sağlık, "
    "avukatlık, alkollü içki gibi reklamı kısıtlı sektörlerde mevzuata uygun içerik önerin."
)


def guvenli_url(url: str) -> str:
    """Sadece http(s)/tel/mailto bağlantılarına izin ver (HTML'e gömülürken güvenlik için)."""
    u = (url or "").strip()
    if re.match(r"^(https?://|tel:|mailto:)", u, re.I):
        return u
    return ""


def sosyal_kullanici(url: str) -> str:
    try:
        yol = urlsplit(url).path.strip("/").split("/")
    except ValueError:
        return ""
    ilk = yol[0] if yol and yol[0] else ""
    if ilk in ("p", "reel", "pages", "profile.php", "people", "pg", "b", "groups"):
        return ""
    return "@" + ilk if ilk and not ilk.isdigit() else ""


def instagram(isl: Isletme) -> str:
    return isl.sosyal.get("Instagram", "")


def facebook(isl: Isletme) -> str:
    return isl.sosyal.get("Facebook", "")


def diger_baglantilar(isl: Isletme) -> list[tuple[str, str]]:
    sonuc = [(ad, url) for ad, url in isl.sosyal.items() if ad not in ("Instagram", "Facebook") and ad not in _DIZINLER]
    sonuc += list(isl.platformlar.items())
    if isl.eski_site:
        sonuc.append(("Eski business.site (kapalı)", isl.eski_site))
    return sonuc


def site_durumu(isl: Isletme) -> str:
    if isl.web_durumu != "var":
        return "Web sitesi yok"
    s = isl.site or {}
    d = s.get("durum") or "kontrol_edilmedi"
    metin = SITE_DURUM_ADI.get(d, d)
    if d == "calisiyor":
        metin = DEGERLENDIRME_ADI.get(isl.site_degerlendirme, metin)
    if s.get("aciklama") and d not in ("calisiyor", "kontrol_edilmedi"):
        metin += f" – {s['aciklama']}"
    return metin


def sorunlar(isl: Isletme) -> list[str]:
    return list((isl.site or {}).get("sorunlar") or [])


def cozum_adlari(isl: Isletme, adet: int = 3) -> list[str]:
    return [c["ad"] for c in isl.cozumler[:adet]]


def numarali(liste: list[str]) -> str:
    return "\n".join(f"{n}) {x}" for n, x in enumerate(liste, 1))


def onerilen_paket_id(isl: Isletme | None, ayar: dict[str, Any]) -> str:
    """Web sitesi olmayana/sorunluya ayarlardaki paket (Profesyonel), sitesi iyi olana Başlangıç."""
    paket = ayar["teklif"].get("onerilen_paket") or "profesyonel"
    if isl is not None and isl.web_durumu == "var" and isl.site_degerlendirme == "iyi":
        paket = "baslangic"
    return paket if paket in PAKETLER else "profesyonel"


def onerilen_paket(isl: Isletme, bilgi: Bilgi, ayar: dict[str, Any]) -> tuple[str, str]:
    """(paket adı, fiyat metni)"""
    s = bilgi.sektor(isl.sektor_id)
    fiyat = paket_fiyatlari(s, ayar)
    adlar = ayar["teklif"]["paket_adlari"]
    paket = onerilen_paket_id(isl, ayar)
    birim = ayar["teklif"].get("para_birimi", "TL")
    f = fiyat[paket]
    return adlar.get(paket, paket), f"{para(f['kurulum'], birim)} + {para(f['aylik'], birim)}/ay"


def paket_tablosu(sektor: dict[str, Any], ayar: dict[str, Any], onerilen: str | None = None,
                  bolge: str = "") -> list[dict[str, Any]]:
    fiyat = paket_fiyatlari(sektor, ayar)
    adlar = ayar["teklif"]["paket_adlari"]
    onerilen = onerilen or ayar["teklif"].get("onerilen_paket") or "profesyonel"
    teslim = ayar["teklif"].get("teslim_suresi_gun") or {}
    birim = ayar["teklif"].get("para_birimi", "TL")
    return [{
        "id": p,
        "ad": adlar.get(p, p),
        "onerilen": p == onerilen,
        "kurulum": fiyat[p]["kurulum"],
        "aylik": fiyat[p]["aylik"],
        "kurulum_metin": para(fiyat[p]["kurulum"], birim),
        "aylik_metin": para(fiyat[p]["aylik"], birim),
        "teslim_gun": teslim.get(p),
        "icerik": [str(x).replace("{bolge}", bolge or "bölgeniz") for x in (sektor.get("paketler") or {}).get(p, [])],
    } for p in PAKETLER]


def kaynak_metni(isl: Isletme) -> str:
    adlar = {"overture": "Overture", "osm": "OpenStreetMap", "google": "Google"}
    return ", ".join(dict.fromkeys(adlar.get(k, k) for k in isl.kaynaklar if ":" not in k))


def kayit_sozlugu(isl: Isletme, bilgi: Bilgi, ayar: dict[str, Any], tum_cozumler: bool = False) -> dict[str, Any]:
    """JSON / HTML rapor için tek işletmenin gösterime hazır verisi."""
    paket_ad, paket_fiyat = onerilen_paket(isl, bilgi, ayar) if not isl.haric_nedeni else ("", "")
    tel = isl.telefon
    return {
        "id": f"{isl.kaynak}:{isl.kaynak_id}",
        "ad": isl.ad,
        "gorunen_ad": guzel_ad(isl.ad),
        "sektor_id": isl.sektor_id,
        "sektor": isl.sektor_adi,
        "ikon": bilgi.sektor(isl.sektor_id).get("ikon", ""),
        "kategori": isl.kategori_etiketi,
        "skor": isl.skor,
        "oncelik": isl.oncelik,
        "web_durumu": isl.web_durumu,
        "web": guvenli_url(isl.web),
        "web_alan": alan_adi(isl.web) if isl.web else "",
        "site_durumu": site_durumu(isl),
        "site_degerlendirme": isl.site_degerlendirme,
        "sorunlar": sorunlar(isl),
        "dijital_varlik": isl.dijital_varlik,
        "telefon": tel.gorunen if tel else "",
        "telefon_link": ("tel:" + tel.e164) if tel else "",
        "telefonlar": [t.gorunen for t in isl.telefonlar],
        "mobil": bool(tel and tel.mobil),
        "whatsapp": guvenli_url(isl.whatsapp),
        "e_postalar": isl.e_postalar[:3],
        "instagram": guvenli_url(instagram(isl)),
        "facebook": guvenli_url(facebook(isl)),
        "diger": [{"ad": a, "url": guvenli_url(u)} for a, u in diger_baglantilar(isl) if guvenli_url(u)],
        "adres": isl.adres,
        "semt": isl.semt,
        "ilce": isl.ilce,
        "il": isl.il,
        "lat": round(isl.lat, 6),
        "lon": round(isl.lon, 6),
        "harita": guvenli_url(isl.harita_linki),
        "google_puan": isl.google_puan,
        "yorum_sayisi": isl.yorum_sayisi,
        "cozumler": [{"ad": c["ad"], "aciklama": c.get("aciklama", ""), "fayda": c.get("fayda", "")}
                     for c in (isl.cozumler if tum_cozumler else isl.cozumler[:3])],
        "paket": paket_ad,
        "paket_fiyat": paket_fiyat,
        "mesaj": isl.mesaj,
        "teklif": isl.teklif_dosyasi,
        "kaynak": kaynak_metni(isl),
        "guven": round(isl.guven, 2) if isl.guven is not None else None,
        "durum": isl.durum,
        "haric_nedeni": isl.haric_nedeni,
    }
