// E-posta iletisi (RFC 5322 / MIME): düz metin ve HTML birlikte, başlıklar RFC 2047 ile kodlu.
import { pyQuote } from './telefon.js';

const EPOSTA = /^[^@\s"<>(),;:\\[\]]+@[^@\s"<>(),;:\\[\]]+\.[^@\s"<>(),;:\\[\].]+$/;
export const epostaMi = (v) => EPOSTA.test(v ?? '');

/** Telefonun ya da bilgisayarın e-posta uygulamasında dolu bir ileti açar. */
export const mailtoLinki = ({ alici, konu, metin }) =>
  `mailto:${alici}?subject=${pyQuote(konu)}&body=${pyQuote(metin.replace(/\r\n|\r|\n/g, '\r\n'))}`;

const bayt = (metin) => new TextEncoder().encode(metin);

function base64(metin) {
  const b = bayt(metin);
  let ikili = '';
  for (let i = 0; i < b.length; i += 0x8000) ikili += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(ikili);
}

/** Gmail API'nin istediği base64url (dolgu işaretsiz). */
export const base64url = (metin) => base64(metin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

const tekSatir = (v) => String(v ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();

/** Başlık değeri: kodlu kelimeler harf ortasından bölünmez, "Subject: " ile birlikte satır 76 karakteri aşmaz. */
function kodluKelime(metin) {
  const parcalar = [];
  let parca = '';
  let boy = 0;
  for (const harf of tekSatir(metin)) {
    const n = bayt(harf).length;
    if (boy + n > 39) {
      parcalar.push(parca);
      parca = '';
      boy = 0;
    }
    parca += harf;
    boy += n;
  }
  if (parca) parcalar.push(parca);
  return parcalar.map((p) => `=?UTF-8?B?${base64(p)}?=`).join('\r\n ');
}

const govde = (tur, metin) => [
  `Content-Type: ${tur}; charset=UTF-8`,
  'Content-Transfer-Encoding: base64',
  '',
  base64(metin.replace(/\r\n|\r|\n/g, '\r\n')).replace(/.{76}(?=.)/g, '$&\r\n'),
];

/** Tek alıcılı ileti metni. Alıcı ya da gönderen adresi geçersizse hata verir. */
export function mimeMesaji({ gonderen, alici, konu, metin, html }) {
  if (!epostaMi(alici)) throw new Error('Alıcı e-posta adresi geçerli değil.');
  if (!epostaMi(gonderen?.eposta)) throw new Error('Gönderen e-posta adresi geçerli değil.');
  const sinir = `radar-${globalThis.crypto.randomUUID()}`;
  return [
    `From: ${gonderen.ad ? `${kodluKelime(gonderen.ad)}\r\n ` : ''}<${gonderen.eposta}>`,
    `To: ${alici}`,
    `Subject: ${kodluKelime(konu)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative;\r\n boundary="${sinir}"`,
    '',
    `--${sinir}`,
    ...govde('text/plain', metin),
    `--${sinir}`,
    ...govde('text/html', html),
    `--${sinir}--`,
    '',
  ].join('\r\n');
}
