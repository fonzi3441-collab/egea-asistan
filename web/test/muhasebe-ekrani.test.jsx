// @vitest-environment jsdom
// Muhasebe ekranı: yazarkasa (ay, grafik, fiş), defter, gelir/gider penceresi. Gerçek yerel depo ile.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { yerelDepo } from '../src/depo/yerel.js';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { odemePlani } from '../src/lib/musteri.js';
import { MuhasebeEkrani } from '../src/ui/MuhasebeEkrani.jsx';
import { Uygulama } from '../src/ui/Uygulama.jsx';
import { fiksturKaynagi } from './yardimci.js';

const MAKAS = '00000001eeee4fff';
const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
const SOZLESME = {
  donem: 1, baslangic: '2026-11-26', bitis: '2027-11-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: '', kapsam: '',
  kurulum: 1000000, taksit: 2, aylik: 100000, odemeGunu: 5, kdv: 'haric', kdvOrani: 20,
};
const elle = (id, ek) => ({
  id, tur: 'gider', durum: 'odendi', tutar: 36000, vade: '2026-12-10', odemeTarihi: '2026-12-10', yontem: 'kart', kategori: 'hosting', aciklama: '', kdvOrani: 20,
  musteriId: '', musteriAd: '', kaynak: 'elle', ...ek,
});

let depo;
function bellek() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
const hareketler = () => {
  let deger;
  depo.hareketleriDinle((d) => {
    deger = d;
  })();
  return deger;
};
const kayit = (id) => hareketler().find((h) => h.id === id);

/** Aralık: 3.000 TL gelir, 1.860 TL gider; geciken bir aylık, bugünkü taksit, ödenecek ofis gideri. */
async function ornekVeri() {
  await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
  const m = { ozet: OZET, sozlesme: SOZLESME, dipnot: '', kazanma: '2026-11-26' };
  await depo.musteriKaydet(MAKAS, m);
  const [ilkTaksit, ...plan] = odemePlani(MAKAS, m);
  await depo.hareketleriYaz({
    yaz: [
      { ...ilkTaksit, durum: 'odendi', odemeTarihi: '2026-11-27', yontem: 'havale' },
      ...plan,
      elle('logo', { tur: 'gelir', tutar: 300000, vade: '2026-12-15', odemeTarihi: '2026-12-15', yontem: 'havale', kategori: 'ek_is', aciklama: 'Logo tasarımı' }),
      elle('hosting'),
      elle('reklam', { tutar: 150000, vade: '2026-12-20', odemeTarihi: '2026-12-20', kategori: 'reklam', aciklama: 'Instagram reklamı' }),
      elle('ofis', { tutar: 40000, vade: '2026-12-30', odemeTarihi: '', durum: 'bekliyor', yontem: '', kategori: 'ofis', aciklama: 'İnternet faturası' }),
    ],
  });
}

