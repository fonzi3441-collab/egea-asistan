import { beforeEach, describe, expect, it } from 'vitest';
import { depoOlustur } from '../src/depo/index.js';
import { yerelDepo } from '../src/depo/yerel.js';
import { TAKIP_DURUMLARI } from '../src/lib/takip.js';

function bellekDepolama() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };

describe('yerel depo', () => {
  let depolama;
  let zaman;
  let depo;
  beforeEach(() => {
    depolama = bellekDepolama();
    zaman = new Date('2026-12-18T10:00:00Z');
    depo = yerelDepo({ depolama, saat: () => zaman });
  });

  it('giriş istemez: oturum hemen hazır ve sahip', () => {
    const durumlar = [];
    depo.oturumDinle((d) => durumlar.push(d));
    expect(depo.mod).toBe('yerel');
    expect(durumlar).toHaveLength(1);
    expect(durumlar[0]).toMatchObject({ durum: 'hazir', rol: 'sahip', kullanici: { eposta: 'yerel' } });
  });

  it('takip kaydı dinleyiciyi günceller; bırakılan dinleyici çağrılmaz', async () => {
    const goruntuler = [];
    const birak = depo.takipleriDinle((m) => goruntuler.push(m));
    expect(goruntuler).toHaveLength(1);
    expect(goruntuler[0].size).toBe(0);

    await depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'arandi', not: 'Yarın tekrar ara' }, OZET);
    expect(goruntuler).toHaveLength(2);
    const t = goruntuler[1].get('a1b2c3d4e5f6a7b8');
    expect(t).toEqual({
      durum: 'arandi',
      not: 'Yarın tekrar ara',
      ozet: OZET,
      guncelleyen: 'yerel',
      guncelleme: zaman,
      gecmis: [{ durum: 'arandi', kim: 'yerel', zaman }],
    });

    birak();
    await depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'mesaj', not: '' }, OZET);
    expect(goruntuler).toHaveLength(2);
  });

  it('kayıtlar aynı tarayıcıda yeniden açılınca korunur', async () => {
    await depo.takipKaydet('x1', { durum: 'gorusuldu', not: 'Fiyat istedi' }, OZET);
    await depo.ayarlariKaydet({ ajans: { ad: 'Örnek Ajans' } });
    const yeni = yerelDepo({ depolama, saat: () => zaman });
    let takipler;
    let ayar;
    yeni.takipleriDinle((m) => {
      takipler = m;
    });
    yeni.ayarlariDinle((a) => {
      ayar = a;
    });
    expect(takipler.get('x1')).toMatchObject({ durum: 'gorusuldu', not: 'Fiyat istedi', guncelleme: zaman });
    expect(takipler.get('x1').gecmis[0].zaman).toBeInstanceOf(Date);
    expect(ayar).toEqual({ ajans: { ad: 'Örnek Ajans' }, teklif: {}, mesaj: {} });
  });

  it('geçmiş yalnız durum değişince eklenir ve son 20 kayıtla sınırlıdır', async () => {
    let son;
    depo.takipleriDinle((m) => {
      son = m;
    });
    for (let n = 0; n < 25; n++) {
      zaman = new Date(Date.UTC(2026, 11, 18, 10, n));
      await depo.takipKaydet('x', { durum: TAKIP_DURUMLARI[n % TAKIP_DURUMLARI.length].id, not: '' }, OZET);
    }
    zaman = new Date(Date.UTC(2026, 11, 18, 11, 0));
    await depo.takipKaydet('x', { durum: TAKIP_DURUMLARI[24 % TAKIP_DURUMLARI.length].id, not: 'yalnız not' }, OZET);
    const t = son.get('x');
    expect(t.gecmis).toHaveLength(20);
    expect(t.gecmis[0].zaman).toEqual(new Date(Date.UTC(2026, 11, 18, 10, 5)));
    expect(t.gecmis.at(-1).zaman).toEqual(new Date(Date.UTC(2026, 11, 18, 10, 24)));
    expect(t.not).toBe('yalnız not');
    expect(t.guncelleme).toEqual(zaman);
  });

  it('geçersiz durum ve 2000 karakteri aşan not reddedilir', async () => {
    await expect(depo.takipKaydet('x', { durum: 'bilinmeyen', not: '' }, OZET)).rejects.toThrow(/Geçersiz takip durumu/);
    await expect(depo.takipKaydet('x', { durum: 'yeni', not: 'a'.repeat(2001) }, OZET)).rejects.toThrow(/2000/);
    await expect(depo.takipKaydet('x', { durum: 'yeni', not: 'a'.repeat(2000) }, OZET)).resolves.toBeUndefined();
  });

  it('teklif numarası 0001, 0002 diye artar; yıl değişince sıfırlanır', async () => {
    zaman = new Date(2026, 5, 1, 12);
    expect(await depo.teklifNumarasiAl()).toBe('TKL-2026-0001');
    expect(await depo.teklifNumarasiAl()).toBe('TKL-2026-0002');
    zaman = new Date(2027, 0, 2, 9);
    expect(await depo.teklifNumarasiAl()).toBe('TKL-2027-0001');
    expect(await yerelDepo({ depolama, saat: () => zaman }).teklifNumarasiAl()).toBe('TKL-2027-0002');
  });

  it('taramalar en yeniden eskiye ve adet sınırıyla gelir', async () => {
    for (let n = 1; n <= 3; n++) {
      zaman = new Date(Date.UTC(2026, 11, 18, 10, n));
      await depo.taramaEkle({ etiket: `Tarama ${n}`, hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: [], ozet: { hedef: n } });
    }
    const liste = await depo.taramalariGetir(2);
    expect(liste.map((t) => t.etiket)).toEqual(['Tarama 3', 'Tarama 2']);
    expect(liste[0]).toMatchObject({ kim: 'yerel', zaman: new Date(Date.UTC(2026, 11, 18, 10, 3)), hedef: { tur: 'ilce' } });
    expect(liste[0].id).toEqual(expect.any(String));
  });

  it('teklif kaydedilir', async () => {
    await depo.teklifKaydet({ no: 'TKL-2026-0001', isletmeId: 'x', isletme: 'Makas', paket: 'profesyonel' });
    expect(JSON.parse(depolama.getItem('isletme-radari:teklifler'))).toEqual([
      expect.objectContaining({ no: 'TKL-2026-0001', kim: 'yerel', zaman: zaman.toISOString() }),
    ]);
  });

  it('ekip: e-posta küçük harfe çevrilir, geçersiz e-posta reddedilir, üye silinir', async () => {
    let ekip;
    depo.ekipDinle((e) => {
      ekip = e;
    });
    expect(ekip).toEqual([expect.objectContaining({ eposta: 'yerel', rol: 'sahip' })]);
    await depo.uyeEkle('  Satis@Ornek.Example ');
    expect(ekip.map((u) => [u.eposta, u.rol])).toEqual([['yerel', 'sahip'], ['satis@ornek.example', 'uye']]);
    await expect(depo.uyeEkle('adres-degil')).rejects.toThrow(/Geçerli bir e-posta/);
    await depo.uyeSil('satis@ornek.example');
    expect(ekip.map((u) => u.eposta)).toEqual(['yerel']);
  });
});

