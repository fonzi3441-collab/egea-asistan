"""Web adreslerini sınıflandırma ve web sitesi sağlık kontrolü.

- url_sinifla: bir adres kendi sitesi mi, sosyal medya mı, pazar yeri mi, kapanmış mı?
- web_degerlendir: işletmenin tüm adreslerinden "web sitesi var/yok" kararını verir.
- site_kontrol / toplu_kontrol: siteyi açıp çalışıyor mu, mobil uyumlu mu, SSL var mı bakar;
  sayfadaki e-posta, telefon ve sosyal medya adreslerini toplar.
"""
from __future__ import annotations

import datetime as _dt
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from html import unescape
from typing import Any, Callable, Iterable, Optional
from urllib.parse import unquote, urljoin, urlsplit

import requests

from .model import Isletme
from .telefon import ayikla

TARAYICI = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)
_MAKS_BAYT = 1_500_000

# Dijital varlık özetinde gösterilmeyecek (işletmenin kendi hesabı olmayan) dizin/harita kayıtları
_DIZINLER = {"Google", "Google Haritalar", "Google İşletme", "Google+", "Yandex", "Foursquare"}

_HOST_DESEN = re.compile(r"^(?:[\w-]+\.)+[^\W\d_]{2,}$|^(?:[\w-]+\.)+xn--[\w-]+$", re.UNICODE)
_EPOSTA = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
_ESPOSTA_COP_ALANLAR = (
    "example.com", "example.org", "domain.com", "email.com", "yourdomain.com", "sentry.io",
    "wixpress.com", "sentry-next.wixpress.com", "mysite.com", "test.com", "site.com",
    "firma.com", "ornek.com", "eposta.com", "mail.com", "adresiniz.com", "godaddy.com",
)
_RESIM_UZANTI = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".avif")


# ---------------------------------------------------------------------------
# Adres normalizasyonu ve sınıflandırma
# ---------------------------------------------------------------------------

def eposta_mi(ham: str) -> bool:
    s = (ham or "").strip()
    if s.lower().startswith("mailto:"):
        return True
    return bool(_EPOSTA.fullmatch(s))


def normalize_url(ham: str | None) -> str:
    """'www.firma.com' -> 'http://www.firma.com'. Geçersizse boş döner."""
    s = (ham or "").strip().strip("\"'<>()[]{}").strip()
    if not s or eposta_mi(s):
        return ""
    s = s.replace("\\", "/")
    if s.startswith("//"):
        s = "http:" + s
    if not re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", s):
        if re.match(r"^[a-zA-Z]+:", s) and not re.match(r"^[\w.-]+:\d+", s):
            return ""  # javascript:, tel: vb.
        s = "http://" + s
    try:
        parca = urlsplit(s)
    except ValueError:
        return ""
    if parca.scheme.lower() not in ("http", "https"):
        return ""
    host = (parca.hostname or "").rstrip(".")
    if not host or " " in host or not _HOST_DESEN.match(host):
        return ""
    yol = parca.path or ""
    sonuc = f"{parca.scheme.lower()}://{host.lower()}"
    if parca.port and parca.port not in (80, 443):
        sonuc += f":{parca.port}"
    sonuc += yol
    if parca.query:
        sonuc += "?" + parca.query
    return sonuc


def alan_adi(url: str) -> str:
    """'https://www.firma.com.tr/iletisim' -> 'firma.com.tr'"""
    try:
        host = (urlsplit(url).hostname or "").lower().rstrip(".")
    except ValueError:
        return ""
    for onek in ("www.", "m.", "mobile.", "tr-tr.", "tr."):
        if host.startswith(onek) and host.count(".") >= 2:
            host = host[len(onek):]
            break
    return host


def _sonek_eslesir(host: str, alan: str) -> bool:
    return host == alan or host.endswith("." + alan)


def _bul(host: str, alanlar: Iterable[str]) -> str:
    en_uzun = ""
    for a in alanlar:
        if _sonek_eslesir(host, a) and len(a) > len(en_uzun):
            en_uzun = a
    return en_uzun


