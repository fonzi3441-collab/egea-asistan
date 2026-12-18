import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { adresMetni, guvenliLink, tabelaMetni } from '../src/lib/bicim.js';
import { BolgeDizini } from '../src/lib/bolgeler.js';
import { paketTablosu, roiHesapla } from '../src/lib/fiyat.js';
import { YARICAPLAR, yaricapSec } from '../src/lib/konum.js';
import { sektor } from '../src/lib/sektor.js';
import { cozumTeklifiMetni, ITIRAZLAR, itirazlarMetni, paketTeklifiMetni } from '../src/lib/sektorSablon.js';
import { hedefGuncelle } from '../src/lib/tarama.js';
import { fiksturBolgeleri } from './yardimci.js';

describe('tabelaMetni', () => {
  it('mahalle tabelası "Ad Mah." ve ilçe, il satırı', () => {
    const h = { tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 0, mahalle: 'Cumhuriyet' };
    expect(tabelaMetni(h, 'Cumhuriyet — Bornova, İzmir')).toEqual({ ad: 'Cumhuriyet Mah.', alt: 'Bornova, İzmir' });
    const uzun = { ...h, mahalle: 'Kazımdirik Mahallesi' };
    expect(tabelaMetni(uzun, 'Kazımdirik Mahallesi — Bornova, İzmir')).toEqual({ ad: 'Kazımdirik Mah.', alt: 'Bornova, İzmir' });
  });

  it('ilçe, il ve nokta tabelaları', () => {
    expect(tabelaMetni({ tur: 'ilce', ilceKod: 'izmir/bornova' }, 'Bornova — İzmir')).toEqual({ ad: 'Bornova', alt: 'İzmir' });
    expect(tabelaMetni({ tur: 'il', ilKod: 'izmir' }, 'İzmir')).toEqual({ ad: 'İzmir', alt: 'İl geneli' });
    const nokta = { tur: 'nokta', lat: 38.46, lon: 27.196, yaricap: 1000, ad: '' };
    expect(tabelaMetni(nokta, 'Seçilen nokta (1 km çevresi)')).toEqual({ ad: 'Seçilen nokta', alt: '1 km çevresi' });
    expect(tabelaMetni({ ...nokta, ad: 'Konumum', yaricap: 500 }, 'Konumum (500 m çevresi)')).toEqual({ ad: 'Konumum', alt: '500 m çevresi' });
  });
});

describe('adresMetni ve guvenliLink', () => {
  it('kaçışlı satır sonları virgüle döner, boş parçalar atılır', () => {
    expect(adresMetni('Gürpınar\\n\\n7010. Sokak no:44\\n\\n35090 Bornova/İzmir')).toBe('Gürpınar, 7010. Sokak no:44, 35090 Bornova/İzmir');
    expect(adresMetni('İnönü Caddesi 16/c,\n 35050 ')).toBe('İnönü Caddesi 16/c, 35050');
    expect(adresMetni('')).toBe('');
  });

  it('yalnız http(s) adresleri bağlantı olur', () => {
    expect(guvenliLink('https://www.facebook.com/108186814920876')).toBe('https://www.facebook.com/108186814920876');
    expect(guvenliLink(' http://linktr.ee/x ')).toBe('http://linktr.ee/x');
    expect(guvenliLink('javascript:alert(1)')).toBe('');
    expect(guvenliLink('  JAVASCRIPT:alert(1)')).toBe('');
    expect(guvenliLink('data:text/html,x')).toBe('');
    expect(guvenliLink(undefined)).toBe('');
  });
});

describe('yaricapSec', () => {
  it('linkten gelen yarıçap en yakın seçeneğe oturur (500 m, 1, 2, 5 km)', () => {
    expect(YARICAPLAR).toEqual([500, 1000, 2000, 5000]);
    expect([300, 1000, 1400, 1500, 3500, 9000].map(yaricapSec)).toEqual([500, 1000, 1000, 2000, 5000, 5000]);
  });
});

