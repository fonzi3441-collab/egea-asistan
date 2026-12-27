// Kazanılan müşteri: sözleşme, ödeme planı ve toplamlar.
import { ayAdi, ayAnahtari, ayEkle, ayGunu, ayKaydir, gunEkle, gunFarki, gunMi, gunYaz, sureMetni } from './gun.js';
import { vadeSirasi } from './muhasebe.js';
import { kdvEkle, KURUS_SINIRI, kurusMetni } from './para.js';
import { takipOzeti } from './takip.js';

export const KDV_SECENEKLERI = Object.freeze([
  { id: 'haric', ad: 'Üstüne eklenir' },
  { id: 'dahil', ad: 'Bedele dahil' },
  { id: 'yok', ad: 'KDV yok' },
]);
export const DIPNOT_SINIRI = 4000;
const BITIYOR_GUN = 30;

export const sozlesmeBitisi = (baslangic, sureAy) => gunEkle(ayEkle(baslangic, sureAy), -1);

/** İki gün arasındaki süre, en yakın aya yuvarlanmış (en az 1). */
export const sureAyi = (baslangic, bitis) => Math.min(120, Math.max(1, Math.round((gunFarki(baslangic, bitis) + 1) / 30.4375)));

/** Yeni sözleşme taslağı: bedeller son tekliften, KDV tekliften ya da ayarlardan gelir. */
export function sozlesmeTaslagi({ teklif = null, ayar, bugun }) {
  const t = ayar.teklif;
  const dahil = teklif ? teklif.kdvDahil : t.fiyatlara_kdv_dahil;
  return {
    donem: 1,
    baslangic: bugun,
    bitis: sozlesmeBitisi(bugun, 12),
    sureAy: 12,
    paketAdi: teklif?.paketAdi ?? '',
    teklifNo: teklif?.no ?? '',
    kapsam: '',
    kurulum: Math.round((teklif?.kurulum ?? 0) * 100),
    taksit: 2,
    aylik: Math.round((teklif?.aylik ?? 0) * 100),
    odemeGunu: Number(bugun.slice(8)),
    kdv: dahil ? 'dahil' : 'haric',
    kdvOrani: Number(teklif?.kdvOrani ?? t.kdv_orani ?? 20),
  };
}

const kirp = (v, n) => String(v ?? '').trim().slice(0, n);
const tamsayi = (v, en, encok) => Number.isInteger(v) && v >= en && v <= encok;

export function sozlesmeDogrula(s) {
  if (!gunMi(s.baslangic)) throw new Error('Başlangıç tarihini seçin.');
  if (!gunMi(s.bitis)) throw new Error('Bitiş tarihini seçin.');
  if (s.bitis < s.baslangic) throw new Error('Bitiş tarihi başlangıçtan önce olamaz.');
  if (s.bitis > ayEkle(s.baslangic, 120)) throw new Error('Sözleşme en fazla 10 yıl olabilir.');
  if (!tamsayi(s.kurulum, 0, KURUS_SINIRI)) throw new Error('Kurulum bedelini yazın (yoksa 0).');
  if (!tamsayi(s.aylik, 0, KURUS_SINIRI)) throw new Error('Aylık bedeli yazın (yoksa 0).');
  if (!tamsayi(s.taksit, 1, 36)) throw new Error('Taksit sayısı 1 ile 36 arasında olmalı.');
  if (!tamsayi(s.odemeGunu, 1, 31)) throw new Error('Ödeme günü 1 ile 31 arasında olmalı.');
  if (!tamsayi(s.kdvOrani, 0, 100)) throw new Error('KDV oranı 0 ile 100 arasında olmalı.');
  if (!KDV_SECENEKLERI.some((k) => k.id === s.kdv)) throw new Error('KDV seçeneğini belirleyin.');
  return {
    donem: s.donem,
    baslangic: s.baslangic,
    bitis: s.bitis,
    sureAy: s.sureAy,
    paketAdi: kirp(s.paketAdi, 100),
    teklifNo: kirp(s.teklifNo, 20),
    kapsam: kirp(s.kapsam, 2000),
    kurulum: s.kurulum,
    taksit: s.taksit,
    aylik: s.aylik,
    odemeGunu: s.odemeGunu,
    kdv: s.kdv,
    kdvOrani: s.kdvOrani,
  };
}

/** Depoya yazılacak müşteri: {ozet, sozlesme (yoksa null), dipnot, kazanma}. */
export function musteriDogrula({ ozet, sozlesme = null, dipnot = '', kazanma }) {
  if (dipnot.length > DIPNOT_SINIRI) throw new Error(`Dipnot en fazla ${DIPNOT_SINIRI} karakter olabilir.`);
  if (!gunMi(kazanma)) throw new Error('Kazanıldığı tarihi seçin.');
  return { ozet: takipOzeti(ozet), sozlesme: sozlesme && sozlesmeDogrula(sozlesme), dipnot, kazanma };
}

