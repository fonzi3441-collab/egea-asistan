"""Web uygulaması veri paketi: sınır ataması ve ilçe dosyaları (internete çıkmaz)."""
from __future__ import annotations

import pytest

shapely = pytest.importorskip("shapely")
np = pytest.importorskip("numpy")

from shapely.geometry import box  # noqa: E402

from radar.veri_paketi import SinirAtayici  # noqa: E402


def _atayici(mahalleler=(), koyler=(), dizin=None, ilceler=None):
    iller = [("İzmir", "", box(26.0, 37.0, 29.0, 40.0), True)]
    if ilceler is None:
        ilceler = [
            ("Bornova", "İzmir", box(27.0, 38.0, 28.0, 39.0), True),
            ("Konak", "İzmir", box(26.0, 38.0, 27.0, 39.0), True),
        ]
    return SinirAtayici(iller, ilceler, list(mahalleler), list(koyler), dizin=dizin)


def _ata(atayici, *noktalar):
    lon = np.array([p[0] for p in noktalar], dtype=float)
    lat = np.array([p[1] for p in noktalar], dtype=float)
    return atayici.ata(lon, lat)


def test_ata_ic_ice_poligonlar():
    a = _atayici(mahalleler=[
        ("Kazımdirik Mahallesi", "Bornova", box(27.2, 38.4, 27.3, 38.5), True),
        ("Erzene Mahallesi", "Bornova", box(27.3, 38.4, 27.4, 38.5), True),
        ("Alsancak Mahallesi", "Konak", box(26.5, 38.4, 26.6, 38.5), True),
    ])
    assert _ata(a, (27.25, 38.45), (27.35, 38.45), (26.55, 38.45)) == [
        ("İzmir", "Bornova", "Kazımdirik"),
        ("İzmir", "Bornova", "Erzene"),
        ("İzmir", "Konak", "Alsancak"),
    ]


def test_resmi_mahalle_once_sonra_kucuk():
    a = _atayici(mahalleler=[
        ("Küçükpark", "Bornova", box(27.20, 38.40, 27.21, 38.41), True),          # resmi değil, en küçük
        ("Büyükmahalle Mahallesi", "Bornova", box(27.0, 38.0, 27.5, 38.5), True),  # resmi, büyük
        ("Ortamahalle Mah.", "Bornova", box(27.1, 38.3, 27.3, 38.45), True),       # resmi, daha küçük
    ])
    # İki resmi mahalle arasında küçük olan; resmi olmayan küçük poligon seçilmez
    assert _ata(a, (27.205, 38.405)) == [("İzmir", "Bornova", "Ortamahalle")]
    # Sadece büyük resmi mahallenin içi
    assert _ata(a, (27.45, 38.05)) == [("İzmir", "Bornova", "Büyükmahalle")]


def test_kara_once_deniz_sonra():
    ilceler = [
        ("Bornova", "İzmir", box(27.0, 38.0, 28.0, 39.0), True),
        ("Karşıyaka", "İzmir", box(26.5, 38.0, 27.5, 39.0), False),  # deniz alanı, Bornova ile çakışıyor
    ]
    a = _atayici(ilceler=ilceler)
    # Çakışan bölgede kara (Bornova) kazanır; sadece denize düşen noktada deniz alanı seçilir
    assert _ata(a, (27.2, 38.5), (26.8, 38.5)) == [("İzmir", "Bornova", ""), ("İzmir", "Karşıyaka", "")]


class _SahteDizin:
    def __init__(self, kayit):
        self.kayit = kayit
        self.cagrilar = []

    def en_yakin(self, lat, lon, azami_m=1500, turler=()):
        self.cagrilar.append((lat, lon, azami_m, tuple(turler)))
        return self.kayit if lon > 27.9 else None


