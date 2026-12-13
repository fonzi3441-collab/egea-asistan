"""Excel çıktısı: Özet, Web Sitesi Yok, Web Sitesi Var, Sektör Çözümleri, Hariç Tutulanlar."""
from __future__ import annotations

from pathlib import Path
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from ..model import Isletme
from ..sektor import Bilgi
from ..skor import ILIK, SICAK, geri_donus_ayi, para
from ..web import alan_adi
from . import ortak

LACIVERT = "1F3A5F"
BASLIK_DOLGU = PatternFill("solid", fgColor=LACIVERT)
BASLIK_YAZI = Font(bold=True, color="FFFFFF")
KALIN = Font(bold=True)
LINK = Font(color="0563C1", underline="single")
SICAK_DOLGU = PatternFill("solid", fgColor="FFD9D9")
ILIK_DOLGU = PatternFill("solid", fgColor="FFEFD1")
SOGUK_DOLGU = PatternFill("solid", fgColor="E3EEFB")
SEKTOR_DOLGU = PatternFill("solid", fgColor="DCE8F5")
ACIK_DOLGU = PatternFill("solid", fgColor="F5F7FA")
INCE = Side(style="thin", color="C9D3DF")
KENAR = Border(bottom=INCE)
SAR = Alignment(wrap_text=True, vertical="top")
UST = Alignment(vertical="top")


def _link(hucre, url: str, metin: str | None = None) -> None:
    """Hücreye tıklanabilir bağlantı koyar (http/tel/mailto ya da yerel teklif dosyası)."""
    if not (ortak.guvenli_url(url) or (url or "").startswith("teklifler/")):
        return
    hucre.value = metin or url
    hucre.hyperlink = url
    hucre.font = LINK


def _baslik_satiri(ws, basliklar: list[tuple[str, int]], satir: int = 1) -> None:
    for n, (ad, genislik) in enumerate(basliklar, 1):
        h = ws.cell(row=satir, column=n, value=ad)
        h.fill, h.font = BASLIK_DOLGU, BASLIK_YAZI
        h.alignment = Alignment(vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(n)].width = genislik
    ws.row_dimensions[satir].height = 30


def _oncelik_dolgusu(skor: int) -> PatternFill:
    return SICAK_DOLGU if skor >= 70 else ILIK_DOLGU if skor >= 50 else SOGUK_DOLGU


def _takip_dogrulama(ws, sutun: int, son_satir: int) -> None:
    dv = DataValidation(type="list", formula1='"' + ",".join(ortak.TAKIP_DURUMLARI) + '"', allow_blank=True)
    dv.error, dv.prompt = "Listeden seçin", "Görüşme durumunu seçin"
    harf = get_column_letter(sutun)
    dv.add(f"{harf}2:{harf}{max(2, son_satir)}")
    ws.add_data_validation(dv)


