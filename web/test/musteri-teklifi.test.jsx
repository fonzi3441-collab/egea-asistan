// @vitest-environment jsdom
// Müşterinin linkten açtığı teklif sayfası: belge okuma, onay ve iletişim, süresi dolmuş ya da kaldırılmış teklif.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { paylasimOku } from '../src/depo/paylasimOku.js';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { paylasimBelgesi } from '../src/lib/paylasim.js';
import { teklifBaglami } from '../src/lib/teklif.js';
import { teklifFormu } from '../src/lib/teklifForm.js';
import { MusteriTeklifi } from '../src/ui/MusteriTeklifi.jsx';

const ID = 'AbCdEfGhIjKlMnOpQrStUv';
const KAYIT = {
  id: 'x1', ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', t: ['+905321234567'], e: ['makas@ornek.example'], w: '',
  so: {}, pl: {}, dz: {}, il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const AJANS = { ad: 'Ege Dijital', yetkili: 'Deniz Örnek', telefon: '0532 000 00 00', e_posta: 'bilgi@ornek.example' };
function belge(ajans = {}, ozelNot = '') {
  const ayar = ayarBirlestir(VARSAYILAN_AYAR, { ajans: { ...AJANS, ...ajans } });
  const form = { ...teklifFormu(KAYIT, ayar), ozelNot };
  form.fiyatlar = { ...form.fiyatlar, profesyonel: { kurulum: 13000, aylik: 700 } };
  return paylasimBelgesi(teklifBaglami(KAYIT, ayar, { no: 'TKL-2026-0007', tarih: new Date(2026, 11, 26), form }));
}
const ac = (oku, ek = {}) => render(<MusteriTeklifi id={ID} oku={oku} bugun="2026-12-28" {...ek} />);
const waMetni = (a) => decodeURIComponent(a.getAttribute('href').split('?text=')[1]);

afterEach(cleanup);

describe('müşterinin teklif sayfası', () => {
  it('teklifi gönderilen fiyatlarla gösterir; onay WhatsApp mesajı olarak ajansa gider', async () => {
    const { container } = ac(async () => belge({}, 'İlk ay hizmet bedeli alınmaz.'));
    expect(await screen.findByRole('heading', { level: 1, name: /Makas Erkek Kuaförü için/ })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('Makas Erkek Kuaförü için teklif (TKL-2026-0007)'));
    expect(container.textContent).toContain('13.000 TL');
    expect(container.querySelector('.tb-eski').textContent).toMatch(/TL/);
    expect(screen.getByText('İlk ay hizmet bedeli alınmaz.')).toBeTruthy();
    expect(container.textContent).not.toContain('İşletme Radarı');

    const onay = screen.getByRole('link', { name: 'Teklifi onaylıyorum' });
    expect(onay.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/905320000000\?text=/);
    expect(waMetni(onay)).toBe('Merhaba, TKL-2026-0007 numaralı teklifinizi inceledim. Profesyonel paketle başlamak istiyorum.\nMakas Erkek Kuaförü');
    expect(screen.getByRole('link', { name: 'Ara' }).getAttribute('href')).toBe('tel:+905320000000');
    expect(screen.queryByText(/Bu teklifin süresi/)).toBeNull();
  });

  it('müşteri başka paket seçerse onay mesajı o paketi yazar', async () => {
    ac(async () => belge());
    const paket = await screen.findByLabelText('Paket');
    expect([...paket.options].map((o) => o.textContent)).toEqual(['Başlangıç', 'Profesyonel', 'Premium']);
    fireEvent.change(paket, { target: { value: 'premium' } });
    expect(waMetni(screen.getByRole('link', { name: 'Teklifi onaylıyorum' }))).toContain('Premium paketle başlamak istiyorum.');
  });

  it('ajansın numarası sabit hatsa onay e-postayla gider; e-postası da yoksa yalnız aranır', async () => {
    ac(async () => belge({ telefon: '0232 464 10 06' }));
    const onay = await screen.findByRole('link', { name: 'Teklifi onaylıyorum' });
    expect(decodeURIComponent(onay.getAttribute('href'))).toMatch(/^mailto:bilgi@ornek\.example\?subject=TKL-2026-0007 numaralı teklif onayı&body=Merhaba, TKL-2026-0007/);
    cleanup();

    ac(async () => belge({ telefon: '0232 464 10 06', e_posta: '' }));
    expect(await screen.findByRole('link', { name: 'Ara' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Teklifi onaylıyorum' })).toBeNull();
  });

  it('süresi son gün boyunca geçerlidir; ertesi gün onay yerine güncel teklif istenir', async () => {
    ac(async () => belge(), { bugun: '2027-01-10' });
    expect(await screen.findByRole('link', { name: 'Teklifi onaylıyorum' })).toBeTruthy();
    cleanup();

    ac(async () => belge(), { bugun: '2027-01-11' });
    expect(await screen.findByText(/Bu teklifin süresi 10\.01\.2027 tarihinde doldu/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Teklifi onaylıyorum' })).toBeNull();
    expect(screen.queryByLabelText('Paket')).toBeNull();
    expect(waMetni(screen.getByRole('link', { name: 'Güncel teklif iste' }))).toContain('TKL-2026-0007 numaralı teklifin süresi dolmuş');
  });

  it('kaldırılmış ya da bozuk teklifte ne yapılacağını söyler', async () => {
    for (const gelen of [null, { no: 'TKL-1', gecerlilik: '2027-01-10', veri: '{bozuk' }]) {
      ac(async () => gelen);
      expect(await screen.findByRole('heading', { level: 1, name: 'Bu teklif yayında değil' })).toBeTruthy();
      expect(screen.getByText(/gönderen kişiden/)).toBeTruthy();
      cleanup();
    }
  });

  it('bağlantı koparsa yeniden denenir', async () => {
    const oku = vi.fn().mockRejectedValueOnce(new Error('ağ')).mockResolvedValueOnce(belge());
    ac(oku);
    expect(await screen.findByRole('heading', { level: 1, name: 'Teklif açılamadı' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }));
    expect(await screen.findByRole('link', { name: 'Teklifi onaylıyorum' })).toBeTruthy();
    expect(oku).toHaveBeenCalledTimes(2);
  });

  it('yazdırınca tarayıcının yazdırma penceresi açılır', async () => {
    window.print = vi.fn();
    ac(async () => belge());
    fireEvent.click(await screen.findByRole('button', { name: 'Yazdır / PDF' }));
    expect(window.print).toHaveBeenCalledTimes(1);
  });
});

describe('paylasimOku', () => {
  const YAPI = { apiKey: 'anahtar', projectId: 'demo-proje' };
  const json = (govde, status = 200) => new Response(JSON.stringify(govde), { status, headers: { 'content-type': 'application/json' } });
  const getirYap = (belgeYaniti) => vi.fn(async (adres) => (adres === '/__/firebase/init.json' ? json(YAPI) : belgeYaniti()));
  const oku = (getir, ek = {}) => paylasimOku(ID, { getir, ortam: {}, depolama: null, ...ek });

  it('tek belgeyi herkese açık adresinden okur', async () => {
    const getir = getirYap(() => json({ name: 'x', fields: { no: { stringValue: 'TKL-1' }, gecerlilik: { stringValue: '2027-01-10' }, veri: { stringValue: '{}' }, zaman: { timestampValue: '2026-12-26T10:00:00Z' } } }));
    expect(await oku(getir)).toMatchObject({ no: 'TKL-1', gecerlilik: '2027-01-10', veri: '{}' });
    expect(getir.mock.calls.at(-1)[0]).toBe(`https://firestore.googleapis.com/v1/projects/demo-proje/databases/(default)/documents/paylasimlar/${ID}?key=anahtar`);
  });

  it('kaldırılmış teklifte null, başka hatada ve ağ yokken hata', async () => {
    expect(await oku(getirYap(() => json({ error: {} }, 404)))).toBeNull();
    await expect(oku(getirYap(() => json({ error: {} }, 503)))).rejects.toThrow();
    await expect(oku(vi.fn().mockRejectedValue(new TypeError('ağ yok')))).rejects.toThrow();
  });

  it('kimlik biçimi yanlışsa hiç istek atılmaz', async () => {
    const getir = vi.fn();
    for (const id of ['', 'kisa', '../teklifler/TKL-2026-0001', `${ID}x`]) expect(await paylasimOku(id, { getir })).toBeNull();
    expect(getir).not.toHaveBeenCalled();
  });

  it('yerel modda bu tarayıcıda kayıtlı teklifi okur', async () => {
    const getir = vi.fn(async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    const depolama = { getItem: (k) => (k === 'isletme-radari:paylasimlar' ? JSON.stringify({ [ID]: { no: 'TKL-9' } }) : null) };
    expect(await oku(getir, { depolama, ortam: { VITE_YEREL: '1' } })).toEqual({ no: 'TKL-9' });
    expect(await oku(getir, { depolama: { getItem: () => null }, ortam: { DEV: true } })).toBeNull();
    await expect(oku(getir, { depolama })).rejects.toThrow();
  });
});
