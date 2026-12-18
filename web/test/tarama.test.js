import { beforeAll, describe, expect, it } from 'vitest';
import { BolgeDizini } from '../src/lib/bolgeler.js';
import { tara, taramaPlani } from '../src/lib/tarama.js';
import { veriKaynagi } from '../src/lib/veri.js';
import { fiksturBolgeleri, fiksturKaynagi, sahteFetch } from './yardimci.js';

const idler = (s) => s.kayitlar.map((k) => k.ad);

describe('veriKaynagi', () => {
  it('ilçe dosyasını nesnelere çevirir, ilçe/il/mahalle/kod doldurur', async () => {
    const { kaynak, istekler } = fiksturKaynagi();
    const d = await kaynak.ilce('izmir/bornova');
    expect(istekler).toEqual(['/veri/surum.json', '/veri/2026-12-16.0-abc123/ilce/izmir/bornova.json']);
    expect(d).toMatchObject({ kod: 'izmir/bornova', ilce: 'Bornova', il: 'İzmir', mahalleler: ['Cumhuriyet', 'Erzene', 'Kazımdirik'] });
    const makas = d.kayitlar.find((k) => k.ad === 'Makas Erkek Kuaförü');
    expect(makas).toMatchObject({ s: 'berber', m: 2, mahalle: 'Kazımdirik', ilce: 'Bornova', il: 'İzmir', kod: 'izmir/bornova', site: null, t: ['+905321112233'] });
    expect(makas.id).toHaveLength(16);
    expect(d.haric[0]).toMatchObject({ ad: 'Migros', mahalle: 'Kazımdirik', h: expect.stringContaining('Zincir') });
    await kaynak.ilce('izmir/bornova');
    expect(istekler).toHaveLength(2); // önbellekten
  });

  it('bellekte en fazla kayitButcesi kadar kayıt tutulur (son kullanılan hep kalır)', async () => {
    const s = sahteFetch();
    const kaynak = veriKaynagi('/veri', { fetch: s.fetch, kayitButcesi: 8 });
    await kaynak.ilce('izmir/bornova'); // 7 kayıt
    await kaynak.ilce('izmir/konak'); // 4 kayıt: toplam 11 > 8, Bornova çıkar
    await kaynak.ilce('izmir/konak');
    await kaynak.ilce('izmir/bornova');
    expect(s.istekler.filter((u) => u.includes('/ilce/'))).toEqual([
      '/veri/2026-12-16.0-abc123/ilce/izmir/bornova.json',
      '/veri/2026-12-16.0-abc123/ilce/izmir/konak.json',
      '/veri/2026-12-16.0-abc123/ilce/izmir/bornova.json',
    ]);
  });

  it('yayınlanmamış veri anlaşılır hata verir', async () => {
    const { kaynak } = fiksturKaynagi();
    const hata = await kaynak.ilce('izmir/yok').catch((e) => e);
    expect(hata.message).toMatch(/indirilemedi.*HTTP 404/);
    expect(hata.yenile).toBeFalsy();
  });

  it('uygulama açıkken yeni veri yayımlanırsa eski paketle yeni dosyalar karıştırılmaz, yenilemesi istenir', async () => {
    const s = sahteFetch();
    const ESKI = '2026-12-16.0-abc123';
    let yayinda = ESKI;
    const fetch = async (url, secenek) => {
      if (String(url) === '/veri/surum.json') {
        s.istekler.push(url);
        return { ok: true, status: 200, json: async () => ({ paket: yayinda, overture: '2027-01-14.0', tarih: '2027-01-15T00:00:00Z' }) };
      }
      if (String(url).includes(`/${ESKI}/`) && yayinda !== ESKI) {
        s.istekler.push(url);
        return { ok: false, status: 404, json: async () => ({}) }; // Hosting eski paketi kaldırdı
      }
      return s.fetch(url, secenek);
    };
    const kaynak = veriKaynagi('/veri', { fetch });
    await kaynak.bolgeler();
    yayinda = '2027-01-14.0-def456';
    const hata = await kaynak.ilce('izmir/bornova').catch((e) => e);
    expect(hata.yenile).toBe(true);
    expect(hata.message).toMatch(/yeni veri yayımlandı/);
    expect(s.istekler.filter((u) => u === '/veri/surum.json')).toHaveLength(2);
    expect(s.istekler.some((u) => u.includes('2027-01-14.0-def456'))).toBe(false);
  });
});

