// Ekipteki kişiler: roller ve kişiye özel gönderim ayarı (gönderen Google hesabı, tekliflerde yazacak ad ve telefon).

export const ROLLER = Object.freeze({ sahip: 'sahip', yonetici: 'tam yetkili', uye: 'üye' });
export const rolOku = (rol) => (Object.hasOwn(ROLLER, rol ?? '') ? rol : 'uye');

/** Ekibe kişi ekleyip çıkarabilir ve yetki verebilir mi? (Sahibin kaydını yalnız sahip yazar: firestore.rules) */
export const ekibiYonetir = (rol) => rol === 'sahip' || rol === 'yonetici';

const IMZA_ALANLARI = ['yetkili', 'unvan', 'telefon', 'e_posta'];
const HESAP_SINIRI = 8;

/** Kişinin kendi kaydı. gonderen null: daha hiç seçmedi ('' ise kendisi çıkardı). */
export const kisiNesnesi = (d) => ({
  gonderen: typeof d?.gonderen === 'string' ? d.gonderen : null,
  hesaplar: [...(d?.hesaplar ?? [])],
  imza: Object.fromEntries(IMZA_ALANLARI.map((a) => [a, String(d?.imza?.[a] ?? '')])),
});

/** Kişinin göreceği ayar: ajans bilgilerinin üstüne kendi yazdıkları, gonderim'e kendi hesapları gelir. */
export function kisiyeGore(ayar, kisi, eposta) {
  const k = kisiNesnesi(kisi);
  // Önceki sürümde ekipte tek bir ortak gönderen adresi vardı; onu kendi hesabından seçmiş olanınki geçerli kalır.
  const ortak = ayar.gonderim.eposta === eposta ? eposta : '';
  const gonderen = k.gonderen ?? ortak;
  return {
    ...ayar,
    ajans: { ...ayar.ajans, ...Object.fromEntries(Object.entries(k.imza).filter(([, v]) => v.trim())) },
    gonderim: { eposta: gonderen, hesaplar: [...new Set([gonderen, ...k.hesaplar].filter(Boolean))] },
  };
}

/** gonderim: kisiyeGore().gonderim. Sonuç depo.kisiKaydet'e verilir. */
export function hesapEkle({ hesaplar }, eposta) {
  const e = eposta.trim().toLowerCase();
  return { gonderen: e, hesaplar: [e, ...hesaplar.filter((h) => h !== e)].slice(0, HESAP_SINIRI) };
}

export function hesapCikar({ eposta: gonderen, hesaplar }, eposta) {
  const kalan = hesaplar.filter((h) => h !== eposta);
  return { gonderen: gonderen === eposta ? (kalan[0] ?? '') : gonderen, hesaplar: kalan };
}