def url_sinifla(url: str, web_kurallari: dict[str, Any]) -> tuple[str, str]:
    """(tür, ad) döndürür. tür: kendi | ucretsiz | sosyal | platform | kapanmis | gecersiz"""
    host = alan_adi(url)
    if not host:
        return "gecersiz", ""
    try:
        yol = urlsplit(url).path.strip("/")
    except ValueError:
        yol = ""
    if _bul(host, web_kurallari.get("kapanmis") or []):
        return "kapanmis", "business.site"
    if not yol and _bul(host, web_kurallari.get("eposta_servisleri") or []):
        return "gecersiz", host
    if _bul(host, web_kurallari.get("ucretsiz_altyapi") or []):
        return "ucretsiz", host
    sosyal = web_kurallari.get("sosyal") or {}
    s = _bul(host, sosyal.keys())
    if s:
        return "sosyal", sosyal[s]
    platform = web_kurallari.get("platform") or {}
    p = _bul(host, platform.keys())
    if p:
        return "platform", platform[p]
    return "kendi", host


def _whatsapp_numarasi(url: str) -> str:
    """wa.me/905321234567 veya api.whatsapp.com/send?phone=... içinden numara."""
    try:
        parca = urlsplit(url)
    except ValueError:
        return ""
    host = (parca.hostname or "").lower()
    if host.endswith("wa.me"):
        rakam = re.sub(r"\D", "", parca.path)
    elif "whatsapp.com" in host:
        m = re.search(r"phone=\+?(\d+)", parca.query or "")
        rakam = m.group(1) if m else ""
    else:
        return ""
    return "+" + rakam if len(rakam) >= 11 else ""


def web_degerlendir(isl: Isletme, web_kurallari: dict[str, Any]) -> None:
    """İşletmenin adreslerini sınıflandırır: web, web_turu, sosyal, platformlar, web_durumu."""
    kendi: list[tuple[str, str]] = []
    isl.sosyal, isl.platformlar = dict(isl.sosyal), dict(isl.platformlar)
    isl.olasi_site = ""
    for ham in list(isl.web_adresleri) + list(isl.sosyal_adresler):
        if not ham:
            continue
        if eposta_mi(ham):
            e = ham.strip()
            e = e[7:] if e.lower().startswith("mailto:") else e
            if e.lower() not in (x.lower() for x in isl.e_postalar):
                isl.e_postalar.append(e)
            continue
        url = normalize_url(ham)
        if not url:
            continue
        tur, ad = url_sinifla(url, web_kurallari)
        if tur == "sosyal":
            isl.sosyal.setdefault(ad, url)
            numara = _whatsapp_numarasi(url)
            if numara and numara not in isl.telefonlar_ham:
                isl.telefonlar_ham.append(numara)
        elif tur == "platform":
            isl.platformlar.setdefault(ad, url)
        elif tur == "kapanmis":
            isl.eski_site = isl.eski_site or url
        elif tur in ("kendi", "ucretsiz"):
            kendi.append((tur, url))
    if kendi:
        kendi.sort(key=lambda t: (t[0] != "kendi", len(t[1])))
        isl.web_turu, isl.web = kendi[0]
        isl.web_durumu = "var"
        if isl.web_turu == "ucretsiz" and not isl.site_degerlendirme:
            isl.site_degerlendirme = "sorunlu"
    else:
        isl.web, isl.web_turu, isl.web_durumu = "", "", "yok"
        isl.olasi_site = olasi_site(isl, web_kurallari)
    isl.dijital_varlik = dijital_varlik_ozeti(isl)


def olasi_site(isl: Isletme, web_kurallari: dict[str, Any]) -> str:
    """info@firmaadi.com.tr gibi kurumsal e-posta varsa firmaadi.com.tr sitesi olabilir."""
    servisler = web_kurallari.get("eposta_servisleri") or []
    for e in isl.e_postalar:
        if "@" not in e:
            continue
        alan = e.rsplit("@", 1)[1].strip().lower().rstrip(".")
        if not alan or _bul(alan, servisler):
            continue
        url = normalize_url(alan)
        if url and url_sinifla(url, web_kurallari)[0] == "kendi":
            return url
    return ""


def dijital_varlik_ozeti(isl: Isletme) -> str:
    adlar = [a for a in isl.sosyal if a not in _DIZINLER] + list(isl.platformlar)
    if isl.web_durumu == "yok" and isl.eski_site:
        adlar.append("kapanmış business.site")
    if isl.web_durumu == "yok" and isl.olasi_site:
        adlar.append(f"e-posta alan adı {alan_adi(isl.olasi_site)} (site olabilir)")
    return ", ".join(dict.fromkeys(adlar)) or "Hiçbiri"


