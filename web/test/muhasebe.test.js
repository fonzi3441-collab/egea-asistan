import { describe, expect, it } from 'vitest';
import {
  ayinHareketleri, ayOzeti, bekleyenSayisi, GELIR_KATEGORILERI, GIDER_KATEGORILERI, grafikOlcegi, grafikSonu, hareketDogrula, hareketDurumu, hareketleriSuz,
  kategoriAdi, odemeAl, odemeyiGeriAl, sonAylar, tekrarinDevami, tekrarKimligi, tekrarla, vadesiGelenler, yontemAdi,
} from '../src/lib/muhasebe.js';

const BUGUN = '2026-12-26';
let sira = 0;
const h = (ek = {}) => ({
  id: `h${++sira}`, tur: 'gelir', durum: 'bekliyor', tutar: 120000, vade: '2026-12-28', odemeTarihi: '', yontem: '', kategori: 'aylik',
  aciklama: '', kdvOrani: 20, musteriId: 'm1', musteriAd: 'Makas', kaynak: 'plan', ...ek,
});
const odendi = (tarih, ek = {}) => h({ durum: 'odendi', odemeTarihi: tarih, vade: tarih, yontem: 'havale', ...ek });

describe('hareketDogrula', () => {
  it('geçerli kaydı sadeleştirir: bekleyende ödeme bilgisi, bilinmeyen alan kalmaz', () => {
    const d = hareketDogrula({ ...h(), aciklama: '  Ocak bakımı ', odemeTarihi: '2026-12-01', yontem: 'nakit', fazla: 1 });
    expect(d).toEqual({
      tur: 'gelir', durum: 'bekliyor', tutar: 120000, vade: '2026-12-28', odemeTarihi: '', yontem: '', kategori: 'aylik',
      aciklama: 'Ocak bakımı', kdvOrani: 20, musteriId: 'm1', musteriAd: 'Makas', kaynak: 'plan',
    });
  });

  it('eksik ya da bozuk kaydı ne yapılacağını söyleyerek reddeder', () => {
    expect(() => hareketDogrula(h({ tutar: null }))).toThrow('Tutarı yazın (örnek: 1.250 ya da 1.250,50).');
    expect(() => hareketDogrula(h({ tutar: 0 }))).toThrow(/Tutarı yazın/);
    expect(() => hareketDogrula(h({ tutar: 10.5 }))).toThrow(/Tutarı yazın/);
    expect(() => hareketDogrula(h({ vade: '' }))).toThrow(/Tarih seçin/);
    expect(() => hareketDogrula(h({ durum: 'odendi', odemeTarihi: '2026-02-30' }))).toThrow(/Ödeme tarihini seçin/);
    expect(() => hareketDogrula(h({ kdvOrani: 120 }))).toThrow(/KDV oranı/);
    expect(() => hareketDogrula(h({ tur: 'borc' }))).toThrow(/Gelir ya da gider/);
  });

  it('kategori türe uymuyorsa türün "diğer" kategorisine geçer', () => {
    expect(hareketDogrula(h({ tur: 'gider', kategori: 'aylik' })).kategori).toBe('diger_gider');
    expect(hareketDogrula(h({ kategori: undefined })).kategori).toBe('diger_gelir');
    expect(kategoriAdi('kurulum')).toBe('Kurulum');
    expect(kategoriAdi('eski_kategori')).toBe('eski_kategori');
    expect(yontemAdi('havale')).toBe('Havale / EFT');
    expect(new Set([...GELIR_KATEGORILERI, ...GIDER_KATEGORILERI].map((k) => k.id)).size).toBe(GELIR_KATEGORILERI.length + GIDER_KATEGORILERI.length);
  });
});

