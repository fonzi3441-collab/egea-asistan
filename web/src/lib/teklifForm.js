// Teklif gönderilirken değiştirilebilenler: paket fiyatları, önerilen paket, geçerlilik, özel not. Fiyatlar kuruşsuz
// TL sayısıdır (paket tablosuyla aynı birim). Gönderilen teklifin formu kaydedilir; teklif yeniden açılınca aynı
// fiyatlarla gelir.
import { PAKETLER } from './ayarlar.js';
import { onerilenPaketId, para, paketFiyatlari } from './fiyat.js';
import { kurusOku } from './para.js';
import { sektor } from './sektor.js';

export const INDIRIMLER = Object.freeze([5, 10, 15, 20]);
export const OZEL_NOT_SINIRI = 1000;

export const listeFiyatlari = (kayit, ayar) => paketFiyatlari(sektor(kayit.s || 'diger'), ayar);
export const gecerlilikGunu = (ayar) => Math.trunc(Number(ayar.teklif.gecerlilik_gun)) || 15;

/** Yeni teklifin ya da daha önce gönderilmiş teklifin (teklifler belgesi) formu. */
export function teklifFormu(kayit, ayar, teklif = null) {
  const form = {
    onerilen: onerilenPaketId(kayit, ayar),
    fiyatlar: listeFiyatlari(kayit, ayar),
    gecerlilikGun: gecerlilikGunu(ayar),
    ozelNot: '',
    listeGoster: true,
  };
  if (teklif?.form) return { ...form, ...teklif.form, fiyatlar: { ...form.fiyatlar, ...teklif.form.fiyatlar } };
  if (PAKETLER.includes(teklif?.paket)) {
    form.onerilen = teklif.paket;
    form.fiyatlar[teklif.paket] = { kurulum: teklif.kurulum, aylik: teklif.aylik };
  }
  return form;
}

/** İndirimli fiyat: 10.000 TL ve üstü yüzlüğe, altı onluğa yuvarlanır (14.310 -> 14.300). */
export function indirimliFiyat(liste, oran) {
  const x = (liste * (100 - oran)) / 100;
  const adim = x >= 10000 ? 100 : 10;
  return Math.round(x / adim) * adim;
}

const herPaket = (deger) => Object.fromEntries(PAKETLER.map((p) => [p, deger(p)]));

/** Bütün paketlere liste fiyatından indirim uygular (0: liste fiyatına döner). */
export const indirimUygula = (form, liste, oran) => ({
  ...form,
  fiyatlar: herPaket((p) => (oran ? { kurulum: indirimliFiyat(liste[p].kurulum, oran), aylik: indirimliFiyat(liste[p].aylik, oran) } : { ...liste[p] })),
});

const ayniFiyat = (a, b) => PAKETLER.every((p) => a[p]?.kurulum === b[p]?.kurulum && a[p]?.aylik === b[p]?.aylik);

/** Formdaki fiyatlar hangi hazır indirime uyuyor (0, 5, 10…)? Elle değiştirilmişse null. */
export const indirimOrani = (form, liste) => [0, ...INDIRIMLER].find((o) => ayniFiyat(form.fiyatlar, indirimUygula(form, liste, o).fiyatlar)) ?? null;

/** Fiyat kutusu -> TL sayısı. Kuruşlu ya da anlaşılmayan yazıda null. */
export function tlOku(metin) {
  const k = kurusOku(metin);
  return k === null || k % 100 ? null : k / 100;
}

export function formDogrula(form, ayar) {
  for (const p of PAKETLER) {
    const ad = ayar.teklif.paket_adlari?.[p] ?? p;
    if (!Number.isInteger(form.fiyatlar[p]?.kurulum)) throw new Error(`${ad} paketin kurulum fiyatını yazın (örnek: 14.500).`);
    if (!Number.isInteger(form.fiyatlar[p]?.aylik)) throw new Error(`${ad} paketin aylık fiyatını yazın (yoksa 0).`);
  }
  if (!Number.isInteger(form.gecerlilikGun) || form.gecerlilikGun < 1 || form.gecerlilikGun > 365) {
    throw new Error('Geçerlilik süresi 1 ile 365 gün arasında olmalı.');
  }
  if (form.ozelNot.length > OZEL_NOT_SINIRI) throw new Error(`Not en fazla ${OZEL_NOT_SINIRI} karakter olabilir.`);
}

export const formDegistiMi = (a, b) =>
  !ayniFiyat(a.fiyatlar, b.fiyatlar) || ['onerilen', 'gecerlilikGun', 'ozelNot', 'listeGoster'].some((k) => a[k] !== b[k]);

/** Paket tablosunu formdaki fiyatlara çevirir; indirimde eski fiyat liste_* alanlarına yazılır. */
export function paketleriUyarla(paketler, form, birim) {
  if (!form) return paketler;
  return paketler.map((p) => {
    const { kurulum, aylik } = form.fiyatlar[p.id];
    const eski = (liste, yeni) => (form.listeGoster && yeni < liste ? para(liste, birim) : undefined);
    return {
      ...p,
      onerilen: p.id === form.onerilen,
      kurulum,
      aylik,
      kurulum_metin: para(kurulum, birim),
      aylik_metin: para(aylik, birim),
      liste_kurulum: eski(p.kurulum, kurulum),
      liste_aylik: eski(p.aylik, aylik),
    };
  });
}
