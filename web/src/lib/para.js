// Muhasebe tutarları tam sayı kuruştur (1.250,50 TL -> 125050): kayan nokta yuvarlaması para kaybettirmez.

/** Tek kayıtta kabul edilen en büyük tutar (1 milyar TL); Firestore kuralındaki sınırla aynıdır. */
export const KURUS_SINIRI = 100_000_000_000;

/** Yazılan tutar -> kuruş. "1.250,50 TL", "1250,5", "1.250" ve "12.50" okunur; anlaşılmayan yazıda null
 *  (tahmin edilmez: "1,250" binlik mi ondalık mı belli değildir). */
export function kurusOku(metin) {
  const t = String(metin ?? '').replace(/[\s₺]/g, '').replace(/TL$/i, '');
  let tam;
  let ondalik = '';
  if (/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(t)) [tam, ondalik] = t.replaceAll('.', '').split(',');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) tam = t.replaceAll('.', '');
  else if (/^\d+\.\d{1,2}$/.test(t)) [tam, ondalik] = t.split('.');
  else if (/^\d+$/.test(t)) tam = t;
  else return null;
  const kurus = Number(tam) * 100 + Number(ondalik.padEnd(2, '0'));
  return kurus <= KURUS_SINIRI ? kurus : null;
}

/** 125050 -> "1.250,50" (kuruş yoksa "1.250"): giriş kutusunda düzenlenecek biçim. */
export function kurusGiris(kurus) {
  if (kurus === null || kurus === undefined) return '';
  const n = Math.round(Math.abs(kurus));
  const tam = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const ondalik = n % 100;
  return (kurus < 0 ? '-' : '') + tam + (ondalik ? `,${String(ondalik).padStart(2, '0')}` : '');
}

/** 125050 -> "1.250,50 TL" */
export const kurusMetni = (kurus, birim = 'TL') => kurusGiris(kurus) + (birim ? ` ${birim}` : '');

/** KDV hariç tutara KDV ekler. */
export const kdvEkle = (net, oran) => Math.round((net * (100 + (oran || 0))) / 100);

/** KDV dahil tutarı ayırır; net + kdv her zaman brüte eşittir. */
export function kdvAyir(brut, oran) {
  const kdv = oran > 0 ? Math.round((brut * oran) / (100 + oran)) : 0;
  return { net: brut - kdv, kdv };
}
