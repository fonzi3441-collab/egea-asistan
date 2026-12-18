#!/usr/bin/env node
// Uygulama simgelerini bağımlılıksız üretir: emaye sokak tabelası gibi lacivert plaka, beyaz iç çerçeve ve ortada
// menüdeki "Tara" simgesinin radarı. Çıktılar web/public/ altına yazılır ve repoya girer:
//   ikon.svg (tarayıcı sekmesi), ikon-192.png ve ikon-512.png (uygulama), ikon-maskable-512.png (Android'in
//   kendi biçimine kestiği simge: tam dolu zemin, radar güvenli dairenin içinde), apple-touch-icon.png (iPhone, 180 px).
// Kullanım: npm run ikon
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const LACIVERT = '#163e7a';
const BEYAZ = '#ffffff';
const MERKEZ = 256;
const DIS = 150;
const IC = 84;
const CIZGI = 24;
const UC = MERKEZ + DIS * Math.SQRT1_2; // tarama çizgisi sağ üste, dış halkaya kadar

/** 512 birimlik tuvalde şekiller; sırayla boyanır. */
function sekiller({ tamZemin, cerceve }) {
  const s = [tamZemin ? { tur: 'kutu', x: 0, y: 0, g: 512, r: 0, renk: LACIVERT } : { tur: 'kutu', x: 16, y: 16, g: 480, r: 96, renk: LACIVERT }];
  if (cerceve) s.push({ tur: 'cerceve', x: 44, y: 44, g: 424, r: 70, k: 12, renk: BEYAZ });
  s.push(
    { tur: 'halka', r: DIS, k: CIZGI, renk: BEYAZ },
    { tur: 'halka', r: IC, k: CIZGI, renk: BEYAZ },
    { tur: 'cizgi', x2: UC, y2: 512 - UC, k: CIZGI, renk: BEYAZ },
    { tur: 'nokta', r: 20, renk: BEYAZ },
  );
  return s;
}

const yuvarla = (n) => Math.round(n * 10) / 10;

function svg(liste) {
  const parca = liste.map((s) => {
    if (s.tur === 'kutu') return `<rect x="${s.x}" y="${s.y}" width="${s.g}" height="${s.g}" rx="${s.r}" fill="${s.renk}"/>`;
    if (s.tur === 'cerceve') {
      return `<rect x="${s.x}" y="${s.y}" width="${s.g}" height="${s.g}" rx="${s.r}" fill="none" stroke="${s.renk}" stroke-width="${s.k}"/>`;
    }
    if (s.tur === 'halka') return `<circle cx="${MERKEZ}" cy="${MERKEZ}" r="${s.r}" fill="none" stroke="${s.renk}" stroke-width="${s.k}"/>`;
    if (s.tur === 'cizgi') {
      return `<path d="M${MERKEZ} ${MERKEZ} ${yuvarla(s.x2)} ${yuvarla(s.y2)}" stroke="${s.renk}" stroke-width="${s.k}" stroke-linecap="round"/>`;
    }
    return `<circle cx="${MERKEZ}" cy="${MERKEZ}" r="${s.r}" fill="${s.renk}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${parca.join('')}</svg>\n`;
}

/** Yuvarlatılmış karenin işaretli uzaklığı (içi negatif). */
function kutuUzakligi(u, v, s) {
  const yarim = s.g / 2;
  const qx = Math.abs(u - (s.x + yarim)) - (yarim - s.r);
  const qy = Math.abs(v - (s.y + yarim)) - (yarim - s.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - s.r;
}

function icinde(s, u, v) {
  if (s.tur === 'kutu') return kutuUzakligi(u, v, s) <= 0;
  if (s.tur === 'cerceve') return Math.abs(kutuUzakligi(u, v, s)) <= s.k / 2;
  const d = Math.hypot(u - MERKEZ, v - MERKEZ);
  if (s.tur === 'halka') return Math.abs(d - s.r) <= s.k / 2;
  if (s.tur === 'nokta') return d <= s.r;
  const ax = s.x2 - MERKEZ;
  const ay = s.y2 - MERKEZ;
  const t = Math.max(0, Math.min(1, ((u - MERKEZ) * ax + (v - MERKEZ) * ay) / (ax * ax + ay * ay)));
  return Math.hypot(u - MERKEZ - t * ax, v - MERKEZ - t * ay) <= s.k / 2;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Şekilleri boyut x boyut RGBA görüntüye çizer; her piksel 4x4 örnekle yumuşatılır. */
function ciz(liste, boyut) {
  const ornek = 4;
  const veri = Buffer.alloc(boyut * boyut * 4);
  const renkler = liste.map((s) => rgb(s.renk));
  for (let y = 0; y < boyut; y++) {
    for (let x = 0; x < boyut; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let j = 0; j < ornek; j++) {
        for (let i = 0; i < ornek; i++) {
          const u = ((x + (i + 0.5) / ornek) * 512) / boyut;
          const v = ((y + (j + 0.5) / ornek) * 512) / boyut;
          let renk = null;
          for (let n = 0; n < liste.length; n++) if (icinde(liste[n], u, v)) renk = renkler[n];
          if (renk) {
            r += renk[0];
            g += renk[1];
            b += renk[2];
            a += 1;
          }
        }
      }
      const o = (y * boyut + x) * 4;
      if (a) {
        veri[o] = Math.round(r / a);
        veri[o + 1] = Math.round(g / a);
        veri[o + 2] = Math.round(b / a);
        veri[o + 3] = Math.round((a / (ornek * ornek)) * 255);
      }
    }
  }
  return veri;
}

const CRC_TABLOSU = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(b) {
  let c = 0xffffffff;
  for (const x of b) c = CRC_TABLOSU[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function parca(tur, icerik) {
  const uzunluk = Buffer.alloc(4);
  uzunluk.writeUInt32BE(icerik.length);
  const govde = Buffer.concat([Buffer.from(tur, 'latin1'), icerik]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(govde));
  return Buffer.concat([uzunluk, govde, crc]);
}

function png(rgba, boyut) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(boyut, 0);
  ihdr.writeUInt32BE(boyut, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 bit, RGBA, sıkıştırma/süzgeç/geçmeli: varsayılan
  const satirlar = Buffer.alloc(boyut * (boyut * 4 + 1));
  for (let y = 0; y < boyut; y++) rgba.copy(satirlar, y * (boyut * 4 + 1) + 1, y * boyut * 4, (y + 1) * boyut * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    parca('IHDR', ihdr),
    parca('IDAT', deflateSync(satirlar, { level: 9 })),
    parca('IEND', Buffer.alloc(0)),
  ]);
}

/** Dosya adı -> içerik (PNG için Buffer, SVG için metin). */
export function ikonlar() {
  const plaka = sekiller({ tamZemin: false, cerceve: true });
  const tam = sekiller({ tamZemin: true, cerceve: false });
  const iphone = sekiller({ tamZemin: true, cerceve: true });
  return new Map([
    ['ikon.svg', svg(plaka)],
    ['ikon-192.png', png(ciz(plaka, 192), 192)],
    ['ikon-512.png', png(ciz(plaka, 512), 512)],
    ['ikon-maskable-512.png', png(ciz(tam, 512), 512)],
    ['apple-touch-icon.png', png(ciz(iphone, 180), 180)],
  ]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hedef = fileURLToPath(new URL('../public/', import.meta.url));
  mkdirSync(hedef, { recursive: true });
  for (const [ad, icerik] of ikonlar()) {
    writeFileSync(resolve(hedef, ad), icerik);
    console.log(`yazıldı: public/${ad}`);
  }
}
