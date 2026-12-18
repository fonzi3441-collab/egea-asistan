"""Web uygulamasının JS mantığı için Python'dan beklenen çıktıları üretir (birebirlik testi).

Kullanım: python -m radar.parite web/test/parite.json
          python -m radar.parite --fikstur web/test/fikstur   (Task 2 biçiminde iki ilçeli test paketi)

web/test/parite.test.js her değeri JS karşılığıyla karşılaştırır; tests/test_parite.py commit'teki
dosyanın güncel olduğunu denetler. Python mantığı değişirse bu komut yeniden çalıştırılır.
"""
from __future__ import annotations

import copy
import dataclasses
import datetime as dt
import html
import json
import re
import sys
from pathlib import Path
from typing import Any

from .ayarlar import PAKETLER, VARSAYILAN, _birlestir, ajans_ayarli_mi
from .cikti import ortak
from .cikti.teklif import teklif_baglami, teklif_html
from .konum import kisa_ad
from .metin import kucuk, sade, slug
from .model import Isletme
from .sablon_uret import ITIRAZLAR, _mesaj, takip_mesaji
from .sektor import Bilgi, cozum_oner
from .skor import (_yuvarla, durum_cumlesi, geri_donus_ayi, guzel_ad, mesaj_olustur, paket_fiyatlari, para,
                   skor_hesapla)
from .telefon import normalize, whatsapp_linki
from .veri_paketi import ALANLAR, ilce_isle, kayit_satiri
from .web import alan_adi, sonucu_uygula

TARIH = dt.date(2026, 12, 17)
WEB_DISI = ("eslesme", "google_sorgulari")   # web uygulamasının bilgi.json'unda olmayan sektör alanları

OZEL_UST: dict[str, Any] = {
    "ajans": {"ad": "Örnek Dijital Ajans", "yetkili": "Deniz Yılmaz", "telefon": "0555 000 00 00",
              "e_posta": "iletisim@ornek-ajans.example", "web": None},
    "teklif": {
        "para_birimi": "₺", "kdv_orani": 18, "fiyatlara_kdv_dahil": True, "gecerlilik_gun": 10,
        "onerilen_paket": "premium",
        "fiyatlar": {p: {"kurulum": f["kurulum"] * 1.37, "aylik": f["aylik"] * 1.37}
                     for p, f in VARSAYILAN["teklif"]["fiyatlar"].items()},
    },
    "mesaj": {"ret_satiri": "İstemezseniz RET yazın, bir daha yazmam."},
}

# .5 durumları: Python round() çifte yuvarlar (2250/500 = 4,5 → 4), JS Math.round yukarı yuvarlar
ESIT_UST: dict[str, Any] = {"teklif": {"fiyatlar": {
    "baslangic": {"kurulum": 2250, "aylik": 125},
    "profesyonel": {"kurulum": 2750, "aylik": 175},
    "premium": {"kurulum": 3250, "aylik": 225},
}}}

TELEFONLAR = ["0532 123 45 67", "+90 (232) 464-10-06", "905321234567", "00905321234567", "5321234567",
              "0 (212) 555 12 12", "444 1 444", "4441444", "+90 444 1 444", "0850 222 33 44", "0800 211 00 00",
              "+44 20 7946 0958", "+1 (555) 01", "123", "", None, "abc", "+902324641006", "+904441444"]
GUZEL_ADLAR = ["KUAFÖR ŞÜKRÜ HAİR DESİGN", "IŞIK TEKSTİL VE TİCARET", "ABC", "Mavi Kafe", "ÖZ ÇAĞ AŞ",
               "İNCİ BÖREK SALONU", "ŞEHİR MARKET 2", "DR. AHMET YILMAZ", "KAFE-BAR ISTANBUL", "ÇİÇEKÇİ İpek"]
KISA_ADLAR = ["Kazımdirik Mahallesi", "Bornova", "Atatürk Mah.", "Merkez", "Yeni Mahalle Mahallesi",
              "Çankaya İlçesi", ""]