describe('hedefGuncelle', () => {
  it('kayıtlı mahalle hedefi güncel veri paketinde adıyla bulunur; bulunamayan bölge null olur', async () => {
    const dizin = new BolgeDizini(await fiksturBolgeleri());
    const eski = { tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 0, mahalle: 'Kazımdirik' };
    expect(hedefGuncelle(eski, dizin)).toEqual({ ...eski, mIndeks: 2 });
    expect(hedefGuncelle({ ...eski, mahalle: 'Olmayan' }, dizin)).toBeNull();
    expect(hedefGuncelle({ tur: 'ilce', ilceKod: 'izmir/yok' }, dizin)).toBeNull();
    expect(hedefGuncelle({ tur: 'ilce', ilceKod: 'izmir/konak' }, dizin)).toEqual({ tur: 'ilce', ilceKod: 'izmir/konak' });
    expect(hedefGuncelle({ tur: 'il', ilKod: 'ankara' }, dizin)).toBeNull();
    expect(hedefGuncelle({ tur: 'il', ilKod: 'izmir' }, dizin)).toEqual({ tur: 'il', ilKod: 'izmir' });
    const nokta = { tur: 'nokta', lat: 38.46, lon: 27.196, yaricap: 1000, ad: '' };
    expect(hedefGuncelle(nokta, dizin)).toEqual(nokta);
    expect(hedefGuncelle({ tur: 'baska' }, dizin)).toBeNull();
  });
});

describe('sektör teklif metinleri (Kopyala)', () => {
  const berber = sektor('berber');

  it('A: paket teklifi düz metni', () => {
    const m = paketTeklifiMetni(berber, VARSAYILAN_AYAR);
    expect(m).toContain('Konu: [Firma Adı] – Berber & Erkek Kuaförü Dijital Paket Teklifi');
    expect(m).toContain('Geçerlilik: 15 gün');
    expect(m).toContain('Sayın [Yetkili Adı],');
    expect(m).toContain(berber.giris);
    expect(m).toContain('Başlangıç: 7.900 TL kurulum + 390 TL/ay, 7 iş günü');
    expect(m).toContain('Profesyonel (önerilen): 15.900 TL kurulum + 790 TL/ay, 14 iş günü');
    expect(m).toContain('Premium: 27.900 TL kurulum + 1.590 TL/ay, 21 iş günü');
    expect(m).toContain(`İçerik: ${berber.paketler.profesyonel.join('; ')}`);
    expect(m).toContain('Fiyatlara KDV (%20) dahil değildir.');
    expect(m).toContain(`Ödeme: ${VARSAYILAN_AYAR.teklif.odeme_kosullari}`);
    expect(m).toContain('[Adınız Soyadınız]');
    const ozel = ayarBirlestir(VARSAYILAN_AYAR, { ajans: { ad: 'Örnek Dijital Ajans', yetkili: 'Deniz Yılmaz' }, teklif: { fiyatlara_kdv_dahil: true } });
    const m2 = paketTeklifiMetni(berber, ozel);
    expect(m2).toContain('Fiyatlara KDV dahildir.');
    expect(m2).toContain('Deniz Yılmaz\nÖrnek Dijital Ajans');
  });

  it('B: çözüm odaklı teklif düz metni', () => {
    const m = cozumTeklifiMetni(berber, VARSAYILAN_AYAR);
    const c = [...berber.cozumler].sort((a, b) => (a.oncelik ?? 5) - (b.oncelik ?? 5));
    expect(m).toContain(`Konu: [Firma Adı] için ${c[0].ad} önerisi`);
    expect(m).toContain(`- ${berber.sorunlar[0]}`);
    expect(m).toContain(`1. ${c[0].ad}: ${c[0].aciklama}\n   Faydası: ${c[0].fayda}`);
    const onerilen = paketTablosu(berber, VARSAYILAN_AYAR).find((p) => p.onerilen);
    const roi = roiHesapla(berber, onerilen);
    expect(m).toContain(`aylık ${roi.kazanc_metin}`);
    expect(m).toContain(`Profesyonel paket yaklaşık ${roi.ay} ayda kendini amorti eder.`);
    expect(m).toContain('Önerilen paket: Profesyonel – 15.900 TL kurulum + 790 TL/ay');
    expect(m).toContain(`Başarıyı nasıl ölçeceğiz? ${berber.basari_olcutleri.join(', ')}`);
    expect(m).toContain('(toplam 14 iş günü)');
  });

  it('itirazlar metni her itirazı cevabıyla verir', () => {
    const m = itirazlarMetni();
    for (const [itiraz, cevap] of ITIRAZLAR) expect(m).toContain(`İtiraz: ${itiraz}\nCevap: ${cevap}`);
  });
});
