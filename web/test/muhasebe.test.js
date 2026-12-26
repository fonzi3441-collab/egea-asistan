import { describe, expect, it } from 'vitest';
import {
  ayOzeti, bekleyenSayisi, GELIR_KATEGORILERI, GIDER_KATEGORILERI, hareketDogrula, hareketDurumu, kategoriAdi, odemeAl, odemeyiGeriAl,
  sonAylar, tekrarla, vadesiGelenler, yontemAdi,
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

  it('gerçekleşen ödeme tarihine, bekleyen vadeye göre sayılır', () => {
    expect(ayOzeti(liste, '2026-12', BUGUN)).toEqual({
      tahsil: 180000, gider: 46000, net: 134000, beklenen: 50000, geciken: 10000, giderBekleyen: 4000,
      kdv: { hesaplanan: 30000, indirilecek: 6000, fark: 24000 },
    });
    expect(ayOzeti(liste, '2026-11', BUGUN)).toMatchObject({ tahsil: 240000, gider: 0, beklenen: 0, geciken: 10000 });
    expect(ayOzeti([], '2026-12', BUGUN)).toMatchObject({ tahsil: 0, net: 0, kdv: { fark: 0 } });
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
});
