"""Sektör bilgi tabanı: işletmeyi sektöre atama, hariç tutma (kamu, zincir, rakip...) ve
duruma göre çözüm önerme."""
from __future__ import annotations

import re
from collections import defaultdict
from pathlib import Path
from typing import Any, Optional

import yaml

from .ayarlar import VERI
from .metin import anahtar_sade, desen_derle, kelime_eslesir, sade
from .model import Isletme
from .web import alan_adi

GUCLU_PUAN = 200
ZAYIF_PUAN = 40
ANA_KATEGORI_PUAN = 80
YAN_KATEGORI_PUAN = 50
SORGU_IPUCU_PUAN = 30

_OKUL_KATEGORILERI = {"elementary_school", "middle_school", "high_school", "school", "primary_school",
                      "secondary_school", "amenity=school"}
_OKUL_KELIMELERI = {"ilkokulu", "ortaokulu", "lisesi"}
_HASTANE_ISTISNA = ("veteriner", "hayvan", "pet ", "vet ")
_SITE_COZUMLERI = {"web_sitesi", "site_yenileme"}


class Bilgi:
    """veri/sektorler.yaml ve veri/kurallar.yaml dosyalarının derlenmiş hali."""

    def __init__(self, sektorler_yolu: str | Path | None = None, kurallar_yolu: str | Path | None = None):
        with open(sektorler_yolu or VERI / "sektorler.yaml", encoding="utf-8") as f:
            self.sektorler: list[dict[str, Any]] = yaml.safe_load(f)["sektorler"]
        with open(kurallar_yolu or VERI / "kurallar.yaml", encoding="utf-8") as f:
            self.kurallar: dict[str, Any] = yaml.safe_load(f)
        self.sozluk = {s["id"]: s for s in self.sektorler}
        if "diger" not in self.sozluk:
            raise ValueError("sektorler.yaml içinde 'diger' sektörü olmalı")
        self.web = self.kurallar.get("web") or {}
        self.genel_cozumler: list[dict[str, Any]] = self.kurallar.get("genel_cozumler") or []
        self._derle()

    def _derle(self) -> None:
        self._eslesme = []
        for s in self.sektorler:
            e = s.get("eslesme") or {}
            guclu = [anahtar_sade(k) for k in e.get("guclu") or []]
            self._eslesme.append((
                s["id"],
                desen_derle(guclu),
                desen_derle([anahtar_sade(k) for k in e.get("zayif") or []]),
                {str(k).strip().lower() for k in e.get("kategoriler") or []},
                [g for g in (x.rstrip("$") for x in guclu) if len(g) >= 4 and " " not in g],
            ))
        h = self.kurallar.get("haric_tut") or {}
        liste = lambda ad: [str(x) for x in (h.get(ad) or [])]  # noqa: E731
        self.haric_ust = {k.lower() for k in liste("ust_kategoriler")}
        self.haric_kategoriler = {k.lower() for k in liste("kategoriler")}
        self.haric_isim = desen_derle([anahtar_sade(k) for k in liste("isim_kelimeleri")])
        self.eczane_kategoriler = {k.lower() for k in liste("eczane_kategorileri")}
        self.eczane_isim = desen_derle([anahtar_sade(k) for k in liste("eczane_kelimeleri")])
        self.rakip_kategoriler = {k.lower() for k in liste("rakip_kategoriler")}
        self.rakip_isim = desen_derle([anahtar_sade(k) for k in liste("rakip_kelimeleri")])
        self.rakip_istisna = desen_derle([anahtar_sade(k) for k in liste("rakip_istisna_kelimeleri")])
        zincirler = [anahtar_sade(k) for k in liste("zincir_isimleri")]
        self.zincir_basta = desen_derle(zincirler, basta=True)
        self.zincir_her_yerde = desen_derle([z for z in zincirler if " " in z or len(z.rstrip("$")) >= 6])
        self.zincir_kelime = desen_derle([anahtar_sade(k) for k in liste("zincir_kelimeleri")])
        self.zincir_alan = [k.lower().strip() for k in liste("zincir_alan_adlari")]
        self.zincir_esik = int(h.get("zincir_ortak_site_esigi") or 3)

    # --- sektör arama ---
    def sektor(self, sid: str) -> dict[str, Any]:
        return self.sozluk.get(sid) or self.sozluk["diger"]

    def sektor_bul(self, metin: str) -> Optional[dict[str, Any]]:
        """'berber', 'kuafor', 'mobilya', 'Restoran & Lokanta' gibi girdilerden sektörü bulur."""
        a = sade(metin)
        if not a:
            return None
        for s in self.sektorler:
            if a == sade(s["id"]) or a in (sade(t) for t in s.get("takma_adlar") or []):
                return s
        for s in self.sektorler:
            adlar = [sade(s["id"]), sade(s["ad"])] + [sade(t) for t in s.get("takma_adlar") or []]
            if any(x.startswith(a) or kelime_eslesir(x, a) for x in adlar):
                return s
        return None

    def sektor_listesi(self, metin: str | None) -> list[str]:
        """'berber,mobilya' -> ['berber', 'mobilya_dekor'] (bulunamayanlar için ValueError)."""
        if not metin:
            return []
        sonuc, bulunamayan = [], []
        for parca in re.split(r"[,;]+", metin):
            if not parca.strip():
                continue
            s = self.sektor_bul(parca)
            if s:
                if s["id"] not in sonuc:
                    sonuc.append(s["id"])
            else:
                bulunamayan.append(parca.strip())
        if bulunamayan:
            raise ValueError("Tanınmayan sektör: " + ", ".join(bulunamayan)
                             + ". Liste için: python isletme_bul.py --sektorler")
        return sonuc


