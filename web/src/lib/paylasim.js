// Müşterinin açtığı teklif sayfasının verisi. Sayfa herkese açık okunur: yalnız belgede görünen alanlar yazılır, iç
// bilgiler (satış mesajı, itiraz cevapları, puan, yazanın e-postası) yazılmaz. Bu dosyayı müşteri sayfası da
// kullandığı için sektör verisi gibi büyük dosyalar buraya alınmaz.

const HARFLER = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const UZUNLUK = 22; // 62^22 ≈ 2^131: denenerek bulunamaz

export function paylasimKimligi() {
  let k = '';
  while (k.length < UZUNLUK) {
    for (const b of globalThis.crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 248 && k.length < UZUNLUK) k += HARFLER[b % 62]; // 248 = 62 × 4: her harf eşit olasılıklı
    }
  }
  return k;
}

/** Kimlik # sonrasındadır: tarayıcı onu sunucu kayıtlarına ya da başka sitelere göndermez. */
export const paylasimLinki = (koken, id) => `${koken}/teklif.html#${id}`;

const sec = (nesne, alanlar) => Object.fromEntries(alanlar.filter((a) => nesne?.[a] !== undefined).map((a) => [a, nesne[a]]));

const BELGE = ['firma', 'eksik', 'bolge', 'siteDurumu', 'webVar', 'webAlan', 'eskiSite', 'sorunlar', 'sosyal', 'platformlar', 'mobil', 'roi', 'nedenBiz', 'ozelNot', 'teklif'];
const AJANS = ['ad', 'slogan', 'yetkili', 'unvan', 'adres', 'telefon', 'e_posta', 'web'];
const SEKTOR = ['ad', 'giris', 'sorunlar', 'basari_olcutleri'];
const COZUM = ['id', 'ad', 'aciklama', 'fayda'];
const PAKET = ['id', 'ad', 'onerilen', 'kurulum_metin', 'aylik_metin', 'liste_kurulum', 'liste_aylik', 'teslim_gun', 'icerik'];

const sayfaVerisi = (b) =>
  JSON.stringify({
    ...sec(b, BELGE),
    ajans: sec(b.ajans, AJANS),
    sektor: sec(b.sektor, SEKTOR),
    cozumler: b.cozumler.map((c) => sec(c, COZUM)),
    paketler: b.paketler.map((p) => sec(p, PAKET)),
    onerilen: sec(b.onerilen, PAKET),
  });

/** Firestore paylasimlar/{kimlik} belgesi (yazılma zamanını depo ekler). b: teklifBaglami() çıktısı. */
export const paylasimBelgesi = (b) => ({ no: b.teklif.no, gecerlilik: b.teklif.gecerlilik.split('.').reverse().join('-'), veri: sayfaVerisi(b) });

/** Teklifin numara, tarih ve anlık site yoklaması dışındaki içeriğinin kısa izi (cyrb53). İki iz aynıysa müşteri aynı
 *  teklifi görür: yeniden gönderirken yeni numara alınmaz, müşterideki link aynı kalır. */
export function icerikIzi(b, { gecerlilikGun }) {
  const { no, tarih, gecerlilik, ...kosullar } = b.teklif;
  const metin = `${gecerlilikGun}${sayfaVerisi({ ...b, siteDurumu: undefined, teklif: kosullar })}`;
  let x = 0xdeadbeef;
  let y = 0x41c6ce57;
  for (let i = 0; i < metin.length; i++) {
    const c = metin.charCodeAt(i);
    x = Math.imul(x ^ c, 2654435761);
    y = Math.imul(y ^ c, 1597334677);
  }
  x = Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909);
  y = Math.imul(y ^ (y >>> 16), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909);
  return (4294967296 * (2097151 & y) + (x >>> 0)).toString(36);
}

/** Belge -> {no, gecerlilik, b}; bozuksa null. */
export function paylasimCoz(belge) {
  try {
    const b = JSON.parse(belge.veri);
    if (!b.firma || !b.teklif || !b.ajans || !b.sektor || !Array.isArray(b.paketler) || !Array.isArray(b.cozumler)) return null;
    return { no: belge.no, gecerlilik: belge.gecerlilik, b };
  } catch {
    return null;
  }
}
