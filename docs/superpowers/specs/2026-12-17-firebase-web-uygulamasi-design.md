# İşletme Radarı – Firebase'de canlı çalışan web uygulaması (tasarım)

Tarih: 17.12.2026 · Durum: kullanıcı onayladı ("Senin dediğin olsun")

## 1. Amaç ve neden

Kullanıcı, bir bölgedeki ticari işletmeleri bulup onlara dijital çözüm (web sitesi, QR menü, randevu, stok
takibi…) satıyor. Bugün bu iş, bilgisayarda çalışan bir Python komut satırı aracıyla (İşletme Radarı)
yapılıyor. Windows'ta kurulum ve çalıştırma sorun çıkardı ve sonuçlar dosya olarak kalıyor.

Kullanıcı aynı işi **telefondan ve bilgisayardan açılan bir uygulama** olarak istiyor. Uygulama Firebase
Hosting'de canlı yayında olacak (`proje-adi.web.app`).

Başarı şöyle görünür: sahada telefonu açar, "Kazımdirik" yazar ve birkaç saniyede bölgedeki işletmeleri görür.
Liste "Sitesi Yok / Sitesi Var" diye ayrılır; her işletmenin yanında sektörüne uygun çözümler ve fiyat durur.
Tek dokunuşla WhatsApp mesajı atar ya da teklif PDF'i çıkarır. Kimi aradığı, kime teklif verdiği bulutta
saklanır ve başka cihazdan da görünür.

## 2. Hedefler / hedef olmayanlar / kaçınılacaklar

**Hedefler**
- Konum yazma (il, ilçe, mahalle; otomatik tamamlama), "konumumu kullan" ve harita linki/koordinat yapıştırma.
  Sektör seçimi ve "Tara" düğmesi.
- Sonuçlar dört sekmede: **Sitesi Yok / Sitesi Var / Harita / Sektör Çözümleri**. Ayrıca bir **Hariç** sekmesi
  var ve listeye neyin neden alınmadığını gösterir. Özet sayılar en üstte durur.
- Her işletme kartında şunlar bulunur:
  - sektör ve kategori, puan (Sıcak/Ilık/Soğuk), telefon (cep işaretli), e-posta, site ve sosyal hesaplar;
  - önerilen çözümler ve paket fiyatı;
  - **WhatsApp / Ara / Teklif / Yol tarifi** düğmeleri ve takip durumu.
- İşletmeye özel **teklif sayfası**: mevcut Python şablonunun uygulama içi hâli. Yazdır/PDF yapılabilir ve teklif
  numarası verilir.
- Uygulamada sektörlerin teklif formatları da bulunur (A–E):
  - A: sektörel teklif;
  - B: çözüm odaklı teklif;
  - C: ilk temas mesajı;
  - D: takip mesajı;
  - E: başarı ölçütleri.
- **Takip** ekranı (durum ve not) ile **Taramalarım** geçmişi. Bunlar Firestore'da durur ve cihazlar arasında ortaktır.
- **Ayarlar**: ajans adı, yetkili, telefon, e-posta, paket fiyatları, KDV, geçerlilik süresi. **Ekip**: sahip,
  e-posta ile kişi ekler veya çıkarır.
- **Excel indir**, telefona **uygulama olarak kurulabilme** (PWA).
- Yalnızca Google ile giriş. Uygulamaya sadece sahip ve sahibin eklediği kişiler girebilir.
- Firebase **ücretsiz (Spark) plan**; sunucu kodu yok.

**Hedef olmayanlar (bu sürümde)**
- Canlı ve derin site denetimi yok (mobil uyum, © yılı, park sayfası). Bunlar sunucu ister (Blaze); Python aracı
  bunları yapmaya devam eder. Uygulamada yalnızca isteğe bağlı bir "HTTPS ile açılıyor mu?" yoklaması var.
- OpenStreetMap ve Google Places kaynakları yok. Uygulamanın verisi Overture'dur (Türkiye'de ~2,5 milyon kayıt).
  Komut satırı aracı OSM/Google ile çalışmaya devam eder.
- Çoklu ajans (her müşteriye ayrı çalışma alanı) yok. Tek ajans, ortak ekip verisi.