METINLER = ["Kuaför Şükrü & Oğlu", "İSTANBUL", "IŞIK", "Çağdaş Öğün Café", "  çok   boşluk  ", "", None,
            "Ünlü Ğ Şirketi A.Ş. 2024", "x" * 80]
ADRESLER = ["https://www.firma.com.tr/iletisim", "http://m.firma.com", "https://www.com", "https://tr.firma.com",
            "https://firma.com.tr.", "https://user:pw@Shop.Example.com:8080/x", "https://güzelsite.com",
            "firma.com", "https://[::1]:80/", "HTTPS://WWW.FIRMA.COM?q=1#a", ""]
PARALAR = [0, 990, 1234567, 2.5, 3.5, 4.5, -1500, 13563.000000000002, None]
GERI_DONUS = [(19900, 990, 15000), (9900, 490, 490), (34900, 1990, 1000), (990, 90, 100000), (27263, 1356, 8000)]


def _ornekler() -> list[Isletme]:
    def o(ad: str, n: int, **kw: Any) -> Isletme:
        kw.setdefault("guven", 0.9)
        return Isletme(kaynak="overture", kaynak_id=f"{n:08x}-aaaa-4bbb-8ccc-dddddddddddd", ad=ad,
                       lat=38.46 + n / 1000, lon=27.21, ilce="Bornova", il="İzmir", **kw)

    return [
        o("KUAFÖR ŞÜKRÜ HAİR DESİGN", 1, kategoriler=["hair_salon"], telefonlar_ham=["0532 111 22 33"],
          semt="Kazımdirik"),
        o("Lezzet Durağı Restoran", 2, kategoriler=["restaurant"], telefonlar_ham=["0232 464 10 06"],
          sosyal_adresler=["https://www.instagram.com/lezzetduragi", "https://wa.me/905381234567"],
          semt="Kazımdirik"),
        o("Ege Mobilya Dekorasyon", 3, kategoriler=["furniture_store"], telefonlar_ham=["0533 222 33 44"],
          e_postalar=["egemobilya@gmail.com"], sosyal_adresler=["https://www.facebook.com/egemobilyadekor"],
          semt="Erzene"),
        o("Pizza Napoli", 4, kategoriler=["pizza_restaurant"], telefonlar_ham=["0534 333 44 55"],
          web_adresleri=["https://www.yemeksepeti.com/restaurant/pizza-napoli"], semt="Kazımdirik"),
        o("Güzellik Salonu Elif", 5, kategoriler=["beauty_salon"], telefonlar_ham=["0535 444 55 66"],
          web_adresleri=["https://guzellikelif.business.site"], semt="Erzene"),
        o("Doğa Veteriner Kliniği", 6, kategoriler=["veterinarian"], telefonlar_ham=["0232 343 00 11"],
          e_postalar=["info@dogaveteriner.com.tr"]),
        o("Atlas Oto Servis", 7, kategoriler=["auto_repair"], telefonlar_ham=["0536 555 66 77", "0232 222 11 00"],
          web_adresleri=["https://www.atlasotoservis.com.tr/"],
          sosyal_adresler=["https://www.instagram.com/atlasoto", "https://foursquare.com/v/atlas/1"],
          semt="Kazımdirik"),
        o("Defne Pastanesi", 8, kategoriler=["bakery"], telefonlar_ham=["0537 666 77 88"],
          web_adresleri=["https://defnepastanesi.wixsite.com/anasayfa"], semt="Kazımdirik"),
        o("Kardeşler Market", 9, kategoriler=["grocery_store"], telefonlar_ham=["0232 111 00 99"],
          durum="gecici_kapali", semt="Erzene"),
        o("Çağrı Nakliyat", 10, kategoriler=["moving_company"], telefonlar_ham=["444 1 234"], semt="Kazımdirik"),
        o("Hotel Bosphorus Suites", 11, kategoriler=["hotel"], telefonlar_ham=["+44 20 7946 0958"],
          semt="Kazımdirik"),
        o("Yıldız Kırtasiye", 12, kategoriler=["stationery_store"],
          telefonlar_ham=["0232 555 44 33", "0538 777 88 99"], guven=0.45, semt="Kazımdirik"),
    ]