/** Müşterinin kartı. Henüz yazılmadıysa takip kaydından kurulur: özeti, notu ve "Kazanıldı" yapıldığı gün. */
export function musteriKaydi({ musteri = null, takip = null, bugun }) {
  if (musteri) return { ozet: musteri.ozet, sozlesme: musteri.sozlesme ?? null, dipnot: musteri.dipnot ?? '', kazanma: musteri.kazanma };
  const kazanma = takip?.gecmis?.findLast((g) => g.durum === 'kazanildi')?.zaman;
  return { ozet: takip?.ozet ?? {}, sozlesme: null, dipnot: takip?.not ?? '', kazanma: kazanma ? gunYaz(kazanma) : bugun };
}

/** {id: 'yok'|'baslamadi'|'suruyor'|'bitiyor'|'bitti', ad, metin, oran (0-1 geçen süre)} */
export function sozlesmeDurumu(s, bugun) {
  if (!s) return { id: 'yok', ad: 'Sözleşme girilmedi', metin: 'Sözleşme bilgisi girilmedi', oran: 0 };
  if (bugun < s.baslangic) return { id: 'baslamadi', ad: 'Başlamadı', metin: `${gunFarki(bugun, s.baslangic)} gün sonra başlıyor`, oran: 0 };
  if (bugun > s.bitis) return { id: 'bitti', ad: 'Süresi doldu', metin: `${gunFarki(s.bitis, bugun)} gün önce bitti`, oran: 1 };
  const kalan = gunFarki(bugun, s.bitis);
  const oran = gunFarki(s.baslangic, bugun) / (gunFarki(s.baslangic, s.bitis) + 1);
  if (kalan < BITIYOR_GUN) return { id: 'bitiyor', ad: 'Bitiyor', metin: kalan ? `${kalan + 1} gün kaldı` : 'bugün bitiyor', oran };
  return { id: 'suruyor', ad: 'Sürüyor', metin: `${sureMetni(bugun, s.bitis)} kaldı`, oran };
}

/** Biten sözleşmenin devamı: ertesi gün başlar, kurulum yeniden istenmez. */
export function sozlesmeYenile(s) {
  const baslangic = gunEkle(s.bitis, 1);
  return { ...s, donem: s.donem + 1, baslangic, bitis: sozlesmeBitisi(baslangic, s.sureAy), kurulum: 0, taksit: 1 };
}

/** Müşteriden istenecek tutar (KDV dahil). */
export const brutTutar = (s, net) => (s.kdv === 'haric' ? kdvEkle(net, s.kdvOrani) : net);

export const planOneki = (id, s) => `${id}_d${s.donem}_`;

/** Sözleşmenin bütün ödemeleri. Kimlikler sıraya bağlıdır (tarihe değil): tarih ya da bedel düzeltilince aynı ödeme
 *  aynı kayıt kalır, alınmış ödeme ikinci kez istenmez. */
export function odemePlani(id, { ozet, sozlesme: s }) {
  if (!s) return [];
  const onek = planOneki(id, s);
  const ortak = {
    tur: 'gelir', durum: 'bekliyor', odemeTarihi: '', yontem: '', kdvOrani: s.kdv === 'yok' ? 0 : s.kdvOrani,
    musteriId: id, musteriAd: String(ozet?.ad ?? '').slice(0, 200), kaynak: 'plan',
  };
  const plan = [];
  if (s.kurulum > 0) {
    const toplam = brutTutar(s, s.kurulum);
    const pay = Math.floor(toplam / s.taksit);
    for (let i = 0; i < s.taksit; i++) {
      plan.push({
        ...ortak,
        id: `${onek}k${i + 1}`,
        tutar: i === s.taksit - 1 ? toplam - pay * (s.taksit - 1) : pay,
        vade: ayEkle(s.baslangic, i),
        kategori: 'kurulum',
        aciklama: s.taksit === 1 ? 'Kurulum' : `Kurulum, ${i + 1}. taksit`,
      });
    }
  }
  if (s.aylik > 0) {
    let ay = ayAnahtari(s.baslangic);
    if (ayGunu(ay, s.odemeGunu) < s.baslangic) ay = ayKaydir(ay, 1);
    for (let n = 1; ayGunu(ay, s.odemeGunu) <= s.bitis; n++, ay = ayKaydir(ay, 1)) {
      plan.push({
        ...ortak, id: `${onek}a${n}`, tutar: brutTutar(s, s.aylik), vade: ayGunu(ay, s.odemeGunu), kategori: 'aylik', aciklama: `Aylık hizmet, ${ayAdi(ay)}`,
      });
    }
  }
  return plan;
}

const PLAN_ALANLARI = ['tutar', 'vade', 'kategori', 'aciklama', 'kdvOrani', 'musteriAd'];

/** Kayıtlı ödemeleri yeni plana uydurur. Ödenmiş, elle girilmiş, eksik ödemeden kalan ve önceki dönemlere ait
 *  kayıtlara dokunulmaz; bekleyen plan kayıtları güncellenir, fazlası silinir. oncekiPlan verilirse yalnız sözleşmede
 *  değişen işlenir: elle ertelenen ya da silinen ödeme, sözleşmede başka bir şey düzeltildi diye eski hâline dönmez. */
