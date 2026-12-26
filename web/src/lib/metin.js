// Türkçe metin yardımcıları (radar/metin.py, radar/konum.py kisa_ad ve radar/skor.py guzel_ad karşılığı).

const ASCII = { ı: 'i', i: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
/** Yer adlarının sonundaki genel kelimeler (sade biçimde): "Mahallesi", "İlçesi"... */
export const GENEL_KELIMELER = new Set([
  'mahallesi', 'mahalle', 'mah', 'mh', 'ilcesi', 'ilce', 'ili', 'il', 'sehri', 'merkez', 'koyu', 'koy',
  'beldesi', 'belde', 'semti', 'bolgesi', 'turkiye', 'turkey', 'tr', 'cumhuriyeti',
]);

/** Python'daki str.split(): boşluklara göre böl, boşları at. */
export const kelimeler = (s) => String(s ?? '').split(/\s+/).filter(Boolean);

/** Türkçe kurallarıyla küçük harf (I→ı, İ→i). */
export function kucuk(s) {
  return String(s ?? '').replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
}

/** Cümle başı: ilk harf Türkçe kurala göre büyür ("internet" -> "İnternet"). */
export function ilkBuyuk(s) {
  const m = String(s ?? '');
  return (m[0] === 'i' ? 'İ' : m.slice(0, 1).toUpperCase()) + m.slice(1);
}

/** Jinja ilk_kucuk: ilk harf Türkçe kurala göre küçülür; ilk iki harf büyükse (kısaltma) dokunulmaz. */
export function ilkKucuk(metin) {
  const m = String(metin ?? '');
  const bas = m.slice(0, 2);
  return bas !== bas.toUpperCase() ? kucuk(m.slice(0, 1)) + m.slice(1) : m;
}

/** Eşleştirme için: "Kuaför Şükrü & Oğlu" -> "kuafor sukru oglu". */
export function sade(s) {
  const t = Array.from(kucuk(s), (c) => ASCII[c] ?? c)
    .join('')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ');
  return kelimeler(t).join(' ');
}

export function slug(s, uzunluk = 50) {
  return sade(s).replace(/ /g, '-').slice(0, uzunluk).replace(/^-+|-+$/g, '') || 'isletme';
}

/** "Kazımdirik Mahallesi" -> "Kazımdirik" (mesajlarda doğal dursun diye). */
export function kisaAd(ad) {
  const k = kelimeler(ad);
  while (k.length > 1 && GENEL_KELIMELER.has(sade(k[k.length - 1]))) k.pop();
  return k.join(' ');
}

const harfMi = (c) => /\p{L}/u.test(c);
const buyukMu = (c) => /\p{Uppercase}/u.test(c);

/** 'KUAFÖR ŞÜKRÜ HAİR DESİGN' -> 'Kuaför Şükrü Hair Design' (yalnızca tamamı büyük harfse). */
export function guzelAd(ad) {
  const metin = String(ad ?? '');
  const harfler = Array.from(metin).filter(harfMi);
  if (harfler.length < 4 || !harfler.every(buyukMu)) return metin;
  const sonuc = kelimeler(metin).map((k) => {
    const kod = Array.from(k);
    if (kod.length <= 2 && kod.every(harfMi) && k !== 'VE') return k; // "AŞ" gibi kısaltmalar
    const [ilk, ...kalan] = Array.from(kucuk(k));
    return (ilk === 'i' ? 'İ' : ilk.toUpperCase()) + kalan.join('');
  });
  return sonuc.join(' ').split(' Ve ').join(' ve ');
}
