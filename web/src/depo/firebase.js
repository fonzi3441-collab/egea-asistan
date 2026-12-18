// Firebase deposu: Google girişi, erişim denetimi (izinliler), takip/ayar/ekip/tarama/teklif verileri.
// Yazılan her belge firebase/firestore.rules.sablon kurallarına uyar (emülatörde test edilir).
import { initializeApp } from 'firebase/app';
import { getAuth, getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { ekipEpostasi, takipGuncelle, teklifNumarasi } from '../lib/takip.js';

const TAHMINI = { serverTimestamps: 'estimate' }; // sunucu zamanı henüz yazılmadıysa yerel tahmin

const izinHatasi = (h) => h?.code === 'permission-denied';
const tarihe = (v) => (v && typeof v.toDate === 'function' ? v.toDate() : (v ?? null));
const sade = (x) => JSON.parse(JSON.stringify(x ?? {})); // undefined alanlar Firestore'a gitmez
const ayarNesnesi = (d) => ({ ajans: d.ajans ?? {}, teklif: d.teklif ?? {}, mesaj: d.mesaj ?? {} });
const takipNesnesi = (d) => ({
  durum: d.durum,
  not: d.not ?? '',
  ozet: d.ozet ?? {},
  guncelleyen: d.guncelleyen ?? null,
  guncelleme: tarihe(d.guncelleme),
  gecmis: (d.gecmis ?? []).map((g) => ({ durum: g.durum, kim: g.kim, zaman: tarihe(g.zaman) })),
});

function kuruluUygulama() {
  return globalThis.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true;
}

/** Üretim: Hosting'in verdiği yapılandırmayla kurulur. authDomain sayfanın kendi alan adıdır; böylece
 *  Safari ve telefonlarda yönlendirmeli giriş üçüncü taraf çerez engeline takılmaz. */
export function firebaseIleKur(yapilandirma) {
  const app = initializeApp({ ...yapilandirma, authDomain: globalThis.location.host });
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  return firebaseDeposu({ auth, db, yonlendirme: getRedirectResult(auth) });
}

/** auth ve db dışarıdan verilir (testlerde emülatöre bağlı örnekler). yonlendirme: getRedirectResult sözü. */
export function firebaseDeposu({ auth, db, yonlendirme = null }) {
  let girisHatasi = null;
  yonlendirme?.catch((h) => {
    girisHatasi = `Google girişi tamamlanamadı (${h?.code ?? h?.message ?? 'bilinmeyen hata'}).`;
  });
  let sonTakipler = null; // etkin dinleyicinin son görüntüsü: takip geçmişi buna göre uzatılır

  const benim = () => {
    const e = auth.currentUser?.email;
    if (!e) throw new Error('Oturum açık değil.');
    return e.toLowerCase();
  };

  async function oncekiTakip(id) {
    if (sonTakipler) return sonTakipler.get(id) ?? null;
    const s = await getDoc(doc(db, 'takip', id));
    return s.exists() ? takipNesnesi(s.data(TAHMINI)) : null;
  }

  return {
    mod: 'firebase',

    /** cb({durum: "yukleniyor"|"giris"|"izinsiz"|"hazir"|"hata", kullanici, rol, hata?}) */
    oturumDinle(cb) {
      let izinBirak = null;
      const authBirak = onAuthStateChanged(auth, (u) => {
        izinBirak?.();
        izinBirak = null;
        if (!u) {
          cb({ durum: 'giris', kullanici: null, rol: null, ...(girisHatasi ? { hata: girisHatasi } : {}) });
          return;
        }
        const kullanici = { eposta: (u.email ?? '').toLowerCase(), ad: u.displayName || u.email || '', foto: u.photoURL || null };
        const izinsiz = () => cb({ durum: 'izinsiz', kullanici, rol: null });
        const hata = (h) => (izinHatasi(h) ? izinsiz() : cb({ durum: 'hata', kullanici, rol: null, hata: h?.message ?? String(h) }));
        cb({ durum: 'yukleniyor', kullanici, rol: null });
        if (!kullanici.eposta) return izinsiz();

        const ref = doc(db, 'izinliler', kullanici.eposta);
        let olusturuldu = false;
        izinBirak = onSnapshot(
          ref,
          { includeMetadataChanges: true },
          (s) => {
            // "hazir" ancak sunucunun onayladığı (ya da önceden onaylanıp önbellekte duran) belgeyle verilir.
            if (s.metadata.hasPendingWrites) return;
            if (s.exists()) return cb({ durum: 'hazir', kullanici, rol: s.data().rol === 'sahip' ? 'sahip' : 'uye' });
            if (s.metadata.fromCache || olusturuldu) return; // sunucunun kesin yanıtı beklenir
            // Belgesi olmayan birinin okuması yalnız sahipte başarılı olur: sahip ilk girişte kendini yazar.
            olusturuldu = true;
            setDoc(ref, { rol: 'sahip', ekleyen: kullanici.eposta, tarih: serverTimestamp() }).catch(hata);
          },
          hata,
        );
      });
      return () => {
        izinBirak?.();
        authBirak();
      };
    },

    async girisYap() {
      const saglayici = new GoogleAuthProvider();
      saglayici.setCustomParameters({ prompt: 'select_account' });
      if (kuruluUygulama()) return signInWithRedirect(auth, saglayici);
      try {
        await signInWithPopup(auth, saglayici);
      } catch (h) {
        if (h?.code === 'auth/popup-blocked' || h?.code === 'auth/operation-not-supported-in-this-environment') {
          return signInWithRedirect(auth, saglayici);
        }
        if (h?.code === 'auth/popup-closed-by-user' || h?.code === 'auth/cancelled-popup-request') return undefined;
        throw h;
      }
      return undefined;
    },
    cikisYap: () => signOut(auth),

    ekipDinle(cb) {
      return onSnapshot(
        collection(db, 'izinliler'),
        (qs) => {
          const ekip = qs.docs.map((d) => {
            const v = d.data(TAHMINI);
            return { eposta: d.id, rol: v.rol, ekleyen: v.ekleyen ?? null, tarih: tarihe(v.tarih) };
          });
          cb(ekip.sort((a, b) => (b.rol === 'sahip') - (a.rol === 'sahip') || a.eposta.localeCompare(b.eposta)));
        },
        () => cb([]),
      );
    },
    async uyeEkle(eposta) {
      const e = ekipEpostasi(eposta);
      const ben = benim();
      if (e === ben) throw new Error('Kendi hesabınız zaten ekipte.');
      await setDoc(doc(db, 'izinliler', e), { rol: 'uye', ekleyen: ben, tarih: serverTimestamp() });
    },
    async uyeSil(eposta) {
      await deleteDoc(doc(db, 'izinliler', ekipEpostasi(eposta)));
    },

    ayarlariDinle(cb) {
      return onSnapshot(
        doc(db, 'ayarlar', 'ajans'),
        (s) => cb(s.exists() ? ayarNesnesi(s.data()) : null),
        () => cb(null),
      );
    },
    async ayarlariKaydet(ayar) {
      const a = ayarNesnesi(sade(ayar));
      await setDoc(doc(db, 'ayarlar', 'ajans'), { ...a, guncelleyen: benim(), guncelleme: serverTimestamp() });
    },

    takipleriDinle(cb) {
      const birak = onSnapshot(collection(db, 'takip'), (qs) => {
        const m = new Map();
        for (const d of qs.docs) m.set(d.id, takipNesnesi(d.data(TAHMINI)));
        sonTakipler = m;
        cb(m);
      });
      return () => {
        sonTakipler = null;
        birak();
      };
    },
    async takipKaydet(id, deger, ozet) {
      const kim = benim();
      const yeni = takipGuncelle(await oncekiTakip(id), deger, ozet, kim, new Date());
      await setDoc(doc(db, 'takip', id), {
        ...yeni,
        guncelleme: serverTimestamp(),
        gecmis: yeni.gecmis.map((g) => ({ durum: g.durum, kim: g.kim, zaman: Timestamp.fromDate(g.zaman ?? new Date()) })),
      });
    },

    async taramaEkle(t) {
      await addDoc(collection(db, 'taramalar'), {
        etiket: String(t.etiket ?? '').slice(0, 200),
        hedef: sade(t.hedef),
        sektorler: [...(t.sektorler ?? [])],
        ozet: sade(t.ozet),
        paket: String(t.paket ?? ''),
        kim: benim(),
        zaman: serverTimestamp(),
      });
    },
    async taramalariGetir(adet = 20) {
      const qs = await getDocs(query(collection(db, 'taramalar'), orderBy('zaman', 'desc'), limit(adet)));
      return qs.docs.map((d) => {
        const v = d.data(TAHMINI);
        return { ...v, id: d.id, zaman: tarihe(v.zaman) };
      });
    },

    /** Yıl bazlı sıra numarası; aynı anda alan iki kişiye aynı numara verilmez (işlem). İnternet gerekir. */
    async teklifNumarasiAl() {
      const yil = new Date().getFullYear();
      const ref = doc(db, 'sayaclar', 'teklif');
      const son = await runTransaction(db, async (islem) => {
        const s = await islem.get(ref);
        const d = s.exists() ? s.data() : null;
        const sira = d && d.yil === yil ? d.son + 1 : 1;
        islem.set(ref, { yil, son: sira });
        return sira;
      });
      return teklifNumarasi(yil, son);
    },
    async teklifKaydet(teklif) {
      const t = sade(teklif);
      await setDoc(doc(db, 'teklifler', t.no), { ...t, kim: benim(), zaman: serverTimestamp() });
    },
  };
}