# ---------------------------------------------------------------------------
# Sınıflandırma
# ---------------------------------------------------------------------------

def sektor_puanlari(isl: Isletme, bilgi: Bilgi, ipucu: str = "") -> dict[str, int]:
    ad = sade(isl.ad)
    kategoriler = [k.lower() for k in isl.kategoriler if k]
    ana = kategoriler[0] if kategoriler else ""
    yan = set(kategoriler[1:])
    puanlar: dict[str, int] = {}
    for sid, guclu, zayif, kats, _ in bilgi._eslesme:
        p = 0
        if guclu and guclu.search(ad):
            p += GUCLU_PUAN
        elif zayif and zayif.search(ad):
            p += ZAYIF_PUAN
        if ana and ana in kats:
            p += ANA_KATEGORI_PUAN
        elif yan & kats:
            p += YAN_KATEGORI_PUAN
        if ipucu and ipucu == sid:
            p += SORGU_IPUCU_PUAN
        if p:
            puanlar[sid] = p
    if not puanlar:
        # "nekkbeautymakeup", "35tattoostudio" gibi bitişik (Instagram kullanıcı adı) isimler
        uzunlar = [t for t in ad.split() if len(t) >= 10]
        if uzunlar:
            for sid, _, _, _, kelimeler in bilgi._eslesme:
                if any(k in t for t in uzunlar for k in kelimeler):
                    puanlar[sid] = GUCLU_PUAN // 2
                    break
    return puanlar


def sektor_belirle(isl: Isletme, bilgi: Bilgi, ipucu: str = "") -> str:
    puanlar = sektor_puanlari(isl, bilgi, ipucu)
    if not puanlar:
        sid = "diger"
    else:
        sira = {s["id"]: n for n, s in enumerate(bilgi.sektorler)}
        sid = max(puanlar, key=lambda k: (puanlar[k], -sira[k]))
    s = bilgi.sektor(sid)
    isl.sektor_id, isl.sektor_adi = s["id"], s["ad"]
    return sid


def _zincir_ismi_mi(ad_sade: str, bilgi: "Bilgi") -> str:
    for desen in (bilgi.zincir_basta, bilgi.zincir_her_yerde):
        m = desen.search(ad_sade) if desen else None
        if m:
            return m.group(1)
    return ""


