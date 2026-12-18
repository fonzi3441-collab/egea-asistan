"""teklif-sablonlari/ klasörünü veri/sektorler.yaml'dan üretir.

Her sektör için: "neler yapılabilir" listesi, (A) sektörel paket teklifi, (B) çözüm odaklı teklif,
(C) ilk WhatsApp mesajı, (D) takip mesajı. Ayrıca genel teklif formatı ve itiraz karşılama rehberi.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any

from .ayarlar import KOK
from .sektor import Bilgi
from .skor import geri_donus_ayi, para
from .cikti import ortak
from .cikti.teklif import sektor_sablonu_html

UYARI = ("> Bu dosya `python isletme_bul.py --sablonlari-uret` komutuyla `veri/sektorler.yaml` ve "
         "ayarlardan otomatik üretilir. Kalıcı değişiklik için YAML'ı düzenleyip komutu tekrar çalıştırın. "
         "Köşeli parantezli `[...]` yerleri doldurun. Fiyatlar örnektir.")

ITIRAZLAR = [
    ("\"Instagram'ım var, yetiyor.\"",
     "Instagram'da sadece sizi zaten takip edenler görüyor. Google'da \"[bölge] [hizmet]\" diye arayan yeni "
     "müşteri ise web sitesi ve Google profili olan rakibe gidiyor. Site, Instagram'ı da besler: tek tıkla "
     "randevu/sipariş, menü, fiyat listesi orada durur."),
    ("\"Pahalı.\"",
     "Aylık maliyeti günlük bir çay-simit parasına bölün; ayda [X] yeni müşteri kazandırması yeterli. "
     "Başlangıç paketiyle küçük başlayıp sonuç gördükçe büyütebiliriz."),
    ("\"Daha önce yaptırdım, işe yaramadı.\"",
     "Çoğu site yapılıp bırakılıyor. Biz siteyi Google profili, yorum toplama ve randevu/sipariş sistemiyle "
     "birlikte kuruyor, ilk 3 ay sonuçları (arama, tıklama, talep sayısı) birlikte ölçüyoruz."),
    ("\"Zamanım yok.\"",
     "Sizden sadece 15 dakikalık bir görüşme ve birkaç fotoğraf istiyoruz; gerisini biz hazırlıyoruz. "
     "Sistem kurulduktan sonra telefonla randevu/sipariş trafiği azaldığı için zaman kazandırıyor."),
    ("\"Düşüneyim.\"",
     "Tabii. Kararınızı kolaylaştırmak için size özel kısa bir örnek hazırlayıp göndereyim mi? "
     "Bakıp beğenmezseniz hiçbir yükümlülüğünüz olmaz. [Gün] günü tekrar yazabilir miyim?"),
    ("\"Müşterim zaten mahalleden, internete ihtiyacım yok.\"",
     "Mahalleye yeni taşınanlar ve yoldan geçenler de önce Google'a bakıyor. Mevcut müşteriniz için de "
     "online randevu/sipariş ve hatırlatma, gelme sıklığını artırıyor."),
]


def _tablo(basliklar: list[str], satirlar: list[list[Any]]) -> str:
    def h(x: Any) -> str:
        return str(x).replace("|", "\\|").replace("\n", " ")
    return "\n".join(["| " + " | ".join(basliklar) + " |", "|" + "---|" * len(basliklar)]
                     + ["| " + " | ".join(h(x) for x in s) + " |" for s in satirlar])


def _mesaj(s: dict[str, Any], ayar: dict[str, Any]) -> str:
    metin = s.get("mesaj", "")
    for k, v in {"firma": "[Firma Adı]", "bolge": "[Bölge]", "gonderen": "[Adınız]", "ajans": "[Ajans Adı]",
                 "durum": "[durum: ör. Google'da işletmenize ait bir web sitesi göremedim]"}.items():
        metin = metin.replace("{" + k + "}", v)
    ret = (ayar.get("mesaj") or {}).get("ret_satiri", "")
    return metin + ("\n" + ret if ret else "")


def takip_mesaji(s: dict[str, Any], firma: str = "[Firma Adı]") -> str:
    """Cevap gelmezse 3-4 gün sonra gönderilen kısa takip mesajı."""
    cozumler = sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5))
    # "İ".lower() birleşik noktalı "i̇" verir; "İş Emri" -> "iş emri" olsun
    konu = cozumler[0]["ad"].replace("İ", "i").lower() if cozumler else "dijital çözümler"
    return (f"Merhaba {firma}, geçen hafta {konu} konusunda yazmıştım. Size özel hazırladığım örneği 2 dakikada "
            "gösterebilirim; bu hafta uygun bir saatiniz var mı? İlgilenmiyorsanız da yazmanız yeterli, tekrar "
            "rahatsız etmem.")


def sektor_md(s: dict[str, Any], bilgi: Bilgi, ayar: dict[str, Any]) -> str:
    t = ayar["teklif"]
    birim = t.get("para_birimi", "TL")
    paketler = ortak.paket_tablosu(s, ayar, bolge="[Bölge]")
    pro = next(p for p in paketler if p["onerilen"])
    cozumler = sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5))
    b = lambda x: str(x).replace("{bolge}", "[Bölge]")  # noqa: E731
    roi = s.get("roi") or {}
    ay = geri_donus_ayi(pro["kurulum"], pro["aylik"], int(roi.get("aylik_kazanc") or 0)) if roi else None
    kdv = "KDV dahildir" if t.get("fiyatlara_kdv_dahil") else f"KDV (%{t.get('kdv_orani', 20)}) dahil değildir"
    satirlar: list[str] = [
        f"# {s.get('ikon', '')} {s['ad']} – Teklif Şablonları",
        "",
        UYARI,
        "",
        f"**Neden şimdi?** {s.get('giris', '')}",
        "",
    ]
    if s.get("uyari"):
        satirlar += [f"> ⚠️ **Dikkat:** {s['uyari']}", ""]
    satirlar += [
        "## Bu sektöre neler yapılabilir?",
        "",
        "**Sık yaşanan sorunlar**",
        "",
        *[f"- {x}" for x in s.get("sorunlar") or []],
        "",
        _tablo(["#", "Çözüm", "Ne yapıyoruz?", "İşletmeye faydası"],
               [[n, f"**{c['ad']}**", b(c.get("aciklama", "")), b(c.get("fayda", ""))] for n, c in enumerate(cozumler, 1)]),
        "",
        "Her sektörde ayrıca: Google İşletme Profili optimizasyonu, WhatsApp Business kurulumu, Google yorum "
        "toplama sistemi, yerel SEO ve sosyal medya içerik paketi.",
        "",
        "---",
        "",
        "## A) Sektörel Teklif (paket ve fiyat odaklı)",
        "",
        f"**Konu:** [Firma Adı] – {s['ad']} Dijital Paket Teklifi  ",
        "**Teklif No:** TKL-[YYYYAAGG]-[No] · **Tarih:** [GG.AA.YYYY] · "
        f"**Geçerlilik:** {t.get('gecerlilik_gun', 15)} gün",
        "",
        "Sayın [Yetkili Adı],",
        "",
        f"[Bölge] bölgesindeki işletmeler için hazırladığımız dijital paketleri bilgilerinize sunarız. "
        f"{s.get('giris', '')}",
        "",
        _tablo(["Paket", "Kurulum", "Aylık", "İçerik", "Teslim"],
               [[f"**{p['ad']}** ⭐ önerilen" if p["onerilen"] else p["ad"], p["kurulum_metin"], p["aylik_metin"],
                 "; ".join(p["icerik"]), f"{p['teslim_gun']} iş günü" if p.get("teslim_gun") else ""] for p in paketler]),
        "",
        f"- Fiyatlara {kdv}. Alan adı ve barındırma ilk yıl pakete dahildir.",
        f"- Ödeme: {t.get('odeme_kosullari', '')}",
        "- Tüm hesaplar ve alan adı işletme adına açılır.",
        "",
        "Saygılarımızla,  ",
        "[Adınız Soyadınız] · [Ajans Adı] · [Telefon] · [E-posta]",
        "",
        "---",
        "",
        "## B) Çözüm Odaklı Teklif (sorun → çözüm → kazanç)",
        "",
        f"**Konu:** [Firma Adı] için {cozumler[0]['ad'] if cozumler else 'dijital çözüm'} önerisi",
        "",
        "Sayın [Yetkili Adı],",
        "",
        "[Bölge] bölgesindeki işletmenizin dijital görünürlüğünü inceledik. Tespitlerimizi ve size özel "
        "önerilerimizi aşağıda bulabilirsiniz.",
        "",
        "**1. Mevcut durumunuz (tespitlerimiz)**",
        "",
        "- Web sitesi: [Yok / Açılmıyor / Mobil uyumlu değil / SSL yok / business.site kapandı]",
        "- Google profili: [Puan ★, yorum sayısı] – [eksik bilgiler: saatler, fotoğraflar, ürün/hizmet listesi]",
        "- Sosyal medya: [Instagram / Facebook var-yok]",
        "- Online satış / randevu: [Yok / sadece komisyonlu platform]",
        "",
        "**2. Sektörünüzde gördüğümüz sorunlar**",
        "",
        *[f"- {x}" for x in s.get("sorunlar") or []],
        "",
        "**3. Önerdiğimiz çözümler**",
        "",
        *[f"{n}. **{c['ad']}** – {b(c.get('aciklama', ''))}  \n   → *Faydası:* {b(c.get('fayda', ''))}"
          for n, c in enumerate(cozumler[:4], 1)],
        "",
    ]
    if roi:
        satirlar += [
            "**4. Beklenen kazanç (örnek hesap)**",
            "",
            f"{roi.get('hesap', '')} ≈ aylık **{para(roi.get('aylik_kazanc'), birim)}** "
            f"({str(roi.get('aciklama', '')).rstrip('.')})."
            + (f" Bu varsayımla {pro['ad']} paket yaklaşık **{ay} ayda** kendini amorti eder." if ay else ""),
            "*Not: Sektör ortalamalarına dayanan örnektir; gerçek sonuç işletmeye göre değişir.*",
            "",
        ]
    satirlar += [
        f"**{5 if roi else 4}. Önerilen paket: {pro['ad']}** – {pro['kurulum_metin']} kurulum + {pro['aylik_metin']}/ay  ",
        "İçerik: " + "; ".join(pro["icerik"]),
        "",
        f"**{6 if roi else 5}. Başarıyı nasıl ölçeceğiz?** " + ", ".join(s.get("basari_olcutleri") or []),
        "",
        f"**{7 if roi else 6}. Süreç:** Tanışma (15 dk) → Tasarım onayı → Kurulum → Teslim & eğitim "
        f"(toplam {pro.get('teslim_gun') or 14} iş günü)",
        "",
        f"**{8 if roi else 7}. Sonraki adım:** Size özel örneği 15 dakikada göstermek isteriz. "
        "[Gün] veya [Gün] günü hangi saat uygun?",
        "",
        "---",
        "",
        "## C) İlk temas mesajı (WhatsApp)",
        "",
        "```text",
        _mesaj(s, ayar),
        "```",
        "",
        "## D) Takip mesajı (3-4 gün sonra, cevap gelmezse)",
        "",
        "```text",
        takip_mesaji(s),
        "```",
        "",
        "## E) Başarı ölçütleri",
        "",
        *[f"- {x}" for x in s.get("basari_olcutleri") or []],
        "",
        "İtiraz karşılama ve genel teklif formatı için: [README](README.md)",
        "",
    ]
    return "\n".join(satirlar)


def genel_md(bilgi: Bilgi, ayar: dict[str, Any]) -> str:
    t = ayar["teklif"]
    paketler = ortak.paket_tablosu(bilgi.sektor("diger"), ayar)
    return "\n".join([
        "# Genel Teklif Formatı (tüm sektörler)",
        "",
        UYARI,
        "",
        "Sektörü net olmayan işletmeler veya hızlı bir teklif için kullanın. Sektöre özel sürümler bu klasördeki "
        "diğer dosyalardadır; işletmeye özel, doldurulmuş HTML teklifler ise her taramada `cikti/.../teklifler/` "
        "klasörüne otomatik üretilir.",
        "",
        "---",
        "",
        "**[AJANS ADI]** · [Telefon] · [E-posta] · [Web]",
        "",
        "## DİJİTAL ÇÖZÜM TEKLİFİ",
        "",
        f"**Teklif No:** TKL-[YYYYAAGG]-[No] · **Tarih:** [GG.AA.YYYY] · **Geçerlilik:** {t.get('gecerlilik_gun', 15)} gün",
        "",
        "**Sayın [Firma Adı] Yetkilisi,**",
        "",
        "[Bölge] bölgesindeki işletmenizin dijital görünürlüğünü inceledik. Müşterilerin büyük kısmı bir "
        "işletmeyi ziyaret etmeden önce Google'da arıyor; web sitesi, güncel Google profili ve kolay iletişim "
        "kanalı olan işletme bu tercihte öne geçiyor.",
        "",
        "### 1. Mevcut durum",
        "- Web sitesi: [Yok / Var – sorunlar]",
        "- Google profili: [Puan, yorum sayısı, eksikler]",
        "- Sosyal medya: [Var / Yok]",
        "- Online randevu / sipariş: [Var / Yok]",
        "",
        "### 2. Önerilen çözümler",
        "1. **Mobil uyumlu web sitesi** – kendi alan adınızda, hızlı, Google'da bulunur; tek tık arama ve WhatsApp.",
        "2. **Google İşletme Profili optimizasyonu** – kategori, saatler, fotoğraflar, ürün/hizmet listesi.",
        "3. **Online talep / randevu / sipariş formu** – mesai dışında gelen talepler kaybolmaz.",
        "4. **Google yorum toplama sistemi** – QR kart + otomatik teşekkür mesajı.",
        "",
        "### 3. Paketler",
        "",
        _tablo(["Paket", "Kurulum", "Aylık", "İçerik"],
               [[f"**{p['ad']}** ⭐" if p["onerilen"] else p["ad"], p["kurulum_metin"], p["aylik_metin"],
                 "; ".join(p["icerik"])] for p in paketler]),
        "",
        "### 4. Süreç",
        "Tanışma (15 dk) → Tasarım onayı → Kurulum → Teslim ve eğitim",
        "",
        "### 5. Neden biz?",
        *[f"- {x}" for x in t.get("neden_biz") or []],
        "",
        "### 6. Ticari koşullar",
        f"- {t.get('odeme_kosullari', '')}",
        "- Fiyatlara " + ("KDV dahildir." if t.get("fiyatlara_kdv_dahil") else f"KDV (%{t.get('kdv_orani', 20)}) dahil değildir."),
        f"- Teklif {t.get('gecerlilik_gun', 15)} gün geçerlidir.",
        "",
        "| Teklifi veren | Müşteri onayı |",
        "|---|---|",
        "| [Ad Soyad] / [İmza] | [Ad Soyad] / [Tarih] / [İmza] |",
        "",
    ])


def index_md(bilgi: Bilgi, ayar: dict[str, Any]) -> str:
    satirlar = []
    for s in bilgi.sektorler:
        pro = next(p for p in ortak.paket_tablosu(s, ayar) if p["onerilen"])
        ilk = ", ".join(c["ad"] for c in sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5))[:3])
        satirlar.append([f"{s.get('ikon', '')} [{s['ad']}]({s['id']}.md)", ilk,
                         f"{pro['kurulum_metin']} + {pro['aylik_metin']}/ay", f"[HTML](html/{s['id']}.html)"])
    return "\n".join([
        "# Teklif Şablonları",
        "",
        UYARI,
        "",
        "Bu klasörde üç tür teklif formatı var:",
        "",
        "1. **[Genel teklif formatı](00-genel-teklif.md)** – her işletmeye uyan sade format.",
        "2. **Sektörel teklif (A)** – sektöre özel paketler ve fiyatlar (her sektör dosyasında).",
        "3. **Çözüm odaklı sektörel teklif (B)** – sorun → çözüm → kazanç → paket akışı (her sektör dosyasında).",
        "",
        "Her sektör dosyasında ayrıca **\"bu sektöre neler yapılabilir\"** listesi, ilk WhatsApp mesajı ve takip "
        "mesajı bulunur. `html/` klasöründeki dosyalar aynı teklifin yazdırılabilir (PDF'e çevrilebilir) "
        "halidir. Tarama sonrası işletmeye özel doldurulmuş teklifler `cikti/<bölge>/teklifler/` klasörüne "
        "otomatik üretilir.",
        "",
        "## Sektörler",
        "",
        _tablo(["Sektör", "İlk önerilecek çözümler", "Profesyonel paket", "Yazdırılabilir"], satirlar),
        "",
        "## Sık itirazlar ve cevaplar",
        "",
        *[f"**{soru}**  \n{cevap}\n" for soru, cevap in ITIRAZLAR],
        "## Satış akışı önerisi",
        "",
        "1. **İlk mesaj** (WhatsApp, kısa ve kişisel) – işletmeye özel tespiti (ör. \"siteniz açılmıyor\") söyleyin.",
        "2. **Örnek gösterin** – ilgilenirse 2 dakikalık ekran görüntüsü veya demo link.",
        "3. **15 dakikalık görüşme** – ihtiyaçları dinleyin, çözüm odaklı teklifi (B) kullanın.",
        "4. **Teklif** – işletmeye özel HTML teklifi PDF olarak gönderin; tek paket önerin, iki alternatif bırakın.",
        "5. **Takip** – 3-4 gün sonra tek bir hatırlatma; \"RET\" diyen veya ilgilenmeyeni tekrar aramayın.",
        "",
        "## Mevzuat hatırlatması",
        "",
        ortak.YASAL_NOT,
        "",
    ])


def hepsini_uret(bilgi: Bilgi, ayar: dict[str, Any], klasor: Path | None = None) -> list[Path]:
    klasor = Path(klasor or KOK / "teklif-sablonlari")
    (klasor / "html").mkdir(parents=True, exist_ok=True)
    yazilan = []
    for ad, icerik in [("README.md", index_md(bilgi, ayar)), ("00-genel-teklif.md", genel_md(bilgi, ayar))]:
        (klasor / ad).write_text(icerik, encoding="utf-8")
        yazilan.append(klasor / ad)
    for s in bilgi.sektorler:
        (klasor / f"{s['id']}.md").write_text(sektor_md(s, bilgi, ayar), encoding="utf-8")
        (klasor / "html" / f"{s['id']}.html").write_text(sektor_sablonu_html(s, bilgi, ayar), encoding="utf-8")
        yazilan += [klasor / f"{s['id']}.md", klasor / "html" / f"{s['id']}.html"]
    return yazilan
