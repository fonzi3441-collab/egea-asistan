"""Web sınıflandırma, site analizi, sektör eşleştirme, eleme, birleştirme ve puanlama."""
from __future__ import annotations

import pytest

from conftest import isletme
from radar.birlestir import birlestir
from radar.sektor import cozum_oner, haric_nedeni, sektor_belirle
from radar.skor import geri_donus_ayi, isletmeyi_puanla, paket_fiyatlari, para
from radar.telefon import ayikla
from radar.web import (alan_adi, degerlendirme, eposta_ayikla, html_analiz, normalize_url, olasi_site,
                       url_sinifla, web_degerlendir)


def hazirla(i, bilgi):
    web_degerlendir(i, bilgi.web)
    i.telefonlar = ayikla(i.telefonlar_ham)
    return i


# --- web -------------------------------------------------------------------

def test_normalize_url_ve_alan_adi():
    assert normalize_url("www.Firma.com.tr/iletisim") == "http://www.firma.com.tr/iletisim"
    assert normalize_url("info@firma.com") == ""
    assert normalize_url("javascript:void(0)") == ""
    assert normalize_url("tel:+905321234567") == ""
    assert alan_adi("https://www.firma.com.tr/iletisim") == "firma.com.tr"
    assert alan_adi("https://m.facebook.com/x") == "facebook.com"


@pytest.mark.parametrize("url, tur", [
    ("http://firma.com.tr", "kendi"),
    ("https://ornek.wixsite.com/berber", "ucretsiz"),
    ("https://ali-berber.business.site", "kapanmis"),
    ("https://www.instagram.com/aliberber", "sosyal"),
    ("https://www.yemeksepeti.com/restaurant/x", "platform"),
    ("http://gmail.com", "gecersiz"),
])
def test_url_sinifla(bilgi, url, tur):
    assert url_sinifla(url, bilgi.web)[0] == tur


def test_web_degerlendir_turleri(bilgi):
    a = hazirla(isletme("Ali Berber", web_adresleri=["https://www.instagram.com/aliberber"]), bilgi)
    assert a.web_durumu == "yok" and "Instagram" in a.sosyal
    b = hazirla(isletme("Veli Berber", web_adresleri=["https://veli.wixsite.com/berber"]), bilgi)
    assert b.web_durumu == "var" and b.web_turu == "ucretsiz"
    c = hazirla(isletme("Can Berber", web_adresleri=["https://can-berber.business.site"]), bilgi)
    assert c.web_durumu == "yok" and c.eski_site
    d = hazirla(isletme("Ege Mobilya", e_postalar=["info@egemobilya.com.tr"]), bilgi)
    assert d.web_durumu == "yok" and olasi_site(d, bilgi.web) == "http://egemobilya.com.tr"
    e = hazirla(isletme("Ege Mobilya", e_postalar=["egemobilya@gmail.com"]), bilgi)
    assert not e.olasi_site


def test_html_analiz_sorunlu_site():
    html = ("<html><head><title>Firma</title></head><body>" + "Hoş geldiniz. " * 50
            + "<a href='tel:+905321234567'>Ara</a> © 2015 Firma"
            + "<a href='mailto:info@egemobilya.com.tr'>e-posta</a> ornek: info@firma.com</body></html>")
    s = html_analiz(html, "http://firma.com", sure=1.2, simdi_yil=2026)
    assert s["durum"] == "calisiyor"
    assert not s["https"] and not s["mobil"] and s["yil"] == 2015
    metin = " ".join(s["sorunlar"])
    assert "HTTPS" in metin and "Mobil" in metin and "2015" in metin and "SEO" in metin
    assert s["telefonlar"] == ["0532 123 45 67"]
    assert s["e_postalar"] == ["info@egemobilya.com.tr"]   # şablon adresi (firma.com) elenir
    assert degerlendirme(s) == "sorunlu"


def test_html_analiz_iyi_ve_park():
    iyi = ("<html><head><title>Firma</title><meta name='viewport' content='width=device-width'>"
           "<meta name='description' content='x'></head><body>" + "İçerik " * 100 + "© 2026</body></html>")
    s = html_analiz(iyi, "https://firma.com", sure=0.8, simdi_yil=2026)
    assert s["sorunlar"] == [] and degerlendirme(s) == "iyi"
    park = "<html><body>This domain is for sale! Buy this domain.</body></html>"
    assert html_analiz(park, "http://x.com", simdi_yil=2026)["durum"] == "park"


def test_eposta_ayikla_cloudflare():
    # Cloudflare e-posta koruması: anahtar 0x42 ile XOR'lanmış "a@b.co"
    sifreli = "42" + "".join(f"{ord(c) ^ 0x42:02x}" for c in "a@b.co")
    html = f'<a href="/cdn-cgi/l/email-protection#{sifreli}">x</a> iletisim@firma.com.tr resim@2x.png'
    sonuc = eposta_ayikla(html)
    assert "a@b.co" in sonuc and "iletisim@firma.com.tr" in sonuc
    assert not any(e.endswith(".png") for e in sonuc)


# --- sektör ve eleme -------------------------------------------------------

