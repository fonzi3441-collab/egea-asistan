// Ödeme günlerini ve sözleşme bitişini telefonun ya da bilgisayarın takvimine taşıyan .ics dosyası (RFC 5545).
// Kimlikler sabittir: dosya yeniden eklenince çoğu takvim aynı kaydı günceller, ikincisini açmaz.
import { gunEkle } from './gun.js';

const kacis = (m) =>
  String(m ?? '')
    .trim()
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/** Satırı en fazla 75 baytlık parçalara böler (devam satırı boşlukla başlar); harf ortasından bölmez. */
function katla(satir) {
  const kodla = new TextEncoder();
  const parcalar = [''];
  let bayt = 0;
  for (const harf of satir) {
    const n = kodla.encode(harf).length;
    if (bayt + n > 75) {
      parcalar.push(' ');
      bayt = 1;
    }
    parcalar[parcalar.length - 1] += harf;
    bayt += n;
  }
  return parcalar.join('\r\n');
}

/** olaylar: [{kimlik, gun, baslik, aciklama}]. Her biri tüm gün etkinliktir, o gün saat 9'da hatırlatır. */
export function takvimDosyasi(olaylar, { ad = 'Ödemeler', simdi = new Date() } = {}) {
  const damga = simdi.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const sade = (gun) => gun.replaceAll('-', '');
  const satirlar = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Isletme Radari//Odeme takvimi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${kacis(ad)}`,
    ...olaylar.flatMap((o) => [
      'BEGIN:VEVENT',
      `UID:${o.kimlik}@isletme-radari`,
      `DTSTAMP:${damga}`,
      `DTSTART;VALUE=DATE:${sade(o.gun)}`,
      `DTEND;VALUE=DATE:${sade(gunEkle(o.gun, 1))}`,
      `SUMMARY:${kacis(o.baslik)}`,
      ...(o.aciklama ? [`DESCRIPTION:${kacis(o.aciklama)}`] : []),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${kacis(o.baslik)}`,
      'TRIGGER:PT9H',
      'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return satirlar.map((s) => `${katla(s)}\r\n`).join('');
}
