import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { durumSec, formdanHareketler, hareketFormu, kategoriSec, yeniHareketFormu } from '../src/lib/hareketForm.js';

const BUGUN = '2026-12-26';
const AYAR = VARSAYILAN_AYAR;
const yeni = (tur, ek = {}) => ({ ...yeniHareketFormu({ tur, ayar: AYAR, bugun: BUGUN }), ...ek });
const oku = (form, ek = {}) => formdanHareketler(form, { tur: 'gider', bugun: BUGUN, ...ek });
const PLAN = {
  id: 'm1_d1_a2', tur: 'gelir', durum: 'odendi', tutar: 120000, vade: '2026-12-05', odemeTarihi: '2026-12-09', yontem: 'nakit', kategori: 'aylik',
  aciklama: 'Aylık hizmet, Aralık 2026', kdvOrani: 20, musteriId: 'm1', musteriAd: 'Makas', kaynak: 'plan',
};

describe('yeni kayıt', () => {
  it('gider bugün ödenmiş sayılır; kategorisi seçilmeden kaydedilmez', () => {
    const f = yeni('gider', { tutar: '1.250,50', aciklama: ' Alan adı ' });
    expect(() => oku(f)).toThrow('Kategori seçin.');
    const [h, ...kalan] = oku(kategoriSec(f, 'hosting', AYAR));
    expect(kalan).toEqual([]);
    expect(h).toEqual({
      id: expect.stringMatching(/^h-[0-9a-z]{14}$/), tur: 'gider', durum: 'odendi', tutar: 125050, vade: BUGUN, odemeTarihi: BUGUN, yontem: 'havale',
      kategori: 'hosting', aciklama: 'Alan adı', kdvOrani: 20, musteriId: '', musteriAd: '', kaynak: 'elle',
    });
  });

  it('gelir bir müşteriye bağlanabilir; adı kayda da yazılır', () => {
    const f = yeni('gelir', { tutar: '3000', musteriId: 'm1' });
    expect(formdanHareketler(f, { tur: 'gelir', bugun: BUGUN, musteriAdi: (id) => (id === 'm1' ? 'Makas Kuaför' : '') })[0]).toMatchObject({
      tur: 'gelir', kategori: 'ek_is', musteriId: 'm1', musteriAd: 'Makas Kuaför', durum: 'odendi',
    });
  });

  it('müşteri kartından eklenen ödeme alınacak olarak, sözleşmenin KDV oranıyla açılır', () => {
    expect(yeniHareketFormu({ tur: 'gelir', ayar: AYAR, bugun: BUGUN, musteri: { id: 'm1', kdvOrani: 0 } })).toMatchObject({ musteriId: 'm1', durum: 'bekliyor', kdvOrani: 0 });
  });

  it('KDV oranı kategoriye göre önerilir; elle seçilen orana dokunulmaz', () => {
    const f = yeni('gider');
    expect(f.kdvOrani).toBe(20);
    expect(kategoriSec(f, 'vergi', AYAR).kdvOrani).toBe(0);
    expect(kategoriSec(kategoriSec(f, 'ekip', AYAR), 'reklam', AYAR).kdvOrani).toBe(20);
    expect(kategoriSec({ ...f, kdvOrani: 10, kdvElle: true }, 'vergi', AYAR).kdvOrani).toBe(10);
    expect(yeniHareketFormu({ tur: 'gider', bugun: BUGUN, ayar: ayarBirlestir(AYAR, { teklif: { kdv_orani: 10 } }) }).kdvOrani).toBe(10);
  });

  it('eksik ya da olmayacak bilgi, ne yapılacağını söyler', () => {
    const f = yeni('gider', { kategori: 'reklam', tutar: '100' });
    expect(() => oku({ ...f, tutar: '' })).toThrow(/Tutarı yazın/);
    expect(() => oku({ ...f, tutar: 'yüz' })).toThrow(/Tutarı yazın/);
    expect(() => oku({ ...f, gun: '' })).toThrow('Tarih seçin.');
    expect(() => oku({ ...f, gun: '0202-12-26' })).toThrow('Tarih seçin.'); // yılı yarım yazılmış tarih
    expect(() => oku({ ...f, gun: '2026-12-27' })).toThrow('Ödeme tarihi bugünden sonra olamaz.');
    expect(oku({ ...f, gun: '2027-01-15', durum: 'bekliyor' })[0]).toMatchObject({ durum: 'bekliyor', vade: '2027-01-15', odemeTarihi: '', yontem: '' });
  });

  it('her ay tekrar: bugünkü ödenmiş, kalanı bekliyor; hepsi aynı kökten kimlik alır', () => {
    const l = oku(yeni('gider', { kategori: 'yazilim', tutar: '500', tekrar: true, adet: '3' }));
    expect(l.map((h) => [h.id.replace(/^h-[0-9a-z]{14}/, 'x'), h.durum, h.vade])).toEqual([
      ['x_t1', 'odendi', '2026-12-26'], ['x_t2', 'bekliyor', '2027-01-26'], ['x_t3', 'bekliyor', '2027-02-26'],
    ]);
    for (const adet of ['', '0', '40', 'on iki', '2.5']) expect(() => oku(yeni('gider', { kategori: 'yazilim', tutar: '500', tekrar: true, adet }))).toThrow(/1 ile 36/);
  });
});