**Kaçınılacaklar (çalışsa bile başarısızlık sayılır)**
- Kullanıcının e-postası, API anahtarı veya gerçek tarama/takip verisi herkese açık repoya girerse.
- Uygulama izinsiz kişilere açılırsa: Firestore'daki takip notları, ajans ayarları ve ekip listesi korunmalı.
- Ücretsiz plan kotası günlük kullanımda aşılırsa. Telefonda tek taramada onlarca MB indirilmemeli.
- Sitesi sağlam bir işletmeye "siteniz açılmıyor" denirse. Yoklamanın söylediği şey dürüst olmalı ("HTTPS ile
  açılmadı"), abartılmamalı.

## 3. Kısıtlar

- Spark planı:
  - Hosting: 10 GB depolama, ~360 MB/gün aktarım.
  - Firestore: 1 GiB, 50 bin okuma ve 20 bin yazma/gün.
  - Cloud Functions ve yeni Storage kovaları yok.
- Repo herkese açık. Firebase proje anahtarları (servis hesabı JSON'u) ve sahip e-postası yalnızca GitHub
  Secrets'ta durur.
- Kullanıcı teknik değil, Windows kullanıyor. Kurulum, Firebase konsolunda birkaç tıklama ve GitHub'a iki secret
  eklemekten ibaret olmalı. Bilgisayarına Node/Firebase CLI kurması gerekmemeli.
- Overture verisi S3'te ve CORS'a açık. Türkiye kutusu ölçüldü:
  - places: 2.485.267 satır, gerekli sütunlar 281 MB;
  - mahalle/ilçe/il sınırları: 188 MB.

## 4. Değerlendirilen yaklaşımlar

| | Yaklaşım | Artı | Eksi |
|---|---|---|---|
| **A (seçilen)** | **Hazır veri paketi + tarayıcı uygulaması.** GitHub Actions'ta Python hattı tüm Türkiye'yi işler: il/ilçe/mahalle ataması, sektör, eleme, birleştirme, puan. İlçe başına küçük JSON dosyaları üretir. Uygulama ile birlikte Firebase Hosting'e koyar. Uygulama sadece seçilen ilçe dosyalarını indirir. | Ücretsiz plan yeter. Telefonda hızlıdır (çoğu ilçe ~100–500 KB). Mevcut ve test edilmiş Python mantığı (sektör, eleme, puan) aynen kullanılır, JS'e taşınmaz. Overture eski sürümleri silse de uygulama çalışır. | Veri ayda bir yenilenir; anlık değildir. Her güncellemede CI ~15 dk çalışır. |
| B | Tarayıcı doğrudan Overture S3'ten okur (Parquet, HTTP Range) | Veri her zaman en yeni | Dosya başına ~2,7 MB footer ve satır grubu başına ~1,4 MB, telefonda ağır. Mahalle ataması için tarayıcıya yüzlerce MB sınır verisi gerekir. Tüm Python mantığı JS'e taşınmalı. Overture eski sürümü sildiğinde bozulur. |
| C | Blaze planı + Cloud Run/Functions'ta Python aracı | Canlı site denetimi, OSM/Google da olur | Kredi kartı ve faturalandırma ister. Kullanıcı ücretsiz planı seçti. Soğuk başlatma ve kota yönetimi gerekir. |

Kullanıcı ücretsiz planı ve benim önerimi seçti. A'da canlı site denetimi ileride C'ye geçilerek eklenebilir.

## 5. Tasarım

### 5.1 Veri hattı (Python, `radar/veri_paketi.py` + `veri_hazirla.py`)

1. En güncel Overture sürümü S3 listesinden bulunur (`son_surum()`). Elle bir sürüm de verilebilir.
2. **Sınırlar**: `division_area` içinden ülkesi TR olanlar okunur:
   - il (region), ilçe (county);
   - mahalle (neighborhood/macrohood) ve köy/belde (locality).
   Shapely STRtree ile noktaların hangi poligona düştüğü toplu bulunur. Kara (land) poligonu denizden (maritime)
   önce gelir.
   - Mahalle tercihi mevcut `SemtBulucu` ile aynıdır: önce adı "…Mahallesi" olan, sonra en küçük alan.
   - Mahalle sınırı yoksa:
     - köy/belde sınırı kullanılır;
     - o da yoksa 1,5 km içindeki en yakın mahalle merkezi;
     - o da yoksa boş bırakılır.
   - Hiçbir TR ilçesine düşmeyen kayıt (Yunanistan, Gürcistan…) atılır.
3. **Yerler**: TR kutusundaki satır grupları (≈209) paralel işlenir. Her satır mevcut fonksiyonlardan geçer:
   `satirdan_isletme` → `web_degerlendir` + `telefon.ayikla` → `sektor_belirle` → `haric_nedeni(min_guven=0.4)`.
   Kalıcı kapalılar atılır. Kayıtlar ilçe ilçe ara dosyalara yazılır.
4. **İlçe başına** sırayla şunlar uygulanır:
   - `birlestir` (yinelenenler birleşir);
   - `ortak_site_zincirleri`;
   - `skor_hesapla` (canlı denetim yokken CLI'nin `--site-kontrol-yok` puanıyla aynı).
   Ardından ilçe dosyası yazılır.
5. **Çıktı** (`build/veri/`):
   - `surum.json`: önbelleğe alınmaz ve geçerli paketi gösterir: `{paket, overture, tarih, sayilar}`.
   - `<paket>/bolgeler.json`:
     - il listesi;
     - ilçe listesi (kod, ad, il, bbox, kayıt sayısı, dosya boyutu);
     - ilçe başına mahalle adları ve merkez noktaları (arama ve harita ortalama için).
   - `<paket>/ilce/<il-slug>/<ilce-slug>.json`. Başlık kısmında ilçe, il ve mahalle adları bulunur; ardından iki
     liste gelir:
     - `kayitlar`: hedefler, satırlar dizi biçiminde;
     - `haric`: daha az alanla tutulur.
   - `<paket>` = `<overture-sürümü>-<hat kodunun kısa özeti>`. Yollar değişmez olduğundan tarayıcı ve CDN
     sonsuza dek önbelleğe alabilir.
6. **Kayıt alanları**:
   - `id`: Overture UUID'sinin ilk 16 hex'i. Takip anahtarıdır; Overture kimlikleri sürümler arasında
     kararlıdır.
   - ad, sektör, kategori etiketi, lat/lon (5 basamak), mahalle sırası, adres.
   - Telefonlar (E.164), e-postalar, kendi sitesi ve türü (kendi/ücretsiz), eski business.site, e-postadan
     tahmin edilen site.
   - Sosyal hesaplar, platformlar (Yemeksepeti…), rehberler (Google, Foursquare…).
   - Güven, durum (geçici kapalı), puan.
7. Hosting sıkıştırmasıyla beklenen boyutlar:
   - tüm Türkiye ~150–250 MB;
   - tipik ilçe 50–500 KB;
   - en büyük İstanbul ilçeleri birkaç MB.

### 5.2 Web uygulaması (`web/`, Vite + Preact, JavaScript)

- **Konum**:
  - `bolgeler.json` ile Türkçe harf duyarsız otomatik tamamlama. Örnek: "kazimdirik" → "Kazımdirik
    Mahallesi – Bornova, İzmir". Aynı ad birden çok yerde varsa liste gösterilir.
  - "Konumumu kullan" ve harita linki/koordinat yapıştırma, yarıçaplı (500 m–5 km) arama başlatır. Bunun için
    çemberle kesişen ilçe dosyaları indirilip mesafeyle süzülür. Link çözme Python'daki `harita_linki_coz` /
    `koordinat_coz` ile aynı kurallara göre yapılır.
  - İl seçilirse kaç dosya ve kaç MB indirileceği söylenir ve onay istenir. Bu, CLI'deki büyük alan uyarısının
    karşılığıdır.
- **Sonuç**:
  - Üstte özet: hedef, sitesi yok, sitesi var, sıcak, cep telefonlu, e-postalı, hariç.
  - Süzgeçler: sektör, öncelik, cep var, e-posta var, takip durumu ve metin araması.
  - Kartlar parça parça çizilir (50'şer). Böylece 3 bin kayıt da telefonda akıcı kalır.
- **Harita**: Leaflet, gerektiğinde yüklenir. Altlık OSM karolarıdır (atıflı). Noktalar canvas ile çizilir ve
  renkleri sekmeye/duruma göredir; açılır pencerede düğmeler bulunur.
- **Hesaplanan metinler** tarayıcıda üretilir çünkü ajans ayarına bağlıdır. Python'dan JS'e taşınan, testli
  parçalar:
  - `paket_fiyatlari`: yuvarlama aynen korunur;
  - `cozum_oner` ve `durum_cumlesi`;
  - `mesaj_olustur` ve `guzel_ad`;
  - telefon gösterimi ve wa.me linki;
  - teklif bağlamı ve teklif HTML'i.
  Sektör bilgisi `veri/sektorler.yaml`'dan derleme sırasında JSON'a çevrilir; tek kaynak YAML olarak kalır.
- **HTTPS yoklaması (isteğe bağlı düğme)**: sitesi olanlara `fetch(https://alan, {mode:'no-cors'})` gönderilir;
  aynı anda 6 istek, 8 sn zaman aşımı.
  - Yanıt gelmezse durum "HTTPS ile açılmadı" olur, puanın site bileşeni Python'daki gibi 40'a çıkar ve çözümler
    "çalışmıyor" durumuna göre yeniden seçilir.
  - Yanıt gelirse "HTTPS ile açılıyor" yazılır; bunun ötesinde bir şey iddia edilmez.
- **Teklif**: işletme, ajans ayarları ve sektör verisiyle Python şablonunun aynısı oluşturulur ve Yazdır/PDF
  yapılabilir. Numara `TKL-YYYY-0001` biçimindedir ve Firestore sayacında işlemle artar. Teklifin özeti
  `teklifler` koleksiyonuna yazılır.
- **Excel**: ExcelJS gerektiğinde yüklenir. Sayfalar: Sitesi Yok, Sitesi Var, Hariç, Sektör Özeti.
- **PWA**: manifest ve service worker (vite-plugin-pwa).
  - Uygulama kabuğu önbelleğe alınır.
  - İndirilen ilçe dosyaları "önce önbellek" kuralıyla saklanır; aynı bölge ikinci kez taranınca internet harcanmaz.
- **Yerel mod**: `/__/firebase/init.json` bulunamazsa (geliştirme/test) uygulama giriş istemez ve veriyi
  `localStorage`'da tutar. Üretim derlemesinde yerel moda düşülmez; hata gösterilir.

### 5.3 Firebase

- **Hosting**: `web/dist` ve `build/veri` → `dist/veri`.
  - Başlıklar: `surum.json`, `index.html` ve `sw.js` için `no-cache`; `assets/**` ve `veri/<paket>/**` için
    bir yıllık `immutable`.
  - Firebase yapılandırması `/__/firebase/init.json`'dan okunur, repoya proje bilgisi yazılmaz.
  - `authDomain` sayfanın kendi alan adıdır (Safari/mobil yönlendirme sorunlarını önler).
- **Auth**: Google ile giriş. Masaüstünde açılır pencere kullanılır; engellenirse veya telefona kurulu
  uygulamadaysa yönlendirme kullanılır.
- **Firestore (tek ortak çalışma alanı)**:

  | Yol | İçerik |
  |---|---|
  | `izinliler/{eposta}` | `rol: sahip|uye`, ekleyen, tarih |
  | `ayarlar/ajans` | ajans bilgileri, fiyatlar, teklif koşulları |
  | `takip/{isletmeId}` | durum, not, kısa işletme özeti, güncelleyen, tarih, son 20 durum geçmişi |
  | `taramalar/{id}` | konum etiketi, parametreler, özet sayılar, kim, ne zaman |
  | `teklifler/{id}` ve `sayaclar/teklif` | teklif özeti ve numara sayacı |

  Takip durumları: Yeni · Arandı · Mesaj atıldı · Görüşüldü · Teklif verildi · Kazanıldı · Olumsuz.
- **Kurallar**: hesabın e-postası doğrulanmış olmalı.
  - **Sahip**: kural dosyasına yayın sırasında GitHub secret'ından yazılan e-posta. Repoda yalnızca yer tutucu
    vardır.
  - **Üye**: `izinliler/{e-posta}` belgesi olan hesap.
  - Sahip ve üyeler yukarıdaki koleksiyonları okur ve yazar. `izinliler`e yalnızca sahip yazar.
  - Alan tipleri ve boyut sınırları kontrol edilir. Başka her şey reddedilir.
  - Kurallar Firestore emülatöründe testlidir.
- **Erişim akışı**: giriş yapılınca kişinin `izinliler` belgesi okunur.
  - Okuma reddedilirse "Bu hesabın izni yok" ekranı gelir ve çıkış düğmesi gösterilir.
  - Sahip, belgesi yoksa ilk girişte kendi belgesini `rol: sahip` ile oluşturur (kural yalnızca sahibe izin verir).
- Ham ilçe dosyaları Hosting'de herkese açık durur. Bunlar zaten açık Overture verisinden türetilmiştir. Takip,
  ayar ve ekip bilgileri girişe ve izne bağlıdır.

### 5.4 Yayın (GitHub Actions: `firebase-yayinla.yml`)

- Tetikleyiciler: bu dala ve main/master'a push (uygulama, veri hattı, sektör dosyası değişince); her ayın 5'i
  (yeni Overture verisi); elle çalıştırma.
- Adımlar:
  1. Python testleri ve veri paketi. Paket, actions/cache ile `overture sürümü + hat özeti` anahtarında saklanır;
     anahtar değişmezse yeniden üretilmez.
  2. Web testleri (Vitest) ve derleme.
  3. Kural testleri (emülatör).
  4. Kurallara sahip e-postası yazılır; geçerli e-posta biçimi denetlenir.
  5. `firebase-tools` ile `hosting` ve `firestore:rules` yayını. Proje kimliği servis hesabı JSON'undan okunur.
- `FIREBASE_SERVICE_ACCOUNT` veya `SAHIP_EPOSTA` yoksa derleme ve testler çalışır, yayın atlanır ve özet
  sayfasında ne eksik olduğu yazılır.

### 5.5 Kullanıcının bir kerelik kurulumu (README'de, Türkçe ve adım adım)

1. Firebase konsolunda proje oluşturulur (ücretsiz plan).
2. Authentication → Google açılır.
3. Firestore veritabanı oluşturulur (üretim modu, `eur3`).
4. Web uygulaması eklenir ve Hosting işaretlenir.
5. Servis hesabı anahtarı alınır. Gerekirse IAM'de "Firebase Admin" rolü verilir.
6. GitHub → Settings → Secrets'a iki secret eklenir:
   - `FIREBASE_SERVICE_ACCOUNT`: JSON'un tamamı;
   - `SAHIP_EPOSTA`: Google hesabı.
7. Actions → "Firebase'e yayınla" → Run.

## 6. Benim kararlarım (kullanıcının kontrol edebileceği)

- Veri ayda bir yenilenir; veri yaşı uygulamada gösterilir.
- Tek ortak ekip alanı: ekipteki herkes aynı takip listesini ve ayarları görür. "Kim, ne zaman güncelledi"
  kaydedilir.
- Takip anahtarı Overture kimliğidir. Veri yenilendiğinde aynı işletmenin durumu korunur.
- Teklif numarası yıl bazlı sıralıdır: `TKL-2026-0001`.
- Harita altlığı OpenStreetMap'tir (hafif kullanım, atıf var). Yoğun kullanım gerekirse sağlayıcı değiştirilir.
- Python komut satırı aracı aynen kalır ve aynı `radar` paketini paylaşır.

## 7. Test

- **Python**:
  - veri paketinin yazımı ve okunması;
  - poligon ataması (sentetik poligonlarla);
  - bölge dizini;
  - Kazımdirik için CLI ile paket arasında sayı tutarlılığı.
- **JS (Vitest)**:
  - Python'un ürettiği örnek dosyalarla birebir karşılaştırma: fiyatlar, çözümler, mesajlar, durum cümleleri,
    telefon;
  - arama, link/koordinat çözme, süzgeçler, teklif bağlamı, Excel satırları.
- **Kurallar**: emülatörde sahip, üye, yabancı ve doğrulanmamış e-posta senaryoları.
- **Uçtan uca (Playwright, yerel mod)**:
  - İzmir paketinde Kazımdirik taranır;
  - kart, WhatsApp linki, teklif ve Excel kontrol edilir;
  - telefon ve masaüstü ekran görüntüleri alınır.
