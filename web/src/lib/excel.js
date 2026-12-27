// Excel çıktısı (radar/cikti/excel.py'nin uygulamadaki karşılığı): Sitesi Yok, Sitesi Var, Hariç, Sektör Özeti.
// ExcelJS büyük bir kütüphane; yalnız "Excel indir"e basılınca import() ile yüklenir. Değerler hücreye metin ya da
// sayı olarak yazılır (formül değil), "=" ile başlayan bir işletme adı da metin kalır.
import { adresMetni, guvenliLink, tarihMetni, tarihSaatMetni } from './bicim.js';
import { onerilenPaketId, paketTablosu } from './fiyat.js';
import { mesajOlustur } from './mesaj.js';
import { guzelAd, slug } from './metin.js';
import { cozumOner, sektor } from './sektor.js';
import { alanAdi, dijitalVarlik, siteNesnesi } from './site.js';
import { oncelik } from './skor.js';
import { durumAdi, TAKIP_DURUMLARI } from './takip.js';
import { siteDurumuMetni } from './teklif.js';
import { telefonlar, tercihEdilen, whatsappLinki } from './telefon.js';

export const XLSX_TURU = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const YASAL_NOT =
  'Bu liste kamuya açık işletme kayıtlarından (harita verileri) üretilmiştir. İşletmelere ticari ' +
  'ileti (WhatsApp, SMS, e-posta) gönderirken 6563 sayılı Elektronik Ticaret Kanunu ve İleti Yönetim ' +
  "Sistemi (İYS) kurallarını, şahıs işletmelerinin bilgileri için KVKK'yı dikkate alın: kısa ve " +
  "kişisel yazın, toplu/otomatik gönderim yapmayın, 'RET' diyenleri bir daha aramayın. Sağlık, " +
  'avukatlık, alkollü içki gibi reklamı kısıtlı sektörlerde mevzuata uygun içerik önerin.';

export const VERI_ATFI =
  '© Overture Maps Foundation (CDLA-Permissive-2.0; içerdiği OpenStreetMap verisi © OSM katkıcıları, ODbL)';

export const LACIVERT = 'FF163E7A';
const ONCELIK_ADI = { sicak: 'Sıcak', ilik: 'Ilık', soguk: 'Soğuk' };
const ONCELIK_DOLGU = { sicak: 'FFFFD9D9', ilik: 'FFFFEFD1', soguk: 'FFE3EEFB' };
const LINK_YAZI = { color: { argb: 'FF0563C1' }, underline: true };
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Excel çok uzun bağlantı adreslerinde (~2.080 karakter üstü) dosyayı onarmaya kalkar; uzun mesajlı WhatsApp
// linki numaraya kısaltılır (mesajın tamamı "Hazır İlk Mesaj" sütununda).
const LINK_SINIRI = 2000;

const ISLETME_SUTUNLARI = [
  ['#', 5], ['Öncelik', 9], ['Puan', 7], ['Firma Adı', 34], ['Sektör', 22],
  ['Telefon', 17], ['WhatsApp', 14], ['E-posta', 28], ['Dijital Varlık', 24], ['Instagram', 20], ['Facebook', 12],
  ['Diğer Bağlantılar', 24], ['Adres', 40], ['Mahalle', 16], ['İlçe', 14], ['İl', 12], ['Harita', 12],
  ['Önerilen Çözümler (öncelik sırasıyla)', 46], ['Önerilen Paket', 34], ['Hazır İlk Mesaj', 60],
  ['Takip Durumu', 16], ['Takip Notu', 30],
];
const SITE_SUTUNLARI = [['Web Sitesi', 28], ['Site Durumu', 26], ['Tespit Edilen Sorunlar', 46]];
const SARILAN = new Set([
  'Site Durumu', 'Tespit Edilen Sorunlar', 'Dijital Varlık', 'Adres', 'Önerilen Çözümler (öncelik sırasıyla)',
  'Önerilen Paket', 'Takip Notu',
]);

const link = (metin, adres) => (adres ? { text: metin, hyperlink: adres } : metin);
export const haritaLinki = (k) => `https://www.google.com/maps/search/?api=1&query=${k.lat},${k.lon}`;