export function planFarki(mevcut, plan, onek, oncekiPlan = []) {
  const eski = new Map(mevcut.map((h) => [h.id, h]));
  const onceki = new Map(oncekiPlan.map((h) => [h.id, h]));
  const yeni = new Set(plan.map((h) => h.id));
  return {
    yaz: plan.flatMap((h) => {
      const e = eski.get(h.id);
      const o = onceki.get(h.id);
      if (!e) return o ? [] : [h];
      if (e.durum === 'odendi') return [];
      const degisen = PLAN_ALANLARI.filter((a) => e[a] !== h[a] && (!o || o[a] !== h[a]));
      return degisen.length ? [{ ...e, ...Object.fromEntries(degisen.map((a) => [a, h[a]])) }] : [];
    }),
    sil: mevcut.filter((h) => h.kaynak === 'plan' && h.durum !== 'odendi' && h.id.startsWith(onek) && !yeni.has(h.id)).map((h) => h.id),
  };
}

/** Müşterinin henüz ödenmemiş gelir kayıtları. */
export const bekleyenOdemeler = (hareketler, id) => hareketler.filter((h) => h.musteriId === id && h.tur === 'gelir' && h.durum !== 'odendi');

/** Sözleşmesi olduğu hâlde o döneme ait bekleyen ödemesi kalmamış müşterinin yazılacak planı ({yaz, sil}); eksik yoksa
 *  null. Listeden çıkarılırken bekleyenleri silinen müşteri geri alınınca olur. */
export function eksikPlan(id, musteri, hareketler) {
  if (!musteri.sozlesme) return null;
  const onek = planOneki(id, musteri.sozlesme);
  if (bekleyenOdemeler(hareketler, id).some((h) => h.id.startsWith(onek))) return null;
  const fark = planFarki(hareketler.filter((h) => h.musteriId === id), odemePlani(id, musteri), onek);
  return fark.yaz.length ? fark : null;
}

/** Müşterinin gelir kayıtları vade sırasıyla ve toplamları. */
export function musteriOdemeleri(hareketler, id, bugun) {
  const liste = hareketler.filter((h) => h.musteriId === id && h.tur === 'gelir').sort(vadeSirasi);
  const bekleyen = liste.filter((h) => h.durum !== 'odendi');
  const topla = (l) => l.reduce((t, h) => t + h.tutar, 0);
  return {
    alinan: topla(liste.filter((h) => h.durum === 'odendi')),
    alinacak: topla(bekleyen),
    geciken: topla(bekleyen.filter((h) => h.vade < bugun)),
    siradaki: bekleyen[0] ?? null,
    liste,
  };
}

/** Kazanılan işletmeler: takipte "Kazanıldı" olanlar ve takibi olmayan (elle eklenen) müşteriler. Gecikmesi olan
 *  önce, sonra en yakın ödemesi olan gelir. */
export function musteriListesi({ takipler, musteriler, hareketler, bugun }) {
  const kimlikler = [
    ...[...takipler].filter(([, t]) => t.durum === 'kazanildi').map(([id]) => id),
    ...[...musteriler.keys()].filter((id) => !takipler.has(id)),
  ];
  const liste = kimlikler.map((id) => {
    const m = musteriler.get(id) ?? null;
    return {
      id,
      musteri: m,
      takip: takipler.get(id) ?? null,
      ozet: m?.ozet ?? takipler.get(id)?.ozet ?? {},
      durum: sozlesmeDurumu(m?.sozlesme ?? null, bugun),
      odeme: musteriOdemeleri(hareketler, id, bugun),
    };
  });
  const vade = (x) => x.odeme.siradaki?.vade ?? '9999';
  return liste.sort((a, b) => (vade(a) < vade(b) ? -1 : vade(a) > vade(b) ? 1 : String(a.ozet.ad ?? '').localeCompare(String(b.ozet.ad ?? ''), 'tr')));
}

/** Hareketin müşterisinin bugünkü adı (kartta düzeltilmiş olabilir); kartı ve takibi kalmamışsa kayıttaki ad. */
export const hareketMusterisi = (h, musteriler, takipler) =>
  (h.musteriId && (musteriler.get(h.musteriId)?.ozet?.ad || takipler.get(h.musteriId)?.ozet?.ad)) || h.musteriAd;

/** Takvime eklenecek günler: bekleyen ödemeler ve sözleşmenin bitişi. */
export function takvimOlaylari(id, { ozet, sozlesme: s }, odemeler) {
  const ad = ozet?.ad ?? '';
  return [
    ...odemeler
      .filter((h) => h.durum !== 'odendi')
      .sort(vadeSirasi)
      .map((h) => ({ kimlik: h.id, gun: h.vade, baslik: `Ödeme: ${ad}, ${kurusMetni(h.tutar)}`, aciklama: h.aciklama })),
    ...(s ? [{ kimlik: `${planOneki(id, s)}bitis`, gun: s.bitis, baslik: `Sözleşme bitiyor: ${ad}`, aciklama: s.paketAdi ? `${s.paketAdi} paket` : '' }] : []),
  ];
}