# ---------------------------------------------------------------------------
# Sayfa analizi
# ---------------------------------------------------------------------------

_PARK = (
    "domain is for sale", "this domain may be for sale", "buy this domain", "is for sale!",
    "domain parking", "parked free", "parkingcrew", "sedoparking", "sedo.com/search",
    "hugedomains", "afternic", "dan.com", "bodis.com", "this domain is parked",
    "bu alan adı satılık", "bu domain satılık", "alan adı satılıktır", "satılık alan adı",
    "satılık domain", "bu alan adı kullanıma hazır", "domain default page",
    "apache2 ubuntu default page", "apache2 debian default page", "welcome to nginx",
    "<title>it works", "<title>index of /", "default web site page", "future home of",
    "account suspended", "this account has been suspended", "hesap askıya alındı",
    "web sitesi askıya alındı", "bu web sitesi geçici olarak kapatılmıştır", "hosting süresi dolmuştur",
    "plesk default page", "web server's default page",
)
_YAPIM = (
    "yapım aşamasında", "yapim asamasinda", "yapım aşamasındadır", "çok yakında", "cok yakinda",
    "under construction", "coming soon", "bakım çalışması", "bakımdayız", "bakim modu",
    "site bakımda", "maintenance mode", "yakında hizmetinizdeyiz", "yakında yayında",
    "sitemiz yenileniyor", "web sitemiz yenileniyor", "we'll be back soon",
)
_ERISIM = ("just a moment...", "attention required", "cf-browser-verification", "captcha",
           "access denied", "ddos-guard", "checking your browser")


def _metin(html: str) -> str:
    html = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", html)
    return re.sub(r"\s+", " ", unescape(re.sub(r"(?s)<[^>]+>", " ", html))).strip()


def _cf_coz(hexs: str) -> str:
    try:
        anahtar = int(hexs[:2], 16)
        return "".join(chr(int(hexs[i:i + 2], 16) ^ anahtar) for i in range(2, len(hexs), 2))
    except ValueError:
        return ""


def gecerli_eposta(e: str) -> bool:
    e = e.strip().lower()
    if not _EPOSTA.fullmatch(e) or len(e) > 80:
        return False
    if e.endswith(_RESIM_UZANTI) or re.search(r"@\d+x\.", e):
        return False
    alan = e.split("@", 1)[1]
    return not any(_sonek_eslesir(alan, c) for c in _ESPOSTA_COP_ALANLAR)


def eposta_ayikla(html: str) -> list[str]:
    adaylar: list[str] = []
    for m in re.finditer(r"mailto:([^\"'?>\s]+)", html, re.I):
        adaylar.append(unquote(m.group(1)))
    for hexs in re.findall(r"data-cfemail=\"([0-9a-fA-F]+)\"", html):
        adaylar.append(_cf_coz(hexs))
    for hexs in re.findall(r"/cdn-cgi/l/email-protection#([0-9a-fA-F]+)", html):
        adaylar.append(_cf_coz(hexs))
    metin = unescape(html).replace("[at]", "@").replace("(at)", "@")
    adaylar.extend(_EPOSTA.findall(metin))
    sonuc: list[str] = []
    for e in adaylar:
        e = e.strip().strip(".").lower()
        if gecerli_eposta(e) and e not in sonuc:
            sonuc.append(e)
    return sonuc[:5]


def _sosyal_baglantilar(html: str, web_kurallari: dict[str, Any]) -> dict[str, str]:
    sonuc: dict[str, str] = {}
    for href in re.findall(r"href=[\"']([^\"'#]+)[\"']", html, re.I):
        if not re.match(r"https?://", href, re.I):
            continue
        url = normalize_url(href)
        if not url:
            continue
        tur, ad = url_sinifla(url, web_kurallari)
        if tur == "sosyal" and ad not in _DIZINLER and ad not in sonuc:
            yol = urlsplit(url).path.strip("/")
            if yol and not yol.startswith(("sharer", "share", "intent", "dialog", "plugins", "tr/")):
                sonuc[ad] = url
    return sonuc


