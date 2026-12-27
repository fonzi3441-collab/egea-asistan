import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, increment, serverTimestamp, setDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { basvuruGonder } from '../../site/basvuru.js';
import { TAKIP_DURUMLARI } from '../src/lib/takip.js';
import { FIRESTORE, kurallar, PROJE, SAHIP, UYE, YABANCI, YONETICI } from './ortak.js';

let ortam;
const kisi = (eposta, email_verified = true) => ortam.authenticatedContext(eposta, { email: eposta, email_verified }).firestore();
const ID = 'a1b2c3d4e5f6a7b8';

const takip = (eposta, ek = {}) => ({
  durum: 'arandi',
  not: 'Yarın tekrar ara',
  ozet: { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' },
  guncelleyen: eposta,
  guncelleme: serverTimestamp(),
  gecmis: [{ durum: 'arandi', kim: eposta, zaman: Timestamp.now() }],
  ...ek,
});
const izin = (rol, ekleyen = SAHIP) => ({ rol, ekleyen, tarih: serverTimestamp() });

beforeAll(async () => {
  ortam = await initializeTestEnvironment({ projectId: PROJE, firestore: { rules: kurallar(), ...FIRESTORE } });
});
afterAll(() => ortam?.cleanup());
beforeEach(async () => {
  await ortam.clearFirestore();
  await ortam.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'izinliler', UYE), { rol: 'uye', ekleyen: SAHIP, tarih: Timestamp.now() });
    await setDoc(doc(db, 'izinliler', YONETICI), { rol: 'yonetici', ekleyen: SAHIP, tarih: Timestamp.now() });
    await setDoc(doc(db, 'takip', ID), { ...takip(UYE), guncelleme: Timestamp.now() });
    await setDoc(doc(db, 'ayarlar', 'ajans'), { ajans: { ad: 'Örnek Ajans' }, teklif: {}, mesaj: {}, guncelleyen: UYE, guncelleme: Timestamp.now() });
  });
});

