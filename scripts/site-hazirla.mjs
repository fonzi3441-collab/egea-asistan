#!/usr/bin/env node
// Ajansın web sitesini yayına hazırlar: site/ klasörünü build/site'a kopyalar, sayfaya adresini ve formdaki sektör
// listesini (uygulamadakiyle aynı) yazar. Kullanım: node scripts/site-hazirla.mjs --adres https://<site>.web.app
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const kacir = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export function sayfaHazirla(html, adres, sektorler) {
  if (!/^https?:\/\/[a-z0-9.:-]+$/.test(adres)) throw new Error('Sitenin adresini verin (--adres https://ornek.web.app).');
  const secenekler = sektorler.map((s) => `        <option value="${s.id}"${s.id === 'diger' ? ' selected' : ''}>${kacir(s.ad)}</option>`).join('\n');
  return html.replaceAll('__ADRES__', adres).replace('__SEKTORLER__', () => secenekler);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cikti = resolve(KOK, 'build/site');
  const { sektorler } = JSON.parse(readFileSync(resolve(KOK, 'web/src/uretilen/bilgi.json'), 'utf8'));
  const adres = process.argv[process.argv.indexOf('--adres') + 1] ?? '';
  const html = sayfaHazirla(readFileSync(resolve(KOK, 'site/index.html'), 'utf8'), adres, sektorler);
  rmSync(cikti, { recursive: true, force: true });
  cpSync(resolve(KOK, 'site'), cikti, { recursive: true });
  writeFileSync(resolve(cikti, 'index.html'), html);
  console.log(`Site hazır: ${cikti}`);
}