describe('ödendi / ödenecek değişince tarih', () => {
  it('yeni kayıtta yazılan gün kalır; ileri bir gün ödenmiş sayılamaz', () => {
    expect(durumSec(yeni('gider', { gun: '2026-12-20' }), 'bekliyor', { bugun: BUGUN })).toMatchObject({ durum: 'bekliyor', gun: '2026-12-20' });
    expect(durumSec(yeni('gider', { gun: '2027-01-20', durum: 'bekliyor' }), 'odendi', { bugun: BUGUN })).toMatchObject({ durum: 'odendi', gun: BUGUN });
  });

  it('kayıtlı ödemede ödendi günü ile vade birbirine karışmaz', () => {
    const f = hareketFormu(PLAN);
    expect(f).toMatchObject({ tutar: '1.200', gun: '2026-12-09', durum: 'odendi', yontem: 'nakit' });
    const bekleyen = durumSec(f, 'bekliyor', { eski: PLAN, bugun: BUGUN });
    expect(bekleyen.gun).toBe('2026-12-05');
    expect(durumSec(bekleyen, 'odendi', { eski: PLAN, bugun: BUGUN }).gun).toBe('2026-12-09');
    const geciken = { ...PLAN, durum: 'bekliyor', odemeTarihi: '', yontem: '' };
    expect(durumSec(hareketFormu(geciken), 'odendi', { eski: geciken, bugun: BUGUN })).toMatchObject({ gun: BUGUN, yontem: 'havale' });
  });
});

describe('düzenleme', () => {
  const duzenle = (h, ek) => formdanHareketler({ ...hareketFormu(h), ...ek }, { tur: h.tur, eski: h, bugun: BUGUN })[0];

  it('dokunulmayan kayıt aynen kalır', () => {
    expect(duzenle(PLAN, {})).toEqual(PLAN);
  });

  it('planlı ödemenin ödeme günü düzeltilince vadesi yerinde kalır; elle girilen ödenmiş kayıtta ikisi birliktedir', () => {
    expect(duzenle(PLAN, { gun: '2026-12-10' })).toMatchObject({ id: PLAN.id, kaynak: 'plan', vade: '2026-12-05', odemeTarihi: '2026-12-10' });
    const elle = { ...PLAN, id: 'h-1', kaynak: 'elle', vade: '2026-12-09' };
    expect(duzenle(elle, { gun: '2026-12-02' })).toMatchObject({ vade: '2026-12-02', odemeTarihi: '2026-12-02' });
  });

  it('kartı kalmamış müşterinin adı kayıtta durur; müşterisi kaldırılan kayıtta silinir', () => {
    expect(duzenle(PLAN, { tutar: '1.300' })).toMatchObject({ tutar: 130000, musteriId: 'm1', musteriAd: 'Makas' });
    expect(duzenle(PLAN, { musteriId: '' })).toMatchObject({ musteriId: '', musteriAd: '' });
  });
});