def _isletme_sayfasi(wb: Workbook, ad: str, liste: list[Isletme], bilgi: Bilgi, ayar: dict[str, Any],
                     siteli: bool) -> None:
    ws = wb.create_sheet(ad)
    basliklar: list[tuple[str, int]] = [
        ("#", 5), ("Öncelik", 11), ("Puan", 7), ("Firma Adı", 34), ("Sektör", 22)]
    if siteli:
        basliklar += [("Web Sitesi", 28), ("Site Durumu", 24), ("Tespit Edilen Sorunlar", 46)]
    basliklar += [
        ("Telefon", 16), ("WhatsApp", 13), ("E-posta", 28), ("Dijital Varlık", 22), ("Instagram", 20),
        ("Facebook", 14), ("Diğer Bağlantılar", 22), ("Adres", 40), ("Semt", 16), ("İlçe", 12),
        ("Harita", 11), ("Google Puanı", 9), ("Yorum", 8),
        ("Önerilen Çözümler (öncelik sırasıyla)", 46), ("Önerilen Paket", 30), ("Hazır İlk Mesaj", 60),
        ("Teklif", 11), ("Kaynak", 12), ("Takip Durumu", 18), ("Notlarınız", 30)]
    _baslik_satiri(ws, basliklar)
    sutun = {ad: n for n, (ad, _) in enumerate(basliklar, 1)}
    for r, isl in enumerate(liste, 2):
        def yaz(baslik: str, deger: Any, hiza: Alignment = UST) -> Any:
            h = ws.cell(row=r, column=sutun[baslik], value=deger)
            h.alignment = hiza
            return h

        yaz("#", r - 1)
        yaz("Öncelik", isl.oncelik).fill = _oncelik_dolgusu(isl.skor)
        yaz("Puan", isl.skor).fill = _oncelik_dolgusu(isl.skor)
        yaz("Firma Adı", isl.ad).font = KALIN
        yaz("Sektör", isl.sektor_adi)
        if siteli:
            _link(yaz("Web Sitesi", ""), isl.web, alan_adi(isl.web))
            yaz("Site Durumu", ortak.site_durumu(isl), SAR)
            yaz("Tespit Edilen Sorunlar", "\n".join("• " + s for s in ortak.sorunlar(isl)), SAR)
        tel = isl.telefon
        yaz("Telefon", tel.gorunen if tel else "")
        if isl.whatsapp:
            _link(yaz("WhatsApp", ""), isl.whatsapp, "Mesaj gönder")
        e = isl.e_postalar[0] if isl.e_postalar else ""
        if e:
            _link(yaz("E-posta", ""), "mailto:" + e, e)
        yaz("Dijital Varlık", isl.dijital_varlik, SAR)
        ig = ortak.instagram(isl)
        if ig:
            _link(yaz("Instagram", ""), ig, ortak.sosyal_kullanici(ig) or "Instagram")
        fb = ortak.facebook(isl)
        if fb:
            _link(yaz("Facebook", ""), fb, "Facebook")
        digerleri = ortak.diger_baglantilar(isl)
        if digerleri:
            _link(yaz("Diğer Bağlantılar", ""), digerleri[0][1], ", ".join(a for a, _ in digerleri))
        yaz("Adres", isl.adres, SAR)
        yaz("Semt", isl.semt)
        yaz("İlçe", isl.ilce)
        _link(yaz("Harita", ""), isl.harita_linki, "Haritada aç")
        yaz("Google Puanı", isl.google_puan)
        yaz("Yorum", isl.yorum_sayisi)
        yaz("Önerilen Çözümler (öncelik sırasıyla)", ortak.numarali(ortak.cozum_adlari(isl, 3)), SAR)
        paket, fiyat = ortak.onerilen_paket(isl, bilgi, ayar)
        yaz("Önerilen Paket", f"{paket}: {fiyat}", SAR)
        yaz("Hazır İlk Mesaj", isl.mesaj, Alignment(vertical="top", wrap_text=False))
        if isl.teklif_dosyasi:
            _link(yaz("Teklif", ""), isl.teklif_dosyasi, "Teklifi aç")
        yaz("Kaynak", ortak.kaynak_metni(isl))
        yaz("Takip Durumu", "Aranmadı")
        for c in range(1, len(basliklar) + 1):
            ws.cell(row=r, column=c).border = KENAR
    son = len(liste) + 1
    ws.freeze_panes = "E2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(basliklar))}{max(2, son)}"
    _takip_dogrulama(ws, sutun["Takip Durumu"], son)
    ws.sheet_view.zoomScale = 90


