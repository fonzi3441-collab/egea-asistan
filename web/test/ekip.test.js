import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { ekibiYonetir, hesapCikar, hesapEkle, kisiNesnesi, kisiyeGore, ROLLER, rolOku } from '../src/lib/ekip.js';

const AYAR = ayarBirlestir(VARSAYILAN_AYAR, {
  ajans: { ad: 'Ege Dijital', yetkili: 'Deniz Örnek', unvan: 'Danışman', telefon: '0532 000 00 00', e_posta: 'bilgi@ornek.example' },
});

describe('ekip rolleri', () => {
  it('sahip ve tam yetkili ekibi yönetir, üye yönetmez; bilinmeyen rol üye sayılır', () => {
    expect(['sahip', 'yonetici', 'uye'].map(ekibiYonetir)).toEqual([true, true, false]);
    expect([rolOku('yonetici'), rolOku('sahip'), rolOku('uye'), rolOku('baska'), rolOku(undefined), rolOku('toString')]).toEqual(['yonetici', 'sahip', 'uye', 'uye', 'uye', 'uye']);
    expect(ROLLER.yonetici).toBe('tam yetkili');
  });
});

describe('kişiye göre ayar', () => {
  it('kişinin yazdığı ad ve telefon tekliflerde ajansınkinin yerine geçer; boş bıraktığı yerde ajansınki kalır', () => {
    const a = kisiyeGore(AYAR, { imza: { yetkili: 'Ekin Örnek', unvan: '  ', telefon: '0533 111 11 11', e_posta: '' } }, 'ekin@ornek.example');
    expect(a.ajans).toEqual({ ...AYAR.ajans, yetkili: 'Ekin Örnek', telefon: '0533 111 11 11' });
    expect(a.teklif).toBe(AYAR.teklif);
  });

  it('gönderen hesabı kişinin kendi seçtiğidir; ekip arkadaşının ortak adresi başkasına geçmez', () => {
    const ortak = { ...AYAR, gonderim: { eposta: 'deniz@ornek.example' } };
    expect(kisiyeGore(ortak, null, 'ekin@ornek.example').gonderim).toEqual({ eposta: '', hesaplar: [] });
    const kisi = { gonderen: 'ekin@ornek.example', hesaplar: ['ekin@ornek.example', 'teklif@ornek.example'] };
    expect(kisiyeGore(ortak, kisi, 'ekin@ornek.example').gonderim).toEqual({ eposta: 'ekin@ornek.example', hesaplar: ['ekin@ornek.example', 'teklif@ornek.example'] });
  });

  it('önceki sürümde kendi hesabını seçmiş kişi yeniden seçmek zorunda kalmaz; kendisi çıkardıysa geri gelmez', () => {
    const ortak = { ...AYAR, gonderim: { eposta: 'deniz@ornek.example' } };
    expect(kisiyeGore(ortak, null, 'deniz@ornek.example').gonderim).toEqual({ eposta: 'deniz@ornek.example', hesaplar: ['deniz@ornek.example'] });
    expect(kisiyeGore(ortak, { imza: { yetkili: 'D' } }, 'deniz@ornek.example').gonderim.eposta).toBe('deniz@ornek.example');
    expect(kisiyeGore(ortak, { gonderen: '', hesaplar: [] }, 'deniz@ornek.example').gonderim).toEqual({ eposta: '', hesaplar: [] });
  });

  it('seçilen hesap gönderen olur ve listenin başına geçer; en çok sekiz hesap tutulur', () => {
    const bir = hesapEkle({ eposta: '', hesaplar: [] }, ' A@Ornek.Example ');
    expect(bir).toEqual({ gonderen: 'a@ornek.example', hesaplar: ['a@ornek.example'] });
    const iki = hesapEkle({ eposta: 'a@ornek.example', hesaplar: ['a@ornek.example'] }, 'b@ornek.example');
    expect(iki).toEqual({ gonderen: 'b@ornek.example', hesaplar: ['b@ornek.example', 'a@ornek.example'] });
    expect(hesapEkle({ eposta: 'b@ornek.example', hesaplar: iki.hesaplar }, 'a@ornek.example').hesaplar).toEqual(['a@ornek.example', 'b@ornek.example']);
    const cok = Array.from({ length: 8 }, (_, i) => `h${i}@ornek.example`);
    expect(hesapEkle({ eposta: cok[0], hesaplar: cok }, 'yeni@ornek.example').hesaplar).toEqual(['yeni@ornek.example', ...cok.slice(0, 7)]);
  });

  it('listeden çıkarılan hesap gönderen idiyse sıradaki hesap kullanılır, kalmadıysa yeniden sorulur', () => {
    const g = { eposta: 'a@ornek.example', hesaplar: ['a@ornek.example', 'b@ornek.example'] };
    expect(hesapCikar(g, 'a@ornek.example')).toEqual({ gonderen: 'b@ornek.example', hesaplar: ['b@ornek.example'] });
    expect(hesapCikar(g, 'b@ornek.example')).toEqual({ gonderen: 'a@ornek.example', hesaplar: ['a@ornek.example'] });
    expect(hesapCikar({ eposta: 'a@ornek.example', hesaplar: ['a@ornek.example'] }, 'a@ornek.example')).toEqual({ gonderen: '', hesaplar: [] });
  });

  it('kayıt yokken ve eksikken de tam biçim döner', () => {
    expect(kisiNesnesi(null)).toEqual({ gonderen: null, hesaplar: [], imza: { yetkili: '', unvan: '', telefon: '', e_posta: '' } });
    expect(kisiNesnesi({ gonderen: 'a@ornek.example', imza: { yetkili: 'Ekin', fazla: 'x' }, guncelleme: 1 })).toEqual({
      gonderen: 'a@ornek.example', hesaplar: [], imza: { yetkili: 'Ekin', unvan: '', telefon: '', e_posta: '' },
    });
  });
});
