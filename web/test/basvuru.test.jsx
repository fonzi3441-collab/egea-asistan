// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { yerelDepo } from '../src/depo/yerel.js';
import { basvuruNotu, basvuruOzeti } from '../src/lib/basvuru.js';
import { TakipEkrani } from '../src/ui/TakipEkrani.jsx';

const BASVURU = { id: 'elle-abcdefghij0123456789', ad: 'Ayşe Örnek', isletme: 'Örnek Çiçek', telefon: '0532 000 00 00', sektor: 'cicek_hediye', yer: 'Bornova', not: 'Sipariş almak istiyorum', zaman: new Date('2026-12-27T09:00:00Z') };

function bellek(ilk = {}) {
  const m = new Map(Object.entries(ilk));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
}

afterEach(cleanup);

describe('web sitesinden gelen başvuru', () => {
  it('takip özetine ve notuna çevrilir', () => {
    expect(basvuruOzeti(BASVURU)).toEqual({ ad: 'Örnek Çiçek', sektor: 'cicek_hediye', tel: '+905320000000', ilce: 'Bornova' });
    expect(basvuruNotu(BASVURU)).toBe('Web sitesinden başvurdu: Ayşe Örnek. Sipariş almak istiyorum');
    expect(basvuruNotu({ ...BASVURU, not: '' })).toBe('Web sitesinden başvurdu: Ayşe Örnek.');
  });

  it('tanınmayan sektör ve numara özeti bozmaz', () => {
    expect(basvuruOzeti({ ...BASVURU, sektor: 'yok', telefon: '12' })).toEqual({ ad: 'Örnek Çiçek', sektor: 'diger', tel: '12', ilce: 'Bornova' });
  });

  it('yerel depo: takibe alınınca takibe geçer, başvurulardan çıkar', async () => {
    const depo = yerelDepo({ depolama: bellek({ 'isletme-radari:basvurular': JSON.stringify([{ ...BASVURU, zaman: BASVURU.zaman.toISOString() }]) }) });
    let liste;
    let takip;
    depo.basvurulariDinle((l) => (liste = l));
    depo.takipleriDinle((t) => (takip = t));
    expect(liste).toEqual([BASVURU]);
    await depo.basvuruyuTakibeAl(BASVURU.id, { durum: 'yeni', not: 'n' }, basvuruOzeti(BASVURU));
    expect(liste).toEqual([]);
    expect(takip.get(BASVURU.id)).toMatchObject({ durum: 'yeni', not: 'n', ozet: { ad: 'Örnek Çiçek' } });
  });

  it('Takip ekranının başında görünür; aranır, takibe alınır, silinir', async () => {
    const depo = { basvuruyuTakibeAl: vi.fn(async () => {}), basvuruSil: vi.fn(async () => {}) };
    render(<TakipEkrani takipler={new Map()} basvurular={[BASVURU]} depo={depo} />);
    const bolum = screen.getByRole('region', { name: 'Web sitesinden gelenler' });
    expect(bolum.textContent).toMatch(/Örnek Çiçek.*Ayşe Örnek.*Sipariş almak istiyorum/s);
    expect(within(bolum).getByRole('link', { name: 'Ara' }).getAttribute('href')).toBe('tel:+905320000000');
    fireEvent.click(within(bolum).getByRole('button', { name: 'Takibe al' }));
    await waitFor(() => expect(depo.basvuruyuTakibeAl).toHaveBeenCalledWith(BASVURU.id, { durum: 'yeni', not: basvuruNotu(BASVURU) }, basvuruOzeti(BASVURU)));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(within(bolum).getByRole('button', { name: 'Sil' }));
    expect(depo.basvuruSil).toHaveBeenCalledWith(BASVURU.id);
  });

  it('başvuru yokken bölüm hiç görünmez', () => {
    render(<TakipEkrani takipler={new Map()} basvurular={[]} depo={{}} />);
    expect(screen.queryByText('Web sitesinden gelenler')).toBeNull();
  });
});