def _ozet_sayfasi(ws, sonuc, bilgi: Bilgi, ayar: dict[str, Any]) -> None:
    st = sonuc.istatistik
    ws.column_dimensions["A"].width = 34
    for harf, g in zip("BCDEFG", (12, 12, 12, 12, 30, 60)):
        ws.column_dimensions[harf].width = g
    ws["A1"] = f"İşletme Radarı – {sonuc.alan.ad}"
    ws["A1"].font = Font(bold=True, size=16, color=LACIVERT)
    satirlar = [
        ("Tarama tarihi", sonuc.tarih.strftime("%d.%m.%Y %H:%M")),
        ("Aranan alan", sonuc.alan.aciklama),
        ("Veri kaynakları", ", ".join({"overture": "Overture Maps", "osm": "OpenStreetMap",
                                        "google": "Google Haritalar"}.get(k, k) for k in sonuc.kaynaklar)),
    ]
    if sonuc.sektor_filtresi:
        satirlar.append(("Sektör filtresi", ", ".join(bilgi.sektor(s)["ad"] for s in sonuc.sektor_filtresi)))
    r = 3
    for a, b in satirlar:
        ws.cell(row=r, column=1, value=a).font = KALIN
        ws.cell(row=r, column=2, value=b)
        r += 1
    r += 1
    sd = st.get("site_degerlendirme", {})
    kpi = [
        ("Hedef işletme (listelenen)", st["hedef"]),
        ("  🚫 Web sitesi YOK", st["web_yok"]),
        ("  🌐 Web sitesi VAR", st["web_var"]),
        ("     • İyi durumda", sd.get("iyi", 0)),
        ("     • Eksikleri var (mobil, SSL, eski...)", sd.get("sorunlu", 0)),
        ("     • Açılmıyor / boş sayfa", sd.get("calismiyor", 0)),
        ("     • Kontrol edilmedi / edilemedi", sd.get("kontrol_edilmedi", 0) + sd.get("kontrol_edilemedi", 0)),
        (f"{SICAK} (puan 70+)", st["sicak"]),
        (f"{ILIK} (50-69)", st["ilik"]),
        ("❄️ Soğuk (<50)", st["soguk"]),
        ("Telefonu olan", st["telefonlu"]),
        ("  Cep telefonu (WhatsApp'tan yazılabilir)", st["mobil"]),
        ("E-postası olan", st["e_postali"]),
        ("Hariç tutulan (kamu, zincir, rakip, eczane...)", st["haric"]),
        ("Tekrar eden kayıt (birleştirildi)", st["birlesen"]),
    ]
    ws.cell(row=r, column=1, value="Genel Durum").font = Font(bold=True, size=13, color=LACIVERT)
    r += 1
    for a, b in kpi:
        ws.cell(row=r, column=1, value=a)
        h = ws.cell(row=r, column=2, value=b)
        h.font = KALIN
        if a.startswith(SICAK):
            ws.cell(row=r, column=1).fill = h.fill = SICAK_DOLGU
        r += 1
    r += 1
    ws.cell(row=r, column=1, value="Sektörlere Göre").font = Font(bold=True, size=13, color=LACIVERT)
    r += 1
    for n, b in enumerate(["Sektör", "Toplam", "Site Yok", "Site Var", "🔥 Sıcak", "Profesyonel paket", "Bu sektöre ilk önerilecekler"], 1):
        h = ws.cell(row=r, column=n, value=b)
        h.fill, h.font = BASLIK_DOLGU, BASLIK_YAZI
    r += 1
    for sid, v in st["sektorler"].items():
        s = bilgi.sektor(sid)
        paketler = ortak.paket_tablosu(s, ayar)
        pro = next(p for p in paketler if p["id"] == "profesyonel")
        ilkler = [c["ad"] for c in sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5))[:3]]
        degerler = [f"{s.get('ikon', '')} {s['ad']}", v["toplam"], v["yok"], v["var"], v["sicak"],
                    f"{pro['kurulum_metin']} + {pro['aylik_metin']}/ay", ", ".join(ilkler)]
        for n, d in enumerate(degerler, 1):
            h = ws.cell(row=r, column=n, value=d)
            h.alignment = SAR if n == 7 else UST
            h.border = KENAR
        r += 1
    r += 1
    ws.cell(row=r, column=1, value="Nasıl kullanılır?").font = Font(bold=True, size=13, color=LACIVERT)
    r += 1
    adimlar = [
        "1) 'Web Sitesi Yok' sayfasındaki 🔥 Sıcak işletmelerden başlayın (liste puana göre sıralı).",
        "2) 'Mesaj gönder' linki WhatsApp'ı işletmeye özel hazır mesajla açar; göndermeden önce okuyup kişiselleştirin.",
        "3) 'Önerilen Çözümler' sütunu o işletmeye ilk konuşmada anlatılacak 3 çözümdür; ayrıntılar 'Sektör Çözümleri' sayfasında.",
        "4) 'Teklifi aç' ile hazır teklifi tarayıcıda açın, gerekirse Yazdır > PDF olarak kaydet ile PDF yapın.",
        "5) 'Takip Durumu' sütununu güncelleyerek kimi aradığınızı takip edin.",
        "6) 'Web Sitesi Var' sayfasında açılmayan, mobil uyumsuz veya SSL'siz siteler yenileme fırsatıdır.",
    ]
    for a in adimlar:
        ws.cell(row=r, column=1, value=a)
        r += 1
    r += 1
    ws.cell(row=r, column=1, value="Önemli").font = Font(bold=True, size=13, color="9C2B2B")
    r += 1
    for metin in [ortak.YASAL_NOT] + sonuc.uyarilar:
        h = ws.cell(row=r, column=1, value=metin)
        h.alignment = Alignment(wrap_text=True, vertical="top")
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=7)
        ws.row_dimensions[r].height = 64 if len(metin) > 200 else 32
        r += 1
    r += 1
    ws.cell(row=r, column=1, value="Veri kaynağı atıfları: " + " | ".join(sonuc.atiflar)).font = Font(italic=True, color="666666")
    ws.sheet_view.showGridLines = False


