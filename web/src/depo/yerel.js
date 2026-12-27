// Yerel mod: giriş yok, veriler bu tarayıcının localStorage'ında durur. Yalnız geliştirmede ve VITE_YEREL=1 ile
// derlenen test sürümünde kullanılır; üretimde Firebase yapılandırması yoksa uygulama hata gösterir.
import { ayarNesnesi } from '../lib/ayarlar.js';
import { basvuruNesnesi } from '../lib/basvuru.js';
import { kisiNesnesi } from '../lib/ekip.js';
import { hareketDogrula } from '../lib/muhasebe.js';
import { musteriDogrula } from '../lib/musteri.js';
import { ekipEpostasi, takipGuncelle, teklifNumarasi } from '../lib/takip.js';

const ON = 'isletme-radari:';
const KULLANICI = Object.freeze({ eposta: 'yerel', ad: 'Bu cihaz', foto: null });
const TARAMA_SINIRI = 200;

const tarih = (v) => (v ? new Date(v) : null);
const takipNesnesi = (t) => ({ ...t, guncelleme: tarih(t.guncelleme), gecmis: (t.gecmis ?? []).map((g) => ({ ...g, zaman: tarih(g.zaman) })) });
const teklifNesnesi = (t) => ({ ...t, zaman: tarih(t.zaman), gonderimler: (t.gonderimler ?? []).map((g) => ({ ...g, zaman: tarih(g.zaman) })) });

