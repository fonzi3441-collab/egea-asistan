// Ekranlarda kullanılan Türkçe sayı, tarih ve boyut biçimleri.
import { mesafeMetni } from './konum.js';

export const sayi = (n) => Number(n ?? 0).toLocaleString('tr-TR');

// Hosting JSON dosyalarını sıkıştırarak gönderir; gerçek il/ilçe dosyalarında gzip oranı ~3,5 ölçüldü.
const SIKISTIRMA_ORANI = 3.5;

export function indirmeBoyutu(hamBayt) {
  const mb = hamBayt / SIKISTIRMA_ORANI / 1e6;
  if (mb < 1) return "1 MB'tan az";
  return `yaklaşık ${mb.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
}

// Sayının okunuşunun son sesine göre bulunma eki (-da/-de/-ta/-te): 2026'da, 2027'de, 2023'te, 2040'ta.
const BIRLER = ['', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'];
const ONLAR = ['', 'da', 'de', 'da', 'ta', 'de', 'ta', 'te', 'de', 'da'];
export function bulunmaEki(n) {
  const s = Math.abs(Math.trunc(n));
  if (s % 10) return BIRLER[s % 10];
  if (s % 100) return ONLAR[(s % 100) / 10];
  return 'de'; // yüz, bin
}

const iki = (n) => String(n).padStart(2, '0');
const tarihe = (d) => (d == null || d === '' ? null : d instanceof Date ? d : new Date(d));

export function tarihMetni(d) {
  const t = tarihe(d);
  return t && !Number.isNaN(t.getTime()) ? `${iki(t.getDate())}.${iki(t.getMonth() + 1)}.${t.getFullYear()}` : '';
}

export function tarihSaatMetni(d) {
  const t = tarihe(d);
  return t && !Number.isNaN(t.getTime()) ? `${tarihMetni(t)} ${iki(t.getHours())}:${iki(t.getMinutes())}` : '';
}

/** "Veri: Overture 2026-12-16 · 17.12.2026'da hazırlandı" */
export function veriYasiMetni(dizin) {
  if (!dizin?.tarih) return '';
  const t = tarihe(dizin.tarih);
  const surum = String(dizin.overture ?? '').replace(/\.\d+$/, '');
  return `Veri: Overture ${surum} · ${tarihMetni(t)}'${bulunmaEki(t.getFullYear())} hazırlandı`;
}

const MAHALLE_EKI = /\s+(mahallesi|mahalle|mah\.?|mh\.?)$/i;

/** Seçilen bölgenin sokak tabelası metni: {ad: "Kazımdirik Mah.", alt: "Bornova, İzmir"}.
 *  Büyük harfe çevirme tabelayı çizen bileşenin işidir (toLocaleUpperCase('tr')). */
export function tabelaMetni(hedef, etiket = '') {
  const [bas, ...kalan] = String(etiket).split(' — ');
  const ust = kalan.join(' — ');
  switch (hedef?.tur) {
    case 'mahalle':
      return { ad: `${String(hedef.mahalle || bas).replace(MAHALLE_EKI, '')} Mah.`, alt: ust };
    case 'ilce':
      return { ad: bas, alt: ust };
    case 'il':
      return { ad: bas, alt: 'İl geneli' };
    case 'nokta':
      return { ad: hedef.ad || 'Seçilen nokta', alt: `${mesafeMetni(hedef.yaricap)} çevresi` };
    default:
      return { ad: bas, alt: ust };
  }
}

/** Kaynaktaki adres: kaçışlı ("\\n") ya da gerçek satır sonları virgüle döner, boş parçalar atılır. */
export function adresMetni(a) {
  return String(a ?? '')
    .split(/\\n|\r?\n/)
    .map((p) => p.trim().replace(/,+$/, '').trim())
    .filter(Boolean)
    .join(', ');
}

/** Veriden gelen adres yalnız http(s) ise bağlantı olur (javascript:, data: vb. asla). */
export function guvenliLink(url) {
  const s = String(url ?? '').trim();
  return /^https?:\/\/[^\s]+$/i.test(s) ? s : '';
}
