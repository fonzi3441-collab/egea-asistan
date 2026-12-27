// @vitest-environment jsdom
// Teklif gönderme: fiyat uyarlama, e-posta ve WhatsApp, sıra, hatalar, yeniden gönderme.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GmailHatasi } from '../src/depo/gmail.js';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { paylasimCoz } from '../src/lib/paylasim.js';
import { Bildirimler } from '../src/ui/parcalar.jsx';
import { TeklifEkrani } from '../src/ui/TeklifEkrani.jsx';

const AYAR = ayarBirlestir(VARSAYILAN_AYAR, {
  ajans: { ad: 'Ege Dijital', yetkili: 'Deniz Örnek', telefon: '0532 000 00 00', e_posta: 'bilgi@ornek.example' },
  gonderim: { eposta: 'teklif@ornek.example', hesaplar: ['teklif@ornek.example'] },
});
const KAYIT = {
  id: 'x1', ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', t: ['+902324641006', '+905321234567'], e: ['makas@ornek.example', 'info@makas.example'], w: '',
  so: {}, pl: {}, dz: {}, il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const BUGUN = '2026-12-26';

let sira;
let sekmeAc;
const adim = (ad, donen) => vi.fn(async (...a) => {
  sira.push(ad);
  return typeof donen === 'function' ? donen(...a) : donen;
});
const depoYap = ({ eposta = {}, ...ek } = {}) => ({
  teklifNumarasiAl: adim('numara', 'TKL-2026-0007'),
  teklifKaydet: adim('kayit'),
  paylasimAc: adim('link'),
  paylasimKapat: adim('kapat'),
  teklifGonderimi: vi.fn(async () => {}),
  takipKaydet: vi.fn(async () => {}),
  ayarlariKaydet: vi.fn(async () => {}),
  kisiKaydet: vi.fn(async () => {}),
  eposta: { hazirla: vi.fn(), bagli: vi.fn(() => false), bagla: adim('hesap', (e) => e || 'secilen@ornek.example'), gonder: adim('eposta', {}), ...eposta },
  ...ek,
});
const ciz = (depo, ek = {}) => render(<TeklifEkrani kayit={KAYIT} ayar={AYAR} depo={depo} bugun={BUGUN} sekmeAc={sekmeAc} {...ek} />);
const dugme = (ad) => screen.getByRole('button', { name: ad });
const yaz = (etiket, value) => fireEvent.input(screen.getByLabelText(etiket), { target: { value } });
const waMesaji = () => decodeURIComponent(sekmeAc.mock.calls.at(-1)[0].split('?text=')[1]);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 26, 14, 0), toFake: ['Date'] });
  sira = [];
  sekmeAc = vi.fn(() => {
    sira.push('whatsapp');
    return true;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Teklif gönder', () => {
  it('e-postası ve cebi olan işletmede ikisi de seçili gelir; sırayla Google hesabı, numara, link, e-posta, WhatsApp', async () => {
    const depo = depoYap();
    ciz(depo);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Makas Erkek Kuaförü için teklif');
    expect(screen.getByLabelText('E-posta adresi').value).toBe('makas@ornek.example');
    expect(screen.getByLabelText('Cep numarası').value).toBe('0532 123 45 67');
    expect(depo.eposta.hazirla).toHaveBeenCalled();
    expect(depo.teklifNumarasiAl).not.toHaveBeenCalled();

    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    expect(await screen.findByText('Gönderildi')).toBeTruthy();
    expect(sira).toEqual(['hesap', 'numara', 'kayit', 'link', 'eposta', 'whatsapp']);

    expect(depo.eposta.bagla).toHaveBeenCalledWith('teklif@ornek.example');
    const [no, kimlik, belge] = depo.paylasimAc.mock.calls[0];
    expect(no).toBe('TKL-2026-0007');
    expect(paylasimCoz(belge)).toMatchObject({ no: 'TKL-2026-0007', gecerlilik: '2027-01-10', b: { firma: 'Makas Erkek Kuaförü' } });
    const link = `${window.location.origin}/teklif.html#${kimlik}`;
    const ileti = depo.eposta.gonder.mock.calls[0][0];
    expect(ileti).toMatchObject({
      gonderen: { ad: 'Ege Dijital', eposta: 'teklif@ornek.example' }, alici: 'makas@ornek.example', konu: 'Makas Erkek Kuaförü için dijital çözüm teklifi (TKL-2026-0007)',
    });
    expect(ileti.html).toContain(link);
    expect(sekmeAc.mock.calls[0][0]).toMatch(/^https:\/\/wa\.me\/905321234567\?text=/);
    expect(waMesaji()).toContain(`Teklifin tamamı: ${link}`);

    expect(depo.teklifKaydet).toHaveBeenCalledWith(expect.objectContaining({ no: 'TKL-2026-0007', isletmeId: 'x1', kurulum: 15900, aylik: 790, gonderimler: [] }));
    expect(depo.teklifGonderimi.mock.calls).toEqual([
      ['TKL-2026-0007', { kanal: 'eposta', alici: 'makas@ornek.example', gonderen: 'teklif@ornek.example' }],
      ['TKL-2026-0007', { kanal: 'whatsapp', alici: '+905321234567' }],
    ]);
    expect(depo.takipKaydet).toHaveBeenCalledTimes(1);
    expect(depo.takipKaydet).toHaveBeenCalledWith('x1', { durum: 'teklif', not: '' }, expect.objectContaining({ ad: 'Makas Erkek Kuaförü', eposta: 'makas@ornek.example', tel: '+905321234567' }));
    expect(screen.getByText(/Teklif No: TKL-2026-0007/)).toBeTruthy();
    expect(screen.getByText(/makas@ornek\.example adresine gitti/)).toBeTruthy();

    // Aynı teklif yanlışlıkla ikinci kez gitmesin: düğmenin adı değişir; fiyat değişince yine yeni tekliftir.
    expect(screen.queryByRole('button', { name: 'E-posta ve WhatsApp ile gönder' })).toBeNull();
    expect(dugme('Yeniden gönder')).toBeTruthy();
    yaz('Profesyonel kurulum fiyatı', '13.000');
    expect(dugme('E-posta ve WhatsApp ile gönder')).toBeTruthy();
  });

  it('yalnız cebi olan işletmede yalnız WhatsApp gider, Google penceresi açılmaz', async () => {
    const depo = depoYap();
    ciz(depo, { kayit: { ...KAYIT, e: [] } });
    expect(screen.getByRole('checkbox', { name: 'E-posta' }).checked).toBe(false);
    fireEvent.click(dugme('WhatsApp ile gönder'));
    await screen.findByText(/WhatsApp açıldı/);
    expect(sira).toEqual(['numara', 'kayit', 'link', 'whatsapp']);
    // Mesajın gerçekten gönderildiği bilinemez: kaşe basılmaz.
    expect(screen.queryByText('Gönderildi')).toBeNull();
  });

  it('kanal kapatılabilir; ikisi de kapalıysa ne yapılacağı söylenir', async () => {
    const depo = depoYap();
    ciz(depo);
    fireEvent.click(screen.getByRole('checkbox', { name: 'WhatsApp' }));
    expect(dugme('E-posta ile gönder')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'E-posta' }));
    fireEvent.click(dugme('Gönder'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/E-posta ya da WhatsApp seçin/);
    expect(sira).toEqual([]);
  });

  it('adresi olmayan işletmeye elle yazılan adres kullanılır ve takipte saklanır', async () => {
    const depo = depoYap();
    ciz(depo, { kayit: { ...KAYIT, t: ['+902324641006'], e: [] }, takip: { durum: 'gorusuldu', not: 'Mail istedi', ozet: {} } });
    yaz('E-posta adresi', 'patron@makas.example');
    expect(screen.getByRole('checkbox', { name: 'E-posta' }).checked).toBe(true);
    fireEvent.click(dugme('E-posta ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.eposta.gonder.mock.calls[0][0].alici).toBe('patron@makas.example');
    expect(depo.takipKaydet).toHaveBeenCalledWith('x1', { durum: 'teklif', not: 'Mail istedi' }, expect.objectContaining({ eposta: 'patron@makas.example', tel: '+902324641006' }));
  });

  it('yanlış yazılmış adres ve numara gönderilmeden söylenir', async () => {
    const depo = depoYap();
    ciz(depo);
    yaz('E-posta adresi', 'makas@');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/E-posta adresini kontrol edin/);
    yaz('E-posta adresi', 'makas@ornek.example');
    yaz('Cep numarası', '0232 464 10 06');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/5 ile başlayan cep numarası/);
    expect(sira).toEqual([]);
  });

  it('birden çok adresi varsa tek dokunuşla değiştirilir', () => {
    ciz(depoYap());
    fireEvent.click(dugme('info@makas.example'));
    expect(screen.getByLabelText('E-posta adresi').value).toBe('info@makas.example');
  });
});

