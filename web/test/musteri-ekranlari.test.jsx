// @vitest-environment jsdom
// Satışın son adımları: Takip → Olumlu → Kazanılan → müşteri kartı (sözleşme, ödemeler, dipnot). Gerçek yerel depo ile.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { yerelDepo } from '../src/depo/yerel.js';
import { odemePlani, sozlesmeBitisi } from '../src/lib/musteri.js';
import { Uygulama } from '../src/ui/Uygulama.jsx';
import { fiksturKaynagi } from './yardimci.js';

const MAKAS = '00000001eeee4fff';
const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
const LEZZET = { ...OZET, ad: 'Lezzet Kebap', sektor: 'restoran', tel: '', eposta: '' };
const SOZLESME = {
  donem: 1, baslangic: '2026-11-26', bitis: '2027-11-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: 'TKL-2026-0007', kapsam: 'Web sitesi ve Google profili',
  kurulum: 1000000, taksit: 2, aylik: 100000, odemeGunu: 5, kdv: 'haric', kdvOrani: 20,
};
const TEKLIF = {
  no: 'TKL-2026-0007', isletmeId: MAKAS, isletme: 'Makas Erkek Kuaförü', paket: 'profesyonel', paketAdi: 'Profesyonel', kurulum: 17900, aylik: 890, paraBirimi: 'TL',
  kdvDahil: false, kdvOrani: 20, tarih: '20.12.2026', gecerlilik: '04.01.2027', gonderimler: [],
};

let depo;
function bellek() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
const son = (dinle) => {
  let deger;
  dinle((d) => {
    deger = d;
  })();
  return deger;
};
const takip = (id = MAKAS) => son(depo.takipleriDinle).get(id);
const musteri = (id = MAKAS) => son(depo.musterileriDinle).get(id);
const hareketler = () => son(depo.hareketleriDinle).sort((a, b) => (a.vade + a.id < b.vade + b.id ? -1 : 1));

async function ac(adres) {
  window.location.hash = adres;
  render(<Uygulama depo={depo} kaynak={fiksturKaynagi().kaynak} />);
  await screen.findByRole('heading', { level: 1 });
}
const baslik = () => screen.getByRole('heading', { level: 1 }).textContent;
const dugme = (ad, nerede = screen) => nerede.getByRole('button', { name: ad });
const yaz = (etiket, value, nerede = screen) => fireEvent.input(nerede.getByLabelText(etiket), { target: { value } });
const bolum = (ad) => within(screen.getByRole('region', { name: ad }));
const satirlar = (ad) => within(screen.getByRole('list', { name: ad })).getAllByRole('listitem');
const metin = (el) => el.textContent.replace(/\s+/g, ' ').trim();

/** Kazanılmış, sözleşmesi ve ödeme planı girilmiş müşteri. */
async function musteriHazirla(sozlesme = SOZLESME, ek = {}) {
  await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
  const m = { ozet: OZET, sozlesme, dipnot: '', kazanma: '2026-11-26', ...ek };
  await depo.musteriKaydet(MAKAS, m);
  await depo.hareketleriYaz({ yaz: odemePlani(MAKAS, m) });
}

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