def html_analiz(html: str, son_url: str, sure: float | None = None,
                web_kurallari: dict[str, Any] | None = None, simdi_yil: int | None = None) -> dict[str, Any]:
    """Sayfa içeriğinden durum, sorunlar ve iletişim bilgisi çıkarır (ağ erişimi yapmaz)."""
    simdi_yil = simdi_yil or _dt.date.today().year
    kucuk_html = html.lower()
    metin = _metin(html)
    m = re.search(r"(?is)<title[^>]*>(.*?)</title>", html)
    baslik = re.sub(r"\s+", " ", unescape(m.group(1))).strip()[:160] if m else ""

    durum, aciklama = "calisiyor", ""
    if len(metin) < 6000 and any(k in kucuk_html for k in _PARK):
        durum, aciklama = "park", "Alan adı boş/park sayfası ya da varsayılan sunucu sayfası gösteriyor"
    elif len(metin) < 2500 and any(k in kucuk_html for k in _YAPIM):
        durum, aciklama = "yapim", "Site 'yapım aşamasında / çok yakında' sayfası gösteriyor"
    elif len(metin) < 40 and not re.search(r"<script", kucuk_html):
        durum, aciklama = "park", "Sayfa boş"

    sorunlar: list[str] = []
    https = son_url.lower().startswith("https://")
    mobil = bool(re.search(r"<meta[^>]+name=[\"']?viewport", html, re.I))
    yillar = [int(y) for y in re.findall(
        r"(?:©|&copy;|&#169;|&#xa9;|copyright)\s*(?:[^<\d]{0,40})?(?:(?:19|20)\d{2}\s*[-–—]\s*)?((?:19|20)\d{2})",
        html, re.I) if int(y) <= simdi_yil + 1]
    yil = max(yillar) if yillar else None
    if durum == "calisiyor":
        if not https:
            sorunlar.append("Güvenli bağlantı (HTTPS/SSL) yok; tarayıcı 'Güvenli değil' uyarısı gösteriyor")
        if not mobil:
            sorunlar.append("Mobil uyumlu değil; telefonda küçük ve kaymış görünüyor")
        if re.search(r"<frameset|\.swf[\"'?]|shockwave-flash", kucuk_html):
            sorunlar.append("Eski teknoloji (Flash/çerçeve) kullanıyor")
        if yil and yil <= simdi_yil - 3:
            sorunlar.append(f"Uzun süredir güncellenmemiş görünüyor (© {yil})")
        if sure is not None and sure > 5:
            sorunlar.append(f"Yavaş açılıyor (~{sure:.0f} sn)")
        if not baslik or not re.search(r"<meta[^>]+name=[\"']?description", html, re.I):
            sorunlar.append("Google için temel SEO bilgileri eksik (sayfa başlığı/açıklaması)")

    telefonlar = [t.gorunen for t in ayikla(
        [unquote(t) for t in re.findall(r"href=[\"']tel:([^\"']+)[\"']", html, re.I)])]
    return {
        "durum": durum,
        "aciklama": aciklama,
        "son_url": son_url,
        "https": https,
        "mobil": mobil,
        "sure": round(sure, 1) if sure is not None else None,
        "yil": yil,
        "baslik": baslik,
        "sorunlar": sorunlar,
        "e_postalar": eposta_ayikla(html),
        "telefonlar": telefonlar[:3],
        "sosyal": _sosyal_baglantilar(html, web_kurallari or {}),
        "iletisim_linki": _iletisim_linki(html, son_url),
    }


def _iletisim_linki(html: str, taban: str) -> str:
    for m in re.finditer(r"<a[^>]+href=[\"']([^\"'#]+)[\"'][^>]*>(.*?)</a>", html, re.I | re.S):
        href, yazi = m.group(1), _metin(m.group(2)).lower()
        hedef = (href + " " + yazi).lower()
        if any(k in hedef for k in ("iletisim", "iletişim", "contact", "bize-ulasin", "bize ulaşın", "ulasim")):
            url = urljoin(taban, href)
            if alan_adi(url) == alan_adi(taban) and url.rstrip("/") != taban.rstrip("/"):
                return url
    return ""


# ---------------------------------------------------------------------------
# Canlı kontrol
# ---------------------------------------------------------------------------

def yeni_oturum(havuz: int = 32) -> requests.Session:
    s = requests.Session()
    s.headers.update({
        "User-Agent": TARAYICI,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.6",
    })
    adaptor = requests.adapters.HTTPAdapter(pool_connections=havuz, pool_maxsize=havuz, max_retries=0)
    s.mount("http://", adaptor)
    s.mount("https://", adaptor)
    return s


