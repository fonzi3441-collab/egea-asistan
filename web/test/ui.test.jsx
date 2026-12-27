// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { render as preactRender } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { onerilenPaketId, paketTablosu } from '../src/lib/fiyat.js';
import { guzelAd } from '../src/lib/metin.js';
import { gunYaz } from '../src/lib/gun.js';
import { cozumOner, sektor } from '../src/lib/sektor.js';
import { sektorBolumleri } from '../src/lib/sektorSablon.js';
import { ozetle } from '../src/lib/tarama.js';
import { VeriHatasi } from '../src/lib/veri.js';
import { AyarlarEkrani } from '../src/ui/AyarlarEkrani.jsx';
import { GirisEkrani } from '../src/ui/GirisEkrani.jsx';
import { HafizaSaglayici } from '../src/ui/hafiza.jsx';
import { IsletmeKarti } from '../src/ui/IsletmeKarti.jsx';
import { sayfa } from '../src/ui/ortak.jsx';
import { Bildirimler } from '../src/ui/parcalar.jsx';
import { SektorCozumleri } from '../src/ui/SektorCozumleri.jsx';
import { SonucEkrani } from '../src/ui/SonucEkrani.jsx';
import { TakipEkrani } from '../src/ui/TakipEkrani.jsx';
import { TaraEkrani } from '../src/ui/TaraEkrani.jsx';
import { Uygulama } from '../src/ui/Uygulama.jsx';
import { fiksturKaynagi } from './yardimci.js';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

const AYAR = ayarBirlestir(VARSAYILAN_AYAR, {
  ajans: { ad: 'Örnek Dijital Ajans', yetkili: 'Deniz Yılmaz', telefon: '0555 000 00 00', e_posta: 'iletisim@ornek-ajans.example' },
});

function yeniVeriHatasi() {
  const h = new VeriHatasi('Bu arada yeni veri yayımlandı. Uygulamayı yenileyip yeniden tarayın.');
  h.yenile = true;
  return h;
}

function kayit(ek = {}) {
  return {
    id: 'a1b2c3d4e5f6a7b8', ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', k: 'barber shop', lat: 38.4601, lon: 27.201, m: 2,
    a: 'Kazımdirik Mah. 123 Sk. No:4', t: ['+905321234567'], e: [], w: '', wt: '', es: '', os: '', so: {}, pl: {}, dz: {},
    g: 0.9, d: '', p: 72, ilce: 'Bornova', il: 'İzmir', kod: 'izmir/bornova', mahalle: 'Kazımdirik', site: null, ...ek,
  };
}

function sonucYap(adet = 120) {
  const kayitlar = Array.from({ length: adet }, (_, i) =>
    kayit({
      id: `k${String(i).padStart(15, '0')}`,
      ad: `İşletme ${i}`,
      s: i % 2 ? 'berber' : 'kafe_pastane',
      p: 30 + (i % 60),
      w: i % 6 === 5 ? `https://isletme${i}.example.com` : '',
      wt: i % 6 === 5 ? 'kendi' : '',
      t: i % 3 ? ['+905321234567'] : ['+902321234567'],
    }),
  ).sort((a, b) => b.p - a.p);
  const haric = [{ id: 'h1', ad: 'Migros', s: 'market_gida', k: '', lat: 38.46, lon: 27.2, m: 2, h: 'Zincir / marka şubesi (migros)', ilce: 'Bornova', il: 'İzmir', kod: 'izmir/bornova', mahalle: 'Kazımdirik' }];
  return {
    etiket: 'Kazımdirik — Bornova, İzmir',
    hedef: { tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 2, mahalle: 'Kazımdirik' },
    kayitlar,
    haric,
    ozet: ozetle(kayitlar, haric.length),
    paket: '2026-12-16.0-abc123',
    veriTarihi: '2026-12-17T00:00:00Z',
    tarih: '2026-12-18T10:00:00Z',
  };
}

const kartProps = (k, ek = {}) => ({ kayit: k, ayar: AYAR, takip: null, onTakip: vi.fn(), onTeklif: vi.fn(), ...ek });

describe('IsletmeKarti', () => {
  it('IsletmeKarti: cep yoksa WhatsApp yok', () => {
    render(<IsletmeKarti {...kartProps(kayit({ t: ['+902321234567'] }))} />);
    const linkler = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(linkler.some((h) => h.startsWith('https://wa.me'))).toBe(false);
    expect(linkler).toContain('tel:+902321234567');
  });

  it('IsletmeKarti: cep varsa wa.me + mesaj', () => {
    render(<IsletmeKarti {...kartProps(kayit())} />);
    const href = screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href');
    expect(href.startsWith('https://wa.me/905321234567?text=')).toBe(true);
    const mesaj = decodeURIComponent(href.split('?text=')[1]);
    expect(mesaj).toContain(guzelAd('MAKAS ERKEK KUAFÖRÜ'));
    expect(mesaj).toContain('Örnek Dijital Ajans');
  });

  it('IsletmeKarti: çözüm ve fiyat', () => {
    const k = kayit();
    const { container } = render(<IsletmeKarti {...kartProps(k)} />);
    for (const c of cozumOner(k).slice(0, 3)) expect(container.textContent).toContain(c.ad);
    const p = paketTablosu(sektor('berber'), AYAR, onerilenPaketId(k, AYAR)).find((x) => x.onerilen);
    expect(container.textContent).toContain(p.ad);
    expect(container.textContent).toContain(p.kurulum_metin);
    expect(container.textContent).toContain(p.aylik_metin);
  });

  it('takip durumu seçilince onTakip çağrılır; Teklif düğmesi onTeklif çağırır', () => {
    const k = kayit();
    const props = kartProps(k);
    render(<IsletmeKarti {...props} />);
    fireEvent.change(screen.getByLabelText('Takip durumu'), { target: { value: 'arandi' } });
    expect(props.onTakip).toHaveBeenCalledWith(k, { durum: 'arandi', not: '' });
    fireEvent.click(screen.getByRole('button', { name: 'Teklif gönder' }));
    expect(props.onTeklif).toHaveBeenCalledWith(k);
  });

  it('veri kaynaklı linklerde yalnız http(s) adresleri bağlantı olur', () => {
    const k = kayit({ w: 'javascript:alert(1)', wt: 'kendi', so: { Instagram: 'javascript:alert(2)', Facebook: 'https://facebook.com/makas' } });
    render(<IsletmeKarti {...kartProps(k)} />);
    const linkler = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(linkler.some((h) => /^\s*javascript:/i.test(h))).toBe(false);
    expect(linkler).toContain('https://facebook.com/makas');
  });

  it('yol tarifi adres satırındadır ve Google Haritalar yön linkiyle açılır; adres yazmasa da vardır', () => {
    render(<IsletmeKarti {...kartProps(kayit())} />);
    const yol = screen.getByRole('link', { name: 'Yol tarifi' });
    expect(yol.getAttribute('href')).toBe('https://www.google.com/maps/dir/?api=1&destination=38.4601,27.201');
    expect(yol.closest('li')?.textContent).toMatch(/123 Sk\. No:4.*Kazımdirik, Bornova/);
    cleanup();
    render(<IsletmeKarti {...kartProps(kayit({ a: '', mahalle: '', ilce: '' }))} />);
    expect(screen.getByRole('link', { name: 'Yol tarifi' }).closest('li')).toBeTruthy();
  });
});