def _sektor_cozumleri_sayfasi(ws, sonuc, bilgi: Bilgi, ayar: dict[str, Any]) -> None:
    for harf, g in zip("ABCDE", (34, 58, 46, 10, 18)):
        ws.column_dimensions[harf].width = g
    ws["A1"] = "Sektörlere Göre Dijital Çözümler – işletmeye neler yapılabilir?"
    ws["A1"].font = Font(bold=True, size=15, color=LACIVERT)
    ws["A2"] = "Bu bölgede bulunan sektörler üstte (işletme sayısına göre), diğer sektörler altta yer alır."
    ws["A2"].font = Font(italic=True, color="666666")
    st = sonuc.istatistik["sektorler"]
    sirali = [bilgi.sektor(sid) for sid in st] + [s for s in bilgi.sektorler if s["id"] not in st]
    birim = ayar["teklif"].get("para_birimi", "TL")
    bolge = sonuc.alan.kisa_ad or "bölgeniz"
    r = 4
    for s in sirali:
        v = st.get(s["id"], {"toplam": 0, "yok": 0, "var": 0, "sicak": 0})
        baslik = f"{s.get('ikon', '')} {s['ad']}"
        if v["toplam"]:
            baslik += f" — bu bölgede {v['toplam']} işletme ({v['yok']} sitesiz, {v['var']} siteli, {v['sicak']} sıcak)"
        h = ws.cell(row=r, column=1, value=baslik)
        h.font = Font(bold=True, size=12, color=LACIVERT)
        for c in range(1, 6):
            ws.cell(row=r, column=c).fill = SEKTOR_DOLGU
        r += 1
        for etiket, metin in (("Neden şimdi?", s.get("giris", "")),
                              ("Sık yaşanan sorunlar", "\n".join("• " + x for x in s.get("sorunlar") or [])),
                              ("Dikkat", s.get("uyari", ""))):
            if not metin:
                continue
            ws.cell(row=r, column=1, value=etiket).font = KALIN
            h = ws.cell(row=r, column=2, value=metin)
            h.alignment = SAR
            ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=5)
            ws.row_dimensions[r].height = max(30, 15 * (metin.count("\n") + 1 + len(metin) // 110))
            r += 1
        for n, b in enumerate(["Çözüm", "Ne yapıyoruz?", "İşletmeye faydası", "Öncelik", "Kime?"], 1):
            h = ws.cell(row=r, column=n, value=b)
            h.fill, h.font = BASLIK_DOLGU, BASLIK_YAZI
        r += 1
        for c in sorted(s.get("cozumler") or [], key=lambda c: c.get("oncelik", 5)):
            kime = "Sitesi olmayanlara" if c.get("durum") == ["yok"] else "Herkese"
            degerler = [c["ad"], c.get("aciklama", "").replace("{bolge}", bolge),
                        c.get("fayda", "").replace("{bolge}", bolge), c.get("oncelik"), kime]
            for n, d in enumerate(degerler, 1):
                h = ws.cell(row=r, column=n, value=d)
                h.alignment = SAR
                h.border = KENAR
            ws.cell(row=r, column=1).font = KALIN
            r += 1
        h = ws.cell(row=r, column=1, value="+ Her sektörde: Google İşletme Profili, WhatsApp Business, yorum toplama, yerel SEO, sosyal medya içerikleri")
        h.font = Font(italic=True, color="666666")
        r += 1
        for p in ortak.paket_tablosu(s, ayar, bolge=bolge):
            etiket = f"{p['ad']}{' ⭐ önerilen' if p['onerilen'] else ''}"
            ws.cell(row=r, column=1, value=etiket).font = KALIN
            ws.cell(row=r, column=2, value=", ".join(p["icerik"])).alignment = SAR
            ws.cell(row=r, column=3, value=f"Kurulum {p['kurulum_metin']} + aylık {p['aylik_metin']}"
                                              + (f" • {p['teslim_gun']} günde teslim" if p.get("teslim_gun") else ""))
            ws.cell(row=r, column=3).alignment = SAR
            if p["onerilen"]:
                for c in range(1, 6):
                    ws.cell(row=r, column=c).fill = ACIK_DOLGU
            r += 1
        roi = s.get("roi") or {}
        if roi:
            pro = next(p for p in ortak.paket_tablosu(s, ayar) if p["id"] == "profesyonel")
            ay = geri_donus_ayi(pro["kurulum"], pro["aylik"], int(roi.get("aylik_kazanc") or 0))
            metin = (f"Örnek kazanç: {roi.get('hesap', '')} ≈ aylık {para(roi.get('aylik_kazanc'), birim)} "
                     f"({roi.get('aciklama', '')})" + (f" → Profesyonel paket yaklaşık {ay} ayda kendini öder." if ay else ""))
            h = ws.cell(row=r, column=1, value=metin)
            h.alignment = SAR
            h.font = Font(color="2E7D32")
            ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=5)
            ws.row_dimensions[r].height = 30
            r += 1
        if s.get("basari_olcutleri"):
            ws.cell(row=r, column=1, value="Başarı ölçütleri").font = KALIN
            ws.cell(row=r, column=2, value=", ".join(s["basari_olcutleri"])).alignment = SAR
            r += 1
        r += 2
    ws.sheet_view.showGridLines = False


def _haric_sayfasi(wb: Workbook, liste: list[Isletme]) -> None:
    ws = wb.create_sheet("Hariç Tutulanlar")
    basliklar = [("Firma Adı", 36), ("Neden listede değil?", 46), ("Tahmini Sektör", 22), ("Kategori", 24),
                 ("Telefon", 16), ("Web", 26), ("Adres", 40), ("Harita", 11)]
    _baslik_satiri(ws, basliklar)
    for r, isl in enumerate(liste, 2):
        ws.cell(row=r, column=1, value=isl.ad)
        ws.cell(row=r, column=2, value=isl.haric_nedeni)
        ws.cell(row=r, column=3, value=isl.sektor_adi)
        ws.cell(row=r, column=4, value=isl.kategori_etiketi)
        ws.cell(row=r, column=5, value=isl.telefon.gorunen if isl.telefon else "")
        if isl.web:
            _link(ws.cell(row=r, column=6), isl.web, alan_adi(isl.web))
        ws.cell(row=r, column=7, value=isl.adres)
        _link(ws.cell(row=r, column=8), isl.harita_linki, "Haritada aç")
    ws.freeze_panes = "B2"
    ws.auto_filter.ref = f"A1:H{max(2, len(liste) + 1)}"


def yaz(sonuc, bilgi: Bilgi, ayar: dict[str, Any], yol: Path) -> Path:
    wb = Workbook()
    ozet = wb.active
    ozet.title = "Özet"
    _ozet_sayfasi(ozet, sonuc, bilgi, ayar)
    _isletme_sayfasi(wb, "Web Sitesi Yok", sonuc.web_yok, bilgi, ayar, siteli=False)
    _isletme_sayfasi(wb, "Web Sitesi Var", sonuc.web_var, bilgi, ayar, siteli=True)
    _sektor_cozumleri_sayfasi(wb.create_sheet("Sektör Çözümleri"), sonuc, bilgi, ayar)
    _haric_sayfasi(wb, sonuc.haric)
    wb.properties.title = f"İşletme Radarı – {sonuc.alan.ad}"
    wb.properties.creator = "İşletme Radarı"
    wb.save(yol)
    return yol
