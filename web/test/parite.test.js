// JS mantığı Python ile birebir aynı mı? Beklenen değerler: python -m radar.parite web/test/parite.json
import { describe, expect, it } from 'vitest';
import { ajansAyarliMi, ayarBirlestir, PAKETLER, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { geriDonusAyi, onerilenPaketId, paketFiyatlari, paketTablosu, para, pyRound, roiHesapla, yuvarla } from '../src/lib/fiyat.js';
import { durumCumlesi, mesajOlustur, takipMesaji } from '../src/lib/mesaj.js';
import { guzelAd, kisaAd, kucuk, sade, slug } from '../src/lib/metin.js';
import { cozumOner, sektor, sektorler } from '../src/lib/sektor.js';
import { ITIRAZLAR, sektorBolumleri } from '../src/lib/sektorSablon.js';
import { alanAdi, dijitalVarlik } from '../src/lib/site.js';
import { oncelik, siteDegerlendirme, siteSonucuUygula, skorHesapla } from '../src/lib/skor.js';
import { telefon, telefonlar, telLinki, tercihEdilen, whatsappLinki } from '../src/lib/telefon.js';
import parite from './parite.json';

const AYAR_BOLUMLERI = ['ajans', 'teklif', 'mesaj'];
const ozelAyar = ayarBirlestir(VARSAYILAN_AYAR, parite.ozel_ust);

describe('ayarlar', () => {
  it('varsayılan ayarlar Python ile aynı', () => {
    for (const k of AYAR_BOLUMLERI) expect(VARSAYILAN_AYAR[k]).toEqual(parite.varsayilan[k]);
    expect(PAKETLER).toEqual(parite.paketler);
  });

  it('kullanıcı ayarı varsayılanların üstüne birleşir (null atlanır)', () => {
    for (const k of AYAR_BOLUMLERI) expect(ozelAyar[k]).toEqual(parite.ozel_ayar[k]);
    expect(VARSAYILAN_AYAR.ajans.ad).toBe('[Ajansınızın Adı]'); // varsayılan değişmez
  });

  it('ajans ayarlı mı', () => {
    for (const [ayar, beklenen] of parite.ajans_ayarli) expect(ajansAyarliMi(ayar)).toBe(beklenen);
  });
});

describe('metin', () => {
  it('küçük harf, sadeleştirme ve slug', () => {
    for (const [girdi, k, s, sl] of parite.metin) {
      expect([kucuk(girdi), sade(girdi), slug(girdi)]).toEqual([k, s, sl]);
    }
  });

  it('güzel ad', () => {
    for (const [girdi, beklenen] of parite.guzel_ad) expect(guzelAd(girdi)).toBe(beklenen);
  });

  it('kısa ad', () => {
    for (const [girdi, beklenen] of parite.kisa_ad) expect(kisaAd(girdi)).toBe(beklenen);
  });

  it('alan adı', () => {
    for (const [url, beklenen] of parite.alan_adi) expect(alanAdi(url)).toBe(beklenen);
  });
});

describe('telefon', () => {
  it('ham numaralar Python ile aynı çözülür', () => {
    for (const [ham, beklenen] of parite.telefonlar) expect(telefon(ham)).toEqual(beklenen);
  });

  it('cep yoksa WhatsApp yok, yabancı numara olduğu gibi gösterilir', () => {
    const cagri = telefon('444 1 234');
    expect(whatsappLinki(cagri, 'Merhaba')).toBe('');
    expect(telLinki(cagri)).toBe('tel:+904441234');
    expect(whatsappLinki(telefon('0850 222 33 44'), 'Merhaba')).toBe('');
    const yabanci = telefon('+44 20 7946 0958');
    expect(yabanci.gorunen).toBe('+442079460958');
    expect(whatsappLinki(yabanci, 'x')).toBe('');
    expect(whatsappLinki(telefon('0532 123 45 67'), "Ali'nin (50%)! *")).toBe(
      'https://wa.me/905321234567?text=Ali%27nin%20%2850%25%29%21%20%2A',
    );
  });

  it('tercih edilen numara: önce cep, sonra özel olmayan sabit hat', () => {
    const t = ['+904441234', '+902325554433', '+905387778899'].map(telefon);
    expect(tercihEdilen(t).e164).toBe('+905387778899');
    expect(tercihEdilen(t.slice(0, 2)).e164).toBe('+902325554433');
    expect(tercihEdilen(t.slice(0, 1)).e164).toBe('+904441234');
    expect(tercihEdilen([])).toBeNull();
  });
});

describe('fiyat', () => {
  it('banker yuvarlaması (.5 çifte)', () => {
    expect([0.5, 1.5, 2.5, 3.5, -2.5, 2.4, -2.6].map(pyRound)).toEqual([0, 2, 2, 4, -2, 2, -3]);
    for (const [x, adim, eksi, taban, beklenen] of parite.esit_fiyat.yuvarla) {
      expect(yuvarla(x, adim, eksi, taban)).toBe(beklenen);
    }
    const esit = ayarBirlestir(VARSAYILAN_AYAR, parite.esit_fiyat.ayar_ust);
    expect(paketFiyatlari({ fiyat_carpani: 1.0 }, esit)).toEqual(parite.esit_fiyat.sonuc);
  });

  it('para biçimi', () => {
    for (const [x, tl, yalin, simge] of parite.para) {
      expect([para(x), para(x, ''), para(x, '₺')]).toEqual([tl, yalin, simge]);
    }
  });

  it('geri dönüş ayı', () => {
    for (const [k, a, kz, beklenen] of parite.geri_donus) expect(geriDonusAyi(k, a, kz)).toBe(beklenen);
  });

  it('her sektörün paket fiyatları ve paket tablosu', () => {
    expect(sektorler.map((s) => s.id).sort()).toEqual(Object.keys(parite.sektorler).sort());
    for (const s of sektorler) {
      const b = parite.sektorler[s.id];
      expect(paketFiyatlari(s, VARSAYILAN_AYAR), s.id).toEqual(b.fiyat);
      expect(paketFiyatlari(s, ozelAyar), s.id).toEqual(b.fiyat_ozel);
      expect(paketTablosu(s, VARSAYILAN_AYAR, undefined, '[Bölge]'), s.id).toEqual(b.paketler);
    }
  });
});

describe('sektör şablonları', () => {
  it('itirazlar', () => {
    expect(ITIRAZLAR).toEqual(parite.itirazlar);
  });

  it('ilk mesaj ve takip mesajı her sektörde aynı', () => {
    for (const s of sektorler) {
      const b = parite.sektorler[s.id];
      expect(sektorBolumleri(s, VARSAYILAN_AYAR).C, s.id).toBe(b.ilk_mesaj);
      expect(sektorBolumleri(s, ozelAyar).C, s.id).toBe(b.ilk_mesaj_ozel);
      expect(sektorBolumleri(s, VARSAYILAN_AYAR).D, s.id).toBe(b.takip);
      expect(takipMesaji(s), s.id).toBe(b.takip);
    }
  });

  it('bölümler: neden şimdi, sorunlar, çözümler, paketler, kazanç', () => {
    const s = sektor('berber');
    const b = sektorBolumleri(s, VARSAYILAN_AYAR);
    expect(b.nedenSimdi).toBe(s.giris);
    expect(b.sorunlar).toEqual(s.sorunlar);
    expect(b.cozumler.map((c) => c.oncelik)).toEqual([...b.cozumler.map((c) => c.oncelik)].sort((x, y) => x - y));
    expect(b.cozumler.every((c) => !`${c.ad}${c.aciklama}${c.fayda}`.includes('{bolge}'))).toBe(true);
    expect(b.A.paketler).toEqual(parite.sektorler.berber.paketler);
    const pro = b.A.paketler.find((p) => p.onerilen);
    expect(b.B.roi.ay).toBe(geriDonusAyi(pro.kurulum, pro.aylik, s.roi.aylik_kazanc));
    expect(b.E).toEqual(s.basari_olcutleri);
  });
});

describe.each(parite.kayitlar.map((k) => [k.kayit.ad, k]))('%s', (_ad, { kayit, beklenen }) => {
  const s = sektor(kayit.s);

  it('puan, öncelik ve site değerlendirmesi', () => {
    expect(skorHesapla(kayit, s)).toBe(beklenen.skor);
    expect(kayit.p).toBe(beklenen.skor);
    expect(oncelik(kayit.p)).toBe(kayit.p >= 70 ? 'sicak' : kayit.p >= 50 ? 'ilik' : 'soguk');
    expect(siteDegerlendirme(kayit)).toBe(beklenen.site_degerlendirme);
    expect(dijitalVarlik(kayit)).toBe(beklenen.dijital_varlik);
    expect(tercihEdilen(telefonlar(kayit))).toEqual(beklenen.telefon);
  });

  it('durum cümlesi ve çözümler', () => {
    expect(durumCumlesi(kayit)).toBe(beklenen.durum_cumlesi);
    expect(cozumOner(kayit, undefined, null)).toEqual(beklenen.cozumler);
    expect(cozumOner(kayit)).toEqual(beklenen.cozumler.slice(0, 3));
  });

  it('ilk mesaj ve WhatsApp linki (varsayılan ve dolu ajans)', () => {
    const mesaj = mesajOlustur(kayit, s, VARSAYILAN_AYAR, 'Kazımdirik');
    expect(mesaj).toBe(beklenen.mesaj);
    expect(whatsappLinki(tercihEdilen(telefonlar(kayit)), mesaj)).toBe(beklenen.whatsapp);
    expect(mesajOlustur(kayit, s, ozelAyar, '')).toBe(beklenen.mesaj_ozel);
  });

  it('önerilen paket, paket tablosu ve kazanç hesabı', () => {
    expect(onerilenPaketId(kayit, VARSAYILAN_AYAR)).toBe(beklenen.onerilen_paket);
    expect(onerilenPaketId(kayit, ozelAyar)).toBe(beklenen.onerilen_paket_ozel);
    const durumlar = [[VARSAYILAN_AYAR, beklenen.teklif]];
    if (beklenen.teklif_ozel) durumlar.push([ozelAyar, beklenen.teklif_ozel]);
    for (const [ayar, t] of durumlar) {
      const bolge = kayit.mahalle || kayit.ilce;
      const paketler = paketTablosu(s, ayar, onerilenPaketId(kayit, ayar), bolge);
      expect(paketler).toEqual(t.paketler);
      const onerilen = paketler.find((p) => p.onerilen);
      expect(onerilen).toEqual(t.onerilen);
      expect(roiHesapla(s, onerilen, ayar.teklif.para_birimi)).toEqual(t.roi);
    }
  });

  it('HTTPS yoklaması sonucu puanı Python ile aynı günceller', () => {
    const acik = siteSonucuUygula(kayit, 'aciliyor');
    expect(acik.p).toBe(beklenen.skor);
    expect(acik.site).toBe('aciliyor');
    if (!beklenen.acilmadi) return;
    const kapali = siteSonucuUygula(kayit, 'acilmadi');
    expect(kapali.p).toBe(beklenen.acilmadi.skor);
    expect(siteDegerlendirme(kapali)).toBe(beklenen.acilmadi.site_degerlendirme);
    expect(cozumOner(kapali, undefined, null).map((c) => c.id)).toEqual(beklenen.acilmadi.cozumler);
    expect(durumCumlesi(kapali)).toBe(
      `web sitenize (${alanAdi(kayit.w)}) güvenli bağlantıyla (https) girmeye çalıştım ama açılmadı`,
    );
    expect(kayit.site).toBeNull(); // asıl kayıt değişmez
  });
});
