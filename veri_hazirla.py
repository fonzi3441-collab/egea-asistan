#!/usr/bin/env python3
"""Web uygulamasının Türkiye geneli veri paketini üretir (GitHub Actions'ta çalışır).

    python veri_hazirla.py --cikti build/veri              # tüm Türkiye
    python veri_hazirla.py --cikti build/veri --il izmir   # tek il (deneme)
    python veri_hazirla.py --paket-kimligi                 # önbellek anahtarı için paket kimliği
"""
from __future__ import annotations

import argparse
import sys

if sys.version_info < (3, 10):
    sys.exit("Python 3.10 veya üstü gerekli.")


def main(argv: list[str] | None = None) -> int:
    from radar import ayarlar
    from radar.kaynaklar.overture import Overture
    from radar.veri_paketi import paket_kimligi, paket_uret

    p = argparse.ArgumentParser(description="Web uygulaması için Türkiye geneli veri paketi")
    p.add_argument("--cikti", default="build/veri", help="çıktı klasörü (varsayılan: build/veri)")
    p.add_argument("--overture-surum", help="Overture sürümü (varsayılan: en yenisi)")
    p.add_argument("--il", help="yalnız bu il (slug, ör. izmir) – deneme için")
    p.add_argument("--is", dest="is_parcacigi", type=int, default=4, help="paralel süreç sayısı")
    p.add_argument("--onbellek", help="Overture önbellek klasörü")
    p.add_argument("--paket-kimligi", action="store_true", help="yalnız paket kimliğini yaz ve çık")
    a = p.parse_args(argv)
    for akim in (sys.stdout, sys.stderr):
        try:
            akim.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    ov = Overture(a.onbellek, a.overture_surum, lambda m: print(m, flush=True))
    if a.paket_kimligi:
        print(paket_kimligi(ov.surum))
        return 0
    paket_uret(ov, a.cikti, ayarlar.VARSAYILAN, log=lambda m: print(m, flush=True),
               is_parcacigi=a.is_parcacigi, il_suzgeci=a.il)
    return 0


if __name__ == "__main__":
    sys.exit(main())
