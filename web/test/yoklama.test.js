// İsteğe bağlı HTTPS yoklaması: fetch(no-cors) çözülürse "aciliyor", reddedilir ya da zaman aşımına uğrarsa
// "acilmadi". Sonuç puanı Python'daki "calismiyor" durumu gibi günceller (Task 3 siteSonucuUygula).
import { describe, expect, it, vi } from 'vitest';
import { cozumOner } from '../src/lib/sektor.js';
import { siteSonucuUygula } from '../src/lib/skor.js';
import { ozetle } from '../src/lib/tarama.js';
import { httpsAdresi, httpsYokla, topluYokla, yoklamayiUygula } from '../src/lib/yoklama.js';
import parite from './parite.json';

describe('httpsYokla', () => {
  it('fetch çözülürse "aciliyor"; istek no-cors, HEAD, çerezsiz ve yönlendiren bilgisi olmadan gider', async () => {
    const fetchFn = vi.fn(async () => ({ type: 'opaque', status: 0 }));
    expect(await httpsYokla('https://www.firma.com.tr/iletisim', { fetchFn })).toBe('aciliyor');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [adres, secenek] = fetchFn.mock.calls[0];
    expect(adres).toBe('https://www.firma.com.tr/iletisim');
    expect(secenek).toMatchObject({
      mode: 'no-cors',
      method: 'HEAD',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'follow',
    });
    expect(secenek.signal).toBeInstanceOf(AbortSignal);
  });

  it('fetch reddedilirse "acilmadi"', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await httpsYokla('https://kapali.example', { fetchFn })).toBe('acilmadi');
  });

  it('zaman aşımında "acilmadi" ve istek iptal edilir', async () => {
    let sinyal;
    const fetchFn = vi.fn((_adres, secenek) => {
      sinyal = secenek.signal;
      return new Promise(() => {}); // hiç yanıt gelmez, iptali de dinlemez
    });
    expect(await httpsYokla('https://yavas.example', { fetchFn, zamanAsimi: 30 })).toBe('acilmadi');
    expect(sinyal.aborted).toBe(true);
  });

  it('http:// adres https://\'e çevrilir; şemasız adrese https eklenir', async () => {
    const fetchFn = vi.fn(async () => ({}));
    await httpsYokla('http://www.firma.com/', { fetchFn });
    await httpsYokla('HTTP://Firma.com', { fetchFn });
    await httpsYokla('firma.com.tr', { fetchFn });
    expect(fetchFn.mock.calls.map(([u]) => u)).toEqual(['https://www.firma.com/', 'https://firma.com/', 'https://firma.com.tr/']);
  });

  it('http(s) dışı ya da geçersiz adres için istek atılmaz: "acilmadi"', async () => {
    const fetchFn = vi.fn(async () => ({}));
    for (const adres of ['javascript:alert(1)', 'ftp://firma.com', 'mailto:a@b.co', '', null, 'https://']) {
      expect(await httpsYokla(adres, { fetchFn })).toBe('acilmadi');
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('httpsAdresi', () => {
  it('yalnız https adresi döner', () => {
    expect(httpsAdresi('http://m.firma.com/a?b=1')).toBe('https://m.firma.com/a?b=1');
    expect(httpsAdresi('https://güzelsite.com')).toBe('https://xn--gzelsite-65a.com/');
    expect(httpsAdresi('firma.com:8443/x')).toBe('https://firma.com:8443/x');
    expect(httpsAdresi('data:text/html,x')).toBe('');
  });
});

describe('topluYokla', () => {
  const kayitlar = Array.from({ length: 20 }, (_, i) => ({ id: `k${i}`, w: i % 4 === 0 ? '' : `https://s${i}.example` }));

  it('yalnız sitesi olanları en fazla 6 eşzamanlı yoklar; ilerleme bildirir, sonuçları kimliğe göre döner', async () => {
    let anlik = 0;
    let enFazla = 0;
    const fetchFn = vi.fn(async (adres) => {
      anlik++;
      enFazla = Math.max(enFazla, anlik);
      await new Promise((r) => setTimeout(r, 5));
      anlik--;
      if (adres.startsWith('https://s3.')) throw new TypeError('kapalı');
      return {};
    });
    const ilerleme = vi.fn();
    const sonuc = await topluYokla(kayitlar, { fetchFn, ilerleme });
    expect(enFazla).toBe(6);
    expect(fetchFn).toHaveBeenCalledTimes(15);
    expect(sonuc.size).toBe(15);
    expect(sonuc.get('k3')).toBe('acilmadi');
    expect(sonuc.get('k1')).toBe('aciliyor');
    expect(sonuc.has('k0')).toBe(false);
    expect(ilerleme).toHaveBeenCalledWith(0, 15);
    expect(ilerleme).toHaveBeenLastCalledWith(15, 15);
  });

  it('eşzamanlılık ayarlanabilir; sitesi olmayan listede istek atılmaz', async () => {
    let anlik = 0;
    let enFazla = 0;
    const fetchFn = vi.fn(async () => {
      enFazla = Math.max(enFazla, ++anlik);
      await new Promise((r) => setTimeout(r, 2));
      anlik--;
      return {};
    });
    await topluYokla(kayitlar, { fetchFn, esZamanli: 2 });
    expect(enFazla).toBe(2);
    const bos = await topluYokla([{ id: 'a', w: '' }], { fetchFn: vi.fn() });
    expect(bos.size).toBe(0);
  });
});

describe('siteSonucuUygula sonrası (HTTPS ile açılmadı)', () => {
  const siteli = (wt) => parite.kayitlar.find((x) => x.kayit.wt === wt).kayit;

  it('puanın site bileşeni ücretsiz alt alanda 20\'den, kendi alanında 10\'dan 40\'a çıkar', () => {
    for (const [wt, fark] of [['ucretsiz', 20], ['kendi', 30]]) {
      const k = siteli(wt);
      expect(siteSonucuUygula(k, 'acilmadi').p - siteSonucuUygula(k, 'aciliyor').p).toBe(fark);
    }
  });

  it('çözümlerde site_yenileme öne çıkar', () => {
    const k = siteli('kendi');
    const ilkUc = (x) => cozumOner(x).map((c) => c.id);
    expect(ilkUc(k)).not.toContain('site_yenileme');
    expect(ilkUc(siteSonucuUygula(k, 'acilmadi'))).toContain('site_yenileme');
  });
});

describe('yoklamayiUygula', () => {
  it('puanlar güncellenir, liste puana göre yeniden sıralanır, özet yeniden sayılır; eski sonuç değişmez', () => {
    const kayitlar = parite.kayitlar.map((x) => x.kayit).sort((a, b) => b.p - a.p);
    const sonuc = { etiket: 'Kazımdirik', kayitlar, haric: [], ozet: ozetle(kayitlar, 3) };
    const atlas = kayitlar.find((k) => k.wt === 'kendi');
    const defne = kayitlar.find((k) => k.wt === 'ucretsiz');
    const yeni = yoklamayiUygula(sonuc, new Map([[atlas.id, 'acilmadi'], [defne.id, 'aciliyor']]));

    expect(yeni).not.toBe(sonuc);
    expect(sonuc.kayitlar.find((k) => k.id === atlas.id).site).toBeNull();
    const a = yeni.kayitlar.find((k) => k.id === atlas.id);
    expect(a.site).toBe('acilmadi');
    expect(a.p).toBe(siteSonucuUygula(atlas, 'acilmadi').p);
    expect(yeni.kayitlar.find((k) => k.id === defne.id).site).toBe('aciliyor');
    const puanlar = yeni.kayitlar.map((k) => k.p);
    expect(puanlar).toEqual([...puanlar].sort((x, y) => y - x));
    expect(yeni.ozet).toEqual(ozetle(yeni.kayitlar, 3));
    expect(yeni.yoklama).toEqual({ aciliyor: 1, acilmadi: 1 });
    expect(yeni.etiket).toBe('Kazımdirik');
  });
});
