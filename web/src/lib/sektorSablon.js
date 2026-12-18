// Sektör teklif şablonları ekranı (radar/sablon_uret.py sektor_md bölümlerinin karşılığı).
import { paketTablosu, roiHesapla } from './fiyat.js';
import { takipMesaji, yerTutuculariDoldur } from './mesaj.js';
import { bolgeDoldur } from './sektor.js';

/** Sık itirazlar ve cevapları: [itiraz, cevap] */
export const ITIRAZLAR = [
  [
    "\"Instagram'ım var, yetiyor.\"",
    "Instagram'da sadece sizi zaten takip edenler görüyor. Google'da \"[bölge] [hizmet]\" diye arayan yeni müşteri ise web sitesi ve Google profili olan rakibe gidiyor. Site, Instagram'ı da besler: tek tıkla randevu/sipariş, menü, fiyat listesi orada durur.",
  ],
  [
    "\"Pahalı.\"",
    "Aylık maliyeti günlük bir çay-simit parasına bölün; ayda [X] yeni müşteri kazandırması yeterli. Başlangıç paketiyle küçük başlayıp sonuç gördükçe büyütebiliriz.",
  ],
  [
    "\"Daha önce yaptırdım, işe yaramadı.\"",
    "Çoğu site yapılıp bırakılıyor. Biz siteyi Google profili, yorum toplama ve randevu/sipariş sistemiyle birlikte kuruyor, ilk 3 ay sonuçları (arama, tıklama, talep sayısı) birlikte ölçüyoruz.",
  ],
  [
    "\"Zamanım yok.\"",
    "Sizden sadece 15 dakikalık bir görüşme ve birkaç fotoğraf istiyoruz; gerisini biz hazırlıyoruz. Sistem kurulduktan sonra telefonla randevu/sipariş trafiği azaldığı için zaman kazandırıyor.",
  ],
  [
    "\"Düşüneyim.\"",
    "Tabii. Kararınızı kolaylaştırmak için size özel kısa bir örnek hazırlayıp göndereyim mi? Bakıp beğenmezseniz hiçbir yükümlülüğünüz olmaz. [Gün] günü tekrar yazabilir miyim?",
  ],
  [
    "\"Müşterim zaten mahalleden, internete ihtiyacım yok.\"",
    "Mahalleye yeni taşınanlar ve yoldan geçenler de önce Google'a bakıyor. Mevcut müşteriniz için de online randevu/sipariş ve hatırlatma, gelme sıklığını artırıyor.",
  ],
];

const SABLON_YER_TUTUCULARI = [
  ['firma', '[Firma Adı]'],
  ['bolge', '[Bölge]'],
  ['gonderen', '[Adınız]'],
  ['ajans', '[Ajans Adı]'],
  ['durum', "[durum: ör. Google'da işletmenize ait bir web sitesi göremedim]"],
];

/** Sektörün doldurulacak yerleri köşeli parantezli ilk WhatsApp mesajı. */
export function sektorMesaji(sektor, ayar) {
  const ret = ayar?.mesaj?.ret_satiri || '';
  return yerTutuculariDoldur(sektor?.mesaj ?? '', SABLON_YER_TUTUCULARI) + (ret ? `\n${ret}` : '');
}

/** Sektör ekranının bölümleri: neden şimdi, sorunlar, "neler yapılabilir", (A) paket teklifi,
 * (B) çözüm odaklı teklif, (C) ilk mesaj, (D) takip mesajı, (E) başarı ölçütleri. */
export function sektorBolumleri(sektor, ayar) {
  const t = ayar.teklif;
  const birim = t.para_birimi ?? 'TL';
  const paketler = paketTablosu(sektor, ayar, undefined, '[Bölge]');
  const onerilen = paketler.find((p) => p.onerilen);
  const cozumler = [...(sektor.cozumler || [])]
    .sort((a, b) => (a.oncelik ?? 5) - (b.oncelik ?? 5))
    .map((c) => ({
      ...c,
      ad: bolgeDoldur(c.ad, '[Bölge]'),
      aciklama: bolgeDoldur(c.aciklama, '[Bölge]'),
      fayda: bolgeDoldur(c.fayda, '[Bölge]'),
    }));
  return {
    nedenSimdi: sektor.giris || '',
    uyari: sektor.uyari || '',
    sorunlar: sektor.sorunlar || [],
    cozumler,
    A: {
      paketler,
      kdvMetni: t.fiyatlara_kdv_dahil ? 'KDV dahildir' : `KDV (%${t.kdv_orani ?? 20}) dahil değildir`,
      odeme: t.odeme_kosullari || '',
      gecerlilikGun: t.gecerlilik_gun ?? 15,
    },
    B: {
      konu: `[Firma Adı] için ${cozumler[0]?.ad ?? 'dijital çözüm'} önerisi`,
      cozumler: cozumler.slice(0, 4),
      roi: roiHesapla(sektor, onerilen, birim),
      onerilen,
      teslimGun: onerilen.teslim_gun || 14,
    },
    C: sektorMesaji(sektor, ayar),
    D: takipMesaji(sektor),
    E: sektor.basari_olcutleri || [],
  };
}
