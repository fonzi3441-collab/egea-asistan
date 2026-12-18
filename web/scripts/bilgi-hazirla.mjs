// veri/sektorler.yaml + veri/kurallar.yaml -> src/uretilen/bilgi.json (web uygulamasının sektör bilgisi).
// Python tarafı YAML'ı PyYAML (YAML 1.1) ile okur; aynı sonucu vermesi için YAML 1.1 şeması kullanılır.
// tests/test_parite.py bu çıktının Python'un okuduğuyla birebir aynı olduğunu denetler.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, YAML11_SCHEMA } from 'js-yaml';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERI = resolve(WEB, '..', 'veri');
const WEB_DISI = new Set(['eslesme', 'google_sorgulari']); // yalnızca sınıflandırmada kullanılır

const oku = (ad) => load(readFileSync(resolve(VERI, ad), 'utf8'), { schema: YAML11_SCHEMA });
const sektorler = oku('sektorler.yaml').sektorler.map((s) =>
  Object.fromEntries(Object.entries(s).filter(([k]) => !WEB_DISI.has(k))),
);
if (!sektorler.some((s) => s.id === 'diger')) throw new Error("sektorler.yaml içinde 'diger' sektörü olmalı");
const bilgi = { sektorler, genel_cozumler: oku('kurallar.yaml').genel_cozumler || [] };

const hedef = resolve(process.argv[2] || resolve(WEB, 'src', 'uretilen', 'bilgi.json'));
mkdirSync(dirname(hedef), { recursive: true });
writeFileSync(hedef, JSON.stringify(bilgi) + '\n');
console.log(`bilgi.json: ${sektorler.length} sektör -> ${hedef}`);
