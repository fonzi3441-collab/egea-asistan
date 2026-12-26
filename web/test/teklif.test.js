// Teklif bağlamı Python teklif_baglami ile aynı mı? Beklenen değerler: python -m radar.parite web/test/parite.json
import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { sektor } from '../src/lib/sektor.js';
import { ilkKucuk } from '../src/lib/metin.js';
import { teklifBaglami, teklifOzeti } from '../src/lib/teklif.js';
import parite from './parite.json';

const TARIH = new Date(2026, 11, 17, 15, 30);
const ozelAyar = ayarBirlestir(VARSAYILAN_AYAR, parite.ozel_ust);

/** Python anahtar adlarıyla, parite.json'daki alt küme. */
function pythonBicimi(b) {
  return {
    firma: b.firma,
    bolge: b.bolge,
    site_durumu: b.siteDurumu,
    web_alan: b.webAlan,
    sorunlar: b.sorunlar,
    sosyal: b.sosyal,
    platformlar: b.platformlar,
    mobil: b.mobil,
    paketler: b.paketler,
    onerilen: b.onerilen,
    roi: b.roi,
    teklif: {
      no: b.teklif.no,
      tarih: b.teklif.tarih,
      gecerlilik: b.teklif.gecerlilik,
      kdv_dahil: b.teklif.kdvDahil,
      kdv_orani: b.teklif.kdvOrani,
      odeme: b.teklif.odeme,
    },
    cozum_idleri: b.cozumler.map((c) => c.id),
  };
}

describe.each(parite.kayitlar.map((k) => [k.kayit.ad, k]))('teklifBaglami: %s', (_ad, { kayit, beklenen }) => {
  it('Python teklif_baglami ile aynı (varsayılan ve dolu ajans ayarı)', () => {
    const durumlar = [[VARSAYILAN_AYAR, beklenen.teklif]];
    if (beklenen.teklif_ozel) durumlar.push([ozelAyar, beklenen.teklif_ozel]);
    for (const [ayar, t] of durumlar) {
      const { metin: _metin, ...baglam } = t;
      const b = teklifBaglami(kayit, ayar, { no: 'TKL-2026-0001', tarih: TARIH, bolge: kayit.mahalle });
      expect(pythonBicimi(b)).toEqual(baglam);
      expect(b.sektor).toBe(sektor(kayit.s));
      expect(b.nedenBiz).toEqual(ayar.teklif.neden_biz);
      expect(b.ajans).toEqual(ayar.ajans);
      expect(b.webVar).toBe(Boolean(kayit.w));
      expect(b.eskiSite).toBe(Boolean(kayit.es));
    }
  });
});

describe('teklifBaglami: tarih ve bölge', () => {
  const k = parite.kayitlar[0].kayit;

  it('geçerlilik tarihi = tarih + gecerlilik_gun (ay ve yıl geçişi)', () => {
    const on = ayarBirlestir(VARSAYILAN_AYAR, { teklif: { gecerlilik_gun: 10 } });
    expect(teklifBaglami(k, on, { no: 'X', tarih: new Date(2026, 11, 17) }).teklif.gecerlilik).toBe('27.12.2026');
    expect(teklifBaglami(k, on, { no: 'X', tarih: new Date(2026, 11, 25) }).teklif.gecerlilik).toBe('04.01.2027');
    const otuz = ayarBirlestir(VARSAYILAN_AYAR, { teklif: { gecerlilik_gun: 30 } });
    expect(teklifBaglami(k, otuz, { no: 'X', tarih: new Date(2028, 1, 10) }).teklif.gecerlilik).toBe('11.03.2028');
  });

  it('gecerlilik_gun boş ya da 0 ise 15 gün (Python: or 15)', () => {
    const sifir = ayarBirlestir(VARSAYILAN_AYAR, { teklif: { gecerlilik_gun: 0 } });
    expect(teklifBaglami(k, sifir, { no: 'X', tarih: new Date(2026, 11, 17) }).teklif.gecerlilik).toBe('01.01.2027');
  });

  it('tarih verilmezse bugün; bölge yoksa mahalle, ilçe, il, en son "Bulunduğunuz"', () => {
    const b = teklifBaglami(k, VARSAYILAN_AYAR, { no: 'X' });
    const bugun = new Date();
    const gun = `${String(bugun.getDate()).padStart(2, '0')}.${String(bugun.getMonth() + 1).padStart(2, '0')}.${bugun.getFullYear()}`;
    expect(b.teklif.tarih).toBe(gun);
    expect(b.bolge).toBe(k.mahalle);
    expect(teklifBaglami({ ...k, mahalle: '' }, VARSAYILAN_AYAR, { no: 'X' }).bolge).toBe(k.ilce);
    const yersiz = teklifBaglami({ ...k, mahalle: '', ilce: '', il: '' }, VARSAYILAN_AYAR, { no: 'X' });
    expect(yersiz.bolge).toBe('Bulunduğunuz');
    expect(yersiz.paketler.flatMap((p) => p.icerik).join(' ')).not.toContain('{bolge}');
  });
});

