import { describe, expect, it } from 'vitest';
import { bulunmaEki, indirmeBoyutu, sayi, tarihMetni, tarihSaatMetni, veriYasiMetni } from '../src/lib/bicim.js';

describe('biçim', () => {
  it('sayılar Türkçe biçimde', () => {
    expect(sayi(272256)).toBe('272.256');
    expect(sayi(0)).toBe('0');
  });

  it('indirme boyutu sıkıştırma tahminiyle (ham boyutun ~3,5\'te biri)', () => {
    expect(indirmeBoyutu(29e6)).toBe('yaklaşık 8,3 MB');
    expect(indirmeBoyutu(93.7e6)).toBe('yaklaşık 26,8 MB');
    expect(indirmeBoyutu(1229)).toBe("1 MB'tan az");
  });

  it('bulunma eki sayının okunuşuna uyar', () => {
    expect([2026, 2027, 2023, 2030, 2040, 2050, 2100, 2000].map(bulunmaEki)).toEqual(['da', 'de', 'te', 'da', 'ta', 'de', 'de', 'de']);
  });

  it('veri yaşı satırı', () => {
    expect(veriYasiMetni({ overture: '2026-12-16.0', tarih: '2026-12-17T09:00:00Z' })).toBe("Veri: Overture 2026-12-16 · 17.12.2026'da hazırlandı");
    expect(veriYasiMetni({ overture: '2027-01-21.0', tarih: '2027-01-22T09:00:00Z' })).toBe("Veri: Overture 2027-01-21 · 22.01.2027'de hazırlandı");
    expect(veriYasiMetni(null)).toBe('');
  });

  it('tarih ve saat', () => {
    expect(tarihSaatMetni(new Date(2026, 11, 18, 14, 5))).toBe('18.12.2026 14:05');
    expect(tarihMetni(new Date(2026, 0, 2))).toBe('02.01.2026');
    expect(tarihMetni(null)).toBe('');
    expect(tarihSaatMetni(undefined)).toBe('');
  });
});