describe('SonucEkrani', () => {
  const depo = () => ({ takipKaydet: vi.fn(async () => {}) });

  it('SonucEkrani: sekmeler', () => {
    const sonuc = sonucYap(120);
    render(<SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={new Map()} depo={depo()} />);
    expect(screen.getByRole('tab', { name: `Sitesi Yok (${sonuc.ozet.webYok})` })).toBeTruthy();
    expect(screen.getByRole('tab', { name: `Sitesi Var (${sonuc.ozet.webVar})` })).toBeTruthy();
    expect(sonuc.ozet.webYok).toBeGreaterThan(50);
    expect(screen.getAllByRole('article')).toHaveLength(50);

    fireEvent.change(screen.getByLabelText('Öncelik'), { target: { value: 'sicak' } });
    const beklenen = sonuc.kayitlar.filter((k) => !k.w && k.p >= 70).length;
    const kartlar = screen.getAllByRole('article');
    expect(kartlar).toHaveLength(beklenen);
    for (const kart of kartlar) expect(Number(kart.dataset.puan)).toBeGreaterThanOrEqual(70);
  });

  it('Daha fazla göster sonraki 50 kartı çizer; Sitesi Var sekmesi yalnız siteli kayıtları gösterir', () => {
    const sonuc = sonucYap(120);
    render(<SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={new Map()} depo={depo()} />);
    fireEvent.click(screen.getByRole('button', { name: /Daha fazla göster/ }));
    expect(screen.getAllByRole('article')).toHaveLength(Math.min(100, sonuc.ozet.webYok));
    fireEvent.click(screen.getByRole('tab', { name: /Sitesi Var/ }));
    expect(screen.getAllByRole('article')).toHaveLength(sonuc.ozet.webVar);
  });

  it('ekrandan çıkıp dönünce sekme, süzgeç ve açılmış kartlar durur; yeni taramada baştan başlar', () => {
    const hafiza = new Map();
    const ac = (sonuc) =>
      render(
        <HafizaSaglayici value={hafiza}>
          <SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={new Map()} depo={depo()} />
        </HafizaSaglayici>,
      );
    const sonuc = sonucYap(180);
    ac(sonuc);
    fireEvent.click(screen.getByRole('button', { name: /Daha fazla göster/ }));
    expect(screen.getAllByRole('article')).toHaveLength(100);
    cleanup();
    ac({ ...sonuc }); // site yoklaması aynı taramanın sonucunu yeniler
    expect(screen.getAllByRole('article')).toHaveLength(100);

    fireEvent.change(screen.getByLabelText('Öncelik'), { target: { value: 'sicak' } });
    expect(screen.getAllByRole('article').length).toBeLessThanOrEqual(50); // süzgeç değişince liste baştan çizilir
    fireEvent.click(screen.getByRole('tab', { name: /Sitesi Var/ }));
    fireEvent.input(screen.getByLabelText('İşletme ara'), { target: { value: 'işletme 11' } });
    const kalan = screen.getAllByRole('article').length;
    expect(kalan).toBeLessThan(sonuc.ozet.webVar);
    cleanup();
    ac(sonuc);
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(/Sitesi Var/);
    expect(screen.getByLabelText('İşletme ara').value).toBe('işletme 11');
    expect(screen.getAllByRole('article')).toHaveLength(kalan);
    cleanup();
    ac({ ...sonuc, tarih: '2026-12-19T10:00:00Z' });
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(/Sitesi Yok/);
    expect(screen.getByLabelText('İşletme ara').value).toBe('');
  });

  it('hariç sekmesi nedeniyle listeler', () => {
    render(<SonucEkrani sonuc={sonucYap(10)} ayar={AYAR} takipler={new Map()} depo={depo()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Hariç (1)' }));
    expect(screen.getByText('Migros')).toBeTruthy();
    expect(screen.getByText(/Zincir \/ marka şubesi/)).toBeTruthy();
  });

  it('ajans ayarı uyarısı', () => {
    const { unmount } = render(<SonucEkrani sonuc={sonucYap(5)} ayar={ayarBirlestir(VARSAYILAN_AYAR, {})} takipler={new Map()} depo={depo()} />);
    expect(screen.getByText(/Ajans bilgilerinizi girin/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Ayarlar/ }).getAttribute('href')).toBe('#/ayarlar');
    unmount();
    render(<SonucEkrani sonuc={sonucYap(5)} ayar={AYAR} takipler={new Map()} depo={depo()} />);
    expect(screen.queryByText(/Ajans bilgilerinizi girin/)).toBeNull();
  });

  it('karttaki takip seçimi depoya yazılır', async () => {
    const d = depo();
    const sonuc = sonucYap(3);
    render(<SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={new Map()} depo={d} />);
    fireEvent.change(within(screen.getAllByRole('article')[0]).getByLabelText('Takip durumu'), { target: { value: 'mesaj' } });
    const ilk = sonuc.kayitlar.filter((k) => !k.w)[0];
    expect(d.takipKaydet).toHaveBeenCalledWith(ilk.id, { durum: 'mesaj', not: '' }, expect.objectContaining({ ad: guzelAd(ilk.ad), tel: '+905321234567', ilce: 'Bornova' }));
  });

  it('Olumlu ya da Kazanıldı yapılan işletmenin hangi ekrana geçtiği söylenir', async () => {
    const sonuc = sonucYap(1);
    render(
      <>
        <SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={new Map()} depo={depo()} />
        <Bildirimler />
      </>,
    );
    fireEvent.change(screen.getByLabelText('Takip durumu'), { target: { value: 'arandi' } });
    expect(screen.queryByText(/bölümüne geçti/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Takip durumu'), { target: { value: 'kazanildi' } });
    expect(screen.getByText('İşletme 0, Kazanılan bölümüne geçti.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Göster' }));
    expect(window.location.hash).toBe(`#/musteri/${sonuc.kayitlar[0].id}`);
  });

  it('teklif gönderirken elle yazılan adres, sonradan karttan durum değişince silinmez', () => {
    const depo = { takipKaydet: vi.fn(async () => {}) };
    const sonuc = sonucYap(1);
    const takipler = new Map([[sonuc.kayitlar[0].id, { durum: 'teklif', not: '', ozet: { eposta: 'patron@ornek.example', tel: '+905559998877' } }]]);
    render(<SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={takipler} depo={depo} />);
    fireEvent.change(screen.getByLabelText('Takip durumu'), { target: { value: 'olumlu' } });
    expect(depo.takipKaydet).toHaveBeenCalledWith(sonuc.kayitlar[0].id, { durum: 'olumlu', not: '' }, expect.objectContaining({ eposta: 'patron@ornek.example', tel: '+905559998877' }));
  });

  it('Excel indir: sonuç, ayar ve ekip takipleriyle dosya üretilir', async () => {
    const excelIndir = vi.fn(async () => {});
    const sonuc = sonucYap(10);
    const takipler = new Map([[sonuc.kayitlar[0].id, { durum: 'arandi', not: '' }]]);
    render(<SonucEkrani sonuc={sonuc} ayar={AYAR} takipler={takipler} depo={depo()} excelIndir={excelIndir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Excel indir' }));
    expect(await screen.findByText('Excel indirildi.')).toBeTruthy();
    expect(excelIndir).toHaveBeenCalledWith(sonuc, AYAR, { takipler });
  });

  it('Excel üretilemezse hata söylenir', async () => {
    const excelIndir = vi.fn(async () => {
      throw new Error('bellek yetmedi');
    });
    render(<SonucEkrani sonuc={sonucYap(3)} ayar={AYAR} takipler={new Map()} depo={depo()} excelIndir={excelIndir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Excel indir' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Excel oluşturulamadı: bellek yetmedi');
  });

  it('HTTPS yoklaması: yalnız sitesi olanlar yoklanır, sonuç puanları günceller, özet dürüstçe yazılır', async () => {
    const sonuc = sonucYap(30);
    const siteliler = sonuc.kayitlar.filter((k) => k.w);
    let bitir;
    const yokla = vi.fn((kayitlar, { ilerleme }) => {
      ilerleme(2, kayitlar.length);
      return new Promise((r) => {
        bitir = () => r(new Map(kayitlar.map((k, i) => [k.id, i === 0 ? 'acilmadi' : 'aciliyor'])));
      });
    });
    const onSonucGuncelle = vi.fn();
    const props = { ayar: AYAR, takipler: new Map(), depo: depo(), yokla, onSonucGuncelle };
    const { rerender } = render(<SonucEkrani sonuc={sonuc} {...props} />);
    expect(screen.getByText(/Yalnız güvenli bağlantı \(https\) denenir/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Siteleri yokla (${siteliler.length})` }));
    expect(await screen.findByText(`Yoklanıyor: 2 / ${siteliler.length}`)).toBeTruthy();
    expect(yokla.mock.calls[0][0]).toEqual(siteliler);
    bitir();
    await waitFor(() => expect(onSonucGuncelle).toHaveBeenCalledTimes(1));
    const [yeni, eski] = onSonucGuncelle.mock.calls[0];
    expect(eski).toBe(sonuc);
    expect(yeni.kayitlar.find((k) => k.id === siteliler[0].id).site).toBe('acilmadi');
    expect(yeni.yoklama).toEqual({ aciliyor: siteliler.length - 1, acilmadi: 1 });
    rerender(<SonucEkrani sonuc={yeni} {...props} />);
    expect(screen.getByText(`HTTPS yoklaması: ${siteliler.length - 1} site açıldı, 1 site açılmadı.`)).toBeTruthy();
  });

  it('sitesi olan kayıt yoksa yoklama düğmesi çıkmaz', () => {
    const sonuc = sonucYap(5);
    const sitesiz = { ...sonuc, kayitlar: sonuc.kayitlar.filter((k) => !k.w) };
    render(<SonucEkrani sonuc={{ ...sitesiz, ozet: ozetle(sitesiz.kayitlar, 1) }} ayar={AYAR} takipler={new Map()} depo={depo()} />);
    expect(screen.queryByRole('button', { name: /Siteleri yokla/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Excel indir' })).toBeTruthy();
  });
});

describe('GirisEkrani', () => {
  it('GirisEkrani: izinsiz', () => {
    const depo = { cikisYap: vi.fn(async () => {}), girisYap: vi.fn(async () => {}) };
    render(<GirisEkrani oturum={{ durum: 'izinsiz', kullanici: { eposta: 'yabanci@ornek.example', ad: 'Yabancı' }, rol: null }} depo={depo} />);
    expect(screen.getByText(/Bu hesabın erişim izni yok/)).toBeTruthy();
    expect(screen.getByText(/yabanci@ornek.example/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Çıkış yap' }));
    expect(depo.cikisYap).toHaveBeenCalled();
  });

  it('girişte Google düğmesi, hata varsa açıklaması görünür', () => {
    const depo = { cikisYap: vi.fn(), girisYap: vi.fn(async () => {}) };
    render(<GirisEkrani oturum={{ durum: 'giris', kullanici: null, rol: null, hata: 'Google girişi tamamlanamadı (auth/x).' }} depo={depo} />);
    fireEvent.click(screen.getByRole('button', { name: 'Google ile giriş yap' }));
    expect(depo.girisYap).toHaveBeenCalled();
    expect(screen.getByText(/Google girişi tamamlanamadı/)).toBeTruthy();
  });
});

describe('TaraEkrani', () => {
  let depo;
  beforeEach(() => {
    depo = { taramalariGetir: vi.fn(async () => []), taramaEkle: vi.fn(async () => {}) };
  });

  it('aynı adlı mahalleler ilçe ve il etiketiyle listelenir; seçilen mahalle taranır', async () => {
    const onSonuc = vi.fn();
    render(<TaraEkrani kaynak={fiksturKaynagi().kaynak} depo={depo} onSonuc={onSonuc} />);
    const kutu = await screen.findByLabelText('Mahalle, ilçe ya da il');
    fireEvent.input(kutu, { target: { value: 'cumhuriyet' } });
    const secenekler = await screen.findAllByRole('option');
    const metinler = secenekler.map((s) => s.textContent);
    expect(metinler.some((m) => m.includes('Cumhuriyet — Bornova, İzmir'))).toBe(true);
    expect(metinler.some((m) => m.includes('Cumhuriyet — Konak, İzmir'))).toBe(true);
    fireEvent.click(secenekler.find((s) => s.textContent.includes('Bornova')));
    expect(screen.getByText('CUMHURİYET MAH.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tara' }));
    await waitFor(() => expect(onSonuc).toHaveBeenCalled());
    const s = onSonuc.mock.calls[0][0];
    expect(s.etiket).toBe('Cumhuriyet — Bornova, İzmir');
    expect(s.kayitlar.map((k) => k.ad).sort()).toEqual(['Cumhuriyet Fırını', 'Sınır Berberi']);
    expect(depo.taramaEkle).toHaveBeenCalledWith(expect.objectContaining({ etiket: s.etiket, hedef: expect.objectContaining({ tur: 'mahalle', mahalle: 'Cumhuriyet' }) }));
  });

  it('il seçilince dosya sayısı ve boyut söylenir, onay gelmeden taranmaz', async () => {
    const onSonuc = vi.fn();
    render(<TaraEkrani kaynak={fiksturKaynagi().kaynak} depo={depo} onSonuc={onSonuc} />);
    fireEvent.input(await screen.findByLabelText('Mahalle, ilçe ya da il'), { target: { value: 'izmir' } });
    fireEvent.click((await screen.findAllByRole('option'))[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Tara' }));
    expect(screen.getByText(/2 ilçe dosyası/)).toBeTruthy();
    expect(onSonuc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Taramayı başlat' }));
    await waitFor(() => expect(onSonuc).toHaveBeenCalled());
    expect(onSonuc.mock.calls[0][0].ozet.hedef).toBe(9);
  });

  it('koordinat yapıştırılınca yarıçaplı nokta taraması kurulur (varsayılan 1 km)', async () => {
    render(<TaraEkrani kaynak={fiksturKaynagi().kaynak} depo={depo} onSonuc={vi.fn()} />);
    await screen.findByLabelText('Mahalle, ilçe ya da il');
    fireEvent.input(screen.getByLabelText('Harita linki ya da koordinat'), { target: { value: '38.46, 27.196' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bu noktayı kullan' }));
    expect(screen.getByRole('button', { name: '1 km', pressed: true })).toBeTruthy();
    expect(screen.getByText(/1 km çevresi/)).toBeTruthy();
  });

  it('tarama sırasında yeni veri yayımlandıysa "Uygulamayı yenile" düğmesi çıkar (kurulu uygulamada yenile düğmesi yoktur)', async () => {
    const yenile = vi.spyOn(sayfa, 'yenile').mockImplementation(() => {});
    try {
      const { kaynak } = fiksturKaynagi();
      render(<TaraEkrani kaynak={{ ...kaynak, ilce: async () => { throw yeniVeriHatasi(); } }} depo={depo} onSonuc={vi.fn()} />);
      fireEvent.input(await screen.findByLabelText('Mahalle, ilçe ya da il'), { target: { value: 'cumhuriyet' } });
      fireEvent.click((await screen.findAllByRole('option')).find((o) => o.textContent.includes('Bornova')));
      fireEvent.click(screen.getByRole('button', { name: 'Tara' }));
      expect((await screen.findByRole('alert')).textContent).toMatch(/yeni veri yayımlandı/);
      fireEvent.click(screen.getByRole('button', { name: 'Uygulamayı yenile' }));
      expect(yenile).toHaveBeenCalledTimes(1);
    } finally {
      yenile.mockRestore();
    }
  });

  it('bölge listesi yeni veri yüzünden açılamazsa "Tekrar dene" yerine "Uygulamayı yenile" çıkar', async () => {
    const { kaynak } = fiksturKaynagi();
    render(<TaraEkrani kaynak={{ ...kaynak, bolgeler: async () => { throw yeniVeriHatasi(); } }} depo={depo} onSonuc={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/yeni veri yayımlandı/);
    expect(screen.getByRole('button', { name: 'Uygulamayı yenile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tekrar dene' })).toBeNull();
  });

  it('veri yaşı ekranın altında yazar', async () => {
    render(<TaraEkrani kaynak={fiksturKaynagi().kaynak} depo={depo} onSonuc={vi.fn()} />);
    expect(await screen.findByText("Veri: Overture 2026-12-16, 17.12.2026'da hazırlandı")).toBeTruthy();
  });
});

describe('Sektör çözümleri, takip ve ayarlar', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(async () => {}) }, configurable: true });
  });

  it('sektör açılınca A–E bölümleri ve itirazlar görünür; Kopyala ilk mesajı kopyalar', async () => {
    render(<SektorCozumleri ayar={AYAR} />);
    fireEvent.click(screen.getByRole('button', { name: /Berber/ }));
    for (const baslik of ['A. Paket teklifi', 'B. Çözüm odaklı teklif', 'C. İlk mesaj', 'D. Takip mesajı', 'E. Başarı ölçütleri', 'İtirazlara cevaplar']) {
      expect(screen.getByRole('heading', { name: baslik })).toBeTruthy();
    }
    const c = screen.getByRole('heading', { name: 'C. İlk mesaj' }).closest('section');
    fireEvent.click(within(c).getByRole('button', { name: 'Kopyala' }));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(sektorBolumleri(sektor('berber'), AYAR).C));
  });

  it('takip ekranı kayıtları listeler, durum değişikliğini özetiyle yazar', () => {
    const ozet = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
    const takipler = new Map([
      ['x1', { durum: 'arandi', not: 'Akşam ara', ozet, guncelleyen: 'deniz@ornek.example', guncelleme: new Date(2026, 11, 18, 10, 0), gecmis: [] }],
      ['x2', { durum: 'olumsuz', not: '', ozet: { ...ozet, ad: 'Lezzet Kebap' }, guncelleyen: 'deniz@ornek.example', guncelleme: new Date(2026, 11, 17, 9, 0), gecmis: [] }],
    ]);
    const depo = { takipKaydet: vi.fn(async () => {}) };
    render(<TakipEkrani takipler={takipler} depo={depo} ayar={AYAR} />);
    const kartlar = screen.getAllByRole('article');
    expect(kartlar.map((k) => within(k).getByRole('heading').textContent)).toEqual(['Makas Erkek Kuaförü', 'Lezzet Kebap']);
    fireEvent.change(within(kartlar[0]).getByLabelText('Takip durumu'), { target: { value: 'teklif' } });
    expect(depo.takipKaydet).toHaveBeenCalledWith('x1', { durum: 'teklif', not: 'Akşam ara' }, ozet);
  });

  const EKIP = [
    { eposta: 'sahip@ornek.example', rol: 'sahip' },
    { eposta: 'ekin@ornek.example', rol: 'yonetici' },
    { eposta: 'uye@ornek.example', rol: 'uye' },
  ];
  const ayarDeposu = (ek = {}) => ({
    mod: 'firebase', ayarlariKaydet: vi.fn(async () => {}), kisiKaydet: vi.fn(async () => {}), uyeKaydet: vi.fn(async () => {}), uyeSil: vi.fn(async () => {}), cikisYap: vi.fn(),
    ekipDinle: vi.fn((cb) => {
      cb(EKIP);
      return () => {};
    }),
    ...ek,
  });
  const oturumu = (kim, rol) => ({ durum: 'hazir', kullanici: { eposta: `${kim}@ornek.example`, ad: kim }, rol });
  const satir = (eposta) => screen.getByText(eposta, { selector: '.ekip-eposta' }).closest('li');

  it('ayarlar kaydedilir; ekibi üye göremez biçimde değil, düzenleyemez biçimde görür', async () => {
    const depo = ayarDeposu();
    const { unmount } = render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturumu('sahip', 'sahip')} />);
    fireEvent.input(screen.getByLabelText('Ajans adı'), { target: { value: 'Yeni Ajans' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ayarları kaydet' }));
    await waitFor(() => expect(depo.ayarlariKaydet).toHaveBeenCalled());
    const kaydedilen = depo.ayarlariKaydet.mock.calls[0][0];
    expect(kaydedilen.ajans.ad).toBe('Yeni Ajans');
    expect(kaydedilen.teklif.fiyatlar).toEqual(AYAR.teklif.fiyatlar);
    unmount();
    render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturumu('uye', 'uye')} />);
    expect(screen.getByRole('heading', { name: 'Ekip' })).toBeTruthy();
    expect(satir('ekin@ornek.example').textContent).toContain('tam yetkili');
    expect(screen.queryByRole('button', { name: 'Ekibe ekle' })).toBeNull();
    expect(screen.queryByRole('button', { name: /ekipten çıkar|Tam yetki/ })).toBeNull();
  });

  it('sahip üye ekler, tam yetki verir ve geri alır; ekipte olan adres ikinci kez eklenmez', async () => {
    const depo = ayarDeposu();
    render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturumu('sahip', 'sahip')} />);
    const ekle = async (adres, tam = false) => {
      fireEvent.input(screen.getByLabelText('Eklenecek e-posta'), { target: { value: adres } });
      if (tam) fireEvent.click(screen.getByLabelText(/Tam yetkili olsun/));
      fireEvent.click(screen.getByRole('button', { name: 'Ekibe ekle' }));
    };
    await ekle('yeni@ornek.example');
    await waitFor(() => expect(depo.uyeKaydet).toHaveBeenLastCalledWith('yeni@ornek.example', 'uye'));
    await waitFor(() => expect(screen.getByLabelText('Eklenecek e-posta').value).toBe(''));
    await ekle('ikinci@ornek.example', true);
    await waitFor(() => expect(depo.uyeKaydet).toHaveBeenLastCalledWith('ikinci@ornek.example', 'yonetici'));
    await waitFor(() => expect(screen.getByLabelText(/Tam yetkili olsun/).checked).toBe(false));

    await ekle(' Ekin@Ornek.Example ');
    expect((await screen.findByRole('alert')).textContent).toContain('zaten ekipte');
    expect(depo.uyeKaydet).toHaveBeenCalledTimes(2);

    fireEvent.click(within(satir('uye@ornek.example')).getByRole('button', { name: 'uye@ornek.example: Tam yetki ver' }));
    await waitFor(() => expect(depo.uyeKaydet).toHaveBeenLastCalledWith('uye@ornek.example', 'yonetici'));
    fireEvent.click(within(satir('ekin@ornek.example')).getByRole('button', { name: 'ekin@ornek.example: Tam yetkiyi kaldır' }));
    await waitFor(() => expect(depo.uyeKaydet).toHaveBeenLastCalledWith('ekin@ornek.example', 'uye'));
    expect(within(satir('sahip@ornek.example')).queryByRole('button')).toBeNull();
  });

  it('tam yetkili de ekibi düzenler; sahibi ve kendini değiştiremez', async () => {
    const depo = ayarDeposu();
    render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturumu('ekin', 'yonetici')} />);
    expect(screen.getByRole('button', { name: 'Ekibe ekle' })).toBeTruthy();
    expect(within(satir('sahip@ornek.example')).queryByRole('button')).toBeNull();
    expect(within(satir('ekin@ornek.example')).queryByRole('button')).toBeNull();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    try {
      fireEvent.click(within(satir('uye@ornek.example')).getByRole('button', { name: 'uye@ornek.example adresini ekipten çıkar' }));
      await waitFor(() => expect(depo.uyeSil).toHaveBeenCalledWith('uye@ornek.example'));
    } finally {
      window.confirm.mockRestore();
    }
    expect(screen.getByText(/Giriş yapan/).textContent).toContain('(tam yetkili)');
  });

  it('herkes kendi gönderen hesabını bağlar; ortak ayarlara ve yarım kalan forma dokunulmaz', async () => {
    const bagla = vi.fn().mockResolvedValueOnce('teklif@ornek.example').mockResolvedValueOnce('baska@ornek.example');
    const depo = ayarDeposu({ eposta: { hazirla: vi.fn(), bagli: () => false, bagla } });
    const oturum = oturumu('ekin', 'uye');
    const { rerender } = render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturum} />);
    expect(depo.eposta.hazirla).toHaveBeenCalled();
    expect(screen.getAllByRole('heading', { level: 2 })[0].textContent).toBe('Teklif hangi e-postadan gitsin?'); // ayarların başında
    fireEvent.input(screen.getByLabelText('Ajans adı'), { target: { value: 'Yarım kalan ad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Google hesabını bağla' }));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenCalledWith({ gonderen: 'teklif@ornek.example', hesaplar: ['teklif@ornek.example'] }));
    expect(bagla).toHaveBeenCalledWith('');
    expect(depo.ayarlariKaydet).not.toHaveBeenCalled();
    rerender(<AyarlarEkrani ayar={AYAR} kisi={{ gonderen: 'teklif@ornek.example', hesaplar: ['teklif@ornek.example'] }} depo={depo} oturum={oturum} />);
    expect(screen.getByLabelText('teklif@ornek.example').checked).toBe(true);
    expect(screen.getByLabelText('Ajans adı').value).toBe('Yarım kalan ad');
    fireEvent.click(screen.getByRole('button', { name: 'Başka hesap ekle' }));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenLastCalledWith({ gonderen: 'baska@ornek.example', hesaplar: ['baska@ornek.example', 'teklif@ornek.example'] }));
  });

  it('bağlanmış hesaplar arasında geçilir, istenmeyen listeden çıkarılır', async () => {
    const depo = ayarDeposu({ eposta: { hazirla: vi.fn(), bagli: () => false, bagla: vi.fn() } });
    const kisi = { gonderen: 'a@ornek.example', hesaplar: ['a@ornek.example', 'b@ornek.example'] };
    render(<AyarlarEkrani ayar={AYAR} kisi={kisi} depo={depo} oturum={oturumu('ekin', 'uye')} />);
    fireEvent.click(screen.getByLabelText('b@ornek.example'));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenLastCalledWith({ gonderen: 'b@ornek.example', hesaplar: ['b@ornek.example', 'a@ornek.example'] }));
    fireEvent.click(screen.getByRole('button', { name: 'a@ornek.example hesabını listeden çıkar' }));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenLastCalledWith({ gonderen: 'b@ornek.example', hesaplar: ['b@ornek.example'] }));
    expect(depo.eposta.bagla).not.toHaveBeenCalled();
  });

  it('kişi tekliflerde görünecek adını ve telefonunu yazar; yalnız kendi kaydına yazılır', async () => {
    const depo = ayarDeposu({ eposta: { hazirla: vi.fn(), bagli: () => false, bagla: vi.fn() } });
    render(<AyarlarEkrani ayar={AYAR} kisi={{ gonderen: null, hesaplar: [], imza: { yetkili: 'Ekin', unvan: '', telefon: '', e_posta: '' } }} depo={depo} oturum={oturumu('ekin', 'uye')} />);
    const kutu = screen.getByRole('group', { name: 'Tekliflerde sizin adınız' });
    expect(within(kutu).getByLabelText('Adınız soyadınız').value).toBe('Ekin');
    expect(within(kutu).getByLabelText('Telefonunuz').placeholder).toBe('0555 000 00 00'); // boşken ajansınki yazar
    fireEvent.input(within(kutu).getByLabelText('Adınız soyadınız'), { target: { value: ' Ekin Örnek ' } });
    fireEvent.input(within(kutu).getByLabelText('Telefonunuz'), { target: { value: '0533 111 11 11' } });
    fireEvent.click(within(kutu).getByRole('button', { name: 'Bilgilerimi kaydet' }));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenCalledWith({ imza: { yetkili: 'Ekin Örnek', unvan: '', telefon: '0533 111 11 11', e_posta: '' } }));
    expect(depo.ayarlariKaydet).not.toHaveBeenCalled();
    expect(await screen.findByText('Bilgileriniz kaydedildi.')).toBeTruthy();
  });

  it('hesap bağlanamazsa nedeni ve çözüm sayfası söylenir', async () => {
    const hata = Object.assign(new Error('Google penceresi tamamlanmadan kapandı.'), { baglanti: 'https://console.cloud.google.com/auth/audience' });
    const depo = ayarDeposu({ eposta: { hazirla: vi.fn(), bagli: () => false, bagla: vi.fn(async () => { throw hata; }) } });
    render(<AyarlarEkrani ayar={AYAR} depo={depo} oturum={oturumu('uye', 'uye')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Google hesabını bağla' }));
    const uyari = await screen.findByRole('alert');
    expect(uyari.textContent).toContain('Google penceresi tamamlanmadan kapandı.');
    expect(within(uyari).getByRole('link', { name: 'Google sayfasını aç' }).getAttribute('href')).toBe(hata.baglanti);
    expect(depo.kisiKaydet).not.toHaveBeenCalled();
  });
});

describe('Uygulama', () => {
  const dinle = (deger) => (cb) => {
    cb(deger);
    return () => {};
  };
  const depo = (oturum, { takipler = new Map(), musteriler = new Map(), hareketler = [], teklifler = [] } = {}) => ({
    mod: 'yerel',
    oturumDinle: dinle(oturum),
    ayarlariDinle: dinle(null),
    kisiDinle: dinle(null),
    takipleriDinle: dinle(takipler),
    musterileriDinle: dinle(musteriler),
    hareketleriDinle: dinle(hareketler),
    teklifleriDinle: dinle(teklifler),
    basvurulariDinle: (cb) => (cb([]), () => {}),
    taramalariGetir: async () => [],
    girisYap: vi.fn(),
    cikisYap: vi.fn(),
  });

  it('hazır oturumda Tara ekranı açılır; satış adımları ana menüde, Sektörler ve Ayarlar ayrı menüdedir', async () => {
    render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />);
    const linkler = (ad) => within(screen.getByRole('navigation', { name: ad })).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]);
    expect(linkler('Ana menü')).toEqual([
      ['Tara', '#/'],
      ['Takip', '#/takip'],
      ['Olumlu', '#/olumlu'],
      ['Kazanılan', '#/kazanilan'],
      ['Muhasebe', '#/muhasebe'],
    ]);
    expect(linkler('Diğer sayfalar')).toEqual([['Sektörler', '#/sektorler'], ['Ayarlar', '#/ayarlar']]);
    expect(await screen.findByLabelText('Mahalle, ilçe ya da il')).toBeTruthy();
  });

  it('menüde geciken ve bugün vadesi gelen ödemelerin sayısı görünür', () => {
    const odeme = (id, ek) => ({
      id, tur: 'gelir', durum: 'bekliyor', tutar: 100_00, vade: '2020-01-01', odemeTarihi: '', yontem: '', kategori: 'aylik', aciklama: '', kdvOrani: 20,
      musteriId: 'x', musteriAd: 'X', kaynak: 'plan', ...ek,
    });
    const hareketler = [
      odeme('gecikti', {}),
      odeme('bugun', { vade: gunYaz() }),
      odeme('ileride', { vade: '2999-01-01' }),
      odeme('odendi', { durum: 'odendi', odemeTarihi: '2020-01-01' }),
      odeme('gider', { tur: 'gider', kategori: 'reklam' }),
    ];
    render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' }, { hareketler })} kaynak={fiksturKaynagi().kaynak} />);
    const menu = screen.getByRole('navigation', { name: 'Ana menü' });
    expect(within(menu).getByRole('link', { name: 'Kazanılan, 2 ödemenin günü geldi' })).toBeTruthy();
  });

  it('#/teklif/<id>: sayfa yenilense de son tarama yeniden yapılıp teklif açılır; bilinmeyen kimlikte uyarı', async () => {
    sessionStorage.setItem('isletme-radari:son-tarama', JSON.stringify({ hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [] }));
    window.location.hash = '#/teklif/00000001eeee4fff';
    try {
      render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />);
      expect(await screen.findByRole('button', { name: 'Numara al ve kaydet' })).toBeTruthy();
      expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^Makas Erkek Kuaförü için /);
      window.location.hash = '#/teklif/ffffffffffffffff';
      expect(await screen.findByText(/son taramada bulunamadı/)).toBeTruthy();
    } finally {
      sessionStorage.clear();
    }
  });

  it('yoklama sürerken yeni tarama yapılırsa eski yoklamanın sonucu yeni taramanın üstüne yazılmaz', async () => {
    sessionStorage.setItem('isletme-radari:son-tarama', JSON.stringify({ hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [] }));
    const bekleyen = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise((coz) => bekleyen.push(coz))));
    window.location.hash = '#/sonuc';
    try {
      const d = { ...depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' }), taramaEkle: vi.fn(async () => {}) };
      render(<Uygulama depo={d} kaynak={fiksturKaynagi().kaynak} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Siteleri yokla (1)' }));
      await waitFor(() => expect(bekleyen).toHaveLength(1));
      window.location.hash = '#/';
      fireEvent.input(await screen.findByLabelText('Mahalle, ilçe ya da il'), { target: { value: 'cumhuriyet' } });
      fireEvent.click((await screen.findAllByRole('option')).find((o) => o.textContent.includes('Konak')));
      fireEvent.click(screen.getByRole('button', { name: 'Tara' }));
      const baslik = 'Cumhuriyet — Konak, İzmir tarama sonucu';
      expect((await screen.findByRole('heading', { level: 1, name: baslik })).textContent).toBe(baslik);
      await act(async () => {
        bekleyen[0]({ ok: true });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(baslik);
    } finally {
      vi.unstubAllGlobals();
      sessionStorage.clear();
    }
  });

  it('ilk çizimle adres dinleyicisinin bağlanması arasında değişen adres kaçırılmaz', async () => {
    window.location.hash = '#/takip';
    const kok = document.body.appendChild(document.createElement('div'));
    try {
      // act() dışında çizildiği için etkiler (hashchange dinleyicisi) henüz bağlanmadı.
      preactRender(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />, kok);
      // Adres bu arada değişir ve haber veren olay kaçar (replaceState hiç hashchange göndermez).
      history.replaceState(null, '', '#/');
      expect(await within(kok).findByLabelText('Mahalle, ilçe ya da il')).toBeTruthy();
    } finally {
      preactRender(null, kok);
      kok.remove();
    }
  });

  const hazir = { durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' };
  const MAKAS = '00000001eeee4fff';
  const makasTakibi = (ek = {}) => ({
    durum: 'gorusuldu', not: '', guncelleyen: 'yerel', guncelleme: new Date(2026, 11, 20), gecmis: [],
    ozet: { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' }, ...ek,
  });

  it('takipteki işletmenin teklifi tarama yapmadan açılır; geri linki gelinen ekrana döner', async () => {
    window.location.hash = '#/takip';
    const { kaynak, istekler } = fiksturKaynagi();
    render(<Uygulama depo={depo(hazir, { takipler: new Map([[MAKAS, makasTakibi()]]) })} kaynak={kaynak} />);
    await screen.findByRole('heading', { level: 1, name: 'Takip' });
    window.location.hash = `#/teklif/${MAKAS}`;
    expect((await screen.findByRole('heading', { level: 1, name: 'Makas Erkek Kuaförü için teklif' })).textContent).toBeTruthy();
    expect(screen.getByLabelText('E-posta adresi').value).toBe('makas@ornek.example');
    expect(screen.getByRole('link', { name: 'Takibe dön' }).getAttribute('href')).toBe('#/takip');
    expect(within(screen.getByRole('navigation', { name: 'Ana menü' })).getByRole('link', { name: 'Takip' }).getAttribute('aria-current')).toBe('page');
    expect(istekler.filter((u) => u.includes('/ilce/'))).toHaveLength(1); // yalnız kendi ilçesinin dosyası okunur
  });

  it('sayfa teklif ekranında yenilenirse geri linki işletmenin bulunduğu ekrana gider', async () => {
    const tablo = [
      ['gorusuldu', 'Takibe dön', '#/takip'],
      ['olumlu', 'Olumlu listesine dön', '#/olumlu'],
      ['kazanildi', 'Müşteri kartına dön', `#/musteri/${MAKAS}`],
    ];
    for (const [durum, ad, adres] of tablo) {
      window.location.hash = `#/teklif/${MAKAS}`;
      render(<Uygulama depo={depo(hazir, { takipler: new Map([[MAKAS, makasTakibi({ durum })]]) })} kaynak={fiksturKaynagi().kaynak} />);
      expect((await screen.findByRole('link', { name: ad })).getAttribute('href')).toBe(adres);
      cleanup();
    }
  });

  it('kayıtlar gelmeden "yok" denmez', async () => {
    let takipGeldi;
    const d = { ...depo(hazir), takipleriDinle: (cb) => { takipGeldi = cb; return () => {}; } };
    for (const [adres, bos] of [['#/takip', /Süren görüşme yok/], ['#/olumlu', /Olumlu dönen işletme yok/], ['#/kazanilan', /Henüz kazanılan müşteri yok/], ['#/musteri/x', /bulunamadı/]]) {
      window.location.hash = adres;
      render(<Uygulama depo={d} kaynak={fiksturKaynagi().kaynak} />);
      expect(await screen.findByText('Kayıtlar yükleniyor…')).toBeTruthy();
      expect(screen.queryByText(bos)).toBeNull();
      await act(async () => takipGeldi(new Map()));
      expect(await screen.findByText(bos)).toBeTruthy();
      cleanup();
    }
  });

  it('veride bulunamayan işletmeye de teklif verilir; takip bilgisi sonradan gelirse ekran kendiliğinden açılır', async () => {
    window.location.hash = '#/teklif/ffffffffffffffff';
    let takipGeldi;
    const d = { ...depo(hazir), takipleriDinle: (cb) => { takipGeldi = cb; return () => {}; } };
    render(<Uygulama depo={d} kaynak={fiksturKaynagi().kaynak} />);
    expect(await screen.findByText('Kayıtlar yükleniyor…')).toBeTruthy();
    await act(async () => takipGeldi(new Map([['ffffffffffffffff', makasTakibi()]])));
    expect(await screen.findByRole('heading', { level: 1, name: 'Makas Erkek Kuaförü için teklif' })).toBeTruthy();
    expect(document.querySelector('.teklif-belge').textContent).not.toMatch(/Mevcut Dijital Durumunuz/);
  });

  describe('listeye dönüş', () => {
    let kaydir;
    beforeEach(() => {
      kaydir = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
      window.scrollY = 0;
      sessionStorage.clear();
    });
    /** Ekran y kadar kaydırılmışken adres değişir; yeni ekranın başlığı beklenir. */
    async function gec(y, adres, baslik) {
      window.scrollY = y;
      window.location.hash = adres;
      await screen.findByRole('heading', { level: 1, name: baslik });
    }

    it('teklif ekranından dönünce sonuç bırakıldığı yerden sürer; menüden gelince baştan açılır', async () => {
      sessionStorage.setItem('isletme-radari:son-tarama', JSON.stringify({ hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [] }));
      window.location.hash = '#/sonuc';
      render(<Uygulama depo={{ ...depo(hazir), taramaEkle: vi.fn(async () => {}) }} kaynak={fiksturKaynagi().kaynak} />);
      fireEvent.click(await screen.findByRole('tab', { name: /Sitesi Var/ }));
      fireEvent.click(screen.getByRole('tab', { name: /Sitesi Yok/ }));
      fireEvent.input(screen.getByLabelText('İşletme ara'), { target: { value: 'makas' } });

      await gec(1840, `#/teklif/${MAKAS}`, 'Makas Erkek Kuaförü için teklif');
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
      await gec(300, '#/sonuc', /tarama sonucu/);
      expect(kaydir).toHaveBeenLastCalledWith(0, 1840);
      expect(screen.getByLabelText('İşletme ara').value).toBe('makas');
      expect(screen.getAllByRole('article')).toHaveLength(1);

      await gec(700, '#/takip', 'Takip');
      await gec(50, '#/sonuc', /tarama sonucu/);
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
    });

    it('takip süzgeci de durur', async () => {
      const takipler = new Map([
        [MAKAS, makasTakibi({ durum: 'arandi' })],
        ['ffffffffffffffff', makasTakibi({ durum: 'teklif', ozet: { ...makasTakibi().ozet, ad: 'Körfez Balık' } })],
      ]);
      window.location.hash = '#/takip';
      render(<Uygulama depo={depo(hazir, { takipler })} kaynak={fiksturKaynagi().kaynak} />);
      fireEvent.change(await screen.findByLabelText('Durum'), { target: { value: 'arandi' } });
      expect(screen.getAllByRole('article')).toHaveLength(1);
      await gec(420, `#/teklif/${MAKAS}`, 'Makas Erkek Kuaförü için teklif');
      await gec(0, '#/takip', 'Takip');
      expect(screen.getByLabelText('Durum').value).toBe('arandi');
      expect(kaydir).toHaveBeenLastCalledWith(0, 420);
    });

    it('listeden karta, karttan teklife gidilip geri gelinince her ekran kendi yerinde açılır', async () => {
      const takipler = new Map([[MAKAS, makasTakibi({ durum: 'kazanildi' })]]);
      window.location.hash = '#/kazanilan';
      render(<Uygulama depo={depo(hazir, { takipler })} kaynak={fiksturKaynagi().kaynak} />);
      await screen.findByRole('heading', { level: 1, name: 'Kazanılan' });
      await gec(900, `#/musteri/${MAKAS}`, 'Makas Erkek Kuaförü');
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
      await gec(450, `#/teklif/${MAKAS}`, 'Makas Erkek Kuaförü için teklif');
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
      await gec(10, `#/musteri/${MAKAS}`, 'Makas Erkek Kuaförü');
      expect(kaydir).toHaveBeenLastCalledWith(0, 450);
      await gec(460, '#/kazanilan', 'Kazanılan');
      expect(kaydir).toHaveBeenLastCalledWith(0, 900);
      // Karttan menüyle başka ekrana geçilirse o ekran baştan açılır, eski yer de unutulur.
      await gec(900, `#/musteri/${MAKAS}`, 'Makas Erkek Kuaförü');
      await gec(0, '#/muhasebe', 'Muhasebe');
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
      await gec(5, '#/kazanilan', 'Kazanılan');
      expect(kaydir).toHaveBeenLastCalledWith(0, 0);
    });
  });

  it('daha önce gönderilen teklif, teklif ekranında listelenir', async () => {
    window.location.hash = `#/teklif/${MAKAS}`;
    const teklifler = [{
      no: 'TKL-2026-0003', isletmeId: MAKAS, isletme: 'Makas Erkek Kuaförü', paket: 'premium', paketAdi: 'Premium', kurulum: 24000, aylik: 1200, paraBirimi: 'TL',
      tarih: '20.12.2026', gecerlilik: '04.01.2027', gonderimler: [],
    }];
    render(<Uygulama depo={depo(hazir, { takipler: new Map([[MAKAS, makasTakibi()]]), teklifler })} kaynak={fiksturKaynagi().kaynak} />);
    expect((await screen.findByRole('list', { name: 'Önceki teklifler' })).textContent).toMatch(/TKL-2026-0003.*Premium: 24\.000 TL/);
    expect(screen.getByLabelText('Premium kurulum fiyatı').value).toBe('24.000');
  });

  it('teklif, gönderen kişinin kendi adı ve hesabıyla hazırlanır; ajans ayarları ekranında ortak bilgiler durur', async () => {
    const d = depo({ ...hazir, kullanici: { eposta: 'ekin@ornek.example', ad: 'Ekin' }, rol: 'uye' }, { takipler: new Map([[MAKAS, makasTakibi()]]) });
    d.ayarlariDinle = dinle({ ajans: AYAR.ajans, gonderim: { eposta: 'sahip@ornek.example' } });
    d.kisiDinle = dinle({ gonderen: 'ekin@ornek.example', hesaplar: ['ekin@ornek.example'], imza: { yetkili: 'Ekin Örnek', unvan: '', telefon: '0533 111 11 11', e_posta: '' } });
    d.eposta = { hazirla: vi.fn(), bagli: () => false, bagla: vi.fn() };
    window.location.hash = `#/teklif/${MAKAS}`;
    render(<Uygulama depo={d} kaynak={fiksturKaynagi().kaynak} />);
    expect((await screen.findByLabelText('Mesaj')).value).toContain('Merhaba, ben Ekin Örnek (Örnek Dijital Ajans).');
    const belge = screen.getByRole('region', { name: 'Müşterinin göreceği teklif' });
    expect(belge.textContent).toContain('0533 111 11 11');
    expect(belge.textContent).not.toContain('Deniz Yılmaz');
    fireEvent.input(screen.getByLabelText('E-posta adresi'), { target: { value: 'makas@ornek.example' } });
    expect(screen.getByText(/ekin@ornek\.example adresinden gider/)).toBeTruthy();
    window.location.hash = '#/ayarlar';
    expect((await screen.findByLabelText('Yetkili adı soyadı')).value).toBe('Deniz Yılmaz');
  });

  it('hesap değişince önceki kişinin gönderen adresi ekranda kalmaz', async () => {
    let oturumCb;
    const kisiler = [];
    const d = { ...depo(hazir, { takipler: new Map([[MAKAS, makasTakibi()]]) }), eposta: { hazirla: vi.fn(), bagli: () => false, bagla: vi.fn() } };
    d.oturumDinle = (cb) => {
      oturumCb = cb;
      cb({ durum: 'hazir', kullanici: { eposta: 'a@ornek.example', ad: 'A' }, rol: 'uye' });
      return () => {};
    };
    d.kisiDinle = (cb) => {
      kisiler.push(cb);
      return () => {};
    };
    window.location.hash = `#/teklif/${MAKAS}`;
    render(<Uygulama depo={d} kaynak={fiksturKaynagi().kaynak} />);
    fireEvent.input(await screen.findByLabelText('E-posta adresi'), { target: { value: 'makas@ornek.example' } });
    act(() => kisiler[0]({ gonderen: 'a@ornek.example', hesaplar: ['a@ornek.example'] }));
    expect(screen.getByText(/a@ornek\.example adresinden gider/)).toBeTruthy();
    act(() => oturumCb({ durum: 'hazir', kullanici: { eposta: 'b@ornek.example', ad: 'B' }, rol: 'uye' }));
    await waitFor(() => expect(kisiler).toHaveLength(2));
    await waitFor(() => expect(screen.queryByText(/a@ornek\.example adresinden gider/)).toBeNull());
  });

  it('site yoklaması biterken yazılmakta olan fiyat ve mesaj kaybolmaz', async () => {
    sessionStorage.setItem('isletme-radari:son-tarama', JSON.stringify({ hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [] }));
    const bekleyen = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise((coz) => bekleyen.push(coz))));
    window.location.hash = '#/sonuc';
    try {
      render(<Uygulama depo={{ ...depo(hazir), taramaEkle: vi.fn(async () => {}) }} kaynak={fiksturKaynagi().kaynak} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Siteleri yokla (1)' }));
      await waitFor(() => expect(bekleyen).toHaveLength(1));
      window.location.hash = `#/teklif/${MAKAS}`;
      const kutu = await screen.findByLabelText('Profesyonel kurulum fiyatı');
      fireEvent.input(kutu, { target: { value: '12.750' } });
      fireEvent.input(screen.getByLabelText('Mesaj'), { target: { value: 'Kendi mesajım' } });
      await act(async () => bekleyen[0]({ ok: true, status: 200, type: 'opaque' }));
      expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('12.750');
      expect(screen.getByLabelText('Mesaj').value).toBe('Kendi mesajım');
      expect(screen.getByRole('link', { name: 'Sonuca dön' })).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
      sessionStorage.clear();
    }
  });

  it('sayfa yenilenince son tarama yeni veri yüzünden yapılamazsa "Uygulamayı yenile" düğmesi çıkar', async () => {
    sessionStorage.setItem('isletme-radari:son-tarama', JSON.stringify({ hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [] }));
    window.location.hash = '#/sonuc';
    try {
      const { kaynak } = fiksturKaynagi();
      render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={{ ...kaynak, ilce: async () => { throw yeniVeriHatasi(); } }} />);
      expect((await screen.findByRole('alert')).textContent).toMatch(/yeni veri yayımlandı/);
      expect(screen.getByRole('button', { name: 'Uygulamayı yenile' })).toBeTruthy();
    } finally {
      sessionStorage.clear();
    }
  });

  it('menüden ekran değişince odak yeni ekranın başlığına geçer (ekran okuyucu duyurur)', async () => {
    render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />);
    within(screen.getByRole('navigation', { name: 'Ana menü' })).getByRole('link', { name: 'Takip' }).focus();
    window.location.hash = '#/takip';
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Takip' })));
  });

  it('Safari düğmeye basılınca odağı içerik alanına verir; ekran değişince odak yine yeni başlığa geçer', async () => {
    render(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />);
    await screen.findByLabelText('Mahalle, ilçe ya da il');
    screen.getByRole('main').focus();
    expect(document.activeElement).toBe(screen.getByRole('main'));
    window.location.hash = '#/takip';
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Takip' })));
  });

  it('ekran çizilir çizilmez dokunulan kutunun odağı elinden alınmaz', async () => {
    window.location.hash = '#/takip';
    const kok = document.body.appendChild(document.createElement('div'));
    try {
      preactRender(<Uygulama depo={depo({ durum: 'hazir', kullanici: { eposta: 'yerel', ad: 'Bu cihaz' }, rol: 'sahip' })} kaynak={fiksturKaynagi().kaynak} />, kok);
      await within(kok).findByRole('heading', { level: 1, name: 'Takip' });
      // Menüden Tara'ya geçilir; ekran çizildi, ertelenen etkiler daha çalışmadı.
      history.replaceState(null, '', '#/');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      await Promise.resolve();
      // Kişi o anda kutuya dokunup yazmaya başlar.
      const kutu = within(kok).getByLabelText('Mahalle, ilçe ya da il');
      kutu.focus();
      kutu.value = 'kazimdirik';
      kutu.dispatchEvent(new Event('input', { bubbles: true }));
      await waitFor(() => expect(within(kok).getAllByRole('option').length).toBeGreaterThan(0));
      expect(document.activeElement).toBe(kutu);
    } finally {
      preactRender(null, kok);
      kok.remove();
    }
  });

  it('giriş yapılmamışsa giriş ekranı gelir', () => {
    render(<Uygulama depo={depo({ durum: 'giris', kullanici: null, rol: null })} kaynak={fiksturKaynagi().kaynak} />);
    expect(screen.getByRole('button', { name: 'Google ile giriş yap' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Ana menü' })).toBeNull();
  });
});