def test_mahalle_yoksa_koy_sonra_en_yakin():
    dizin = _SahteDizin({"ad": "Yakınmahalle Mahallesi", "tur": "neighborhood"})
    a = _atayici(koyler=[("Kayadibi Köyü", "Bornova", box(27.5, 38.5, 27.6, 38.6), True)], dizin=dizin)
    sonuc = _ata(a, (27.55, 38.55), (27.95, 38.95), (27.75, 38.75))
    assert sonuc == [
        ("İzmir", "Bornova", "Kayadibi"),      # köy poligonu
        ("İzmir", "Bornova", "Yakınmahalle"),  # en yakın mahalle merkezi (1,5 km)
        ("İzmir", "Bornova", ""),              # hiçbiri
    ]
    assert dizin.cagrilar and all(c[2] == 1500 for c in dizin.cagrilar)
    # Köy poligonuna düşen noktada en yakın merkeze bakılmaz
    assert all(c[1] != 27.55 for c in dizin.cagrilar)


def test_turkiye_disi_bos():
    a = _atayici()
    assert _ata(a, (24.0, 37.5), (27.5, 36.5)) == [("", "", ""), ("", "", "")]


# ---------------------------------------------------------------------------
# İlçe dosyaları, bölge dizini, sürüm
# ---------------------------------------------------------------------------

import json  # noqa: E402

from conftest import isletme  # noqa: E402
from radar import tarama  # noqa: E402
from radar.veri_paketi import (ALANLAR, HARIC_ALANLAR, ham_satir, ilce_isle, ilce_paketi,  # noqa: E402
                               ilceleri_isle, paket_kimligi)
import test_uctan_uca  # noqa: E402

sahte_isletmeler = test_uctan_uca.sahte_isletmeler
sahte_kaynak = test_uctan_uca.sahte_kaynak  # fixture bu modülde de kullanılsın


def _uuid(n: int) -> str:
    return f"{n:08x}-1111-4222-8333-444455556666"


def _ornek_isletmeler():
    return [
        isletme("Makas Erkek Kuaförü", kaynak_id=_uuid(1), telefonlar_ham=["0532 111 22 33"],
                kategoriler=["barber"], semt="Kazımdirik"),
        isletme("MAKAS ERKEK KUAFÖRÜ", kaynak_id=_uuid(2), lat=38.46003, telefonlar_ham=["+905321112233"],
                e_postalar=["makas@gmail.com"], semt="Kazımdirik"),
        isletme("Ege Mobilya", kaynak_id=_uuid(3), lat=38.462, telefonlar_ham=["0232 464 10 06"],
                kategoriler=["furniture_store"], web_adresleri=["https://egemobilya.com.tr"],
                sosyal_adresler=["https://instagram.com/egemobilya", "https://foursquare.com/v/ege-mobilya/1"],
                semt="Erzene"),
        isletme("Migros", kaynak_id=_uuid(4), lat=38.465, kategoriler=["supermarket"], telefonlar_ham=["444 10 00"],
                semt="Kazımdirik"),
        isletme("Kapanmış Fırın", kaynak_id=_uuid(5), lat=38.466, durum="kalici_kapali", semt="Kazımdirik"),
        isletme("Semtsiz Terzi", kaynak_id=_uuid(6), lat=38.467, kategoriler=["tailor"]),
    ]