async function ac(adres = '#/muhasebe') {
  window.location.hash = adres;
  render(<Uygulama depo={depo} kaynak={fiksturKaynagi().kaynak} />);
  await screen.findByRole('heading', { level: 1 });
}
const metin = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const dugme = (ad, nerede = screen) => nerede.getByRole('button', { name: ad });
const yaz = (etiket, value, nerede = screen) => fireEvent.input(nerede.getByLabelText(etiket), { target: { value } });
const sec = (etiket, value, nerede = screen) => fireEvent.change(nerede.getByLabelText(etiket), { target: { value } });
const pencere = () => within(screen.getByRole('dialog'));
const fis = () => {
  const satirlar = [...screen.getByRole('region', { name: /özeti$/ }).querySelectorAll('dl > div')];
  return Object.fromEntries(satirlar.map((d) => [metin(d.querySelector('dt')), metin(d.querySelector('dd'))]));
};
const defter = (ad) => {
  const liste = screen.queryByRole('list', { name: ad });
  return liste ? within(liste).getAllByRole('listitem').map((li) => metin(li.querySelector('.kayit-ne button'))) : [];
};
const satir = (ad) => within(screen.getAllByRole('listitem').find((li) => li.querySelector('.kayit-ne')?.textContent.includes(ad)));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 14, 0), toFake: ['Date'] });
  depo = yerelDepo({ depolama: bellek() });
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('ayın fişi ve defteri', () => {
  beforeEach(ornekVeri);

  it('fişteki tutarlar altındaki defterle aynıdır', async () => {
    await ac();
    expect(screen.getByRole('heading', { level: 2, name: 'Aralık 2026' })).toBeTruthy();
    expect(fis()).toEqual({
      'Tahsil edilen': '3.000 TL', Gider: '1.860 TL', Net: '1.140 TL', Alınacak: '6.000 TL', Geciken: '1.200 TL', 'Ödenecek gider': '400 TL',
      'Hesaplanan KDV': '500 TL', 'İndirilecek KDV': '310 TL', 'Ödenecek KDV': '190 TL',
    });
    expect(defter('Bekleyen kayıtlar')).toEqual(['Makas Erkek Kuaförü', 'Makas Erkek Kuaförü', 'İnternet faturası']);
    expect(defter('Gerçekleşen kayıtlar')).toEqual(['Instagram reklamı', 'Logo tasarımı', 'Alan adı ve barındırma']);
    expect(screen.getByText(/mali değeri yoktur/)).toBeTruthy();
  });

  it('ay oklarla ve grafikteki sütunla değişir, bu aya dönülür', async () => {
    await ac();
    fireEvent.click(dugme('Önceki ay'));
    await waitFor(() => expect(fis()).toMatchObject({ 'Tahsil edilen': '6.000 TL', Gider: '0 TL', Net: '6.000 TL' }));
    expect(fis()).not.toHaveProperty('Geciken');
    expect(defter('Gerçekleşen kayıtlar')).toEqual(['Makas Erkek Kuaförü']);
    const grafik = within(screen.getByRole('group', { name: 'Son altı ayın geliri ve gideri' }));
    expect(grafik.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Temmuz 2026, kayıt yok', 'Ağustos 2026, kayıt yok', 'Eylül 2026, kayıt yok', 'Ekim 2026, kayıt yok',
      'Kasım 2026, gelir 6.000 TL, gider 0 TL', 'Aralık 2026, gelir 3.000 TL, gider 1.860 TL',
    ]);
    expect(dugme(/^Kasım 2026/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(dugme(/^Aralık 2026/));
    await waitFor(() => expect(fis().Net).toBe('1.140 TL'));
    fireEvent.click(dugme('Sonraki ay'));
    await waitFor(() => expect(fis()).toEqual({ 'Tahsil edilen': '0 TL', Gider: '0 TL', Net: '0 TL', Alınacak: '1.200 TL' }));
    fireEvent.click(dugme('Bu aya dön'));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Aralık 2026' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Bu aya dön' })).toBeNull();
  });

  it('grafik tablo olarak da okunur; ay tuşları tabloda da çalışır', async () => {
    await ac();
    fireEvent.click(dugme('Tablo'));
    const satirlar = within(await screen.findByRole('table', { name: 'Son altı ayın geliri ve gideri' })).getAllByRole('row').map((r) => [...r.children].map(metin));
    expect(satirlar[0]).toEqual(['Ay', 'Gelir', 'Gider', 'Net']);
    expect(satirlar.slice(-2)).toEqual([['Kasım 2026', '6.000 TL', '0 TL', '6.000 TL'], ['Aralık 2026', '3.000 TL', '1.860 TL', '1.140 TL']]);
    fireEvent.click(dugme(/^Kasım 2026/));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kasım 2026' })).toBeTruthy());
    fireEvent.click(dugme('Grafik'));
    await waitFor(() => expect(screen.queryByRole('table')).toBeNull());
  });

  it('fişin başında ajansın adı yazar; ad girilmemişse uygulamanınki', async () => {
    await ac();
    const baslik = () => metin(screen.getByRole('region', { name: 'Aralık 2026 özeti' }).querySelector('.fis-baslik'));
    expect(baslik()).toBe('İşletme RadarıAralık 2026');
    await depo.ayarlariKaydet({ ajans: { ad: 'Deneme Ajans' } });
    await waitFor(() => expect(baslik()).toBe('Deneme AjansAralık 2026'));
  });

  it('uzun defterin başı görünür, kalanı açılır', async () => {
    await depo.hareketleriYaz({ yaz: Array.from({ length: 60 }, (_, i) => elle(`cok${i}`, { aciklama: `Yol ${i}`, kategori: 'ulasim', tutar: 100 })) });
    await ac();
    expect(defter('Gerçekleşen kayıtlar')).toHaveLength(50);
    fireEvent.click(dugme('Kalan 13 kaydı göster'));
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toHaveLength(63));
  });

  it('defter türe ve yazıya göre süzülür, toplamları da değişir', async () => {
    await ac();
    expect(screen.getByText('Gelir 3.000 TL, gider 1.860 TL')).toBeTruthy();
    fireEvent.click(dugme('Gider', within(screen.getByRole('group', { name: 'Hangi kayıtlar?' }))));
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toEqual(['Instagram reklamı', 'Alan adı ve barındırma']));
    expect(defter('Bekleyen kayıtlar')).toEqual(['İnternet faturası']);
    yaz('Defterde ara', 'BARINDIRMA');
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toEqual(['Alan adı ve barındırma']));
    expect(screen.getByText('Gider 360 TL')).toBeTruthy();
    expect(fis().Gider).toBe('1.860 TL'); // fiş ayın tamamıdır
    yaz('Defterde ara', 'yok böyle bir şey');
    expect(await screen.findByText(/uyan kayıt yok/)).toBeTruthy();
  });

  it('bekleyen ödeme defterden işlenir; fiş hemen güncellenir', async () => {
    await ac();
    fireEvent.click(dugme('Ödendi', satir('İnternet faturası')));
    expect(pencere().getByRole('heading', { name: 'Ödeme yapıldı' })).toBeTruthy();
    fireEvent.click(dugme('Ödemeyi kaydet', pencere()));
    await waitFor(() => expect(kayit('ofis')).toMatchObject({ durum: 'odendi', odemeTarihi: '2026-12-26' }));
    await waitFor(() => expect(fis()).toMatchObject({ Gider: '2.260 TL', Net: '740 TL' }));
    expect(fis()).not.toHaveProperty('Ödenecek gider');
    const [geciken] = screen.getAllByRole('button', { name: 'Ödeme alındı' });
    fireEvent.click(geciken);
    expect(pencere().getByText(/vadesi 05.12.2026/)).toBeTruthy();
    fireEvent.click(dugme('Ödemeyi kaydet', pencere()));
    await waitFor(() => expect(fis()).toMatchObject({ 'Tahsil edilen': '4.200 TL' }));
    expect(fis()).not.toHaveProperty('Geciken');
  });

  it('müşteri kartına gidip dönünce ay ve süzgeç yerinde kalır', async () => {
    await ac();
    fireEvent.click(dugme('Önceki ay'));
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toEqual(['Makas Erkek Kuaförü']));
    yaz('Defterde ara', 'makas');
    fireEvent.click(satir('Makas Erkek Kuaförü').getByRole('button', { name: /Makas/ }));
    const kart = pencere().getByRole('link', { name: 'Müşteri kartını aç' });
    window.location.hash = kart.getAttribute('href');
    const geri = await screen.findByRole('link', { name: 'Muhasebeye dön' });
    window.location.hash = geri.getAttribute('href');
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Kasım 2026' })).toBeTruthy());
    expect(screen.getByLabelText('Defterde ara').value).toBe('makas');
  });
});

