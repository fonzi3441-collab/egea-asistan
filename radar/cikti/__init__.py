"""Tarama sonucunu dosyalara yazar: Excel, HTML rapor, CSV, JSON ve teklifler."""
from __future__ import annotations

import datetime as dt
from pathlib import Path
from typing import Any, Callable

from ..metin import slug
from ..sektor import Bilgi
from . import excel, html, tablo, teklif

FORMATLAR = ("xlsx", "html", "csv", "json", "teklif")


def klasor_adi(sonuc) -> str:
    return f"{slug(sonuc.alan.kisa_ad or sonuc.alan.ad, 40)}-{sonuc.tarih:%Y%m%d-%H%M}"


def hepsini_yaz(sonuc, bilgi: Bilgi, ayar: dict[str, Any], kok: Path, formatlar: list[str] | None = None,
                teklif_sayisi: int = 25, log: Callable[[str], None] = lambda m: None) -> dict[str, Any]:
    formatlar = list(formatlar or FORMATLAR)
    klasor = Path(kok) / klasor_adi(sonuc)
    klasor.mkdir(parents=True, exist_ok=True)
    yollar: dict[str, Any] = {"klasor": klasor}
    # Teklifler önce üretilir: Excel/HTML'deki "Teklifi aç" bağlantıları bunlara gider
    if "teklif" in formatlar and teklif_sayisi > 0:
        yollar["teklifler"] = teklif.teklifleri_yaz(sonuc.hedefler, bilgi, ayar, klasor, teklif_sayisi,
                                                    sonuc.tarih.date(), sonuc.alan.kisa_ad)
    if "xlsx" in formatlar:
        yollar["xlsx"] = excel.yaz(sonuc, bilgi, ayar, klasor / "isletme-listesi.xlsx")
    if "html" in formatlar:
        yollar["html"] = html.yaz(sonuc, bilgi, ayar, klasor / "rapor.html")
    if "csv" in formatlar:
        yollar["csv"] = tablo.csv_yaz(sonuc, bilgi, ayar, klasor / "isletmeler.csv")
    if "json" in formatlar:
        yollar["json"] = tablo.json_yaz(sonuc, bilgi, ayar, klasor / "isletmeler.json")
    return yollar


__all__ = ["FORMATLAR", "hepsini_yaz", "klasor_adi", "dt"]
