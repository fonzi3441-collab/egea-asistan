// @vitest-environment jsdom
// Teklif sayfası: Python teklif.html.j2 ile aynı metinler; numara alma, kaydetme, takip durumu, yazdırma.
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { guzelAd } from '../src/lib/metin.js';
import { teklifBaglami } from '../src/lib/teklif.js';
import { TeklifBelgesi, TeklifEkrani } from '../src/ui/TeklifEkrani.jsx';
import parite from './parite.json';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TARIH = new Date(2026, 11, 17);
const ozelAyar = ayarBirlestir(VARSAYILAN_AYAR, parite.ozel_ust);
const bosluksuz = (el) => el.textContent.replace(/\s+/g, '');

describe.each(parite.kayitlar.map((k) => [k.kayit.ad, k]))('TeklifBelgesi: %s', (_ad, { kayit, beklenen }) => {
  it('Python teklif.html.j2 ile aynı metinler, aynı sırada', () => {
    const durumlar = [[VARSAYILAN_AYAR, beklenen.teklif]];
    if (beklenen.teklif_ozel) durumlar.push([ozelAyar, beklenen.teklif_ozel]);
    for (const [ayar, t] of durumlar) {
      const b = teklifBaglami(kayit, ayar, { no: 'TKL-2026-0001', tarih: TARIH, bolge: kayit.mahalle });
      const { container, unmount } = render(<TeklifBelgesi b={b} />);
      expect(bosluksuz(container.querySelector('.teklif-belge'))).toBe(t.metin);
      unmount();
    }
  });
});

describe('TeklifEkrani', () => {
  const AYAR = ayarBirlestir(VARSAYILAN_AYAR, {
    ajans: { ad: 'Örnek Dijital Ajans', yetkili: 'Deniz Yılmaz', telefon: '0555 000 00 00', e_posta: 'iletisim@ornek-ajans.example' },
  });
  const { kayit } = parite.kayitlar[0];
  const depoYap = (ek = {}) => ({
    teklifNumarasiAl: vi.fn(async () => 'TKL-2026-0007'),
    teklifKaydet: vi.fn(async () => {}),
    takipKaydet: vi.fn(async () => {}),
    ...ek,
  });
  const numaraAl = () => fireEvent.click(screen.getByRole('button', { name: 'Numara al ve kaydet' }));

  it('taslak olarak açılır; numara alınınca teklif kaydedilir ve takip durumu "Teklif verildi" olur', async () => {
    const depo = depoYap();
    const onKaydedildi = vi.fn();
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depo} takip={null} onKaydedildi={onKaydedildi} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${guzelAd(kayit.ad)} için Mobilya & Ev Dekorasyon odaklı dijital büyüme önerisi`);
    expect(screen.getByText(/Teklif No: Taslak/)).toBeTruthy();
    expect(depo.teklifNumarasiAl).not.toHaveBeenCalled();

    numaraAl();
    expect(await screen.findByText(/TKL-2026-0007 numarasıyla kaydedildi/)).toBeTruthy();
    expect(depo.teklifNumarasiAl).toHaveBeenCalledTimes(1);
    expect(depo.teklifKaydet).toHaveBeenCalledWith(
      expect.objectContaining({ no: 'TKL-2026-0007', isletmeId: kayit.id, isletme: guzelAd(kayit.ad), paket: 'profesyonel' }),
    );
    expect(depo.takipKaydet).toHaveBeenCalledWith(kayit.id, { durum: 'teklif', not: '' }, expect.objectContaining({ ad: guzelAd(kayit.ad) }));
    expect(screen.getByText(/Teklif No: TKL-2026-0007/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Numara al ve kaydet' })).toBeNull();
    expect(onKaydedildi).toHaveBeenCalledWith(kayit.id, expect.objectContaining({ no: 'TKL-2026-0007' }));
  });

  it('"Yazdır / PDF" tarayıcının yazdırma penceresini açar', () => {
    const yazdir = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depoYap()} takip={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Yazdır / PDF' }));
    expect(yazdir).toHaveBeenCalledTimes(1);
  });

  it('var olan takip notu korunur; kazanılmış müşterinin durumu geri alınmaz', async () => {
    const depo = depoYap();
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depo} takip={{ durum: 'gorusuldu', not: 'Salı aranacak' }} />);
    numaraAl();
    await screen.findByText(/numarasıyla kaydedildi/);
    expect(depo.takipKaydet).toHaveBeenCalledWith(kayit.id, { durum: 'teklif', not: 'Salı aranacak' }, expect.anything());
    cleanup();

    const depo2 = depoYap();
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depo2} takip={{ durum: 'kazanildi', not: '' }} />);
    numaraAl();
    await screen.findByText(/numarasıyla kaydedildi/);
    expect(depo2.teklifKaydet).toHaveBeenCalled();
    expect(depo2.takipKaydet).not.toHaveBeenCalled();
  });

  it('numara alınamazsa hata gösterilir, teklif kaydedilmez ve tekrar denenebilir', async () => {
    const hata = Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
    const depo = depoYap({ teklifNumarasiAl: vi.fn().mockRejectedValueOnce(hata).mockResolvedValueOnce('TKL-2026-0008') });
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depo} takip={null} />);
    numaraAl();
    expect((await screen.findByRole('alert')).textContent).toContain('Teklif numarası alınamadı');
    expect(depo.teklifKaydet).not.toHaveBeenCalled();
    numaraAl();
    expect(await screen.findByText(/TKL-2026-0008 numarasıyla kaydedildi/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kayıt yazılamazsa numara görünür kalır ve hata söylenir', async () => {
    const depo = depoYap({ teklifKaydet: vi.fn(async () => Promise.reject(new Error('izin yok'))) });
    render(<TeklifEkrani kayit={kayit} ayar={AYAR} depo={depo} takip={null} />);
    numaraAl();
    expect((await screen.findByRole('alert')).textContent).toContain('Teklif kaydedilemedi');
    expect(screen.getByText(/Teklif No: TKL-2026-0007/)).toBeTruthy();
  });

  it('bu oturumda kaydedilmiş teklif, aynı numara ve tarihle açılır', () => {
    render(
      <TeklifEkrani kayit={kayit} ayar={AYAR} depo={depoYap()} takip={null} kayitliTeklif={{ no: 'TKL-2026-0005', tarih: new Date(2026, 11, 17).toISOString() }} />,
    );
    expect(screen.getByText(/Teklif No: TKL-2026-0005/)).toBeTruthy();
    expect(screen.getByText(/Tarih: 17\.12\.2026/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Numara al ve kaydet' })).toBeNull();
  });

  it('ajans bilgileri girilmemişse uyarır ve Ayarlar\'a yönlendirir', () => {
    render(<TeklifEkrani kayit={kayit} ayar={VARSAYILAN_AYAR} depo={depoYap()} takip={null} />);
    const uyari = screen.getByText(/Ajans bilgilerinizi girin/);
    expect(uyari.querySelector('a').getAttribute('href')).toBe('#/ayarlar');
  });
});
