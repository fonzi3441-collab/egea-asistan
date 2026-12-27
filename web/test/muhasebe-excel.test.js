// Muhasebe Excel'i: ayın defteri, bütün kayıtlar, aylık özet, müşteriler. Dosya ExcelJS ile geri okunup denetlenir.
import ExcelJS from 'exceljs';
import { beforeAll, describe, expect, it } from 'vitest';
import { muhasebeDosyaAdi, muhasebeDosyasi } from '../src/lib/muhasebeExcel.js';

const BUGUN = '2026-12-26';
let sira = 0;
const h = (ek = {}) => ({
  id: `h${++sira}`, tur: 'gelir', durum: 'bekliyor', tutar: 120000, vade: '2026-12-28', odemeTarihi: '', yontem: '', kategori: 'aylik',
  aciklama: 'Aylık hizmet, Aralık 2026', kdvOrani: 20, musteriId: 'm1', musteriAd: 'Eski Ad', kaynak: 'plan', ...ek,
});
const odendi = (tarih, ek = {}) => h({ durum: 'odendi', odemeTarihi: tarih, vade: tarih, yontem: 'havale', ...ek });
const HAREKETLER = [
  odendi('2026-12-03', { tutar: 120050 }),
  odendi('2026-11-30', { tutar: 240000 }),
  odendi('2026-12-10', { tur: 'gider', kategori: 'hosting', tutar: 36000, aciklama: '=HYPERLINK("http://kotu.example")', musteriId: '', musteriAd: '' }),
  h({ vade: '2026-12-01', tutar: 7000 }),
  h({ vade: '2027-01-05', tutar: 99000 }),
];
const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
const MUSTERILER = new Map([
  ['m1', {
    ozet: OZET, dipnot: 'Akşam arayın', kazanma: '2026-11-20',
    sozlesme: {
      donem: 1, baslangic: '2026-11-26', bitis: '2027-11-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: '', kapsam: '', kurulum: 0, taksit: 1,
      aylik: 100000, odemeGunu: 5, kdv: 'haric', kdvOrani: 20,
    },
  }],
]);

let wb;
const satir = (ws, n) => Array.from(ws.getRow(n).values).slice(1);
const basliklar = (ws, n = 1) => satir(ws, n);
const hucre = (ws, n, ad, bas = 1) => ws.getRow(n).getCell(basliklar(ws, bas).indexOf(ad) + 1);
const gun = (d) => d.toISOString().slice(0, 10);

beforeAll(async () => {
  const blob = await muhasebeDosyasi({ hareketler: HAREKETLER, musteriler: MUSTERILER, takipler: new Map(), ay: '2026-12', bugun: BUGUN });
  expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
});

describe('muhasebe Excel dosyası', () => {
  it('dört sayfadır; dosyanın adında ay yazar', () => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Aralık 2026', 'Tüm kayıtlar', 'Aylık özet', 'Müşteriler']);
    expect(muhasebeDosyaAdi('2026-12')).toBe('muhasebe-2026-12.xlsx');
  });

  it('ayın sayfasında o ayın gerçekleşen ve bekleyenleri; tutar sayı, gün gerçek tarihtir', () => {
    const ws = wb.getWorksheet('Aralık 2026');
    expect(basliklar(ws)).toEqual(['Ödeme günü', 'Vade', 'Durum', 'Tür', 'Kategori', 'Müşteri', 'Açıklama', 'Gelir', 'Gider', 'KDV oranı', 'KDV tutarı', 'Ödeme yolu']);
    expect(ws.actualRowCount).toBe(4); // başlık, iki gerçekleşen, geciken
    expect(hucre(ws, 2, 'Gelir').value).toBe(1200.5);
    expect(hucre(ws, 2, 'Gelir').numFmt).toBe('#,##0.00');
    expect(gun(hucre(ws, 2, 'Ödeme günü').value)).toBe('2026-12-03');
    expect(hucre(ws, 2, 'Ödeme günü').numFmt).toBe('dd.mm.yyyy');
    expect(hucre(ws, 2, 'Müşteri').value).toBe('Makas Erkek Kuaförü'); // kartta düzeltilen ad
    expect(hucre(ws, 2, 'KDV oranı').value).toBe(0.2);
    expect(hucre(ws, 2, 'KDV tutarı').value).toBe(200.08);
    expect(hucre(ws, 2, 'Durum').value).toBe('Ödendi');
    expect(hucre(ws, 4, 'Durum').value).toBe('Gecikti'); // süzülebilsin diye gün sayısı yazmaz
    expect(hucre(ws, 4, 'Ödeme günü').value).toBeNull();
  });

  it('gider kendi sütunundadır; "=" ile başlayan açıklama formüle dönüşmez', () => {
    const ws = wb.getWorksheet('Aralık 2026');
    expect(hucre(ws, 3, 'Gider').value).toBe(360);
    expect(hucre(ws, 3, 'Gelir').value).toBeNull();
    expect(hucre(ws, 3, 'Kategori').value).toBe('Alan adı ve barındırma');
    expect(hucre(ws, 3, 'Açıklama').value).toBe('=HYPERLINK("http://kotu.example")');
    expect(hucre(ws, 3, 'Açıklama').formula).toBeUndefined();
  });

  it('tüm kayıtlar ve hareketi olan her ayın özeti; toplam formülle', () => {
    expect(wb.getWorksheet('Tüm kayıtlar').actualRowCount).toBe(HAREKETLER.length + 1);
    const ws = wb.getWorksheet('Aylık özet');
    expect(basliklar(ws)).toEqual(['Ay', 'Gelir', 'Gider', 'Net', 'Alınacak', 'Hesaplanan KDV', 'İndirilecek KDV', 'KDV farkı']);
    expect([2, 3, 4].map((n) => satir(ws, n).slice(0, 5))).toEqual([
      ['Kasım 2026', 2400, 0, 2400, 0],
      ['Aralık 2026', 1200.5, 360, 840.5, 70],
      ['Ocak 2027', 0, 0, 0, 990],
    ]);
    expect(ws.getRow(5).getCell(1).value).toBe('Toplam');
    expect(ws.getRow(5).getCell(2).value).toEqual({ formula: 'SUM(B2:B4)', result: 3600.5 });
  });

  it('müşteriler sözleşme tarihleri, alınan ve alınacak tutarlarıyla', () => {
    const ws = wb.getWorksheet('Müşteriler');
    expect(hucre(ws, 2, 'Müşteri').value).toBe('Makas Erkek Kuaförü');
    expect(gun(hucre(ws, 2, 'Sözleşme bitişi').value)).toBe('2027-11-25');
    expect(hucre(ws, 2, 'Alındı').value).toBe(3600.5);
    expect(hucre(ws, 2, 'Alınacak').value).toBe(1060);
    expect(hucre(ws, 2, 'Geciken').value).toBe(70);
    expect(hucre(ws, 2, 'Telefon').value).toBe('0532 123 45 67');
    expect(hucre(ws, 2, 'Dipnot').value).toBe('Akşam arayın');
  });

  it('kayıt yokken de açılır bir dosya çıkar', async () => {
    const blob = await muhasebeDosyasi({ hareketler: [], musteriler: new Map(), takipler: new Map(), ay: '2026-12', bugun: BUGUN });
    const bos = new ExcelJS.Workbook();
    await bos.xlsx.load(await blob.arrayBuffer());
    expect(bos.worksheets).toHaveLength(4);
  });
});
