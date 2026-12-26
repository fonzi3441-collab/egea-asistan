// İl / ilçe / mahalle dizini ve yazdıkça öneren arama (veri paketindeki bolgeler.json).
import { GENEL_KELIMELER, sade } from './metin.js';

/** "Kazımdirik — Bornova, İzmir" (adla aynı olan üst bölge tekrar yazılmaz). */
export function bolgeEtiketi(ad, ustler = []) {
  const ek = [...new Set(ustler.filter((x) => x && x !== ad))];
  return ek.length ? `${ad} — ${ek.join(', ')}` : ad;
}

const kutularKesisir = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const TUR_PUANI = { il: 0.5, ilce: 0.4, mahalle: 0 };

function sorguKelimeleri(metin) {
  const hepsi = sade(metin).split(' ').filter(Boolean);
  const temiz = hepsi.filter((k) => !GENEL_KELIMELER.has(k));
  return temiz.length ? temiz : hepsi; // yalnızca "Merkez" yazıldıysa onu ara
}

function adPuani(ad, ana) {
  if (ad === ana) return 3;
  if (ad.startsWith(ana)) return 2;
  if (ana.length >= 3 && ad.includes(ana)) return 1;
  return 0;
}

export class BolgeDizini {
  constructor(j) {
    this.paket = j.paket;
    this.overture = j.overture;
    this.tarih = j.tarih;
    this._iller = new Map();
    for (const [kod, ad, kutu] of j.iller) this._iller.set(kod, { kod, ad, kutu, hedef: 0, haric: 0, bayt: 0 });
    this._ilceler = new Map();
    for (const [kod, ad, ilKod, kutu, hedef, haric, bayt] of j.ilceler) {
      const il = this._iller.get(ilKod);
      this._ilceler.set(kod, { kod, ad, ilKod, il: il?.ad ?? '', kutu, hedef, haric, bayt });
      if (il) {
        il.hedef += hedef;
        il.haric += haric;
        il.bayt += bayt;
      }
    }
    this._mahalleler = j.mahalleler || {};
    this._girdiler = [];
    for (const il of this._iller.values()) {
      this._girdiler.push({ s: sade(il.ad), baglam: [], oneri: { tur: 'il', etiket: il.ad, il: il.ad, ilKod: il.kod, hedef: il.hedef } });
    }
    for (const i of this._ilceler.values()) {
      const baglam = sade(i.il).split(' ');
      this._girdiler.push({
        s: sade(i.ad), baglam,
        oneri: { tur: 'ilce', etiket: bolgeEtiketi(i.ad, [i.il]), il: i.il, ilce: i.ad, ilKod: i.ilKod, ilceKod: i.kod, hedef: i.hedef },
      });
      const ilceBaglami = [...sade(i.ad).split(' '), ...baglam];
      (this._mahalleler[i.kod] || []).forEach(([ad, hedef], n) => {
        this._girdiler.push({
          s: sade(ad), baglam: ilceBaglami,
          oneri: {
            tur: 'mahalle', etiket: bolgeEtiketi(ad, [i.ad, i.il]), il: i.il, ilce: i.ad, mahalle: ad,
            ilKod: i.ilKod, ilceKod: i.kod, mIndeks: n, hedef,
          },
        });
      });
    }
  }

  il(kod) {
    return this._iller.get(kod) || null;
  }

  ilce(kod) {
    return this._ilceler.get(kod) || null;
  }

  /** Adlarıyla ilçe kodu (takip özetinde yalnız adlar durur); yoksa ''. */
  ilceKodu(il, ad) {
    for (const i of this._ilceler.values()) if (i.ad === ad && i.il === il) return i.kod;
    return '';
  }

  ilIlceleri(ilKod) {
    return [...this._ilceler.values()].filter((i) => i.ilKod === ilKod);
  }

  kutudakiIlceler(kutu) {
    return [...this._ilceler.values()].filter((i) => kutularKesisir(i.kutu, kutu));
  }

  mahalleAdi(ilceKod, n) {
    return this._mahalleler[ilceKod]?.[n]?.[0] ?? '';
  }

  /** Mahallenin ilçe dosyasındaki sırası (yoksa -1): kayıtlı bir tarama yeni veri paketinde adıyla bulunur. */
  mahalleIndeksi(ilceKod, ad) {
    return (this._mahalleler[ilceKod] || []).findIndex(([m]) => m === ad);
  }

  /** Yazdıkça öneri: tam eşleşme 3, önek 2, içerir 1; diğer her kelime ilçe/il adıyla eşleşirse +2;
   * il +0,5, ilçe +0,4; büyük yerler hafifçe önde (log10(hedef+1) × 0,1). */
  ara(metin, adet = 8) {
    const k = sorguKelimeleri(metin);
    if (k.join(' ').length < 2) return [];
    const parcalar = [];
    for (let i = 0; i < k.length; i++) {
      for (let j = i + 1; j <= k.length; j++) {
        parcalar.push({ ana: k.slice(i, j).join(' '), diger: [...k.slice(0, i), ...k.slice(j)] });
      }
    }
    const sonuc = [];
    for (const g of this._girdiler) {
      let enIyi = 0;
      for (const { ana, diger } of parcalar) {
        const p = adPuani(g.s, ana);
        if (!p) continue;
        const baglam = diger.filter((d) => g.baglam.some((b) => b === d || (d.length >= 3 && b.startsWith(d)))).length;
        enIyi = Math.max(enIyi, p + 2 * baglam);
      }
      if (enIyi) sonuc.push([enIyi + TUR_PUANI[g.oneri.tur] + Math.log10(g.oneri.hedef + 1) * 0.1, g.oneri]);
    }
    sonuc.sort((a, b) => b[0] - a[0] || b[1].hedef - a[1].hedef || a[1].etiket.localeCompare(b[1].etiket, 'tr'));
    return sonuc.slice(0, adet).map(([, o]) => o);
  }
}
