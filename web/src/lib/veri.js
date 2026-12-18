// Hosting'deki veri paketini okur: /veri/surum.json (önbelleksiz) -> /veri/<paket>/bolgeler.json ve
// /veri/<paket>/ilce/<il>/<ilce>.json. Sıkıştırmayı Hosting yapar; dosyalar değişmez olduğundan bellekte tutulur.
import { BolgeDizini } from './bolgeler.js';

export class VeriHatasi extends Error {}

const KAYIT_BUTCESI = 60_000; // ~40 MB: Çankaya gibi büyük bir ilçe (48 bin kayıt) sığar

/** İlçe dosyası -> {kod, ilce, il, mahalleler, kayitlar, haric}; satırlar nesneye çevrilir.
 *  Nesneler sabit bir kalıpla kurulur: alanları değişken adla tek tek eklemek V8'de nesneyi sözlük kipine
 *  geçirir ve kayıt başına ~1,4 KB fazla bellek harcar (Çankaya verisinde ölçüldü). Bilinmeyen sütun
 *  sırası sorun değil; dosyada olmayan alan undefined kalır. */
export function ilceNesnesi(d) {
  const { ilce, il, kod } = d;
  const mahalle = (m) => d.mahalleler[m] ?? '';
  const i = Object.fromEntries(d.alanlar.map((a, n) => [a, n]));
  const h = Object.fromEntries(d.haric_alanlar.map((a, n) => [a, n]));
  return {
    kod,
    ilce,
    il,
    mahalleler: d.mahalleler,
    kayitlar: d.kayitlar.map((r) => ({
      id: r[i.id], ad: r[i.ad], s: r[i.s], k: r[i.k], lat: r[i.lat], lon: r[i.lon], m: r[i.m], a: r[i.a],
      t: r[i.t], e: r[i.e], w: r[i.w], wt: r[i.wt], es: r[i.es], os: r[i.os], so: r[i.so], pl: r[i.pl],
      dz: r[i.dz], g: r[i.g], d: r[i.d], p: r[i.p],
      ilce, il, kod, mahalle: mahalle(r[i.m]), site: null,
    })),
    haric: d.haric.map((r) => ({
      id: r[h.id], ad: r[h.ad], s: r[h.s], k: r[h.k], lat: r[h.lat], lon: r[h.lon], m: r[h.m], h: r[h.h],
      ilce, il, kod, mahalle: mahalle(r[h.m]),
    })),
  };
}

/** kayitButcesi: bellekte tutulan ilçelerin toplam kayıt (hedef + hariç) sınırı. En son kullanılan ilçe
 *  sınırı aşsa da kalır; böylece aynı bölgeyi süzgeç değiştirip yeniden taramak dosyayı tekrar işlemez. */
export function veriKaynagi(tabanUrl = '/veri', { fetch: getir = (...a) => globalThis.fetch(...a), kayitButcesi = KAYIT_BUTCESI } = {}) {
  const taban = tabanUrl.replace(/\/+$/, '');
  let surumSozu = null;
  let bolgeSozu = null;
  const ilceler = new Map(); // kod -> {soz, adet}; sıra = kullanım sırası, en eski önce çıkar

  function kirp() {
    let toplam = 0;
    for (const g of ilceler.values()) toplam += g.adet;
    for (const [kod, g] of ilceler) {
      if (toplam <= kayitButcesi || ilceler.size === 1) break;
      ilceler.delete(kod);
      toplam -= g.adet;
    }
  }

  async function json(yol, secenek) {
    let yanit;
    try {
      yanit = await getir(`${taban}/${yol}`, secenek);
    } catch {
      throw new VeriHatasi(`Veri indirilemedi (${yol}). İnternet bağlantınızı kontrol edin.`);
    }
    if (!yanit.ok) {
      const hata = new VeriHatasi(`Veri indirilemedi (${yol}, HTTP ${yanit.status}).`);
      hata.durum = yanit.status;
      throw hata;
    }
    return yanit.json();
  }

  // Uygulama açıkken yeni ay verisi yayımlanırsa eski paketin dosyaları Hosting'den kalkar (HTTP 404). Bölge
  // dizini eski pakete göre kurulduğundan (mahalle sıraları değişebilir) yeni dosyalara geçilmez; yenilenmesi istenir.
  async function paketDosyasi(s, yol) {
    try {
      return await json(`${s.paket}/${yol}`);
    } catch (hata) {
      if (hata.durum !== 404) throw hata;
      const guncel = await json('surum.json', { cache: 'no-cache' }).catch(() => null);
      if (!guncel?.paket || guncel.paket === s.paket) throw hata;
      const yeni = new VeriHatasi('Bu arada yeni veri yayımlandı. Uygulamayı yenileyip yeniden tarayın.');
      yeni.yenile = true;
      throw yeni;
    }
  }

  const unutHata = (soz, unut) => {
    soz.catch(unut);
    return soz;
  };

  const kaynak = {
    surum() {
      surumSozu ??= unutHata(json('surum.json', { cache: 'no-cache' }), () => {
        surumSozu = null;
      });
      return surumSozu;
    },
    bolgeler() {
      bolgeSozu ??= unutHata(
        kaynak.surum().then((s) => paketDosyasi(s, 'bolgeler.json')).then((j) => new BolgeDizini(j)),
        () => {
          bolgeSozu = null;
        },
      );
      return bolgeSozu;
    },
    ilce(kod) {
      let g = ilceler.get(kod);
      if (g) {
        ilceler.delete(kod);
      } else {
        g = { adet: 0 };
        g.soz = kaynak
          .surum()
          .then((s) => paketDosyasi(s, `ilce/${kod}.json`))
          .then((d) => {
            const n = ilceNesnesi(d);
            g.adet = n.kayitlar.length + n.haric.length;
            kirp();
            return n;
          });
        g.soz.catch(() => {
          if (ilceler.get(kod) === g) ilceler.delete(kod);
        });
      }
      ilceler.set(kod, g);
      kirp();
      return g.soz;
    },
  };
  return kaynak;
}
