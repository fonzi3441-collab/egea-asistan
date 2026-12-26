// Gelir-gider defteri. Tutarlar kuruş ve KDV dahildir; günler "YYYY-AA-GG" metnidir. Müşteri kartındaki "ödeme
// alındı" ile muhasebedeki "tahsil edilen" aynı kayıttır (hareketler), iki yerde ayrı tutulmaz.
import { ayAnahtari, ayEkle, ayKaydir, gunEkle, gunMi } from './gun.js';
import { kdvAyir, KURUS_SINIRI, kurusMetni } from './para.js';

export const GELIR_KATEGORILERI = Object.freeze([
  { id: 'kurulum', ad: 'Kurulum' },
  { id: 'aylik', ad: 'Aylık hizmet' },
  { id: 'ek_is', ad: 'Ek iş' },
  { id: 'diger_gelir', ad: 'Diğer gelir' },
]);
export const GIDER_KATEGORILERI = Object.freeze([
  { id: 'reklam', ad: 'Reklam' },
  { id: 'hosting', ad: 'Alan adı ve barındırma' },
  { id: 'yazilim', ad: 'Yazılım ve abonelik' },
  { id: 'ekip', ad: 'Ekip ve serbest çalışan' },
  { id: 'ulasim', ad: 'Ulaşım ve yemek' },
  { id: 'vergi', ad: 'Vergi ve SGK' },
  { id: 'ofis', ad: 'Ofis ve faturalar' },
  { id: 'diger_gider', ad: 'Diğer gider' },
]);
export const YONTEMLER = Object.freeze([
  { id: 'havale', ad: 'Havale / EFT' },
  { id: 'nakit', ad: 'Nakit' },
  { id: 'kart', ad: 'Kart' },
  { id: 'cek', ad: 'Çek / senet' },
]);
export const YAKIN_GUN = 7;
export const TEKRAR_SINIRI = 36;

const adBul = (liste, id) => liste.find((x) => x.id === id)?.ad ?? id ?? '';
export const kategorileri = (tur) => (tur === 'gider' ? GIDER_KATEGORILERI : GELIR_KATEGORILERI);
export const kategoriAdi = (id) => adBul([...GELIR_KATEGORILERI, ...GIDER_KATEGORILERI], id);
export const yontemAdi = (id) => adBul(YONTEMLER, id);

const kirp = (v, n) => String(v ?? '').trim().slice(0, n);
const TUTAR_HATASI = 'Tutarı yazın (örnek: 1.250 ya da 1.250,50).';
const tutarMi = (t) => Number.isInteger(t) && t > 0 && t <= KURUS_SINIRI;

/** Kaydı Firestore kurallarının beklediği alanlara indirir; eksik ya da yanlışsa ne yapılacağını söyleyen hata verir. */
export function hareketDogrula(h) {
  if (h.tur !== 'gelir' && h.tur !== 'gider') throw new Error('Gelir ya da gider seçin.');
  if (!tutarMi(h.tutar)) throw new Error(TUTAR_HATASI);
  if (!gunMi(h.vade)) throw new Error('Tarih seçin.');
  const odendi = h.durum === 'odendi';
  if (odendi && !gunMi(h.odemeTarihi)) throw new Error('Ödeme tarihini seçin.');
  const kdvOrani = Number(h.kdvOrani ?? 0);
  if (!Number.isInteger(kdvOrani) || kdvOrani < 0 || kdvOrani > 100) throw new Error('KDV oranı 0 ile 100 arasında olmalı.');
  const kategoriler = kategorileri(h.tur);
  return {
    tur: h.tur,
    durum: odendi ? 'odendi' : 'bekliyor',
    tutar: h.tutar,
    vade: h.vade,
    odemeTarihi: odendi ? h.odemeTarihi : '',
    yontem: odendi ? kirp(h.yontem, 40) : '',
    kategori: kategoriler.some((k) => k.id === h.kategori) ? h.kategori : kategoriler.at(-1).id,
    aciklama: kirp(h.aciklama, 500),
    kdvOrani,
    musteriId: kirp(h.musteriId, 64),
    musteriAd: kirp(h.musteriAd, 200),
    kaynak: ['plan', 'kalan'].includes(h.kaynak) ? h.kaynak : 'elle',
  };
}

/** 'odendi' | 'gecikti' | 'bugun' | 'yakin' (yedi gün içinde) | 'bekliyor' */
export function hareketDurumu(h, bugun) {
  if (h.durum === 'odendi') return 'odendi';
  if (h.vade < bugun) return 'gecikti';
  if (h.vade === bugun) return 'bugun';
  return h.vade <= gunEkle(bugun, YAKIN_GUN) ? 'yakin' : 'bekliyor';
}

const bekleyenGelir = (h) => h.tur === 'gelir' && h.durum !== 'odendi';
export const vadeSirasi = (a, b) => (a.vade < b.vade ? -1 : a.vade > b.vade ? 1 : a.id < b.id ? -1 : 1);

