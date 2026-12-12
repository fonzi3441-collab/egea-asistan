"""Tarama hattı sahte kaynakla uçtan uca: sonuç, Excel/HTML/CSV/JSON, teklifler, şablonlar ve CLI."""
from __future__ import annotations

import csv
import json

import openpyxl
import pytest

from conftest import isletme
from radar import cli, konum, tarama
from radar.cikti import hepsini_yaz
from radar.kaynaklar import overture as overture_kaynak
from radar.model import Alan
from radar.sablon_uret import hepsini_uret

KARE = [[[(27.20, 38.45), (27.23, 38.45), (27.23, 38.47), (27.20, 38.47), (27.20, 38.45)]]]


def sahte_isletmeler():
    return [
        isletme("Makas Erkek Kuaförü", telefonlar_ham=["0532 111 22 33"], kategoriler=["barber"]),
        isletme("MAKAS ERKEK KUAFÖRÜ", lat=38.46003, telefonlar_ham=["+905321112233"], kaynak="osm",
                e_postalar=["makas@gmail.com"]),
        isletme("Lezzet Kebap", lat=38.461, telefonlar_ham=["0533 222 33 44"], kategoriler=["restaurant"],
                web_adresleri=["https://www.yemeksepeti.com/restaurant/lezzet"]),
        isletme("Ege Mobilya", lat=38.462, telefonlar_ham=["0232 464 10 06"], kategoriler=["furniture_store"],
                web_adresleri=["https://egemobilya.com.tr"]),
        isletme("Ayşe Kuaför", lat=38.463, telefonlar_ham=["0534 333 44 55"], kategoriler=["beauty_salon"],
                web_adresleri=["https://ayse.wixsite.com/kuafor"]),
        isletme("Can Oto Servis", lat=38.464, telefonlar_ham=["0535 444 55 66"], kategoriler=["auto_repair"],
                web_adresleri=["https://can-oto.business.site"]),
        isletme("Migros", lat=38.465, kategoriler=["supermarket"], telefonlar_ham=["444 10 00"]),
        isletme("Ege Eczanesi", lat=38.466, kategoriler=["pharmacy"]),
        isletme("Bornova Belediyesi", lat=38.467),
        isletme("Belirsiz Kayıt", lat=38.468, guven=0.1),
        isletme("Dışarıdaki Berber", lat=38.50, lon=27.30),  # alan dışında: kaynak süzdüğü için listeye girmez
    ]


@pytest.fixture
def sahte_kaynak(monkeypatch):
    alan = Alan(ad="Kazımdirik Mahallesi, Bornova, İzmir", lat=38.46, lon=27.215, bbox=(27.20, 38.45, 27.23, 38.47),
                tur="semt", poligonlar=KARE, kaynak="test", kisa_ad="Kazımdirik", ilce="Bornova", il="İzmir",
                aciklama="test alanı")

    class SahteOverture:
        surum = "test"

        def __init__(self, *a, **k):
            pass

    monkeypatch.setattr(overture_kaynak, "Overture", SahteOverture)
    monkeypatch.setattr(konum, "coz", lambda *a, **k: alan)
    monkeypatch.setattr(overture_kaynak, "isletmeleri_getir",
                        lambda ov, alan, ilerleme=None: [i for i in sahte_isletmeler() if alan.icinde_mi(i.lon, i.lat)])

    def dizin_yok(*a, **k):
        raise RuntimeError("testte dizin yok")
    monkeypatch.setattr(konum.BolgeDizini, "yukle", classmethod(lambda cls, *a, **k: dizin_yok()))
    return alan


@pytest.fixture
def sonuc(sahte_kaynak, bilgi, ayar):
    sec = tarama.Secenekler(konum="Kazımdirik", kaynaklar=["overture"], site_kontrol=False, nominatim=False)
    return tarama.tara(sec, bilgi, ayar, log=lambda m: None)


def _bul(sonuc, ad):
    return next(i for i in sonuc.hedefler + sonuc.haric if i.ad.lower().startswith(ad.lower()))


def test_tarama_sonucu(sonuc):
    st = sonuc.istatistik
    assert st["ham"] == 10 and st["birlesen"] == 1
    assert {i.ad for i in sonuc.haric} >= {"Migros", "Ege Eczanesi", "Bornova Belediyesi", "Belirsiz Kayıt"}
    makas = _bul(sonuc, "Makas")
    assert makas.sektor_id == "berber" and makas.web_durumu == "yok"
    assert makas.semt == "Kazımdirik" and makas.ilce == "Bornova" and makas.il == "İzmir"
    assert makas.e_postalar == ["makas@gmail.com"] and makas.whatsapp
    assert _bul(sonuc, "Lezzet").web_durumu == "yok" and "Yemeksepeti" in _bul(sonuc, "Lezzet").platformlar
    ege = _bul(sonuc, "Ege Mobilya")
    assert ege.web_durumu == "var" and ege.site_degerlendirme == "kontrol_edilmedi"
    ayse = _bul(sonuc, "Ayşe")
    assert ayse.web_durumu == "var" and ayse.site_degerlendirme == "sorunlu"
    can = _bul(sonuc, "Can Oto")
    assert can.web_durumu == "yok" and can.eski_site
    assert [i.skor for i in sonuc.hedefler] == sorted((i.skor for i in sonuc.hedefler), reverse=True)
    assert all(i.cozumler for i in sonuc.hedefler)
    assert st["web_yok"] + st["web_var"] == st["hedef"] == len(sonuc.hedefler)


