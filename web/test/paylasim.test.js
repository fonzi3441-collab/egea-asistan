import { describe, expect, it } from 'vitest';
import { VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { icerikIzi, paylasimBelgesi, paylasimCoz, paylasimKimligi, paylasimLinki } from '../src/lib/paylasim.js';
import { teklifBaglami } from '../src/lib/teklif.js';
import { teklifFormu } from '../src/lib/teklifForm.js';

const KAYIT = {
  id: 'x1', ad: 'MAKAS', s: 'berber', t: ['+905321234567'], e: ['makas@ornek.example'], w: 'https://makas.wixsite.com/x', wt: 'ucretsiz',
  so: { Instagram: 'https://instagram.com/makas' }, pl: {}, dz: {}, il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const b = teklifBaglami(KAYIT, VARSAYILAN_AYAR, { no: 'TKL-2026-0007', tarih: new Date(2026, 11, 26) });

describe('müşteriye açık teklif sayfası verisi', () => {
  it('kimlik tahmin edilemez uzunlukta ve her seferinde farklıdır', () => {
    const l = Array.from({ length: 500 }, () => paylasimKimligi());
    for (const k of l) expect(k).toMatch(/^[0-9A-Za-z]{22}$/);
    expect(new Set(l).size).toBe(500);
    expect(new Set(l.join('')).size).toBe(62);
    expect(paylasimLinki('https://radar.ornek.example', 'AbC')).toBe('https://radar.ornek.example/teklif.html#AbC');
  });

  it('belgede numara, son geçerlilik günü ve sayfanın gösterdiği bilgiler bulunur', () => {
    const d = paylasimBelgesi(b);
    expect(d).toMatchObject({ no: 'TKL-2026-0007', gecerlilik: '2027-01-10' });
    const c = paylasimCoz(d);
    expect(c).toMatchObject({ no: 'TKL-2026-0007', gecerlilik: '2027-01-10', b: { firma: 'Makas', teklif: b.teklif, ajans: { ad: b.ajans.ad } } });
    expect(c.b.paketler).toHaveLength(3);
    expect(c.b.cozumler).toHaveLength(5);
  });

  it('iç bilgiler sayfaya gitmez: satış mesajı, itiraz cevapları, müşterinin numarası, fiyat çarpanı', () => {
    const { veri } = paylasimBelgesi({ ...b, ajans: { ...b.ajans, gizli: 'iç not' } });
    for (const alan of ['mesaj', 'itirazlar', 'takma_adlar', 'fiyat_carpani', 'oncelik', 'gizli', 'kurulum', 'id":"x1']) expect(veri, alan).not.toContain(`"${alan}"`);
    for (const deger of ['5321234567', 'makas@', 'iç not', 'Uygun musunuz?']) expect(veri, deger).not.toContain(deger);
    expect(veri.length).toBeLessThan(20000);
  });

  it('içerik izi: yalnız numara ve tarih değişince aynı kalır; fiyat, not, süre ya da ajans bilgisi değişince değişir', () => {
    const form = teklifFormu(KAYIT, VARSAYILAN_AYAR);
    const iz = (f = form, ayar = VARSAYILAN_AYAR, ek = {}) => icerikIzi(teklifBaglami(KAYIT, ayar, { no: 'x', form: f, ...ek }), f);
    const ilk = iz();
    expect(ilk).toMatch(/^[0-9a-z]{6,}$/);
    expect(iz({ ...form }, VARSAYILAN_AYAR, { no: 'TKL-2026-0009', tarih: new Date(2027, 0, 3) })).toBe(ilk);
    // Site yoklaması yalnız sonuç ekranında yapılır: aynı işletme takipten açılınca teklif değişmiş sayılmaz.
    expect(icerikIzi(teklifBaglami({ ...KAYIT, w: 'https://makas.example/', site: 'aciliyor' }, VARSAYILAN_AYAR, { no: 'x', form }), form))
      .toBe(icerikIzi(teklifBaglami({ ...KAYIT, w: 'https://makas.example/', site: null }, VARSAYILAN_AYAR, { no: 'x', form }), form));
    const ucuz = { ...form, fiyatlar: { ...form.fiyatlar, premium: { ...form.fiyatlar.premium, aylik: 1500 } } };
    const yeniTelefon = { ...VARSAYILAN_AYAR, ajans: { ...VARSAYILAN_AYAR.ajans, telefon: '0555 000 00 00' } };
    const izler = [ilk, iz(ucuz), iz({ ...ucuz, listeGoster: false }), iz({ ...form, ozelNot: 'İlk ay ücretsiz' }), iz({ ...form, gecerlilikGun: 30 }), iz({ ...form, onerilen: 'premium' }), iz(form, yeniTelefon)];
    expect(new Set(izler).size).toBe(izler.length);
  });

  it('bilgisi eksik işletmede sayfa bunu bilir', () => {
    const e = teklifBaglami({ ...KAYIT, eksik: true }, VARSAYILAN_AYAR, { no: 'TKL-2026-0008' });
    expect(paylasimCoz(paylasimBelgesi(e)).b.eksik).toBe(true);
  });

  it('bozuk belge sayfayı düşürmez', () => {
    expect(paylasimCoz(null)).toBeNull();
    expect(paylasimCoz({ no: 'x', gecerlilik: '2027-01-10', veri: '{bozuk' })).toBeNull();
    expect(paylasimCoz({ no: 'x', gecerlilik: '2027-01-10', veri: '{}' })).toBeNull();
  });
});