/** Geciken, bugün ve `gun` gün içinde vadesi gelen alacaklar, en eskiden başlayarak. */
export function vadesiGelenler(hareketler, bugun, gun = YAKIN_GUN) {
  const son = gunEkle(bugun, gun);
  return hareketler.filter((h) => bekleyenGelir(h) && h.vade <= son).sort(vadeSirasi);
}

/** Menüdeki rozet: geciken ve bugün vadesi gelen alacak sayısı. */
export const bekleyenSayisi = (hareketler, bugun) => hareketler.filter((h) => bekleyenGelir(h) && h.vade <= bugun).length;

const topla = (liste, deger = (h) => h.tutar) => liste.reduce((t, h) => t + deger(h), 0);

/** Ayın fişi. Gerçekleşenler ödeme tarihine göre, bekleyenler vadeye göre sayılır; geciken, bütün ayların toplamıdır. */
export function ayOzeti(hareketler, ay, bugun) {
  const odenen = hareketler.filter((h) => h.durum === 'odendi' && ayAnahtari(h.odemeTarihi) === ay);
  const gelirler = odenen.filter((h) => h.tur === 'gelir');
  const giderler = odenen.filter((h) => h.tur === 'gider');
  const bekleyen = hareketler.filter((h) => h.durum !== 'odendi');
  const kdv = (h) => kdvAyir(h.tutar, h.kdvOrani).kdv;
  const tahsil = topla(gelirler);
  const gider = topla(giderler);
  const hesaplanan = topla(gelirler, kdv);
  const indirilecek = topla(giderler, kdv);
  return {
    tahsil,
    gider,
    net: tahsil - gider,
    beklenen: topla(bekleyen.filter((h) => h.tur === 'gelir' && h.vade >= bugun && ayAnahtari(h.vade) === ay)),
    geciken: topla(bekleyen.filter((h) => h.tur === 'gelir' && h.vade < bugun)),
    giderBekleyen: topla(bekleyen.filter((h) => h.tur === 'gider' && ayAnahtari(h.vade) <= ay)),
    kdv: { hesaplanan, indirilecek, fark: hesaplanan - indirilecek },
  };
}

/** Grafik için son n ayın gerçekleşen geliri ve gideri, eskiden yeniye. */
export function sonAylar(hareketler, ay, n = 6) {
  const aylar = Array.from({ length: n }, (_, i) => ({ ay: ayKaydir(ay, i - n + 1), gelir: 0, gider: 0 }));
  const bul = new Map(aylar.map((a) => [a.ay, a]));
  for (const h of hareketler) {
    const a = h.durum === 'odendi' && bul.get(ayAnahtari(h.odemeTarihi));
    if (a) a[h.tur] += h.tutar;
  }
  return aylar;
}

/** Bekleyen kayda ödeme işler; yazılacak kayıtları döndürür. Eksik ödenirse kalan, aynı vadeyle ayrı bir bekleyen
 *  kayıt olur. kimlikler: var olan kayıt kimlikleri (kalan kayıt hiçbirinin üstüne yazmaz). */
export function odemeAl(h, { tutar, tarih, yontem = '' }, kimlikler) {
  if (!tutarMi(tutar)) throw new Error(TUTAR_HATASI);
  if (tutar > h.tutar) throw new Error(`Bu ödeme için en fazla ${kurusMetni(h.tutar)} yazılabilir.`);
  if (!gunMi(tarih)) throw new Error('Ödeme tarihini seçin.');
  const alinan = { ...h, durum: 'odendi', tutar, odemeTarihi: tarih, yontem };
  if (tutar === h.tutar) return [alinan];
  const kok = h.id.replace(/_r\d+$/, '');
  let n = 1;
  while (kimlikler.has(`${kok}_r${n}`)) n++;
  const aciklama = h.aciklama.endsWith('(kalan)') ? h.aciklama : `${h.aciklama} (kalan)`.trim();
  return [alinan, { ...h, id: `${kok}_r${n}`, tutar: h.tutar - tutar, kaynak: 'kalan', aciklama }];
}

export const odemeyiGeriAl = (h) => ({ ...h, durum: 'bekliyor', odemeTarihi: '', yontem: '' });

/** Aynı kaydı `adet` ay boyunca açar (kira, abonelik, aylık hizmet). Ödenmişse yalnız ilki ödenmiş sayılır. */
export function tekrarla(h, adet, kimlik) {
  if (!Number.isInteger(adet) || adet < 1 || adet > TEKRAR_SINIRI) throw new Error(`Tekrar 1 ile ${TEKRAR_SINIRI} ay arasında olmalı.`);
  return Array.from({ length: adet }, (_, i) => {
    const k = { ...h, id: kimlik(), vade: ayEkle(h.vade, i) };
    return i ? odemeyiGeriAl(k) : k;
  });
}
