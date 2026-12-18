// Kaydın web sitesi ve dijital varlık bilgisi (radar/web.py alan_adi, degerlendirme, dijital_varlik_ozeti).
//
// Kayıtlar canlı site denetiminden geçmez (Python veri paketi "kontrol edilmedi" sayar). Uygulamadaki
// isteğe bağlı HTTPS yoklaması kayda site: 'acilmadi' | 'aciliyor' yazar:
//   'acilmadi' -> Python'daki "calismiyor" durumu gibi puanlanır;
//   'aciliyor' -> hiçbir şey iddia edilmez (site içeriği incelenmedi), "kontrol edilmedi" kalır.

export const UCRETSIZ_ALAN_SORUNU = 'Ücretsiz alt alan adı kullanılıyor (kendi alan adınız yok, kurumsal görünmüyor)';

/** 'https://www.firma.com.tr/iletisim' -> 'firma.com.tr' (Python urlsplit().hostname ile aynı ayrıştırma). */
export function alanAdi(url) {
  const m = /^[A-Za-z][A-Za-z0-9+.-]*:(.*)$/s.exec(String(url ?? '').trim());
  const kalan = m ? m[1] : String(url ?? '').trim();
  if (!kalan.startsWith('//')) return '';
  const netloc = kalan.slice(2).split(/[/?#]/)[0];
  const sunucu = netloc.slice(netloc.lastIndexOf('@') + 1);
  let host = sunucu.startsWith('[') ? sunucu.slice(1, sunucu.indexOf(']') >>> 0) : sunucu.split(':')[0];
  host = host.toLowerCase().replace(/\.+$/, '');
  for (const onek of ['www.', 'm.', 'mobile.', 'tr-tr.', 'tr.']) {
    if (host.startsWith(onek) && host.split('.').length - 1 >= 2) {
      host = host.slice(onek.length);
      break;
    }
  }
  return host;
}

/** Mesajlardaki bölge adı: mahalle, yoksa ilçe, yoksa il. */
export const bolgeAdi = (kayit) => kayit?.mahalle || kayit?.ilce || kayit?.il || '';

/** Python'daki isl.site sözlüğünün karşılığı (web sitesi yoksa null). */
export function siteNesnesi(kayit) {
  if (!kayit?.w) return null;
  return {
    durum: kayit.site === 'acilmadi' ? 'calismiyor' : 'kontrol_edilmedi',
    sorunlar: kayit.wt === 'ucretsiz' ? [UCRETSIZ_ALAN_SORUNU] : [],
  };
}

/** '' (site yok) | 'calismiyor' | 'sorunlu' (ücretsiz alt alan) | 'kontrol_edilmedi' */
export function siteDegerlendirme(kayit) {
  if (!kayit?.w) return '';
  if (kayit.site === 'acilmadi') return 'calismiyor';
  return kayit.wt === 'ucretsiz' ? 'sorunlu' : 'kontrol_edilmedi';
}

/** "Instagram, Yemeksepeti" ya da "Hiçbiri" (dizin siteleri sayılmaz). */
export function dijitalVarlik(kayit) {
  const adlar = [...Object.keys(kayit?.so || {}), ...Object.keys(kayit?.pl || {})];
  if (!kayit?.w && kayit?.es) adlar.push('kapanmış business.site');
  if (!kayit?.w && kayit?.os) adlar.push(`e-posta alan adı ${alanAdi(kayit.os)} (site olabilir)`);
  return [...new Set(adlar)].join(', ') || 'Hiçbiri';
}