describe('Takip ve Olumlu', () => {
  beforeEach(async () => {
    await depo.takipKaydet(MAKAS, { durum: 'arandi', not: 'Akşam ara' }, OZET);
    await depo.takipKaydet('lezzet', { durum: 'olumlu', not: 'Fiyatı sordu' }, LEZZET);
    await depo.takipKaydet('kazanilan', { durum: 'kazanildi', not: '' }, { ...OZET, ad: 'Aybaş Kafe' });
    await depo.takipKaydet('vazgecti', { durum: 'olumsuz', not: '' }, { ...OZET, ad: 'Vazgeçen Büfe' });
  });
  const kartlar = () => screen.getAllByRole('article').map((k) => within(k).getByRole('heading', { level: 2 }).textContent);

  it('Takip yalnız süren ve olumsuz görüşmeleri, Olumlu yalnız olumlu dönenleri gösterir', async () => {
    await ac('#/takip');
    expect(kartlar().sort()).toEqual(['Makas Erkek Kuaförü', 'Vazgeçen Büfe']);
    expect([...screen.getByLabelText('Durum').options].map((o) => o.textContent)).toEqual(['Tümü (2)', 'Arandı (1)', 'Olumsuz (1)']);
    window.location.hash = '#/olumlu';
    await waitFor(() => expect(baslik()).toBe('Olumlu'));
    expect(kartlar()).toEqual(['Lezzet Kebap']);
  });

  it('karttan teklif ekranına, WhatsApp ve telefona geçilir', async () => {
    await ac('#/takip');
    const kart = within(screen.getByRole('article', { name: 'Makas Erkek Kuaförü' }));
    expect(kart.getByRole('link', { name: 'Teklif gönder' }).getAttribute('href')).toBe(`#/teklif/${MAKAS}`);
    expect(kart.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/905321234567');
    expect(kart.getByRole('link', { name: 'Ara' }).getAttribute('href')).toBe('tel:+905321234567');
    expect(kart.getByRole('link', { name: '0532 123 45 67' })).toBeTruthy(); // bilgisayarda numara elle çevrilir
    expect(kart.getByRole('link', { name: 'makas@ornek.example' }).getAttribute('href')).toBe('mailto:makas@ornek.example');
  });

  it('durumu değişip başka bölüme geçen işletmenin nereye gittiği söylenir, oradan açılır', async () => {
    await ac('#/takip');
    fireEvent.change(within(screen.getByRole('article', { name: 'Makas Erkek Kuaförü' })).getByLabelText('Takip durumu'), { target: { value: 'olumlu' } });
    await waitFor(() => expect(kartlar()).toEqual(['Vazgeçen Büfe']));
    expect(takip()).toMatchObject({ durum: 'olumlu', not: 'Akşam ara', ozet: OZET });
    expect(screen.getByText('Makas Erkek Kuaförü, Olumlu bölümüne geçti.')).toBeTruthy();
    fireEvent.click(dugme('Göster'));
    await waitFor(() => expect(baslik()).toBe('Olumlu'));
    fireEvent.change(within(screen.getByRole('article', { name: 'Lezzet Kebap' })).getByLabelText('Takip durumu'), { target: { value: 'gorusuldu' } });
    await waitFor(() => expect(kartlar()).toEqual(['Makas Erkek Kuaförü']));
    expect(screen.getByText('Lezzet Kebap, Takip bölümüne geçti.')).toBeTruthy();
  });

  it('kart aynı bölümde kalıyorsa bildirim çıkmaz', async () => {
    await ac('#/takip');
    fireEvent.change(within(screen.getByRole('article', { name: 'Makas Erkek Kuaförü' })).getByLabelText('Takip durumu'), { target: { value: 'teklif' } });
    await waitFor(() => expect(takip().durum).toBe('teklif'));
    expect(screen.queryByText(/bölümüne geçti/)).toBeNull();
  });

  it('Olumlu kartında son teklifin fiyatı ve not görünür; teklif yoksa gönderilmesi önerilir', async () => {
    await depo.takipKaydet(MAKAS, { durum: 'olumlu', not: '' }, OZET);
    await depo.teklifKaydet({ ...TEKLIF, no: 'TKL-2026-0003', kurulum: 9900 });
    await new Promise((r) => { setTimeout(r, 5); });
    vi.setSystemTime(new Date(2026, 11, 26, 14, 1));
    await depo.teklifKaydet(TEKLIF);
    await ac('#/olumlu');
    const makas = within(screen.getByRole('article', { name: 'Makas Erkek Kuaförü' }));
    expect(metin(makas.getByText('Son teklif').closest('dl'))).toBe('Son teklifProfesyonel, 17.900 TL + 890 TL / ay TKL-2026-0007, 20.12.2026');
    const lezzet = within(screen.getByRole('article', { name: 'Lezzet Kebap' }));
    expect(lezzet.getByText('Henüz teklif gönderilmedi.')).toBeTruthy();
    expect(lezzet.getByText(/Fiyatı sordu/)).toBeTruthy();
  });

  it('Kazanıldı: kaşe basılır, takip kazanılır ve müşteri kartı açılır', async () => {
    await ac('#/olumlu');
    const kart = screen.getByRole('article', { name: 'Lezzet Kebap' });
    fireEvent.click(dugme('Kazanıldı', within(kart)));
    await waitFor(() => expect(takip('lezzet').durum).toBe('kazanildi'));
    expect(kart.isConnected).toBe(true); // kaşe basılırken kart yerinde kalır
    expect(kart.querySelector('.kase--basiliyor')).toBeTruthy();
    expect(within(kart).queryByRole('button', { name: 'Kazanıldı' })).toBeNull();
    await waitFor(() => expect(baslik()).toBe('Lezzet Kebap'), { timeout: 3000 });
    expect(window.location.hash).toBe('#/musteri/lezzet');
    expect(screen.getByLabelText('Dipnot').value).toBe('Fiyatı sordu'); // takipteki not kaybolmaz
    expect(within(screen.getByRole('navigation', { name: 'Ana menü' })).getByRole('link', { name: 'Kazanılan' }).getAttribute('aria-current')).toBe('page');
  });

  it('boş ekranlar ne yapılacağını söyler', async () => {
    depo = yerelDepo({ depolama: bellek() });
    await ac('#/olumlu');
    expect(screen.getByText(/Olumlu dönen işletme yok/)).toBeTruthy();
    window.location.hash = '#/kazanilan';
    await waitFor(() => expect(baslik()).toBe('Kazanılan'));
    expect(screen.getByText(/Henüz kazanılan müşteri yok/)).toBeTruthy();
    expect(dugme('Müşteri ekle')).toBeTruthy();
  });
});

describe('Müşteri kartı: sözleşme', () => {
  it('sözleşme son tekliften dolar; süre ve başlangıç bitişi hesaplar; kaydedince ödeme planı oluşur', async () => {
    await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
    await depo.teklifKaydet(TEKLIF);
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Sözleşmeyi gir'));
    const form = within(screen.getByRole('form', { name: 'Sözleşme bilgileri' }));
    expect(form.getByLabelText('Başlangıç tarihi').value).toBe('2026-12-26');
    expect(form.getByLabelText('Bitiş tarihi').value).toBe('2027-12-25');
    expect(form.getByLabelText('Paket').value).toBe('Profesyonel');
    expect(form.getByLabelText('Kurulum bedeli').value).toBe('17.900');
    expect(form.getByLabelText('Aylık bedel').value).toBe('890');

    yaz('Başlangıç tarihi', '2027-01-01', form);
    expect(form.getByLabelText('Bitiş tarihi').value).toBe('2027-12-31');
    expect(form.getByLabelText('Aylık ödeme günü').value).toBe('1');
    fireEvent.click(form.getByRole('button', { name: '6 ay' }));
    expect(form.getByLabelText('Bitiş tarihi').value).toBe('2027-06-30');
    yaz('Kurulum bedeli', '10.000', form);
    yaz('Aylık bedel', '1.000', form);
    yaz('Aylık ödeme günü', '5', form);
    // 12.000 TL iki taksit, 1.200 TL altı ay
    expect(form.getByText(/8 ödeme, toplam 19\.200 TL/).textContent).toMatch(/İlk ödeme 01\.01\.2027/);
    fireEvent.click(form.getByRole('button', { name: 'Sözleşmeyi kaydet' }));

    await waitFor(() => expect(screen.queryByRole('form', { name: 'Sözleşme bilgileri' })).toBeNull());
    expect(musteri()).toMatchObject({
      ozet: OZET, kazanma: '2026-12-26',
      sozlesme: { donem: 1, baslangic: '2027-01-01', bitis: '2027-06-30', sureAy: 6, kurulum: 1000000, taksit: 2, aylik: 100000, odemeGunu: 5, kdv: 'haric', teklifNo: 'TKL-2026-0007' },
    });
    expect(hareketler().map((h) => [h.vade, h.tutar])).toEqual([
      ['2027-01-01', 600000], ['2027-01-05', 120000], ['2027-02-01', 600000], ['2027-02-05', 120000], ['2027-03-05', 120000], ['2027-04-05', 120000], ['2027-05-05', 120000],
      ['2027-06-05', 120000],
    ]);
    const s = bolum('Sözleşme');
    expect(metin(s.getByText('Başlangıç').closest('div'))).toBe('Başlangıç01.01.2027');
    expect(metin(s.getByText('Bitiş').closest('div'))).toBe('Bitiş30.06.2027');
    expect(metin(s.getByText('Süre').closest('div'))).toBe('Süre6 ay');
    expect(metin(s.getByText('Ödeme günü').closest('div'))).toBe("Ödeme günüHer ayın 5'i");
    expect(s.getByText('6 gün sonra başlıyor')).toBeTruthy();
    expect(satirlar('Alınacak ödemeler').length).toBeGreaterThan(0);
  });

  it('bitiş elle seçilir; başlangıç sonradan değişse de seçilen bitiş korunur', async () => {
    await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Sözleşmeyi gir'));
    yaz('Bitiş tarihi', '2027-02-10');
    yaz('Başlangıç tarihi', '2027-01-01');
    expect(screen.getByLabelText('Bitiş tarihi').value).toBe('2027-02-10');
    expect(screen.getByText('1 ay 10 gün')).toBeTruthy();
    yaz('Aylık bedel', '500');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    await waitFor(() => expect(musteri().sozlesme).toMatchObject({ bitis: '2027-02-10', sureAy: 1 }));
  });

  it('yanlış bilgide ne yapılacağı söylenir, hiçbir şey yazılmaz', async () => {
    await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Sözleşmeyi gir'));
    yaz('Kurulum bedeli', 'on bin');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    expect(screen.getByRole('alert').textContent).toMatch(/Kurulum bedelini yazın/);
    yaz('Kurulum bedeli', '');
    yaz('Aylık bedel', '');
    yaz('Bitiş tarihi', '2020-01-01');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    expect(screen.getByRole('alert').textContent).toMatch(/Bitiş tarihi başlangıçtan önce olamaz/);
    expect(musteri()).toBeUndefined();
    expect(hareketler()).toEqual([]);
    fireEvent.click(dugme('Vazgeç'));
    expect(screen.queryByRole('form', { name: 'Sözleşme bilgileri' })).toBeNull();
  });

  it('sözleşme düzenlenince alınmış ödemeye dokunulmaz, bekleyenler yeni bedele uyar', async () => {
    await musteriHazirla();
    const ilk = hareketler()[0];
    await depo.hareketleriYaz({ yaz: [{ ...ilk, durum: 'odendi', odemeTarihi: '2026-11-26', yontem: 'havale' }] });
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Düzenle', bolum('Sözleşme')));
    expect(screen.getByText(/Alınmış ödemelere dokunulmaz/)).toBeTruthy();
    yaz('Aylık bedel', '1.500');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    await waitFor(() => expect(musteri().sozlesme.aylik).toBe(150000));
    expect(hareketler()[0]).toMatchObject({ id: ilk.id, durum: 'odendi', tutar: 600000 });
    expect(new Set(hareketler().filter((h) => h.kategori === 'aylik').map((h) => h.tutar))).toEqual(new Set([180000]));
  });

  it('biten sözleşme yenilenir: yeni dönem ertesi gün başlar, kurulum istenmez', async () => {
    const eski = { ...SOZLESME, baslangic: '2025-12-20', bitis: sozlesmeBitisi('2025-12-20', 12) };
    await musteriHazirla(eski);
    await ac(`#/musteri/${MAKAS}`);
    const s = bolum('Sözleşme');
    expect(s.getByText('7 gün önce bitti')).toBeTruthy();
    fireEvent.click(dugme('Sözleşmeyi yenile', s));
    expect(screen.getByLabelText('Başlangıç tarihi').value).toBe('2026-12-20');
    expect(screen.getByLabelText('Kurulum bedeli').value).toBe('');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    await waitFor(() => expect(musteri().sozlesme).toMatchObject({ donem: 2, baslangic: '2026-12-20', bitis: '2027-12-19', kurulum: 0 }));
    expect(hareketler().filter((h) => h.id.startsWith(`${MAKAS}_d2_`))).toHaveLength(12);
    expect(hareketler().filter((h) => h.id.startsWith(`${MAKAS}_d1_`))).toHaveLength(14); // önceki dönemin borcu durur
  });
});

describe('Müşteri kartı: ödemeler', () => {
  it('alındı ve alınacak toplamları; geciken ödeme başta', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    const o = bolum('Ödemeler');
    expect(metin(o.getByText('Alındı', { selector: 'dt' }).closest('div'))).toBe('Alındı0 TL');
    expect(metin(o.getByText('Alınacak', { selector: 'dt' }).closest('div'))).toBe('Alınacak26.400 TL');
    // 26.11 kurulum 6.000 + 05.12 aylık 1.200 gecikti; 26.12 kurulum 6.000 bugün
    expect(o.getByText('7.200 TL gecikti')).toBeTruthy();
    expect(satirlar('Alınacak ödemeler').slice(0, 3).map(metin)).toEqual([
      expect.stringMatching(/26 Kas.*Kurulum, 1\. taksit.*30 gün gecikti.*6\.000 TL/),
      expect.stringMatching(/5 Ara.*Aylık hizmet, Aralık 2026.*21 gün gecikti.*1\.200 TL/),
      expect.stringMatching(/26 Ara.*Kurulum, 2\. taksit.*bugün.*6\.000 TL/),
    ]);
  });

  it('ödeme alınınca kaşe basılır, toplamlar değişir, geri alınabilir', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme alındı', within(satirlar('Alınacak ödemeler')[0])));
    const p = within(screen.getByRole('dialog', { name: 'Ödeme alındı' }));
    expect(p.getByText(/Kurulum, 1\. taksit/)).toBeTruthy();
    expect(p.getByLabelText('Tutar').value).toBe('6.000');
    expect(p.getByLabelText('Ödeme tarihi').value).toBe('2026-12-26');
    fireEvent.click(p.getByRole('button', { name: 'Nakit' }));
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi kaydet' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(hareketler()[0]).toMatchObject({ durum: 'odendi', tutar: 600000, odemeTarihi: '2026-12-26', yontem: 'nakit' });
    // Kaşe, dokunulan makbuzun üstüne iner; makbuz okunduktan sonra "Alındı" listesine geçer.
    const [basilan] = satirlar('Alınacak ödemeler');
    expect(metin(basilan)).toMatch(/^26 Ara ?Kurulum, 1\. taksit ?Nakit.*6\.000 TL/); // gün koçanda yazar, yanında bir daha yazmaz
    expect(basilan.querySelector('.kase--basiliyor')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Alınan ödemeler' })).toBeNull();
    expect(metin(bolum('Ödemeler').getByText('Alındı', { selector: 'dt' }).closest('div'))).toBe('Alındı6.000 TL');
    const alinanlar = await screen.findByRole('list', { name: 'Alınan ödemeler' }, { timeout: 3000 });
    expect(within(alinanlar).getAllByRole('listitem').map(metin)).toEqual([expect.stringMatching(/Kurulum, 1\. taksit/)]);
    expect(metin(satirlar('Alınacak ödemeler')[0])).toMatch(/Aralık 2026/);

    fireEvent.click(dugme('Geri al', within(alinanlar)));
    await waitFor(() => expect(hareketler()[0]).toMatchObject({ durum: 'bekliyor', odemeTarihi: '', yontem: '' }));
  });

  it('eksik ödenirse kalan ayrı ödeme olarak bekler; bildirimdeki Geri al ikisini de eski hâline getirir', async () => {
    await musteriHazirla();
    const once = hareketler();
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme alındı', within(satirlar('Alınacak ödemeler')[0])));
    const p = within(screen.getByRole('dialog'));
    yaz('Tutar', '2.500', p);
    expect(p.getByText('Kalan 3.500 TL bekleyen ödeme olarak durur.')).toBeTruthy();
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi kaydet' }));
    await waitFor(() => expect(hareketler()).toHaveLength(once.length + 1));
    expect(hareketler().find((h) => h.kaynak === 'kalan')).toMatchObject({ tutar: 350000, durum: 'bekliyor', vade: '2026-11-26' });
    const bildirim = screen.getByText('2.500 TL ödeme kaydedildi.').closest('.bildirim');
    fireEvent.click(dugme('Geri al', within(bildirim)));
    await waitFor(() => expect(hareketler()).toEqual(once));
  });

  it('fazla ya da okunamayan tutar kabul edilmez', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme alındı', within(satirlar('Alınacak ödemeler')[0])));
    const p = within(screen.getByRole('dialog'));
    yaz('Tutar', '6.001', p);
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi kaydet' }));
    expect(p.getByRole('alert').textContent).toMatch(/en fazla 6\.000 TL/);
    yaz('Tutar', '6,000', p);
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi kaydet' }));
    expect(p.getByRole('alert').textContent).toMatch(/Tutarı yazın/);
    expect(hareketler().every((h) => h.durum === 'bekliyor')).toBe(true);
  });

  it('uzun plan kısaltılır, istenince tamamı açılır', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    expect(satirlar('Alınacak ödemeler')).toHaveLength(5);
    fireEvent.click(dugme('Kalan 9 ödemeyi göster'));
    expect(satirlar('Alınacak ödemeler')).toHaveLength(14);
  });

  it('hatırlatma hazır WhatsApp mesajıyla açılır; yalnız günü gelen ve yaklaşan ödemelerde', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    const l = satirlar('Alınacak ödemeler');
    const adres = within(l[0]).getByRole('link', { name: 'Hatırlat' }).getAttribute('href');
    expect(decodeURIComponent(adres.split('?text=')[1])).toContain('26.11.2026 tarihli 6.000 TL ödemeniz (Kurulum, 1. taksit) henüz ulaşmadı.');
    expect(within(l[4]).queryByRole('link', { name: 'Hatırlat' })).toBeNull(); // Şubat ödemesi
  });

  it('ödeme elle eklenir: KDV oranı sözleşmeden, müşteri karttan gelir', async () => {
    await musteriHazirla({ ...SOZLESME, kdvOrani: 10 });
    const once = hareketler().length;
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme ekle', bolum('Ödemeler')));
    const p = within(screen.getByRole('dialog', { name: 'Ödeme ekle' }));
    expect(p.getByLabelText('KDV oranı').value).toBe('10');
    expect(p.queryByLabelText('Müşteri')).toBeNull();
    yaz('Tutar (KDV dahil)', '1.100', p);
    yaz('Açıklama', 'Menü tasarımı', p);
    yaz('Vade', '2026-12-30', p);
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi ekle' }));
    await waitFor(() => expect(hareketler()).toHaveLength(once + 1));
    expect(hareketler().find((h) => h.kaynak === 'elle')).toMatchObject({
      tur: 'gelir', durum: 'bekliyor', tutar: 110000, vade: '2026-12-30', kategori: 'ek_is', aciklama: 'Menü tasarımı', kdvOrani: 10, musteriId: MAKAS,
      musteriAd: 'Makas Erkek Kuaförü',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('1.100 TL ödeme eklendi, vadesi 30.12.2026.')).toBeTruthy();
    expect(satirlar('Alınacak ödemeler').map(metin)).toContainEqual(expect.stringMatching(/30 Ara.*Menü tasarımı.*1\.100 TL/));
  });

  it('sözleşmesiz müşteriye de ödeme eklenir; her ay tekrarlanan ödeme aylara yayılır', async () => {
    await depo.takipKaydet(MAKAS, { durum: 'kazanildi', not: '' }, OZET);
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme ekle'));
    const p = within(screen.getByRole('dialog', { name: 'Ödeme ekle' }));
    expect(p.getByLabelText('KDV oranı').value).toBe('20'); // Ayarlar'daki oran
    yaz('Tutar (KDV dahil)', '600', p);
    fireEvent.click(p.getByLabelText('Her ay tekrarla'));
    yaz('Kaç ay?', '3', p);
    fireEvent.click(p.getByRole('button', { name: 'Ödemeyi ekle' }));
    await waitFor(() => expect(hareketler().map((h) => h.vade)).toEqual(['2026-12-26', '2027-01-26', '2027-02-26']));
    expect(screen.getByText('3 ay için 600 TL ödeme eklendi.')).toBeTruthy();
    expect(musteri()).toBeUndefined(); // kart ancak kendisi değişince yazılır
  });

  it('elle ertelenen ya da silinen ödeme, sözleşmede başka bir şey düzeltilince eski hâline dönmez', async () => {
    await musteriHazirla();
    const bul = (son) => hareketler().find((h) => h.id === `${MAKAS}_d1_${son}`);
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Aylık hizmet, Aralık 2026', within(satirlar('Alınacak ödemeler')[1])));
    let p = within(screen.getByRole('dialog', { name: 'Ödemeyi düzenle' }));
    expect(p.getByLabelText('Tutar (KDV dahil)').value).toBe('1.200');
    yaz('Vade', '2026-12-31', p);
    fireEvent.click(p.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(bul('a1').vade).toBe('2026-12-31'));

    fireEvent.click(dugme('Aylık hizmet, Ocak 2027', bolum('Ödemeler')));
    p = within(screen.getByRole('dialog', { name: 'Ödemeyi düzenle' }));
    fireEvent.click(p.getByRole('button', { name: 'Sil' }));
    await waitFor(() => expect(bul('a2')).toBeUndefined());

    fireEvent.click(dugme('Düzenle', bolum('Sözleşme')));
    yaz('Aylık bedel', '1.500');
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    await waitFor(() => expect(bul('a3').tutar).toBe(180000));
    expect(bul('a1')).toMatchObject({ vade: '2026-12-31', tutar: 180000 });
    expect(bul('a2')).toBeUndefined();
  });

  it('ödeme planı eksikken kaydedilen sözleşme bütün planı yeniden yazar', async () => {
    await musteriHazirla();
    await depo.hareketleriYaz({ sil: hareketler().map((h) => h.id) });
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Düzenle', bolum('Sözleşme')));
    fireEvent.click(dugme('Sözleşmeyi kaydet'));
    await waitFor(() => expect(hareketler()).toHaveLength(14));
  });

  it('ödeme günleri takvime eklenir (.ics)', async () => {
    let dosya;
    URL.createObjectURL = vi.fn((b) => {
      dosya = b;
      return 'blob:x';
    });
    URL.revokeObjectURL = vi.fn();
    const indirilen = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { indirilen.push(this.download); });
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Takvime ekle'));
    expect(indirilen).toEqual(['Makas Erkek Kuaförü ödeme takvimi.ics']);
    const ics = await dosya.text();
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(15); // 14 ödeme ve sözleşme bitişi
    expect(ics).toContain('SUMMARY:Ödeme: Makas Erkek Kuaförü\\, 6.000 TL');
  });

  it('listeden çıkarılıp yeniden kazanılan müşterinin ödeme planı tek dokunuşla geri gelir', async () => {
    await musteriHazirla();
    await depo.hareketleriYaz({ sil: hareketler().map((h) => h.id) });
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Ödeme planını oluştur'));
    await waitFor(() => expect(hareketler()).toHaveLength(14));
    expect(screen.queryByRole('button', { name: 'Ödeme planını oluştur' })).toBeNull();
  });
});

