#!/usr/bin/env node
// Firestore kurallarını şablondan üretir: sahip e-postası (GitHub secret SAHIP_EPOSTA) ve uygulamadaki takip
// durumları yer tutuculara yazılır. Böylece repoda e-posta durmaz, durum listesi tek yerden (takip.js) gelir.
// Kullanım: node scripts/kurallari-hazirla.mjs --eposta <e-posta> [--cikti build/firestore.rules]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAKIP_DURUMLARI } from '../web/src/lib/takip.js';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Kural dosyasında tırnak içinde durur: tırnak, ters bölü ve boşluk gibi karakterler kabul edilmez.
const EPOSTA = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function kurallariHazirla(sablon, eposta) {
  const e = String(eposta ?? '')
    .trim()
    .toLowerCase();
  if (!EPOSTA.test(e)) throw new Error('Geçerli bir e-posta adresi verin (SAHIP_EPOSTA).');
  const durumlar = TAKIP_DURUMLARI.map((d) => `'${d.id}'`).join(', ');
  return sablon.replaceAll('__SAHIP_EPOSTA__', e).replaceAll('__TAKIP_DURUMLARI__', durumlar);
}

function arguman(ad) {
  const i = process.argv.indexOf(ad);
  return i > 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cikti = resolve(arguman('--cikti') ?? resolve(KOK, 'build/firestore.rules'));
  try {
    const kurallar = kurallariHazirla(readFileSync(resolve(KOK, 'firebase/firestore.rules.sablon'), 'utf8'), arguman('--eposta'));
    mkdirSync(dirname(cikti), { recursive: true });
    writeFileSync(cikti, kurallar);
    console.log(`Kurallar yazıldı: ${cikti}`);
  } catch (h) {
    console.error(h.message);
    process.exit(1);
  }
}
