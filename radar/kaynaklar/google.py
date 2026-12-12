"""Google Places API (New) – isteğe bağlı, API anahtarı gerektirir.

Google Haritalar'daki işletmeler, telefon, web sitesi, puan ve yorum sayısı resmi API ile alınır
(sayfa kazıma yapılmaz). Telefon/web alanları "Text Search Enterprise" ücretlendirmesine girer;
Google her ay belli sayıda ücretsiz istek tanır. Maliyeti sınırlamak için --google-max-istek kullanın.

Kullanım şartları: Google içeriklerini Google Maps Platform şartlarına uygun kullanın
(uzun süreli depolama/yeniden yayın kısıtlıdır; place_id saklanabilir).
"""
from __future__ import annotations

import time
from typing import Any, Callable

from ..model import Alan, Isletme
from .http import oturum

API_URL = "https://places.googleapis.com/v1/places:searchText"
ALAN_MASKESI = ",".join([
    "places.id", "places.displayName", "places.formattedAddress", "places.addressComponents",
    "places.location", "places.types", "places.primaryType", "places.primaryTypeDisplayName",
    "places.nationalPhoneNumber", "places.internationalPhoneNumber", "places.websiteUri",
    "places.googleMapsUri", "places.rating", "places.userRatingCount", "places.businessStatus",
    "nextPageToken",
])
ATIF = "Google Haritalar verisi (Google Maps Platform şartlarına tabidir)"
_DURUM = {"OPERATIONAL": "acik", "CLOSED_TEMPORARILY": "gecici_kapali", "CLOSED_PERMANENTLY": "kalici_kapali"}


class GoogleHatasi(RuntimeError):
    pass


def _istek(anahtar: str, sorgu: str, kutu: tuple[float, float, float, float], sayfa: str | None) -> dict[str, Any]:
    x0, y0, x1, y1 = kutu
    govde: dict[str, Any] = {
        "textQuery": sorgu,
        "languageCode": "tr",
        "regionCode": "TR",
        "pageSize": 20,
        "locationRestriction": {"rectangle": {"low": {"latitude": y0, "longitude": x0},
                                              "high": {"latitude": y1, "longitude": x1}}},
    }
    if sayfa:
        govde["pageToken"] = sayfa
    r = oturum().post(API_URL, json=govde, timeout=30, headers={
        "X-Goog-Api-Key": anahtar, "X-Goog-FieldMask": ALAN_MASKESI, "Content-Type": "application/json"})
    if r.status_code == 200:
        return r.json()
    try:
        mesaj = r.json().get("error", {}).get("message", "")
    except ValueError:
        mesaj = r.text[:200]
    if r.status_code in (401, 403):
        raise GoogleHatasi("Google API anahtarı reddedildi. Google Cloud Console'da 'Places API (New)' "
                           f"etkin ve faturalandırma açık olmalı. Ayrıntı: {mesaj}")
    if r.status_code == 429:
        raise GoogleHatasi("Google API kota sınırına ulaşıldı (HTTP 429). Daha sonra tekrar deneyin.")
    raise GoogleHatasi(f"Google API hatası (HTTP {r.status_code}): {mesaj}")


def yerden_isletme(p: dict[str, Any], ipucu: str = "") -> Isletme | None:
    ad = " ".join(str((p.get("displayName") or {}).get("text") or "").split())
    konum = p.get("location") or {}
    if not ad or konum.get("latitude") is None:
        return None
    turler = [t for t in [p.get("primaryType")] + list(p.get("types") or []) if t]
    bilesen: dict[str, str] = {}
    for c in p.get("addressComponents") or []:
        for t in c.get("types") or []:
            bilesen.setdefault(t, c.get("longText") or c.get("shortText") or "")
    semt = (bilesen.get("administrative_area_level_4") or bilesen.get("neighborhood")
            or bilesen.get("sublocality_level_1") or bilesen.get("sublocality") or "")
    adres = (p.get("formattedAddress") or "").replace(", Türkiye", "").replace(", Turkey", "")
    return Isletme(
        kaynak="google",
        kaynak_id=p.get("id", ""),
        ad=ad,
        lat=float(konum["latitude"]),
        lon=float(konum["longitude"]),
        kategoriler=list(dict.fromkeys(turler)),
        kategori_etiketi=(p.get("primaryTypeDisplayName") or {}).get("text", "") or (turler[0] if turler else ""),
        adres=adres,
        semt=semt,
        ilce=bilesen.get("administrative_area_level_2", ""),
        il=bilesen.get("administrative_area_level_1", ""),
        posta_kodu=bilesen.get("postal_code", ""),
        telefonlar_ham=[x for x in (p.get("nationalPhoneNumber"), p.get("internationalPhoneNumber")) if x][:1],
        web_adresleri=[p["websiteUri"]] if p.get("websiteUri") else [],
        google_puan=p.get("rating"),
        yorum_sayisi=p.get("userRatingCount"),
        harita_linki=p.get("googleMapsUri", ""),
        durum=_DURUM.get(p.get("businessStatus", ""), ""),
        sektor_ipucu=ipucu,
    )


def _dortle(kutu: tuple[float, float, float, float]) -> list[tuple[float, float, float, float]]:
    x0, y0, x1, y1 = kutu
    xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
    return [(x0, y0, xm, ym), (xm, y0, x1, ym), (x0, ym, xm, y1), (xm, ym, x1, y1)]


def isletmeleri_getir(anahtar: str, alan: Alan, sorgular: list[tuple[str, str]], max_istek: int = 60,
                      log: Callable[[str], None] = lambda m: None) -> tuple[list[Isletme], int]:
    """sorgular: [(sektör_id, "berber"), ...]. (işletmeler, atılan istek sayısı) döndürür.

    Bir sorgu 60 sonuçla doluysa (Google'ın sınırı) alan dörde bölünüp tekrar aranır.
    """
    sonuc: dict[str, Isletme] = {}
    istek = 0
    for sektor_id, sorgu in sorgular:
        kuyruk = [(alan.bbox, 0)]
        while kuyruk:
            kutu, derinlik = kuyruk.pop(0)
            sayfa, adet = None, 0
            for _ in range(3):
                if istek >= max_istek:
                    log(f"Google istek sınırına ({max_istek}) ulaşıldı; kalan sorgular atlandı.")
                    return list(sonuc.values()), istek
                veri = _istek(anahtar, sorgu, kutu, sayfa)
                istek += 1
                for p in veri.get("places") or []:
                    isl = yerden_isletme(p, sektor_id)
                    adet += 1
                    if isl and alan.icinde_mi(isl.lon, isl.lat):
                        sonuc.setdefault(isl.kaynak_id or f"{isl.ad}|{isl.lat}|{isl.lon}", isl)
                sayfa = veri.get("nextPageToken")
                if not sayfa:
                    break
                time.sleep(0.3)
            if adet >= 60 and derinlik < 2:
                kuyruk.extend((k, derinlik + 1) for k in _dortle(kutu))
    return list(sonuc.values()), istek


def sorgu_listesi(sektorler: list[dict[str, Any]]) -> list[tuple[str, str]]:
    return [(s["id"], q) for s in sektorler for q in (s.get("google_sorgulari") or [])]

