"""İşletmeye özel, çözüm odaklı HTML teklif dosyaları (tarayıcıda açılır, PDF olarak yazdırılır)."""
from __future__ import annotations

import datetime as dt
from pathlib import Path
from typing import Any, Optional

from jinja2 import Environment, FileSystemLoader, select_autoescape

from ..metin import kucuk, slug
from ..model import Isletme
from ..sektor import Bilgi
from ..skor import geri_donus_ayi, guzel_ad, para
from ..web import _DIZINLER, alan_adi
from . import ortak

SABLONLAR = Path(__file__).resolve().parent.parent / "sablonlar"


def _ilk_kucuk(metin: str) -> str:
    metin = str(metin or "")
    return kucuk(metin[:1]) + metin[1:] if metin[:2] != metin[:2].upper() else metin


def ortam() -> Environment:
    env = Environment(loader=FileSystemLoader(str(SABLONLAR)),
                      autoescape=select_autoescape(["html", "j2"], default_for_string=True),
                      trim_blocks=True, lstrip_blocks=True)
    env.filters["ilk_kucuk"] = _ilk_kucuk
    return env


def teklif_baglami(isl: Isletme, bilgi: Bilgi, ayar: dict[str, Any], no: str,
                   tarih: Optional[dt.date] = None, bolge: str = "") -> dict[str, Any]:
    tarih = tarih or dt.date.today()
    s = bilgi.sektor(isl.sektor_id or "diger")
    onerilen_id = ortak.onerilen_paket_id(isl, ayar)
    paketler = ortak.paket_tablosu(s, ayar, onerilen_id, bolge or isl.bolge)
    onerilen = next(p for p in paketler if p["onerilen"])
    t = ayar["teklif"]
    birim = t.get("para_birimi", "TL")
    roi = None
    r = s.get("roi") or {}
    if r.get("aylik_kazanc"):
        roi = {"hesap": r.get("hesap", ""), "aciklama": str(r.get("aciklama", "")).rstrip("."),
               "kazanc_metin": para(r["aylik_kazanc"], birim),
               "ay": geri_donus_ayi(onerilen["kurulum"], onerilen["aylik"], int(r["aylik_kazanc"]))}
    cozumler = isl.cozumler[:5] if isl.cozumler else []
    return {
        "isl": isl,
        "firma": guzel_ad(isl.ad),
        "bolge": bolge or isl.bolge or "Bulunduğunuz",
        "sektor": s,
        "site_durumu": ortak.site_durumu(isl),
        "web_alan": alan_adi(isl.web) if isl.web else "",
        "sorunlar": ortak.sorunlar(isl),
        "sosyal": [a for a in isl.sosyal if a not in _DIZINLER],
        "platformlar": list(isl.platformlar),
        "mobil": bool(isl.telefon and isl.telefon.mobil),
        "cozumler": cozumler,
        "paketler": paketler,
        "onerilen": onerilen,
        "roi": roi,
        "neden_biz": t.get("neden_biz") or [],
        "ajans": ayar["ajans"],
        "teklif": {
            "no": no,
            "tarih": tarih.strftime("%d.%m.%Y"),
            "gecerlilik": (tarih + dt.timedelta(days=int(t.get("gecerlilik_gun") or 15))).strftime("%d.%m.%Y"),
            "kdv_dahil": bool(t.get("fiyatlara_kdv_dahil")),
            "kdv_orani": t.get("kdv_orani", 20),
            "odeme": t.get("odeme_kosullari", ""),
        },
    }


def teklif_html(isl: Isletme, bilgi: Bilgi, ayar: dict[str, Any], no: str,
                tarih: Optional[dt.date] = None, bolge: str = "") -> str:
    return ortam().get_template("teklif.html.j2").render(**teklif_baglami(isl, bilgi, ayar, no, tarih, bolge))


def teklifleri_yaz(isletmeler: list[Isletme], bilgi: Bilgi, ayar: dict[str, Any], klasor: Path,
                   adet: int, tarih: Optional[dt.date] = None, bolge: str = "") -> list[Path]:
    """En yüksek puanlı `adet` işletme için teklif üretir; isl.teklif_dosyasi göreli yolu doldurulur."""
    tarih = tarih or dt.date.today()
    if adet <= 0 or not isletmeler:
        return []
    hedef = klasor / "teklifler"
    hedef.mkdir(parents=True, exist_ok=True)
    sablon = ortam().get_template("teklif.html.j2")
    yollar = []
    for n, isl in enumerate(sorted(isletmeler, key=lambda i: -i.skor)[:adet], 1):
        no = f"TKL-{tarih.strftime('%Y%m%d')}-{n:03d}"
        dosya = hedef / f"{no}-{slug(isl.ad, 40)}.html"
        dosya.write_text(sablon.render(**teklif_baglami(isl, bilgi, ayar, no, tarih, isl.semt or bolge)),
                         encoding="utf-8")
        isl.teklif_dosyasi = f"teklifler/{dosya.name}"
        yollar.append(dosya)
    return yollar


def sektor_sablonu_html(sektor: dict[str, Any], bilgi: Bilgi, ayar: dict[str, Any]) -> str:
    """Belirli bir işletmeye bağlı olmayan, doldurulabilir sektör teklif şablonu (HTML)."""
    from ..sektor import cozum_oner
    isl = Isletme(kaynak="sablon", kaynak_id="", ad="[Firma Adı]", lat=0, lon=0)
    isl.sektor_id, isl.sektor_adi, isl.web_durumu = sektor["id"], sektor["ad"], "yok"
    isl.semt = "[Bölge]"
    isl.cozumler = cozum_oner(isl, bilgi, adet=None)
    return teklif_html(isl, bilgi, ayar, "TKL-[YYYYAAGG]-[No]", bolge="[Bölge]")