def _icerik_oku(yanit: requests.Response) -> str:
    parcalar, toplam = [], 0
    for parca in yanit.iter_content(chunk_size=65536):
        parcalar.append(parca)
        toplam += len(parca)
        if toplam >= _MAKS_BAYT:
            break
    ham = b"".join(parcalar)
    kodlama = None
    tur = yanit.headers.get("Content-Type", "")
    m = re.search(r"charset=([\w-]+)", tur, re.I) or re.search(rb"charset=[\"']?([\w-]+)", ham[:4096], re.I)
    if m:
        kodlama = m.group(1).decode() if isinstance(m.group(1), bytes) else m.group(1)
    try:
        return ham.decode(kodlama or "utf-8", errors="replace")
    except LookupError:
        return ham.decode("utf-8", errors="replace")


def _hata_aciklamasi(hata: Exception) -> tuple[str, str]:
    """(durum, açıklama) — durum: calismiyor | erisim_kisitli"""
    metin = str(hata).lower()
    if isinstance(hata, requests.exceptions.ProxyError) or "proxy" in metin:
        return "erisim_kisitli", "Ağ/proxy engeli nedeniyle kontrol edilemedi"
    if isinstance(hata, requests.exceptions.SSLError):
        return "calismiyor", "SSL sertifikası hatalı veya süresi dolmuş"
    if isinstance(hata, requests.exceptions.TooManyRedirects):
        return "calismiyor", "Yönlendirme döngüsü – site açılmıyor"
    if isinstance(hata, (requests.exceptions.ConnectTimeout, requests.exceptions.ReadTimeout)):
        return "calismiyor", "Zaman aşımı – site yanıt vermiyor"
    if any(k in metin for k in ("name or service not known", "nodename nor servname", "getaddrinfo failed",
                                "name resolution", "no address associated", "nameresolutionerror")):
        return "calismiyor", "Alan adı çözülemiyor (süresi dolmuş veya hiç kurulmamış olabilir)"
    if isinstance(hata, requests.exceptions.ConnectionError):
        return "calismiyor", "Sunucuya bağlanılamıyor"
    return "calismiyor", f"Açılamadı ({type(hata).__name__})"


def site_kontrol(url: str, web_kurallari: dict[str, Any] | None = None,
                 oturum: Optional[requests.Session] = None, zaman_asimi: tuple[float, float] = (6, 12),
                 iletisim_sayfasi: bool = True) -> dict[str, Any]:
    oturum = oturum or yeni_oturum(4)
    web_kurallari = web_kurallari or {}
    url = normalize_url(url)
    if not url:
        return {"durum": "calismiyor", "aciklama": "Geçersiz adres", "sorunlar": []}
    denemeler = [url]
    if url.startswith("http://"):
        denemeler = ["https://" + url[7:], url]
    elif url.startswith("https://"):
        denemeler = [url, "http://" + url[8:]]
    son_hata: Exception | None = None
    ssl_sorunu = False
    for deneme in denemeler:
        t0 = time.monotonic()
        try:
            yanit = oturum.get(deneme, timeout=zaman_asimi, allow_redirects=True, stream=True)
        except requests.exceptions.SSLError as h:
            son_hata = h
            ssl_sorunu = ssl_sorunu or url.startswith("https://")
            continue
        except requests.exceptions.RequestException as h:
            son_hata = h
            if isinstance(h, requests.exceptions.ProxyError):
                break
            continue
        try:
            html = _icerik_oku(yanit) if "html" in yanit.headers.get("Content-Type", "html").lower() else ""
        except requests.exceptions.RequestException as h:
            son_hata = h
            yanit.close()
            continue
        finally:
            yanit.close()
        sure = time.monotonic() - t0
        return _yanit_degerlendir(yanit, html, sure, ssl_sorunu, web_kurallari, oturum, zaman_asimi,
                                  iletisim_sayfasi)
    durum, aciklama = _hata_aciklamasi(son_hata) if son_hata else ("calismiyor", "Açılamadı")
    return {"durum": durum, "aciklama": aciklama, "son_url": url, "sorunlar": [],
            "e_postalar": [], "telefonlar": [], "sosyal": {}}


