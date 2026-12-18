// İşletmeye özel teklif (radar/cikti/teklif.py teklif_baglami ve teklif.html.j2'deki ilk_kucuk süzgeci karşılığı).
import { onerilenPaketId, paketTablosu, roiHesapla } from './fiyat.js';
import { guzelAd, kucuk } from './metin.js';
import { cozumOner, sektor } from './sektor.js';
import { alanAdi, bolgeAdi, siteNesnesi } from './site.js';
import { telefonlar, tercihEdilen } from './telefon.js';

const iki = (n) => String(n).padStart(2, '0');

/** 17.12.2026 */
const gunMetni = (d) => `${iki(d.getDate())}.${iki(d.getMonth() + 1)}.${d.getFullYear()}`;

/** Python date + timedelta(days=n): takvim günü eklenir (saat ve yaz saati kayması etkilemez). */
const gunEkle = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Web sitesi satırı. Python "kontrol edilmedi" der; uygulamadaki yoklama yalnız HTTPS'i denediği için
 * sonucu tam olarak söyler (site içeriği incelenmez). */
export function siteDurumuMetni(kayit) {
  if (!kayit?.w) return 'Web sitesi yok';
  if (kayit.site === 'acilmadi') return 'Güvenli bağlantıyla (https) açılmadı';
  if (kayit.site === 'aciliyor') return 'Güvenli bağlantıyla (https) açılıyor';
  return 'Kontrol edilmedi';
}

/** Jinja ilk_kucuk: ilk harf Türkçe kurala göre küçülür; ilk iki harf büyükse (kısaltma) dokunulmaz. */
export function ilkKucuk(metin) {
  const m = String(metin ?? '');
  const bas = m.slice(0, 2);
  return bas !== bas.toUpperCase() ? kucuk(m.slice(0, 1)) + m.slice(1) : m;
}

/** Teklif sayfasının bütün verisi. no: "TKL-2026-0001" (taslakta "Taslak"); tarih: Date (varsayılan bugün);
 * bolge: metinlerdeki bölge adı (varsayılan işletmenin mahallesi, ilçesi ya da ili). */
export function teklifBaglami(kayit, ayar, { no, tarih = new Date(), bolge = '' } = {}) {
  const s = sektor(kayit.s || 'diger');
  const yer = bolge || bolgeAdi(kayit);
  const paketler = paketTablosu(s, ayar, onerilenPaketId(kayit, ayar), yer);
  const onerilen = paketler.find((p) => p.onerilen);
  const t = ayar.teklif;
  const birim = t.para_birimi ?? 'TL';
  return {
    firma: guzelAd(kayit.ad),
    bolge: yer || 'Bulunduğunuz',
    sektor: s,
    siteDurumu: siteDurumuMetni(kayit),
    webVar: Boolean(kayit.w),
    webAlan: kayit.w ? alanAdi(kayit.w) : '',
    eskiSite: Boolean(kayit.es),
    sorunlar: siteNesnesi(kayit)?.sorunlar ?? [],
    sosyal: Object.keys(kayit.so || {}),
    platformlar: Object.keys(kayit.pl || {}),
    mobil: Boolean(tercihEdilen(telefonlar(kayit))?.mobil),
    cozumler: cozumOner(kayit, undefined, null).slice(0, 5),
    paketler,
    onerilen,
    roi: roiHesapla(s, onerilen, birim),
    nedenBiz: t.neden_biz || [],
    ajans: ayar.ajans,
    teklif: {
      no,
      tarih: gunMetni(tarih),
      gecerlilik: gunMetni(gunEkle(tarih, Math.trunc(Number(t.gecerlilik_gun)) || 15)),
      kdvDahil: Boolean(t.fiyatlara_kdv_dahil),
      kdvOrani: t.kdv_orani ?? 20,
      odeme: t.odeme_kosullari ?? '',
      paraBirimi: birim,
    },
  };
}

/** Firestore teklifler/{no} belgesine yazılan özet (kuralda en fazla 40 alan). */
export function teklifOzeti(kayit, b) {
  return {
    no: b.teklif.no,
    isletmeId: kayit.id,
    isletme: b.firma,
    sektor: b.sektor.ad,
    mahalle: kayit.mahalle || '',
    ilce: kayit.ilce || '',
    il: kayit.il || '',
    paket: b.onerilen.id,
    paketAdi: b.onerilen.ad,
    kurulum: b.onerilen.kurulum,
    aylik: b.onerilen.aylik,
    paraBirimi: b.teklif.paraBirimi,
    kdvDahil: b.teklif.kdvDahil,
    kdvOrani: b.teklif.kdvOrani,
    tarih: b.teklif.tarih,
    gecerlilik: b.teklif.gecerlilik,
  };
}