describe('Müşteri kartı: dipnot, bilgiler, çıkarma', () => {
  it('dipnot yazıldıkça kaydedilir; kayıtlı sözleşme değişmez', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    yaz('Dipnot', 'Logo cuma günü gelecek');
    expect(musteri().dipnot).toBe('');
    await waitFor(() => expect(musteri().dipnot).toBe('Logo cuma günü gelecek'), { timeout: 3000 });
    expect(await screen.findByText('Dipnot kaydedildi')).toBeTruthy();
    expect(musteri().sozlesme).toEqual(SOZLESME);
  });

  it('yazarken ekrandan çıkılırsa dipnot kaybolmaz', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    yaz('Dipnot', 'Yarım kalan');
    window.location.hash = '#/kazanilan';
    await waitFor(() => expect(baslik()).toBe('Kazanılan'));
    expect(musteri().dipnot).toBe('Yarım kalan');
  });

  it('ekipten biri dipnotu değiştirince görünür; o sırada yazılan yazının üstüne gelmez', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    await act(() => depo.musteriKaydet(MAKAS, { ...musteri(), dipnot: 'Ekipten not' }, ['dipnot']));
    await waitFor(() => expect(screen.getByLabelText('Dipnot').value).toBe('Ekipten not'));
    yaz('Dipnot', 'Ekipten not, benim ekim');
    await act(() => depo.musteriKaydet(MAKAS, { ...musteri(), sozlesme: null }, ['sozlesme']));
    expect(screen.getByLabelText('Dipnot').value).toBe('Ekipten not, benim ekim');
  });

  it('iletişim bilgileri düzenlenir', async () => {
    await musteriHazirla();
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Bilgileri düzenle'));
    const p = within(screen.getByRole('dialog', { name: 'Müşteri bilgileri' }));
    yaz('Telefon', '0533 111 22 33', p);
    yaz('E-posta', 'yanlis', p);
    fireEvent.click(p.getByRole('button', { name: 'Kaydet' }));
    expect(p.getByRole('alert').textContent).toMatch(/E-posta adresini kontrol edin/);
    yaz('E-posta', 'Yeni@Ornek.example', p);
    fireEvent.click(p.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(musteri().ozet).toEqual({ ...OZET, tel: '+905331112233', eposta: 'yeni@ornek.example' }));
    expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/905331112233');
    expect(musteri().sozlesme).toEqual(SOZLESME);
  });

  it('teklif müşteri kartından gönderilir; düzeltilmiş e-posta kullanılır, dönüşte karta gelinir', async () => {
    await musteriHazirla(SOZLESME, { ozet: { ...OZET, eposta: 'yeni@ornek.example' } });
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(screen.getByRole('link', { name: 'Teklif gönder' }));
    window.location.hash = `#/teklif/${MAKAS}`;
    await screen.findByRole('heading', { level: 1, name: 'Makas Erkek Kuaförü için teklif' });
    expect(screen.getByLabelText('E-posta adresi').value).toBe('yeni@ornek.example');
    expect(screen.getByRole('link', { name: 'Müşteri kartına dön' }).getAttribute('href')).toBe(`#/musteri/${MAKAS}`);
  });

  it('kazanılanlardan çıkarma onay ister; bekleyen ödemeler silinir, alınan muhasebede kalır, kart saklanır', async () => {
    await musteriHazirla();
    await depo.hareketleriYaz({ yaz: [{ ...hareketler()[0], durum: 'odendi', odemeTarihi: '2026-11-26' }] });
    await ac(`#/musteri/${MAKAS}`);
    fireEvent.click(dugme('Kazanılanlardan çıkar'));
    expect(screen.getByRole('group', { name: /13 bekleyen ödeme silinir/ })).toBeTruthy();
    expect(hareketler()).toHaveLength(14);
    fireEvent.click(dugme('Evet, çıkar'));
    await waitFor(() => expect(takip().durum).toBe('olumlu'));
    expect(hareketler()).toHaveLength(1);
    expect(musteri().sozlesme).toEqual(SOZLESME);
    await waitFor(() => expect(baslik()).toBe('Kazanılan'));
    expect(screen.getByText('Makas Erkek Kuaförü, Olumlu bölümüne geçti.')).toBeTruthy();
  });

  it('durumu Kazanıldı olmayan işletmenin kartı uyarır ve geri alınabilir; bilinmeyen kimlik söylenir', async () => {
    await musteriHazirla();
    await depo.takipKaydet(MAKAS, { durum: 'olumsuz', not: '' }, OZET);
    await ac(`#/musteri/${MAKAS}`);
    expect(screen.getByText(/Takip durumu "Olumsuz"/)).toBeTruthy();
    fireEvent.click(dugme('Kazanıldı yap'));
    await waitFor(() => expect(takip().durum).toBe('kazanildi'));
    expect(screen.queryByText(/Takip durumu "Olumsuz"/)).toBeNull();
    window.location.hash = '#/musteri/yok';
    expect(await screen.findByText(/Bu müşteri bulunamadı/)).toBeTruthy();
  });
});