def _yanit_degerlendir(yanit, html, sure, ssl_sorunu, web_kurallari, oturum, zaman_asimi, iletisim_sayfasi):
    son_url = yanit.url
    kod = yanit.status_code
    kucuk = html[:20000].lower()
    temel = {"son_url": son_url, "http_kodu": kod, "sorunlar": [], "e_postalar": [], "telefonlar": [], "sosyal": {}}
    tur, ad = url_sinifla(son_url, web_kurallari)
    if tur in ("sosyal", "platform"):
        return {**temel, "durum": "yonlendirme_sosyal",
                "aciklama": f"Alan adı doğrudan {ad} sayfasına yönleniyor; gerçek bir web sitesi yok",
                "sorunlar": [f"Kendi web sitesi yok; alan adı {ad} sayfasına yönleniyor"]}
    if kod in (401, 403, 429) or (kod == 503 and any(k in kucuk for k in _ERISIM)):
        return {**temel, "durum": "erisim_kisitli", "aciklama": f"Site otomatik kontrole izin vermiyor (HTTP {kod})"}
    if kod in (404, 410):
        return {**temel, "durum": "calismiyor", "aciklama": f"Sayfa bulunamadı (HTTP {kod})"}
    if kod >= 500:
        return {**temel, "durum": "calismiyor", "aciklama": f"Sunucu hatası (HTTP {kod})"}
    if kod >= 400:
        return {**temel, "durum": "calismiyor", "aciklama": f"Hata (HTTP {kod})"}
    sonuc = html_analiz(html, son_url, sure, web_kurallari)
    sonuc["http_kodu"] = kod
    if ssl_sorunu and not sonuc["https"]:
        sonuc["sorunlar"] = [s for s in sonuc["sorunlar"] if not s.startswith("Güvenli bağlantı")]
        sonuc["sorunlar"].insert(0, "SSL sertifikası hatalı veya süresi dolmuş; tarayıcı güvenlik uyarısı veriyor")
    if (iletisim_sayfasi and sonuc["durum"] == "calisiyor" and not sonuc["e_postalar"]
            and sonuc.get("iletisim_linki")):
        try:
            y2 = oturum.get(sonuc["iletisim_linki"], timeout=zaman_asimi, allow_redirects=True, stream=True)
            try:
                if y2.status_code < 400:
                    h2 = _icerik_oku(y2)
                    sonuc["e_postalar"] = eposta_ayikla(h2)
                    if not sonuc["telefonlar"]:
                        sonuc["telefonlar"] = [t.gorunen for t in ayikla(
                            [unquote(t) for t in re.findall(r"href=[\"']tel:([^\"']+)[\"']", h2, re.I)])][:3]
            finally:
                y2.close()
        except requests.exceptions.RequestException:
            pass
    return sonuc


def degerlendirme(site: dict[str, Any] | None, web_turu: str = "") -> str:
    """Canlı kontrol sonucunu çözüm eşleştirmede kullanılan tek kelimeye indirger."""
    if not site or site.get("durum") in (None, "kontrol_edilmedi"):
        return "sorunlu" if web_turu == "ucretsiz" else "kontrol_edilmedi"
    durum = site["durum"]
    if durum == "erisim_kisitli":
        return "sorunlu" if web_turu == "ucretsiz" else "kontrol_edilemedi"
    if durum in ("calismiyor", "park", "yapim"):
        return "calismiyor"
    if durum == "yonlendirme_sosyal" or site.get("sorunlar") or web_turu == "ucretsiz":
        return "sorunlu"
    return "iyi"


SITE_DURUM_ADI = {
    "calisiyor": "Çalışıyor",
    "calismiyor": "Açılmıyor",
    "park": "Boş / park sayfası",
    "yapim": "Yapım aşamasında",
    "erisim_kisitli": "Kontrol edilemedi",
    "yonlendirme_sosyal": "Sosyal medyaya yönleniyor",
    "kontrol_edilmedi": "Kontrol edilmedi",
}

DEGERLENDIRME_ADI = {
    "iyi": "İyi durumda",
    "sorunlu": "Eksikleri var",
    "calismiyor": "Çalışmıyor",
    "kontrol_edilmedi": "Kontrol edilmedi",
    "kontrol_edilemedi": "Kontrol edilemedi",
}