describe('Teklif gönder: fiyat', () => {
  it('fiyat değişince belge, WhatsApp mesajı ve kayıt yeni fiyatı taşır; eski fiyat üstü çizili kalır', async () => {
    const depo = depoYap();
    const { container } = ciz(depo);
    yaz('Profesyonel kurulum fiyatı', '14.500');
    const paket = container.querySelector('.teklif-belge .tb-paket--onerilen');
    expect(paket.querySelector('.tb-fiyat').textContent).toContain('14.500 TL');
    expect(paket.querySelector('s').textContent).toBe('15.900 TL');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.teklifKaydet.mock.calls[0][0]).toMatchObject({ kurulum: 14500, aylik: 790, form: { fiyatlar: { profesyonel: { kurulum: 14500, aylik: 790 } } } });
    expect(waMesaji()).toContain('kurulum 14.500 TL (liste fiyatı 15.900 TL)');
  });

  it('hazır indirim bütün paketlere uygulanır, "Yok" liste fiyatına döner; eski fiyat istenmezse yazmaz', () => {
    const { container } = ciz(depoYap());
    const kutu = (ad) => screen.getByLabelText(`${ad} kurulum fiyatı`).value;
    fireEvent.click(dugme('%10'));
    expect([kutu('Başlangıç'), kutu('Profesyonel'), kutu('Premium')]).toEqual(['7.110', '14.300', '25.100']);
    expect(dugme('%10').getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelectorAll('.teklif-belge s')).toHaveLength(6);
    fireEvent.click(screen.getByRole('checkbox', { name: /Eski fiyatı/ }));
    expect(container.querySelectorAll('.teklif-belge s')).toHaveLength(0);
    fireEvent.click(dugme('Yok'));
    expect(kutu('Profesyonel')).toBe('15.900');
    expect(screen.queryByRole('checkbox', { name: /Eski fiyatı/ })).toBeNull();
  });

  it('önerilen paket, not ve geçerlilik belgeye yansır', () => {
    const { container } = ciz(depoYap());
    fireEvent.click(screen.getByRole('radio', { name: 'Premium' }));
    yaz('Teklife not (isteğe bağlı)', 'İlk ay hizmet bedeli alınmaz.');
    yaz('Geçerlilik (gün)', '7');
    const belge = container.querySelector('.teklif-belge').textContent;
    expect(container.querySelector('.tb-paket--onerilen h3').textContent).toBe('Premium');
    expect(belge).toContain('İlk ay hizmet bedeli alınmaz.');
    expect(belge).toContain('02.01.2027 tarihine kadar');
  });

  it('anlaşılmayan fiyatla gönderilmez; belge son geçerli fiyatta kalır', async () => {
    const depo = depoYap();
    const { container } = ciz(depo);
    yaz('Profesyonel kurulum fiyatı', 'on bin');
    expect(container.querySelector('.tb-paket--onerilen .tb-fiyat').textContent).toContain('15.900 TL');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    expect((await screen.findByRole('alert')).textContent).toContain('Profesyonel paketin kurulum fiyatını yazın');
    expect(sira).toEqual([]);
  });
});