describe('depoOlustur', () => {
  const html = async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'text/html' }), json: async () => { throw new SyntaxError('html'); } });
  const yok = async () => ({ ok: false, status: 404, headers: new Headers(), json: async () => ({}) });
  const yapilandirma = { apiKey: 'anahtar', projectId: 'demo-proje', appId: '1:2:web:3', authDomain: 'demo-proje.firebaseapp.com' };
  const firebaseVar = async () => ({ ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => yapilandirma });
  const sahteFirebase = async () => ({ firebaseIleKur: (y) => ({ mod: 'firebase', y }) });

  it('Firebase yapılandırması varsa Firebase deposu kurulur', async () => {
    const depo = await depoOlustur({ getir: firebaseVar, ortam: {}, firebaseYukle: sahteFirebase, depolama: bellekDepolama() });
    expect(depo).toEqual({ mod: 'firebase', y: yapilandirma });
  });

  it('geliştirmede yapılandırma yoksa (ya da HTML dönerse) yerel mod', async () => {
    expect((await depoOlustur({ getir: yok, ortam: { DEV: true }, depolama: bellekDepolama() })).mod).toBe('yerel');
    expect((await depoOlustur({ getir: html, ortam: { VITE_YEREL: '1' }, depolama: bellekDepolama() })).mod).toBe('yerel');
  });

  it('üretimde yapılandırma yoksa hata verir, yerel moda düşmez', async () => {
    await expect(depoOlustur({ getir: yok, ortam: { DEV: false }, depolama: bellekDepolama() })).rejects.toThrow('firebase-yapilandirma-yok');
    await expect(depoOlustur({ getir: html, ortam: {}, depolama: bellekDepolama() })).rejects.toThrow('firebase-yapilandirma-yok');
  });

  it('ağ yokken son bilinen yapılandırmayla açılır (çevrimdışı açılış)', async () => {
    const depolama = bellekDepolama();
    await depoOlustur({ getir: firebaseVar, ortam: {}, firebaseYukle: sahteFirebase, depolama });
    const agYok = async () => {
      throw new TypeError('Failed to fetch');
    };
    const depo = await depoOlustur({ getir: agYok, ortam: {}, firebaseYukle: sahteFirebase, depolama });
    expect(depo).toEqual({ mod: 'firebase', y: yapilandirma });
    await expect(depoOlustur({ getir: agYok, ortam: {}, firebaseYukle: sahteFirebase, depolama: bellekDepolama() })).rejects.toThrow('firebase-yapilandirma-yok');
  });
});