describe('tarama', () => {
  let dizin;
  beforeAll(async () => {
    dizin = new BolgeDizini(await fiksturBolgeleri());
  });

  it('taramaPlani: il onay ister', () => {
    const il = taramaPlani({ tur: 'il', ilKod: 'izmir' }, dizin);
    expect(il).toEqual({ ilceKodlari: ['izmir/bornova', 'izmir/konak'], tahminiBayt: 1229 + 912, tahminiHedef: 10, onayGerekir: true, sektorGerekir: false });
    expect(taramaPlani({ tur: 'ilce', ilceKod: 'izmir/konak' }, dizin)).toEqual({ ilceKodlari: ['izmir/konak'], tahminiBayt: 912, tahminiHedef: 4, onayGerekir: false, sektorGerekir: false });
    expect(taramaPlani({ tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 2 }, dizin).onayGerekir).toBe(false);
    expect(taramaPlani({ tur: 'nokta', lat: 38.46, lon: 27.196, yaricap: 1500 }, dizin).ilceKodlari).toEqual(['izmir/bornova', 'izmir/konak']);
  });

  it('taramaPlani: 100 binden fazla işletmeli il için sektör seçmek gerekir', async () => {
    const buyuk = new BolgeDizini({
      paket: 'P', tarih: 'T',
      iller: [['istanbul', 'İstanbul', [28, 40, 30, 42]]],
      ilceler: [['istanbul/fatih', 'Fatih', 'istanbul', [28.9, 41, 29, 41.1], 150000, 0, 50e6]],
      mahalleler: {},
    });
    expect(taramaPlani({ tur: 'il', ilKod: 'istanbul' }, buyuk)).toMatchObject({ onayGerekir: true, sektorGerekir: true });
    expect(taramaPlani({ tur: 'ilce', ilceKod: 'istanbul/fatih' }, buyuk).sektorGerekir).toBe(false);
    expect(taramaPlani({ tur: 'il', ilKod: 'izmir' }, dizin).sektorGerekir).toBe(false);
    const kaynak = { bolgeler: async () => buyuk, ilce: async () => { throw new Error('indirilmemeli'); } };
    await expect(tara({ tur: 'il', ilKod: 'istanbul' }, { kaynak })).rejects.toThrow(/\(150\.000 işletme\)\. En az bir sektör seçin/);
  });

  it('tara: mahalle', async () => {
    const { kaynak } = fiksturKaynagi();
    const ilerleme = [];
    const s = await tara({ tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 2 }, { kaynak, ilerleme: (a, b) => ilerleme.push([a, b]) });
    expect(idler(s)).toEqual(['Lezzet Kebap', 'Makas Erkek Kuaförü']);
    expect(s.kayitlar.every((k) => k.mahalle === 'Kazımdirik')).toBe(true);
    expect(s.haric.map((h) => h.ad)).toEqual(['Migros']);
    expect(s.ozet).toEqual({ hedef: 2, webYok: 2, webVar: 0, sicak: 2, ilik: 0, soguk: 0, mobil: 1, eposta: 1, haric: 1 });
    expect(s.etiket).toBe('Kazımdirik — Bornova, İzmir');
    expect(s.paket).toBe('2026-12-16.0-abc123');
    expect(s.veriTarihi).toBe('2026-12-17T00:00:00Z');
    expect(ilerleme).toEqual([[0, 1], [1, 1]]);
  });

  it('tara: ilçe, puan azalan sırada', async () => {
    const { kaynak } = fiksturKaynagi();
    const s = await tara({ tur: 'ilce', ilceKod: 'izmir/bornova' }, { kaynak });
    expect(s.kayitlar.map((k) => k.p)).toEqual([...s.kayitlar.map((k) => k.p)].sort((a, b) => b - a));
    expect(s.ozet).toMatchObject({ hedef: 6, webVar: 1, webYok: 5, soguk: 1, haric: 1 });
    expect(s.etiket).toBe('Bornova — İzmir');
  });

  it('tara: sektör süzgeci', async () => {
    const { kaynak } = fiksturKaynagi();
    const s = await tara({ tur: 'il', ilKod: 'izmir' }, { kaynak, sektorler: ['berber', 'restoran'] });
    expect(s.kayitlar.every((k) => ['berber', 'restoran'].includes(k.s))).toBe(true);
    expect(idler(s).sort()).toEqual(['Lezzet Kebap', 'Liman Lokantası', 'Makas Erkek Kuaförü', 'Sınır Berberi']);
    expect(s.haric).toEqual([]); // Migros market: süzgeç dışı
  });

  it('tara: nokta iki ilçeyi kapsar', async () => {
    const { kaynak, istekler } = fiksturKaynagi();
    const s = await tara({ tur: 'nokta', lat: 38.46, lon: 27.196, yaricap: 1500 }, { kaynak });
    expect(istekler.filter((u) => u.includes('/ilce/'))).toHaveLength(2);
    expect(idler(s).filter((a) => a === 'Sınır Berberi')).toHaveLength(1);
    expect(idler(s).sort()).toEqual(['Alsancak Cafe', 'Cumhuriyet Fırını', 'Ege Mobilya', 'Konak Kuaför Salonu', 'Lezzet Kebap', 'Makas Erkek Kuaförü', 'Sınır Berberi']);
    expect(idler(s)).not.toContain('Uzak Terzi');
    expect(idler(s)).not.toContain('Liman Lokantası');
    expect(s.etiket).toBe('Seçilen nokta (1,5 km çevresi)');
  });
});
