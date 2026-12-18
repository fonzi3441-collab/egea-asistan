"""Web uygulamasının JS mantığı Python ile birebir aynı mı? (parite dosyası ve sektör bilgisi)"""
from __future__ import annotations

import json
import shutil
import subprocess

import pytest

from conftest import KOK
from radar import parite

PARITE = KOK / "web" / "test" / "parite.json"


def test_parite_dosyasi_guncel(bilgi):
    assert PARITE.is_file(), "python -m radar.parite web/test/parite.json ile üretin"
    assert PARITE.read_text(encoding="utf-8") == parite.uret(bilgi), \
        "Python mantığı değişmiş: python -m radar.parite web/test/parite.json ile yeniden üretin"


def test_ornek_kayitlar_cesitli(bilgi):
    v = parite.veriler(bilgi)
    kayitlar = [k["kayit"] for k in v["kayitlar"]]
    assert len(kayitlar) == 12
    assert {k["wt"] for k in kayitlar} == {"", "kendi", "ucretsiz"}
    assert any(k["es"] for k in kayitlar) and any(k["os"] for k in kayitlar) and any(k["pl"] for k in kayitlar)
    assert any(k["d"] == "gecici_kapali" for k in kayitlar)
    assert any(t.startswith("+90444") for k in kayitlar for t in k["t"])
    assert any(t.startswith("+44") for k in kayitlar for t in k["t"])
    assert any(not k["mahalle"] for k in kayitlar)                       # bölge ilçeye düşer
    wa = [k["beklenen"]["whatsapp"] for k in v["kayitlar"]]
    assert sum(1 for w in wa if not w) >= 3                               # cep yoksa WhatsApp yok


def test_bilgi_json_python_ile_ayni(tmp_path, bilgi):
    """js-yaml (YAML 1.2) ile PyYAML (YAML 1.1) sektör dosyasını aynı okumalı."""
    node = shutil.which("node")
    if not node or not (KOK / "web" / "node_modules" / "js-yaml").is_dir():
        pytest.skip("node veya web/node_modules yok (cd web && npm ci)")
    hedef = tmp_path / "bilgi.json"
    subprocess.run([node, str(KOK / "web" / "scripts" / "bilgi-hazirla.mjs"), str(hedef)], check=True,
                   capture_output=True)
    assert json.loads(hedef.read_text(encoding="utf-8")) == parite.web_bilgisi(bilgi)


def test_takip_mesaji_turkce_buyuk_i():
    """'İş Emri' küçük harfe 'i̇ş' (birleşik noktalı) değil 'iş' olarak çevrilmeli."""
    from radar.sablon_uret import takip_mesaji
    metin = takip_mesaji({"cozumler": [{"ad": "Servis İş Emri", "oncelik": 1}]})
    assert "servis iş emri konusunda" in metin and "\u0307" not in metin


def test_fikstur_guncel(tmp_path):
    """web/test/fikstur, Task 2 biçiminin güncel halidir (biçim değişirse yeniden üretin)."""
    parite.fikstur_uret(tmp_path)
    kayitli = KOK / "web" / "test" / "fikstur"
    oku = lambda kok: {p.relative_to(kok).as_posix(): p.read_bytes() for p in kok.rglob("*") if p.is_file()}  # noqa: E731
    assert oku(kayitli) == oku(tmp_path), "python -m radar.parite --fikstur web/test/fikstur ile yeniden üretin"
