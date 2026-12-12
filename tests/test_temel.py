"""Telefon, metin, geometri ve konum ayrıştırma."""
from __future__ import annotations

import struct

import pytest

from radar import konum
from radar.geometri import PoligonIndeksi, geojson_poligonlar, poligon_alani_km2, poligon_bbox, wkb_poligonlar
from radar.metin import anahtar_sade, desen_derle, kelime_eslesir, sade, slug
from radar.model import Alan, daire_bbox
from radar.telefon import ayikla, normalize, tel_linki, whatsapp_linki


# --- telefon ---------------------------------------------------------------

@pytest.mark.parametrize("ham, gorunen, mobil", [
    ("0532 123 45 67", "0532 123 45 67", True),
    ("+90 (532) 123-45-67", "0532 123 45 67", True),
    ("905321234567", "0532 123 45 67", True),
    ("0090 232 464 10 06", "0232 464 10 06", False),
    ("(0232) 464 10 06", "0232 464 10 06", False),
    ("2324641006", "0232 464 10 06", False),
])
def test_telefon_normalize(ham, gorunen, mobil):
    t = normalize(ham)
    assert t is not None
    assert t.gorunen == gorunen
    assert t.mobil is mobil
    assert t.e164.startswith("+90") and len(t.e164) == 13


def test_telefon_ozel_ve_gecersiz():
    t = normalize("444 1 444")
    assert t and t.ozel and not t.mobil and t.gorunen == "444 1 444"
    assert normalize("0850 222 33 44").ozel
    assert normalize("12345") is None
    assert normalize("") is None
    yabanci = normalize("+49 30 1234567")
    assert yabanci and not yabanci.mobil and yabanci.ulusal == ""


def test_telefon_ayikla_coklu_ve_tekillestirme():
    sonuc = ayikla(["0232 464 10 06 / 0532 123 45 67", "+905321234567", "0232 111 22 33 veya 0533 444 55 66"])
    assert [t.gorunen for t in sonuc] == ["0232 464 10 06", "0532 123 45 67", "0232 111 22 33", "0533 444 55 66"]


def test_whatsapp_sadece_cep():
    cep, sabit = normalize("0532 123 45 67"), normalize("0232 464 10 06")
    link = whatsapp_linki(cep, "Merhaba Ali & Veli")
    assert link.startswith("https://wa.me/905321234567?text=")
    assert "%26" in link and " " not in link
    assert whatsapp_linki(sabit, "x") == ""
    assert tel_linki(sabit) == "tel:+902324641006"


# --- metin ----------------------------------------------------------------

def test_sade_ve_slug():
    assert sade("Kuaför Şükrü & Oğlu") == "kuafor sukru oglu"
    assert sade("İZMİR ISPARTA") == "izmir isparta"
    assert slug("Kazımdirik Mahallesi") == "kazimdirik-mahallesi"
    assert slug("") == "isletme"


def test_kelime_eslesme_ve_desen():
    assert kelime_eslesir("erkek kuaforu ali", "kuafor")
    assert not kelime_eslesir("otopark", "oto$")
    assert kelime_eslesir("ali oto servis", "oto$")
    desen = desen_derle([anahtar_sade(x) for x in ["kuafor", "erkek kuafor", "bim$"]])
    assert desen.search("kadin erkek kuafor").group(1) == "erkek kuafor"
    assert desen.search("bimeks") is None
    assert desen.search("bim market").group(1) == "bim"
    assert desen_derle([]) is None


# --- geometri -------------------------------------------------------------

KARE = [[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0), (0.0, 0.0)]]
DELIKLI = [KARE[0], [(0.4, 0.4), (0.6, 0.4), (0.6, 0.6), (0.4, 0.6), (0.4, 0.4)]]


def _halka(noktalar):
    return struct.pack("<I", len(noktalar)) + b"".join(struct.pack("<dd", x, y) for x, y in noktalar)