export function yerelDepo({ depolama = globalThis.localStorage, saat = () => new Date() } = {}) {
  const oku = (ad, varsayilan) => {
    const v = depolama.getItem(ON + ad);
    return v == null ? varsayilan : JSON.parse(v);
  };
  const yaz = (ad, deger) => depolama.setItem(ON + ad, JSON.stringify(deger));

  const goruntu = {
    takip: () => new Map(Object.entries(oku('takip', {})).map(([id, t]) => [id, takipNesnesi(t)])),
    ayar: () => {
      const a = oku('ayar', null);
      return a && ayarNesnesi(a);
    },
    ekip: () => [
      { eposta: KULLANICI.eposta, rol: 'sahip', ekleyen: KULLANICI.eposta, tarih: null },
      ...oku('ekip', [])
        .map((u) => ({ ...u, tarih: tarih(u.tarih) }))
        .sort((a, b) => a.eposta.localeCompare(b.eposta)),
    ],
    kisi: () => kisiNesnesi(oku('kisi', null)),
    musteriler: () => new Map(Object.entries(oku('musteriler', {})).map(([id, m]) => [id, { ...m, guncelleme: tarih(m.guncelleme) }])),
    hareketler: () => Object.entries(oku('hareketler', {})).map(([id, h]) => ({ id, ...h })),
    basvurular: () => oku('basvurular', []).map((b) => basvuruNesnesi(b.id, b, tarih(b.zaman))).sort((a, b) => b.zaman - a.zaman),
    teklifler: () => oku('teklifler', []).map(teklifNesnesi).sort((a, b) => b.zaman - a.zaman),
  };
  const dinleyiciler = Object.fromEntries(Object.keys(goruntu).map((tur) => [tur, new Set()]));
  const dinle = (tur, cb) => {
    dinleyiciler[tur].add(cb);
    cb(goruntu[tur]());
    return () => dinleyiciler[tur].delete(cb);
  };
  const bildir = (tur) => {
    for (const cb of [...dinleyiciler[tur]]) cb(goruntu[tur]());
  };

  const paylasimYaz = (no, paylasimId) => {
    yaz('teklifler', oku('teklifler', []).map((t) => (t.no === no ? { ...t, paylasimId } : t)));
    bildir('teklifler');
  };

  return {
    mod: 'yerel',
    oturumDinle(cb) {
      cb({ durum: 'hazir', kullanici: KULLANICI, rol: 'sahip' });
      return () => {};
    },
    async girisYap() {},
    async cikisYap() {},

    ekipDinle: (cb) => dinle('ekip', cb),
    async uyeKaydet(eposta, rol = 'uye') {
      const e = ekipEpostasi(eposta);
      const ekip = oku('ekip', []).filter((u) => u.eposta !== e);
      yaz('ekip', [...ekip, { eposta: e, rol, ekleyen: KULLANICI.eposta, tarih: saat().toISOString() }]);
      bildir('ekip');
    },
    async uyeSil(eposta) {
      const e = ekipEpostasi(eposta);
      yaz('ekip', oku('ekip', []).filter((u) => u.eposta !== e));
      bildir('ekip');
    },

    kisiDinle: (cb) => dinle('kisi', cb),
    async kisiKaydet(alanlar) {
      yaz('kisi', { ...oku('kisi', {}), ...alanlar });
      bildir('kisi');
    },

    ayarlariDinle: (cb) => dinle('ayar', cb),
    async ayarlariKaydet(ayar) {
      yaz('ayar', ayarNesnesi(ayar));
      bildir('ayar');
    },

    takipleriDinle: (cb) => dinle('takip', cb),
    async takipKaydet(id, deger, ozet) {
      const hepsi = oku('takip', {});
      const onceki = hepsi[id] ? takipNesnesi(hepsi[id]) : null;
      const yeni = takipGuncelle(onceki, deger, ozet, KULLANICI.eposta, saat());
      hepsi[id] = JSON.parse(JSON.stringify(yeni)); // tarihler ISO metni olarak saklanır
      yaz('takip', hepsi);
      bildir('takip');
    },

    basvurulariDinle: (cb) => dinle('basvurular', cb),
    async basvuruSil(id) {
      yaz('basvurular', oku('basvurular', []).filter((b) => b.id !== id));
      bildir('basvurular');
    },
    async basvuruyuTakibeAl(id, deger, ozet) {
      await this.takipKaydet(id, deger, ozet);
      await this.basvuruSil(id);
    },

    async taramaEkle(t) {
      const zaman = saat();
      const liste = oku('taramalar', []);
      liste.push({ ...JSON.parse(JSON.stringify(t)), id: `${zaman.getTime().toString(36)}-${liste.length}`, kim: KULLANICI.eposta, zaman: zaman.toISOString() });
      yaz('taramalar', liste.slice(-TARAMA_SINIRI));
    },
    async taramalariGetir(adet = 20) {
      return oku('taramalar', [])
        .map((t) => ({ ...t, zaman: tarih(t.zaman) }))
        .sort((a, b) => b.zaman - a.zaman)
        .slice(0, adet);
    },

    async teklifNumarasiAl() {
      const yil = saat().getFullYear();
      const s = oku('sayac', null);
      const son = s && s.yil === yil ? s.son + 1 : 1;
      yaz('sayac', { yil, son });
      return teklifNumarasi(yil, son);
    },
    teklifleriDinle: (cb) => dinle('teklifler', cb),
    async teklifKaydet(teklif) {
      yaz('teklifler', [...oku('teklifler', []), { ...JSON.parse(JSON.stringify(teklif)), kim: KULLANICI.eposta, zaman: saat().toISOString() }]);
      bildir('teklifler');
    },
    async teklifGonderimi(no, { kanal, alici, gonderen }) {
      const zaman = saat().toISOString();
      const g = { kanal, alici, ...(gonderen ? { gonderen } : {}), kim: KULLANICI.eposta, zaman };
      const ekle = (t) => ({ ...t, gonderimler: [...(t.gonderimler ?? []), g], zaman });
      yaz('teklifler', oku('teklifler', []).map((t) => (t.no === no ? ekle(t) : t)));
      bildir('teklifler');
    },

    musterileriDinle: (cb) => dinle('musteriler', cb),
    /** alanlar: kartın yalnız bu bölümleri yazılır (['dipnot'] gibi); kart daha önce yazılmış olmalı. */
    async musteriKaydet(id, musteri, alanlar = null) {
      const hepsi = oku('musteriler', {});
      const yeni = musteriDogrula(musteri);
      const kalan = alanlar ? Object.fromEntries(alanlar.map((a) => [a, yeni[a]])) : yeni;
      yaz('musteriler', { ...hepsi, [id]: { ...(alanlar ? hepsi[id] : {}), ...kalan, guncelleyen: KULLANICI.eposta, guncelleme: saat().toISOString() } });
      bildir('musteriler');
    },
    async musteriSil(id) {
      const { [id]: _, ...kalan } = oku('musteriler', {});
      yaz('musteriler', kalan);
      bildir('musteriler');
    },

    hareketleriDinle: (cb) => dinle('hareketler', cb),
    async hareketleriYaz({ yaz: yazilacak = [], sil = [] }) {
      if (!yazilacak.length && !sil.length) return;
      const yeniler = yazilacak.map((h) => [h.id, hareketDogrula(h)]); // biri bozuksa hiçbiri yazılmaz
      const hepsi = { ...oku('hareketler', {}), ...Object.fromEntries(yeniler) };
      for (const id of sil) delete hepsi[id];
      yaz('hareketler', hepsi);
      bildir('hareketler');
    },

    /** Müşterinin teklif sayfası (teklif.html) yerel modda bu kaydı okur. */
    async paylasimAc(no, id, belge) {
      yaz('paylasimlar', { ...oku('paylasimlar', {}), [id]: belge });
      paylasimYaz(no, id);
    },
    async paylasimKapat(no, id) {
      const { [id]: _, ...kalan } = oku('paylasimlar', {});
      yaz('paylasimlar', kalan);
      paylasimYaz(no, '');
    },

    eposta: null, // yerel modda Google hesabı bağlanmaz; ekran Gmail penceresini önerir
  };
}
