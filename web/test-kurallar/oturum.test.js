// Firebase deposunu gerçek kurallarla, Auth + Firestore emülatörüne karşı çalıştırır: istemcinin yazdığı her
// belge kurallardan geçmeli, erişim akışı (sahip / üye / izinsiz) doğru durumu bildirmeli.
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, signInWithCredential, signOut } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, initializeFirestore, memoryLocalCache, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { firebaseDeposu } from '../src/depo/firebase.js';
import { AUTH_URL, FIRESTORE, kurallar, PROJE, SAHIP, UYE, YABANCI } from './ortak.js';

let ortam;
const uygulamalar = [];
let sira = 0;

function istemci() {
  const app = initializeApp({ apiKey: 'demo-anahtar', projectId: PROJE, authDomain: '127.0.0.1' }, `istemci-${++sira}`);
  uygulamalar.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, AUTH_URL, { disableWarnings: true });
  const db = initializeFirestore(app, { localCache: memoryLocalCache() });
  connectFirestoreEmulator(db, FIRESTORE.host, FIRESTORE.port);
  return { auth, db, depo: firebaseDeposu({ auth, db }) };
}

const googleIle = (auth, eposta) =>
  signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: `g-${eposta}`, email: eposta, email_verified: true })));

/** oturumDinle'den istenen durum gelene kadar bekler; gelen tüm durumları da döndürür. */
function durumBekle(depo, istenen, sure = 10000) {
  const gelenler = [];
  return new Promise((coz, reddet) => {
    let birak = () => {};
    const zaman = setTimeout(() => {
      birak();
      reddet(new Error(`"${istenen}" gelmedi; gelenler: ${gelenler.map((d) => d.durum).join(', ')}`));
    }, sure);
    birak = depo.oturumDinle((d) => {
      gelenler.push(d);
      if (d.durum === istenen) {
        clearTimeout(zaman);
        queueMicrotask(() => birak());
        coz({ son: d, gelenler });
      }
    });
  });
}

function sonDeger(dinle) {
  let deger;
  let bekleyen = null;
  const birak = dinle((d) => {
    deger = d;
    bekleyen?.();
  });
  return {
    birak,
    bekle: async (kosul, sure = 10000) => {
      const bitis = Date.now() + sure;
      while (!(deger !== undefined && kosul(deger))) {
        if (Date.now() > bitis) throw new Error('beklenen değer gelmedi');
        await new Promise((c) => {
          bekleyen = c;
          setTimeout(c, 100);
        });
      }
      return deger;
    },
  };
}

beforeAll(async () => {
  ortam = await initializeTestEnvironment({ projectId: PROJE, firestore: { rules: kurallar(), ...FIRESTORE } });
});
afterAll(async () => {
  await ortam?.cleanup();
});
beforeEach(async () => {
  await ortam.clearFirestore();
  await fetch(`${AUTH_URL}/emulator/v1/projects/${PROJE}/accounts`, { method: 'DELETE' });
});
afterEach(async () => {
  await Promise.all(uygulamalar.splice(0).map((a) => deleteApp(a)));
});

describe('Firebase deposu: oturum', () => {
  it('girişsiz kullanıcıya giriş ekranı bildirilir', async () => {
    const { depo } = istemci();
    const { son } = await durumBekle(depo, 'giris');
    expect(son).toEqual({ durum: 'giris', kullanici: null, rol: null });
  });

  it('oturum: izinsiz — yabancı hesap çökmeden "izinsiz" durumuna düşer ve çıkış yapabilir', async () => {
    const { auth, depo } = istemci();
    await googleIle(auth, YABANCI);
    const { son, gelenler } = await durumBekle(depo, 'izinsiz');
    expect(son).toMatchObject({ durum: 'izinsiz', kullanici: { eposta: YABANCI }, rol: null });
    expect(gelenler.some((d) => d.durum === 'hazir')).toBe(false);
    await depo.cikisYap();
    await durumBekle(depo, 'giris');
  });

  it('sahip ilk girişte kendi izin belgesini oluşturur', async () => {
    const { auth, depo } = istemci();
    await googleIle(auth, SAHIP);
    const { son } = await durumBekle(depo, 'hazir');
    expect(son).toMatchObject({ durum: 'hazir', rol: 'sahip', kullanici: { eposta: SAHIP } });
    await ortam.withSecurityRulesDisabled(async (c) => {
      const s = await getDoc(doc(c.firestore(), 'izinliler', SAHIP));
      expect(s.data()).toMatchObject({ rol: 'sahip', ekleyen: SAHIP });
    });
  });

  it('sahibin eklediği üye girer; ekipten çıkarılınca izni kalkar', async () => {
    const sahip = istemci();
    await googleIle(sahip.auth, SAHIP);
    await durumBekle(sahip.depo, 'hazir');
    await sahip.depo.uyeEkle('  Uye@Ornek.Example ');
    const ekip = sonDeger((cb) => sahip.depo.ekipDinle(cb));
    expect((await ekip.bekle((e) => e.length === 2)).map((u) => [u.eposta, u.rol])).toEqual([
      [SAHIP, 'sahip'],
      [UYE, 'uye'],
    ]);
    ekip.birak();
    await expect(sahip.depo.uyeEkle('adres-degil')).rejects.toThrow(/Geçerli bir e-posta/);

    const uye = istemci();
    await googleIle(uye.auth, UYE);
    expect((await durumBekle(uye.depo, 'hazir')).son).toMatchObject({ rol: 'uye', kullanici: { eposta: UYE } });

    const izinsiz = durumBekle(uye.depo, 'izinsiz');
    await sahip.depo.uyeSil(UYE);
    await izinsiz;
  });
});

