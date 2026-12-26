import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { isletmeTeklifleri, teklifBaglami, teklifGecerliMi, teklifOzeti, teklifTarihi } from '../src/lib/teklif.js';
import {
  formDogrula, indirimliFiyat, indirimOrani, indirimUygula, listeFiyatlari, OZEL_NOT_SINIRI, teklifFormu, tlOku,
} from '../src/lib/teklifForm.js';

const AYAR = VARSAYILAN_AYAR;
const KAYIT = {
  id: 'x1', ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', t: ['+905321234567'], e: ['makas@ornek.example'], w: '', so: { Instagram: 'https://instagram.com/makas' },
  pl: {}, dz: {}, il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const LISTE = {
  baslangic: { kurulum: 7900, aylik: 390 },
  profesyonel: { kurulum: 15900, aylik: 790 },
  premium: { kurulum: 27900, aylik: 1590 },
};
const TARIH = new Date(2026, 11, 26, 15, 0);

describe('teklif formu', () => {
  it('liste fiyatı, ayarlardaki geçerlilik ve önerilen paketle başlar', () => {
    expect(listeFiyatlari(KAYIT, AYAR)).toEqual(LISTE);
    expect(teklifFormu(KAYIT, AYAR)).toEqual({ onerilen: 'profesyonel', fiyatlar: LISTE, gecerlilikGun: 15, ozelNot: '', listeGoster: true });
    const ayar = ayarBirlestir(AYAR, { teklif: { onerilen_paket: 'premium', gecerlilik_gun: 30 } });
    expect(teklifFormu(KAYIT, ayar)).toMatchObject({ onerilen: 'premium', gecerlilikGun: 30 });
  });

  it('gönderilmiş teklif kendi fiyatlarıyla açılır; formu olmayan eski teklifte bilinen fiyat kullanılır', () => {
    const form = { ...indirimUygula(teklifFormu(KAYIT, AYAR), LISTE, 10), ozelNot: 'İlk ay ücretsiz', gecerlilikGun: 7 };
    expect(teklifFormu(KAYIT, AYAR, { no: 'TKL-2026-0003', form })).toEqual(form);
    const eski = teklifFormu(KAYIT, AYAR, { no: 'TKL-2026-0001', paket: 'baslangic', kurulum: 5000, aylik: 250 });
    expect(eski).toMatchObject({ onerilen: 'baslangic', fiyatlar: { baslangic: { kurulum: 5000, aylik: 250 }, premium: LISTE.premium } });
  });

  it('indirim bütün paketlere uygulanır, satış dostu yuvarlanır; hangi indirimin seçili olduğu bilinir', () => {
    expect(indirimliFiyat(15900, 10)).toBe(14300);
    expect(indirimliFiyat(790, 10)).toBe(710);
    expect(indirimliFiyat(1590, 10)).toBe(1430);
    expect(indirimliFiyat(0, 20)).toBe(0);
    const f = indirimUygula(teklifFormu(KAYIT, AYAR), LISTE, 20);
    expect(f.fiyatlar).toEqual({ baslangic: { kurulum: 6320, aylik: 310 }, profesyonel: { kurulum: 12700, aylik: 630 }, premium: { kurulum: 22300, aylik: 1270 } });
    expect(indirimOrani(f, LISTE)).toBe(20);
    expect(indirimOrani(teklifFormu(KAYIT, AYAR), LISTE)).toBe(0);
    expect(indirimOrani({ ...f, fiyatlar: { ...f.fiyatlar, premium: { kurulum: 1, aylik: 1 } } }, LISTE)).toBeNull();
  });

  it('fiyat yazısı kuruşsuz okunur', () => {
    expect([tlOku('14.500'), tlOku('14500 TL'), tlOku('0')]).toEqual([14500, 14500, 0]);
    expect([tlOku(''), tlOku('on bin'), tlOku('99,50')]).toEqual([null, null, null]);
  });

  it('eksik fiyatı paket adıyla söyler', () => {
    const f = teklifFormu(KAYIT, AYAR);
    expect(() => formDogrula(f, AYAR)).not.toThrow();
    const bozuk = (ek) => () => formDogrula({ ...f, ...ek }, AYAR);
    expect(bozuk({ fiyatlar: { ...LISTE, premium: { kurulum: null, aylik: 10 } } })).toThrow('Premium paketin kurulum fiyatını yazın (örnek: 14.500).');
    expect(bozuk({ fiyatlar: { ...LISTE, baslangic: { kurulum: 1, aylik: null } } })).toThrow('Başlangıç paketin aylık fiyatını yazın (yoksa 0).');
    expect(bozuk({ gecerlilikGun: 0 })).toThrow(/Geçerlilik süresi 1 ile 365 gün/);
    expect(bozuk({ ozelNot: 'x'.repeat(OZEL_NOT_SINIRI + 1) })).toThrow(/Not en fazla/);
  });
});

describe('uyarlanmış teklif', () => {
  const b0 = teklifBaglami(KAYIT, AYAR, { no: 'Taslak', tarih: TARIH });
  const form = { ...indirimUygula(teklifFormu(KAYIT, AYAR), LISTE, 10), onerilen: 'premium', gecerlilikGun: 7, ozelNot: 'İlk ay ücretsiz.' };
  const b = teklifBaglami(KAYIT, AYAR, { no: 'TKL-2026-0007', tarih: TARIH, form });

  it('dokunulmamış form belgeyi değiştirmez', () => {
    expect(teklifBaglami(KAYIT, AYAR, { no: 'Taslak', tarih: TARIH, form: teklifFormu(KAYIT, AYAR) })).toEqual(b0);
    expect(b0.paketler.every((p) => !p.liste_kurulum && !p.liste_aylik)).toBe(true);
    expect(b0.ozelNot).toBe('');
  });

  it('yeni fiyat, önerilen paket, geçerlilik ve örnek hesap belgeye yansır', () => {
    expect(b.onerilen).toMatchObject({ id: 'premium', onerilen: true, kurulum: 25100, kurulum_metin: '25.100 TL', liste_kurulum: '27.900 TL', aylik_metin: '1.430 TL', liste_aylik: '1.590 TL' });
    expect(b.paketler.filter((p) => p.onerilen)).toHaveLength(1);
    expect(b.teklif.gecerlilik).toBe('02.01.2027');
    expect(b.ozelNot).toBe('İlk ay ücretsiz.');
    expect(b0.roi.ay).toBe(3); // 15.900 / (8.000 - 790)
    expect(b.roi.ay).toBe(4); // 25.100 / (8.000 - 1.430)
  });

  it('liste fiyatı yalnız indirim varsa ve istenirse gösterilir', () => {
    const gizli = teklifBaglami(KAYIT, AYAR, { no: 'x', tarih: TARIH, form: { ...form, listeGoster: false } });
    expect(gizli.onerilen.kurulum_metin).toBe('25.100 TL');
    expect(gizli.onerilen.liste_kurulum ?? gizli.onerilen.liste_aylik).toBeUndefined();
    const zamli = teklifBaglami(KAYIT, AYAR, { no: 'x', tarih: TARIH, form: { ...form, fiyatlar: { ...LISTE, premium: { kurulum: 30000, aylik: 1590 } } } });
    expect(zamli.onerilen.kurulum_metin).toBe('30.000 TL');
    expect(zamli.onerilen.liste_kurulum ?? zamli.onerilen.liste_aylik).toBeUndefined();
  });

  it('teklif özeti yeni fiyatı, formu ve paylaşım kimliğini taşır', () => {
    expect(teklifOzeti(KAYIT, b, { form, paylasimId: 'AbC' })).toMatchObject({
      no: 'TKL-2026-0007', isletmeId: 'x1', paket: 'premium', kurulum: 25100, aylik: 1430, form, paylasimId: 'AbC', gonderimler: [],
    });
    expect(teklifOzeti(KAYIT, b0)).not.toHaveProperty('form');
  });

  it('işletmenin teklifleri: numarası büyük olan önce; süresi son gününde hâlâ geçerlidir', () => {
    const l = ['TKL-2026-0002', 'TKL-2026-9999', 'TKL-2026-10000', 'TKL-2025-0300'].map((no) => ({ no, isletmeId: 'x1' }));
    expect(isletmeTeklifleri([...l, { no: 'TKL-2027-0001', isletmeId: 'baska' }], 'x1').map((t) => t.no)).toEqual(['TKL-2026-10000', 'TKL-2026-9999', 'TKL-2026-0002', 'TKL-2025-0300']);
    expect(teklifGecerliMi({ gecerlilik: '10.01.2027' }, '2027-01-10')).toBe(true);
    expect(teklifGecerliMi({ gecerlilik: '10.01.2027' }, '2027-01-11')).toBe(false);
    expect(teklifTarihi({ tarih: '26.12.2026' })).toEqual(new Date(2026, 11, 26));
  });
});
