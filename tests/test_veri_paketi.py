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
