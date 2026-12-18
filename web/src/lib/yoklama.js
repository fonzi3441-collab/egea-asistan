// İsteğe bağlı "HTTPS ile açılıyor mu?" yoklaması.
//
// Tarayıcı başka bir sitenin yanıtını okuyamaz (CORS). no-cors istek yalnızca bir HTTPS sunucusunun yanıt verip
// vermediğini söyler; bu yüzden sonuç iki türlüdür ve uygulama ancak bunu yazar:
//   "aciliyor": bir yanıt geldi (404 ya da hata sayfası da olabilir; içerik hakkında hiçbir şey iddia edilmez);
//   "acilmadi": bağlantı kurulamadı, sertifika geçersiz, http'ye yönlendirdi ya da süre içinde yanıt gelmedi.
// "acilmadi" Python'daki "calismiyor" durumu gibi puanlanır (skor.js siteSonucuUygula).
import { siteSonucuUygula } from './skor.js';
import { ozetle, sirayla } from './tarama.js';

export const YOKLAMA_ZAMAN_ASIMI = 8000;
export const YOKLAMA_ESZAMANLI = 6;

/** Adresin https:// biçimi; http(s) dışı şema ya da geçersiz adres için ''. */
export function httpsAdresi(url) {
  let u = String(url ?? '').trim();
  if (/^https?:\/\//i.test(u)) u = u.replace(/^https?:\/\//i, '');
  else if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^[^/:]+:\d/.test(u)) return ''; // javascript:, ftp:, mailto:…
  try {
    const p = new URL(`https://${u.replace(/^\/+/, '')}`);
    return p.protocol === 'https:' && p.hostname ? p.href : '';
  } catch {
    return '';
  }
}

/** Tek adres: "aciliyor" | "acilmadi". İstek çerezsiz ve yönlendiren bilgisi (uygulama adresi) olmadan gider. */
export async function httpsYokla(url, { zamanAsimi = YOKLAMA_ZAMAN_ASIMI, fetchFn = (...a) => globalThis.fetch(...a) } = {}) {
  const adres = httpsAdresi(url);
  if (!adres) return 'acilmadi';
  const iptal = new AbortController();
  let zamanlayici;
  const sure = new Promise((coz) => {
    zamanlayici = setTimeout(() => {
      iptal.abort();
      coz('acilmadi');
    }, zamanAsimi);
  });
  const istek = Promise.resolve()
    .then(() =>
      fetchFn(adres, {
        method: 'HEAD',
        mode: 'no-cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        redirect: 'follow',
        signal: iptal.signal,
      }),
    )
    .then(
      () => 'aciliyor',
      () => 'acilmadi',
    );
  try {
    return await Promise.race([istek, sure]);
  } finally {
    clearTimeout(zamanlayici);
  }
}

/** Sitesi olan kayıtları en fazla esZamanli istekle yoklar: Map<id, "aciliyor"|"acilmadi">.
 * ilerleme(biten, toplam) her yanıtta çağrılır. */
export async function topluYokla(kayitlar, { esZamanli = YOKLAMA_ESZAMANLI, ilerleme = () => {}, ...secenek } = {}) {
  const siteliler = kayitlar.filter((k) => k.w);
  const sonuc = new Map();
  let biten = 0;
  ilerleme(0, siteliler.length);
  await sirayla(siteliler, esZamanli, async (k) => {
    sonuc.set(k.id, await httpsYokla(k.w, secenek));
    ilerleme(++biten, siteliler.length);
  });
  return sonuc;
}

/** Yoklama sonuçlarıyla yeni tarama sonucu: puanlar güncellenir, liste puana göre yeniden sıralanır,
 * özet yeniden sayılır. yoklama: şimdiye kadar yoklanan kayıtların sayıları. */
export function yoklamayiUygula(sonuc, sonuclar) {
  const kayitlar = sonuc.kayitlar.map((k) => (sonuclar.has(k.id) ? siteSonucuUygula(k, sonuclar.get(k.id)) : k));
  kayitlar.sort((a, b) => b.p - a.p);
  const yoklama = { aciliyor: 0, acilmadi: 0 };
  for (const k of kayitlar) if (k.site === 'aciliyor' || k.site === 'acilmadi') yoklama[k.site]++;
  return { ...sonuc, kayitlar, ozet: ozetle(kayitlar, sonuc.ozet?.haric ?? sonuc.haric?.length ?? 0), yoklama };
}