/** "https://www.instagram.com/lezzetduragi" -> "@lezzetduragi" (ortak.sosyal_kullanici). */
function sosyalKullanici(url) {
  let ilk;
  try {
    ilk = new URL(url).pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
  } catch {
    return '';
  }
  if (['p', 'reel', 'pages', 'profile.php', 'people', 'pg', 'b', 'groups'].includes(ilk)) return '';
  return ilk && !/^\d+$/.test(ilk) ? `@${ilk}` : '';
}

function whatsappHucresi(tel, mesaj) {
  if (!tel?.mobil) return '';
  const tam = whatsappLinki(tel, mesaj);
  return link('Mesaj gönder', tam.length <= LINK_SINIRI ? tam : `https://wa.me/${tel.e164.replace(/\D/g, '')}`);
}

function digerBaglantilar(k) {
  const liste = [
    ...Object.entries(k.so || {}).filter(([ad]) => ad !== 'Instagram' && ad !== 'Facebook'),
    ...Object.entries(k.pl || {}),
  ];
  if (!k.w && k.es) liste.push(['Eski business.site (kapalı)', k.es]);
  if (!liste.length) return '';
  return link(liste.map(([ad]) => ad).join(', '), guvenliLink(liste[0][1]));
}

/** Sitesi Yok / Sitesi Var satırı: sütun adı -> değer. */
function isletmeSatiri(k, n, ayar, takip, paketMetni) {
  const s = sektor(k.s);
  const tel = tercihEdilen(telefonlar(k));
  const mesaj = mesajOlustur(k, s, ayar);
  const ig = guvenliLink(k.so?.Instagram);
  const fb = guvenliLink(k.so?.Facebook);
  const eposta = k.e?.[0] || '';
  return {
    '#': n,
    Öncelik: ONCELIK_ADI[oncelik(k.p)],
    Puan: k.p,
    'Firma Adı': guzelAd(k.ad),
    Sektör: s.ad,
    'Web Sitesi': k.w ? link(alanAdi(k.w) || k.w, guvenliLink(k.w)) : '',
    'Site Durumu': siteDurumuMetni(k),
    'Tespit Edilen Sorunlar': (siteNesnesi(k)?.sorunlar || []).map((x) => `• ${x}`).join('\n'),
    Telefon: tel?.gorunen || '',
    WhatsApp: whatsappHucresi(tel, mesaj),
    'E-posta': EPOSTA.test(eposta) ? link(eposta, `mailto:${eposta}`) : eposta,
    'Dijital Varlık': dijitalVarlik(k),
    Instagram: ig ? link(sosyalKullanici(ig) || 'Instagram', ig) : '',
    Facebook: fb ? link('Facebook', fb) : '',
    'Diğer Bağlantılar': digerBaglantilar(k),
    Adres: adresMetni(k.a),
    Mahalle: k.mahalle || '',
    İlçe: k.ilce || '',
    İl: k.il || '',
    Harita: link('Haritada aç', haritaLinki(k)),
    'Önerilen Çözümler (öncelik sırasıyla)': cozumOner(k).map((c, i) => `${i + 1}) ${c.ad}`).join('\n'),
    'Önerilen Paket': paketMetni(s),
    'Hazır İlk Mesaj': mesaj,
    'Takip Durumu': takip ? durumAdi(takip.durum) : '',
    'Takip Notu': takip?.not || '',
  };
}

function sutunHarfi(n) {
  let harf = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) harf = String.fromCharCode(65 + ((x - 1) % 26)) + harf;
  return harf;
}

export function baslikSatiri(satir) {
  satir.height = 30;
  satir.eachCell((h) => {
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: LACIVERT } };
    h.alignment = { vertical: 'middle', wrapText: true };
  });
}

/** sutunlar: [[başlık, genişlik], …]; satırlar başlık adıyla yazılır ({Müşteri: '…'}). */
export function sutunlariKur(ws, sutunlar) {
  ws.columns = sutunlar.map(([ad, genislik]) => ({ header: ad, key: ad, width: genislik }));
  baslikSatiri(ws.getRow(1));
}

