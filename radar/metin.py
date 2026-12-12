"""Türkçe metin yardımcıları: küçük harf, sadeleştirme (eşleştirme için), slug."""
from __future__ import annotations

import re
import unicodedata

_TR_KUCUK = str.maketrans({"I": "ı", "İ": "i"})
_ASCII = str.maketrans("ıişğüöçâîû", "iisguocaiu")


def kucuk(s: str | None) -> str:
    """Türkçe kurallarıyla küçük harf (I→ı, İ→i)."""
    return (s or "").translate(_TR_KUCUK).lower()


def sade(s: str | None) -> str:
    """Eşleştirme için: küçük harf, Türkçe karakterleri ASCII'ye indir, noktalama yerine boşluk.

    "Kuaför Şükrü & Oğlu" -> "kuafor sukru oglu"
    """
    s = kucuk(s).translate(_ASCII)
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return " ".join(s.split())


def slug(s: str | None, uzunluk: int = 50) -> str:
    return sade(s).replace(" ", "-")[:uzunluk].strip("-") or "isletme"


def kelime_eslesir(metin_sade: str, anahtar_sade: str) -> bool:
    """Anahtar kelime, metindeki bir kelimenin başında geçiyor mu?

    Türkçe ekler için önek eşleşmesi: "kuafor" -> "kuaforu", "kuaforlugu".
    Anahtar "$" ile biterse tam kelime aranır: "oto$" "otopark"ı yakalamaz.
    """
    if not anahtar_sade:
        return False
    tam = anahtar_sade.endswith("$")
    anahtar = anahtar_sade.rstrip("$").strip()
    desen = r"(?:^| )" + re.escape(anahtar) + (r"(?: |$)" if tam else "")
    return re.search(desen, metin_sade) is not None


def anahtar_sade(s: str) -> str:
    """YAML'daki anahtar kelimeyi eşleştirme biçimine getir ("$" işaretini korur)."""
    tam = s.strip().endswith("$")
    return sade(s) + ("$" if tam else "")


def desen_derle(anahtarlar: list[str], basta: bool = False) -> "re.Pattern[str] | None":
    """Sade anahtar kelimelerden tek bir derlenmiş desen üretir (çok daha hızlı arama için).

    Eşleşen anahtarın çekirdeği 1. grupta döner. basta=True ise sadece metnin başında arar.
    """
    parcalar = []
    for a in sorted({x for x in anahtarlar if x and x.rstrip("$").strip()}, key=len, reverse=True):
        tam = a.endswith("$")
        cekirdek = re.escape(a.rstrip("$").strip())
        parcalar.append(cekirdek + (r"(?= |$)" if tam else ""))
    if not parcalar:
        return None
    on = r"^" if basta else r"(?:^| )"
    return re.compile(on + "(" + "|".join(parcalar) + ")")