@pytest.mark.parametrize("ad, kategoriler, sektor", [
    ("Makas Erkek Kuaförü", [], "berber"),
    ("Ali Usta", ["barber"], "berber"),
    ("Nekkbeautymakeup", [], "kuafor_guzellik"),
    ("Lezzet Durağı Kebap", [], "restoran"),
    ("Sem Spot", [], "mobilya_dekor"),
    ("Yıldız Mobilya Dekorasyon", [], "mobilya_dekor"),
    ("Kahvaltı Salonu", [], "kafe_pastane"),
    ("Pati Veteriner Kliniği", [], "veteriner_pet"),
    ("Özel Ege Lisesi", [], "egitim"),
    ("Abc Ltd", ["furniture_store"], "mobilya_dekor"),
    ("Abc Ltd", [], "diger"),
])
def test_sektor_belirle(bilgi, ad, kategoriler, sektor):
    i = isletme(ad, kategoriler=kategoriler)
    sektor_belirle(i, bilgi)
    assert i.sektor_id == sektor


@pytest.mark.parametrize("ad, kategoriler, neden", [
    ("Bornova Belediyesi", [], "Kamu"),
    ("Migros", ["supermarket"], "Zincir"),
    ("BİM", [], "Zincir"),
    ("Arçelik Yetkili Servis", [], "Zincir"),
    ("Ege Eczanesi", [], "Eczane"),
    ("Mavi Dijital Ajans", [], "Rakip"),
    ("Ziraat Bankası", ["bank"], "Kamu"),
])
def test_haric_tutulanlar(bilgi, ad, kategoriler, neden):
    i = isletme(ad, kategoriler=kategoriler)
    sektor_belirle(i, bilgi)
    assert haric_nedeni(i, bilgi).startswith(neden)


@pytest.mark.parametrize("ad", ["Özel Ege Lisesi", "Pati Hayvan Hastanesi", "Kuaför Ayşe", "Matbaa Reklam"])
def test_haric_olmayanlar(bilgi, ad):
    i = isletme(ad)
    sektor_belirle(i, bilgi)
    assert haric_nedeni(i, bilgi) == ""


def test_dusuk_guven_haric(bilgi):
    i = isletme("Ali Berber", guven=0.2)
    sektor_belirle(i, bilgi)
    assert "güven" in haric_nedeni(i, bilgi, min_guven=0.4).lower()
    assert haric_nedeni(i, bilgi, min_guven=0.0) == ""


def test_cozum_oner_site_durumuna_gore(bilgi):
    yok = hazirla(isletme("Makas Berber"), bilgi)
    sektor_belirle(yok, bilgi)
    cozumler = cozum_oner(yok, bilgi, adet=None)
    assert cozumler and len({c["ad"] for c in cozumler}) == len(cozumler)
    assert any("Randevu" in c["ad"] for c in cozumler)


# --- birleştirme -------------------------------------------------------------

def test_birlestir_ayni_isletme(bilgi):
    a = isletme("Ege Mobilya Ltd. Şti.", telefonlar_ham=["0532 123 45 67"], kaynak="overture")
    b = isletme("Ege Mobilya", lat=38.46005, telefonlar_ham=["+905321234567"], e_postalar=["x@y.com"], kaynak="osm")
    c = isletme("Başka Firma", lat=38.47)
    liste, birlesen = birlestir([hazirla(x, bilgi) for x in (a, b, c)], lambda i: hazirla(i, bilgi))
    assert birlesen == 1 and len(liste) == 2
    ege = next(i for i in liste if "Ege" in i.ad)
    assert ege.e_postalar == ["x@y.com"] and set(ege.kaynaklar) >= {"overture", "osm"}


def test_birlestir_uzak_ayni_ad_birlesmez(bilgi):
    a = isletme("Simit Sarayı Ege", lat=38.46)
    b = isletme("Simit Sarayı Ege", lat=38.48)   # ~2 km
    liste, birlesen = birlestir([hazirla(a, bilgi), hazirla(b, bilgi)], lambda i: hazirla(i, bilgi))
    assert birlesen == 0 and len(liste) == 2


# --- puan, fiyat, mesaj ------------------------------------------------------

def test_puan_ve_mesaj(bilgi, ayar):
    sicak = hazirla(isletme("MAKAS BERBER", telefonlar_ham=["0532 123 45 67"], e_postalar=["a@gmail.com"]), bilgi)
    sektor_belirle(sicak, bilgi)
    s = bilgi.sektor(sicak.sektor_id)
    isletmeyi_puanla(sicak, s, ayar, "Kazımdirik")
    assert sicak.skor >= 70 and "Sıcak" in sicak.oncelik
    assert "Makas Berber" in sicak.mesaj and "Kazımdirik" in sicak.mesaj
    assert "RET" in sicak.mesaj
    assert sicak.whatsapp.startswith("https://wa.me/90532")

    iyi_site = hazirla(isletme("Kuaför Ayşe", web_adresleri=["https://ayse.com.tr"],
                               telefonlar_ham=["0232 464 10 06"]), bilgi)
    sektor_belirle(iyi_site, bilgi)
    iyi_site.site = {"durum": "calisiyor", "sorunlar": []}
    iyi_site.site_degerlendirme = "iyi"
    isletmeyi_puanla(iyi_site, bilgi.sektor(iyi_site.sektor_id), ayar, "Bornova")
    assert iyi_site.skor < sicak.skor and iyi_site.whatsapp == ""


def test_paket_fiyatlari_yuvarlama(bilgi, ayar):
    for s in bilgi.sektorler:
        f = paket_fiyatlari(s, ayar)
        assert set(f) == {"baslangic", "profesyonel", "premium"}
        assert f["baslangic"]["kurulum"] < f["profesyonel"]["kurulum"] < f["premium"]["kurulum"]
        for p in f.values():
            assert p["kurulum"] % 100 == 0 and p["aylik"] % 10 == 0
    assert para(19900) == "19.900 TL"
    assert geri_donus_ayi(19900, 990, 8000) == 3
    assert geri_donus_ayi(19900, 990, 500) is None
