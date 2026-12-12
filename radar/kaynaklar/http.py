"""Ortak HTTP yardımcıları: tekrar denemeli oturum, uzak dosyadan parça okuma, önbellek klasörü."""
from __future__ import annotations

import io
import os
import threading
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

KULLANICI_AJANI = "IsletmeRadari/1.0 (python-requests)"


def onbellek_klasoru(ozel: str | os.PathLike | None = None) -> Path:
    """Önbellek: --onbellek > ISLETME_RADARI_ONBELLEK > ~/.cache/isletme-radari"""
    yol = ozel or os.environ.get("ISLETME_RADARI_ONBELLEK")
    if yol:
        p = Path(yol)
    elif os.name == "nt" and os.environ.get("LOCALAPPDATA"):
        p = Path(os.environ["LOCALAPPDATA"]) / "isletme-radari"
    else:
        p = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "isletme-radari"
    p.mkdir(parents=True, exist_ok=True)
    return p


_yerel = threading.local()


def oturum() -> requests.Session:
    """İş parçacığı başına tekrar denemeli bir requests oturumu."""
    s = getattr(_yerel, "oturum", None)
    if s is None:
        s = requests.Session()
        s.headers["User-Agent"] = KULLANICI_AJANI
        tekrar = Retry(total=4, connect=4, read=4, backoff_factor=0.8,
                       status_forcelist=(429, 500, 502, 503, 504), allowed_methods=None,
                       raise_on_status=False)
        adaptor = HTTPAdapter(max_retries=tekrar, pool_connections=16, pool_maxsize=16)
        s.mount("https://", adaptor)
        s.mount("http://", adaptor)
        _yerel.oturum = s
    return s


class HttpParcaDosyasi(io.RawIOBase):
    """Uzak bir dosyayı HTTP Range istekleriyle, sadece gereken baytları indirerek okur.

    pyarrow.parquet bu nesneyi normal bir dosya gibi kullanır; böylece GB'larca veriden
    sadece aranan bölgeye ait birkaç MB indirilir.
    """

    def __init__(self, url: str, boyut: int, zaman_asimi: float = 90):
        super().__init__()
        self.url, self.boyut, self.konum = url, int(boyut), 0
        self.zaman_asimi = zaman_asimi
        self.indirilen = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.konum

    def seek(self, ofset: int, nereden: int = 0) -> int:
        if nereden == 0:
            self.konum = ofset
        elif nereden == 1:
            self.konum += ofset
        else:
            self.konum = self.boyut + ofset
        return self.konum

    def read(self, n: int = -1) -> bytes:
        if n is None or n < 0:
            n = self.boyut - self.konum
        if n == 0 or self.konum >= self.boyut:
            return b""
        son = min(self.konum + n, self.boyut) - 1
        r = oturum().get(self.url, headers={"Range": f"bytes={self.konum}-{son}"}, timeout=self.zaman_asimi)
        r.raise_for_status()
        veri = r.content
        if r.status_code == 200 and len(veri) == self.boyut and self.konum:
            veri = veri[self.konum:son + 1]  # sunucu Range desteklemiyorsa
        self.konum += len(veri)
        self.indirilen += len(veri)
        return veri

    def readinto(self, b) -> int:  # type: ignore[override]
        veri = self.read(len(b))
        b[:len(veri)] = veri
        return len(veri)
