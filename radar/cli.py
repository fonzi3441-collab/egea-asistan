"""Komut satırı: python isletme_bul.py "Bornova, İzmir" [seçenekler]"""
from __future__ import annotations

import argparse
import os
import sys
import time
import webbrowser
from pathlib import Path

from . import __version__, ayarlar
from .cikti import FORMATLAR, hepsini_yaz
from .konum import KonumHatasi
from .sektor import Bilgi
from .skor import SICAK
from .tarama import BuyukAlanHatasi, Secenekler, tara

ORNEKLER = """
örnekler:
  python isletme_bul.py "Bornova, İzmir"
  python isletme_bul.py "Kazımdirik, Bornova, İzmir" --sektor berber,kuafor,mobilya
  python isletme_bul.py "38.4662, 27.2192" --yaricap 800
  python isletme_bul.py "https://www.google.com/maps/@38.4371,27.1421,16z"
  python isletme_bul.py "Alsancak, Konak, İzmir" --google-anahtar ANAHTARINIZ
  python isletme_bul.py --sektorler          (sektör listesi)
  python isletme_bul.py                      (soru-cevap modu)
"""


def arguman_ayristirici() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="isletme_bul.py",
        description="İşletme Radarı: bir bölgedeki işletmeleri bulur, web sitesi olan/olmayan diye ayırır, "
                    "iletişim bilgilerini, sektöre göre çözüm önerilerini ve hazır teklifleri üretir.",
        epilog=ORNEKLER, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("konum", nargs="?", help='Bölge adı ("Bornova, İzmir"), koordinat ("38.46, 27.21") veya Google Haritalar linki')
    p.add_argument("--yaricap", type=float, metavar="METRE", help="Merkezden bu kadar metre içinde ara (varsayılan: bölge sınırı)")
    p.add_argument("--sektor", metavar="LİSTE", help="Sadece bu sektörler (virgülle): berber,restoran,mobilya ...")
    p.add_argument("--kaynak", metavar="LİSTE", help="overture,osm,google (varsayılan: overture+osm, anahtar varsa google)")
    p.add_argument("--google-anahtar", metavar="ANAHTAR", help="Google Places API anahtarı (veya GOOGLE_PLACES_API_KEY)")
    p.add_argument("--google-max-istek", type=int, metavar="N", help="En fazla Google isteği (maliyet sınırı, varsayılan 60)")
    p.add_argument("--site-kontrol-yok", action="store_true", help="Web sitelerini açıp kontrol etme (daha hızlı)")
    p.add_argument("--min-guven", type=float, metavar="0-1", help="Bu güven skorunun altındaki kayıtları ele (varsayılan 0.4)")
    p.add_argument("--teklif-sayisi", type=int, metavar="N", help="En iyi N işletme için teklif dosyası üret (varsayılan 25)")
    p.add_argument("--cikti", default="cikti", metavar="KLASÖR", help="Çıktı klasörü (varsayılan: cikti)")
    p.add_argument("--format", metavar="LİSTE", help="xlsx,html,csv,json,teklif (varsayılan: hepsi)")
    p.add_argument("--buyuk-alan", action="store_true", help="Büyük alan (ör. bütün il) taramasını onayla")
    p.add_argument("--ayarlar", metavar="DOSYA", help="Ayar dosyası (varsayılan: ayarlar.yaml)")
    p.add_argument("--onbellek", metavar="KLASÖR", help="Önbellek klasörü")
    p.add_argument("--overture-surum", metavar="SÜRÜM", help="Belirli bir Overture sürümü (ör. 2026-11-18.0)")
    p.add_argument("--nominatim-yok", action="store_true", help="OpenStreetMap adres aramasını kullanma")
    p.add_argument("--ac", action="store_true", help="Bitince raporu tarayıcıda aç")
    p.add_argument("--sektorler", action="store_true", help="Sektör listesini göster ve çık")
    p.add_argument("--sablonlari-uret", action="store_true", help="teklif-sablonlari/ klasörünü yeniden üret ve çık")
    p.add_argument("--surum", action="version", version=f"İşletme Radarı {__version__}")
    return p


def _utf8() -> None:
    for akis in (sys.stdout, sys.stderr):
        try:
            akis.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
        except (AttributeError, ValueError):
            pass


def _sayi(n: int) -> str:
    return f"{n:,}".replace(",", ".")


