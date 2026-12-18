// Paket fiyatları, para biçimi ve geri dönüş hesabı (radar/skor.py ve radar/cikti/ortak.py karşılığı).
import { PAKETLER } from './ayarlar.js';

/** Python round(): .5 durumunda çift sayıya yuvarlar (2.5 -> 2, 3.5 -> 4). */
export function pyRound(x) {
  if (Math.abs(x % 1) === 0.5) return 2 * Math.round(x / 2);
  return Math.round(x);
}

/** max(taban, round(x / adim) * adim - eksi): 7.900 / 390 gibi satış dostu rakamlar. */
export const yuvarla = (x, adim, eksi, taban) => Math.max(taban, pyRound(x / adim) * adim - eksi);

/** Taban fiyat × sektör çarpanı, yuvarlanmış: {baslangic: {kurulum, aylik}, ...} */
export function paketFiyatlari(sektor, ayar) {
  const carpan = Number(sektor?.fiyat_carpani || 1.0);
  const taban = ayar.teklif.fiyatlar;
  return Object.fromEntries(
    PAKETLER.map((p) => {
      const f = taban[p] || {};
      return [p, {
        kurulum: yuvarla(Number(f.kurulum ?? 0) * carpan, 500, 100, 990),
        aylik: yuvarla(Number(f.aylik ?? 0) * carpan, 50, 10, 90),
      }];
    }),
  );
}

/** 1234567 -> "1.234.567 TL" (birim boşsa yalnız sayı). */
export function para(x, birim = 'TL') {
  if (x === null || x === undefined) return '';
  const n = pyRound(Number(x));
  const metin = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + metin + (birim ? ` ${birim}` : '');
}

/** Kurulum bedeli kaç ayda çıkar? Aylık net kazanç yoksa null. */
export function geriDonusAyi(kurulum, aylikUcret, aylikKazanc) {
  const net = (aylikKazanc || 0) - (aylikUcret || 0);
  if (net <= 0) return null;
  return Math.max(1, Math.ceil(kurulum / net));
}

/** Teklif ve sektör ekranındaki paket tablosu. */
export function paketTablosu(sektor, ayar, onerilen, bolge = '') {
  const fiyat = paketFiyatlari(sektor, ayar);
  const t = ayar.teklif;
  const secilen = onerilen || t.onerilen_paket || 'profesyonel';
  const teslim = t.teslim_suresi_gun || {};
  const birim = t.para_birimi ?? 'TL';
  const icerik = sektor?.paketler || {};
  return PAKETLER.map((p) => ({
    id: p,
    ad: t.paket_adlari?.[p] ?? p,
    onerilen: p === secilen,
    kurulum: fiyat[p].kurulum,
    aylik: fiyat[p].aylik,
    kurulum_metin: para(fiyat[p].kurulum, birim),
    aylik_metin: para(fiyat[p].aylik, birim),
    teslim_gun: teslim[p] ?? null,
    icerik: (icerik[p] || []).map((x) => String(x).split('{bolge}').join(bolge || 'bölgeniz')),
  }));
}

/** Ayarlardaki önerilen paket (geçersizse Profesyonel).
 * Python sitesi "iyi" bulunan işletmeye Başlangıç önerir; uygulama site içeriğini incelemediği için
 * bu durum hiç oluşmaz. */
export function onerilenPaketId(kayit, ayar) {
  const paket = ayar.teklif.onerilen_paket || 'profesyonel';
  return PAKETLER.includes(paket) ? paket : 'profesyonel';
}

/** Sektörün örnek kazanç hesabı ve önerilen paketin kaç ayda kendini ödediği (yoksa null). */
export function roiHesapla(sektor, onerilen, birim = 'TL') {
  const r = sektor?.roi || {};
  if (!r.aylik_kazanc) return null;
  return {
    hesap: r.hesap ?? '',
    aciklama: String(r.aciklama ?? '').replace(/\.+$/, ''),
    kazanc_metin: para(r.aylik_kazanc, birim),
    ay: geriDonusAyi(onerilen.kurulum, onerilen.aylik, Math.trunc(Number(r.aylik_kazanc))),
  };
}