describe('Teklif gönder: aksilikler', () => {
  const gonder = () => fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));

  it('internet yoksa numara harcanmaz', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    ciz(depoYap());
    gonder();
    expect((await screen.findByRole('alert')).textContent).toMatch(/İnternet bağlantısı yok/);
    expect(sira).toEqual([]);
  });

  it('ajans bilgileri eksikse müşteriye "[Telefonunuz]" gitmez', async () => {
    ciz(depoYap(), { ayar: ayarBirlestir(VARSAYILAN_AYAR, { ajans: { ad: 'Ege Dijital', yetkili: 'Deniz Örnek' } }) });
    gonder();
    const uyari = await screen.findByRole('alert');
    expect(uyari.textContent).toMatch(/telefon, e-posta/);
    expect(uyari.querySelector('a').getAttribute('href')).toBe('#/ayarlar');
    expect(sira).toEqual([]);
  });

  it('Google penceresi kapatılırsa hiçbir şey gönderilmez, numara harcanmaz, yeniden denenebilir', async () => {
    const bagla = vi.fn().mockRejectedValueOnce(new GmailHatasi('vazgecildi', 'Google penceresi tamamlanmadan kapandı.')).mockResolvedValueOnce('teklif@ornek.example');
    const depo = depoYap({ eposta: { bagla } });
    ciz(depo);
    gonder();
    expect((await screen.findByRole('alert')).textContent).toContain('Google penceresi tamamlanmadan kapandı.');
    expect(sira).toEqual([]);
    gonder();
    await screen.findByText('Gönderildi');
    expect(sira).toEqual(['numara', 'kayit', 'link', 'eposta', 'whatsapp']);
  });

  it('e-posta gidemezse WhatsApp yine açılır; neden, çözüm ve yedek yol gösterilir', async () => {
    const gonderici = vi.fn().mockRejectedValueOnce(new GmailHatasi('kapali', 'Gmail gönderimi henüz açık değil.', 'https://console.cloud.google.com/apis/library/gmail.googleapis.com')).mockResolvedValueOnce({});
    const depo = depoYap({ eposta: { gonder: gonderici } });
    ciz(depo);
    gonder();
    expect((await screen.findByRole('alert')).textContent).toContain('Gmail gönderimi henüz açık değil.');
    expect(sekmeAc).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Google sayfasını aç' }).getAttribute('href')).toContain('console.cloud.google.com');
    const yedek = new URL(screen.getByRole('link', { name: "Gmail'de elle gönder" }).getAttribute('href'));
    expect(yedek.searchParams.get('to')).toBe('makas@ornek.example');
    expect(yedek.searchParams.get('authuser')).toBe('teklif@ornek.example');
    expect(depo.teklifGonderimi.mock.calls.map((c) => c[1].kanal)).toEqual(['whatsapp']);
    expect(depo.takipKaydet).toHaveBeenCalledTimes(1);

    // Yeniden denenince yalnız e-posta gider: yeni numara alınmaz, WhatsApp ikinci kez açılmaz.
    fireEvent.click(dugme('E-postayı yeniden dene'));
    await screen.findByText('Gönderildi');
    expect(depo.teklifNumarasiAl).toHaveBeenCalledTimes(1);
    expect(sekmeAc).toHaveBeenCalledTimes(1);
    expect(depo.teklifGonderimi.mock.calls.map((c) => c[1].kanal)).toEqual(['whatsapp', 'eposta']);
  });

  it("tarayıcı WhatsApp penceresini engellerse düğmesi çıkar; gönderim ancak basınca işlenir", async () => {
    sekmeAc.mockReturnValue(false);
    const depo = depoYap();
    ciz(depo, { kayit: { ...KAYIT, e: [] } });
    fireEvent.click(dugme('WhatsApp ile gönder'));
    const ac = await screen.findByRole('link', { name: "WhatsApp'ta aç" });
    expect(ac.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/905321234567\?text=/);
    expect(depo.teklifGonderimi).not.toHaveBeenCalled();
    expect(depo.takipKaydet).not.toHaveBeenCalled();
    fireEvent.click(ac);
    fireEvent.click(ac);
    expect(depo.teklifGonderimi).toHaveBeenCalledTimes(1);
    expect(depo.takipKaydet).toHaveBeenCalledTimes(1);
  });

  it('link kaydedilemezse gönderilmez; tekrar denenince aynı numara kullanılır', async () => {
    const paylasimAc = vi.fn().mockRejectedValueOnce(new Error('izin yok')).mockResolvedValueOnce();
    const depo = depoYap({ paylasimAc });
    ciz(depo);
    gonder();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Teklif gönderilemedi.*izin yok/);
    expect(depo.eposta.gonder).not.toHaveBeenCalled();
    expect(sekmeAc).not.toHaveBeenCalled();
    gonder();
    await screen.findByText('Gönderildi');
    expect(depo.teklifNumarasiAl).toHaveBeenCalledTimes(1);
  });

  it('kayıt yazılamadıysa tekrar denenince yeniden kaydedilir, numara değişmez', async () => {
    const teklifKaydet = vi.fn().mockRejectedValueOnce(new Error('ağ')).mockResolvedValueOnce();
    const depo = depoYap({ teklifKaydet });
    ciz(depo);
    gonder();
    await screen.findByRole('alert');
    gonder();
    await screen.findByText('Gönderildi');
    expect(depo.teklifNumarasiAl).toHaveBeenCalledTimes(1);
    expect(teklifKaydet.mock.calls.map(([t]) => t.no)).toEqual(['TKL-2026-0007', 'TKL-2026-0007']);
  });
});

