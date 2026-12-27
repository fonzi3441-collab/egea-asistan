import { describe, expect, it, vi } from 'vitest';
import { gmailGonderici } from '../src/depo/gmail.js';

const ILETI = { gonderen: { ad: 'Ege Dijital', eposta: 'ajans@ornek.example' }, alici: 'makas@ornek.example', konu: 'Teklif', metin: 'Merhaba', html: '<p>Merhaba</p>' };
const json = (status, govde) => ({ ok: status < 400, status, json: async () => govde });
const googleHatasi = (status, reason, ek = {}) => json(status, { error: { code: status, message: `google: ${reason}`, errors: [{ reason }], ...ek } });

function kur({ yanit = json(200, { id: 'ileti-1' }), pencere = async () => ({ eposta: 'Ajans@Ornek.Example', jeton: 'jeton-1' }) } = {}) {
  let simdi = 1_000_000;
  const getir = vi.fn(async () => (typeof yanit === 'function' ? yanit() : yanit));
  const pencereAc = vi.fn(pencere);
  const g = gmailGonderici({ pencereAc, getir, saat: () => simdi, projeId: 'demo-proje' });
  return { g, getir, pencereAc, ilerle: (dk) => (simdi += dk * 60000) };
}
const hatasi = (soz) => soz.then(() => null, (h) => h);