function isletmeSayfasi(wb, ad, liste, ayar, takipler, siteli) {
  const sutunlar = siteli ? [...ISLETME_SUTUNLARI.slice(0, 5), ...SITE_SUTUNLARI, ...ISLETME_SUTUNLARI.slice(5)] : ISLETME_SUTUNLARI;
  const ws = wb.addWorksheet(ad, { views: [{ state: 'frozen', xSplit: 4, ySplit: 1, zoomScale: 90 }] });
  sutunlariKur(ws, sutunlar);
  const adlar = new Set(sutunlar.map(([x]) => x));

  const paketler = new Map(); // sektör başına önerilen paket metni (fiyat sektör çarpanına bağlı)
  const paketMetni = (s) => {
    if (!paketler.has(s.id)) {
      const p = paketTablosu(s, ayar, onerilenPaketId(null, ayar)).find((x) => x.onerilen);
      paketler.set(s.id, `${p.ad}: ${p.kurulum_metin} + ${p.aylik_metin}/ay`);
    }
    return paketler.get(s.id);
  };

  liste.forEach((k, i) => {
    const deger = isletmeSatiri(k, i + 1, ayar, takipler.get(k.id), paketMetni);
    const satir = ws.addRow(Object.fromEntries(Object.entries(deger).filter(([x]) => adlar.has(x))));
    const dolgu = { type: 'pattern', pattern: 'solid', fgColor: { argb: ONCELIK_DOLGU[oncelik(k.p)] } };
    satir.eachCell({ includeEmpty: false }, (h, sutun) => {
      const baslik = sutunlar[sutun - 1][0];
      h.alignment = { vertical: 'top', wrapText: SARILAN.has(baslik) };
      if (h.value && typeof h.value === 'object' && h.value.hyperlink) h.font = LINK_YAZI;
    });
    satir.getCell('Öncelik').fill = dolgu;
    satir.getCell('Puan').fill = dolgu;
    satir.getCell('Firma Adı').font = { bold: true };
  });

  const son = Math.max(2, liste.length + 1);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: son, column: sutunlar.length } };
  const takipHarfi = sutunHarfi(sutunlar.findIndex(([x]) => x === 'Takip Durumu') + 1);
  ws.dataValidations.add(`${takipHarfi}2:${takipHarfi}${son}`, {
    type: 'list',
    allowBlank: true,
    formulae: [`"${TAKIP_DURUMLARI.map((d) => d.ad).join(',')}"`],
    showErrorMessage: true,
    errorTitle: 'Takip durumu',
    error: 'Listeden seçin.',
  });
}

function haricSayfasi(wb, haric) {
  const ws = wb.addWorksheet('Hariç', { views: [{ state: 'frozen', ySplit: 1 }] });
  sutunlariKur(ws, [
    ['Firma Adı', 36], ['Neden listede değil?', 46], ['Tahmini Sektör', 22], ['Kategori', 24], ['Mahalle', 16],
    ['İlçe', 14], ['Harita', 12],
  ]);
  for (const h of haric) {
    const satir = ws.addRow({
      'Firma Adı': guzelAd(h.ad),
      'Neden listede değil?': h.h || '',
      'Tahmini Sektör': sektor(h.s).ad,
      Kategori: h.k || '',
      Mahalle: h.mahalle || '',
      İlçe: h.ilce || '',
      Harita: link('Haritada aç', haritaLinki(h)),
    });
    satir.getCell('Harita').font = LINK_YAZI;
    satir.alignment = { vertical: 'top', wrapText: true };
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, haric.length + 1), column: 7 } };
}

