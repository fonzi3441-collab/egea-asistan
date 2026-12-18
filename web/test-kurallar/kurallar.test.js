import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { TAKIP_DURUMLARI } from '../src/lib/takip.js';
import { FIRESTORE, kurallar, PROJE, SAHIP, UYE, YABANCI } from './ortak.js';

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

  it('sahip ilk girişte kendi belgesini yazar; izinliler e yalnız sahip yazar', async () => {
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

  it('tanımsız yollar herkese kapalı (foo/bar)', async () => {
    for (const db of [kisi(SAHIP), kisi(UYE)]) {
      await assertFails(getDoc(doc(db, 'foo', 'bar')));
      await assertFails(setDoc(doc(db, 'foo', 'bar'), { a: 1 }));
    }
    await assertFails(setDoc(doc(kisi(UYE), 'ayarlar', 'baska'), { ajans: {}, teklif: {}, mesaj: {}, guncelleyen: UYE, guncelleme: serverTimestamp() }));
  });
});
