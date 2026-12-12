"""Testler internete çıkmaz: kaynaklar sahte verilerle değiştirilir."""
from __future__ import annotations

import copy
import sys
from pathlib import Path

import pytest

KOK = Path(__file__).resolve().parent.parent
if str(KOK) not in sys.path:
    sys.path.insert(0, str(KOK))

from radar import ayarlar  # noqa: E402
from radar.model import Isletme  # noqa: E402
from radar.sektor import Bilgi  # noqa: E402


@pytest.fixture(scope="session")
def bilgi() -> Bilgi:
    return Bilgi()


@pytest.fixture
def ayar() -> dict:
    """Kullanıcının ayarlar.yaml dosyasından etkilenmeyen varsayılan ayarlar."""
    a = copy.deepcopy(ayarlar.VARSAYILAN)
    a["_dosya"] = ""
    return a


def isletme(ad: str, lat: float = 38.4600, lon: float = 27.2100, **kw) -> Isletme:
    kw.setdefault("kaynak", "overture")
    kw.setdefault("kaynak_id", "test:" + ad)
    kw.setdefault("guven", 0.9)
    return Isletme(ad=ad, lat=lat, lon=lon, **kw)
