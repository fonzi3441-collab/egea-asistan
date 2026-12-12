"""Aynı işletmenin tekrar eden / farklı kaynaklardan gelen kayıtlarını tek kayıtta birleştirir.

Aynı sayılma kuralları (hepsi mesafe sınırlı):
  - aynı telefon (444/0850 gibi çağrı merkezi numaraları hariç), 50 m içinde ya da ad benzerse 1 km içinde
  - ad benzerliği >= 0.88, 120 m içinde (ya da biri diğerini içeriyor, 60 m içinde)
  - aynı kendi web sitesi, 250 m içinde
"""
from __future__ import annotations

import math
from collections import defaultdict
from difflib import SequenceMatcher
from typing import Callable

from .metin import sade
from .model import Isletme
from .web import alan_adi

_GENEL = {"ltd", "sti", "tic", "san", "as", "ve", "limited", "sirketi", "ticaret", "sanayi", "subesi",
          "sube", "magazasi", "magaza", "ins", "insaat", "paz", "pazarlama", "ith", "ihr", "gida", "a", "s"}
_KAYNAK_ONCELIK = {"google": 0, "overture": 1, "osm": 2}
_HUCRE = 0.0015


def ad_anahtari(ad: str) -> str:
    return " ".join(w for w in sade(ad).split() if w not in _GENEL)


def _yakin_m(a: Isletme, b: Isletme) -> float:
    kx = 111320.0 * math.cos(math.radians((a.lat + b.lat) / 2))
    return math.hypot((a.lon - b.lon) * kx, (a.lat - b.lat) * 110574.0)


def ad_benzer(a: str, b: str, esik: float = 0.88) -> bool:
    if not a or not b:
        return False
    if a == b:
        return True
    sm = SequenceMatcher(None, a, b)
    return sm.real_quick_ratio() >= esik and sm.quick_ratio() >= esik and sm.ratio() >= esik


class _Birlik:
    def __init__(self, n: int):
        self.ebeveyn = list(range(n))

    def bul(self, i: int) -> int:
        while self.ebeveyn[i] != i:
            self.ebeveyn[i] = self.ebeveyn[self.ebeveyn[i]]
            i = self.ebeveyn[i]
        return i

    def birlestir(self, a: int, b: int) -> None:
        ra, rb = self.bul(a), self.bul(b)
        if ra != rb:
            self.ebeveyn[max(ra, rb)] = min(ra, rb)


def ayni_isletme_ciftleri(liste: list[Isletme]) -> list[tuple[int, int]]:
    anahtarlar = [ad_anahtari(i.ad) for i in liste]
    ciftler: set[tuple[int, int]] = set()

    # 1) Konum ızgarası + ad benzerliği
    izgara: dict[tuple[int, int], list[int]] = defaultdict(list)
    for n, i in enumerate(liste):
        izgara[(int(i.lat / _HUCRE), int(i.lon / _HUCRE))].append(n)
    for (gx, gy), uyeler in izgara.items():
        komsular = [m for dx in (-1, 0, 1) for dy in (-1, 0, 1) for m in izgara.get((gx + dx, gy + dy), [])]
        for n in uyeler:
            a = anahtarlar[n]
            for m in komsular:
                if m <= n:
                    continue
                b = anahtarlar[m]
                if not a or not b:
                    continue
                d = _yakin_m(liste[n], liste[m])
                if d > 120:
                    continue
                if ad_benzer(a, b) or (d <= 60 and min(len(a), len(b)) >= 5 and (a in b or b in a)):
                    ciftler.add((n, m))

    # 2) Aynı telefon
    telefon: dict[str, list[int]] = defaultdict(list)
    for n, i in enumerate(liste):
        for t in i.telefonlar:
            if not t.ozel:
                telefon[t.e164].append(n)
    for uyeler in telefon.values():
        if len(uyeler) > 12:  # aynı numarayı paylaşan çok kayıt: büyük olasılıkla merkez numarası
            continue
        for x in range(len(uyeler)):
            for y in range(x + 1, len(uyeler)):
                n, m = uyeler[x], uyeler[y]
                d = _yakin_m(liste[n], liste[m])
                if d <= 50 or (d <= 1000 and ad_benzer(anahtarlar[n], anahtarlar[m], 0.6)):
                    ciftler.add((n, m))

    # 3) Aynı kendi web sitesi
    site: dict[str, list[int]] = defaultdict(list)
    for n, i in enumerate(liste):
        if i.web and i.web_turu == "kendi":
            site[alan_adi(i.web)].append(n)
    for uyeler in site.values():
        if len(uyeler) > 12:
            continue
        for x in range(len(uyeler)):
            for y in range(x + 1, len(uyeler)):
                n, m = uyeler[x], uyeler[y]
                if _yakin_m(liste[n], liste[m]) <= 250:
                    ciftler.add((n, m))
    return sorted(ciftler)


def _birles(grup: list[Isletme]) -> Isletme:
    grup = sorted(grup, key=lambda i: (_KAYNAK_ONCELIK.get(i.kaynak, 9), -(i.guven or 0),
                                       -len(i.telefonlar_ham) - len(i.web_adresleri)))
    taban = grup[0]
    for d in grup[1:]:
        for alan in ("telefonlar_ham", "e_postalar", "web_adresleri", "sosyal_adresler", "kategoriler", "kaynaklar"):
            hedef = getattr(taban, alan)
            for v in getattr(d, alan):
                if v not in hedef:
                    hedef.append(v)
        for alan in ("semt", "ilce", "il", "posta_kodu", "marka", "sektor_ipucu", "kategori_etiketi", "ust_kategori"):
            if not getattr(taban, alan) and getattr(d, alan):
                setattr(taban, alan, getattr(d, alan))
        if len(d.adres) > len(taban.adres) and taban.kaynak != "google":
            taban.adres = d.adres
        if taban.google_puan is None and d.google_puan is not None:
            taban.google_puan, taban.yorum_sayisi = d.google_puan, d.yorum_sayisi
        if d.kaynak == "google" and d.harita_linki:
            taban.harita_linki = d.harita_linki
        if d.guven is not None and (taban.guven is None or d.guven > taban.guven):
            taban.guven = d.guven
        if not taban.durum and d.durum:
            taban.durum = d.durum
    return taban


def birlestir(liste: list[Isletme], hazirla: Callable[[Isletme], None] | None = None) -> tuple[list[Isletme], int]:
    """(birleşmiş liste, birleştirilen kayıt sayısı). `hazirla` birleşen kayıtları yeniden işler
    (telefon ve web değerlendirmesini birleşik bilgilerle tekrar yapmak için)."""
    if not liste:
        return [], 0
    birlik = _Birlik(len(liste))
    for a, b in ayni_isletme_ciftleri(liste):
        birlik.birlestir(a, b)
    gruplar: dict[int, list[Isletme]] = defaultdict(list)
    for n, i in enumerate(liste):
        gruplar[birlik.bul(n)].append(i)
    sonuc = []
    for kok in sorted(gruplar):
        grup = gruplar[kok]
        if len(grup) == 1:
            sonuc.append(grup[0])
            continue
        b = _birles(grup)
        if hazirla:
            hazirla(b)
        sonuc.append(b)
    return sonuc, len(liste) - len(sonuc)
