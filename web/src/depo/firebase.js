// Firebase deposu: Google girişi, erişim denetimi (izinliler), takip/ayar/ekip/tarama/teklif verileri.
// Yazılan her belge firebase/firestore.rules.sablon kurallarına uyar (emülatörde test edilir).
import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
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
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { ayarNesnesi } from '../lib/ayarlar.js';
import { basvuruNesnesi } from '../lib/basvuru.js';
import { kisiNesnesi, rolOku } from '../lib/ekip.js';
import { hareketDogrula } from '../lib/muhasebe.js';
import { musteriDogrula } from '../lib/musteri.js';
import { ekipEpostasi, takipGuncelle, teklifNumarasi } from '../lib/takip.js';
import { gmailGonderici } from './gmail.js';

const TAHMINI = { serverTimestamps: 'estimate' }; // sunucu zamanı henüz yazılmadıysa yerel tahmin

const izinHatasi = (h) => h?.code === 'permission-denied';
const tarihe = (v) => (v && typeof v.toDate === 'function' ? v.toDate() : (v ?? null));
const sade = (x) => JSON.parse(JSON.stringify(x ?? {})); // undefined alanlar Firestore'a gitmez
const takipNesnesi = (d) => ({
  durum: d.durum,
  not: d.not ?? '',
  ozet: d.ozet ?? {},
  guncelleyen: d.guncelleyen ?? null,
  guncelleme: tarihe(d.guncelleme),
  gecmis: (d.gecmis ?? []).map((g) => ({ durum: g.durum, kim: g.kim, zaman: tarihe(g.zaman) })),
});

const teklifNesnesi = (d) => ({ ...d, zaman: tarihe(d.zaman), gonderimler: (d.gonderimler ?? []).map((g) => ({ ...g, zaman: tarihe(g.zaman) })) });

const ROL_SIRASI = ['sahip', 'yonetici', 'uye'];
const ekipSirasi = (a, b) => ROL_SIRASI.indexOf(a.rol) - ROL_SIRASI.indexOf(b.rol) || a.eposta.localeCompare(b.eposta);

const GMAIL_IZNI = 'https://www.googleapis.com/auth/gmail.send'; // yalnız gönderme: gelen kutusu okunamaz

/** Teklif gönderilecek Google hesabı için ikinci bir oturum: uygulamadaki girişi değiştirmez, diske yazılmaz.
 *  hazirla() ekran açılınca çağrılır; pencere tıklama anında beklemeden açılsın (engellenmesin) diye. */
