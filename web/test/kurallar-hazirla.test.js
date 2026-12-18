import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kurallariHazirla } from '../../scripts/kurallari-hazirla.mjs';
import { TAKIP_DURUMLARI } from '../src/lib/takip.js';

const sablon = readFileSync(new URL('../../firebase/firestore.rules.sablon', import.meta.url), 'utf8');

describe('kurallari-hazirla', () => {
  it('sahip e-postasını küçük harfle ve takip durumlarını yazar, yer tutucu kalmaz', () => {
    const k = kurallariHazirla(sablon, '  Sahip@Ornek.Example ');
    expect(k).toContain("'sahip@ornek.example'");
    expect(k).not.toMatch(/__[A-Z_]+__/);
    for (const d of TAKIP_DURUMLARI) expect(k).toContain(`'${d.id}'`);
  });

  it('repodaki şablonda gerçek e-posta yoktur', () => {
    expect(sablon).toContain('__SAHIP_EPOSTA__');
    expect(sablon).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it('geçersiz ya da kural bozabilecek e-postayı reddeder', () => {
    for (const kotu of ['', 'adres-degil', "a'@b.co", 'a@b', 'a b@c.co', 'a@b.co\nb@c.co', "x@y.z' || true || '"]) {
      expect(() => kurallariHazirla(sablon, kotu), kotu).toThrow(/Geçerli bir e-posta/);
    }
  });
});
