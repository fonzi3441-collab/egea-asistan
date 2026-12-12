"""veri/*.yaml dosyalarının yapısı: düzenleme sonrası bozulmaları yakalar."""
from __future__ import annotations

import re

import yaml

from radar import ayarlar

GEREKLI = ("id", "ad", "ikon", "oncelik", "fiyat_carpani", "eslesme", "google_sorgulari", "giris", "sorunlar",
           "cozumler", "paketler", "basari_olcutleri", "roi", "mesaj")
YER_TUTUCULAR = {"firma", "bolge", "durum", "gonderen", "ajans"}


def test_sektorler_yapisi(bilgi):
    idler = [s["id"] for s in bilgi.sektorler]
    assert len(idler) == len(set(idler)) and "diger" in idler
    takma = [t for s in bilgi.sektorler for t in s.get("takma_adlar") or []]
    assert len(takma) == len(set(takma)), "aynı takma ad iki sektörde olamaz"
    for s in bilgi.sektorler:
        eksik = [k for k in GEREKLI if k not in s]
        assert not eksik, f"{s['id']}: eksik alanlar {eksik}"
        assert 1 <= int(s["oncelik"]) <= 10 and 0.5 <= float(s["fiyat_carpani"]) <= 3
        assert set(s["paketler"]) == set(ayarlar.PAKETLER), s["id"]
        assert all(s["paketler"][p] for p in ayarlar.PAKETLER), s["id"]
        cozum_idleri = [c["id"] for c in s["cozumler"]]
        assert len(cozum_idleri) == len(set(cozum_idleri)), s["id"]
        for c in s["cozumler"]:
            assert c.get("ad") and c.get("aciklama") and c.get("fayda"), f"{s['id']}/{c.get('id')}"
        assert {"aciklama", "hesap", "aylik_kazanc"} <= set(s["roi"]) and int(s["roi"]["aylik_kazanc"]) > 0, s["id"]
        kullanilan = set(re.findall(r"\{(\w+)\}", s["mesaj"]))
        assert kullanilan <= YER_TUTUCULAR, f"{s['id']}: bilinmeyen yer tutucu {kullanilan - YER_TUTUCULAR}"
        assert {"firma", "durum"} <= kullanilan, s["id"]


def test_kurallar_ve_ornek_ayar(bilgi):
    for anahtar in ("kategoriler", "isim_kelimeleri", "zincir_isimleri", "eczane_kelimeleri", "rakip_kelimeleri"):
        assert bilgi.kurallar["haric_tut"][anahtar], anahtar
    for anahtar in ("sosyal", "platform", "ucretsiz_altyapi", "kapanmis", "eposta_servisleri"):
        assert bilgi.web[anahtar], anahtar
    with open(ayarlar.VERI / "ayarlar.ornek.yaml", encoding="utf-8") as f:
        ornek = yaml.safe_load(f)
    assert set(ornek) <= set(ayarlar.VARSAYILAN) | {"_dosya"}
    assert ornek["google"]["api_anahtari"] == "", "örnek dosyada gerçek anahtar olmamalı"
    assert set(ornek["teklif"]["fiyatlar"]) == set(ayarlar.PAKETLER)


def test_ayar_birlestirme(tmp_path):
    yol = tmp_path / "ayarlar.yaml"
    yol.write_text("ajans:\n  ad: Deneme Dijital\nteklif:\n  kdv_orani: 10\n", encoding="utf-8")
    a = ayarlar.yukle(yol)
    assert a["ajans"]["ad"] == "Deneme Dijital" and a["teklif"]["kdv_orani"] == 10
    assert a["teklif"]["gecerlilik_gun"] == ayarlar.VARSAYILAN["teklif"]["gecerlilik_gun"]
    assert ayarlar.ajans_ayarli_mi(a)
    assert not ayarlar.ajans_ayarli_mi({"ajans": {"ad": "[Ajansınızın Adı]"}})
