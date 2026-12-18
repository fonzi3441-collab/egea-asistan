// Kişiselleştirilmiş ilk mesaj ve takip mesajı (radar/skor.py durum_cumlesi, mesaj_olustur;
// radar/sablon_uret.py takip_mesaji karşılığı).
import { guzelAd } from './metin.js';
import { alanAdi, bolgeAdi, siteNesnesi } from './site.js';

const SORUN_CUMLESI = [
  ['SSL sertifikası', 'sitenizin güvenlik sertifikası hatalı görünüyor, tarayıcılar uyarı veriyor'],
  ['Güvenli bağlantı', "sitenizde güvenli bağlantı (SSL) yok, tarayıcılar 'Güvenli değil' uyarısı gösteriyor"],
  ['Mobil uyumlu', 'siteniz telefondan girildiğinde düzgün görünmüyor'],
  ['Kendi web sitesi yok', 'web adresiniz doğrudan sosyal medya sayfanıza yönleniyor'],
  ['Ücretsiz alt alan', 'siteniz kendi alan adınızda değil, ücretsiz bir alt adreste duruyor'],
  ['Eski teknoloji', 'siteniz artık desteklenmeyen eski bir teknolojiyle hazırlanmış'],
  ['Uzun süredir', 'siteniz uzun süredir güncellenmemiş görünüyor'],
  ['Yavaş', 'siteniz oldukça yavaş açılıyor'],
  ['Google için temel SEO', "sitenizde Google'ın okuduğu temel bilgiler (başlık/açıklama) eksik"],
];

/** Mesajdaki {durum}: işletmenin dijital durumuna dair kısa, kibar tespit. */
export function durumCumlesi(kayit) {
  if (!kayit.w) {
    if (kayit.os) return "Google Haritalar'daki kaydınızda web siteniz görünmüyor";
    if (kayit.es) {
      return "Google'ın ücretsiz işletme sitesi hizmeti (business.site) kapandığı için eski web adresiniz artık açılmıyor";
    }
    const sosyal = Object.keys(kayit.so || {});
    const platform = Object.keys(kayit.pl || {})[0];
    if (platform) return `${platform} üzerinden ulaşılabiliyorsunuz ama kendi web siteniz görünmüyor`;
    if (sosyal.includes('Instagram')) {
      return "Instagram hesabınız var ama Google'da sizi arayanların ulaşabileceği bir web siteniz görünmüyor";
    }
    if (sosyal.length) return `${sosyal[0]} sayfanız var ama bir web siteniz görünmüyor`;
    return "Google'da işletmenize ait bir web sitesi göremedim";
  }
  const alan = alanAdi(kayit.w);
  const site = siteNesnesi(kayit);
  // Yalnızca HTTPS denendi: "site açılmıyor" demek yanlış olabilir (http ile açılıyor olabilir)
  if (site.durum === 'calismiyor') {
    return `web sitenize (${alan}) güvenli bağlantıyla (https) girmeye çalıştım ama açılmadı`;
  }
  for (const sorun of site.sorunlar) {
    for (const [anahtar, cumle] of SORUN_CUMLESI) {
      if (sorun.startsWith(anahtar)) return `web sitenizi (${alan}) inceledim; ${cumle}`;
    }
  }
  return `web sitenizi (${alan}) inceledim`;
}

const doldur = (metin, degerler) =>
  degerler.reduce((m, [k, v]) => m.split(`{${k}}`).join(String(v)), String(metin ?? ''));

/** Sektör mesaj şablonundan işletmeye özel ilk WhatsApp mesajı. */
export function mesajOlustur(kayit, sektor, ayar, bolge = '') {
  const ajans = ayar?.ajans || {};
  let metin = doldur(sektor?.mesaj || '', [
    ['firma', guzelAd(kayit.ad)],
    ['bolge', bolge || bolgeAdi(kayit) || 'bölgenizdeki'],
    ['durum', durumCumlesi(kayit)],
    ['gonderen', ajans.yetkili || '[Adınız]'],
    ['ajans', ajans.ad || '[Ajansınız]'],
  ]);
  const ret = ayar?.mesaj?.ret_satiri || '';
  if (ret) metin = `${metin.trimEnd()}\n${ret}`;
  return metin;
}

/** Cevap gelmezse 3-4 gün sonra gönderilen kısa takip mesajı. */
export function takipMesaji(sektor, firma = '[Firma Adı]') {
  const cozumler = [...(sektor?.cozumler || [])].sort((a, b) => (a.oncelik ?? 5) - (b.oncelik ?? 5));
  const konu = cozumler.length ? cozumler[0].ad.replace(/İ/g, 'i').toLowerCase() : 'dijital çözümler';
  return (
    `Merhaba ${firma}, geçen hafta ${konu} konusunda yazmıştım. Size özel hazırladığım örneği 2 dakikada ` +
    'gösterebilirim; bu hafta uygun bir saatiniz var mı? İlgilenmiyorsanız da yazmanız yeterli, tekrar ' +
    'rahatsız etmem.'
  );
}

export { doldur as yerTutuculariDoldur };
