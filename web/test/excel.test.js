// Excel çıktısı (ExcelJS): dört sayfa. Üretilen dosya ExcelJS ile geri okunup içerik denetlenir.
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { excelDosyaAdi, excelDosyasi, VERI_ATFI, YASAL_NOT } from '../src/lib/excel.js';
import { paketTablosu } from '../src/lib/fiyat.js';
import { guzelAd } from '../src/lib/metin.js';
import { sektor } from '../src/lib/sektor.js';
import { alanAdi } from '../src/lib/site.js';
import { ozetle } from '../src/lib/tarama.js';
import { telefonlar, tercihEdilen } from '../src/lib/telefon.js';
import parite from './parite.json';

const AYAR = ayarBirlestir(VARSAYILAN_AYAR, { ajans: { ad: 'Örnek Dijital Ajans', yetkili: 'Deniz Yılmaz' } });

const SITESIZ = [
  '#', 'Öncelik', 'Puan', 'Firma Adı', 'Sektör', 'Telefon', 'WhatsApp', 'E-posta', 'Dijital Varlık', 'Instagram',
  'Facebook', 'Diğer Bağlantılar', 'Adres', 'Mahalle', 'İlçe', 'İl', 'Harita', 'Önerilen Çözümler (öncelik sırasıyla)',
  'Önerilen Paket', 'Hazır İlk Mesaj', 'Takip Durumu', 'Takip Notu',
];
const SITELI = [...SITESIZ.slice(0, 5), 'Web Sitesi', 'Site Durumu', 'Tespit Edilen Sorunlar', ...SITESIZ.slice(5)];

function sonucYap(kayitlar = parite.kayitlar.map((x) => x.kayit)) {
  const sirali = [...kayitlar].sort((a, b) => b.p - a.p);
  const haric = [
    { id: 'h1', ad: 'Migros', s: 'market_gida', k: 'supermarket', lat: 38.4612, lon: 27.203, m: 0, h: 'Zincir / marka şubesi (migros)', ilce: 'Bornova', il: 'İzmir', kod: 'izmir/bornova', mahalle: 'Kazımdirik' },
    { id: 'h2', ad: 'Bornova Belediyesi', s: 'diger', k: 'town hall', lat: 38.46, lon: 27.21, m: 0, h: 'Kamu kurumu', ilce: 'Bornova', il: 'İzmir', kod: 'izmir/bornova', mahalle: 'Kazımdirik' },
  ];
  return {
    etiket: 'Kazımdirik — Bornova, İzmir',
    hedef: { tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 0, mahalle: 'Kazımdirik' },
    kayitlar: sirali,
    haric,
    ozet: ozetle(sirali, haric.length),
    paket: '2026-12-16.0-abc123',
    veriTarihi: '2026-12-17T00:00:00Z',
    tarih: '2026-12-18T10:00:00Z',
    sektorler: [],
  };
}

