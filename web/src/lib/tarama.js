// Seçilen bölgenin ilçe dosyalarını indirip işletmeleri süzer ve özetler.
import { bolgeEtiketi } from './bolgeler.js';
import { daireKutusu, mesafeM, mesafeMetni } from './konum.js';
import { oncelik } from './skor.js';
import { telefonlar } from './telefon.js';

const ONAY_DOSYA_SAYISI = 8;
const ONAY_BAYT = 15e6;
const ESZAMANLI_INDIRME = 4;
// Bundan kalabalık bir ilin tamamı (yalnız İstanbul, ~272 bin) telefonda yüzlerce MB bellek ister ve
// onlarca MB indirir; sektör ya da ilçe seçmek gerekir.
const SEKTORSUZ_IL_SINIRI = 100_000;

function hedefIlceleri(hedef, dizin) {
  switch (hedef.tur) {
    case 'mahalle':
    case 'ilce':
      return [dizin.ilce(hedef.ilceKod)].filter(Boolean);
    case 'il':
      return dizin.ilIlceleri(hedef.ilKod);
    case 'nokta':
      return dizin.kutudakiIlceler(daireKutusu(hedef.lat, hedef.lon, hedef.yaricap));
    default:
      throw new Error(`Bilinmeyen tarama hedefi: ${hedef.tur}`);
  }
}

/** Hangi ilçe dosyaları inecek, yaklaşık kaç bayt; il ya da büyük taramalar önce onay ister,
 *  çok kalabalık bir ilin tamamı sektör seçmeden taranmaz. */
export function taramaPlani(hedef, dizin) {
  const ilceler = hedefIlceleri(hedef, dizin);
  const tahminiBayt = ilceler.reduce((t, i) => t + (i.bayt || 0), 0);
  const tahminiHedef = ilceler.reduce((t, i) => t + (i.hedef || 0), 0);
  return {
    ilceKodlari: ilceler.map((i) => i.kod),
    tahminiBayt,
    tahminiHedef,
    onayGerekir: hedef.tur === 'il' || ilceler.length > ONAY_DOSYA_SAYISI || tahminiBayt > ONAY_BAYT,
    sektorGerekir: hedef.tur === 'il' && tahminiHedef > SEKTORSUZ_IL_SINIRI,
  };
}

export function hedefEtiketi(hedef, dizin) {
  if (hedef.tur === 'nokta') return `${hedef.ad || 'Seçilen nokta'} (${mesafeMetni(hedef.yaricap)} çevresi)`;
  if (hedef.tur === 'il') return dizin.il(hedef.ilKod)?.ad ?? hedef.ilKod;
  const ilce = dizin.ilce(hedef.ilceKod);
  if (!ilce) return hedef.ilceKod;
  if (hedef.tur === 'ilce') return bolgeEtiketi(ilce.ad, [ilce.il]);
  return bolgeEtiketi(dizin.mahalleAdi(hedef.ilceKod, hedef.mIndeks), [ilce.ad, ilce.il]);
}

/** Kayıtlı bir hedefi (son taramalar, sayfa yenileme) güncel veri paketine uydurur: mahalle sırası adından
 *  yeniden bulunur. Bölge artık yoksa null. */
export function hedefGuncelle(hedef, dizin) {
  switch (hedef?.tur) {
    case 'mahalle': {
      if (!dizin.ilce(hedef.ilceKod)) return null;
      const n = dizin.mahalleIndeksi(hedef.ilceKod, hedef.mahalle);
      return n < 0 ? null : { ...hedef, mIndeks: n };
    }
    case 'ilce':
      return dizin.ilce(hedef.ilceKod) ? hedef : null;
    case 'il':
      return dizin.il(hedef.ilKod) ? hedef : null;
    case 'nokta':
      return Number.isFinite(hedef.lat) && Number.isFinite(hedef.lon) && hedef.yaricap > 0 ? hedef : null;
    default:
      return null;
  }
}

/** liste öğelerini en fazla `eszamanli` iş aynı anda olacak şekilde işler; sonuçlar sırayla döner. */
export async function sirayla(liste, eszamanli, is) {
  const sonuc = new Array(liste.length);
  let sira = 0;
  const isci = async () => {
    while (sira < liste.length) {
      const n = sira++;
      sonuc[n] = await is(liste[n]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(eszamanli, liste.length) }, isci));
  return sonuc;
}

export function ozetle(kayitlar, haricSayisi) {
  const ozet = { hedef: kayitlar.length, webYok: 0, webVar: 0, sicak: 0, ilik: 0, soguk: 0, mobil: 0, eposta: 0, haric: haricSayisi };
  for (const k of kayitlar) {
    if (k.w) ozet.webVar++;
    else ozet.webYok++;
    ozet[oncelik(k.p)]++;
    if (telefonlar(k).some((t) => t.mobil)) ozet.mobil++;
    if (k.e?.length) ozet.eposta++;
  }
  return ozet;
}

/** hedef: {tur:"mahalle", ilceKod, mIndeks} | {tur:"ilce", ilceKod} | {tur:"il", ilKod} |
 *         {tur:"nokta", lat, lon, yaricap, ad?}. sektorler boşsa hepsi. */
export async function tara(hedef, { sektorler = [], kaynak, ilerleme = () => {} } = {}) {
  const dizin = await kaynak.bolgeler();
  const plan = taramaPlani(hedef, dizin);
  const secili = sektorler?.length ? new Set(sektorler) : null;
  const etiket = hedefEtiketi(hedef, dizin);
  if (plan.sektorGerekir && !secili) {
    const sayi = plan.tahminiHedef.toLocaleString('tr-TR');
    throw new Error(`${etiket} ilinin tamamı tek seferde taranamayacak kadar kalabalık (${sayi} işletme). En az bir sektör seçin ya da ilçe seçin.`);
  }
  const icinde = (k) =>
    (!secili || secili.has(k.s)) &&
    (hedef.tur !== 'mahalle' || k.m === hedef.mIndeks) &&
    (hedef.tur !== 'nokta' || mesafeM(hedef.lat, hedef.lon, k.lat, k.lon) <= hedef.yaricap);

  // Her dosya gelir gelmez süzülür: büyük taramada indirilen kayıtların hepsi aynı anda bellekte kalmaz.
  const n = plan.ilceKodlari.length;
  let yuklenen = 0;
  ilerleme(0, n);
  const parcalar = await sirayla(plan.ilceKodlari, ESZAMANLI_INDIRME, async (kod) => {
    const d = await kaynak.ilce(kod);
    ilerleme(++yuklenen, n);
    return { kayitlar: d.kayitlar.filter(icinde), haric: d.haric.filter(icinde) };
  });

  const gorulen = new Set();
  const yeniMi = (k) => !gorulen.has(k.id) && gorulen.add(k.id);
  const kayitlar = parcalar.flatMap((d) => d.kayitlar).filter(yeniMi);
  const haric = parcalar.flatMap((d) => d.haric).filter(yeniMi);
  kayitlar.sort((a, b) => b.p - a.p);
  haric.sort((a, b) => a.h.localeCompare(b.h, 'tr') || a.ad.localeCompare(b.ad, 'tr'));

  return {
    etiket,
    hedef,
    kayitlar,
    haric,
    ozet: ozetle(kayitlar, haric.length),
    paket: dizin.paket,
    veriTarihi: dizin.tarih,
    tarih: new Date().toISOString(),
  };
}