describe('durum ve vade', () => {
  it('bekleyen ödemenin yeri bugüne göre söylenir', () => {
    expect(hareketDurumu(odendi('2026-12-01'), BUGUN)).toBe('odendi');
    expect(hareketDurumu(h({ vade: '2026-12-25' }), BUGUN)).toBe('gecikti');
    expect(hareketDurumu(h({ vade: BUGUN }), BUGUN)).toBe('bugun');
    expect(hareketDurumu(h({ vade: '2027-01-02' }), BUGUN)).toBe('yakin');
    expect(hareketDurumu(h({ vade: '2027-01-03' }), BUGUN)).toBe('bekliyor');
  });

  it('vadesi gelenler: geciken, bugün ve yedi gün içindeki gelirler, en eskiden başlar', () => {
    const liste = [
      h({ id: 'sonra', vade: '2027-01-20' }), h({ id: 'yakin', vade: '2027-01-02' }), h({ id: 'eski', vade: '2026-11-01' }),
      h({ id: 'bugun', vade: BUGUN }), h({ id: 'gider', tur: 'gider', vade: BUGUN }), odendi('2026-12-20', { id: 'odenmis' }),
    ];
    expect(vadesiGelenler(liste, BUGUN).map((x) => x.id)).toEqual(['eski', 'bugun', 'yakin']);
    expect(bekleyenSayisi(liste, BUGUN)).toBe(2); // rozet: geciken + bugün
  });

  it('aynı güne düşen kurulum, aylık hizmetten önce gelir', () => {
    const liste = [h({ id: 'm1_d1_a1', vade: BUGUN }), h({ id: 'm1_d1_k1', vade: BUGUN, kategori: 'kurulum' }), h({ id: 'm1_d0_a9', vade: '2026-12-01' })];
    expect(vadesiGelenler(liste, BUGUN).map((x) => x.id)).toEqual(['m1_d0_a9', 'm1_d1_k1', 'm1_d1_a1']);
  });
});

describe('odemeAl', () => {
  it('tam ödeme tek kayıt yazar', () => {
    const k = h({ id: 'm1_d1_a1' });
    expect(odemeAl(k, { tutar: 120000, tarih: BUGUN, yontem: 'nakit' }, new Set(['m1_d1_a1']))).toEqual([
      { ...k, durum: 'odendi', tutar: 120000, odemeTarihi: BUGUN, yontem: 'nakit' },
    ]);
  });

  it('eksik ödemede kalan aynı vadeyle ayrı bekleyen kayıt olur; toplam değişmez', () => {
    const k = h({ id: 'm1_d1_k1', aciklama: 'Kurulum' });
    const [alinan, kalan] = odemeAl(k, { tutar: 50000, tarih: BUGUN, yontem: 'havale' }, new Set(['m1_d1_k1']));
    expect(alinan).toMatchObject({ id: 'm1_d1_k1', durum: 'odendi', tutar: 50000 });
    expect(kalan).toEqual({ ...k, id: 'm1_d1_k1_r1', tutar: 70000, kaynak: 'kalan', aciklama: 'Kurulum (kalan)' });
  });

  it('kalan kaydın kimliği var olan bir kaydın üstüne yazmaz', () => {
    const k = h({ id: 'm1_d1_k1' });
    const kimlikler = new Set(['m1_d1_k1', 'm1_d1_k1_r1']);
    expect(odemeAl(k, { tutar: 1, tarih: BUGUN, yontem: '' }, kimlikler)[1].id).toBe('m1_d1_k1_r2');
    const r = h({ id: 'm1_d1_k1_r1', kaynak: 'kalan', aciklama: 'Kurulum (kalan)' });
    expect(odemeAl(r, { tutar: 1, tarih: BUGUN, yontem: '' }, kimlikler)[1]).toMatchObject({ id: 'm1_d1_k1_r2', aciklama: 'Kurulum (kalan)' });
  });

  it('fazla, sıfır ya da tarihsiz ödeme kabul edilmez', () => {
    expect(() => odemeAl(h(), { tutar: 120001, tarih: BUGUN }, new Set())).toThrow('Bu ödeme için en fazla 1.200 TL yazılabilir.');
    expect(() => odemeAl(h(), { tutar: 0, tarih: BUGUN }, new Set())).toThrow(/Tutarı yazın/);
    expect(() => odemeAl(h(), { tutar: 100, tarih: '' }, new Set())).toThrow(/Ödeme tarihini seçin/);
  });

  it('geri alınan ödeme yeniden bekler', () => {
    expect(odemeyiGeriAl(odendi('2026-12-20', { id: 'x', vade: '2026-12-15' }))).toMatchObject({ id: 'x', durum: 'bekliyor', odemeTarihi: '', yontem: '', vade: '2026-12-15' });
  });
});

