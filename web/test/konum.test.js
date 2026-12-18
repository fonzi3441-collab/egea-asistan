import { describe, expect, it } from 'vitest';
import { haritaLinkiCoz, koordinatCoz, mesafeM } from '../src/lib/konum.js';

describe('koordinatCoz', () => {
  it('nokta ve virgüllü ondalıklar', () => {
    expect(koordinatCoz('38.4662, 27.2192')).toEqual([38.4662, 27.2192]);
    expect(koordinatCoz('38,4662 27,2192')).toEqual([38.4662, 27.2192]);
    expect(koordinatCoz('38.4662;27.2192')).toEqual([38.4662, 27.2192]);
    expect(koordinatCoz('38.4662° N, 27.2192° E')).toEqual([38.4662, 27.2192]);
  });

  it('iki değer de 90 altındaysa sıra değiştirilmez, enlem 90 üstüyse değiştirilir', () => {
    expect(koordinatCoz('27.2192, 38.4662')).toEqual([27.2192, 38.4662]);
    expect(koordinatCoz('120.5, 38.4')).toEqual([38.4, 120.5]);
  });

  it('koordinat değilse null', () => {
    expect(koordinatCoz('abc')).toBeNull();
    expect(koordinatCoz('Kazımdirik')).toBeNull();
    expect(koordinatCoz('38.46')).toBeNull();
    expect(koordinatCoz('')).toBeNull();
    expect(koordinatCoz('95, 200')).toBeNull();
  });
});

describe('haritaLinkiCoz', () => {
  it('!3d…!4d… işaretli yer linki (ad ve yakınlaştırma ile)', () => {
    const r = haritaLinkiCoz(
      'https://www.google.com/maps/place/Ege+Mobilya/@38.4610,27.2080,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d38.4612!4d27.2085',
    );
    expect(r.lat).toBe(38.4612);
    expect(r.lon).toBe(27.2085);
    expect(r.ad).toBe('Ege Mobilya');
    expect(r.yaricap).toBe(300); // 17z çok yakın: alt sınır
  });

  it('@lat,lon,zoom linki: yarıçap zoomdan, 300–5000 m arasında', () => {
    const r = haritaLinkiCoz('https://www.google.com/maps/@38.4662,27.2192,15z');
    expect([r.lat, r.lon]).toEqual([38.4662, 27.2192]);
    expect(r.yaricap).toBeCloseTo(156543.03 * Math.cos((38.4662 * Math.PI) / 180) / 2 ** 15 * 250, 6);
    expect(haritaLinkiCoz('https://www.google.com/maps/@38.4662,27.2192,8z').yaricap).toBe(5000);
    expect(haritaLinkiCoz('https://www.google.com/maps/@38.4662,27.2192,21z').yaricap).toBe(300);
    expect(haritaLinkiCoz('https://maps.google.com/?q=38.4662,27.2192').yaricap).toBe(1000);
  });

  it('kısa link tarayıcıda açılamaz', () => {
    expect(haritaLinkiCoz('https://maps.app.goo.gl/x')).toEqual({ kisaLink: true });
    expect(haritaLinkiCoz('goo.gl/maps/abc')).toEqual({ kisaLink: true });
  });

  it('koordinatsız yer linki yalnız ad verir; link değilse null', () => {
    expect(haritaLinkiCoz('https://www.google.com/maps/place/Kaz%C4%B1mdirik+Mahallesi/')).toEqual({ ad: 'Kazımdirik Mahallesi' });
    expect(haritaLinkiCoz('https://www.google.com/maps/')).toEqual({ hata: expect.stringContaining('koordinat') });
    expect(haritaLinkiCoz('Bornova')).toBeNull();
    expect(haritaLinkiCoz('https://example.com/maps/@38,27,15z')).toBeNull();
  });
});

it('mesafeM', () => {
  expect(mesafeM(38.46, 27.196, 38.46, 27.196)).toBe(0);
  expect(mesafeM(38.46, 27.196, 38.4601, 27.201)).toBeCloseTo(436, -1);
  expect(mesafeM(0, 0, 0, 1)).toBeCloseTo(111195, -2);
});