def _telefon(t: Any) -> dict[str, Any] | None:
    return dataclasses.asdict(t) if t else None


def _gorunen_metin(belge: str) -> str:
    """Teklif sayfasının görünen metni, boşluklar atılmış (JS sayfasının textContent'i ile karşılaştırılır)."""
    govde = belge.split('<div class="sayfa">', 1)[1].rsplit('<button class="yazdir"', 1)[0]
    return re.sub(r"\s+", "", html.unescape(re.sub(r"<[^>]+>", "", govde)))


def _teklif(i: Isletme, bilgi: Bilgi, ayar: dict[str, Any]) -> dict[str, Any]:
    b = teklif_baglami(i, bilgi, ayar, "TKL-2026-0001", tarih=TARIH, bolge=i.semt)
    d = {k: v for k, v in b.items() if k not in ("isl", "sektor", "neden_biz", "ajans", "cozumler")}
    d["cozum_idleri"] = [c["id"] for c in b["cozumler"]]   # metinleri kaydın "cozumler" alanında
    d["metin"] = _gorunen_metin(teklif_html(i, bilgi, ayar, "TKL-2026-0001", tarih=TARIH, bolge=i.semt))
    return d


def _kayit(i: Isletme) -> dict[str, Any]:
    """Task 4'ün ilçe dosyasından kurduğu kayıt nesnesinin aynısı."""
    k = dict(zip(ALANLAR, kayit_satiri(i, -1)))
    k.update(mahalle=i.semt, ilce=i.ilce, il=i.il, kod="izmir/bornova", site=None)
    return k


def _kayitlar(bilgi: Bilgi, ayar: dict[str, Any], ozel: dict[str, Any]) -> list[dict[str, Any]]:
    hedefler, haric, _ = ilce_isle(_ornekler(), bilgi, ayar)
    if haric:
        raise RuntimeError("Örnek kayıtlardan hariç tutulan var: " + ", ".join(i.ad for i in haric))
    sonuc = []
    for n, i in enumerate(hedefler):
        s = bilgi.sektor(i.sektor_id)
        i.cozumler = cozum_oner(i, bilgi, adet=None)
        mesaj = mesaj_olustur(i, s, ayar, "Kazımdirik")
        b: dict[str, Any] = {
            "skor": i.skor,
            "site_degerlendirme": i.site_degerlendirme,
            "dijital_varlik": i.dijital_varlik,
            "telefon": _telefon(i.telefon),
            "durum_cumlesi": durum_cumlesi(i),
            "cozumler": i.cozumler,
            "mesaj": mesaj,
            "whatsapp": whatsapp_linki(i.telefon, mesaj),
            "mesaj_ozel": mesaj_olustur(i, s, ozel, ""),
            "onerilen_paket": ortak.onerilen_paket_id(i, ayar),
            "onerilen_paket_ozel": ortak.onerilen_paket_id(i, ozel),
            "teklif": _teklif(i, bilgi, ayar),
        }
        if n < 3:
            b["teklif_ozel"] = _teklif(i, bilgi, ozel)
        if i.web:
            k = copy.deepcopy(i)
            sonucu_uygula(k, {"durum": "calismiyor"})
            k.skor = skor_hesapla(k, s)
            b["acilmadi"] = {"skor": k.skor, "site_degerlendirme": k.site_degerlendirme,
                             "cozumler": [c["id"] for c in cozum_oner(k, bilgi, adet=None)]}
        sonuc.append({"kayit": _kayit(i), "beklenen": b})
    return sonuc


def web_bilgisi(bilgi: Bilgi) -> dict[str, Any]:
    """web/scripts/bilgi-hazirla.mjs'nin YAML'dan üretmesi gereken bilgi.json içeriği."""
    return {"sektorler": [{k: v for k, v in s.items() if k not in WEB_DISI} for s in bilgi.sektorler],
            "genel_cozumler": bilgi.genel_cozumler}


