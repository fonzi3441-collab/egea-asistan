import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import {
  bekleyenOdemeler, eksikPlan, musteriKaydi, musteriListesi, musteriOdemeleri, odemePlani, planFarki, sozlesmeBitisi, sozlesmeDogrula, sozlesmeDurumu, sozlesmeTaslagi, sozlesmeYenile,
  sureAyi, takvimOlaylari,
} from '../src/lib/musteri.js';
import { odemeAl } from '../src/lib/muhasebe.js';

const BUGUN = '2026-12-26';
const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
const SOZLESME = {
  donem: 1, baslangic: '2026-12-26', bitis: '2027-12-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: 'TKL-2026-0007', kapsam: '',
  kurulum: 1000000, taksit: 3, aylik: 79000, odemeGunu: 5, kdv: 'haric', kdvOrani: 20,
};
const musteri = (ek = {}) => ({ ozet: OZET, sozlesme: { ...SOZLESME, ...ek }, dipnot: '', kazanma: BUGUN });
const plan = (ek) => odemePlani('m1', musteri(ek));

describe('sözleşme', () => {
  it('taslak son tekliften dolar; teklif yoksa ayarlardan', () => {
    const teklif = { no: 'TKL-2026-0007', paketAdi: 'Profesyonel', kurulum: 17900, aylik: 890, kdvDahil: false, kdvOrani: 20 };
    expect(sozlesmeTaslagi({ teklif, ayar: VARSAYILAN_AYAR, bugun: BUGUN })).toEqual({
      donem: 1, baslangic: BUGUN, bitis: '2027-12-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: 'TKL-2026-0007', kapsam: '',
      kurulum: 1790000, taksit: 2, aylik: 89000, odemeGunu: 26, kdv: 'haric', kdvOrani: 20,
    });
    const ayar = ayarBirlestir(VARSAYILAN_AYAR, { teklif: { fiyatlara_kdv_dahil: true, kdv_orani: 10 } });
    expect(sozlesmeTaslagi({ teklif: null, ayar, bugun: BUGUN })).toMatchObject({ kurulum: 0, aylik: 0, paketAdi: '', teklifNo: '', kdv: 'dahil', kdvOrani: 10 });
  });

  it('bitiş, başlangıç ve süreden hesaplanır (son gün dahil)', () => {
    expect(sozlesmeBitisi('2026-12-26', 12)).toBe('2027-12-25');
    expect(sozlesmeBitisi('2027-01-31', 1)).toBe('2027-02-27');
    expect(sozlesmeBitisi('2027-01-01', 12)).toBe('2027-12-31');
  });

  it('elle seçilen bitişten süre en yakın aya yuvarlanır (yenileme bu süreyle açılır)', () => {
    expect(sureAyi('2026-12-26', '2027-12-25')).toBe(12);
    expect(sureAyi('2027-01-01', '2027-06-30')).toBe(6);
    expect(sureAyi('2027-01-01', '2027-02-20')).toBe(2);
    expect(sureAyi('2027-01-01', '2027-01-05')).toBe(1);
    expect(sureAyi('2027-01-01', '2026-01-01')).toBe(1);
  });

  it('doğrulama ne yapılacağını söyler', () => {
    expect(sozlesmeDogrula({ ...SOZLESME, paketAdi: ' Profesyonel ', fazla: 1 })).toEqual(SOZLESME);
    const hata = (ek) => () => sozlesmeDogrula({ ...SOZLESME, ...ek });
    expect(hata({ baslangic: '' })).toThrow(/Başlangıç tarihini seçin/);
    expect(hata({ bitis: '2026-12-01' })).toThrow(/Bitiş tarihi başlangıçtan önce olamaz/);
    expect(hata({ kurulum: null })).toThrow(/Kurulum bedelini yazın/);
    expect(hata({ aylik: null })).toThrow(/Aylık bedeli yazın/);
    expect(hata({ taksit: 0 })).toThrow(/Taksit sayısı 1 ile 36/);
    expect(hata({ odemeGunu: 32 })).toThrow(/Ödeme günü 1 ile 31/);
    expect(hata({ bitis: '2040-01-01' })).toThrow(/en fazla 10 yıl/);
  });

  it('durum: girilmedi, başlamadı, sürüyor, bitiyor, bitti', () => {
    const d = (bugun) => sozlesmeDurumu(SOZLESME, bugun);
    expect(sozlesmeDurumu(null, BUGUN)).toMatchObject({ id: 'yok', oran: 0 });
    expect(d('2026-12-20')).toMatchObject({ id: 'baslamadi', metin: '6 gün sonra başlıyor', oran: 0 });
    expect(d('2026-12-26')).toMatchObject({ id: 'suruyor', metin: '12 ay kaldı' });
    expect(d('2027-06-26')).toMatchObject({ id: 'suruyor', metin: '6 ay kaldı' });
    expect(d('2027-06-26').oran).toBeCloseTo(0.5, 1);
    expect(d('2027-12-01')).toMatchObject({ id: 'bitiyor', metin: '25 gün kaldı' });
    expect(d('2027-12-25')).toMatchObject({ id: 'bitiyor', metin: 'bugün bitiyor' });
    expect(d('2027-12-28')).toMatchObject({ id: 'bitti', metin: '3 gün önce bitti', oran: 1 });
  });

  it('yenileme bitişin ertesi günü başlar, kurulum istemez, dönem artar', () => {
    expect(sozlesmeYenile(SOZLESME)).toEqual({ ...SOZLESME, donem: 2, baslangic: '2027-12-26', bitis: '2028-12-25', kurulum: 0, taksit: 1 });
  });
});