function ozetSayfasi(wb, sonuc, ayar) {
  const ws = wb.addWorksheet('Sektör Özeti');
  ws.columns = [34, 12, 12, 12, 10, 36, 64].map((width) => ({ width }));
  const kalin = { bold: true };
  const bolumBasligi = (metin) => {
    ws.addRow([]);
    ws.addRow([metin]).getCell(1).font = { bold: true, size: 13, color: { argb: LACIVERT } };
  };
  const satirEkle = (etiket, deger) => {
    const r = ws.addRow([etiket, deger]);
    r.getCell(2).font = kalin;
    r.getCell(2).alignment = { horizontal: 'left' };
  };

  ws.addRow([`İşletme Radarı – ${sonuc.etiket}`]).getCell(1).font = { bold: true, size: 16, color: { argb: LACIVERT } };
  ws.addRow([]);
  const secilen = (sonuc.sektorler || []).map((s) => sektor(s).ad);
  satirEkle('Tarama tarihi', tarihSaatMetni(sonuc.tarih));
  satirEkle('Veri tarihi', tarihMetni(sonuc.veriTarihi));
  satirEkle('Veri paketi', sonuc.paket || '');
  satirEkle('Sektör süzgeci', secilen.length ? secilen.join(', ') : 'Tümü');

  const o = sonuc.ozet;
  bolumBasligi('Genel Durum');
  for (const [etiket, deger] of [
    ['Hedef işletme', o.hedef], ['Sitesi yok', o.webYok], ['Sitesi var', o.webVar], ['Sıcak (70+)', o.sicak],
    ['Ilık (50–69)', o.ilik], ['Soğuk (<50)', o.soguk], ['Cep telefonu olan', o.mobil], ['E-postası olan', o.eposta],
    ['Hariç tutulan', o.haric],
    ...(sonuc.yoklama ? [['HTTPS ile açılıyor', sonuc.yoklama.aciliyor], ['HTTPS ile açılmadı', sonuc.yoklama.acilmadi]] : []),
  ]) {
    satirEkle(etiket, deger);
  }

  bolumBasligi('Sektörlere Göre');
  const baslik = ws.addRow(['Sektör', 'Toplam', 'Sitesi Yok', 'Sitesi Var', 'Sıcak', 'Önerilen paket', 'İlk önerilecek çözümler']);
  baslikSatiri(baslik);
  const sayilar = new Map();
  for (const k of sonuc.kayitlar) {
    const v = sayilar.get(k.s) || { toplam: 0, yok: 0, var: 0, sicak: 0 };
    v.toplam++;
    v[k.w ? 'var' : 'yok']++;
    if (k.p >= 70) v.sicak++;
    sayilar.set(k.s, v);
  }
  const sirali = [...sayilar].sort((a, b) => b[1].toplam - a[1].toplam || sektor(a[0]).ad.localeCompare(sektor(b[0]).ad, 'tr'));
  for (const [id, v] of sirali) {
    const s = sektor(id);
    const p = paketTablosu(s, ayar, onerilenPaketId(null, ayar)).find((x) => x.onerilen);
    const ilkler = [...(s.cozumler || [])].sort((a, b) => (a.oncelik ?? 5) - (b.oncelik ?? 5)).slice(0, 3).map((c) => c.ad);
    const r = ws.addRow([s.ad, v.toplam, v.yok, v.var, v.sicak, `${p.ad}: ${p.kurulum_metin} + ${p.aylik_metin}/ay`, ilkler.join(', ')]);
    r.alignment = { vertical: 'top', wrapText: true };
  }

  ws.addRow([]);
  ws.addRow(['Önemli']).getCell(1).font = { bold: true, size: 13, color: { argb: 'FF9C2B2B' } };
  const not = ws.addRow([YASAL_NOT]);
  ws.mergeCells(not.number, 1, not.number, 7);
  not.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  not.height = 64;
  ws.addRow([]);
  ws.addRow([`Veri kaynağı: ${VERI_ATFI}`]).getCell(1).font = { italic: true, color: { argb: 'FF666666' } };
}

/** Boş bir çalışma kitabını doldur(wb) ile doldurup dosyaya çevirir. */
export async function xlsxDosyasi(doldur) {
  const mod = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'İşletme Radarı';
  wb.created = new Date();
  doldur(wb);
  return new Blob([await wb.xlsx.writeBuffer()], { type: XLSX_TURU });
}

/** Tarama sonucunun Excel dosyası. takipler: ekibin takip kayıtları (durum ve not sütunları). */
export const excelDosyasi = (sonuc, ayar, { takipler = new Map() } = {}) =>
  xlsxDosyasi((wb) => {
    isletmeSayfasi(wb, 'Sitesi Yok', sonuc.kayitlar.filter((k) => !k.w), ayar, takipler, false);
    isletmeSayfasi(wb, 'Sitesi Var', sonuc.kayitlar.filter((k) => k.w), ayar, takipler, true);
    haricSayfasi(wb, sonuc.haric || []);
    ozetSayfasi(wb, sonuc, ayar);
  });

/** isletme-radari-kazimdirik-bornova-izmir-2026-12-18.xlsx */
export function excelDosyaAdi(sonuc) {
  const t = new Date(sonuc.tarih);
  const gun = Number.isNaN(t.getTime()) ? '' : `-${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  return `isletme-radari-${slug(sonuc.etiket || 'tarama', 60)}${gun}.xlsx`;
}
