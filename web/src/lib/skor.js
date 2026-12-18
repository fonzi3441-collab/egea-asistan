// Satış fırsatı puanı (radar/skor.py skor_hesapla karşılığı). Kayıtlardaki p alanı Python'da hesaplanır;
// burası yalnızca HTTPS yoklaması site durumunu değiştirdiğinde puanı yeniden hesaplar.
// Overture verisinde yorum sayısı ve Google puanı olmadığından o iki artı burada yoktur.
import { sektor } from './sektor.js';
import { dijitalVarlik, siteDegerlendirme, siteNesnesi } from './site.js';
import { telefonlar, tercihEdilen } from './telefon.js';

export { siteDegerlendirme };

/** Sıcak ≥ 70, Ilık 50–69, Soğuk < 50 */
export const oncelik = (p) => (p >= 70 ? 'sicak' : p >= 50 ? 'ilik' : 'soguk');

const ULASIM_HESAPLARI = ['Instagram', 'Facebook', 'WhatsApp'];

export function skorHesapla(kayit, s) {
  let p;
  if (!kayit.w) {
    p = kayit.es || dijitalVarlik(kayit) === 'Hiçbiri' ? 45 : 42;
    if (kayit.os) p -= 12; // kurumsal e-postası var: sitesi olabilir, önce kontrol edilmeli
  } else {
    const d = siteDegerlendirme(kayit);
    if (d === 'calismiyor') p = 40;
    else if (d === 'sorunlu') p = 18 + Math.min(8, 2 * (siteNesnesi(kayit).sorunlar.length || 1));
    else if (d === 'iyi') p = 6;
    else p = 10;
  }
  const tel = tercihEdilen(telefonlar(kayit));
  if (tel) {
    p += 15;
    if (tel.mobil) p += 5;
  } else if (ULASIM_HESAPLARI.some((a) => Object.hasOwn(kayit.so || {}, a))) {
    p += 5;
  }
  if (kayit.e?.length) p += 5;
  p += Math.trunc(Number(s?.oncelik ?? 5));
  if (kayit.g !== null && kayit.g !== undefined) {
    if (kayit.g < 0.5) p -= 10;
    else if (kayit.g < 0.6) p -= 5;
  }
  if (kayit.d === 'gecici_kapali') p -= 15;
  return Math.max(0, Math.min(100, Math.trunc(p)));
}

/** HTTPS yoklaması sonucunu ('acilmadi' | 'aciliyor') işleyip puanı güncellenmiş yeni kayıt döndürür. */
export function siteSonucuUygula(kayit, sonuc) {
  const yeni = { ...kayit, site: sonuc };
  yeni.p = skorHesapla(yeni, sektor(kayit.s));
  return yeni;
}
