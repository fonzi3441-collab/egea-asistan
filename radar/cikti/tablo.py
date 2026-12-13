"""CSV (Excel'de Türkçe karakterlerle açılır) ve JSON çıktıları."""
from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from ..sektor import Bilgi
from . import ortak

CSV_ALANLARI = [
    ("Web Durumu", lambda k: "Var" if k["web_durumu"] == "var" else "Yok"),
    ("Öncelik", lambda k: k["oncelik"]), ("Puan", lambda k: k["skor"]), ("Firma Adı", lambda k: k["ad"]),
    ("Sektör", lambda k: k["sektor"]), ("Web Sitesi", lambda k: k["web"]), ("Site Durumu", lambda k: k["site_durumu"]),
    ("Sorunlar", lambda k: " | ".join(k["sorunlar"])), ("Telefon", lambda k: k["telefon"]),
    ("Tüm Telefonlar", lambda k: " / ".join(k["telefonlar"])), ("Cep", lambda k: "Evet" if k["mobil"] else ""),
    ("WhatsApp Linki", lambda k: k["whatsapp"]), ("E-posta", lambda k: ", ".join(k["e_postalar"])),
    ("Dijital Varlık", lambda k: k["dijital_varlik"]), ("Instagram", lambda k: k["instagram"]),
    ("Facebook", lambda k: k["facebook"]), ("Adres", lambda k: k["adres"]), ("Semt", lambda k: k["semt"]),
    ("İlçe", lambda k: k["ilce"]), ("İl", lambda k: k["il"]), ("Enlem", lambda k: k["lat"]),
    ("Boylam", lambda k: k["lon"]), ("Harita", lambda k: k["harita"]), ("Google Puanı", lambda k: k["google_puan"]),
    ("Yorum Sayısı", lambda k: k["yorum_sayisi"]),
    ("Önerilen Çözümler", lambda k: " | ".join(c["ad"] for c in k["cozumler"])),
    ("Önerilen Paket", lambda k: f"{k['paket']}: {k['paket_fiyat']}" if k["paket"] else ""),
    ("İlk Mesaj", lambda k: k["mesaj"]), ("Teklif Dosyası", lambda k: k["teklif"]), ("Kaynak", lambda k: k["kaynak"]),
]


def csv_yaz(sonuc, bilgi: Bilgi, ayar: dict[str, Any], yol: Path) -> Path:
    with open(yol, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow([ad for ad, _ in CSV_ALANLARI])
        for isl in sonuc.hedefler:
            k = ortak.kayit_sozlugu(isl, bilgi, ayar)
            w.writerow(["" if (v := fn(k)) is None else v for _, fn in CSV_ALANLARI])
    return yol


def json_yaz(sonuc, bilgi: Bilgi, ayar: dict[str, Any], yol: Path) -> Path:
    veri = {
        "alan": {"ad": sonuc.alan.ad, "aciklama": sonuc.alan.aciklama, "tur": sonuc.alan.tur,
                 "merkez": [sonuc.alan.lat, sonuc.alan.lon], "bbox": list(sonuc.alan.bbox),
                 "alan_km2": round(sonuc.alan.alan_km2, 2)},
        "tarih": sonuc.tarih.isoformat(timespec="seconds"),
        "kaynaklar": sonuc.kaynaklar,
        "atiflar": sonuc.atiflar,
        "istatistik": sonuc.istatistik,
        "uyarilar": sonuc.uyarilar,
        "isletmeler": [ortak.kayit_sozlugu(i, bilgi, ayar, tum_cozumler=True) for i in sonuc.hedefler],
        "haric": [ortak.kayit_sozlugu(i, bilgi, ayar) for i in sonuc.haric],
    }
    yol.write_text(json.dumps(veri, ensure_ascii=False, indent=1), encoding="utf-8")
    return yol
