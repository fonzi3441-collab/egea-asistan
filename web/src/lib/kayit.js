// İşletme kaydı ile takip özeti arasındaki geçiş. Takipteki bir işletme, tarama yapılmadan da açılabilir: tam kaydı
// ilçesinin veri dosyasından bulunur; bulunamazsa özetindeki kadarıyla açılır.
import { kanallar } from './gonderim.js';
import { guzelAd } from './metin.js';
import { takipOzeti } from './takip.js';
import { telefonlar, tercihEdilen } from './telefon.js';

/** Takip kaydına yazılan işletme özeti. iletisim: takipte duran ya da gönderirken elle yazılan {eposta, tel}; veridekinin
 *  yerine geçer. */
export function kayitOzeti(k, iletisim = null) {
  return takipOzeti({
    ad: guzelAd(k.ad),
    sektor: k.s,
    tel: iletisim?.tel || tercihEdilen(telefonlar(k))?.e164 || '',
    eposta: iletisim?.eposta || kanallar(k).epostalar[0] || '',
    ilce: k.ilce,
    mahalle: k.mahalle,
    il: k.il,
  });
}

/** Özetten kurulan kayıt. eksik: web sitesi ve hesapları bilinmiyor; teklif ve mesaj bunlar hakkında bir şey söylemez. */
export const ozetKaydi = (id, o) => ({
  id, ad: o?.ad ?? '', s: o?.sektor || 'diger', k: '', a: '', t: o?.tel ? [o.tel] : [], e: o?.eposta ? [o.eposta] : [],
  w: '', wt: '', es: '', os: '', so: {}, pl: {}, dz: {}, il: o?.il ?? '', ilce: o?.ilce ?? '', mahalle: o?.mahalle ?? '', site: null, eksik: true,
});

export const ELLE_ONEKI = 'elle-';

/** Elle eklenen müşteri ve hareket için tekrarlanmayan kısa kimlik. */
export const yeniKimlik = (onek = '') => onek + Array.from(globalThis.crypto.getRandomValues(new Uint8Array(14)), (b) => (b % 36).toString(36)).join('');

/** İşletmenin tam kaydı; bulunamazsa ozetKaydi. */
export async function kayitBul(id, ozet, kaynak) {
  if (!id.startsWith(ELLE_ONEKI)) {
    try {
      const kod = (await kaynak.bolgeler()).ilceKodu(ozet?.il, ozet?.ilce);
      const ilce = kod ? await kaynak.ilce(kod) : null;
      const k = ilce && [...ilce.kayitlar, ...ilce.haric].find((x) => x.id === id);
      if (k) return k;
    } catch {
      /* internet yok ya da veri yenilendi: özetle devam edilir */
    }
  }
  return ozetKaydi(id, ozet);
}
