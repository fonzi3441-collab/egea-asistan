# Teklif gönderme, kazanılan müşteriler ve muhasebe – uygulama planı

> **Uygulama:** superpowers:executing-plans (aynı oturumda, TDD ile). Adımlar `- [ ]` ile izlenir.

**Goal:** Teklifi e-posta ve WhatsApp ile göndermek, olumlu ve kazanılan işletmeleri ayrı alanlarda yürütmek, sözleşme ve
ödemeleri muhasebeyle birlikte takip etmek; arayüzü yeni tasarımla kurmak.

**Architecture:** Hesap ve metin işleri saf fonksiyonlarda (`web/src/lib`), saklama iki depoda (yerel, Firebase), ekranlar
Preact'te. E-posta ikincil bir Firebase Auth örneğinden alınan Google jetonuyla Gmail API'ye gider. Müşterinin gördüğü
sayfa ayrı bir giriş (`teklif.html`) olup Firestore'u REST ile okur.

**Tech Stack:** Preact 11, Vite 8, Firebase 13 (Spark), Firestore, Gmail API, ExcelJS, vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-teklif-gonder-musteri-muhasebe-design.md`

## Global Constraints

- Tutar: kuruş, tam sayı, KDV dahil. Gün: `YYYY-AA-GG` metni; "bugün" kullanıcının yerel günü.
- Python eşliği bozulmaz: `ajans`, `teklif`, `mesaj` ayarlarına anahtar eklenmez; dokunulmamış teklif belgesi aynı metindir.
- Yazılar beklenmez (çevrimdışı kuyruğa girer), hata ekranda söylenir. Yalnız teklif gönderme sunucu onayı bekler.
- Herkese açık belgede iç metin ve yazan e-postası bulunmaz. Repoya gerçek veri, e-posta, anahtar girmez.
- Hareketler `prefers-reduced-motion` ile kapanır. Dokunma hedefi en az 44 px.

## Review Focus

1. Ayın 31'i ödeme günü olan sözleşme: şubatta ayın son günü, sonraki ay yine 31. (T2)
2. Ödemesi alınmış sözleşme değiştirilince alınan para kaybolmaz, ikinci kez istenmez. (T2)
3. Google penceresinde yanlış hesap seçilirse e-posta o hesaptan gitmez. (T4)
4. Gönderim sırasında internet yoksa numara harcanmaz, link paylaşılmaz, ekran takılmaz. (T6)
5. Tutar alanına `1.250`, `1250,50`, `1.250,50 TL` yazılması aynı kurala göre okunur; anlaşılmayan yazı kaydedilmez. (T1)

---

### T1: Para, gün ve takvim

**Files:** Create `web/src/lib/para.js`, `web/src/lib/gun.js`, `web/src/lib/takvim.js`; Test `web/test/para-gun.test.js`.

**Produces**
- `kurusOku(metin): int|null`, `kurusMetni(kurus, birim='TL')`, `kurusGiris(kurus)`, `kdvEkle(net, oran)`,
  `kdvAyir(brut, oran): {net, kdv}`, `KURUS_SINIRI`.
- `gunYaz(Date)`, `gunMi(v)`, `gunEkle(gun, n)`, `ayEkle(gun, n)`, `ayGunu(ay, gunNo)`, `gunFarki(a, b)`, `gunMetni(gun)`,
  `gunKisa(gun)`, `ayAnahtari(gun)`, `ayKaydir(ay, n)`, `ayAdi(ay)`, `ayKisa(ay)`, `sureMetni(bas, bit)`.
- `takvimDosyasi(olaylar, {simdi}): string` (olay: `{kimlik, gun, baslik, aciklama}`).

- [x] Testler: tutar okuma tablosu (`1.250`→125000, `1250,50`→125050, `1.250,50 TL`→125050, `12.5`→1250, `abc`, `-5`, boş→null);
  `ayEkle('2027-01-31',1)` = `2027-02-28`, `ayGunu('2028-02',31)` = `2028-02-29`; süre `12 ay`, `11 ay 20 gün`;
  .ics satır sonu CRLF, 75 bayttan uzun satır katlanır, virgül ve noktalı virgül kaçışlı, `TRIGGER:PT9H`.
- [x] Kırmızı → uygula → yeşil → commit.

### T2: Hareket, sözleşme ve ödeme planı mantığı

**Files:** Create `web/src/lib/muhasebe.js`, `web/src/lib/musteri.js`; Test `web/test/muhasebe.test.js`, `web/test/musteri.test.js`.

**Produces**
- muhasebe: `GELIR_KATEGORILERI`, `GIDER_KATEGORILERI`, `YONTEMLER`, `kategoriAdi`, `yontemAdi`, `hareketDogrula(h)`,
  `hareketDurumu(h, bugun): 'odendi'|'gecikti'|'bugun'|'yakin'|'bekliyor'`, `ayOzeti(hareketler, ay, bugun)`,
  `vadesiGelenler(hareketler, bugun, gun=7)`, `sonAylar(hareketler, ay, n=6)`, `odemeAl(h, {tutar, tarih, yontem})`
  → yazılacak hareketler, `odemeyiGeriAl(h)`, `tekrarla(h, adet, kimlik)`.
- musteri: `sozlesmeTaslagi({teklif, ayar, bugun})`, `sozlesmeBitisi(baslangic, sureAy)`, `sozlesmeDogrula(s)`,
  `sozlesmeDurumu(s, bugun)`, `odemePlani(id, musteri)`, `planFarki(mevcut, plan): {yaz, sil}`,
  `musteriOdemeleri(hareketler, id, bugun): {alinan, alinacak, geciken, siradaki, liste}`, `sozlesmeYenile(s)`,
  `musteriListesi({takipler, musteriler, hareketler, bugun})`.
- Hareket kimliği plan için `<musteriId>_d<donem>_k<n>` ve `_a<n>`; eksik ödemede `<id>_r<n>`.

- [x] Testler: taksit kuruş artığı son taksitte; 31'inde ödeme; KDV hariç/dahil/yok; plan farkı ödenmişe dokunmaz, bekleyen
  plan kaydını günceller, fazlasını siler, elle girilen ve kalan kayıtları korur; kısmi ödeme; geri alma; ay özeti ödeme
  tarihine göre; geciken hesap; sözleşme durumları; yenileme bir sonraki günden başlar ve `donem` artar.
- [x] Kırmızı → uygula → yeşil → commit.

### T3: Teklif uyarlama, gönderim metinleri, paylaşım verisi

**Files:** Create `web/src/lib/teklifForm.js`, `web/src/lib/gonderim.js`, `web/src/lib/eposta.js`, `web/src/lib/paylasim.js`;
Modify `web/src/lib/teklif.js`, `web/src/lib/takip.js` (olumlu, eposta), `web/src/lib/ayarlar.js` (gonderim);
Test `web/test/teklif-form.test.js`, `web/test/gonderim.test.js`, `web/test/paylasim.test.js`.

**Produces**
- `teklifFormu(kayit, ayar, teklif=null)` → `{onerilen, fiyatlar:{<paket>:{kurulum, aylik}}, gecerlilikGun, ozelNot, listeGoster}`;
  `indirimliFiyat(liste, oran)`, `formDegistiMi(a, b)`; `teklifBaglami(kayit, ayar, {no, tarih, bolge, form})`.
- `kanallar(kayit)` → `{epostalar, cepler}`; `kisiselMesaj(kayit, ayar)`; `whatsappMetni({b, mesaj, link, ret})`;
  `teklifEpostasi({b, mesaj, link, ret})` → `{konu, metin, html}`; `waLinki(e164, metin)`; `gmailLinki`, `mailtoLinki`;
  `odemeHatirlatmasi({musteri, hareket, ayar, bugun})`.
- `mimeMesaji({gonderen:{ad,eposta}, alici, konu, metin, html})`, `base64url(metin)`.
- `paylasimKimligi()`, `paylasimLinki(koken, id)`, `paylasimVerisi(b)`, `paylasimCoz(belge)`.

- [x] Testler: formsuz bağlam eskisiyle aynı; indirimde önerilen paket, ROI ve liste fiyatı; HTML kaçışı; konu satırı RFC 2047
  ve 75 karakter sınırı, satır sonu enjeksiyonu reddedilir; paylaşım verisinde `mesaj` / `itiraz` / puan yok; kimlik 22 harf-rakam.
- [x] Kırmızı → uygula → yeşil → commit.

### T4: Depo, Gmail bağlantısı ve Firestore kuralları

**Files:** Create `web/src/depo/gmail.js`; Modify `web/src/depo/firebase.js`, `yerel.js`, `firebase/firestore.rules.sablon`;
Test `web/test/depo-yerel.test.js`, `web/test/gmail.test.js`, `web/test-kurallar/kurallar.test.js`, `oturum.test.js`.

**Produces (iki depoda aynı):** `musterileriDinle(cb: Map)`, `musteriKaydet(id, {ozet, sozlesme, dipnot, kazanma})`, `musteriSil(id)`,
`hareketleriDinle(cb: Array)`, `hareketleriYaz({yaz: [{id, ...}], sil: [id]})`, `teklifleriDinle(cb: Array)`,
`teklifGonderimi(no, {kanal, alici})`, `paylasimKaydet(id, belge)`, `paylasimSil(id)`, `eposta` (yerelde `null`;
Firebase'de `{bagli(): string|null, bagla(eposta?): Promise<string>, gonder({gonderen, alici, konu, metin, html})}`).
- gmail: `gmailGonderici({tokenAl, getir, saat, projeId})`; hatalar `GmailHatasi{kod: 'kapali'|'izin'|'oturum'|'hesap'|'alici'|'sinir'|'ag', mesaj, baglanti?}`.

- [x] Testler: jeton 50 dakika saklanır, 401'de bir kez düşer; yanlış hesap reddedilir; 403 `accessNotConfigured` → etkinleştirme
  linki; kurallar: yabancı müşteri/hareket okuyamaz, girişsiz kişi tek paylaşımı okur ama listeleyemez ve yazamaz, 0 ya da
  kesirli tutar reddedilir, ödenmiş kaydın tarihi zorunlu, 72 kayıtlık plan tek seferde yazılır, eski ayar belgesi kabul edilir.
- [x] Kırmızı → uygula → yeşil → commit.

### T5: Tasarım sistemi ve kabuk

**Files:** Create `web/src/stil/temel.css`, `web/src/stil/ekranlar.css`, `web/src/ui/parcalar.jsx` (`Kase`, `Pencere`, `Acilan`, `Radar`,
`Fis`, `bildir`/`Bildirimler`); Modify `web/src/ui/ortak.jsx` (simgeler), `Uygulama.jsx`, `main.jsx`; Delete `web/src/stil.css`;
Test `web/test/parcalar.test.jsx`, `web/test/ui.test.jsx`.

- Menü: `Tara, Takip, Olumlu, Kazanılan, Muhasebe`; üst şerit: `Sektörler, Ayarlar`. Rozet: geciken + bugün.
- [x] Testler: menü adları ve rozet, pencere Escape ile kapanır, bildirim okunur, kaşe metni erişilebilir.
- [x] Kırmızı → uygula → yeşil → commit.

### T6: Teklif gönderme ekranı ve müşterinin gördüğü sayfa

**Files:** Create `web/src/ui/TeklifBelgesi.jsx`, `web/src/ui/GonderimPaneli.jsx`, `web/src/lib/kayitBul.js`, `web/teklif.html`, `web/src/teklif-sayfasi.jsx`,
`web/src/ui/MusteriTeklifi.jsx`; Modify `TeklifEkrani.jsx`, `teklif.css`, `vite.config.js`, `firebase.json`;
Test `web/test/teklif-gonder.test.jsx`, `web/test/kayit-bul.test.js`, `web/test/musteri-teklifi.test.jsx`, `firebase-json.test.js`.

- [x] Testler: iki kanal varsayılan seçili; indirim belgeye ve kayda yansır; sıra (bağlan → numara → paylaşım → kayıt → e-posta → WhatsApp);
  çevrimdışıyken numara alınmaz; e-posta hatası WhatsApp'ı durdurmaz; pencere engellenirse düğme çıkar; fiyat değişince yeni
  numara, değişmeyince aynı link; olumlu/kazanıldı geri alınmaz; süresi dolmuş ve silinmiş teklif sayfası.
- [x] Kırmızı → uygula → yeşil → commit.

### T7: Takip, Olumlu, Kazanılan, müşteri kartı

**Files:** Create `OlumluEkrani.jsx`, `KazanilanEkrani.jsx`, `MusteriKarti.jsx`, `OdemePenceresi.jsx`; Modify `TakipEkrani.jsx`, `IsletmeKarti.jsx`;
Test `web/test/musteri-ekranlari.test.jsx`.

- [x] Testler: olumlu ve kazanılan Takip'te görünmez; "Kazanıldı" kartı açar; sözleşme kaydı planı yazar; ödeme alınınca kaşe
  ve toplamlar; dipnot; elle müşteri; .ics; hatırlatma linki.
- [x] Kırmızı → uygula → yeşil → commit.

### T8: Muhasebe

**Files:** Create `MuhasebeEkrani.jsx`, `HareketPenceresi.jsx`, `AylikGrafik.jsx`, `web/src/lib/muhasebeExcel.js`; Test `web/test/muhasebe-ekrani.test.jsx`,
`web/test/muhasebe-excel.test.js`. Grafikten önce `dataviz` becerisi okunur.

- [x] Testler: ay değişince fiş ve defter; gelir/gider ekleme, düzenleme, silme, tekrar; süzgeç; Excel sayfaları ve toplamları.
- [x] Kırmızı → uygula → yeşil → commit.

### T9: Mevcut ekranların yeni görünümü

**Files:** Modify `TaraEkrani.jsx`, `SonucEkrani.jsx`, `IsletmeKarti.jsx`, `IsletmeDetay.jsx`, `SektorCozumleri.jsx`, `AyarlarEkrani.jsx`, `GirisEkrani.jsx`,
`HaritaGorunumu.jsx`, stiller.

- [x] Ekran görüntüleriyle denetle: 390 px, 768 px, 1440 px; klavye odağı; azaltılmış hareket; taşma yok.
- [x] Commit.

### T10: Uçtan uca, belge, yayın

**Files:** Modify `web/e2e/uctan-uca.spec.js`, `README.md`.

- [x] e2e (masaüstü + telefon): teklif gönder (WhatsApp penceresi adresi, müşteri sayfasında yeni fiyat), olumlu → kazanıldı →
  sözleşme → ödeme → muhasebe toplamı.
- [x] Bütün testler, derleme, yayın (hosting + kurallar), canlı belge sayılarının değişmediğini denetle.

---

## Uygularken değişenler

Yukarıdaki adlar planlandığı gibi bırakıldı; kodda farklı olanlar:

- **Ayar:** `gonderim` yalnız `{eposta}`; gönderenin adı `ajans.ad`.
- **Paylaşım:** `paylasimBelgesi(b)`, `icerikIzi(b, {gecerlilikGun})`; depoda `paylasimAc(no, id, belge)` ve `paylasimKapat(no, id)`
  (link ile teklif kaydı tek seferde yazılır). Müşteri sayfası Firebase kitaplığını yüklemez: `depo/paylasimOku.js`,
  `depo/yapilandirma.js`.
- **Metinler:** WhatsApp linki `telefon.js` `whatsappLinki(tel, metin)`; `mailtoLinki` `lib/eposta.js` içinde. `formDegistiMi`
  yazılmadı, onun yerine içerik izi karşılaştırılır.
- **Kayıt bulma:** `lib/kayit.js` (`kayitBul`, `kayitOzeti`, `ozetKaydi`, `yeniKimlik`).
- **Müşteri kaydı:** `musteriKaydet(id, musteri, alanlar)`; yalnız değişen bölüm yazılır. Ödeme müşteri kartından da eklenir ve
  düzenlenir. Makbuz ve ödeme penceresi `ui/Odemeler.jsx`, sözleşme `ui/SozlesmeBolumu.jsx`, müşteri formu
  `ui/MusteriFormu.jsx`, takip kartı `ui/GorusmeKarti.jsx`, ortak işler `ui/islemler.js`.
- **Muhasebe:** form mantığı `lib/hareketForm.js`; grafik yazarkasanın ekranında durur, tablo hâli "Tablo" tuşundadır.
- **Ekranlar:** geçiş CSS animasyonudur; listeler `ui/hafiza.jsx` ile bırakıldıkları yerden sürer; gönderme ekranı 1320 pikselden
  itibaren yan yanadır; "Yol tarifi" adres satırında linktir.