describe('Gmail göndericisi', () => {
  it('bağlanan hesapla gönderir; ileti Gmail API biçimindedir', async () => {
    const { g, getir, pencereAc } = kur();
    expect(g.bagli('ajans@ornek.example')).toBe(false);
    expect(await g.bagla('ajans@ornek.example')).toBe('ajans@ornek.example');
    expect(pencereAc).toHaveBeenCalledWith('ajans@ornek.example');
    expect(g.bagli('AJANS@ornek.example')).toBe(true);
    await expect(g.gonder(ILETI)).resolves.toEqual({ id: 'ileti-1' });
    const [url, istek] = getir.mock.calls[0];
    expect(url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(istek.method).toBe('POST');
    expect(istek.headers.authorization).toBe('Bearer jeton-1');
    const { raw } = JSON.parse(istek.body);
    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(raw, 'base64url').toString()).toMatch(/^From: .*<ajans@ornek\.example>\r\nTo: makas@ornek\.example\r\n/s);
  });

  it('jeton 50 dakika kullanılır, sonra yeniden bağlanmak gerekir', async () => {
    const { g, getir, ilerle } = kur();
    await g.bagla('ajans@ornek.example');
    ilerle(49);
    expect(g.bagli('ajans@ornek.example')).toBe(true);
    ilerle(2);
    expect(g.bagli('ajans@ornek.example')).toBe(false);
    expect(await hatasi(g.gonder(ILETI))).toMatchObject({ kod: 'oturum' });
    expect(getir).not.toHaveBeenCalled();
  });

  it('belirlenen adresten başka hesap seçilirse bağlanmaz ve göndermez', async () => {
    const { g, getir } = kur({ pencere: async () => ({ eposta: 'kisisel@ornek.example', jeton: 'j' }) });
    const h = await hatasi(g.bagla('ajans@ornek.example'));
    expect(h).toMatchObject({ kod: 'hesap' });
    expect(h.message).toContain('ajans@ornek.example');
    expect(h.message).toContain('kisisel@ornek.example');
    expect(g.bagli()).toBe(false);
    expect(await hatasi(g.gonder(ILETI))).toMatchObject({ kod: 'oturum' });
    expect(getir).not.toHaveBeenCalled();
  });

  it('iki hesap arasında geçilince ikisi de bağlı kalır; her ileti kendi hesabının jetonuyla gider', async () => {
    const hesaplar = [{ eposta: 'ajans@ornek.example', jeton: 'jeton-ajans' }, { eposta: 'kisisel@ornek.example', jeton: 'jeton-kisisel' }];
    let yanit = json(200, {});
    const { g, getir } = kur({ pencere: async () => hesaplar.shift(), yanit: () => yanit });
    await g.bagla('ajans@ornek.example');
    await g.bagla('');
    expect([g.bagli('ajans@ornek.example'), g.bagli('kisisel@ornek.example')]).toEqual([true, true]);
    await g.gonder(ILETI);
    await g.gonder({ ...ILETI, gonderen: { ad: 'Ege Dijital', eposta: 'kisisel@ornek.example' } });
    expect(getir.mock.calls.map(([, i]) => i.headers.authorization)).toEqual(['Bearer jeton-ajans', 'Bearer jeton-kisisel']);
    // Birinin süresi dolunca yalnız o düşer.
    yanit = googleHatasi(401, 'authError');
    expect(await hatasi(g.gonder(ILETI))).toMatchObject({ kod: 'oturum' });
    expect([g.bagli('ajans@ornek.example'), g.bagli('kisisel@ornek.example')]).toEqual([false, true]);
  });

  it('çıkış yapılınca bağlı hesapların hepsi unutulur', async () => {
    const { g } = kur();
    await g.bagla('ajans@ornek.example');
    g.unut();
    expect(g.bagli()).toBe(false);
  });

  it('adres belirlenmemişse seçilen hesap gönderen olur', async () => {
    const { g } = kur();
    expect(await g.bagla()).toBe('ajans@ornek.example');
    expect(g.bagli()).toBe(true);
  });

  it('Gmail API kapalıysa açma bağlantısını verir', async () => {
    for (const yanit of [
      googleHatasi(403, 'accessNotConfigured'),
      json(403, { error: { code: 403, message: 'Gmail API has not been used', status: 'PERMISSION_DENIED', details: [{ reason: 'SERVICE_DISABLED' }] } }),
    ]) {
      const { g } = kur({ yanit });
      await g.bagla('ajans@ornek.example');
      const h = await hatasi(g.gonder(ILETI));
      expect(h).toMatchObject({ kod: 'kapali', baglanti: 'https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=demo-proje' });
      expect(h.message).toMatch(/Etkinleştir/);
      expect(g.bagli('ajans@ornek.example')).toBe(true); // hesap bağlı kalır, API açılınca yeniden denenir
    }
  });

  it('süresi dolan jeton ve eksik izin bağlantıyı düşürür', async () => {
    for (const [yanit, kod] of [
      [googleHatasi(401, 'authError'), 'oturum'],
      [googleHatasi(403, 'insufficientPermissions'), 'izin'],
      [json(403, { error: { code: 403, message: 'x', details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } }), 'izin'],
    ]) {
      const { g } = kur({ yanit });
      await g.bagla('ajans@ornek.example');
      expect(await hatasi(g.gonder(ILETI))).toMatchObject({ kod });
      expect(g.bagli('ajans@ornek.example')).toBe(false);
    }
  });

  it('gönderim sınırı, geçersiz alıcı, Gmail olmayan hesap, ağ kesintisi ve bilinmeyen hata söylenir', async () => {
    const durumlar = [
      [googleHatasi(429, 'rateLimitExceeded'), 'sinir', /sınır/],
      [googleHatasi(403, 'dailyLimitExceeded'), 'sinir', /sınır/],
      [googleHatasi(400, 'invalidArgument'), 'alici', /adres/],
      [googleHatasi(400, 'failedPrecondition'), 'gmail-yok', /Gmail/],
      [() => { throw new TypeError('Failed to fetch'); }, 'ag', /bağlantınızı/],
      [googleHatasi(500, 'backendError'), 'bilinmeyen', /500/],
      [{ ok: false, status: 502, json: async () => { throw new SyntaxError('html'); } }, 'bilinmeyen', /502/],
    ];
    for (const [yanit, kod, metin] of durumlar) {
      const { g } = kur({ yanit });
      await g.bagla('ajans@ornek.example');
      const h = await hatasi(g.gonder(ILETI));
      expect(h, kod).toMatchObject({ kod });
      expect(h.message).toMatch(metin);
    }
  });

  it('Google penceresi engellenir, kapanır ya da izin vermezse ne yapılacağı söylenir', async () => {
    const pencere = (code) => async () => {
      throw Object.assign(new Error(code), { code });
    };
    const bagla = (code) => hatasi(kur({ pencere: pencere(code) }).g.bagla('ajans@ornek.example'));
    expect(await bagla('auth/popup-blocked')).toMatchObject({ kod: 'pencere' });
    const kapandi = await bagla('auth/popup-closed-by-user');
    expect(kapandi).toMatchObject({ kod: 'vazgecildi', baglanti: 'https://console.cloud.google.com/auth/audience?project=demo-proje' });
    expect(await bagla('auth/network-request-failed')).toMatchObject({ kod: 'ag' });
    expect((await bagla('auth/internal-error')).message).toContain('auth/internal-error');
    expect(await hatasi(kur({ pencere: async () => ({ eposta: 'ajans@ornek.example', jeton: '' }) }).g.bagla())).toMatchObject({ kod: 'izin' });
  });
});
