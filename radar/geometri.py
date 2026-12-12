"""Basit geometri: WKB çözümleme, hızlı nokta-poligon testi, alan hesabı (ek kütüphane gerektirmez)."""
from __future__ import annotations

import math
import struct
from typing import Iterable

Halka = list[tuple[float, float]]
Poligon = list[Halka]


def wkb_poligonlar(veri: bytes) -> list[Poligon]:
    """WKB Polygon / MultiPolygon (/GeometryCollection) -> [poligon][halka][(lon, lat)]"""
    sonuc: list[Poligon] = []

    def oku(ofset: int) -> int:
        sira = "<" if veri[ofset] == 1 else ">"
        ofset += 1
        (tip,) = struct.unpack_from(sira + "I", veri, ofset)
        ofset += 4
        if tip & 0xE0000000:  # EWKB bayrakları
            z, m = bool(tip & 0x80000000), bool(tip & 0x40000000)
            if tip & 0x20000000:  # SRID
                ofset += 4
            temel = tip & 0x0FFFFFFF
        else:  # ISO: 1003 = Polygon Z, 2003 = Polygon M, 3003 = Polygon ZM
            z, m = (tip // 1000) in (1, 3), (tip // 1000) in (2, 3)
            temel = tip % 1000
        boyut = 2 + int(z) + int(m)
        nokta_bayt = 8 * boyut

        def halka_oku(o: int) -> tuple[Halka, int]:
            (n,) = struct.unpack_from(sira + "I", veri, o)
            o += 4
            noktalar = []
            for k in range(n):
                x, y = struct.unpack_from(sira + "dd", veri, o + k * nokta_bayt)
                noktalar.append((x, y))
            return noktalar, o + n * nokta_bayt

        if temel == 3:
            (n_halka,) = struct.unpack_from(sira + "I", veri, ofset)
            ofset += 4
            poligon: Poligon = []
            for _ in range(n_halka):
                halka, ofset = halka_oku(ofset)
                poligon.append(halka)
            if poligon:
                sonuc.append(poligon)
            return ofset
        if temel in (6, 7):
            (n,) = struct.unpack_from(sira + "I", veri, ofset)
            ofset += 4
            for _ in range(n):
                ofset = oku(ofset)
            return ofset
        if temel == 1:
            return ofset + nokta_bayt
        if temel == 2:
            _, ofset = halka_oku(ofset)
            return ofset
        if temel in (4, 5):
            (n,) = struct.unpack_from(sira + "I", veri, ofset)
            ofset += 4
            for _ in range(n):
                ofset = oku(ofset)
            return ofset
        raise ValueError(f"Desteklenmeyen WKB tipi: {tip}")

    oku(0)
    return sonuc


def geojson_poligonlar(geo: dict) -> list[Poligon]:
    tip = (geo or {}).get("type")
    koor = (geo or {}).get("coordinates") or []
    if tip == "Polygon":
        return [[[(float(x), float(y)) for x, y, *_ in halka] for halka in koor]]
    if tip == "MultiPolygon":
        return [[[(float(x), float(y)) for x, y, *_ in halka] for halka in p] for p in koor]
    if tip == "GeometryCollection":
        return [p for g in geo.get("geometries") or [] for p in geojson_poligonlar(g)]
    return []


def poligon_bbox(poligonlar: Iterable[Poligon]) -> tuple[float, float, float, float]:
    xs, ys = [], []
    for p in poligonlar:
        for x, y in p[0]:
            xs.append(x)
            ys.append(y)
    return (min(xs), min(ys), max(xs), max(ys))


def poligon_alani_km2(poligonlar: Iterable[Poligon]) -> float:
    """Eşdikdörtgen izdüşümünde shoelace; ilçe/mahalle ölçeğinde yeterince doğru."""
    toplam = 0.0
    for p in poligonlar:
        for n, halka in enumerate(p):
            if len(halka) < 3:
                continue
            orta = math.radians(sum(y for _, y in halka) / len(halka))
            kx, ky = 111.32 * math.cos(orta), 110.57
            a = 0.0
            for (x1, y1), (x2, y2) in zip(halka, halka[1:] + halka[:1]):
                a += (x1 * kx) * (y2 * ky) - (x2 * kx) * (y1 * ky)
            toplam += abs(a) / 2 * (1 if n == 0 else -1)
    return max(0.0, toplam)


class PoligonIndeksi:
    """Çok köşeli sınırlar için hızlı nokta testi: kenarlar yatay şeritlere dağıtılır,
    her nokta sadece kendi şeridindeki kenarlarla test edilir (çift-tek kuralı)."""

    def __init__(self, poligonlar: list[Poligon], seritler: int = 512):
        kenarlar = []
        for p in poligonlar:
            for halka in p:
                if len(halka) < 3:
                    continue
                for (x1, y1), (x2, y2) in zip(halka, halka[1:] + halka[:1]):
                    if y1 != y2:
                        kenarlar.append((x1, y1, x2, y2))
        self.bos = not kenarlar
        if self.bos:
            return
        self.y0 = min(min(k[1], k[3]) for k in kenarlar)
        self.y1 = max(max(k[1], k[3]) for k in kenarlar)
        self.n = max(1, min(seritler, len(kenarlar) // 4 or 1))
        self.h = (self.y1 - self.y0) / self.n or 1e-12
        self.seritler: list[list[tuple[float, float, float, float]]] = [[] for _ in range(self.n)]
        for k in kenarlar:
            a = int((min(k[1], k[3]) - self.y0) / self.h)
            b = int((max(k[1], k[3]) - self.y0) / self.h)
            for i in range(max(0, a), min(self.n - 1, b) + 1):
                self.seritler[i].append(k)

    def icinde(self, x: float, y: float) -> bool:
        if self.bos or y < self.y0 or y > self.y1:
            return False
        i = min(self.n - 1, int((y - self.y0) / self.h))
        icinde = False
        for x1, y1, x2, y2 in self.seritler[i]:
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                icinde = not icinde
        return icinde
