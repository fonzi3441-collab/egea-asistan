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

// "Kopyala" düğmeleri için A ve B bölümlerinin düz metni (radar/sablon_uret.py sektor_md'deki
// A ve B bölümlerinin markdown'suz, WhatsApp/e-postaya yapıştırılabilir hâli).

function imza(ayar) {
  const a = ayar?.ajans || {};
  return ['Saygılarımızla,', ...[a.yetkili, a.ad, a.telefon, a.e_posta].filter(Boolean)].join('\n');
}

/** (A) Paket ve fiyat odaklı sektörel teklif. */
export function paketTeklifiMetni(sektor, ayar) {
  const { A, nedenSimdi } = sektorBolumleri(sektor, ayar);
  const paketler = A.paketler.map((p) =>
    [
      `${p.ad}${p.onerilen ? ' (önerilen)' : ''}: ${p.kurulum_metin} kurulum + ${p.aylik_metin}/ay` +
        (p.teslim_gun ? `, ${p.teslim_gun} iş günü` : ''),
      p.icerik.length ? `İçerik: ${p.icerik.join('; ')}` : '',
    ].filter(Boolean).join('\n'),
  );
  return [
    `Konu: [Firma Adı] – ${sektor.ad} Dijital Paket Teklifi`,
    'Tarih: [GG.AA.YYYY]',
    `Geçerlilik: ${A.gecerlilikGun} gün`,
    '',
    'Sayın [Yetkili Adı],',
    '',
    `[Bölge] bölgesindeki işletmeler için hazırladığımız dijital paketleri bilgilerinize sunarız. ${nedenSimdi}`.trim(),
    '',
    paketler.join('\n\n'),
    '',
    `- Fiyatlara ${A.kdvMetni}. Alan adı ve barındırma ilk yıl pakete dahildir.`,
    `- Ödeme: ${A.odeme}`,
    '- Tüm hesaplar ve alan adı işletme adına açılır.',
    '',
    imza(ayar),
  ].join('\n');
}

/** (B) Sorun → çözüm → kazanç akışında çözüm odaklı teklif. */
export function cozumTeklifiMetni(sektor, ayar) {
  const { B, E, sorunlar } = sektorBolumleri(sektor, ayar);
  const pro = B.onerilen;
  const satirlar = [
    `Konu: ${B.konu}`,
    '',
    'Sayın [Yetkili Adı],',
    '',
    '[Bölge] bölgesindeki işletmenizin dijital görünürlüğünü inceledik. Tespitlerimizi ve size özel önerilerimizi aşağıda bulabilirsiniz.',
    '',
    'Mevcut durumunuz (tespitlerimiz):',
    '- Web sitesi: [Yok / Açılmıyor / Mobil uyumlu değil / SSL yok / business.site kapandı]',
    '- Google profili: [Puan, yorum sayısı] – [eksik bilgiler: saatler, fotoğraflar, ürün/hizmet listesi]',
    '- Sosyal medya: [Instagram / Facebook var-yok]',
    '- Online satış / randevu: [Yok / sadece komisyonlu platform]',
    '',
  ];
  if (sorunlar.length) satirlar.push('Sektörünüzde gördüğümüz sorunlar:', ...sorunlar.map((x) => `- ${x}`), '');
  satirlar.push(
    'Önerdiğimiz çözümler:',
    ...B.cozumler.map((c, n) => `${n + 1}. ${c.ad}: ${c.aciklama}\n   Faydası: ${c.fayda}`),
    '',
  );
  if (B.roi) {
    satirlar.push(
      'Beklenen kazanç (örnek hesap):',
      `${B.roi.hesap} ≈ aylık ${B.roi.kazanc_metin} (${B.roi.aciklama}).` +
        (B.roi.ay ? ` Bu varsayımla ${pro.ad} paket yaklaşık ${B.roi.ay} ayda kendini amorti eder.` : ''),
      'Not: Sektör ortalamalarına dayanan örnektir; gerçek sonuç işletmeye göre değişir.',
      '',
    );
  }
  satirlar.push(
    `Önerilen paket: ${pro.ad} – ${pro.kurulum_metin} kurulum + ${pro.aylik_metin}/ay`,
    pro.icerik.length ? `İçerik: ${pro.icerik.join('; ')}` : '',
    '',
  );
  if (E.length) satirlar.push(`Başarıyı nasıl ölçeceğiz? ${E.join(', ')}`, '');
  satirlar.push(
    `Süreç: Tanışma (15 dk), tasarım onayı, kurulum, teslim ve eğitim (toplam ${B.teslimGun} iş günü)`,
    '',
    'Sonraki adım: Size özel örneği 15 dakikada göstermek isteriz. [Gün] veya [Gün] günü hangi saat uygun?',
    '',
    imza(ayar),
  );
  return satirlar.filter((s, n, l) => !(s === '' && l[n - 1] === '')).join('\n');
}

/** Sık itirazlar ve cevapları, kopyalanabilir metin. */
export const itirazlarMetni = () => ITIRAZLAR.map(([itiraz, cevap]) => `İtiraz: ${itiraz}\nCevap: ${cevap}`).join('\n\n');