describe('Firebase deposu: veriler kurallardan geçer', () => {
  let a;
  let b;
  beforeEach(async () => {
    await ortam.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'izinliler', UYE), { rol: 'uye', ekleyen: SAHIP, tarih: Timestamp.now() });
    });
    a = istemci();
    b = istemci();
    await googleIle(a.auth, UYE);
    await googleIle(b.auth, SAHIP);
    await Promise.all([durumBekle(a.depo, 'hazir'), durumBekle(b.depo, 'hazir')]);
  });

  it('takip kaydı diğer kullanıcıya Date alanlarıyla ulaşır; geçmiş durum değişince büyür', async () => {
    const izle = sonDeger((cb) => b.depo.takipleriDinle(cb));
    const ozet = { ad: 'Makas', sektor: 'berber', tel: '+905321234567', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };
    await a.depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'arandi', not: 'Yarın ara' }, ozet);
    await a.depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'arandi', not: 'Akşam ara' }, ozet);
    await a.depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'teklif', not: 'Akşam ara' }, ozet);
    const t = (await izle.bekle((m) => m.get('a1b2c3d4e5f6a7b8')?.durum === 'teklif')).get('a1b2c3d4e5f6a7b8');
    izle.birak();
    expect(t).toMatchObject({ durum: 'teklif', not: 'Akşam ara', ozet, guncelleyen: UYE });
    expect(t.guncelleme).toBeInstanceOf(Date);
    expect(t.gecmis.map((g) => [g.durum, g.kim])).toEqual([
      ['arandi', UYE],
      ['teklif', UYE],
    ]);
    expect(t.gecmis[0].zaman).toBeInstanceOf(Date);
    await expect(a.depo.takipKaydet('a1b2c3d4e5f6a7b8', { durum: 'yok-boyle', not: '' }, ozet)).rejects.toThrow(/Geçersiz takip durumu/);
  });

  it('ayarlar kaydedilir ve dinleyiciye gider', async () => {
    const izle = sonDeger((cb) => b.depo.ayarlariDinle(cb));
    expect(await izle.bekle((x) => x === null)).toBeNull();
    await a.depo.ayarlariKaydet({ ajans: { ad: 'Örnek Ajans' }, teklif: { kdv_orani: 20 }, mesaj: {} });
    expect(await izle.bekle((x) => x?.ajans?.ad === 'Örnek Ajans')).toEqual({ ajans: { ad: 'Örnek Ajans' }, teklif: { kdv_orani: 20 }, mesaj: {} });
    izle.birak();
  });

  it('taramalar eklenir ve en yeniden eskiye gelir', async () => {
    for (const n of [1, 2, 3]) {
      await a.depo.taramaEkle({ etiket: `Tarama ${n}`, hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' }, sektorler: ['berber'], ozet: { hedef: n }, paket: 'P' });
    }
    const liste = await b.depo.taramalariGetir(2);
    expect(liste.map((t) => t.etiket)).toEqual(['Tarama 3', 'Tarama 2']);
    expect(liste[0]).toMatchObject({ kim: UYE, hedef: { tur: 'ilce', ilceKod: 'izmir/bornova' } });
    expect(liste[0].zaman).toBeInstanceOf(Date);
  });

  it('teklif numarası iki kullanıcı arasında çakışmadan artar ve teklif kaydedilir', async () => {
    const yil = new Date().getFullYear();
    const numaralar = await Promise.all([a.depo.teklifNumarasiAl(), b.depo.teklifNumarasiAl(), a.depo.teklifNumarasiAl()]);
    expect(numaralar.sort()).toEqual([1, 2, 3].map((n) => `TKL-${yil}-000${n}`));
    await a.depo.teklifKaydet({ no: numaralar[0], isletmeId: 'a1b2c3d4e5f6a7b8', isletme: 'Makas', paket: 'profesyonel', tutar: 19900 });
    await ortam.withSecurityRulesDisabled(async (c) => {
      expect((await getDoc(doc(c.firestore(), 'teklifler', numaralar[0]))).data()).toMatchObject({ isletme: 'Makas', kim: UYE });
    });
  });
});

describe('Firebase deposu: çıkış', () => {
  it('çıkış yapınca giriş ekranına döner', async () => {
    const { auth, depo } = istemci();
    await googleIle(auth, YABANCI);
    await durumBekle(depo, 'izinsiz');
    await signOut(auth);
    await durumBekle(depo, 'giris');
  });
});