async function ac(blob) {
  expect(blob).toBeInstanceOf(Blob);
  expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

const baslik = (ws) => Array.from(ws.getRow(1).values).slice(1);
function hucre(ws, satir, ad) {
  const n = baslik(ws).indexOf(ad);
  if (n < 0) throw new Error(`Sütun yok: ${ad}`);
  return ws.getRow(satir).getCell(n + 1);
}
const aSutunu = (ws) => {
  const degerler = [];
  ws.eachRow((r) => degerler.push(r.getCell(1).text));
  return degerler;
};

describe('excelDosyasi', () => {
  it('dört sayfa sırayla: Sitesi Yok, Sitesi Var, Hariç, Sektör Özeti', async () => {
    const wb = await ac(await excelDosyasi(sonucYap(), AYAR));
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Sitesi Yok', 'Sitesi Var', 'Hariç', 'Sektör Özeti']);
  });

  it('"Sitesi Yok" satır sayısı = webYok, "Sitesi Var" = webVar; başlık satırı Türkçe sütun adlarıyla', async () => {
    const s = sonucYap();
    const wb = await ac(await excelDosyasi(s, AYAR));
    const yok = wb.getWorksheet('Sitesi Yok');
    expect(yok.actualRowCount).toBe(1 + s.ozet.webYok);
    expect(baslik(yok)).toEqual(SITESIZ);
    const varr = wb.getWorksheet('Sitesi Var');
    expect(varr.actualRowCount).toBe(1 + s.ozet.webVar);
    expect(baslik(varr)).toEqual(SITELI);
    expect(yok.views[0]).toMatchObject({ state: 'frozen', xSplit: 4, ySplit: 1 });
    expect(yok.autoFilter).toBeTruthy();
  });

  it('satırlar puan sırasıyla; firma adı, öncelik, telefon; WhatsApp linki yalnız cep telefonunda', async () => {
    const s = sonucYap();
    const ws = (await ac(await excelDosyasi(s, AYAR))).getWorksheet('Sitesi Yok');
    const siteziler = s.kayitlar.filter((k) => !k.w);
    siteziler.forEach((k, n) => {
      const satir = n + 2;
      expect(hucre(ws, satir, '#').value).toBe(n + 1);
      expect(hucre(ws, satir, 'Puan').value).toBe(k.p);
      expect(hucre(ws, satir, 'Öncelik').value).toBe(k.p >= 70 ? 'Sıcak' : k.p >= 50 ? 'Ilık' : 'Soğuk');
      expect(hucre(ws, satir, 'Firma Adı').value).toBe(guzelAd(k.ad));
      expect(hucre(ws, satir, 'Sektör').value).toBe(sektor(k.s).ad);
      const tel = tercihEdilen(telefonlar(k));
      expect(hucre(ws, satir, 'Telefon').text).toBe(tel ? tel.gorunen : '');
      const wa = hucre(ws, satir, 'WhatsApp');
      if (tel?.mobil) {
        expect(wa.text).toBe('Mesaj gönder');
        expect(wa.hyperlink.startsWith(`https://wa.me/${tel.e164.slice(1)}?text=`)).toBe(true);
      } else {
        expect(wa.text).toBe('');
      }
      expect(hucre(ws, satir, 'Harita').hyperlink).toBe(`https://www.google.com/maps/search/?api=1&query=${k.lat},${k.lon}`);
      expect(hucre(ws, satir, 'Hazır İlk Mesaj').text).toContain('Örnek Dijital Ajans');
    });
  });

  it('önerilen çözümler numaralı, önerilen paket fiyatlı; e-posta mailto bağlantısı', async () => {
    const s = sonucYap();
    const ws = (await ac(await excelDosyasi(s, AYAR))).getWorksheet('Sitesi Yok');
    const n = s.kayitlar.filter((k) => !k.w).findIndex((k) => k.e?.length) + 2;
    const k = s.kayitlar.filter((x) => !x.w)[n - 2];
    expect(hucre(ws, n, 'E-posta').text).toBe(k.e[0]);
    expect(hucre(ws, n, 'E-posta').hyperlink).toBe(`mailto:${k.e[0]}`);
    expect(hucre(ws, n, 'Önerilen Çözümler (öncelik sırasıyla)').text).toMatch(/^1\) .+\n2\) .+\n3\) .+$/);
    const pro = paketTablosu(sektor(k.s), AYAR).find((p) => p.onerilen);
    expect(hucre(ws, n, 'Önerilen Paket').text).toBe(`${pro.ad}: ${pro.kurulum_metin} + ${pro.aylik_metin}/ay`);
  });

  it('takip durumu ve notu ekip kayıtlarından gelir', async () => {
    const s = sonucYap();
    const ilk = s.kayitlar.find((k) => !k.w);
    const takipler = new Map([[ilk.id, { durum: 'gorusuldu', not: 'Salı tekrar aranacak' }]]);
    const ws = (await ac(await excelDosyasi(s, AYAR, { takipler }))).getWorksheet('Sitesi Yok');
    expect(hucre(ws, 2, 'Takip Durumu').text).toBe('Görüşüldü');
    expect(hucre(ws, 2, 'Takip Notu').text).toBe('Salı tekrar aranacak');
    expect(hucre(ws, 3, 'Takip Durumu').text).toBe('');
  });

  it('Sitesi Var: alan adı bağlantısı, site durumu ve tespit edilen sorunlar; HTTPS yoklaması sonucu yazılır', async () => {
    const kayitlar = parite.kayitlar.map((x) => x.kayit).map((k) => (k.wt === 'kendi' ? { ...k, site: 'acilmadi' } : k));
    const s = sonucYap(kayitlar);
    const ws = (await ac(await excelDosyasi(s, AYAR))).getWorksheet('Sitesi Var');
    const siteli = s.kayitlar.filter((k) => k.w);
    siteli.forEach((k, i) => {
      const satir = i + 2;
      expect(hucre(ws, satir, 'Web Sitesi').text).toBe(alanAdi(k.w));
      expect(hucre(ws, satir, 'Web Sitesi').hyperlink).toBe(k.w);
      if (k.wt === 'ucretsiz') {
        expect(hucre(ws, satir, 'Site Durumu').text).toBe('Kontrol edilmedi');
        expect(hucre(ws, satir, 'Tespit Edilen Sorunlar').text).toMatch(/^• Ücretsiz alt alan adı/);
      } else {
        expect(hucre(ws, satir, 'Site Durumu').text).toBe('Güvenli bağlantıyla (https) açılmadı');
      }
    });
  });

  it('Hariç sayfası: ad, neden, tahmini sektör, kategori, mahalle ve harita', async () => {
    const s = sonucYap();
    const ws = (await ac(await excelDosyasi(s, AYAR))).getWorksheet('Hariç');
    expect(baslik(ws)).toEqual(['Firma Adı', 'Neden listede değil?', 'Tahmini Sektör', 'Kategori', 'Mahalle', 'İlçe', 'Harita']);
    expect(ws.actualRowCount).toBe(1 + s.haric.length);
    expect(hucre(ws, 2, 'Firma Adı').text).toBe('Migros');
    expect(hucre(ws, 2, 'Neden listede değil?').text).toBe('Zincir / marka şubesi (migros)');
    expect(hucre(ws, 2, 'Tahmini Sektör').text).toBe(sektor('market_gida').ad);
    expect(hucre(ws, 3, 'Kategori').text).toBe('town hall');
  });

  it('Sektör Özeti: bölge, tarihler, genel sayılar, sektör tablosu (çoktan aza), yasal not ve veri atfı', async () => {
    const s = sonucYap();
    const ws = (await ac(await excelDosyasi(s, AYAR))).getWorksheet('Sektör Özeti');
    const a = aSutunu(ws);
    expect(a[0]).toBe('İşletme Radarı – Kazımdirik — Bornova, İzmir');
    const deger = (etiket) => {
      let bulunan;
      ws.eachRow((r) => {
        if (r.getCell(1).text === etiket) bulunan = r.getCell(2).value;
      });
      return bulunan;
    };
    expect(deger('Hedef işletme')).toBe(s.ozet.hedef);
    expect(deger('Sitesi yok')).toBe(s.ozet.webYok);
    expect(deger('Sitesi var')).toBe(s.ozet.webVar);
    expect(deger('Hariç tutulan')).toBe(2);
    expect(String(deger('Tarama tarihi'))).toContain('18.12.2026');

    const sayilar = new Map();
    for (const k of s.kayitlar) sayilar.set(k.s, (sayilar.get(k.s) || 0) + 1);
    let tablo = 0;
    ws.eachRow((r, n) => {
      if (r.getCell(1).text === 'Sektör' && r.getCell(2).text === 'Toplam') tablo = n;
    });
    expect(tablo).toBeGreaterThan(0);
    expect(Array.from(ws.getRow(tablo).values).slice(1)).toEqual(['Sektör', 'Toplam', 'Sitesi Yok', 'Sitesi Var', 'Sıcak', 'Önerilen paket', 'İlk önerilecek çözümler']);
    const satirlar = [];
    for (let n = tablo + 1; ws.getRow(n).getCell(2).type === ExcelJS.ValueType.Number; n++) satirlar.push(ws.getRow(n));
    expect(satirlar.length).toBe(sayilar.size);
    const toplamlar = satirlar.map((r) => r.getCell(2).value);
    expect(toplamlar).toEqual([...toplamlar].sort((x, y) => y - x));
    for (const r of satirlar) {
      const id = [...sayilar.keys()].find((x) => sektor(x).ad === r.getCell(1).text);
      expect(r.getCell(2).value).toBe(sayilar.get(id));
    }
    expect(a).toContain(YASAL_NOT);
    expect(a.some((x) => x.includes(VERI_ATFI))).toBe(true);
  });

  it('veri hücreleri formül olarak yazılmaz: "=" ile başlayan ad metin kalır', async () => {
    const k = { ...parite.kayitlar[0].kayit, ad: '=HYPERLINK("https://kotu.example","Tıkla")' };
    const ws = (await ac(await excelDosyasi(sonucYap([k]), AYAR))).getWorksheet('Sitesi Yok');
    const h = hucre(ws, 2, 'Firma Adı');
    expect(h.type).toBe(ExcelJS.ValueType.String);
    expect(h.formula).toBeUndefined();
  });
});

describe('excelDosyaAdi', () => {
  it('bölge adı ve tarama tarihinden', () => {
    expect(excelDosyaAdi(sonucYap())).toBe('isletme-radari-kazimdirik-bornova-izmir-2026-12-18.xlsx');
  });
});