describe('gelir ve gider girme', () => {
  it('ilk kayıt: boş defter yol gösterir, gider eklenir, KDV kategoriye göre önerilir', async () => {
    await ac();
    expect(screen.getByText(/Bu ay kayıt yok/)).toBeTruthy();
    fireEvent.click(dugme('Gider ekle'));
    expect(pencere().getByRole('heading', { name: 'Gider ekle' })).toBeTruthy();
    fireEvent.click(dugme('Gideri ekle', pencere()));
    expect(await pencere().findByRole('alert')).toHaveProperty('textContent', 'Tutarı yazın (örnek: 1.250 ya da 1.250,50).');
    yaz('Tutar (KDV dahil)', '1.250,50', pencere());
    sec('Kategori', 'vergi', pencere());
    await waitFor(() => expect(pencere().getByLabelText('KDV oranı').value).toBe('0'));
    yaz('Açıklama', 'SGK primi', pencere());
    fireEvent.click(dugme('Gideri ekle', pencere()));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(hareketler()).toEqual([expect.objectContaining({ tur: 'gider', durum: 'odendi', tutar: 125050, kategori: 'vergi', kdvOrani: 0, aciklama: 'SGK primi', odemeTarihi: '2026-12-26' })]);
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toEqual(['SGK primi']));
    expect(fis()).toEqual({ 'Tahsil edilen': '0 TL', Gider: '1.250,50 TL', Net: '-1.250,50 TL' });
    expect(screen.getByText('1.250,50 TL gider eklendi.')).toBeTruthy();
  });

  it('KDV payı yazılırken görünür', async () => {
    await ac();
    fireEvent.click(dugme('Gelir ekle'));
    yaz('Tutar (KDV dahil)', '1200', pencere());
    expect(await pencere().findByText('1.000 TL + 200 TL KDV')).toBeTruthy();
    sec('KDV oranı', '0', pencere());
    await waitFor(() => expect(pencere().queryByText(/TL KDV/)).toBeNull());
  });

  it('müşteriye bağlanan gelir müşterinin kartında da görünür', async () => {
    await ornekVeri();
    await ac();
    fireEvent.click(dugme('Gelir ekle'));
    yaz('Tutar (KDV dahil)', '2.400', pencere());
    sec('Müşteri', MAKAS, pencere());
    yaz('Açıklama', 'Ek sayfa', pencere());
    fireEvent.click(dugme('Alınacak', pencere()));
    await waitFor(() => expect(pencere().getByLabelText('Vade')).toBeTruthy());
    expect(pencere().queryByRole('group', { name: 'Nasıl ödendi?' })).toBeNull();
    fireEvent.click(dugme('Geliri ekle', pencere()));
    await waitFor(() => expect(hareketler().find((h) => h.aciklama === 'Ek sayfa')).toMatchObject({ durum: 'bekliyor', vade: '2026-12-26', yontem: '', musteriId: MAKAS, musteriAd: 'Makas Erkek Kuaförü' }));
    window.location.hash = `#/musteri/${MAKAS}`;
    const liste = await screen.findByRole('list', { name: 'Alınacak ödemeler' });
    expect(dugme('Ek sayfa', within(liste))).toBeTruthy();
  });

  it('başka aya düşen kaydın nereye yazıldığı söylenir, oraya gidilir', async () => {
    await ac();
    fireEvent.click(dugme('Gider ekle'));
    yaz('Tutar (KDV dahil)', '100', pencere());
    sec('Kategori', 'ulasim', pencere());
    yaz('Ödeme tarihi', '2026-10-03', pencere());
    fireEvent.click(dugme('Gideri ekle', pencere()));
    expect(await screen.findByText('100 TL gider Ekim 2026 defterine eklendi.')).toBeTruthy();
    fireEvent.click(dugme('Göster'));
    await waitFor(() => expect(defter('Gerçekleşen kayıtlar')).toEqual(['Ulaşım ve yemek']));
  });

  it('her ay tekrarlanan gider: özeti yazar, ay ay açılır; kalanı birlikte silinir ve geri alınır', async () => {
    await ac();
    fireEvent.click(dugme('Gider ekle'));
    yaz('Tutar (KDV dahil)', '500', pencere());
    sec('Kategori', 'yazilim', pencere());
    fireEvent.click(pencere().getByLabelText('Her ay tekrarla'));
    fireEvent.input(await pencere().findByLabelText('Kaç ay?'), { target: { value: '4' } });
    expect(await pencere().findByText('Aralık 2026 ile Mart 2027 arasında 4 kayıt açılır. İlki ödendi, kalanı bekliyor olarak yazılır.')).toBeTruthy();
    fireEvent.click(dugme('Gideri ekle', pencere()));
    await waitFor(() => expect(hareketler()).toHaveLength(4));
    fireEvent.click(dugme('Sonraki ay'));
    await waitFor(() => expect(defter('Bekleyen kayıtlar')).toEqual(['Yazılım ve abonelik']));
    fireEvent.click(satir('Yazılım ve abonelik').getByRole('button', { name: /Yazılım ve abonelik/ }));
    fireEvent.click(dugme('Sonraki 2 ayla birlikte sil', pencere()));
    await waitFor(() => expect(hareketler()).toHaveLength(1));
    expect(screen.getByText('3 kayıt silindi.')).toBeTruthy();
    fireEvent.click(dugme('Geri al'));
    await waitFor(() => expect(hareketler()).toHaveLength(4));
  });

  it('kayıt düzeltilir ve silinir; silinen geri alınır', async () => {
    await ornekVeri();
    await ac();
    fireEvent.click(satir('Instagram reklamı').getByRole('button', { name: /Instagram/ }));
    expect(pencere().getByRole('heading', { name: 'Gideri düzenle' })).toBeTruthy();
    expect(pencere().getByLabelText('Tutar (KDV dahil)').value).toBe('1.500');
    expect(pencere().queryByLabelText('Her ay tekrarla')).toBeNull();
    yaz('Tutar (KDV dahil)', '1.750', pencere());
    fireEvent.click(dugme('Kaydet', pencere()));
    await waitFor(() => expect(kayit('reklam')).toEqual(expect.objectContaining({ tutar: 175000, kategori: 'reklam', odemeTarihi: '2026-12-20' })));
    fireEvent.click(satir('Instagram reklamı').getByRole('button', { name: /Instagram/ }));
    fireEvent.click(dugme('Sil', pencere()));
    await waitFor(() => expect(kayit('reklam')).toBeUndefined());
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(dugme('Geri al'));
    await waitFor(() => expect(kayit('reklam')).toMatchObject({ tutar: 175000 }));
  });
});

describe('Excel', () => {
  it('seçili ayın dosyası iner; olmazsa söylenir', async () => {
    const ayar = ayarBirlestir(VARSAYILAN_AYAR, {});
    const excelIndir = vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(new Error('bellek yetmedi'));
    const ortak = { hareketler: [elle('a')], musteriler: new Map(), takipler: new Map(), ayar, depo, bugun: '2026-12-26', excelIndir };
    render(<MuhasebeEkrani {...ortak} gorunum={{ ay: '2026-11', tur: '', ara: '' }} onGorunum={() => {}} />);
    fireEvent.click(dugme('Excel indir'));
    await waitFor(() => expect(excelIndir).toHaveBeenCalledWith(expect.objectContaining({ ay: '2026-11', bugun: '2026-12-26', hareketler: ortak.hareketler })));
    await waitFor(() => expect(dugme('Excel indir').disabled).toBe(false));
    fireEvent.click(dugme('Excel indir'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Excel oluşturulamadı: bellek yetmedi/);
  });
});
