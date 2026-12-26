import { beforeAll, describe, expect, it } from 'vitest';
import { BolgeDizini } from '../src/lib/bolgeler.js';
import { fiksturBolgeleri } from './yardimci.js';

let dizin;
beforeAll(async () => {
  dizin = new BolgeDizini(await fiksturBolgeleri());
});

describe('BolgeDizini.ara', () => {
  it('ara: Türkçe harf duyarsız', () => {
    for (const metin of ['IZMIR', 'izmir', 'İzmir', 'İZMİR']) {
      const [ilk] = dizin.ara(metin);
      expect(ilk, metin).toMatchObject({ tur: 'il', il: 'İzmir', ilKod: 'izmir', etiket: 'İzmir' });
    }
    for (const metin of ['kazimdirik', 'Kazımdirik Mahallesi', 'KAZIMDİRİK mah.']) {
      const [ilk] = dizin.ara(metin);
      expect(ilk, metin).toMatchObject({
        tur: 'mahalle', mahalle: 'Kazımdirik', ilce: 'Bornova', il: 'İzmir', ilceKod: 'izmir/bornova', mIndeks: 2,
        hedef: 2, etiket: 'Kazımdirik — Bornova, İzmir',
      });
    }
  });

  it('ara: aynı ad farklı ilçeler', () => {
    const cumhuriyet = dizin.ara('cumhuriyet').filter((o) => o.tur === 'mahalle');
    expect(cumhuriyet.map((o) => o.etiket).sort()).toEqual(['Cumhuriyet — Bornova, İzmir', 'Cumhuriyet — Konak, İzmir']);
    expect(dizin.ara('cumhuriyet bornova')[0]).toMatchObject({ ilceKod: 'izmir/bornova', mIndeks: 0 });
    expect(dizin.ara('cumhuriyet, konak')[0]).toMatchObject({ ilceKod: 'izmir/konak', mIndeks: 1 });
    expect(dizin.ara('konak cumhuriyet')[0]).toMatchObject({ tur: 'mahalle', ilceKod: 'izmir/konak' });
  });

  it('mahalleIndeksi: ad ile sıra bulunur (veri yenilenince eski tarama doğru mahalleye bağlanır)', () => {
    expect(dizin.mahalleIndeksi('izmir/bornova', 'Kazımdirik')).toBe(2);
    expect(dizin.mahalleIndeksi('izmir/konak', 'Cumhuriyet')).toBe(1);
    expect(dizin.mahalleIndeksi('izmir/bornova', 'Olmayan')).toBe(-1);
    expect(dizin.mahalleIndeksi('olmayan/ilce', 'Kazımdirik')).toBe(-1);
  });

  it('ilceKodu: il ve ilçe adıyla kod bulunur (takip özetinde yalnız adlar durur)', () => {
    expect(dizin.ilceKodu('İzmir', 'Bornova')).toBe('izmir/bornova');
    expect(dizin.ilceKodu('Ankara', 'Bornova')).toBe('');
    expect(dizin.ilceKodu(undefined, undefined)).toBe('');
  });

  it('önek ve içerme eşleşmeleri, ilçe önerisi', () => {
    expect(dizin.ara('born')[0]).toMatchObject({ tur: 'ilce', ilce: 'Bornova', ilceKod: 'izmir/bornova', etiket: 'Bornova — İzmir', hedef: 6 });
    expect(dizin.ara('dirik')[0]).toMatchObject({ mahalle: 'Kazımdirik' });
    expect(dizin.ara('x')).toEqual([]);
    expect(dizin.ara('   ')).toEqual([]);
    expect(dizin.ara('olmayan yer')).toEqual([]);
    expect(dizin.ara('cumhuriyet', 1)).toHaveLength(1);
  });

  it('il, ilçe ve kutu sorguları', () => {
    expect(dizin.ilIlceleri('izmir').map((i) => i.kod)).toEqual(['izmir/bornova', 'izmir/konak']);
    expect(dizin.ilce('izmir/konak')).toMatchObject({ ad: 'Konak', il: 'İzmir', hedef: 4, haric: 0 });
    expect(dizin.kutudakiIlceler([27.25, 38.465, 27.27, 38.48]).map((i) => i.kod)).toEqual(['izmir/bornova']);
    expect(dizin.mahalleAdi('izmir/bornova', 2)).toBe('Kazımdirik');
  });
});
