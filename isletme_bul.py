#!/usr/bin/env python3
"""İşletme Radarı – çalıştırma dosyası.

Kullanım:
    python isletme_bul.py "Bornova, İzmir"
    python isletme_bul.py --help
"""
import sys

if sys.version_info < (3, 10):
    sys.exit("İşletme Radarı için Python 3.10 veya daha yeni bir sürüm gerekir.")

from radar.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
