// Muhasebenin Excel çıktısı: seçilen ayın defteri, bütün kayıtlar, aylık özet ve müşteriler. Tutarlar TL olarak sayı,
// günler gerçek tarihtir; Excel'de toplanıp süzülebilir.
import { sutunlariKur, xlsxDosyasi } from './excel.js';
import { ayAdi, ayAnahtari } from './gun.js';
import { ayinHareketleri, ayOzeti, hareketDurumu, kategoriAdi, yontemAdi } from './muhasebe.js';
import { hareketMusterisi, KDV_SECENEKLERI, musteriListesi } from './musteri.js';
import { kdvAyir } from './para.js';
import { telefon } from './telefon.js';

const TUTAR = '#,##0.00';
const GUN = 'dd.mm.yyyy';
const tl = (kurus) => kurus / 100;
/** "2026-12-03" -> Excel tarihi. UTC verilir: yerel saat günü kaydıramaz. */
const tarih = (gun) => (gun ? new Date(`${gun}T00:00:00Z`) : null);

const DEFTER = [
  ['Ödeme günü', 13], ['Vade', 12], ['Durum', 11], ['Tür', 9], ['Kategori', 24], ['Müşteri', 32], ['Açıklama', 40], ['Gelir', 14], ['Gider', 14],
  ['KDV oranı', 10], ['KDV tutarı', 13], ['Ödeme yolu', 16],
];
const DURUM = { odendi: 'Ödendi', gecikti: 'Gecikti', bugun: 'Bugün' };

const bicimle = (ws, bicim, adlar) => adlar.forEach((ad) => (ws.getColumn(ad).numFmt = bicim));
const suzgec = (ws, sutunSayisi) =>
  (ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(2, ws.rowCount), column: sutunSayisi } });

function defterSayfasi(wb, ad, liste, { bugun, adi }) {
  const ws = wb.addWorksheet(ad, { views: [{ state: 'frozen', ySplit: 1 }] });
  sutunlariKur(ws, DEFTER);
  for (const h of liste) {
    ws.addRow({
      'Ödeme günü': tarih(h.odemeTarihi),
      Vade: tarih(h.vade),
      Durum: DURUM[hareketDurumu(h, bugun)] ?? 'Bekliyor',
      Tür: h.tur === 'gelir' ? 'Gelir' : 'Gider',
      Kategori: kategoriAdi(h.kategori),
      Müşteri: adi(h),
      Açıklama: h.aciklama,
      [h.tur === 'gelir' ? 'Gelir' : 'Gider']: tl(h.tutar),
      'KDV oranı': h.kdvOrani / 100,
      'KDV tutarı': tl(kdvAyir(h.tutar, h.kdvOrani).kdv),
      'Ödeme yolu': yontemAdi(h.yontem),
    });
  }
  bicimle(ws, GUN, ['Ödeme günü', 'Vade']);
  bicimle(ws, TUTAR, ['Gelir', 'Gider', 'KDV tutarı']);
  bicimle(ws, '0%', ['KDV oranı']);
  suzgec(ws, DEFTER.length);
}

const OZET = [
  ['Ay', 16], ['Gelir', 15], ['Gider', 15], ['Net', 15], ['Alınacak', 15], ['Hesaplanan KDV', 16], ['İndirilecek KDV', 16], ['KDV farkı', 14],
];
const NOT = 'Tutarlar KDV dahildir. Bu dosya ön muhasebe takibidir; resmî defter, e-fatura ve beyanname yerine geçmez.';

