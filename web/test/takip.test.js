import { describe, expect, it } from 'vitest';
import { TAKIP_DURUMLARI, takipBolumu } from '../src/lib/takip.js';

describe('takip bölümleri', () => {
  it('olumlu ve kazanılan kendi bölümüne gider, kalan durumlar Takip ekranındadır', () => {
    expect(Object.fromEntries(TAKIP_DURUMLARI.map((d) => [d.id, takipBolumu(d.id)]))).toEqual({
      yeni: 'takip', arandi: 'takip', mesaj: 'takip', gorusuldu: 'takip', teklif: 'takip', olumlu: 'olumlu', kazanildi: 'kazanilan', olumsuz: 'takip',
    });
    expect(takipBolumu(undefined)).toBe('takip');
  });
});