def sonucu_uygula(isl: Isletme, site: dict[str, Any]) -> None:
    """Kontrol sonucunu işletmeye işler (e-posta, telefon, sosyal hesapları da tamamlar)."""
    if isl.web_turu == "ucretsiz":
        site.setdefault("sorunlar", [])
        notu = "Ücretsiz alt alan adı kullanılıyor (kendi alan adınız yok, kurumsal görünmüyor)"
        if notu not in site["sorunlar"]:
            site["sorunlar"].append(notu)
    isl.site = site
    isl.site_degerlendirme = degerlendirme(site, isl.web_turu)
    for e in site.get("e_postalar") or []:
        if e.lower() not in (x.lower() for x in isl.e_postalar):
            isl.e_postalar.append(e)
    if not isl.telefonlar and site.get("telefonlar"):
        isl.telefonlar = ayikla(site["telefonlar"])
    for ad, url in (site.get("sosyal") or {}).items():
        isl.sosyal.setdefault(ad, url)
    isl.dijital_varlik = dijital_varlik_ozeti(isl)


def olasi_siteleri_kontrol_et(isletmeler: list[Isletme], web_kurallari: dict[str, Any],
                              is_parcacigi: int = 16) -> int:
    """E-posta alan adından tahmin edilen siteleri dener; açılanları "web sitesi var"a taşır."""
    hedef = [i for i in isletmeler if i.web_durumu == "yok" and i.olasi_site]
    if not hedef:
        return 0
    oturum = yeni_oturum(max(8, is_parcacigi * 2))
    with ThreadPoolExecutor(max_workers=max(1, is_parcacigi)) as havuz:
        sonuclar = list(havuz.map(lambda i: site_kontrol(i.olasi_site, web_kurallari, oturum,
                                                         zaman_asimi=(5, 8), iletisim_sayfasi=False), hedef))
    bulunan = 0
    for isl, site in zip(hedef, sonuclar):
        if site.get("durum") in ("calisiyor", "yonlendirme_sosyal") and "http_kodu" in site:
            isl.web, isl.web_turu, isl.web_durumu = isl.olasi_site, "kendi", "var"
            isl.notlar.append("Web sitesi e-posta alan adından bulundu (harita kaydında yazmıyor)")
            bulunan += 1
        else:
            isl.notlar.append(f"E-posta alan adındaki site ({alan_adi(isl.olasi_site)}) açılmıyor")
        isl.olasi_site = ""
        isl.dijital_varlik = dijital_varlik_ozeti(isl)
    return bulunan


def toplu_kontrol(isletmeler: list[Isletme], web_kurallari: dict[str, Any], is_parcacigi: int = 16,
                  ilerleme: Callable[[int, int], None] | None = None) -> dict[str, int]:
    """Web sitesi olan işletmeleri paralel kontrol eder. Özet sayıları döndürür."""
    hedef = [i for i in isletmeler if i.web]
    oturum = yeni_oturum(max(8, is_parcacigi * 2))
    kilit = threading.Lock()
    bitti = 0
    sonuclar: dict[int, dict[str, Any]] = {}
    alan_onbellek: dict[str, dict[str, Any]] = {}

    def isle(sira: int, isl: Isletme) -> None:
        nonlocal bitti
        anahtar = alan_adi(isl.web) + urlsplit(isl.web).path.rstrip("/")
        with kilit:
            onceki = alan_onbellek.get(anahtar)
        site = dict(onceki) if onceki else site_kontrol(isl.web, web_kurallari, oturum)
        with kilit:
            alan_onbellek.setdefault(anahtar, site)
            sonuclar[sira] = site
            bitti += 1
            if ilerleme:
                ilerleme(bitti, len(hedef))

    with ThreadPoolExecutor(max_workers=max(1, is_parcacigi)) as havuz:
        isler = [havuz.submit(isle, n, i) for n, i in enumerate(hedef)]
        for _ in as_completed(isler):
            pass

    # Neredeyse hepsi bağlantı hatası verdiyse sorun bizim ağımızdadır: siteleri "ölü" sayma.
    baglanti_hatasi = sum(1 for s in sonuclar.values()
                          if s.get("durum") == "calismiyor" and "http_kodu" not in s)
    ag_sorunu = len(sonuclar) >= 8 and baglanti_hatasi / max(1, len(sonuclar)) >= 0.9
    ozet = {"kontrol": len(hedef), "ag_sorunu": int(ag_sorunu)}
    for sira, isl in enumerate(hedef):
        site = sonuclar[sira]
        if ag_sorunu and site.get("durum") == "calismiyor" and "http_kodu" not in site:
            site = {**site, "durum": "erisim_kisitli",
                    "aciklama": "Bağlantı kurulamadı (internet/ağ sorunu olabilir); tekrar deneyin"}
        sonucu_uygula(isl, site)
        ozet[site["durum"]] = ozet.get(site["durum"], 0) + 1
    return ozet