function ozetSayfasi(wb, hareketler, bugun) {
  const ws = wb.addWorksheet('Aylık özet', { views: [{ state: 'frozen', ySplit: 1 }] });
  sutunlariKur(ws, OZET);
  const aylar = [...new Set(hareketler.map((h) => ayAnahtari(h.durum === 'odendi' ? h.odemeTarihi : h.vade)))].sort();
  for (const ay of aylar) {
    const o = ayOzeti(hareketler, ay, bugun);
    const alinacak = hareketler.reduce((t, h) => t + (h.tur === 'gelir' && h.durum !== 'odendi' && ayAnahtari(h.vade) === ay ? h.tutar : 0), 0);
    ws.addRow([ayAdi(ay), ...[o.tahsil, o.gider, o.net, alinacak, o.kdv.hesaplanan, o.kdv.indirilecek, o.kdv.fark].map(tl)]);
  }
  if (aylar.length) {
    const son = aylar.length + 1;
    const toplam = ws.addRow(['Toplam']);
    for (let i = 2; i <= OZET.length; i++) {
      const harf = ws.getColumn(i).letter;
      let result = 0;
      for (let n = 2; n <= son; n++) result += Math.round(ws.getCell(n, i).value * 100);
      toplam.getCell(i).value = { formula: `SUM(${harf}2:${harf}${son})`, result: tl(result) };
    }
    toplam.font = { bold: true };
    toplam.border = { top: { style: 'thin' } };
  }
  bicimle(ws, TUTAR, OZET.slice(1).map(([ad]) => ad));
  ws.addRow([]);
  ws.addRow([NOT]).getCell(1).font = { italic: true, color: { argb: 'FF666666' } };
}

const MUSTERI = [
  ['Müşteri', 34], ['Telefon', 17], ['E-posta', 28], ['İlçe', 16], ['Paket', 18], ['Kurulum bedeli', 15], ['Aylık bedel', 14], ['KDV', 16],
  ['Sözleşme başlangıcı', 19], ['Sözleşme bitişi', 15], ['Alındı', 14], ['Alınacak', 14], ['Geciken', 14], ['Sıradaki ödeme', 15], ['Dipnot', 50],
];

function musteriSayfasi(wb, { takipler, musteriler, hareketler, bugun }) {
  const ws = wb.addWorksheet('Müşteriler', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  sutunlariKur(ws, MUSTERI);
  for (const { ozet, musteri, takip, odeme } of musteriListesi({ takipler, musteriler, hareketler, bugun })) {
    const s = musteri?.sozlesme;
    ws.addRow({
      Müşteri: ozet.ad,
      Telefon: telefon(ozet.tel)?.gorunen ?? '',
      'E-posta': ozet.eposta ?? '',
      İlçe: ozet.ilce ?? '',
      Paket: s?.paketAdi ?? '',
      'Kurulum bedeli': s ? tl(s.kurulum) : null,
      'Aylık bedel': s ? tl(s.aylik) : null,
      KDV: s ? KDV_SECENEKLERI.find((k) => k.id === s.kdv).ad : '',
      'Sözleşme başlangıcı': tarih(s?.baslangic),
      'Sözleşme bitişi': tarih(s?.bitis),
      Alındı: tl(odeme.alinan),
      Alınacak: tl(odeme.alinacak),
      Geciken: tl(odeme.geciken),
      'Sıradaki ödeme': tarih(odeme.siradaki?.vade),
      Dipnot: musteri?.dipnot ?? takip?.not ?? '',
    }).getCell('Dipnot').alignment = { wrapText: true, vertical: 'top' };
  }
  bicimle(ws, GUN, ['Sözleşme başlangıcı', 'Sözleşme bitişi', 'Sıradaki ödeme']);
  bicimle(ws, TUTAR, ['Kurulum bedeli', 'Aylık bedel', 'Alındı', 'Alınacak', 'Geciken']);
  suzgec(ws, MUSTERI.length);
}

/** ay: "2026-12" (ilk sayfa o ayın defteridir). */
export function muhasebeDosyasi({ hareketler, musteriler, takipler, ay, bugun }) {
  const adi = (h) => hareketMusterisi(h, musteriler, takipler);
  const { gerceklesen, bekleyen } = ayinHareketleri(hareketler, ay, bugun);
  const gunu = (h) => h.odemeTarihi || h.vade;
  const hepsi = [...hareketler].sort((a, b) => (gunu(a) < gunu(b) ? -1 : gunu(a) > gunu(b) ? 1 : 0));
  return xlsxDosyasi((wb) => {
    defterSayfasi(wb, ayAdi(ay), [...gerceklesen.reverse(), ...bekleyen], { bugun, adi });
    defterSayfasi(wb, 'Tüm kayıtlar', hepsi, { bugun, adi });
    ozetSayfasi(wb, hareketler, bugun);
    musteriSayfasi(wb, { takipler, musteriler, hareketler, bugun });
  });
}

export const muhasebeDosyaAdi = (ay) => `muhasebe-${ay}.xlsx`;
