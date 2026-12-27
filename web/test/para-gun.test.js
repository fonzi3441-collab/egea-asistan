import { describe, expect, it } from 'vitest';
import {
  ayAdi, ayAnahtari, ayEkle, ayGunu, ayinGunu, ayKaydir, ayKisa, gunEkle, gunFarki, gunKisa, gunMetni, gunMi, gunYaz, sureMetni, vadeMetni,
} from '../src/lib/gun.js';
import { kdvAyir, kdvEkle, kurusGiris, kurusMetni, kurusOku, KURUS_SINIRI } from '../src/lib/para.js';
import { takvimDosyasi } from '../src/lib/takvim.js';

describe('para (kuruş)', () => {
  it('Türkçe yazılan tutarları okur', () => {
    const tablo = [
      ['1250', 125000], ['1.250', 125000], ['1.250.000', 125000000], ['1250,50', 125050], ['1.250,5', 125050],
      ['1.250,50 TL', 125050], ['₺ 90', 9000], ['12.5', 1250], ['12.50', 1250], [' 7 900 ', 790000], ['0', 0], [1250, 125000],
    ];
    for (const [yazi, kurus] of tablo) expect(kurusOku(yazi), String(yazi)).toBe(kurus);
  });

  it('anlaşılmayan yazıyı tahmin etmez, null verir', () => {
    for (const yazi of ['', '  ', null, undefined, 'abc', '-5', '1,250', '1.2.3', '12,', ',5', '1.25.000', '10 TL 5', `${KURUS_SINIRI}`]) {
      expect(kurusOku(yazi), String(yazi)).toBeNull();
    }
  });

  it('tutarı Türkçe yazar; kuruş yoksa göstermez', () => {
    expect(kurusMetni(125050)).toBe('1.250,50 TL');
    expect(kurusMetni(125000)).toBe('1.250 TL');
    expect(kurusMetni(123456705)).toBe('1.234.567,05 TL');
    expect(kurusMetni(-5000)).toBe('-50 TL');
    expect(kurusMetni(0)).toBe('0 TL');
    expect(kurusMetni(9900, '')).toBe('99');
    expect(kurusGiris(125050)).toBe('1.250,50');
    expect(kurusGiris(null)).toBe('');
    for (const k of [1, 99, 100, 125050, 123456705]) expect(kurusOku(kurusGiris(k))).toBe(k);
  });

  it('KDV ekler ve ayırır; net + KDV her zaman toplamı verir', () => {
    expect(kdvEkle(100000, 20)).toBe(120000);
    expect(kdvEkle(99999, 0)).toBe(99999);
    expect(kdvAyir(120000, 20)).toEqual({ net: 100000, kdv: 20000 });
    expect(kdvAyir(50000, 0)).toEqual({ net: 50000, kdv: 0 });
    for (const t of [1, 9999, 1666601]) {
      const { net, kdv } = kdvAyir(t, 20);
      expect(net + kdv).toBe(t);
    }
  });
});