def _poligon_wkb(halkalar, srid=None):
    tip = 3 | (0x20000000 if srid else 0)
    govde = struct.pack("<BI", 1, tip) + (struct.pack("<I", srid) if srid else b"")
    return govde + struct.pack("<I", len(halkalar)) + b"".join(_halka(h) for h in halkalar)


def test_wkb_poligon_ve_multipoligon():
    p = wkb_poligonlar(_poligon_wkb(DELIKLI))
    assert len(p) == 1 and len(p[0]) == 2 and p[0][0][1] == (1.0, 0.0)
    ewkb = wkb_poligonlar(_poligon_wkb(KARE, srid=4326))
    assert ewkb and ewkb[0][0][2] == (1.0, 1.0)
    coklu = struct.pack("<BII", 1, 6, 2) + _poligon_wkb(KARE) + _poligon_wkb(DELIKLI)
    assert len(wkb_poligonlar(coklu)) == 2


def test_poligon_icinde_delik_ve_bbox():
    indeks = PoligonIndeksi([DELIKLI])
    assert indeks.icinde(0.2, 0.2)
    assert not indeks.icinde(0.5, 0.5)       # delikte
    assert not indeks.icinde(1.5, 0.5)
    assert poligon_bbox([DELIKLI]) == (0.0, 0.0, 1.0, 1.0)
    geo = geojson_poligonlar({"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]})
    assert len(geo) == 1


def test_alan_hesabi():
    kucuk = [[[(27.0, 38.0), (27.01, 38.0), (27.01, 38.01), (27.0, 38.01), (27.0, 38.0)]]]
    assert poligon_alani_km2(kucuk) == pytest.approx(0.97, abs=0.02)
    daire = Alan(ad="x", lat=38.46, lon=27.21, bbox=daire_bbox(38.46, 27.21, 1000), yaricap_m=1000)
    assert daire.alan_km2 == pytest.approx(3.14, abs=0.01)
    assert daire.icinde_mi(27.21, 38.465)          # ~550 m kuzey
    assert not daire.icinde_mi(27.21, 38.475)      # ~1,7 km kuzey


# --- konum ----------------------------------------------------------------

@pytest.mark.parametrize("metin, beklenen", [
    ("38.4662, 27.2192", (38.4662, 27.2192)),
    ("38,4662 27,2192", (38.4662, 27.2192)),
    ("38.4662;27.2192", (38.4662, 27.2192)),
    ("38.4662° N, 27.2192° E", (38.4662, 27.2192)),
])
def test_koordinat_coz(metin, beklenen):
    assert konum.koordinat_coz(metin) == pytest.approx(beklenen)


@pytest.mark.parametrize("metin", ["Bornova, İzmir", "38.4", "100, 200", ""])
def test_koordinat_degil(metin):
    assert konum.koordinat_coz(metin) is None


def test_harita_linki():
    uzun = ("https://www.google.com/maps/place/Ege+%C3%9Cniversitesi/@38.4580,27.2200,15z/"
            "data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d38.4562!4d27.2273")
    s = konum.harita_linki_coz(uzun, kisa_link_coz=False)
    assert (s["lat"], s["lon"]) == (38.4562, 27.2273)
    assert s["ad"] == "Ege Üniversitesi"
    s = konum.harita_linki_coz("https://www.google.com/maps/@38.4371,27.1421,16z", kisa_link_coz=False)
    assert (s["lat"], s["lon"]) == (38.4371, 27.1421) and 300 <= s["yaricap"] <= 5000
    s = konum.harita_linki_coz("https://maps.google.com/?q=38.43,27.14", kisa_link_coz=False)
    assert (s["lat"], s["lon"]) == (38.43, 27.14)
    assert konum.harita_linki_coz("Bornova, İzmir") is None


def test_kisa_ad():
    assert konum.kisa_ad("Kazımdirik Mahallesi") == "Kazımdirik"
    assert konum.kisa_ad("Bornova") == "Bornova"
    assert konum.kisa_ad("Mahallesi") == "Mahallesi"