describe('ödeme planı', () => {
  it('kurulum taksitlere bölünür, kuruş artığı son taksittedir; KDV üstüne eklenir', () => {
    const k = plan().filter((x) => x.kategori === 'kurulum');
    expect(k.map((x) => [x.id, x.vade, x.tutar])).toEqual([
      ['m1_d1_k1', '2026-12-26', 400000], ['m1_d1_k2', '2027-01-26', 400000], ['m1_d1_k3', '2027-02-26', 400000],
    ]);
    expect(k[0]).toMatchObject({
      tur: 'gelir', durum: 'bekliyor', kdvOrani: 20, musteriId: 'm1', musteriAd: 'Makas Erkek Kuaförü', kaynak: 'plan', aciklama: 'Kurulum, 1. taksit',
    });
    const artik = plan({ kurulum: 10000, kdv: 'yok' }).filter((x) => x.kategori === 'kurulum');
    expect(artik.map((x) => x.tutar)).toEqual([3333, 3333, 3334]);
    expect(artik[0].kdvOrani).toBe(0);
    expect(plan({ taksit: 1 }).find((x) => x.kategori === 'kurulum').aciklama).toBe('Kurulum');
  });

  it('aylık bedel sözleşme boyunca ödeme gününde istenir', () => {
    const a = plan().filter((x) => x.kategori === 'aylik');
    expect(a).toHaveLength(12);
    expect(a[0]).toMatchObject({ id: 'm1_d1_a1', vade: '2027-01-05', tutar: 94800, aciklama: 'Aylık hizmet, Ocak 2027' });
    expect(a.at(-1)).toMatchObject({ id: 'm1_d1_a12', vade: '2027-12-05' });
    expect(plan({ kdv: 'dahil' }).find((x) => x.kategori === 'aylik')).toMatchObject({ tutar: 79000, kdvOrani: 20 });
    for (const odemeGunu of [1, 25, 26, 31]) expect(plan({ odemeGunu }).filter((x) => x.kategori === 'aylik'), String(odemeGunu)).toHaveLength(12);
  });

  it('ayın 31i olmayan ayda son gün istenir, sonraki ay yine 31', () => {
    const a = plan({ baslangic: '2027-01-31', bitis: '2028-01-30', odemeGunu: 31, kurulum: 0 });
    expect(a.map((x) => x.vade)).toEqual([
      '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30',
      '2027-07-31', '2027-08-31', '2027-09-30', '2027-10-31', '2027-11-30', '2027-12-31',
    ]);
  });

  it('bedel sıfırsa o bölüm için kayıt açılmaz', () => {
    expect(plan({ kurulum: 0, aylik: 0 })).toEqual([]);
    expect(plan({ aylik: 0 }).every((x) => x.kategori === 'kurulum')).toBe(true);
  });
});