describe('ay özeti ve grafik', () => {
  const liste = [
    odendi('2026-12-03', { tutar: 120000 }),
    odendi('2026-12-20', { tutar: 60000, vade: '2026-11-05' }), // kasım vadeli, aralıkta ödendi: aralıkta sayılır
    odendi('2026-11-30', { tutar: 240000 }),
    odendi('2026-12-10', { tur: 'gider', kategori: 'hosting', tutar: 36000 }),
    odendi('2026-12-11', { tur: 'gider', kategori: 'ulasim', tutar: 10000, kdvOrani: 0 }),
    h({ vade: '2026-12-28', tutar: 50000 }), // bu ay daha gelecek
    h({ vade: '2026-12-01', tutar: 7000 }), // gecikti
    h({ vade: '2026-10-01', tutar: 3000 }), // gecikti (eski ay)
    h({ vade: '2027-01-05', tutar: 99000 }),
    h({ tur: 'gider', vade: '2026-12-30', tutar: 4000 }),
  ];

  it('gerçekleşen ödeme tarihine, bekleyen vadeye göre sayılır; tutarlar ayın defteriyle aynıdır', () => {
    expect(ayOzeti(liste, '2026-12', BUGUN)).toEqual({
      tahsil: 180000, gider: 46000, net: 134000, beklenen: 50000, geciken: 10000, giderBekleyen: 4000,
      kdv: { hesaplanan: 30000, indirilecek: 6000, fark: 24000 },
    });
    expect(ayOzeti(liste, '2026-11', BUGUN)).toMatchObject({ tahsil: 240000, gider: 0, beklenen: 0, geciken: 0 });
    expect(ayOzeti(liste, '2026-10', BUGUN)).toMatchObject({ beklenen: 0, geciken: 3000 });
    expect(ayOzeti(liste, '2027-01', BUGUN)).toMatchObject({ beklenen: 99000, geciken: 0, giderBekleyen: 0 });
    expect(ayOzeti([], '2026-12', BUGUN)).toMatchObject({ tahsil: 0, net: 0, kdv: { fark: 0 } });
  });

  it('ayın kayıtları: gerçekleşen ödeme tarihine göre en yenisi üstte, bekleyen vadeye göre en eskisi üstte', () => {
    const a = ayinHareketleri(liste, '2026-12', BUGUN);
    expect(a.gerceklesen.map((x) => x.odemeTarihi)).toEqual(['2026-12-20', '2026-12-11', '2026-12-10', '2026-12-03']);
    // İçinde bulunulan ayda önceki aylardan gecikenler de durur: hâlâ istenecek paradır.
    expect(a.bekleyen.map((x) => x.vade)).toEqual(['2026-10-01', '2026-12-01', '2026-12-28', '2026-12-30']);
    expect(ayinHareketleri(liste, '2026-10', BUGUN).bekleyen.map((x) => x.vade)).toEqual(['2026-10-01']);
    expect(ayinHareketleri(liste, '2027-01', BUGUN)).toMatchObject({ gerceklesen: [], bekleyen: [{ vade: '2027-01-05' }] });
  });

  it('süzgeç türe ve yazıya bakar: müşteri, açıklama, kategori ve ödeme yolu aranır', () => {
    const l = [
      odendi('2026-12-03', { musteriAd: 'Makas Kuaför', aciklama: 'Aylık hizmet' }),
      odendi('2026-12-04', { tur: 'gider', kategori: 'hosting', musteriAd: '', aciklama: 'Yıllık alan adı', yontem: 'kart' }),
      odendi('2026-12-05', { tur: 'gider', kategori: 'reklam', musteriId: 'm2', musteriAd: 'Eski Ad', aciklama: '' }),
    ];
    const ara = (metin, tur = '') => hareketleriSuz(l, { tur, metin, adi: (x) => (x.musteriId === 'm2' ? 'İğne Oyası' : x.musteriAd) }).map((x) => l.indexOf(x));
    expect(ara('')).toEqual([0, 1, 2]);
    expect(ara('', 'gider')).toEqual([1, 2]);
    expect(ara('MAKAS')).toEqual([0]);
    expect(ara('barindirma')).toEqual([1]);
    expect(ara('kart', 'gider')).toEqual([1]);
    expect(ara('igne')).toEqual([2]);
    expect(ara('eski ad')).toEqual([]);
  });

  it('grafiğin penceresi bu ayda biter; seçilen ay dışarıda kalıyorsa ona kayar', () => {
    expect(grafikSonu('2026-12', '2026-12')).toBe('2026-12');
    expect(grafikSonu('2026-07', '2026-12')).toBe('2026-12');
    expect(grafikSonu('2026-06', '2026-12')).toBe('2026-06');
    expect(grafikSonu('2027-02', '2026-12')).toBe('2027-02');
  });

  it('grafiğin ölçeği yuvarlak sayılardır ve en uzun sütunu içine alır', () => {
    const o = (tl) => {
      const { tavan, cizgiler } = grafikOlcegi(tl * 100);
      return [tavan / 100, cizgiler.map((c) => c.ad)];
    };
    expect(o(22548)).toEqual([25000, ['0', '5 bin', '10 bin', '15 bin', '20 bin', '25 bin']]);
    expect(o(20000)).toEqual([20000, ['0', '5 bin', '10 bin', '15 bin', '20 bin']]);
    expect(o(890)).toEqual([1000, ['0', '200', '400', '600', '800', '1.000']]);
    expect(o(1068)).toEqual([1250, ['0', '250', '500', '750', '1.000', '1.250']]);
    expect(o(7300)).toEqual([8000, ['0', '2.000', '4.000', '6.000', '8.000']]);
    expect(o(9100)).toEqual([10000, ['0', '2 bin', '4 bin', '6 bin', '8 bin', '10 bin']]);
    expect(o(12000)).toEqual([12500, ['0', '2,5 bin', '5 bin', '7,5 bin', '10 bin', '12,5 bin']]);
    expect(o(1400000)).toEqual([1500000, ['0', '0,5 mn', '1 mn', '1,5 mn']]); // bir eksende tek birim
    expect(o(3.2e9)).toEqual([4e9, ['0', '1 mr', '2 mr', '3 mr', '4 mr']]);
    expect(o(0.5)).toEqual([1, ['0', '1']]);
    expect(o(0)).toEqual([1, ['0', '1']]);
  });

  it('son altı ay, hareketsiz aylar dahil, eskiden yeniye', () => {
    const s = sonAylar(liste, '2026-12');
    expect(s.map((x) => x.ay)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(s.at(-1)).toEqual({ ay: '2026-12', gelir: 180000, gider: 46000 });
    expect(s.at(-2)).toEqual({ ay: '2026-11', gelir: 240000, gider: 0 });
  });
});

describe('tekrarla', () => {
  it('her aya bir kayıt açar; ödenmiş olan yalnız ilkidir', () => {
    let n = 0;
    const l = tekrarla(odendi('2027-01-31', { tur: 'gider', kategori: 'hosting' }), 3, () => `y${++n}`);
    expect(l.map((x) => [x.id, x.vade, x.durum, x.odemeTarihi])).toEqual([
      ['y1', '2027-01-31', 'odendi', '2027-01-31'],
      ['y2', '2027-02-28', 'bekliyor', ''],
      ['y3', '2027-03-31', 'bekliyor', ''],
    ]);
    expect(() => tekrarla(h(), 0, () => 'x')).toThrow(/1 ile 36/);
    expect(() => tekrarla(h(), 37, () => 'x')).toThrow(/1 ile 36/);
  });

  it('aynı tekrarın sonraki bekleyen kayıtları bulunur (abonelik bitince birlikte silinir)', () => {
    const l = tekrarla(odendi('2026-10-05', { tur: 'gider' }), 12, tekrarKimligi('g-abc'));
    expect(l.map((x) => x.id).slice(0, 2)).toEqual(['g-abc_t1', 'g-abc_t2']);
    const baska = tekrarla(h({ vade: '2026-10-05' }), 12, tekrarKimligi('g-ab'));
    const hepsi = [...baska, ...l.map((x, i) => (i === 5 ? { ...x, durum: 'odendi', odemeTarihi: '2027-01-01' } : x))];
    expect(tekrarinDevami(hepsi, l[3]).map((x) => x.id)).toEqual(['g-abc_t5', 'g-abc_t7', 'g-abc_t8', 'g-abc_t9', 'g-abc_t10', 'g-abc_t11', 'g-abc_t12']);
    expect(tekrarinDevami(hepsi, l[11])).toEqual([]);
    expect(tekrarinDevami(hepsi, h({ id: 'm1_d1_a1' }))).toEqual([]);
  });
});
