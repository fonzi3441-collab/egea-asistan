"""Kişisel ayarlar (ajans bilgileri, fiyatlar, tarama seçenekleri).

Öncelik: --ayarlar ile verilen dosya > çalışma klasöründeki ayarlar.yaml > proje kökündeki
ayarlar.yaml > aşağıdaki varsayılanlar. Eksik alanlar varsayılanlardan tamamlanır.
"""
from __future__ import annotations

import copy
import os
from pathlib import Path
from typing import Any

import yaml

KOK = Path(__file__).resolve().parent.parent
VERI = KOK / "veri"

VARSAYILAN: dict[str, Any] = {
    "ajans": {
        "ad": "[Ajansınızın Adı]",
        "yetkili": "[Adınız Soyadınız]",
        "unvan": "Dijital Çözümler Danışmanı",
        "telefon": "[Telefonunuz]",
        "e_posta": "[E-posta adresiniz]",
        "web": "",
        "adres": "",
        "slogan": "İşletmenizi dijitalde görünür ve kolay ulaşılır kılıyoruz.",
    },
    "teklif": {
        "gecerlilik_gun": 15,
        "para_birimi": "TL",
        "kdv_orani": 20,
        "fiyatlara_kdv_dahil": False,
        "onerilen_paket": "profesyonel",
        "paket_adlari": {"baslangic": "Başlangıç", "profesyonel": "Profesyonel", "premium": "Premium"},
        "fiyatlar": {
            "baslangic": {"kurulum": 9900, "aylik": 490},
            "profesyonel": {"kurulum": 19900, "aylik": 990},
            "premium": {"kurulum": 34900, "aylik": 1990},
        },
        "teslim_suresi_gun": {"baslangic": 7, "profesyonel": 14, "premium": 21},
        "odeme_kosullari": (
            "Kurulum bedelinin %50'si sipariş onayında, %50'si teslimde ödenir. Aylık hizmet bedeli "
            "her ayın ilk haftası faturalandırılır; aylık hizmet 30 gün önceden haber verilerek "
            "sonlandırılabilir."
        ),
        "neden_biz": [
            "Hazır şablon kopyası değil, işletmenize ve sektörünüze göre kurulan çözümler.",
            "Alan adı, site ve tüm hesaplar sizin adınıza açılır; her şey size aittir.",
            "Teslimden sonra da ulaşabileceğiniz tek muhatap ve hızlı destek.",
            "Sabit aylık ücret, sürpriz maliyet yok; taahhüt zorunluluğu yok.",
        ],
    },
    "mesaj": {"ret_satiri": "(Bu tür mesajlar almak istemezseniz RET yazmanız yeterli.)"},
    "tarama": {"min_guven": 0.4, "site_kontrol": True, "teklif_sayisi": 25, "buyuk_alan_km2": 400},
    "google": {"api_anahtari": "", "max_istek": 60},
}

PAKETLER = ("baslangic", "profesyonel", "premium")


def _birlestir(taban: dict, ust: dict) -> dict:
    sonuc = copy.deepcopy(taban)
    for anahtar, deger in (ust or {}).items():
        if isinstance(deger, dict) and isinstance(sonuc.get(anahtar), dict):
            sonuc[anahtar] = _birlestir(sonuc[anahtar], deger)
        elif deger is not None:
            sonuc[anahtar] = copy.deepcopy(deger)
    return sonuc


def yukle(yol: str | os.PathLike | None = None) -> dict[str, Any]:
    ayar = copy.deepcopy(VARSAYILAN)
    ayar["_dosya"] = ""
    if yol:
        adaylar = [Path(yol)]
        if not adaylar[0].is_file():
            raise FileNotFoundError(f"Ayar dosyası bulunamadı: {yol}")
    else:
        adaylar = [Path.cwd() / "ayarlar.yaml", KOK / "ayarlar.yaml"]
    for aday in adaylar:
        if aday.is_file():
            with open(aday, encoding="utf-8") as f:
                kullanici = yaml.safe_load(f) or {}
            if not isinstance(kullanici, dict):
                raise ValueError(f"{aday} geçerli bir ayar dosyası değil.")
            ayar = _birlestir(ayar, kullanici)
            ayar["_dosya"] = str(aday)
            break
    anahtar = os.environ.get("GOOGLE_PLACES_API_KEY", "").strip()
    if anahtar and not ayar["google"].get("api_anahtari"):
        ayar["google"]["api_anahtari"] = anahtar
    return ayar


def ajans_ayarli_mi(ayar: dict[str, Any]) -> bool:
    """Kullanıcı kendi ajans adını yazmış mı (varsayılan yer tutucu değil mi)?"""
    ad = str(ayar.get("ajans", {}).get("ad", ""))
    return bool(ad) and not ad.startswith("[") and ad != "Ajansınızın Adı"