def veriler(bilgi: Bilgi | None = None) -> dict[str, Any]:
    bilgi = bilgi or Bilgi()
    ayar = copy.deepcopy(VARSAYILAN)
    ozel = _birlestir(VARSAYILAN, OZEL_UST)
    esit = _birlestir(VARSAYILAN, ESIT_UST)
    sektorler = {}
    for s in bilgi.sektorler:
        sektorler[s["id"]] = {
            "fiyat": paket_fiyatlari(s, ayar),
            "fiyat_ozel": paket_fiyatlari(s, ozel),
            "paketler": ortak.paket_tablosu(s, ayar, bolge="[Bölge]"),
            "ilk_mesaj": _mesaj(s, ayar),
            "ilk_mesaj_ozel": _mesaj(s, ozel),
            "takip": takip_mesaji(s),
        }
    return {
        "aciklama": "python -m radar.parite web/test/parite.json ile üretilir; elle düzenlemeyin.",
        "varsayilan": {k: VARSAYILAN[k] for k in ("ajans", "teklif", "mesaj")},
        "paketler": list(PAKETLER),
        "ozel_ust": OZEL_UST,
        "ozel_ayar": {k: ozel[k] for k in ("ajans", "teklif", "mesaj")},
        "ajans_ayarli": [[{"ajans": {"ad": a}}, ajans_ayarli_mi({"ajans": {"ad": a}})]
                         for a in ("[Ajansınızın Adı]", "Ajansınızın Adı", "", "Örnek Dijital Ajans")],
        "itirazlar": [list(x) for x in ITIRAZLAR],
        "esit_fiyat": {"ayar_ust": ESIT_UST, "sonuc": paket_fiyatlari({"fiyat_carpani": 1.0}, esit),
                       "yuvarla": [[x, a, e, t, _yuvarla(x, a, e, t)]
                                   for x, a, e, t in [(1750, 500, 100, 990), (2250, 500, 100, 990),
                                                      (125, 50, 10, 90), (175, 50, 10, 90), (225, 50, 10, 90),
                                                      (1250, 500, 100, 990)]]},
        "telefonlar": [[h, _telefon(normalize(h))] for h in TELEFONLAR],
        "guzel_ad": [[a, guzel_ad(a)] for a in GUZEL_ADLAR],
        "kisa_ad": [[a, kisa_ad(a)] for a in KISA_ADLAR],
        "metin": [[m, kucuk(m), sade(m), slug(m)] for m in METINLER],
        "alan_adi": [[u, alan_adi(u)] for u in ADRESLER],
        "para": [[x, para(x), para(x, ""), para(x, "₺")] for x in PARALAR],
        "geri_donus": [[*x, geri_donus_ayi(*x)] for x in GERI_DONUS],
        "sektorler": sektorler,
        "kayitlar": _kayitlar(bilgi, ayar, ozel),
    }


def uret(bilgi: Bilgi | None = None) -> str:
    return json.dumps(veriler(bilgi), ensure_ascii=False, indent=1) + "\n"


FIKSTUR_PAKET = "2026-12-16.0-abc123"
FIKSTUR_TARIH = "2026-12-17T00:00:00Z"