def test_ilce_paketi_bicimi(bilgi, ayar):
    d = ilce_paketi(_ornek_isletmeler(), bilgi, ayar, kod="izmir/bornova", ilce="Bornova", il="İzmir", paket="P")
    assert d["v"] == 1 and d["kod"] == "izmir/bornova" and d["ilce"] == "Bornova" and d["il"] == "İzmir"
    assert d["alanlar"] == ALANLAR and d["haric_alanlar"] == HARIC_ALANLAR
    assert d["mahalleler"] == ["Erzene", "Kazımdirik"]
    hedef = [dict(zip(ALANLAR, r)) for r in d["kayitlar"]]
    haric = [dict(zip(HARIC_ALANLAR, r)) for r in d["haric"]]
    adlar = [k["ad"] for k in hedef]
    assert "Kapanmış Fırın" not in adlar + [h["ad"] for h in haric]          # kalıcı kapalı atılır
    assert sum(1 for a in adlar if a.lower().startswith("makas")) == 1       # yinelenenler birleşir
    assert [h["ad"] for h in haric] == ["Migros"] and haric[0]["h"].startswith("Zincir")
    assert all(len(r) == len(ALANLAR) for r in d["kayitlar"]) and all(len(r) == len(HARIC_ALANLAR) for r in d["haric"])
    assert all(len(k["id"]) == 16 for k in hedef) and hedef[0]["id"] != hedef[1]["id"]
    assert [k["p"] for k in hedef] == sorted((k["p"] for k in hedef), reverse=True)
    mobilya = next(k for k in hedef if k["ad"] == "Ege Mobilya")
    assert mobilya["w"] == "https://egemobilya.com.tr" and mobilya["wt"] == "kendi"
    assert mobilya["so"] == {"Instagram": "https://instagram.com/egemobilya"}
    assert "Foursquare" in mobilya["dz"] and mobilya["m"] == 0
    assert mobilya["t"] == ["+902324641006"]
    terzi = next(k for k in hedef if k["ad"] == "Semtsiz Terzi")
    assert terzi["m"] == -1


def test_puan_cli_ile_ayni(sahte_kaynak, bilgi, ayar):
    sec = tarama.Secenekler(konum="Kazımdirik", kaynaklar=["overture"], site_kontrol=False, nominatim=False)
    cli = {i.ad: i.skor for i in tarama.tara(sec, bilgi, ayar, log=lambda m: None).hedefler}
    isletmeler = [i for i in sahte_isletmeler() if sahte_kaynak.icinde_mi(i.lon, i.lat)]
    d = ilce_paketi(isletmeler, bilgi, ayar, kod="izmir/bornova", ilce="Bornova", il="İzmir", paket="P")
    paket = {r[ALANLAR.index("ad")]: r[ALANLAR.index("p")] for r in d["kayitlar"]}
    assert paket == cli and len(paket) >= 5


def test_guven_gorunen_iki_basamakla_karar_verir(bilgi, ayar):
    """Kutucukta görünen (2 basamaklı) güven değeri kullanılır: 0,4972 → 0,50 (−5), 0,3996 → 0,40 (hariç değil).
    Web uygulaması puanı bu değerden yeniden hesapladığında Python ile birebir aynı sonucu bulur."""
    def isle(g1, g2):
        hedef, haric, _ = ilce_isle([
            isletme("Sınırda Terzi", kaynak_id=_uuid(11), kategoriler=["tailor"], guven=g1),
            isletme("Eşikte Kunduracı", kaynak_id=_uuid(12), lat=38.47, kategoriler=["shoe_repair"], guven=g2),
        ], bilgi, ayar)
        return {i.ad: (i.guven, i.skor) for i in hedef}, [i.ad for i in haric]

    assert isle(0.4972, 0.3996) == isle(0.50, 0.40)


def _ham_dosya(yol, isletmeler):
    yol.write_text("".join(json.dumps(ham_satir(i), ensure_ascii=False) + "\n" for i in isletmeler), encoding="utf-8")
    return yol


