import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const yapi = JSON.parse(readFileSync(new URL('../../firebase.json', import.meta.url), 'utf8'));
const UZUN = 'public, max-age=31536000, immutable';
const degerler = (yol) => yapi.hosting.headers.filter((h) => new RegExp(h.regex).test(yol)).flatMap((h) => h.headers.map((x) => x.value));

describe('firebase.json', () => {
  it('başlık kuralları yalnız düzenli ifadeyle yazılır (çakışma ve sıra belirsizliği olmaz)', () => {
    expect(yapi.hosting.headers.every((h) => h.regex && !h.source)).toBe(true);
  });

  it('uygulama kabuğu ve sürüm dosyası önbelleğe alınmaz; paket dosyaları bir yıl değişmez sayılır', () => {
    for (const yol of ['/', '/index.html', '/sw.js', '/veri/surum.json']) expect(degerler(yol), yol).toEqual(['no-cache']);
    for (const yol of ['/assets/index-MhjQpy6e.js', '/veri/2026-12-16.0-abc123/bolgeler.json', '/veri/2026-12-16.0-abc123/ilce/izmir/bornova.json']) {
      expect(degerler(yol), yol).toEqual([UZUN]);
    }
    expect(degerler('/__/firebase/init.json')).toEqual([]);
  });

  it('müşterinin teklif sayfası hep güncel açılır ve arama motorlarına girmez', () => {
    expect(degerler('/teklif.html')).toEqual(['no-cache', 'noindex, nofollow']);
  });

  it('yayın klasörü, kural dosyası ve emülatör portları', () => {
    expect(yapi.hosting.public).toBe('web/dist');
    expect(yapi.firestore.rules).toBe('build/firestore.rules');
    expect(yapi.emulators.firestore.port).toBe(8080);
    expect(yapi.emulators.auth.port).toBe(9099);
  });
});

describe('teklif.html', () => {
  const html = readFileSync(new URL('../teklif.html', import.meta.url), 'utf8');

  it('arama motoruna ve başka sitelere bilgi vermez; uygulamanın adı geçmez', () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain('<meta name="referrer" content="no-referrer" />');
    expect(html).toContain('<title>Teklif</title>');
    expect(html).not.toMatch(/radar/i);
  });
});