def _fikstur_isletmeleri() -> dict[tuple[str, str], list[Isletme]]:
    """Bornova ve Konak sınırına yakın küçük bir örnek; ikisinde de "Cumhuriyet" mahallesi var."""
    def o(ad: str, n: int, lat: float, lon: float, semt: str, **kw: Any) -> Isletme:
        kw.setdefault("guven", 0.9)
        return Isletme(kaynak="overture", kaynak_id=f"{n:08x}-eeee-4fff-8aaa-bbbbbbbbbbbb", ad=ad, lat=lat, lon=lon,
                       semt=semt, **kw)

    ortak = o("Sınır Berberi", 99, 38.4600, 27.1960, "Cumhuriyet", kategoriler=["barber"],
              telefonlar_ham=["0532 999 00 99"])
    bornova = [
        o("Makas Erkek Kuaförü", 1, 38.4601, 27.2010, "Kazımdirik", kategoriler=["barber"],
          telefonlar_ham=["0532 111 22 33"]),
        o("Lezzet Kebap", 2, 38.4605, 27.2050, "Kazımdirik", kategoriler=["restaurant"],
          telefonlar_ham=["0232 111 22 33"], e_postalar=["lezzetkebap@gmail.com"]),
        o("Ege Mobilya", 3, 38.4610, 27.2080, "Erzene", kategoriler=["furniture_store"],
          telefonlar_ham=["0533 222 33 44"], web_adresleri=["https://egemobilya.com.tr"]),
        o("Cumhuriyet Fırını", 4, 38.4598, 27.1990, "Cumhuriyet", kategoriler=["bakery"],
          telefonlar_ham=["0232 333 44 55"]),
        o("Uzak Terzi", 5, 38.4700, 27.2600, "Erzene", kategoriler=["tailor"], telefonlar_ham=["0534 444 55 66"]),
        o("Migros", 6, 38.4612, 27.2030, "Kazımdirik", kategoriler=["supermarket"], telefonlar_ham=["444 10 00"]),
        ortak,
    ]
    konak = [
        o("Alsancak Cafe", 11, 38.4590, 27.1900, "Alsancak", kategoriler=["cafe"], telefonlar_ham=["0535 555 66 77"],
          sosyal_adresler=["https://www.instagram.com/alsancakcafe"]),
        o("Konak Kuaför Salonu", 12, 38.4595, 27.1930, "Cumhuriyet", kategoriler=["beauty_salon"],
          telefonlar_ham=["0232 666 77 88"], web_adresleri=["https://konakkuafor.wixsite.com/salon"]),
        o("Liman Lokantası", 13, 38.4300, 27.1400, "Alsancak", kategoriler=["restaurant"],
          telefonlar_ham=["0536 777 88 99"]),
        copy.deepcopy(ortak),
    ]
    return {("İzmir", "Bornova"): bornova, ("İzmir", "Konak"): konak}


def fikstur_uret(cikti: Path) -> None:
    """web/test/fikstur: iki ilçeli küçük veri paketi (Task 2 biçimi, sabit tarih)."""
    import tempfile

    from .veri_paketi import ham_satir, ilceleri_isle

    cikti = Path(cikti)
    with tempfile.TemporaryDirectory() as gecici:
        gruplar = {}
        for (il, ilce), isletmeler in _fikstur_isletmeleri().items():
            yol = Path(gecici) / f"{ilce}.jsonl"
            yol.write_text("".join(json.dumps(ham_satir(i), ensure_ascii=False) + "\n" for i in isletmeler),
                           encoding="utf-8")
            gruplar[(il, ilce)] = yol
        ilceleri_isle(gruplar, cikti, FIKSTUR_PAKET, "2026-12-16.0", copy.deepcopy(VARSAYILAN), is_parcacigi=1,
                      log=lambda m: None)
    for yol in (cikti / "surum.json", cikti / FIKSTUR_PAKET / "bolgeler.json"):
        d = json.loads(yol.read_text(encoding="utf-8"))
        d["tarih"] = FIKSTUR_TARIH
        ayrac = (",", ":") if yol.name == "bolgeler.json" else None
        yol.write_text(json.dumps(d, ensure_ascii=False, separators=ayrac), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) == 2 and argv[0] == "--fikstur":
        fikstur_uret(Path(argv[1]))
        print(f"Yazıldı: {argv[1]}")
        return 0
    if len(argv) != 1:
        print("Kullanım: python -m radar.parite web/test/parite.json\n"
              "          python -m radar.parite --fikstur web/test/fikstur", file=sys.stderr)
        return 2
    yol = Path(argv[0])
    yol.parent.mkdir(parents=True, exist_ok=True)
    yol.write_text(uret(), encoding="utf-8")
    print(f"Yazıldı: {yol}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