def haric_nedeni(isl: Isletme, bilgi: Bilgi, min_guven: float = 0.0) -> str:
    """İşletme hedef listeye alınmayacaksa nedenini döndürür, alınacaksa boş metin."""
    ad = sade(isl.ad)
    kategoriler = [k.lower() for k in isl.kategoriler if k]
    ana = kategoriler[0] if kategoriler else ""
    ozel = ad.startswith("ozel ")

    if isl.durum == "kalici_kapali":
        return "Kalıcı olarak kapanmış"
    if isl.ust_kategori and isl.ust_kategori.lower() in bilgi.haric_ust and not (ozel and ana in _OKUL_KATEGORILERI):
        return "Kamu / kurum / ibadet yeri / doğal alan"
    if ana in bilgi.haric_kategoriler and not (ozel and ana in _OKUL_KATEGORILERI):
        return "Kamu / kurum / ibadet yeri / büyük kuruluş"
    for m in (bilgi.haric_isim.finditer(ad) if bilgi.haric_isim else ()):
        cekirdek = m.group(1)
        if ozel and cekirdek in _OKUL_KELIMELERI:
            continue
        if cekirdek == "hastanesi" and any(x in ad + " " for x in _HASTANE_ISTISNA):
            continue
        return "Kamu / kurum (isimden)"
    if ana in bilgi.eczane_kategoriler or (bilgi.eczane_isim and bilgi.eczane_isim.search(ad)):
        return "Eczane (meslek kuralları tanıtımı kısıtlıyor)"
    rakip_kat = ana in bilgi.rakip_kategoriler
    rakip_ad = bool(bilgi.rakip_isim and bilgi.rakip_isim.search(ad))
    if (rakip_kat or rakip_ad) and not (bilgi.rakip_istisna and bilgi.rakip_istisna.search(ad)):
        return "Rakip (web/yazılım/reklam ajansı)"
    zincir = _zincir_ismi_mi(ad, bilgi)
    if zincir:
        return f"Zincir / marka şubesi ({zincir})"
    if bilgi.zincir_kelime and bilgi.zincir_kelime.search(ad):
        return "Zincir / yetkili bayi-servis"
    if isl.marka:
        return f"Zincir / marka şubesi ({isl.marka})"
    if isl.web:
        alan = alan_adi(isl.web)
        if any(alan == z or alan.endswith("." + z) for z in bilgi.zincir_alan):
            return f"Zincir / marka şubesi ({alan})"
    if min_guven and isl.guven is not None and isl.guven < min_guven:
        return f"Düşük veri güveni ({isl.guven:.2f}); kayıt eski veya hatalı olabilir"
    return ""


def ortak_site_zincirleri(isletmeler: list[Isletme], esik: int) -> int:
    """Aynı kendi web sitesini paylaşan >= esik farklı işletmeyi zincir olarak işaretler."""
    gruplar: dict[str, set[str]] = defaultdict(set)
    for i in isletmeler:
        if i.web and i.web_turu == "kendi" and not i.haric_nedeni:
            gruplar[alan_adi(i.web)].add(sade(i.ad))
    zincir_alanlari = {a for a, adlar in gruplar.items() if a and len(adlar) >= esik}
    sayi = 0
    for i in isletmeler:
        if not i.haric_nedeni and i.web and alan_adi(i.web) in zincir_alanlari:
            i.haric_nedeni = f"Zincir / çok şubeli marka ({alan_adi(i.web)} sitesini {esik}+ şube paylaşıyor)"
            sayi += 1
    return sayi


# ---------------------------------------------------------------------------
# Çözüm önerisi
# ---------------------------------------------------------------------------

def durum_anahtarlari(isl: Isletme) -> set[str]:
    if isl.web_durumu != "var":
        return {"yok"}
    d = {"var"}
    if isl.site_degerlendirme == "sorunlu":
        d.add("sorunlu")
    elif isl.site_degerlendirme == "calismiyor":
        d.add("calismiyor")
    return d


def bolge_doldur(metin: str, bolge: str) -> str:
    return (metin or "").replace("{bolge}", bolge or "bölgeniz").replace("{firma}", "işletmeniz")


def cozum_oner(isl: Isletme, bilgi: Bilgi, adet: int | None = 3) -> list[dict[str, Any]]:
    """Sektöre özel + genel çözümleri işletmenin web durumuna göre süzüp önceliğe göre sıralar."""
    s = bilgi.sektor(isl.sektor_id or "diger")
    durumlar = durum_anahtarlari(isl)
    uygun = lambda c: not c.get("durum") or bool(set(c["durum"]) & durumlar)  # noqa: E731

    adaylar: list[tuple[int, int, int, dict[str, Any]]] = []
    sektor_durumlari: set[str] = set()
    for n, c in enumerate(s.get("cozumler") or []):
        if uygun(c):
            adaylar.append((int(c.get("oncelik", 5)), 0, n, {**c, "kaynak": "sektor"}))
            sektor_durumlari.update(c.get("durum") or [])
    for n, c in enumerate(bilgi.genel_cozumler):
        if not uygun(c):
            continue
        # Sektörün kendi "site" çözümü varsa genel site çözümünü tekrar önermeyelim
        if c.get("id") in _SITE_COZUMLERI and set(c.get("durum") or []) & sektor_durumlari & durumlar:
            continue
        adaylar.append((int(c.get("oncelik", 5)), 1, n, {**c, "kaynak": "genel"}))
    adaylar.sort(key=lambda t: t[:3])
    sonuc = []
    for _, _, _, c in adaylar:
        c = dict(c)
        for alan in ("ad", "aciklama", "fayda"):
            c[alan] = bolge_doldur(str(c.get(alan, "")), isl.bolge)
        sonuc.append(c)
    return sonuc[:adet] if adet else sonuc