describe('Kazanılan', () => {
  it('günü gelen ödemeler en üstte, müşteriler altında; ödeme listeden de alınır', async () => {
    await musteriHazirla();
    await depo.takipKaydet('lezzet', { durum: 'kazanildi', not: '' }, LEZZET);
    await ac('#/kazanilan');
    expect(satirlar('Günü gelen ödemeler').map(metin)).toEqual([
      expect.stringMatching(/Makas Erkek Kuaförü.*Kurulum, 1\. taksit.*30 gün gecikti/),
      expect.stringMatching(/Makas Erkek Kuaförü.*Aralık 2026.*21 gün gecikti/),
      expect.stringMatching(/Makas Erkek Kuaförü.*Kurulum, 2\. taksit.*bugün/),
    ]);
    const m = satirlar('Müşteriler');
    expect(within(m[0]).getByRole('link', { name: 'Makas Erkek Kuaförü' }).getAttribute('href')).toBe(`#/musteri/${MAKAS}`);
    expect(metin(m[0])).toMatch(/11 ay kaldı.*Alındı0 TL.*Alınacak26\.400 TL/);
    expect(metin(m[1])).toMatch(/Lezzet Kebap.*Sözleşme girilmedi/);
    expect(within(screen.getByRole('navigation', { name: 'Ana menü' })).getByRole('link', { name: 'Kazanılan, 3 ödemenin günü geldi' })).toBeTruthy();

    fireEvent.click(dugme('Ödeme alındı', within(satirlar('Günü gelen ödemeler')[0])));
    fireEvent.click(dugme('Ödemeyi kaydet'));
    await waitFor(() => expect(hareketler()[0].durum).toBe('odendi'));
    expect(satirlar('Günü gelen ödemeler')[0].querySelector('.kase--basiliyor')).toBeTruthy();
    await waitFor(() => expect(satirlar('Günü gelen ödemeler')).toHaveLength(2), { timeout: 3000 });
  });

  it('adı kartında düzeltilen müşteri, günü gelen ödemelerde ve ödeme penceresinde yeni adıyla görünür', async () => {
    await musteriHazirla(SOZLESME, { ozet: { ...OZET, ad: 'Makas Kuaför Salonu' } });
    const [ilk] = hareketler();
    await depo.hareketleriYaz({ yaz: [{ ...ilk, musteriAd: 'Makas Erkek Kuaförü' }] }); // ad değişmeden önce yazılmış ödeme
    await ac('#/kazanilan');
    const [satir] = satirlar('Günü gelen ödemeler');
    expect(within(satir).getByRole('link', { name: 'Makas Kuaför Salonu' })).toBeTruthy();
    fireEvent.click(dugme('Ödeme alındı', within(satir)));
    expect(metin(screen.getByRole('dialog'))).toMatch(/Makas Kuaför Salonu: Kurulum, 1\. taksit/);
  });

  it('müşteri adıyla aranır', async () => {
    for (let i = 0; i < 7; i++) await depo.takipKaydet(`m${i}`, { durum: 'kazanildi', not: '' }, { ...OZET, ad: `Müşteri ${i}` });
    await depo.takipKaydet('cig', { durum: 'kazanildi', not: '' }, { ...OZET, ad: 'Çiğköfteci Şükrü' });
    await ac('#/kazanilan');
    expect(satirlar('Müşteriler')).toHaveLength(8);
    yaz('Müşteri ara', 'cigkofte');
    expect(satirlar('Müşteriler').map(metin)).toEqual([expect.stringMatching(/Çiğköfteci Şükrü/)]);
    yaz('Müşteri ara', 'zzz');
    expect(screen.getByText(/uyan müşteri yok/)).toBeTruthy();
    // Müşteri azalıp arama kutusu kalkınca eski arama listeyi gizlemez.
    await act(async () => {
      for (let i = 0; i < 3; i++) await depo.takipKaydet(`m${i}`, { durum: 'olumsuz', not: '' }, { ...OZET, ad: `Müşteri ${i}` });
    });
    expect(screen.queryByLabelText('Müşteri ara')).toBeNull();
    expect(satirlar('Müşteriler')).toHaveLength(5);
  });

  it('taramadan gelmeyen müşteri elle eklenir, sonra silinebilir', async () => {
    await ac('#/kazanilan');
    fireEvent.click(dugme('Müşteri ekle'));
    const p = within(screen.getByRole('dialog', { name: 'Müşteri ekle' }));
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    expect(p.getByRole('alert').textContent).toMatch(/Müşterinin adını yazın/);
    yaz('Müşteri adı', 'Deniz Butik', p);
    yaz('Telefon', '12', p);
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    expect(p.getByRole('alert').textContent).toMatch(/Telefon numarasını kontrol edin/);
    yaz('Telefon', '0532 765 43 21', p);
    fireEvent.change(p.getByLabelText('Sektör'), { target: { value: 'giyim_moda' } });
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    await waitFor(() => expect(baslik()).toBe('Deniz Butik'));
    const [[id, m]] = [...son(depo.musterileriDinle)];
    expect(id).toMatch(/^elle-[0-9a-z]{10,}$/);
    expect(m).toMatchObject({ ozet: { ad: 'Deniz Butik', tel: '+905327654321', sektor: 'giyim_moda' }, sozlesme: null, dipnot: '', kazanma: '2026-12-26' });

    fireEvent.click(dugme('Müşteriyi sil'));
    fireEvent.click(dugme('Evet, sil'));
    await waitFor(() => expect(baslik()).toBe('Kazanılan'));
    expect(son(depo.musterileriDinle).size).toBe(0);
  });

  it('eklenen müşterinin kartı, kayıt listeye düşünce açılır; ikinci dokunuş ikinci müşteriyi eklemez', async () => {
    // Firestore dinleyicisi gibi: değişikliği yazmadan sonra, ayrı bir anda haber verir.
    const asil = depo.musterileriDinle;
    depo.musterileriDinle = (cb) => {
      let ilk = true;
      return asil((m) => {
        if (ilk) cb(m);
        else setTimeout(() => cb(m), 40);
        ilk = false;
      });
    };
    await ac('#/kazanilan');
    fireEvent.click(dugme('Müşteri ekle'));
    const p = within(screen.getByRole('dialog', { name: 'Müşteri ekle' }));
    yaz('Müşteri adı', 'Deniz Butik', p);
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    await act(() => new Promise((c) => setTimeout(c, 10)));
    expect(baslik()).toBe('Kazanılan'); // "Müşteri bulunamadı" ekranı görünüp kaybolmaz
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    await waitFor(() => expect(baslik()).toBe('Deniz Butik'));
    expect(son(asil).size).toBe(1);
  });

  it('müşteri eklenemezse yazılanlar kaybolmaz, yeniden denenebilir', async () => {
    await ac('#/kazanilan');
    const asil = depo.musteriKaydet;
    depo.musteriKaydet = () => Promise.reject(new Error('yer kalmadı'));
    fireEvent.click(dugme('Müşteri ekle'));
    const p = within(screen.getByRole('dialog', { name: 'Müşteri ekle' }));
    yaz('Müşteri adı', 'Deniz Butik', p);
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    await waitFor(() => expect(p.getByRole('alert').textContent).toBe('Müşteri kaydedilemedi. Yeniden deneyin.'));
    expect(screen.getByText('Müşteri eklenemedi: yer kalmadı')).toBeTruthy();
    expect(p.getByLabelText('Müşteri adı').value).toBe('Deniz Butik');
    depo.musteriKaydet = asil;
    fireEvent.click(p.getByRole('button', { name: 'Müşteriyi ekle' }));
    await waitFor(() => expect(baslik()).toBe('Deniz Butik'));
  });
});