class Ilerleme:
    def __init__(self) -> None:
        self.son = 0.0

    def __call__(self, ad: str, bitti: int, toplam: int) -> None:
        simdi = time.monotonic()
        if bitti < toplam and simdi - self.son < 0.5:
            return
        self.son = simdi
        etiket = {"overture": "veri", "site": "site"}.get(ad, ad)
        if sys.stdout.isatty():
            print(f"\r   {etiket}: {bitti}/{toplam}", end="\n" if bitti >= toplam else "", flush=True)
        elif bitti >= toplam or bitti % 50 == 0:
            print(f"   {etiket}: {bitti}/{toplam}", flush=True)


def _sektorleri_listele(bilgi: Bilgi) -> None:
    print("Sektörler (--sektor ile id veya takma ad kullanın):\n")
    for s in bilgi.sektorler:
        takma = ", ".join(s.get("takma_adlar") or [])
        print(f"  {s.get('ikon', '')} {s['id']:<18} {s['ad']:<34} {takma}")


def _soru_cevap(arg: argparse.Namespace) -> bool:
    if not sys.stdin.isatty():
        return False
    print("📡 İşletme Radarı – bölgedeki işletmeleri bulalım.\n")
    print('Konum örnekleri: "Bornova, İzmir"  •  "Kazımdirik, Bornova"  •  "38.4662, 27.2192"  •  Google Haritalar linki')
    while not arg.konum:
        arg.konum = input("📍 Konum: ").strip()
    if arg.sektor is None:
        arg.sektor = input("🏷️  Sektör filtresi (boş = hepsi, ör. berber,mobilya): ").strip() or None
    if arg.yaricap is None:
        y = input("📏 Yarıçap metre (boş = bölge sınırı): ").strip()
        if y:
            try:
                arg.yaricap = float(y.replace(",", "."))
            except ValueError:
                print("   (yarıçap anlaşılamadı, bölge sınırı kullanılacak)")
    arg.ac = True
    return True


def main(argv: list[str] | None = None) -> int:
    _utf8()
    arg = arguman_ayristirici().parse_args(argv)
    try:
        ayar = ayarlar.yukle(arg.ayarlar)
        bilgi = Bilgi()
    except Exception as h:  # noqa: BLE001
        print(f"❌ Ayar/veri dosyası okunamadı: {h}", file=sys.stderr)
        return 2

    if arg.sektorler:
        _sektorleri_listele(bilgi)
        return 0
    if arg.sablonlari_uret:
        from .sablon_uret import hepsini_uret
        yollar = hepsini_uret(bilgi, ayar)
        print(f"✅ {len(yollar)} şablon dosyası üretildi: teklif-sablonlari/")
        return 0
    soru_cevap = False
    if not arg.konum:
        soru_cevap = _soru_cevap(arg)
        if not soru_cevap:
            arguman_ayristirici().print_help()
            return 2

    try:
        sektorler = bilgi.sektor_listesi(arg.sektor)
    except ValueError as h:
        print(f"❌ {h}", file=sys.stderr)
        return 2
    formatlar = [f.strip().lower() for f in (arg.format or ",".join(FORMATLAR)).split(",") if f.strip()]
    bilinmeyen = [f for f in formatlar if f not in FORMATLAR]
    if bilinmeyen:
        print(f"❌ Bilinmeyen format: {', '.join(bilinmeyen)} (seçenekler: {', '.join(FORMATLAR)})", file=sys.stderr)
        return 2

    google_anahtari = (arg.google_anahtar or ayar["google"].get("api_anahtari") or "").strip()
    sec = Secenekler(
        konum=arg.konum,
        yaricap=arg.yaricap,
        sektorler=sektorler,
        kaynaklar=[k for k in (arg.kaynak or "").split(",") if k.strip()],
        google_anahtari=google_anahtari,
        google_max_istek=int(arg.google_max_istek or ayar["google"].get("max_istek") or 60),
        site_kontrol=bool(ayar["tarama"].get("site_kontrol", True)) and not arg.site_kontrol_yok,
        min_guven=float(arg.min_guven if arg.min_guven is not None else ayar["tarama"].get("min_guven", 0.4)),
        buyuk_alan=arg.buyuk_alan,
        onbellek=arg.onbellek,
        overture_surum=arg.overture_surum,
        nominatim=not arg.nominatim_yok,
    )
    baslangic = time.monotonic()
    try:
        sonuc = tara(sec, bilgi, ayar, log=lambda m: print(m, flush=True), ilerleme=Ilerleme())
    except BuyukAlanHatasi as h:
        if soru_cevap and input(f"⚠️  {h}\n   Yine de devam edilsin mi? [e/H]: ").strip().lower() in ("e", "evet", "y"):
            sec.buyuk_alan = True
            sonuc = tara(sec, bilgi, ayar, log=lambda m: print(m, flush=True), ilerleme=Ilerleme())
        else:
            print(f"⚠️  {h}", file=sys.stderr)
            return 3
    except KonumHatasi as h:
        print(f"❌ {h}", file=sys.stderr)
        return 3
    except KeyboardInterrupt:
        print("\nİptal edildi.", file=sys.stderr)
        return 130
    except Exception as h:  # noqa: BLE001
        print(f"❌ Tarama başarısız: {h}", file=sys.stderr)
        if os.environ.get("ISLETME_RADARI_HATA_AYIKLA"):
            raise
        return 1

    teklif_sayisi = int(arg.teklif_sayisi if arg.teklif_sayisi is not None else ayar["tarama"].get("teklif_sayisi", 25))
    yollar = hepsini_yaz(sonuc, bilgi, ayar, Path(arg.cikti), formatlar, teklif_sayisi)
    _ozet_yaz(sonuc, yollar, ayar, time.monotonic() - baslangic)
    if (arg.ac or soru_cevap) and yollar.get("html"):
        try:
            webbrowser.open(Path(yollar["html"]).resolve().as_uri())
        except Exception:  # noqa: BLE001
            pass
    if soru_cevap and sys.stdin.isatty() and os.name == "nt":
        input("\nKapatmak için Enter'a basın...")
    return 0