describe('teklifBaglami: HTTPS yoklaması sonrası site durumu', () => {
  const siteli = parite.kayitlar.find((x) => x.kayit.w && x.kayit.wt === 'kendi').kayit;

  it('açılmayan site dürüst ifadeyle yazılır, açılan site "açılıyor" der', () => {
    const ilkUc = (b) => b.cozumler.slice(0, 3).map((c) => c.id);
    const kapali = teklifBaglami({ ...siteli, site: 'acilmadi' }, VARSAYILAN_AYAR, { no: 'X' });
    expect(kapali.siteDurumu).toBe('Güvenli bağlantıyla (https) açılmadı');
    expect(ilkUc(kapali)).toContain('site_yenileme');
    const acik = teklifBaglami({ ...siteli, site: 'aciliyor' }, VARSAYILAN_AYAR, { no: 'X' });
    expect(acik.siteDurumu).toBe('Güvenli bağlantıyla (https) açılıyor');
    expect(ilkUc(acik)).not.toContain('site_yenileme');
  });
});

describe('ilkKucuk (Jinja ilk_kucuk süzgeci)', () => {
  it('ilk harfi Türkçe kurala göre küçültür; kısaltmaya dokunmaz', () => {
    expect(ilkKucuk('İnternetten araştırma yapan müşteri')).toBe('internetten araştırma yapan müşteri');
    expect(ilkKucuk('Işıklı tabela')).toBe('ışıklı tabela');
    expect(ilkKucuk('QR menüyle sipariş')).toBe('QR menüyle sipariş');
    expect(ilkKucuk('A')).toBe('A');
    expect(ilkKucuk('')).toBe('');
    expect(ilkKucuk(null)).toBe('');
  });
});

describe('teklifOzeti (Firestore teklifler belgesi)', () => {
  it('numara, işletme ve önerilen paket; 40 alandan az, undefined yok', () => {
    const { kayit } = parite.kayitlar[0];
    const b = teklifBaglami(kayit, VARSAYILAN_AYAR, { no: 'TKL-2026-0007', tarih: new Date(2026, 11, 17) });
    const o = teklifOzeti(kayit, b);
    expect(o).toMatchObject({
      no: 'TKL-2026-0007',
      isletmeId: kayit.id,
      isletme: b.firma,
      sektor: b.sektor.ad,
      paket: b.onerilen.id,
      paketAdi: b.onerilen.ad,
      kurulum: b.onerilen.kurulum,
      aylik: b.onerilen.aylik,
      paraBirimi: 'TL',
      tarih: '17.12.2026',
      gecerlilik: '01.01.2027',
    });
    expect(Object.keys(o).length).toBeLessThanOrEqual(40);
    expect(JSON.parse(JSON.stringify(o))).toEqual(o);
  });
});