def test_bolgeler_ve_surum_yazimi(tmp_path, ayar):
    cikti = tmp_path / "veri"
    (cikti / "2026-01-01.0-abcdef" / "ilce").mkdir(parents=True)    # eski paket: silinmeli
    bornova = _ornek_isletmeler()
    for i in bornova:
        i.ilce, i.il = "Bornova", "İzmir"
    konak = [isletme("Alsancak Kafe", kaynak_id=_uuid(9), lat=38.43, lon=27.14, kategoriler=["cafe"],
                     telefonlar_ham=["0533 000 00 00"], semt="Alsancak", ilce="Konak", il="İzmir")]
    gruplar = {("İzmir", "Bornova"): _ham_dosya(tmp_path / "a.jsonl", bornova),
               ("İzmir", "Konak"): _ham_dosya(tmp_path / "b.jsonl", konak)}
    surum = ilceleri_isle(gruplar, cikti, "2026-12-16.0-123abc", "2026-12-16.0", ayar, is_parcacigi=1)
    assert surum["paket"] == "2026-12-16.0-123abc" and surum["overture"] == "2026-12-16.0"
    assert surum["sayilar"] == {"hedef": 4, "haric": 1, "ilce": 2}
    assert json.loads((cikti / "surum.json").read_text(encoding="utf-8")) == surum
    assert not (cikti / "2026-01-01.0-abcdef").exists()
    b = json.loads((cikti / surum["paket"] / "bolgeler.json").read_text(encoding="utf-8"))
    assert b["v"] == 1 and b["paket"] == surum["paket"]
    assert [i[:2] for i in b["iller"]] == [["izmir", "İzmir"]]
    ilceler = {i[0]: i for i in b["ilceler"]}
    assert set(ilceler) == {"izmir/bornova", "izmir/konak"}
    kod, ad, il_kod, kutu, hedef, haric, bayt = ilceler["izmir/bornova"]
    assert (ad, il_kod, hedef, haric) == ("Bornova", "izmir", 3, 1)
    assert kutu[0] <= 27.21 <= kutu[2] and kutu[1] <= 38.46 <= kutu[3]
    dosya = cikti / surum["paket"] / "ilce" / "izmir" / "bornova.json"
    assert bayt == dosya.stat().st_size
    ilce = json.loads(dosya.read_text(encoding="utf-8"))
    assert b["mahalleler"]["izmir/bornova"] == [[m, sum(1 for r in ilce["kayitlar"] if r[ALANLAR.index("m")] == n)]
                                                for n, m in enumerate(ilce["mahalleler"])]
    assert b["mahalleler"]["izmir/konak"] == [["Alsancak", 1]]


def test_ayni_slug_cakismasi(tmp_path, ayar):
    gruplar = {}
    for n, ad in enumerate(["Eğil", "Egil"]):
        i = isletme(f"Terzi {n}", kaynak_id=_uuid(20 + n), kategoriler=["tailor"], ilce=ad, il="Diyarbakır")
        gruplar[("Diyarbakır", ad)] = _ham_dosya(tmp_path / f"{n}.jsonl", [i])
    surum = ilceleri_isle(gruplar, tmp_path / "veri", "P-000000", "P", ayar, is_parcacigi=1)
    b = json.loads((tmp_path / "veri" / surum["paket"] / "bolgeler.json").read_text(encoding="utf-8"))
    assert {i[0]: i[1] for i in b["ilceler"]} == {"diyarbakir/egil": "Egil", "diyarbakir/egil-2": "Eğil"}


def test_paket_kimligi_degismez(tmp_path):
    for yol, metin in {"radar/a.py": "x = 1\n", "radar/kaynaklar/b.py": "y = 2\n", "veri/s.yaml": "a: 1\n"}.items():
        (tmp_path / yol).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / yol).write_text(metin, encoding="utf-8")
    k1 = paket_kimligi("2026-12-16.0", kok=tmp_path)
    assert k1 == paket_kimligi("2026-12-16.0", kok=tmp_path)
    assert k1.startswith("2026-12-16.0-") and len(k1.rsplit("-", 1)[1]) == 6
    (tmp_path / "veri/s.yaml").write_text("a: 2\n", encoding="utf-8")
    assert paket_kimligi("2026-12-16.0", kok=tmp_path) != k1
    assert paket_kimligi("2026-11-18.0", kok=tmp_path).startswith("2026-11-18.0-")