describe('planFarki', () => {
  const onek = 'm1_d1_';

  it('ilk kayıtta planın tamamı yazılır; değişmeyen plan yeniden yazılmaz', () => {
    const p = plan();
    expect(planFarki([], p, onek)).toEqual({ yaz: p, sil: [] });
    expect(planFarki(p, plan(), onek)).toEqual({ yaz: [], sil: [] });
  });

  it('sözleşme değişince alınmış ödeme kaybolmaz ve yeniden istenmez', () => {
    const eski = plan();
    const [alinan, kalan] = odemeAl(eski[0], { tutar: 100000, tarih: BUGUN, yontem: 'nakit' }, new Set(eski.map((x) => x.id)));
    const mevcut = [alinan, kalan, ...eski.slice(1)];
    const fark = planFarki(mevcut, plan({ baslangic: '2027-01-01', bitis: '2027-06-30', sureAy: 6, kurulum: 800000, taksit: 2 }), onek);
    expect(fark.yaz.some((x) => x.id === 'm1_d1_k1')).toBe(false);
    expect(fark.yaz.find((x) => x.id === 'm1_d1_k2')).toMatchObject({ tutar: 480000, vade: '2027-02-01' });
    expect(fark.sil).toContain('m1_d1_k3');
    expect(fark.sil).toContain('m1_d1_a12');
    expect(fark.sil).not.toContain(kalan.id);
  });

  it('eski plan verilince yalnız sözleşmede değişen işlenir: ertelenen ödeme ertelenmiş, silinen silinmiş kalır', () => {
    const eski = plan();
    const ertelenen = { ...eski.find((h) => h.id === 'm1_d1_a1'), vade: '2027-01-20', aciklama: 'Ocak, 20\'sinde ödenecek' };
    const mevcut = eski.filter((h) => h.id !== 'm1_d1_a2').map((h) => (h.id === ertelenen.id ? ertelenen : h));
    expect(planFarki(mevcut, plan({ kapsam: 'Logo da var' }), onek, eski)).toEqual({ yaz: [], sil: [] });

    const zam = planFarki(mevcut, plan({ aylik: 100000 }), onek, eski);
    expect(zam.yaz.find((h) => h.id === ertelenen.id)).toEqual({ ...ertelenen, tutar: 120000 });
    expect(zam.yaz.some((h) => h.id === 'm1_d1_a2')).toBe(false);
    expect(zam.sil).toEqual([]);

    const uzun = planFarki(mevcut, plan({ bitis: '2028-01-25' }), onek, eski);
    expect(uzun.yaz.map((h) => h.id)).toEqual(['m1_d1_a13']);
  });

  it('elle girilen kayda ve önceki dönemin borcuna dokunmaz', () => {
    const elle = { ...plan()[0], id: 'elle1', kaynak: 'elle' };
    const yeniDonem = sozlesmeYenile(SOZLESME);
    const p2 = odemePlani('m1', { ...musteri(), sozlesme: yeniDonem });
    const fark = planFarki([...plan(), elle], p2, 'm1_d2_');
    expect(fark.sil).toEqual([]);
    expect(fark.yaz).toHaveLength(12);
  });
});

describe('müşteri kaydı', () => {
  const takip = {
    durum: 'kazanildi', not: 'Logo bekleniyor', ozet: OZET,
    gecmis: [{ durum: 'arandi', zaman: new Date(2026, 11, 1) }, { durum: 'kazanildi', zaman: new Date(2026, 11, 20, 23, 30) }, { durum: 'olumlu', zaman: new Date(2026, 11, 21) }, { durum: 'kazanildi', zaman: new Date(2026, 11, 24, 0, 5) }],
  };

  it('kartı henüz yazılmamış müşteri takipten dolar: özeti, notu ve kazanıldığı gün', () => {
    expect(musteriKaydi({ takip, bugun: BUGUN })).toEqual({ ozet: OZET, sozlesme: null, dipnot: 'Logo bekleniyor', kazanma: '2026-12-24' });
    expect(musteriKaydi({ takip: { ...takip, gecmis: [], not: undefined }, bugun: BUGUN })).toMatchObject({ dipnot: '', kazanma: BUGUN });
  });

  it('yazılmış kart takipten önce gelir; yazan bilgisi kayda karışmaz', () => {
    const m = { ...musteri(), dipnot: 'Peşin ödedi', guncelleyen: 'a@ornek.example', guncelleme: new Date() };
    expect(musteriKaydi({ musteri: m, takip, bugun: BUGUN })).toEqual({ ozet: OZET, sozlesme: SOZLESME, dipnot: 'Peşin ödedi', kazanma: BUGUN });
  });
});

