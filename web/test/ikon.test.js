import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ikonlar } from '../scripts/ikon-uret.mjs';

const PUBLIC = new URL('../public/', import.meta.url);

function pngBoyutu(b) {
  expect(b.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  expect(b.subarray(12, 16).toString('latin1')).toBe('IHDR');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('uygulama simgeleri', () => {
  const uretilen = ikonlar();

  it('beklenen dosyalar ve boyutlar', () => {
    expect([...uretilen.keys()].sort()).toEqual(['apple-touch-icon.png', 'ikon-192.png', 'ikon-512.png', 'ikon-maskable-512.png', 'ikon.svg']);
    expect(pngBoyutu(uretilen.get('ikon-192.png'))).toEqual([192, 192]);
    expect(pngBoyutu(uretilen.get('ikon-512.png'))).toEqual([512, 512]);
    expect(pngBoyutu(uretilen.get('ikon-maskable-512.png'))).toEqual([512, 512]);
    expect(pngBoyutu(uretilen.get('apple-touch-icon.png'))).toEqual([180, 180]);
    expect(String(uretilen.get('ikon.svg'))).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 512 512">/);
  });

  it('public/ klasöründeki dosyalar betiğin çıktısıyla aynı (npm run ikon)', () => {
    for (const [ad, icerik] of uretilen) {
      expect(readFileSync(new URL(ad, PUBLIC)).equals(Buffer.from(icerik)), ad).toBe(true);
    }
  });
});
