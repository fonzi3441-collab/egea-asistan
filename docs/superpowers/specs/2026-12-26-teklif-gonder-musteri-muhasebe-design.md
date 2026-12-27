# Teklif gönderme, kazanılan müşteriler ve muhasebe (tasarım)

Tarih: 26.12.2026. Durum: kullanıcı soru sorulmadan yapılmasını istedi ("Son dediklerimi yap… bu çalışma
içerisinde yapalım"). Buradaki kararlar uygulayanındır; kullanıcı canlıda görüp düzelttirir.

## 1. Amaç ve neden

Uygulama bugün işletmeyi bulup teklif sayfası hazırlıyor, orada bırakıyor. Kullanıcı satışın kalanını da aynı
yerden yürütmek istiyor: teklif tek düğmeyle gitsin, olumlu dönenler ve kazanılanlar ayrı ayrı görünsün,
kazanılan işin sözleşmesi ve parası takip edilsin.

Kullanıcının istekleri (kendi sözlerinden):

1. "Teklif gönder" deyince işletmenin maili varsa mailden, WhatsApp'ı varsa WhatsApp'tan gitsin.
2. Mail, kullanıcının belirlediği adresten gitsin.
3. Gönderirken fiyatla oynanabilsin.
4. Olumlu olanlar ayrı alanda, kazanılanlar ayrı alanda görünsün.
5. Kazanılanlarda ödeme alındı / alınacak, dipnot; kart açılınca sözleşme başlangıcı, bitişi, süresi; ödeme günleri
   takip edilebilsin.
6. Muhasebe işlemleri bu uygulamanın içinde yapılsın.
7. Arayüz animasyonlu, profesyonel bir tasarımla yeniden kurulsun.

## 2. Hedef olmayanlar ve kaçınılacaklar

- Resmî muhasebe, e-fatura, beyanname yok; ekran bunun ön muhasebe olduğunu söyler.
- Toplu gönderim yok. Her teklif tek işletmeye, elle gider (İYS/KVKK ve spam riski).
- Teklifin müşteri tarafından açılıp açılmadığı izlenmez (herkese açık yazma izni gerekirdi).
- Gönderilmeyen şeye "gönderildi" denmez: WhatsApp için uygulama yalnız mesajı hazırlayıp pencereyi açar, "gönder"e
  kullanıcı basar; kayıtta "WhatsApp açıldı" yazar.
- Müşteriye giden sayfada iç notlar (satış mesajı, itiraz cevapları, puan) ve kullanıcının giriş e-postası bulunmaz.
- Ücretsiz Spark planı korunur; sunucu kodu yok.

## 3. Yaklaşımlar

**E-posta**
- *Gmail API (seçilen):* belirlenen Google hesabı bir kez bağlanır, teklif tarayıcıdan o hesapla gönderilir ve
  hesabın "Gönderilmiş" klasöründe durur. Bedeli: Gmail API projede bir kez açılmalı; Google, doğrulanmamış uygulama
  uyarısı gösterir; izin yaklaşık bir saatte dolar ve yeniden bağlanmak bir tık ister.
- *mailto / Gmail yazma penceresi:* kurulum istemez ama kullanıcı ayrıca "gönder"e basar, biçimli mail gitmez. Yedek
  yol olarak kalır (hesap bağlı değilken, hata olunca ve yerel modda).
- *Cloud Functions + SMTP:* ücretli plan ve şifre saklama ister. Elendi.

**WhatsApp:** `wa.me` dosya ekleyemez. Teklif, tahmin edilemez kimlikli bir sayfada (`/teklif.html#<kimlik>`) durur;
mesajda fiyat özeti ve link gider. Aynı link maildeki düğmede de kullanılır.

**Para kaydı:** ödeme planı ve gelir-gider tek koleksiyonda (`hareketler`) durur. Böylece müşteri kartındaki "alındı"
ile muhasebedeki "tahsil edilen" aynı kayıttır, iki yerde ayrı tutulmaz.

## 4. Veri

Tutarlar kuruş (tam sayı), KDV dahildir. Günler `YYYY-AA-GG` metnidir (saat dilimi kaymaz).

- `takip/{id}`: `ozet` içine `eposta` eklenir. Durumlara `teklif` ile `kazanildi` arasına **`olumlu` (Olumlu)** girer.
- `ayarlar/ajans`: `gonderim: {eposta}` eklenir (eski belgelerde olmayabilir). Gönderenin adı ajansın adıdır.
- `teklifler/{no}`: `form` (oynanan fiyatlar, önerilen paket, not, geçerlilik), `paylasimId`, `gonderimler`
  (kanal, alıcı, kim, zaman) eklenir.
- `paylasimlar/{kimlik}`: `no`, `gecerlilik`, `veri` (belgenin kırpılmış hâli, JSON metni), `olusturma`. Tek belge
  herkese açık okunur, listelenemez; yalnız ekip yazar ve siler.
- `musteriler/{id}`: `ozet`, `sozlesme` (yoksa null), `dipnot` (≤4000), `kazanma`.
  `sozlesme`: `donem`, `baslangic`, `bitis`, `sureAy`, `paketAdi`, `teklifNo`, `kapsam`, `kurulum`, `taksit`, `aylik`,
  `odemeGunu`, `kdv` (`haric` | `dahil` | `yok`), `kdvOrani`.
- `hareketler/{id}`: `tur` (gelir | gider), `durum` (bekliyor | odendi), `tutar`, `vade`, `odemeTarihi`, `yontem`,
  `kategori`, `aciklama`, `kdvOrani`, `musteriId`, `musteriAd`, `kaynak` (plan | kalan | elle).

Her yazıda önceki kural sürer: yazanın e-postası ve sunucu saati (paylaşım belgesinde yazan e-postası bulunmaz).

## 5. Davranış

**Teklif gönder.** Kartlardaki düğme "Teklif gönder" olur ve teklif ekranını açar. Ekranın üstünde gönderme paneli,
altında (geniş ekranda sağında) belgenin canlı önizlemesi durur.

- *Fiyat:* önerilen paket seçilir; kurulum ve aylık elle yazılır; hazır indirim düğmeleri vardır (Yok, %5, %10, %15, %20).
  İndirim varsa belgede liste fiyatı üstü çizili görünür (kapatılabilir). Örnek kazanç hesabı yeni fiyatla
  yapılır. Özel not ve geçerlilik günü yazılabilir. Hiçbirine dokunulmazsa belge Python şablonuyla birebir aynıdır.
- *Kanal:* e-postası olan işletmede e-posta, cep numarası olan işletmede WhatsApp kendiliğinden seçili gelir; ikisi de
  varsa ikisi de. Alıcı değiştirilebilir. Kişisel mesaj düzenlenebilir; fiyat özeti, link ve RET satırı kendiliğinden eklenir.
- *Gönder:* e-posta seçili ve hesap bağlı değilse önce Google penceresi açılır (tıklama anında, engellenmesin diye).
  Sonra numara alınır, teklif kaydedilir, müşteri linki yazılır (her birinde sunucunun onayı beklenir), e-posta gider,
  WhatsApp açılır.
  Tarayıcı ikinci pencereyi engellerse "WhatsApp'ta aç" düğmesi çıkar. Kanallardan biri olmazsa diğeri yine gider ve
  neyin olmadığı yazılır.
- Gönderilen teklif sabittir: fiyat değiştirilirse yeni numara alınır. Aynı teklif aynı linkle yeniden gönderilebilir.
- Takip durumu "Teklif verildi" olur; Olumlu ve Kazanıldı geri alınmaz.
- İşletme son taramada yoksa ilçe dosyasından bulunur; orada da yoksa takip özetinden kurulur.

**Gönderen adres.** Ayarlar'ın başındaki "Google hesabını bağla" düğmesi Google hesap seçimini açar; seçilen hesap gönderen
olur. Hiç bağlanmadıysa ilk gönderimde seçilen hesap saklanır. Başka hesapla bağlanılırsa uyarılır, sessizce yanlış
adresten gönderilmez.

**Takip** yalnız süren ve olumsuz görüşmeleri gösterir. **Olumlu** ekranı olumlu dönenleri son teklif tutarıyla gösterir;
"Kazanıldı" düğmesi müşteri kartını açar. Bir kart alan değiştirince nereye gittiği söylenir.

**Kazanılan** ekranı: vadesi gelen ödemeler en üstte, altında müşteriler (sözleşme ilerlemesi, alınan, alınacak, sıradaki
ödeme). "Müşteri ekle" ile taramadan gelmeyen müşteri de girilir.

**Müşteri kartı:** iletişim; sözleşme (başlangıç + süre → bitiş kendiliğinden, elle değişebilir); ödeme planı; ödeme
alındı / alınacak toplamları; dipnot; gönderilen teklifler; "Takvime ekle" (.ics, sabah 9 hatırlatmalı); sözleşme yenileme.

- *Plan:* kurulum N eşit taksite (kuruş artığı son taksitte) ve aylık bedel her ayın ödeme gününe bölünür; 31'i olmayan
  ayda ayın son günü. KDV hariç ise üstüne eklenir. Sözleşme değişince ödenmiş kayıtlara dokunulmaz, bekleyenler yenilenir.
- *Tahsilat:* tutar, tarih, yöntem. Eksik ödenirse kalan ayrı bekleyen kayıt olur. Geri alınabilir.
- *Hatırlatma:* vadesi gelen ödeme için hazır WhatsApp mesajı.

**Muhasebe:** yazarkasa (son altı ayın grafiği, tuşları ay seçer; aynı sayılar tablo olarak da okunur); yuvasından çıkan
ayın fişi (tahsil edilen, gider, net, alınacak, geciken, KDV); hareket defteri (süz, ekle, düzenle, sil, her ay tekrarla);
Excel. Gerçekleşenler ödeme tarihine, bekleyenler vadeye göre sayılır.
Menüde geciken ve bugün vadesi gelen ödeme sayısı görünür.

**Geri dönüş:** listeden teklif ya da müşteri ekranına gidip dönünce liste bırakılan yerden, aynı sekme ve süzgeçle sürer.

## 6. Görünüm

Dünyası: sokak tabelası, kapı numarası, tahsilat makbuzu, kaşe. Uygulamanın lacivert emaye tabela kimliği kalır.

- **Renk:** emaye lacivert `#12356b`, duvar `#e9eef3`, kâğıt `#ffffff`, mürekkep `#17212e`, kaşe yeşili `#0b7549`
  (para girdi, kazanıldı), kaşe kırmızısı `#bf2a2a` (gecikti, gider), levha sarısı `#f5b301` (bugün, dikkat, odak).
- **Yazı:** başlık, tabela ve rakamlar Barlow Semi Condensed; metin Barlow.
- **Yerleşim:** telefonda üstte emaye şerit (Sektörler, Ayarlar), altta beş sekme (Tara, Takip, Olumlu, Kazanılan,
  Muhasebe); geniş ekranda solda emaye menü. Kâğıt parçalar keskin köşeli, düğmeler yuvarlak köşeli.
- **İşaretler:** puan, renkli kapı numarası levhası olarak; ayın özeti yırtık kenarlı fiş olarak.
- **İmza hareket:** kaşe. GÖNDERİLDİ, KAZANILDI ve ÖDENDİ, iş olduğu anda kâğıda basılır.
- **Diğer hareketler yalnız bir şeye cevap verir:** tararken radar döner, seçilen bölgenin tabelası yerine takılır, menü
  işareti kayar, kart açılır, pencere alttan gelir, ay değişince fiş yeniden basılır ve sütunlar yeni boya gider.
  "Hareketi azalt" ayarında hepsi kapanır.

## 7. Kısıtlar

- Python ile eşlik testleri (fiyat, mesaj, teklif metni) aynen geçer.
- Okuma ve yazma çevrimdışı da çalışır; yalnız teklif gönderme ve numara alma internet ister ve bunu söyler.
- Herkese açık repoya e-posta, anahtar, gerçek müşteri verisi girmez.
- Metinler Türkçe, sade; hata mesajı ne yapılacağını söyler.