function gondericiPenceresi(yapilandirma) {
  let ikinci = null;
  const hazirla = () => {
    ikinci ??= initializeAuth(initializeApp(yapilandirma, 'gonderici'), {
      persistence: inMemoryPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    return ikinci;
  };
  return {
    hazirla: () => void hazirla(),
    async pencereAc(eposta) {
      const auth = hazirla();
      const saglayici = new GoogleAuthProvider();
      saglayici.addScope(GMAIL_IZNI);
      saglayici.setCustomParameters(eposta ? { login_hint: eposta } : { prompt: 'select_account' });
      const sonuc = await signInWithPopup(auth, saglayici);
      const jeton = GoogleAuthProvider.credentialFromResult(sonuc)?.accessToken ?? '';
      signOut(auth).catch(() => {});
      return { eposta: sonuc.user.email ?? '', jeton };
    },
  };
}

function kuruluUygulama() {
  return globalThis.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true;
}

/** Üretim: Hosting'in verdiği yapılandırmayla kurulur. authDomain sayfanın kendi alan adıdır; böylece
 *  Safari ve telefonlarda yönlendirmeli giriş üçüncü taraf çerez engeline takılmaz. */
export function firebaseIleKur(yapilandirma) {
  const y = { ...yapilandirma, authDomain: globalThis.location.host };
  const app = initializeApp(y);
  const auth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const pencere = gondericiPenceresi(y);
  const eposta = { hazirla: pencere.hazirla, ...gmailGonderici({ pencereAc: pencere.pencereAc, projeId: y.projectId }) };
  return firebaseDeposu({ auth, db, yonlendirme: getRedirectResult(auth), eposta });
}

/** auth ve db dışarıdan verilir (testlerde emülatöre bağlı örnekler). yonlendirme: getRedirectResult sözü;
 *  eposta: Gmail göndericisi (gmail.js). */
export function firebaseDeposu({ auth, db, yonlendirme = null, eposta = null }) {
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

  async function takipBelgesi(id, deger, ozet) {
    const yeni = takipGuncelle(await oncekiTakip(id), deger, ozet, benim(), new Date());
    return {
      ...yeni,
      guncelleme: serverTimestamp(),
      gecmis: yeni.gecmis.map((g) => ({ durum: g.durum, kim: g.kim, zaman: Timestamp.fromDate(g.zaman ?? new Date()) })),
    };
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
            if (s.exists()) return cb({ durum: 'hazir', kullanici, rol: rolOku(s.data().rol) });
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
    cikisYap: () => {
      eposta?.unut();
      return signOut(auth);
    },

    ekipDinle(cb) {
      return onSnapshot(
        collection(db, 'izinliler'),
        (qs) => {
          const ekip = qs.docs.map((d) => {
            const v = d.data(TAHMINI);
            return { eposta: d.id, rol: rolOku(v.rol), ekleyen: v.ekleyen ?? null, tarih: tarihe(v.tarih) };
          });
          cb(ekip.sort(ekipSirasi));
        },
        () => cb([]),
      );
    },
    /** Ekler ya da yetkisini değiştirir. rol: 'uye' | 'yonetici'. */
    async uyeKaydet(eposta, rol = 'uye') {
      const e = ekipEpostasi(eposta);
      const ben = benim();
      if (e === ben) throw new Error('Kendi hesabınız zaten ekipte.');
      await setDoc(doc(db, 'izinliler', e), { rol, ekleyen: ben, tarih: serverTimestamp() });
    },
    async uyeSil(eposta) {
      await deleteDoc(doc(db, 'izinliler', ekipEpostasi(eposta)));
    },

    /** Yalnız kendisinin görüp yazdığı kayıt: gönderen hesabı, bağladığı hesaplar, tekliflerdeki adı (lib/ekip.js). */
    kisiDinle(cb) {
      return onSnapshot(
        doc(db, 'kullanicilar', benim()),
        (s) => cb(kisiNesnesi(s.data())),
        () => cb(kisiNesnesi(null)),
      );
    },
    /** Yalnız verilen alanlar yazılır. */
    async kisiKaydet(alanlar) {
      await setDoc(doc(db, 'kullanicilar', benim()), { ...sade(alanlar), guncelleme: serverTimestamp() }, { mergeFields: [...Object.keys(alanlar), 'guncelleme'] });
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
      await setDoc(doc(db, 'takip', id), await takipBelgesi(id, deger, ozet));
    },

    /** Web sitesinden gelen başvurular, son gelen başta. */
    basvurulariDinle(cb) {
      return onSnapshot(
        query(collection(db, 'basvurular'), orderBy('zaman', 'desc'), limit(200)),
        (qs) => cb(qs.docs.map((d) => basvuruNesnesi(d.id, d.data(TAHMINI), tarihe(d.data(TAHMINI).zaman)))),
        () => cb([]),
      );
    },
    async basvuruSil(id) {
      await deleteDoc(doc(db, 'basvurular', id));
    },
    /** Takip kaydı yazılır ve başvuru silinir; ikisi birlikte olur. */
    async basvuruyuTakibeAl(id, deger, ozet) {
      const belge = await takipBelgesi(id, deger, ozet);
      const toplu = writeBatch(db);
      toplu.set(doc(db, 'takip', id), belge);
      toplu.delete(doc(db, 'basvurular', id));
      await toplu.commit();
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
    /** Son gönderilen başta olmak üzere teklifler. */
    teklifleriDinle(cb) {
      return onSnapshot(query(collection(db, 'teklifler'), orderBy('zaman', 'desc'), limit(1000)), (qs) => cb(qs.docs.map((d) => teklifNesnesi(d.data(TAHMINI)))));
    },
    /** gonderen: e-postanın çıktığı hesap (e-postada). */
    async teklifGonderimi(no, { kanal, alici, gonderen }) {
      const kim = benim();
      await updateDoc(doc(db, 'teklifler', no), {
        gonderimler: arrayUnion({ kanal, alici, ...(gonderen ? { gonderen } : {}), kim, zaman: Timestamp.now() }), // dizi içinde sunucu saati yazılamaz
        kim,
        zaman: serverTimestamp(),
      });
    },

    musterileriDinle(cb) {
      return onSnapshot(collection(db, 'musteriler'), (qs) => {
        cb(new Map(qs.docs.map((d) => {
          const v = d.data(TAHMINI);
          return [d.id, { ...v, guncelleme: tarihe(v.guncelleme) }];
        })));
      });
    },
    /** alanlar: kartın yalnız bu bölümleri yazılır (['dipnot'] gibi), başkasının o sırada değiştirdiği bölüm geri
     *  dönmez; kart daha önce yazılmış olmalı. */
    async musteriKaydet(id, musteri, alanlar = null) {
      await setDoc(
        doc(db, 'musteriler', id),
        { ...musteriDogrula(musteri), guncelleyen: benim(), guncelleme: serverTimestamp() },
        alanlar ? { mergeFields: [...alanlar, 'guncelleyen', 'guncelleme'] } : {},
      );
    },
    async musteriSil(id) {
      await deleteDoc(doc(db, 'musteriler', id));
    },

    hareketleriDinle(cb) {
      return onSnapshot(collection(db, 'hareketler'), (qs) => {
        cb(qs.docs.map((d) => {
          const { guncelleyen, guncelleme, ...h } = d.data();
          return { id: d.id, ...h };
        }));
      });
    },
    /** Hepsi birlikte yazılır ya da hiçbiri yazılmaz (ödeme planı yarım kalmaz). */
    async hareketleriYaz({ yaz = [], sil = [] }) {
      if (!yaz.length && !sil.length) return;
      const kim = benim();
      const toplu = writeBatch(db);
      for (const h of yaz) toplu.set(doc(db, 'hareketler', h.id), { ...hareketDogrula(h), guncelleyen: kim, guncelleme: serverTimestamp() });
      for (const id of sil) toplu.delete(doc(db, 'hareketler', id));
      await toplu.commit();
    },

    /** Müşterinin linkten açacağı teklif sayfası; kimliği teklif kaydına da yazılır. Sayfanın belgesinde yazanın adı ya
     *  da e-postası bulunmaz. */
    async paylasimAc(no, id, belge) {
      const toplu = writeBatch(db);
      toplu.set(doc(db, 'paylasimlar', id), { ...belge, olusturma: serverTimestamp() });
      toplu.update(doc(db, 'teklifler', no), { paylasimId: id, kim: benim(), zaman: serverTimestamp() });
      await toplu.commit();
    },
    /** Linki kapatır: müşterinin sayfası silinir, teklif kaydı kalır. */
    async paylasimKapat(no, id) {
      const toplu = writeBatch(db);
      toplu.delete(doc(db, 'paylasimlar', id));
      toplu.update(doc(db, 'teklifler', no), { paylasimId: '', kim: benim(), zaman: serverTimestamp() });
      await toplu.commit();
    },

    eposta,
  };
}
