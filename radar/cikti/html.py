"""Tek dosyalık, telefonda da çalışan HTML rapor (internet bağlantısı gerektirmez)."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..sektor import Bilgi
from ..skor import geri_donus_ayi, para
from . import ortak
from .teklif import ortam


def _sektor_kartlari(sonuc, bilgi: Bilgi, ayar: dict[str, Any]) -> list[dict[str, Any]]:
    st = sonuc.istatistik["sektorler"]
    sirali = [bilgi.sektor(sid) for sid in st] + [s for s in bilgi.sektorler if s["id"] not in st]
    birim = ayar["teklif"].get("para_birimi", "TL")
    bolge = sonuc.alan.kisa_ad or "bölgeniz"
    kartlar = []
    for s in sirali:
        v = st.get(s["id"], {"toplam": 0, "yok": 0, "var": 0, "sicak": 0})
        paketler = ortak.paket_tablosu(s, ayar, bolge=bolge)
        roi = s.get("roi") or {}
        roi_metni = ""
        if roi.get("aylik_kazanc"):
            pro = next(p for p in paketler if p["id"] == "profesyonel")
            ay = geri_donus_ayi(pro["kurulum"], pro["aylik"], int(roi["aylik_kazanc"]))
            roi_metni = (f"{roi.get('hesap', '')} ≈ aylık {para(roi['aylik_kazanc'], birim)}"
                         + (f" → Profesyonel paket ~{ay} ayda kendini öder" if ay else ""))
        kartlar.append({
            "id": s["id"], "ad": s["ad"], "ikon": s.get("ikon", ""), "sayi": v["toplam"], "yok": v["yok"],
            "var": v["var"], "sicak": v["sicak"], "giris": s.get("giris", ""), "uyari": s.get("uyari", ""),
            "sorunlar": s.get("sorunlar") or [],
            "cozumler": [{"ad": c["ad"], "aciklama": c.get("aciklama", "").replace("{bolge}", bolge),
                          "fayda": c.get("fayda", "").replace("{bolge}", bolge)}
                         for c in sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5))],
            "paketler": paketler, "roi": roi_metni,
        })
    return kartlar


def yaz(sonuc, bilgi: Bilgi, ayar: dict[str, Any], yol: Path) -> Path:
    veri = {
        "anahtar": f"{sonuc.alan.ad}|{sonuc.tarih:%Y%m%d}",
        "takip": ortak.TAKIP_DURUMLARI,
        "yok": [ortak.kayit_sozlugu(i, bilgi, ayar) for i in sonuc.web_yok],
        "var": [ortak.kayit_sozlugu(i, bilgi, ayar) for i in sonuc.web_var],
        "haric": [ortak.kayit_sozlugu(i, bilgi, ayar) for i in sonuc.haric],
    }
    # </script> kaçışı: JSON içindeki "<" karakterlerini < yap
    veri_json = json.dumps(veri, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    st = sonuc.istatistik
    secenekler = [{"id": sid, "ad": bilgi.sektor(sid)["ad"], "ikon": bilgi.sektor(sid).get("ikon", ""),
                   "sayi": v["toplam"]} for sid, v in st["sektorler"].items()]
    adlar = {"overture": "Overture Maps", "osm": "OpenStreetMap", "google": "Google Haritalar"}
    html = ortam().get_template("rapor.html.j2").render(
        alan_ad=sonuc.alan.ad, alan_aciklama=sonuc.alan.aciklama, tarih=sonuc.tarih.strftime("%d.%m.%Y %H:%M"),
        kaynaklar=", ".join(adlar.get(k, k) for k in sonuc.kaynaklar), st=st, sektor_secenekleri=secenekler,
        takip=ortak.TAKIP_DURUMLARI, sektor_kartlari=_sektor_kartlari(sonuc, bilgi, ayar),
        yasal_not=ortak.YASAL_NOT, atiflar=" | ".join(sonuc.atiflar), veri_json=veri_json)
    yol.write_text(html, encoding="utf-8")
    return yol
