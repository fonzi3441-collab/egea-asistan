// Sektör bilgisi ve duruma göre çözüm önerisi (radar/sektor.py Bilgi.sektor, durum_anahtarlari, cozum_oner).
// bilgi.json, veri/*.yaml'dan npm betiğiyle üretilir (scripts/bilgi-hazirla.mjs).
import bilgi from '../uretilen/bilgi.json' with { type: 'json' };
import { bolgeAdi, siteDegerlendirme } from './site.js';

export const sektorler = bilgi.sektorler;
export const genelCozumler = bilgi.genel_cozumler;
const sozluk = new Map(sektorler.map((s) => [s.id, s]));
const SITE_COZUMLERI = new Set(['web_sitesi', 'site_yenileme']);

/** Sektör kimliğinden sektör (bilinmiyorsa "diger"). */
export const sektor = (id) => sozluk.get(id) || sozluk.get('diger');

/** {"yok"} ya da {"var", "sorunlu" | "calismiyor"} */
export function durumAnahtarlari(kayit) {
  if (!kayit?.w) return new Set(['yok']);
  const d = new Set(['var']);
  const deger = siteDegerlendirme(kayit);
  if (deger === 'sorunlu' || deger === 'calismiyor') d.add(deger);
  return d;
}

export const bolgeDoldur = (metin, bolge) =>
  String(metin ?? '').split('{bolge}').join(bolge || 'bölgeniz').split('{firma}').join('işletmeniz');

const kesisir = (liste, kume) => (liste || []).some((x) => kume.has(x));

/** Sektöre özel + genel çözümler, işletmenin web durumuna göre süzülüp önceliğe göre sıralanır.
 * adet null/0 ise hepsi döner. */
export function cozumOner(kayit, bolge = bolgeAdi(kayit), adet = 3) {
  const s = sektor(kayit?.s || 'diger');
  const durumlar = durumAnahtarlari(kayit);
  const uygun = (c) => !c.durum?.length || kesisir(c.durum, durumlar);
  const adaylar = [];
  const sektorDurumlari = new Set();
  (s.cozumler || []).forEach((c, n) => {
    if (!uygun(c)) return;
    adaylar.push([Math.trunc(Number(c.oncelik ?? 5)), 0, n, { ...c, kaynak: 'sektor' }]);
    for (const d of c.durum || []) sektorDurumlari.add(d);
  });
  genelCozumler.forEach((c, n) => {
    if (!uygun(c)) return;
    // Sektörün kendi "site" çözümü varsa genel site çözümünü tekrar önermeyelim
    if (SITE_COZUMLERI.has(c.id) && (c.durum || []).some((d) => sektorDurumlari.has(d) && durumlar.has(d))) return;
    adaylar.push([Math.trunc(Number(c.oncelik ?? 5)), 1, n, { ...c, kaynak: 'genel' }]);
  });
  adaylar.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const sonuc = adaylar.map(([, , , c]) => ({
    ...c,
    ad: bolgeDoldur(c.ad ?? '', bolge),
    aciklama: bolgeDoldur(c.aciklama ?? '', bolge),
    fayda: bolgeDoldur(c.fayda ?? '', bolge),
  }));
  return adet ? sonuc.slice(0, adet) : sonuc;
}
