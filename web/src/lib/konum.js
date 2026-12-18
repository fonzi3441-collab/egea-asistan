// Koordinat ve Google Haritalar linki çözme (radar/konum.py koordinat_coz, harita_linki_coz karşılığı).
// Tarayıcı kısa linkleri (maps.app.goo.gl) açamaz: başka siteye yönlendirmeyi okumak yasak (CORS).

export const VARSAYILAN_YARICAP = 1000;

/** '38.4662, 27.2192' / '38,4662 27,2192' / '38.4662;27.2192' -> [lat, lon] | null */
export function koordinatCoz(metin) {
  const s = String(metin ?? '').trim();
  if (!s || !/^[\s\d.,;+\-NnEeKkDd°]+$/.test(s)) return null;
  const sayilar = s.replace(/[NnEeKkDd°]/g, ' ').match(/[-+]?\d+(?:[.,]\d+)?/g) || [];
  if (sayilar.length !== 2) return null;
  let [a, b] = sayilar.map((x) => parseFloat(x.replace(',', '.')));
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a];
  if (Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return [a, b];
}

/** Haritanın yakınlaştırma düzeyinden ekranda görünen alana yakın bir yarıçap (300–5000 m). */
export function zoomdanYaricap(zoom, lat) {
  const metrePiksel = (156543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return Math.max(300, Math.min(5000, metrePiksel * 250));
}

// Python urllib.parse.unquote gibi: bozuk %XX dizileri olduğu gibi kalır
const kodCoz = (s) =>
  s.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });

function sorguDegerleri(s) {
  const q = s.split('#')[0].split('?').slice(1).join('?');
  const degerler = new Map();
  for (const parca of q.split('&')) {
    const [k, ...v] = parca.split('=');
    const deger = kodCoz(v.join('=').replace(/\+/g, ' '));
    if (!deger) continue;
    const anahtar = kodCoz(k.replace(/\+/g, ' '));
    degerler.set(anahtar, [...(degerler.get(anahtar) || []), deger]);
  }
  return degerler;
}

const HARITA_LINKI = /^(https?:\/\/)?([\w-]+\.)*(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl|g\.co)\//i;

/** Google Haritalar linkinden {lat, lon, yaricap, ad}. Koordinat yoksa {ad} ya da {hata};
 * kısa linkse {kisaLink: true}; harita linki değilse null. */
export function haritaLinkiCoz(url) {
  let s = String(url ?? '').trim();
  if (!HARITA_LINKI.test(s)) return null;
  if (!/^http/i.test(s)) s = `https://${s}`;
  const host = (/^https?:\/\/([^/?#]*)/i.exec(s)?.[1] || '').replace(/^.*@/, '').replace(/:\d*$/, '').toLowerCase();
  if (host.endsWith('goo.gl') || host === 'g.co') return { kisaLink: true };
  s = kodCoz(s);
  let lat = null;
  let lon = null;
  let zoom = null;
  const m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(s);
  if (m) [lat, lon] = [parseFloat(m[1]), parseFloat(m[2])];
  const m2 = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/.exec(s);
  if (m2) {
    if (lat === null) [lat, lon] = [parseFloat(m2[1]), parseFloat(m2[2])];
    if (m2[3]) zoom = parseFloat(m2[3]);
  }
  if (lat === null) {
    const sorgu = sorguDegerleri(s);
    bul: for (const anahtar of ['q', 'query', 'll', 'center', 'destination', 'sll']) {
      for (const v of sorgu.get(anahtar) || []) {
        const k = koordinatCoz(v);
        if (k) {
          [lat, lon] = k;
          break bul;
        }
      }
    }
  }
  const m3 = /\/maps\/(?:place|search)\/([^/@?]+)/.exec(s);
  const ad = m3 ? m3[1].replace(/\+/g, ' ').trim() : '';
  if (lat === null) {
    if (ad) return { ad };
    return {
      hata: 'Harita linkinde koordinat bulunamadı. Haritada bir noktaya basılı tutup koordinatı kopyalayın ve onu yapıştırın.',
    };
  }
  return { lat, lon, yaricap: zoom ? zoomdanYaricap(zoom, lat) : VARSAYILAN_YARICAP, ad };
}

/** İki nokta arası metre (haversine). */
export function mesafeM(lat1, lon1, lat2, lon2) {
  const r = 6371008.8;
  const rad = Math.PI / 180;
  const p1 = lat1 * rad;
  const p2 = lat2 * rad;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Dairenin çevreleyen kutusu: [minLon, minLat, maxLon, maxLat] */
export function daireKutusu(lat, lon, yaricap) {
  const dlat = yaricap / 110574.0;
  const dlon = yaricap / (111320.0 * Math.max(0.05, Math.cos((lat * Math.PI) / 180)));
  return [lon - dlon, lat - dlat, lon + dlon, lat + dlat];
}

/** 935 -> "935 m", 1500 -> "1,5 km" */
export function mesafeMetni(m) {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${String(Math.round(m / 100) / 10).replace('.', ',')} km`;
}

/** Ekrandaki yarıçap seçenekleri (m). */
export const YARICAPLAR = Object.freeze([500, 1000, 2000, 5000]);

/** Linkin yakınlaştırmasından çıkan yarıçapı en yakın seçeneğe (oran olarak) oturtur. */
export function yaricapSec(m) {
  const uzaklik = (x) => Math.abs(Math.log(m / x));
  return YARICAPLAR.reduce((enIyi, x) => (uzaklik(x) < uzaklik(enIyi) ? x : enIyi));
}
