// Gelir ve gider penceresinin formu: yeni kayıt, düzenleme, her ay tekrar. Formda tek tarih vardır: ödendiyse ödeme
// günü, ödenecekse vade.
import { yeniKimlik } from './kayit.js';
import { hareketDogrula, tekrarKimligi, tekrarla } from './muhasebe.js';
import { kurusGiris, kurusOku } from './para.js';

export const KDV_ORANLARI = Object.freeze([0, 1, 10, 20]);
const KDVSIZ = new Set(['vergi', 'ekip']); // bu giderlerde indirilecek KDV çoğu zaman yoktur
const VARSAYILAN_YONTEM = 'havale';

const kdvOnerisi = (kategori, ayar) => (KDVSIZ.has(kategori) ? 0 : Number(ayar.teklif.kdv_orani ?? 20));

/** Yeni kaydın formu. musteri: müşteri kartından eklenirken {id, kdvOrani}. */
export const yeniHareketFormu = ({ tur, ayar, bugun, musteri = null }) => ({
  tutar: '',
  kategori: tur === 'gider' ? '' : 'ek_is',
  aciklama: '',
  musteriId: musteri?.id ?? '',
  durum: musteri ? 'bekliyor' : 'odendi',
  gun: bugun,
  yontem: VARSAYILAN_YONTEM,
  kdvOrani: musteri?.kdvOrani ?? kdvOnerisi('', ayar),
  kdvElle: Boolean(musteri),
  tekrar: false,
  adet: '12',
});

/** Kayıtlı hareketin formu. */
export const hareketFormu = (h) => ({
  tutar: kurusGiris(h.tutar),
  kategori: h.kategori,
  aciklama: h.aciklama,
  musteriId: h.musteriId,
  durum: h.durum,
  gun: h.durum === 'odendi' ? h.odemeTarihi : h.vade,
  yontem: h.yontem,
  kdvOrani: h.kdvOrani,
  kdvElle: true,
  tekrar: false,
  adet: '12',
});

/** Kategori seçilince KDV oranı da önerilir; oranı kişi seçtiyse dokunulmaz. */
export const kategoriSec = (form, kategori, ayar) => ({ ...form, kategori, kdvOrani: form.kdvElle ? form.kdvOrani : kdvOnerisi(kategori, ayar) });

/** Ödendi / ödenecek değişince tarih de anlamına uygun güne geçer. eski: düzenlenen kayıt. */
export function durumSec(form, durum, { eski = null, bugun }) {
  if (durum === form.durum) return form;
  if (durum === 'bekliyor') return { ...form, durum, gun: eski ? eski.vade : form.gun };
  const gun = eski ? eski.odemeTarihi || bugun : form.gun > bugun ? bugun : form.gun;
  return { ...form, durum, gun, yontem: form.yontem || VARSAYILAN_YONTEM };
}

/** Formdan yazılacak kayıtlar: bir kayıt, her ay tekrarda hepsi. Eksik alanda ne yapılacağını söyleyen hata verir. */
export function formdanHareketler(form, { tur, eski = null, bugun, musteriAdi = () => '' }) {
  const odendi = form.durum === 'odendi';
  // Elle girilen ödenmiş kaydın ayrı bir vadesi yoktur; planlı ödemenin vadesi ödeme günüyle birlikte kaymaz.
  const vadesiAyri = eski && (eski.kaynak !== 'elle' || eski.durum !== 'odendi' || eski.vade !== eski.odemeTarihi);
  const h = hareketDogrula({
    tur,
    durum: form.durum,
    tutar: kurusOku(form.tutar),
    vade: odendi && vadesiAyri ? eski.vade : form.gun,
    odemeTarihi: odendi ? form.gun : '',
    yontem: form.yontem,
    kategori: form.kategori,
    aciklama: form.aciklama,
    kdvOrani: Number(form.kdvOrani),
    musteriId: form.musteriId,
    musteriAd: form.musteriId ? musteriAdi(form.musteriId) || eski?.musteriAd : '',
    kaynak: eski?.kaynak,
  });
  if (!form.kategori) throw new Error('Kategori seçin.');
  if (odendi && form.gun > bugun) throw new Error('Ödeme tarihi bugünden sonra olamaz.');
  if (eski) return [{ id: eski.id, ...h }];
  const kok = yeniKimlik('h-');
  if (!form.tekrar) return [{ id: kok, ...h }];
  return tekrarla(h, /^\d+$/.test(form.adet.trim()) ? Number(form.adet) : 0, tekrarKimligi(kok));
}