describe('planı eksik müşteri', () => {
  const m = musteri();

  it('sözleşmesi olup bekleyen planı kalmayan müşteride (listeden çıkarılıp geri alınan) eksik ödemeler bulunur', () => {
    const p = plan();
    expect(eksikPlan('m1', m, p)).toBeNull();
    expect(eksikPlan('m1', m, []).yaz).toEqual(p);
    const odenen = { ...p[0], durum: 'odendi', odemeTarihi: BUGUN };
    expect(eksikPlan('m1', m, [odenen]).yaz.map((h) => h.id)).toEqual(p.slice(1).map((h) => h.id));
  });

  it('bir ödemesi bilerek silinen, bütün ödemeleri alınan ya da sözleşmesi olmayan müşteride sorulmaz', () => {
    const p = plan();
    expect(eksikPlan('m1', m, p.slice(1))).toBeNull();
    expect(eksikPlan('m1', m, p.map((h) => ({ ...h, durum: 'odendi', odemeTarihi: BUGUN })))).toBeNull();
    expect(eksikPlan('m1', { ...m, sozlesme: null }, [])).toBeNull();
  });

  it('listeden çıkan müşterinin yalnız bekleyen gelirleri silinir', () => {
    const p = plan();
    const h = [{ ...p[0], durum: 'odendi', odemeTarihi: BUGUN }, p[1], { ...p[2], id: 'gider', tur: 'gider' }, { ...p[3], id: 'baska', musteriId: 'm2' }];
    expect(bekleyenOdemeler(h, 'm1').map((x) => x.id)).toEqual([p[1].id]);
  });
});

describe('müşteri listesi ve toplamlar', () => {
  const p = plan();
  const odenen = { ...p[0], durum: 'odendi', odemeTarihi: BUGUN };

  it('alınan, alınacak, geciken ve sıradaki ödeme', () => {
    const o = musteriOdemeleri([odenen, ...p.slice(1), { ...p[1], id: 'baska', musteriId: 'm2' }, { ...p[1], id: 'g', tur: 'gider' }], 'm1', '2027-01-06');
    expect(o.alinan).toBe(400000);
    expect(o.alinacak).toBe(800000 + 12 * 94800);
    expect(o.geciken).toBe(94800);
    expect(o.siradaki.id).toBe('m1_d1_a1');
    expect(o.liste.map((x) => x.vade)).toEqual([...o.liste.map((x) => x.vade)].sort());
  });

  it('kazanılanlar: kartı olmayan da görünür, gecikeni olan önce gelir, vazgeçilen görünmez', () => {
    const takipler = new Map([
      ['m1', { durum: 'kazanildi', ozet: OZET }],
      ['yeni', { durum: 'kazanildi', ozet: { ...OZET, ad: 'Aybaş Kafe' } }],
      ['vazgecti', { durum: 'olumsuz', ozet: OZET }],
      ['surer', { durum: 'olumlu', ozet: OZET }],
    ]);
    const musteriler = new Map([['m1', musteri()], ['vazgecti', musteri()], ['takipsiz', { ...musteri(), ozet: { ad: 'Zeytin Lokantası' } }]]);
    const l = musteriListesi({ takipler, musteriler, hareketler: p, bugun: '2027-01-06' });
    expect(l.map((x) => x.id)).toEqual(['m1', 'yeni', 'takipsiz']);
    expect(l[0]).toMatchObject({ ozet: OZET, durum: { id: 'suruyor' }, odeme: { geciken: 494800 } });
    expect(l[1]).toMatchObject({ durum: { id: 'yok' }, odeme: { alinacak: 0 } });
  });

  it('takvim olayları: bekleyen ödemeler ve sözleşme bitişi', () => {
    const o = takvimOlaylari('m1', musteri(), [odenen, ...p.slice(1)]);
    expect(o).toHaveLength(p.length - 1 + 1);
    expect(o[0]).toEqual({ kimlik: 'm1_d1_a1', gun: '2027-01-05', baslik: 'Ödeme: Makas Erkek Kuaförü, 948 TL', aciklama: 'Aylık hizmet, Ocak 2027' });
    expect(o.at(-1)).toMatchObject({ kimlik: 'm1_d1_bitis', gun: '2027-12-25', baslik: 'Sözleşme bitiyor: Makas Erkek Kuaförü' });
  });
});