describe('Firestore kuralları', () => {
  it('oturum: izinsiz — yabancı hesap takip okuyamaz/yazamaz ve kendi izin belgesini okuyamaz', async () => {
    const db = kisi(YABANCI);
    await assertFails(getDoc(doc(db, 'takip', ID)));
    await assertFails(setDoc(doc(db, 'takip', 'yeni0000000000000'), takip(YABANCI)));
    await assertFails(getDoc(doc(db, 'izinliler', YABANCI)));
    await assertFails(setDoc(doc(db, 'izinliler', YABANCI), izin('sahip', YABANCI)));
    await assertFails(getDoc(doc(db, 'ayarlar', 'ajans')));
    await assertFails(getDoc(doc(ortam.unauthenticatedContext().firestore(), 'takip', ID)));
  });

  it('e-postası doğrulanmamış sahip reddedilir', async () => {
    const db = kisi(SAHIP, false);
    await assertFails(getDoc(doc(db, 'izinliler', SAHIP)));
    await assertFails(setDoc(doc(db, 'izinliler', SAHIP), izin('sahip', SAHIP)));
    await assertFails(getDoc(doc(db, 'takip', ID)));
  });

  it('sahip ilk girişte kendi belgesini yazar; üye izinliler e yazamaz', async () => {
    const sahip = kisi(SAHIP);
    await assertSucceeds(getDoc(doc(sahip, 'izinliler', SAHIP)));
    await assertSucceeds(setDoc(doc(sahip, 'izinliler', SAHIP), izin('sahip', SAHIP)));
    await assertSucceeds(setDoc(doc(sahip, 'izinliler', 'yeni@ornek.example'), izin('uye')));
    await assertSucceeds(deleteDoc(doc(sahip, 'izinliler', 'yeni@ornek.example')));
    await assertFails(setDoc(doc(sahip, 'izinliler', 'ikinci@ornek.example'), izin('sahip')));
    await assertFails(setDoc(doc(sahip, 'izinliler', 'Buyuk@Ornek.Example'), izin('uye')));
    await assertFails(setDoc(doc(sahip, 'izinliler', 'adres-degil'), izin('uye')));
    await assertFails(setDoc(doc(sahip, 'izinliler', 'fazla@ornek.example'), { ...izin('uye'), yonetici: true }));

    const uye = kisi(UYE);
    await assertSucceeds(getDoc(doc(uye, 'izinliler', UYE)));
    await assertSucceeds(getDoc(doc(uye, 'izinliler', SAHIP)));
    await assertFails(setDoc(doc(uye, 'izinliler', 'baska@ornek.example'), izin('uye', UYE)));
    await assertFails(setDoc(doc(uye, 'izinliler', UYE), izin('sahip', UYE)));
    await assertFails(deleteDoc(doc(uye, 'izinliler', UYE)));
  });

  it('tam yetkili üye ekler, çıkarır, yetki verir; sahibin kaydına dokunamaz, sahiplik dağıtamaz', async () => {
    await assertSucceeds(setDoc(doc(kisi(SAHIP), 'izinliler', SAHIP), izin('sahip', SAHIP)));
    const sahip = kisi(SAHIP);
    await assertSucceeds(setDoc(doc(sahip, 'izinliler', UYE), izin('yonetici')));
    await assertSucceeds(setDoc(doc(sahip, 'izinliler', UYE), izin('uye')));

    const db = kisi(YONETICI);
    await assertSucceeds(getDoc(doc(db, 'takip', ID)));
    await assertSucceeds(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('uye', YONETICI)));
    await assertSucceeds(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('yonetici', YONETICI)));
    await assertSucceeds(deleteDoc(doc(db, 'izinliler', 'yeni@ornek.example')));
    await assertFails(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('sahip', YONETICI)));
    await assertFails(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('patron', YONETICI)));
    await assertFails(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('uye', SAHIP))); // başkası adına
    for (const rol of ['uye', 'yonetici', 'sahip']) await assertFails(setDoc(doc(db, 'izinliler', SAHIP), izin(rol, YONETICI)));
    await assertFails(deleteDoc(doc(db, 'izinliler', SAHIP)));

    // Yetkisi alınınca ekibi düzenleyemez ama uygulamayı kullanır.
    await assertSucceeds(setDoc(doc(sahip, 'izinliler', YONETICI), izin('uye')));
    await assertFails(setDoc(doc(db, 'izinliler', 'yeni@ornek.example'), izin('uye', YONETICI)));
    await assertSucceeds(getDoc(doc(db, 'takip', ID)));
    await assertSucceeds(deleteDoc(doc(sahip, 'izinliler', YONETICI)));
    await assertFails(getDoc(doc(db, 'takip', ID)));
  });

  it('kişisel ayar: herkes yalnız kendisininkini okur ve yazar', async () => {
    const kayit = (ek = {}) => ({ gonderen: UYE, hesaplar: [UYE, 'teklif@ornek.example'], imza: { yetkili: 'Ekin Örnek', unvan: '', telefon: '0533 111 11 11', e_posta: '' }, guncelleme: serverTimestamp(), ...ek });
    const ref = doc(kisi(UYE), 'kullanicilar', UYE);
    await assertSucceeds(getDoc(ref)); // daha yazılmamışken de
    await assertSucceeds(setDoc(ref, kayit()));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(setDoc(ref, { gonderen: '', hesaplar: [], guncelleme: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(kisi(SAHIP), 'kullanicilar', SAHIP), { imza: { yetkili: 'S' }, guncelleme: serverTimestamp() }));
    for (const db of [kisi(SAHIP), kisi(YONETICI), kisi(YABANCI), ortam.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, 'kullanicilar', UYE)));
      await assertFails(setDoc(doc(db, 'kullanicilar', UYE), kayit()));
    }
    await assertFails(setDoc(doc(kisi(YABANCI), 'kullanicilar', YABANCI), kayit())); // ekipte değil
    await assertFails(getDocs(collection(kisi(UYE), 'kullanicilar')));
    const bozuk = [
      { gonderen: 5 }, { gonderen: 'a'.repeat(255) }, { hesaplar: UYE }, { hesaplar: Array.from({ length: 11 }, (_, i) => `h${i}@ornek.example`) },
      { imza: 'Ekin' }, { imza: { yetkili: 'x'.repeat(201) } }, { imza: { yetkili: 'E', fazla: '1' } }, { guncelleme: Timestamp.fromDate(new Date(2020, 0, 1)) }, { rol: 'sahip' },
    ];
    for (const ek of bozuk) await assertFails(setDoc(ref, kayit(ek)));
  });

  it('büyük harfli e-postayla gelen sahip de sahip sayılır', async () => {
    const db = ortam.authenticatedContext('sahip-2', { email: 'Sahip@Ornek.Example', email_verified: true }).firestore();
    await assertSucceeds(setDoc(doc(db, 'izinliler', SAHIP), izin('sahip', SAHIP)));
  });

  it('üye takip, ayar, tarama, teklif okur ve yazar', async () => {
    const db = kisi(UYE);
    await assertSucceeds(getDoc(doc(db, 'takip', ID)));
    await assertSucceeds(setDoc(doc(db, 'takip', ID), takip(UYE, { durum: 'gorusuldu' })));
    await assertSucceeds(deleteDoc(doc(db, 'takip', ID)));
    await assertSucceeds(getDoc(doc(db, 'ayarlar', 'ajans')));
    await assertSucceeds(
      setDoc(doc(db, 'ayarlar', 'ajans'), { ajans: { ad: 'Yeni Ajans' }, teklif: { kdv_orani: 20 }, mesaj: {}, guncelleyen: UYE, guncelleme: serverTimestamp() }),
    );
    await assertSucceeds(
      addDoc(collection(db, 'taramalar'), {
        etiket: 'Kazımdirik — Bornova, İzmir',
        hedef: { tur: 'mahalle', ilceKod: 'izmir/bornova', mIndeks: 3 },
        sektorler: ['berber'],
        ozet: { hedef: 12, webYok: 9 },
        paket: '2026-12-16.0-abc123',
        kim: UYE,
        zaman: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      setDoc(doc(db, 'teklifler', 'TKL-2026-0001'), { no: 'TKL-2026-0001', isletmeId: ID, isletme: 'Makas', paket: 'profesyonel', kim: UYE, zaman: serverTimestamp() }),
    );
  });

  it('takip doğrulaması: geçersiz durum, uzun not, bilinmeyen alan ve başkası adına yazma reddedilir', async () => {
    const db = kisi(UYE);
    const ref = doc(db, 'takip', ID);
    await assertFails(setDoc(ref, takip(UYE, { durum: 'bilinmeyen' })));
    await assertFails(setDoc(ref, takip(UYE, { not: 'a'.repeat(2001) })));
    await assertSucceeds(setDoc(ref, takip(UYE, { not: 'a'.repeat(2000) })));
    await assertFails(setDoc(ref, takip(UYE, { fazla: 1 })));
    await assertFails(setDoc(ref, takip(UYE, { guncelleyen: SAHIP })));
    await assertFails(setDoc(ref, takip(UYE, { guncelleme: Timestamp.fromDate(new Date(2020, 0, 1)) })));
    await assertFails(setDoc(ref, takip(UYE, { gecmis: Array.from({ length: 21 }, () => ({ durum: 'yeni', kim: UYE, zaman: Timestamp.now() })) })));
    await assertFails(setDoc(ref, takip(UYE, { ozet: { ad: 'x'.repeat(201) } })));
    await assertFails(setDoc(doc(db, 'takip', 'x'.repeat(65)), takip(UYE)));
  });

  it('uygulamadaki tüm takip durumları kurallarca kabul edilir', async () => {
    const db = kisi(UYE);
    for (const d of TAKIP_DURUMLARI) await assertSucceeds(setDoc(doc(db, 'takip', ID), takip(UYE, { durum: d.id })));
  });

  it('teklif sayacı aynı yıl içinde geri gitmez, yeni yıl 1 den başlayabilir', async () => {
    const ref = doc(kisi(UYE), 'sayaclar', 'teklif');
    await assertFails(setDoc(ref, { yil: 2026, son: 0 }));
    await assertSucceeds(setDoc(ref, { yil: 2026, son: 1 }));
    await assertSucceeds(setDoc(ref, { yil: 2026, son: 2 }));
    await assertFails(setDoc(ref, { yil: 2026, son: 1 }));
    await assertFails(setDoc(ref, { yil: 2026, son: 3, fazla: true }));
    await assertFails(setDoc(ref, { yil: 2026, son: '3' }));
    await assertSucceeds(setDoc(ref, { yil: 2027, son: 1 }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(kisi(YABANCI), 'sayaclar', 'teklif'), { yil: 2027, son: 2 }));
  });

  it('ayarlar: gönderen adresi yazılabilir, eski biçim de geçerlidir, bilinmeyen bölüm reddedilir', async () => {
    const ref = doc(kisi(UYE), 'ayarlar', 'ajans');
    const ayar = (ek) => ({ ajans: { ad: 'A' }, teklif: {}, mesaj: {}, guncelleyen: UYE, guncelleme: serverTimestamp(), ...ek });
    await assertSucceeds(setDoc(ref, ayar({})));
    await assertSucceeds(setDoc(ref, ayar({ gonderim: { eposta: 'ajans@ornek.example' } })));
    await assertFails(setDoc(ref, ayar({ gonderim: 'ajans@ornek.example' })));
    await assertFails(setDoc(ref, ayar({ baska: {} })));
  });

  it('takip özetinde e-posta bulunabilir', async () => {
    const ref = doc(kisi(UYE), 'takip', ID);
    await assertSucceeds(setDoc(ref, takip(UYE, { ozet: { ad: 'Makas', eposta: 'makas@ornek.example' } })));
    await assertFails(setDoc(ref, takip(UYE, { ozet: { ad: 'Makas', eposta: 'x'.repeat(201) } })));
  });

  const sozlesme = (ek = {}) => ({
    donem: 1, baslangic: '2026-12-26', bitis: '2027-12-25', sureAy: 12, paketAdi: 'Profesyonel', teklifNo: 'TKL-2026-0001', kapsam: 'Site ve randevu',
    kurulum: 1790000, taksit: 2, aylik: 89000, odemeGunu: 31, kdv: 'haric', kdvOrani: 20, ...ek,
  });
  const musteri = (eposta, ek = {}) => ({
    ozet: { ad: 'Makas', tel: '+905321234567', eposta: 'makas@ornek.example' }, sozlesme: sozlesme(), dipnot: 'Logo bekleniyor', kazanma: '2026-12-26',
    guncelleyen: eposta, guncelleme: serverTimestamp(), ...ek,
  });
  const hareket = (eposta, ek = {}) => ({
    tur: 'gelir', durum: 'bekliyor', tutar: 106800, vade: '2027-01-31', odemeTarihi: '', yontem: '', kategori: 'aylik', aciklama: 'Aylık hizmet', kdvOrani: 20,
    musteriId: ID, musteriAd: 'Makas', kaynak: 'plan', guncelleyen: eposta, guncelleme: serverTimestamp(), ...ek,
  });

  it('müşteri: ekip okur, yazar, siler; yabancı ve girişsiz göremez', async () => {
    const db = kisi(UYE);
    const ref = doc(db, 'musteriler', ID);
    await assertSucceeds(setDoc(ref, musteri(UYE)));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(getDocs(collection(db, 'musteriler')));
    await assertSucceeds(setDoc(ref, musteri(UYE, { sozlesme: null, dipnot: '' })));
    for (const y of [kisi(YABANCI), ortam.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(y, 'musteriler', ID)));
      await assertFails(getDocs(collection(y, 'musteriler')));
      await assertFails(setDoc(doc(y, 'musteriler', ID), musteri(YABANCI)));
      await assertFails(deleteDoc(doc(y, 'musteriler', ID)));
    }
    await assertSucceeds(deleteDoc(ref));
  });

  it('müşteri doğrulaması: bozuk sözleşme, uzun dipnot, başkası adına yazma reddedilir', async () => {
    const ref = doc(kisi(UYE), 'musteriler', ID);
    const bozuk = [
      { sozlesme: sozlesme({ bitis: '2026-01-01' }) }, { sozlesme: sozlesme({ baslangic: '26.12.2026' }) }, { sozlesme: sozlesme({ aylik: 890.5 }) },
      { sozlesme: sozlesme({ kurulum: -1 }) }, { sozlesme: sozlesme({ odemeGunu: 0 }) }, { sozlesme: sozlesme({ taksit: 37 }) }, { sozlesme: sozlesme({ kdv: 'belki' }) },
      { sozlesme: sozlesme({ fazla: 1 }) }, { sozlesme: 'metin' }, { dipnot: 'a'.repeat(4001) }, { kazanma: 'dün' }, { guncelleyen: SAHIP }, { fazla: true },
    ];
    for (const ek of bozuk) await assertFails(setDoc(ref, musteri(UYE, ek)));
    const { bitis, ...eksik } = sozlesme();
    await assertFails(setDoc(ref, musteri(UYE, { sozlesme: eksik })));
  });

  it('hareket: ekip yazar, bozuk tutar ve tarih reddedilir, yabancı göremez', async () => {
    const db = kisi(UYE);
    const ref = doc(db, 'hareketler', `${ID}_d1_a1`);
    await assertSucceeds(setDoc(ref, hareket(UYE)));
    await assertSucceeds(setDoc(ref, hareket(UYE, { durum: 'odendi', odemeTarihi: '2027-01-30', yontem: 'havale' })));
    await assertSucceeds(setDoc(doc(db, 'hareketler', 'gider1'), hareket(UYE, { tur: 'gider', kategori: 'hosting', musteriId: '', musteriAd: '', kaynak: 'elle' })));
    const bozuk = [
      { tutar: 0 }, { tutar: -5 }, { tutar: 10.5 }, { tutar: '100' }, { tutar: 100000000001 }, { vade: '' }, { vade: '31.01.2027' }, { durum: 'odendi' },
      { odemeTarihi: '2027-01-01' }, { durum: 'silindi' }, { tur: 'borc' }, { kdvOrani: 101 }, { aciklama: 'a'.repeat(501) }, { kaynak: 'dis' }, { guncelleyen: SAHIP }, { fazla: 1 },
    ];
    for (const ek of bozuk) await assertFails(setDoc(ref, hareket(UYE, ek)));
    for (const y of [kisi(YABANCI), ortam.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(y, 'hareketler', `${ID}_d1_a1`)));
      await assertFails(getDocs(collection(y, 'hareketler')));
      await assertFails(setDoc(doc(y, 'hareketler', 'x'), hareket(YABANCI)));
      await assertFails(deleteDoc(doc(y, 'hareketler', `${ID}_d1_a1`)));
    }
    await assertSucceeds(getDocs(collection(db, 'hareketler')));
    await assertSucceeds(deleteDoc(ref));
  });

  it('on yıllık sözleşmenin ödeme planı (156 kayıt) tek seferde yazılır', async () => {
    const db = kisi(UYE);
    const toplu = writeBatch(db);
    toplu.set(doc(db, 'musteriler', ID), musteri(UYE));
    for (let n = 1; n <= 156; n++) toplu.set(doc(db, 'hareketler', `${ID}_d1_a${n}`), hareket(UYE));
    await assertSucceeds(toplu.commit());
  });

  it('paylaşılan teklif: linki bilen herkes okur; kimse listeleyemez, dışarıdan yazılamaz, sonradan değiştirilemez', async () => {
    const kimlik = 'AbCdEfGhIjKlMnOpQrStUv';
    const belge = (ek = {}) => ({ no: 'TKL-2026-0001', gecerlilik: '2027-01-10', veri: '{"firma":"Makas"}', olusturma: serverTimestamp(), ...ek });
    const uye = kisi(UYE);
    const disari = ortam.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(doc(uye, 'paylasimlar', kimlik), belge()));
    await assertSucceeds(getDoc(doc(disari, 'paylasimlar', kimlik)));
    await assertSucceeds(getDoc(doc(kisi(YABANCI), 'paylasimlar', kimlik)));
    for (const db of [disari, kisi(YABANCI)]) {
      await assertFails(getDocs(collection(db, 'paylasimlar')));
      await assertFails(setDoc(doc(db, 'paylasimlar', 'x'.repeat(22)), belge()));
      await assertFails(deleteDoc(doc(db, 'paylasimlar', kimlik)));
    }
    await assertFails(setDoc(doc(uye, 'paylasimlar', kimlik), belge({ veri: '{"firma":"Başka"}' })));
    await assertFails(setDoc(doc(uye, 'paylasimlar', 'kisa'), belge()));
    await assertFails(setDoc(doc(uye, 'paylasimlar', 'y'.repeat(22)), belge({ kim: UYE })));
    await assertFails(setDoc(doc(uye, 'paylasimlar', 'y'.repeat(22)), belge({ veri: 'a'.repeat(100001) })));
    await assertSucceeds(deleteDoc(doc(uye, 'paylasimlar', kimlik)));
  });

  describe('web sitesi başvurusu', () => {
    const gunNo = String(Math.floor(Date.now() / 86400000));
    const kimlik = 'elle-abcdefghij0123456789';
    const basvuru = (ek = {}) => ({ ad: 'Ayşe Örnek', isletme: 'Örnek Çiçek', telefon: '0532 000 00 00', sektor: 'cicek_hediye', yer: 'Bornova', not: '', zaman: serverTimestamp(), ...ek });
    const gonder = (db, { id = kimlik, belge = basvuru(), gun = gunNo, sayac = { adet: increment(1), son: id } } = {}) => {
      const t = writeBatch(db);
      t.set(doc(db, 'basvurular', id), belge);
      if (sayac) t.set(doc(db, 'basvuruGunleri', gun), sayac, { merge: true });
      return t.commit();
    };
    const disari = () => ortam.unauthenticatedContext().firestore();

    it('girişsiz ziyaretçi gönderir ama hiçbir başvuruyu okuyamaz, değiştiremez, silemez', async () => {
      const db = disari();
      await assertSucceeds(gonder(db));
      await assertSucceeds(gonder(db, { id: 'elle-ikincibasvuru1234567' }));
      await assertFails(gonder(db)); // aynı kimlik ikinci kez yazılamaz
      await assertFails(getDoc(doc(db, 'basvurular', kimlik)));
      await assertFails(getDocs(collection(kisi(YABANCI), 'basvurular')));
      await assertFails(deleteDoc(doc(db, 'basvurular', kimlik)));
      await assertFails(getDoc(doc(db, 'basvuruGunleri', gunNo)));
    });

    it('eksik, fazla ya da uzun alan ve sayaçsız istek reddedilir', async () => {
      const db = disari();
      await assertFails(gonder(db, { sayac: null }));
      await assertFails(gonder(db, { sayac: { adet: 5, son: kimlik } }));
      await assertFails(gonder(db, { sayac: { adet: increment(1), son: 'elle-baska0123456789abc' } }));
      await assertFails(gonder(db, { gun: '1' }));
      await assertFails(gonder(db, { id: 'kotu' }));
      for (const ek of [{ fazla: 1 }, { ad: '' }, { telefon: '' }, { isletme: 'a'.repeat(121) }, { not: 'a'.repeat(1001) }, { zaman: Timestamp.fromMillis(0) }]) {
        await assertFails(gonder(db, { belge: basvuru(ek) }));
      }
      await assertFails(setDoc(doc(db, 'basvuruGunleri', gunNo), { adet: 1, son: kimlik })); // başvurusuz sayaç
    });

    it('sitedeki formun gönderdiği istek kabul edilir', async () => {
      const deger = { ad: 'Ayşe', isletme: 'Örnek Çiçek', telefon: '0532 000 00 00', sektor: 'cicek_hediye', yer: '', not: '' };
      const getir = async (adres, secenek) => (adres.startsWith('/__/') ? new Response(JSON.stringify({ projectId: PROJE, apiKey: 'x' })) : fetch(adres, secenek));
      await basvuruGonder(deger, { getir, sunucu: `http://${FIRESTORE.host}:${FIRESTORE.port}` });
      const s = await getDocs(collection(kisi(UYE), 'basvurular'));
      expect(s.docs.map((d) => d.data().isletme)).toEqual(['Örnek Çiçek']);
    });

    it('günde 200 başvurudan sonrası kapanır', async () => {
      await ortam.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'basvuruGunleri', gunNo), { adet: 199, son: 'x' }));
      await assertSucceeds(gonder(disari()));
      await assertFails(gonder(disari(), { id: 'elle-fazlabasvuru12345678' }));
    });

    it('ekip okur ve siler, değiştiremez', async () => {
      await gonder(disari());
      const uye = kisi(UYE);
      await assertSucceeds(getDocs(collection(uye, 'basvurular')));
      await assertFails(setDoc(doc(uye, 'basvurular', kimlik), basvuru({ ad: 'Başka' })));
      await assertSucceeds(deleteDoc(doc(uye, 'basvurular', kimlik)));
    });
  });

  it('tanımsız yollar herkese kapalı (foo/bar)', async () => {
    for (const db of [kisi(SAHIP), kisi(UYE)]) {
      await assertFails(getDoc(doc(db, 'foo', 'bar')));
      await assertFails(setDoc(doc(db, 'foo', 'bar'), { a: 1 }));
    }
    await assertFails(setDoc(doc(kisi(UYE), 'ayarlar', 'baska'), { ajans: {}, teklif: {}, mesaj: {}, guncelleyen: UYE, guncelleme: serverTimestamp() }));
  });
});
