"""Türkiye telefon numaralarını tek biçime getirir, cep numarası için WhatsApp linki üretir."""
from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import quote


@dataclass(frozen=True)
class Telefon:
    e164: str          # +905321234567
    ulusal: str        # 5321234567 (Türkiye dışı veya tanınmayan biçimde boş)
    gorunen: str       # 0532 123 45 67
    mobil: bool        # 05xx cep hattı (WhatsApp için aday)
    ozel: bool         # 444 / 0850 / 0800 gibi çağrı merkezi numarası (zincir işareti)


def _gorunen(ulusal: str) -> str:
    return f"0{ulusal[:3]} {ulusal[3:6]} {ulusal[6:8]} {ulusal[8:10]}"


def normalize(ham: str | None) -> Telefon | None:
    """'+90 (232) 464-10-06', '0532 123 45 67', '444 1 444' gibi biçimleri çözer."""
    if not ham:
        return None
    s = str(ham).strip()
    rakam = re.sub(r"\D", "", s)
    if not rakam:
        return None
    arti = s.startswith("+")
    if s.startswith("00"):
        rakam, arti = rakam[2:], True

    ulusal = ""
    if arti:
        if rakam.startswith("90") and len(rakam) == 12:
            ulusal = rakam[2:]
        elif rakam.startswith("90444") and len(rakam) == 9:
            ulusal = rakam[2:]
        else:  # yabancı numara: olduğu gibi bırak
            return Telefon("+" + rakam, "", "+" + rakam, False, False) if len(rakam) >= 8 else None
    elif rakam.startswith("90") and len(rakam) == 12:
        ulusal = rakam[2:]
    elif rakam.startswith("0") and len(rakam) == 11:
        ulusal = rakam[1:]
    elif len(rakam) == 10 and rakam[0] in "2345789":
        ulusal = rakam
    elif len(rakam) == 7 and rakam.startswith("444"):
        ulusal = rakam
    else:
        return None

    if len(ulusal) == 7 and ulusal.startswith("444"):
        return Telefon("+90" + ulusal, ulusal, f"444 {ulusal[3]} {ulusal[4:]}", False, True)
    if len(ulusal) != 10:
        return None
    mobil = ulusal.startswith("5")
    ozel = ulusal.startswith(("850", "800", "822", "444"))
    return Telefon("+90" + ulusal, ulusal, _gorunen(ulusal), mobil, ozel)


def whatsapp_linki(tel: Telefon | None, mesaj: str | None = None) -> str:
    """Cep numarası için önceden doldurulmuş mesajlı wa.me linki."""
    if not tel or not tel.mobil:
        return ""
    link = "https://wa.me/90" + tel.ulusal
    if mesaj:
        link += "?text=" + quote(mesaj, safe="")
    return link


def tel_linki(tel: Telefon | None) -> str:
    return ("tel:" + tel.e164) if tel else ""


_AYRAC = re.compile(r"\s*(?:[/;,|]|\s-\s|\s+veya\s+)\s*")


def ayikla(hamlar: list[str] | None) -> list[Telefon]:
    """Birden çok numara içeren alanları ("0232 ... / 0532 ...") bölüp tekilleştirir."""
    sonuc: list[Telefon] = []
    gorulen: set[str] = set()
    for ham in hamlar or []:
        if not ham:
            continue
        parcalar = [p for p in _AYRAC.split(str(ham)) if p.strip()]
        tel = normalize(ham)
        adaylar = [tel] if tel and len(parcalar) <= 1 else [normalize(p) for p in parcalar]
        for t in adaylar:
            if t and t.e164 not in gorulen:
                gorulen.add(t.e164)
                sonuc.append(t)
    return sonuc
