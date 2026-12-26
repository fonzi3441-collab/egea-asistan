// Takip durumları ve takip kaydının güncellenmesi. Yerel ve Firebase deposu aynı kuralı kullanır; Firestore
// kuralları da durum listesini buradan alır (scripts/kurallari-hazirla.mjs).

export const TAKIP_DURUMLARI = Object.freeze([
  { id: 'yeni', ad: 'Yeni' },
  { id: 'arandi', ad: 'Arandı' },
  { id: 'mesaj', ad: 'Mesaj atıldı' },
  { id: 'gorusuldu', ad: 'Görüşüldü' },
  { id: 'teklif', ad: 'Teklif verildi' },
  { id: 'olumlu', ad: 'Olumlu' },
  { id: 'kazanildi', ad: 'Kazanıldı' },
  { id: 'olumsuz', ad: 'Olumsuz' },
]);
export const NOT_SINIRI = 2000;
export const GECMIS_SINIRI = 20;
const OZET_ALANLARI = ['ad', 'sektor', 'tel', 'eposta', 'ilce', 'mahalle', 'il'];

const BOLUMLER = { olumlu: 'olumlu', kazanildi: 'kazanilan' };
/** İşletmenin göründüğü ekran: 'takip' | 'olumlu' | 'kazanilan'. */
export const takipBolumu = (durum) => BOLUMLER[durum] ?? 'takip';

export const durumAdi = (id) => TAKIP_DURUMLARI.find((d) => d.id === id)?.ad ?? id;

/** Kısa işletme özeti: yalnız bilinen alanlar, her biri en fazla 200 karakter. */
export function takipOzeti(ozet = {}) {
  const o = {};
  for (const k of OZET_ALANLARI) if (ozet[k] !== undefined && ozet[k] !== null) o[k] = String(ozet[k]).slice(0, 200);
  return o;
}

/** Önceki kayda göre yeni takip kaydı. Geçmişe yalnız durum değişince (ya da ilk kayıtta) satır eklenir. */
export function takipGuncelle(onceki, { durum, not = '' }, ozet, kim, zaman) {
  if (!TAKIP_DURUMLARI.some((d) => d.id === durum)) throw new Error(`Geçersiz takip durumu: ${durum}`);
  if (typeof not !== 'string' || not.length > NOT_SINIRI) throw new Error(`Not en fazla ${NOT_SINIRI} karakter olabilir.`);
  const gecmis = [...(onceki?.gecmis ?? [])];
  if (!onceki || onceki.durum !== durum) gecmis.push({ durum, kim, zaman });
  return { durum, not, ozet: takipOzeti(ozet), guncelleyen: kim, guncelleme: zaman, gecmis: gecmis.slice(-GECMIS_SINIRI) };
}

/** Teklif gönderilince takip "Teklif verildi" olur; daha ileri olan bu durumlar geri alınmaz. */
export const TEKLIFTEN_ILERI = Object.freeze(['olumlu', 'kazanildi']);

const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Ekip e-postası: kırpılır, küçük harfe çevrilir; geçersizse hata. */
export function ekipEpostasi(eposta) {
  const e = String(eposta ?? '')
    .trim()
    .toLowerCase();
  if (!EPOSTA.test(e)) throw new Error('Geçerli bir e-posta adresi girin.');
  return e;
}

/** Yıl bazlı teklif numarası: TKL-2026-0001. */
export const teklifNumarasi = (yil, sira) => `TKL-${yil}-${String(sira).padStart(4, '0')}`;