def test_sektor_filtresi(sahte_kaynak, bilgi, ayar):
    sec = tarama.Secenekler(konum="x", kaynaklar=["overture"], sektorler=["berber"], site_kontrol=False,
                            nominatim=False)
    s = tarama.tara(sec, bilgi, ayar, log=lambda m: None)
    assert [i.sektor_id for i in s.hedefler] == ["berber"]


def test_buyuk_alan_onayi(sahte_kaynak, bilgi, ayar):
    ayar["tarama"]["buyuk_alan_km2"] = 1
    sec = tarama.Secenekler(konum="x", kaynaklar=["overture"], site_kontrol=False, nominatim=False)
    with pytest.raises(tarama.BuyukAlanHatasi):
        tarama.tara(sec, bilgi, ayar, log=lambda m: None)
    sec.buyuk_alan = True
    assert tarama.tara(sec, bilgi, ayar, log=lambda m: None).hedefler


def test_ciktilar(sonuc, bilgi, ayar, tmp_path):
    yollar = hepsini_yaz(sonuc, bilgi, ayar, tmp_path, teklif_sayisi=3)
    klasor = yollar["klasor"]
    assert klasor.name.startswith("kazimdirik-")

    wb = openpyxl.load_workbook(yollar["xlsx"])
    assert wb.sheetnames == ["Özet", "Web Sitesi Yok", "Web Sitesi Var", "Sektör Çözümleri", "Hariç Tutulanlar"]
    yok = wb["Web Sitesi Yok"]
    basliklar = [c.value for c in yok[1]]
    assert "Firma Adı" in basliklar and yok.max_row - 1 == sonuc.istatistik["web_yok"]
    assert wb["Web Sitesi Var"].max_row - 1 == sonuc.istatistik["web_var"]
    cozum_metni = " ".join(str(c.value or "") for satir in wb["Sektör Çözümleri"].iter_rows() for c in satir)
    assert "Berber" in cozum_metni and "Mobilya" in cozum_metni and "{bolge}" not in cozum_metni

    html = yollar["html"].read_text(encoding="utf-8")
    assert "Makas Erkek Kuaförü" in html and "Kazımdirik" in html
    veri = html.split('<script id="veri" type="application/json">', 1)[1].split("</script>", 1)[0]
    assert "<" not in veri  # gömülü JSON HTML'i bozamaz
    json.loads(veri)

    with open(yollar["csv"], encoding="utf-8-sig", newline="") as f:
        satirlar = list(csv.reader(f, delimiter=";"))
    assert len(satirlar) - 1 == len(sonuc.hedefler)

    j = json.loads(yollar["json"].read_text(encoding="utf-8"))
    assert len(j["isletmeler"]) == len(sonuc.hedefler) and len(j["haric"]) == len(sonuc.haric)

    teklifler = sorted((klasor / "teklifler").glob("*.html"))
    assert len(teklifler) == 3 == len(yollar["teklifler"])
    ilk = teklifler[0].read_text(encoding="utf-8")
    assert "DİJİTAL ÇÖZÜM TEKLİFİ" in ilk and "TKL-" in ilk
    assert sonuc.hedefler[0].teklif_dosyasi.startswith("teklifler/")


def test_sablon_uretimi(bilgi, ayar, tmp_path):
    yollar = hepsini_uret(bilgi, ayar, tmp_path)
    assert len(yollar) == 2 + 2 * len(bilgi.sektorler)
    berber = (tmp_path / "berber.md").read_text(encoding="utf-8")
    for bolum in ("neler yapılabilir", "A) Sektörel Teklif", "B) Çözüm Odaklı Teklif", "C) İlk temas", "D) Takip"):
        assert bolum in berber
    assert "{" not in berber.replace("```", "")
    assert (tmp_path / "html" / "mobilya_dekor.html").read_text(encoding="utf-8").count("Profesyonel") >= 1


def test_cli_hizli_komutlar(capsys):
    assert cli.main(["--sektorler"]) == 0
    assert "berber" in capsys.readouterr().out
    assert cli.main(["Bornova", "--sektor", "uzayli"]) == 2
    assert cli.main(["Bornova", "--format", "pdf"]) == 2


def test_cli_tam_calisma(sahte_kaynak, tmp_path, capsys, monkeypatch):
    monkeypatch.chdir(tmp_path)
    kod = cli.main(["Kazımdirik", "--kaynak", "overture", "--site-kontrol-yok", "--nominatim-yok",
                    "--cikti", str(tmp_path / "cikti"), "--teklif-sayisi", "2"])
    cikti = capsys.readouterr().out
    assert kod == 0
    assert "Web sitesi YOK" in cikti and "İlk 5 fırsat" in cikti
    assert len(list((tmp_path / "cikti").glob("*/teklifler/*.html"))) == 2