describe('gün', () => {
  it('yerel günü yazar ve geçerli günü tanır', () => {
    expect(gunYaz(new Date(2026, 11, 26, 23, 59))).toBe('2026-12-26');
    expect(gunYaz(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
    expect(gunMi('2028-02-29')).toBe(true);
    for (const v of ['2026-02-29', '2026-13-01', '0202-12-26', '26.12.2026', '', null]) expect(gunMi(v), String(v)).toBe(false);
  });

  it('gün ve ay ekler; ayın sonu olmayan gün son güne çekilir', () => {
    expect(gunEkle('2026-12-31', 1)).toBe('2027-01-01');
    expect(gunEkle('2027-03-01', -1)).toBe('2027-02-28');
    expect(ayEkle('2027-01-31', 1)).toBe('2027-02-28');
    expect(ayEkle('2027-01-31', 2)).toBe('2027-03-31');
    expect(ayEkle('2026-12-26', 12)).toBe('2027-12-26');
    expect(ayGunu('2028-02', 31)).toBe('2028-02-29');
    expect(ayGunu('2027-04', 31)).toBe('2027-04-30');
    expect(ayGunu('2027-04', 5)).toBe('2027-04-05');
    expect(gunFarki('2026-12-26', '2027-01-05')).toBe(10);
    expect(gunFarki('2027-03-27', '2027-03-29')).toBe(2); // yaz saati geçişi günü değiştirmez
  });

  it('Türkçe yazar', () => {
    expect(gunMetni('2026-12-26')).toBe('26.12.2026');
    expect(gunMetni('')).toBe('');
    expect(gunKisa('2027-02-05')).toBe('5 Şub');
    expect([1, 2, 3, 4, 6, 9, 10, 20, 26, 30, 31].map(ayinGunu)).toEqual(["1'i", "2'si", "3'ü", "4'ü", "6'sı", "9'u", "10'u", "20'si", "26'sı", "30'u", "31'i"]);
    expect(ayAnahtari('2026-12-26')).toBe('2026-12');
    expect(ayKaydir('2026-12', 1)).toBe('2027-01');
    expect(ayKaydir('2026-01', -1)).toBe('2025-12');
    expect(ayAdi('2026-12')).toBe('Aralık 2026');
    expect(ayKisa('2026-08')).toBe('Ağu');
  });

  it('sözleşme süresini yazar (bitiş günü dahildir)', () => {
    expect(sureMetni('2026-12-26', '2027-12-25')).toBe('12 ay');
    expect(sureMetni('2026-12-26', '2027-12-14')).toBe('11 ay 19 gün');
    expect(sureMetni('2026-12-26', '2026-12-26')).toBe('1 gün');
    expect(sureMetni('2026-12-26', '2026-12-01')).toBe('');
  });

  it('vadeyi bugüne göre söyler', () => {
    const b = '2026-12-26';
    expect(vadeMetni('2026-12-26', b)).toBe('bugün');
    expect(vadeMetni('2026-12-27', b)).toBe('yarın');
    expect(vadeMetni('2027-01-05', b)).toBe('10 gün sonra');
    expect(vadeMetni('2026-12-25', b)).toBe('1 gün gecikti');
    expect(vadeMetni('2026-11-26', b)).toBe('30 gün gecikti');
  });
});

describe('takvim dosyası (.ics)', () => {
  const uzun = `Şükrü'nün Çiçekçisi, Bornova; ${'ödeme günü '.repeat(12)}`;
  const ics = takvimDosyasi(
    [
      { kimlik: 'x_d1_a1', gun: '2027-01-05', baslik: uzun, aciklama: '1.068 TL\nAylık hizmet' },
      { kimlik: 'x_d1_bitis', gun: '2027-12-31', baslik: 'Sözleşme bitiyor', aciklama: '' },
    ],
    { ad: 'Makas ödemeleri', simdi: new Date('2026-12-26T10:00:00Z') },
  );

  it('tüm gün etkinlik ve sabah 9 hatırlatması yazar', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('UID:x_d1_a1@isletme-radari\r\n');
    expect(ics).toContain('DTSTAMP:20261226T100000Z\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270105\r\nDTEND;VALUE=DATE:20270106\r\n');
    expect(ics).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n');
    expect(ics.match(/TRIGGER:PT9H\r\n/g)).toHaveLength(2);
  });

  it('satırlar 75 baytı aşmaz, harf ortasından bölünmez; özel karakterler kaçışlıdır', () => {
    const satirlar = ics.split('\r\n');
    for (const s of satirlar) expect(new TextEncoder().encode(s).length).toBeLessThanOrEqual(75);
    const acik = ics.replace(/\r\n /g, '');
    expect(acik).toContain(`SUMMARY:${uzun.replaceAll(',', '\\,').replaceAll(';', '\\;').trimEnd()}`);
    expect(acik).toContain('DESCRIPTION:1.068 TL\\nAylık hizmet');
    expect(ics).not.toContain('\uFFFD');
    expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });
});
