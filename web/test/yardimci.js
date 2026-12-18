// Testler için: web/test/fikstur klasöründen okuyan sahte fetch ve veri kaynağı.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { veriKaynagi } from '../src/lib/veri.js';

const FIKSTUR = join(dirname(fileURLToPath(import.meta.url)), 'fikstur');

export function sahteFetch() {
  const istekler = [];
  const fetch = async (url) => {
    istekler.push(url);
    const yol = join(FIKSTUR, String(url).replace(/^\/veri\//, ''));
    try {
      const metin = await readFile(yol, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(metin) };
    } catch {
      return { ok: false, status: 404, json: async () => ({}) };
    }
  };
  return { fetch, istekler };
}

export function fiksturKaynagi() {
  const s = sahteFetch();
  return { kaynak: veriKaynagi('/veri', { fetch: s.fetch }), istekler: s.istekler };
}

export async function fiksturBolgeleri() {
  const dosya = join(FIKSTUR, '2026-12-16.0-abc123', 'bolgeler.json');
  return JSON.parse(await readFile(dosya, 'utf8'));
}