describe('Teklif gönder: gönderen adresi', () => {
  it('belirlenmemişse Google penceresinde seçilen adres kişinin hesabı olur ve oradan gönderilir', async () => {
    const depo = depoYap();
    ciz(depo, { ayar: { ...AYAR, gonderim: { eposta: '', hesaplar: [] } } });
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.eposta.bagla).toHaveBeenCalledWith('');
    expect(depo.kisiKaydet).toHaveBeenCalledWith({ gonderen: 'secilen@ornek.example', hesaplar: ['secilen@ornek.example'] });
    expect(depo.ayarlariKaydet).not.toHaveBeenCalled();
    expect(depo.eposta.gonder.mock.calls[0][0].gonderen.eposta).toBe('secilen@ornek.example');
    expect(depo.teklifGonderimi).toHaveBeenCalledWith('TKL-2026-0007', { kanal: 'eposta', alici: 'makas@ornek.example', gonderen: 'secilen@ornek.example' });
  });

  it('gönderirken başka Google hesabı seçilir; yazılmış mesaj durur, teklif yeni hesaptan gider', async () => {
    const depo = depoYap();
    const { rerender } = ciz(depo);
    yaz('Mesaj', 'Kendi mesajım');
    fireEvent.click(dugme('Başka hesap seç'));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenCalledWith({ gonderen: 'secilen@ornek.example', hesaplar: ['secilen@ornek.example', 'teklif@ornek.example'] }));
    expect(depo.eposta.bagla).toHaveBeenLastCalledWith('');
    rerender(<TeklifEkrani kayit={KAYIT} ayar={{ ...AYAR, gonderim: { eposta: 'secilen@ornek.example', hesaplar: ['secilen@ornek.example', 'teklif@ornek.example'] } }} depo={depo} bugun={BUGUN} sekmeAc={sekmeAc} />);
    expect(screen.getByLabelText('Mesaj').value).toBe('Kendi mesajım');
    expect(screen.getByText(/secilen@ornek\.example adresinden gider/)).toBeTruthy();
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.eposta.gonder.mock.calls[0][0].gonderen.eposta).toBe('secilen@ornek.example');
  });

  it('daha önce kullanılan hesaplar arasında pencere açılmadan geçilir', async () => {
    const depo = depoYap();
    ciz(depo, { ayar: { ...AYAR, gonderim: { eposta: 'teklif@ornek.example', hesaplar: ['teklif@ornek.example', 'kisisel@ornek.example'] } } });
    const secenekler = screen.getByRole('group', { name: 'Gönderen hesap' });
    expect(within(secenekler).getAllByRole('button').map((d) => [d.textContent, d.getAttribute('aria-pressed')])).toEqual([['teklif@ornek.example', 'true'], ['kisisel@ornek.example', 'false']]);
    fireEvent.click(within(secenekler).getByRole('button', { name: 'kisisel@ornek.example' }));
    await waitFor(() => expect(depo.kisiKaydet).toHaveBeenCalledWith({ gonderen: 'kisisel@ornek.example', hesaplar: ['kisisel@ornek.example', 'teklif@ornek.example'] }));
    expect(depo.eposta.bagla).not.toHaveBeenCalled();
  });

  it('hesap penceresi kapatılırsa eski hesap kalır ve neden söylenir', async () => {
    const depo = depoYap({ eposta: { bagla: vi.fn(async () => { throw new GmailHatasi('vazgecildi', 'Google penceresi tamamlanmadan kapandı.'); }) } });
    ciz(depo);
    fireEvent.click(dugme('Başka hesap seç'));
    expect((await screen.findByRole('alert')).textContent).toContain('Google penceresi tamamlanmadan kapandı.');
    expect(depo.kisiKaydet).not.toHaveBeenCalled();
    expect(screen.getByText(/teklif@ornek\.example adresinden gider/)).toBeTruthy();
  });

  it('hesap bağlıysa pencere açılmaz', async () => {
    const depo = depoYap({ eposta: { bagli: vi.fn((e) => e === 'teklif@ornek.example') } });
    ciz(depo);
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.eposta.bagla).not.toHaveBeenCalled();
  });

  it('gönderici yoksa (yerel mod) e-posta, metni hazır olarak Gmail penceresinde açılır', async () => {
    const depo = depoYap({ eposta: null });
    depo.eposta = null;
    ciz(depo);
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    const link = await screen.findByRole('link', { name: "E-postayı Gmail'de aç" });
    expect(new URL(link.getAttribute('href')).searchParams.get('to')).toBe('makas@ornek.example');
    fireEvent.click(link);
    expect(depo.teklifGonderimi).toHaveBeenLastCalledWith('TKL-2026-0007', { kanal: 'gmail', alici: 'makas@ornek.example' });
  });
});

