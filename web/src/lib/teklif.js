// İşletmeye özel teklif (radar/cikti/teklif.py teklif_baglami ve teklif.html.j2'deki ilk_kucuk süzgeci karşılığı).
import { onerilenPaketId, paketTablosu, roiHesapla } from './fiyat.js';
import { guzelAd } from './metin.js';
import { cozumOner, sektor } from './sektor.js';
import { alanAdi, bolgeAdi, siteNesnesi } from './site.js';
import { gecerlilikGunu, paketleriUyarla } from './teklifForm.js';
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

/** Teklif sayfasının bütün verisi. no: "TKL-2026-0001" (taslakta "Taslak"); tarih: Date (varsayılan bugün);
 * bolge: metinlerdeki bölge adı (varsayılan işletmenin mahallesi, ilçesi ya da ili); form: gönderirken değiştirilen
 * fiyat, paket, geçerlilik ve not (teklifForm.js). Dokunulmamış form belgeyi değiştirmez. */
export function teklifBaglami(kayit, ayar, { no, tarih = new Date(), bolge = '', form = null } = {}) {
  const s = sektor(kayit.s || 'diger');
  const yer = bolge || bolgeAdi(kayit);
  const t = ayar.teklif;
  const birim = t.para_birimi ?? 'TL';
  const paketler = paketleriUyarla(paketTablosu(s, ayar, onerilenPaketId(kayit, ayar), yer), form, birim);
  const onerilen = paketler.find((p) => p.onerilen);
  const gecerlilikGun = form?.gecerlilikGun ?? gecerlilikGunu(ayar);
  return {
    firma: guzelAd(kayit.ad),
    ...(kayit.eksik ? { eksik: true } : {}), // dijital durumu bilinmiyor: belgede tespit bölümü olmaz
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
    ozelNot: form?.ozelNot?.trim() ?? '',
    teklif: {
      no,
      tarih: gunMetni(tarih),
      gecerlilik: gunMetni(gunEkle(tarih, gecerlilikGun)),
      kdvDahil: Boolean(t.fiyatlara_kdv_dahil),
      kdvOrani: t.kdv_orani ?? 20,
      odeme: t.odeme_kosullari ?? '',
      paraBirimi: birim,
    },
  };
}

/** İşletmenin teklifleri, son numara önce. */
export const isletmeTeklifleri = (teklifler, id) =>
  teklifler.filter((t) => t.isletmeId === id).sort((a, b) => b.no.localeCompare(a.no, 'en', { numeric: true }));

/** Kayıtlı teklifin tarihi ("26.12.2026"), Date olarak. */
export function teklifTarihi({ tarih }) {
  const [g, a, y] = tarih.split('.').map(Number);
  return new Date(y, a - 1, g);
}

export const teklifGecerliMi = (t, bugun) => t.gecerlilik.split('.').reverse().join('-') >= bugun;

/** Firestore teklifler/{no} belgesine yazılan özet (kuralda en fazla 40 alan). gonderim: {form, iz, paylasimId}
 * verilirse teklif aynı fiyatlarla yeniden açılabilir ve gönderimleri işlenir. */
export function teklifOzeti(kayit, b, gonderim = null) {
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
    ...(gonderim ? { ...gonderim, gonderimler: [] } : {}),
  };
}
