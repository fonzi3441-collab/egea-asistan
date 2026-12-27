import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { basvuruGonder, formuDenetle, yeniKimlik } from '../../site/basvuru.js';
import { sayfaHazirla } from '../../scripts/site-hazirla.mjs';
import { sektorler } from '../src/lib/sektor.js';

const oku = (ad) => readFileSync(new URL(`../../site/${ad}`, import.meta.url), 'utf8');
const html = oku('index.html');
const css = oku('stil.css');
const js = oku('sayfa.js');

describe('ajans web sitesi', () => {
  it('yayın sayfasında yer tutucu kalmaz; formda uygulamadaki bütün sektörler vardır', () => {
    const s = sayfaHazirla(html, 'https://ornek.web.app', sektorler);
    expect(s).not.toMatch(/__[A-Z]+__/);
    expect(s).toContain('<meta property="og:image" content="https://ornek.web.app/assets/paylasim.jpg">');
    expect([...s.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1])).toEqual(sektorler.map((x) => x.id));
    expect(() => sayfaHazirla(html, '', sektorler)).toThrow('adresini');
  });

  it('tabela denemesindeki işler uygulamanın sektörleridir ve her birinin içeriği vardır', () => {
    for (const [, id] of html.matchAll(/name="is" value="([^"]+)"/g)) {
      expect(sektorler.some((s) => s.id === id), id).toBe(true);
      expect(js, id).toContain(`  ${id}: {`);
    }
  });

  it('filmin inmediği ekranlar CSS ve JS tarafında aynıdır', () => {
    const jsKapi = [...js.slice(js.indexOf('const KAPILAR'), js.indexOf('.map((q) => matchMedia')).matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const cssKapi = css.match(/@media (.+)\{\n {2}\.sahne\{display:none\}/)[1].split(', ');
    expect(jsKapi).toHaveLength(5);
    expect(cssKapi).toEqual(jsKapi);
  });

  it('sayfanın istediği her dosya vardır; metinde uzun çizgi yoktur', () => {
    for (const [, yol] of (html + css + js).matchAll(/["'(](assets\/[a-z0-9-]+\.[a-z0-9]+)/g)) expect(existsSync(new URL(`../../site/${yol}`, import.meta.url)), yol).toBe(true);
    expect(html + js).not.toMatch(/[\u2013\u2014]/);
  });

  it('form eksikleri söyler, fazlasını kırpar', () => {
    const tam = { isletme: ' Gül Çiçek ', ad: 'Ayşe', telefon: '0532 000 00 00', sektor: 'cicek_hediye', yer: '', not: 'x'.repeat(2000), web: '' };
    expect(formuDenetle({ ...tam, isletme: ' ' }).alan).toBe('isletme');
    expect(formuDenetle({ ...tam, ad: '' }).alan).toBe('ad');
    expect(formuDenetle({ ...tam, telefon: '12345' }).alan).toBe('telefon');
    const { deger } = formuDenetle(tam);
    expect(deger).toEqual({ isletme: 'Gül Çiçek', ad: 'Ayşe', telefon: '0532 000 00 00', sektor: 'cicek_hediye', yer: '', not: 'x'.repeat(1000) });
    expect(yeniKimlik()).toMatch(/^elle-[0-9a-z]{22}$/);
  });

  it('gün sunucunun saatinden alınır; sunucu reddederse hata verir', async () => {
    const init = () => new Response('{"projectId":"p","apiKey":"a"}', { headers: { date: 'Fri, 02 Jan 1970 10:00:00 GMT' } });
    const getir = vi.fn().mockImplementationOnce(async () => init()).mockImplementationOnce(async () => new Response('{}'));
    await basvuruGonder({ ad: 'A' }, { getir });
    expect(getir.mock.calls[1][0]).toBe('https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents:commit?key=a');
    expect(JSON.parse(getir.mock.calls[1][1].body).writes[1].update.name).toMatch(/basvuruGunleri\/1$/);
    const kotu = vi.fn().mockImplementationOnce(async () => init()).mockImplementationOnce(async () => new Response('{}', { status: 403 }));
    await expect(basvuruGonder({ ad: 'A' }, { getir: kotu })).rejects.toThrow('403');
  });
});