describe('Teklif gönder: yeniden gönderme ve kayıtlar', () => {
  async function ilkGonderim() {
    const depo = depoYap();
    ciz(depo);
    yaz('Profesyonel kurulum fiyatı', '14.500');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    const teklif = { ...depo.teklifKaydet.mock.calls[0][0], paylasimId: depo.paylasimAc.mock.calls[0][1], zaman: new Date(), gonderimler: [{ kanal: 'eposta', alici: 'makas@ornek.example', gonderen: 'teklif@ornek.example', kim: 'deniz@ornek.example', zaman: new Date(2026, 11, 26, 14, 0) }] };
    cleanup();
    sira = [];
    return teklif;
  }

  it('işletme yeniden açılınca son teklifin fiyatı gelir; değişmeden gönderilirse numara ve link aynı kalır', async () => {
    const eski = await ilkGonderim();
    const depo = depoYap();
    ciz(depo, { teklifler: [eski], takip: { durum: 'teklif', not: '', ozet: {} } });
    expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('14.500');
    expect(screen.getByText(/Teklif No: TKL-2026-0007/)).toBeTruthy();
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(sira).toEqual(['hesap', 'eposta', 'whatsapp']);
    expect(waMesaji()).toContain(`#${eski.paylasimId}`);
    expect(waMesaji()).toContain('yeniden paylaşıyorum');
  });

  it('fiyat değişince ya da süresi dolunca yeni numara ve yeni link alınır', async () => {
    const eski = await ilkGonderim();
    const depo = depoYap({ teklifNumarasiAl: adim('numara', 'TKL-2026-0008') });
    const { unmount } = ciz(depo, { teklifler: [eski] });
    yaz('Profesyonel kurulum fiyatı', '13.900');
    expect(screen.getByText(/Teklif No: Taslak/)).toBeTruthy();
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.teklifKaydet.mock.calls[0][0]).toMatchObject({ no: 'TKL-2026-0008', kurulum: 13900 });
    expect(waMesaji()).not.toContain(eski.paylasimId);
    unmount();

    ciz(depoYap(), { teklifler: [eski], bugun: '2027-01-11' });
    expect(screen.getByText(/Teklif No: Taslak/)).toBeTruthy();
    expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('14.500');
  });

  it('teklifler ekrandan sonra gelirse dokunulmamış fiyatlar son teklife uyar, dokunulmuşsa bozulmaz', async () => {
    const eski = await ilkGonderim();
    const props = { kayit: KAYIT, ayar: AYAR, depo: depoYap(), bugun: BUGUN, sekmeAc };
    const { rerender, unmount } = render(<TeklifEkrani {...props} teklifler={[]} />);
    expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('15.900');
    rerender(<TeklifEkrani {...props} teklifler={[eski]} />);
    await waitFor(() => expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('14.500'));
    unmount();
    const ikinci = render(<TeklifEkrani {...props} teklifler={[]} />);
    yaz('Profesyonel kurulum fiyatı', '9.900');
    ikinci.rerender(<TeklifEkrani {...props} teklifler={[eski]} />);
    expect(screen.getByLabelText('Profesyonel kurulum fiyatı').value).toBe('9.900');
  });

  it('olumlu ve kazanılmış işletmenin durumu geri alınmaz', async () => {
    for (const durum of ['olumlu', 'kazanildi']) {
      const depo = depoYap();
      ciz(depo, { takip: { durum, not: 'x', ozet: { tel: '+905321234567', eposta: 'makas@ornek.example' } } });
      fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
      await screen.findByText('Gönderildi');
      expect(depo.takipKaydet).not.toHaveBeenCalled();
      cleanup();
    }
    const depo = depoYap();
    ciz(depo, { takip: { durum: 'olumlu', not: 'x', ozet: { tel: '+905321234567', eposta: 'makas@ornek.example' } } });
    yaz('E-posta adresi', 'yeni@makas.example');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.takipKaydet.mock.calls).toEqual([['x1', { durum: 'olumlu', not: 'x' }, expect.objectContaining({ eposta: 'yeni@makas.example' })]]);
  });

  it('önceki teklifler gönderimleriyle listelenir; müşteri linki açılır ve kapatılır', async () => {
    const eski = await ilkGonderim();
    const depo = depoYap();
    ciz(depo, { teklifler: [eski] });
    const liste = screen.getByRole('list', { name: 'Önceki teklifler' });
    expect(liste.textContent).toMatch(/TKL-2026-0007.*14\.500 TL.*makas@ornek\.example.*teklif@ornek\.example hesabından/s);
    expect(within(liste).getByRole('link', { name: /Linki aç/ }).getAttribute('href')).toBe(`${window.location.origin}/teklif.html#${eski.paylasimId}`);
    // Kapatılan link müşteride bir daha açılmaz: tek dokunuşla kapanmaz.
    fireEvent.click(within(liste).getByRole('button', { name: /Linki kapat/ }));
    expect(depo.paylasimKapat).not.toHaveBeenCalled();
    fireEvent.click(within(liste).getByRole('button', { name: 'Evet, kapat' }));
    expect(depo.paylasimKapat).toHaveBeenCalledWith('TKL-2026-0007', eski.paylasimId);
  });

  it('link kapatılamazsa kapatıldığı söylenmez', async () => {
    const eski = await ilkGonderim();
    render(<Bildirimler />);
    ciz(depoYap({ paylasimKapat: vi.fn(async () => { throw new Error('izin yok'); }) }), { teklifler: [eski] });
    fireEvent.click(screen.getByRole('button', { name: /Linki kapat/ }));
    fireEvent.click(dugme('Evet, kapat'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Link kapatılamadı: izin yok/);
    expect(screen.queryByText(/linki kapatıldı/)).toBeNull();
  });

  it('kazanılan müşteride elle yazılan yeni adres müşteri kartına yazılır; takip kaydı açılmaz', async () => {
    const depo = depoYap({ musteriKaydet: vi.fn(async () => {}) });
    const ozet = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example' };
    const musteri = { ozet, sozlesme: null, dipnot: 'Not', kazanma: '2026-12-01' };
    ciz(depo, { musteri, takip: { durum: 'kazanildi', not: '', ozet } });
    yaz('E-posta adresi', 'yeni@makas.example');
    fireEvent.click(dugme('E-posta ve WhatsApp ile gönder'));
    await screen.findByText('Gönderildi');
    expect(depo.musteriKaydet.mock.calls).toEqual([['x1', { ...musteri, ozet: { ...ozet, eposta: 'yeni@makas.example' } }, ['ozet']]]);
    expect(depo.takipKaydet).not.toHaveBeenCalled();
  });

  it('başka yoldan göndermek için yalnız müşteri linki alınabilir', async () => {
    const depo = depoYap();
    ciz(depo);
    fireEvent.click(dugme('Müşteri linki al'));
    const kutu = await screen.findByLabelText('Müşteri linki');
    expect(kutu.value).toBe(`${window.location.origin}/teklif.html#${depo.paylasimAc.mock.calls[0][1]}`);
    expect(depo.eposta.gonder).not.toHaveBeenCalled();
    expect(depo.takipKaydet).toHaveBeenCalledWith('x1', { durum: 'teklif', not: '' }, expect.anything());
  });
});