def _ozet_yaz(sonuc, yollar: dict, ayar: dict, sure: float) -> None:
    st = sonuc.istatistik
    sd = st.get("site_degerlendirme", {})
    print()
    print(f"✅ Bitti ({sure:.0f} sn) – {sonuc.alan.ad}")
    print(f"   Listelenen işletme : {_sayi(st['hedef'])}  ({SICAK}: {_sayi(st['sicak'])})")
    print(f"   🚫 Web sitesi YOK  : {_sayi(st['web_yok'])}")
    print(f"   🌐 Web sitesi VAR  : {_sayi(st['web_var'])}  (eksikli: {sd.get('sorunlu', 0)}, açılmıyor: {sd.get('calismiyor', 0)})")
    print(f"   📱 Cep telefonu    : {_sayi(st['mobil'])}   ✉️ E-posta: {_sayi(st['e_postali'])}")
    print(f"   🗂️ Hariç tutulan   : {_sayi(st['haric'])} (kamu, zincir, rakip, eczane, düşük güven)")
    for u in sonuc.uyarilar:
        print(f"   ⚠️  {u}")
    klasor = yollar["klasor"]
    print(f"\n📂 Çıktılar: {klasor}")
    if yollar.get("xlsx"):
        print("   • isletme-listesi.xlsx – Excel (Web Sitesi Yok / Var / Sektör Çözümleri / Hariç)")
    if yollar.get("html"):
        print("   • rapor.html – telefonda da açılan rapor (WhatsApp/arama butonları, takip durumu)")
    if yollar.get("teklifler"):
        print(f"   • teklifler/ – en iyi {len(yollar['teklifler'])} işletmeye hazır teklif (tarayıcıda açıp PDF yazdırın)")
    if yollar.get("csv"):
        print("   • isletmeler.csv / isletmeler.json – ham liste")
    if sonuc.hedefler:
        print("\n🏆 İlk 5 fırsat:")
        for i in sonuc.hedefler[:5]:
            tel = i.telefon.gorunen if i.telefon else "telefon yok"
            print(f"   {i.oncelik} {i.skor:>3}  {i.ad} – {i.sektor_adi} – {tel}")
    if not ayarlar.ajans_ayarli_mi(ayar):
        print("\nℹ️  Mesaj ve tekliflerde kendi adınızın görünmesi için 'veri/ayarlar.ornek.yaml' dosyasını "
              "'ayarlar.yaml' olarak kopyalayıp doldurun.")


if __name__ == "__main__":
    sys.exit(main())
