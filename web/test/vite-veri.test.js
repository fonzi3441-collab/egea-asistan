import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { veriDosyasi } from '../vite-veri.js';

const taban = mkdtempSync(join(tmpdir(), 'veri-'));
const kok = join(taban, 'veri');
mkdirSync(join(kok, 'paket', 'ilce', 'izmir'), { recursive: true });
writeFileSync(join(kok, 'surum.json'), '{}');
writeFileSync(join(kok, 'paket', 'ilce', 'izmir', 'bornova.json'), '{}');
writeFileSync(join(taban, 'gizli.txt'), 'x');

describe('veriDosyasi (geliştirme sunucusu /veri/)', () => {
  it('klasördeki dosyayı bulur, sorgu dizgesini yok sayar', () => {
    expect(veriDosyasi(kok, '/surum.json?x=1')).toBe(join(kok, 'surum.json'));
    expect(veriDosyasi(kok, '/paket/ilce/izmir/bornova.json')).toBe(join(kok, 'paket', 'ilce', 'izmir', 'bornova.json'));
  });

  it('klasör, olmayan dosya ve klasör dışı yollar için null', () => {
    expect(veriDosyasi(kok, '/paket/ilce')).toBeNull();
    expect(veriDosyasi(kok, '/yok.json')).toBeNull();
    expect(veriDosyasi(kok, '/../gizli.txt')).toBeNull();
    expect(veriDosyasi(kok, '/%2e%2e/gizli.txt')).toBeNull();
    expect(veriDosyasi(kok, '/paket/..%2f..%2fgizli.txt')).toBeNull();
    expect(veriDosyasi(kok, '/%E0%A4%A')).toBeNull();
  });
});
