"""OpenStreetMap (Overpass API) – ücretsiz ve anahtarsız ek kaynak.

OSM'de esnafın telefonu/web adresi Overture'a göre daha az ama bazı bölgelerde (özellikle
gönüllülerin aktif olduğu şehir merkezlerinde) tamamlayıcı bilgi verir. Veri © OpenStreetMap
katkıcıları, ODbL lisansı.
"""
from __future__ import annotations

from typing import Any, Callable

import requests

from ..model import Alan, Isletme
from .http import oturum

SUNUCULAR = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
)
ANAHTARLAR = ("shop", "amenity", "craft", "office", "tourism", "leisure", "healthcare", "club")
ATIF = "© OpenStreetMap katkıcıları (ODbL)"


def sorgu_metni(alan: Alan, zaman_asimi: int = 90) -> str:
    x0, y0, x1, y1 = alan.bbox
    kutu = f"{y0:.6f},{x0:.6f},{y1:.6f},{x1:.6f}"
    parcalar = "".join(f'nwr["name"]["{k}"]({kutu});' for k in ANAHTARLAR)
    return f"[out:json][timeout:{zaman_asimi}];({parcalar});out center tags;"


def _profil(deger: str, kok: str) -> str:
    deger = deger.strip()
    if not deger:
        return ""
    if deger.startswith("http") or "." in deger.split("/")[0]:
        return deger
    return f"https://{kok}/{deger.lstrip('@')}"


def ogeden_isletme(o: dict[str, Any]) -> Isletme | None:
    t = o.get("tags") or {}
    ad = " ".join(str(t.get("name") or "").split())
    if not ad:
        return None
    if o.get("type") == "node":
        lat, lon = o.get("lat"), o.get("lon")
    else:
        merkez = o.get("center") or {}
        lat, lon = merkez.get("lat"), merkez.get("lon")
    if lat is None or lon is None:
        return None
    kategoriler = [f"{k}={t[k]}" for k in ANAHTARLAR if t.get(k)]
    if t.get("cuisine"):
        kategoriler.append(f"cuisine={t['cuisine']}")

    def coklu(*anahtarlar: str) -> list[str]:
        sonuc = []
        for a in anahtarlar:
            for v in str(t.get(a) or "").split(";"):
                if v.strip():
                    sonuc.append(v.strip())
        return sonuc

    sosyal = [_profil(v, "instagram.com") for v in coklu("contact:instagram", "instagram")]
    sosyal += [_profil(v, "facebook.com") for v in coklu("contact:facebook", "facebook")]
    sokak = " ".join(x for x in (t.get("addr:street"), t.get("addr:housenumber")) if x)
    semt = t.get("addr:neighbourhood") or t.get("addr:suburb") or t.get("addr:quarter") or ""
    ilce = t.get("addr:district") or t.get("addr:town") or ""
    il = t.get("addr:province") or t.get("addr:city") or ""
    adres = ", ".join(x for x in (sokak, semt, ilce, il) if x)
    durum = ""
    if t.get("opening_hours") == "closed" or t.get("disused") == "yes":
        durum = "kalici_kapali"
    return Isletme(
        kaynak="osm",
        kaynak_id=f"{o.get('type')}/{o.get('id')}",
        ad=ad,
        lat=float(lat),
        lon=float(lon),
        kategoriler=kategoriler,
        kategori_etiketi=kategoriler[0] if kategoriler else "",
        adres=adres,
        semt=semt,
        ilce=ilce,
        il=il,
        posta_kodu=t.get("addr:postcode", ""),
        telefonlar_ham=coklu("phone", "contact:phone", "mobile", "contact:mobile"),
        e_postalar=coklu("email", "contact:email"),
        web_adresleri=coklu("website", "contact:website", "url"),
        sosyal_adresler=[s for s in sosyal if s],
        harita_linki=f"https://www.google.com/maps/search/?api=1&query={float(lat):.6f}%2C{float(lon):.6f}",
        durum=durum,
        marka=(t.get("brand") or t.get("brand:wikidata") or "").strip(),
    )


def isletmeleri_getir(alan: Alan, log: Callable[[str], None] = lambda m: None) -> list[Isletme]:
    sorgu = sorgu_metni(alan)
    son_hata: Exception | None = None
    for sunucu in SUNUCULAR:
        try:
            r = oturum().post(sunucu, data={"data": sorgu}, timeout=120)
            if r.status_code in (429, 504):
                son_hata = RuntimeError(f"{sunucu} yoğun (HTTP {r.status_code})")
                continue
            r.raise_for_status()
            ogeler = r.json().get("elements") or []
            break
        except (requests.RequestException, ValueError) as h:
            son_hata = h
            continue
    else:
        raise RuntimeError(f"OpenStreetMap (Overpass) sunucularına ulaşılamadı: {son_hata}")
    sonuc = []
    for o in ogeler:
        isl = ogeden_isletme(o)
        if isl and alan.icinde_mi(isl.lon, isl.lat):
            sonuc.append(isl)
    return sonuc
