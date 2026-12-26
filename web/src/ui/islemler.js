// Birden çok ekranın yaptığı işler: ekran adresleri, takip yazma, "nereye geçti" bildirimi, müşteri linkini kapatma.
import { takipBolumu } from '../lib/takip.js';
import { arkadaYaz, bildir } from './parcalar.jsx';

export const git = (adres) => {
  window.location.hash = adres;
};
export const musteriAdresi = (id) => `#/musteri/${encodeURIComponent(id)}`;
export const teklifAdresi = (id) => `#/teklif/${encodeURIComponent(id)}`;

const BOLUM_ADI = { takip: 'Takip', olumlu: 'Olumlu', kazanilan: 'Kazanılan' };

/** Durumu değişen işletme başka bölüme geçtiyse nereye gittiğini söyler. */
export function gectiBildir(id, ad, onceki, durum) {
  const bolum = takipBolumu(durum);
  if (bolum === takipBolumu(onceki)) return;
  const adres = bolum === 'kazanilan' ? musteriAdresi(id) : `#/${bolum}`;
  bildir(`${ad}, ${BOLUM_ADI[bolum]} bölümüne geçti.`, { eylem: { ad: 'Göster', calistir: () => git(adres) } });
}

/** Takip kaydının değişen alanlarını yazar (durum, not). */
export function takibiYaz(depo, id, t, deger) {
  arkadaYaz(depo.takipKaydet(id, { durum: t.durum, not: t.not ?? '', ...deger }, t.ozet ?? {}), 'Takip kaydedilemedi');
  gectiBildir(id, t.ozet?.ad || id, t.durum, deger.durum ?? t.durum);
}

/** Müşterinin teklif sayfasını kapatır; kapandığı ancak kayıt yazılınca söylenir. */
export async function linkiKapat(depo, teklif) {
  if (await arkadaYaz(depo.paylasimKapat(teklif.no, teklif.paylasimId), 'Link kapatılamadı')) bildir(`${teklif.no} linki kapatıldı.`);
}
