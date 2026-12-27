# 📡 İşletme Radarı

Bir **bölge** seçiyorsunuz (mahalle, ilçe, il, bulunduğunuz konum ya da bir Google Haritalar linki); İşletme Radarı oradaki ticari işletmeleri bulup şunları hazırlıyor:

- **Web sitesi OLMAYAN işletmeler** ve **web sitesi OLAN işletmeler** ayrı ayrı listelenir (siteli olanlar web adresiyle birlikte).
- Firma adı, **telefon** (cep ise WhatsApp linki), **e-posta**, Instagram/Facebook, adres, semt ve harita linki.
- Her işletmenin yanında **"bu işletmeye neler yapılabilir"** listesi: berbere online randevu, restorana QR menü, mobilyacıya online katalog, markete stok takibi gibi sektöre özel çözümler.
- Siteli işletmelerin sitesi açılıp kontrol edilir: açılıyor mu, güvenli (HTTPS) mi; komut satırı aracında ayrıca telefonda düzgün görünüyor mu, eski mi, "yapım aşamasında" mı.
- Satış önceliğine göre puan (🔥 Sıcak / 🌤️ Ilık / ❄️ Soğuk), işletmeye özel **hazır WhatsApp mesajı**.
- İşletmeye özel, yazdırılabilir **teklif**; 28 sektör için **sektörel** ve **çözüm odaklı sektörel teklif formatı** ([teklif-sablonlari/](teklif-sablonlari/README.md)).

İki şekilde kullanılır:

- **Web uygulaması (önerilen):** Firebase'in ücretsiz planında canlı çalışır, Google hesabıyla girilir, telefona uygulama gibi kurulur ve ekip birlikte kullanır. Teklifi e-posta ya da WhatsApp'tan gönderir; kazanılan müşterinin sözleşmesini, ödeme günlerini ve gelir-gider defterini de tutar. Kurulum aşağıda, **1. bölümde**.
- **Bilgisayarda komut satırı aracı:** Python ile çalışır; Excel/HTML rapor ve teklif dosyaları üretir. **2. bölümden** itibaren anlatılıyor.

İkisi de ücretsizdir ve API anahtarı istemez: veriler Overture Maps'ten (ve komut satırı aracında ayrıca OpenStreetMap'ten) gelir. Komut satırı aracına isterseniz kendi Google Places API anahtarınızı ekleyip Google Haritalar verisini de kullanabilirsiniz.

---

## 1. Web uygulaması (canlı, telefona kurulur)

Menü satışın sırasını izler:

- **Tara:** Bölge seçip taratırsınız; sonuç **Sitesi Yok / Sitesi Var / Harita** sekmelerinde gelir. Her kartta sektöre göre "neler yapılabilir" listesi, **Teklif gönder**, **WhatsApp** ve **Ara** düğmeleri vardır. Listeyi Excel olarak indirebilir, siteleri tek düğmeyle yoklayabilirsiniz.
- **Teklif gönder:** Paket fiyatlarını değiştirir ya da hazır indirim uygularsınız (%5–20), not eklersiniz; müşterinin göreceği belge yanda canlı durur. İşletmenin e-postası varsa teklif kendi seçtiğiniz Gmail adresinden, cep numarası varsa WhatsApp'tan gider (ikisi birden de olur). E-postayı uygulama gönderir; WhatsApp mesajı hazır açılır, gönder tuşuna siz basarsınız. Müşteri linkten teklifin tamamını açar, paketini seçip "Teklifi onaylıyorum" der.
- **Takip:** Süren görüşmeler (arandı, görüşüldü, teklif verildi…), notlarıyla. Durumu "Olumlu" ya da "Kazanıldı" olan işletme kendi bölümüne geçer.
- **Olumlu:** Anlaşmaya yakın işletmeler, son teklifleriyle. **Kazanıldı** düğmesi müşteri kartını açar.
- **Kazanılan:** Günü gelen ödemeler ve müşteriler. Müşteri kartında sözleşme (başlangıç, bitiş, süre, kurulum ve aylık bedel, ödeme günü), sözleşmeden kendiliğinden çıkan ödeme planı, "Ödeme alındı", WhatsApp'tan ödeme hatırlatma, takvime ekleme (.ics) ve dipnot bulunur. Taramadan gelmeyen müşterilerinizi elle ekleyebilirsiniz.
- **Muhasebe:** Ayın fişi (tahsil edilen, gider, net, alınacak, KDV), son altı ayın grafiği ve gelir-gider defteri. Müşteri kartında alınan ödeme deftere kendiliğinden düşer; kira gibi giderler her ay tekrarlanabilir. Hepsi Excel'e iner.

**Sektörler** sayfasında her sektörün çözümleri, teklif formatları ve mesaj metinleri durur; **Ayarlar**'da tekliflerin gideceği adres, ajans bilgileriniz, fiyatlarınız ve ekibiniz.

### 1.1 Bir kerelik kurulum (yaklaşık 20 dakika)

1. **Firebase projesi:** <https://console.firebase.google.com> → **Proje oluştur** (Create a project). Ad örneğin `isletme-radari`. Google Analytics gerekmez. Proje ücretsiz **Spark** planında kalır; kredi kartı istenmez.
2. **Google girişi:** Sol menüde **Derleme (Build) → Authentication → Başlayın (Get started) → Sign-in method → Google → Etkinleştir**, destek e-postasını seçip **Kaydet**.
3. **Veritabanı:** **Derleme → Firestore Database → Veritabanı oluştur** → sorarsa **Standard** sürümü → konum **eur3 (Europe)** → **Üretim modunda başlat** (production mode). Erişim kurallarını uygulama yayınlanırken kendisi yükler.
4. **Web uygulaması:** **Proje ayarları (⚙️) → Genel → Uygulamalarınız → Web (`</>`)** → takma ad `İşletme Radarı` → **"Bu uygulama için Firebase Hosting'i de ayarla"** kutusunu işaretleyin → **Uygulamayı kaydet**. Sonraki ekranlardaki kodları ve komutları atlayın (**İleri → Konsola devam**): uygulama bu ayarları Hosting'den kendisi okur.
5. **Servis hesabı anahtarı:** **Proje ayarları → Hizmet hesapları (Service accounts) → Yeni özel anahtar oluştur** → bir JSON dosyası iner. Sonra bu hesaba yayın izni verin: <https://console.cloud.google.com/iam-admin/iam> → üstten projenizi seçin → `firebase-adminsdk-…@<proje>.iam.gserviceaccount.com` satırındaki kalem simgesi → **Başka rol ekle**: **Firebase Admin** ve **Service Usage Consumer** → **Kaydet**.
   > ⚠️ Bu JSON dosyası projenizin anahtarıdır: repoya koymayın, kimseyle paylaşmayın; 7. adımda secret'a ekledikten sonra silin.
6. **Google girişinin dönüş adresi:** Uygulama girişte kendi adresini kullanır; bu adresi Google'a tanıtın: <https://console.cloud.google.com/apis/credentials> → **OAuth 2.0 İstemci Kimlikleri** altında **Web client (auto created by Google Service)** → **Yetkilendirilmiş yönlendirme URI'leri → URI ekle**: `https://<proje-kimliği>.web.app/__/auth/handler` → **Kaydet**. Proje kimliği Firebase'de **Proje ayarları → Genel** sayfasında yazar. Değişikliğin geçerli olması birkaç dakika sürebilir.
7. **GitHub secret'ları:** Bu repoda **Settings → Secrets and variables → Actions → New repository secret** ile iki secret ekleyin:
   - `FIREBASE_SERVICE_ACCOUNT`: 5. adımda inen JSON dosyasının **tamamı** (Not Defteri ile açıp hepsini kopyalayın).
   - `SAHIP_EPOSTA`: uygulamanın sahibi olacak Google hesabının e-postası. Ekibi bu hesap yönetir.
8. **Varsayılan dal:** **Settings → General → Default branch** → ⇄ simgesi → `claude/vibrant-cori-22rax7` → **Update**. Aylık otomatik veri yenileme ve "Run workflow" düğmesi yalnız varsayılan daldaki iş akışında çalışır. Eski Egea Asistan projesi kendi dalında (`claude/turkish-voice-assistant-headunit-47hg1y`) durmaya devam eder.
9. **İlk yayın:** **Actions → Firebase'e yayınla → Run workflow**. İlk çalışma tüm Türkiye verisini hazırladığı için 15–30 dakika sürebilir; sonrakiler hazır veriyi önbellekten alır. Bitince uygulama `https://<proje-kimliği>.web.app` adresindedir. `SAHIP_EPOSTA` hesabıyla girin ve **Ayarlar**'da ajans adınızı, telefonunuzu ve fiyatlarınızı yazın: mesajlar ve teklifler bu bilgilerle hazırlanır.

10. **Teklifi e-postayla göndermek için Gmail:** <https://console.cloud.google.com/apis/library/gmail.googleapis.com> → üstten projenizi seçin → **Etkinleştir (Enable)**. Birkaç dakika sonra uygulamada **Ayarlar → Google hesabını bağla** ile tekliflerin gideceği hesabı seçin. Google "Bu uygulama doğrulanmadı" derse **Gelişmiş**'e, sonra devam linkine basın ve "adınıza e-posta gönderme" kutusunu işaretleyin. İzin yalnız göndermek içindir; gelen kutusu okunmaz. Bu adımı atlarsanız e-posta kendiliğinden gitmez; uygulama bunu söyler ve **Gmail'de elle gönder** düğmesiyle e-postayı hazır yazılmış açar, göndermeyi siz yaparsınız. WhatsApp bu adımdan etkilenmez.

Bundan sonra koddaki her değişiklik ve her ayın veri yenilemesi kendiliğinden yayınlanır.

### 1.2 Telefona kurma

- **Android (Chrome):** adresi açın → ⋮ menüsü → **Uygulamayı yükle** (ya da **Ana ekrana ekle**).
- **iPhone (Safari):** adresi açın → Paylaş simgesi → **Ana Ekrana Ekle**.

Uygulama tam ekran açılır. Taradığınız ilçelerin verisi telefonda saklanır: internet yokken de uygulama açılır ve aynı bölgeleri yeniden tarayabilirsiniz. Yeni sürüm yayınlanınca altta **"Uygulamanın yeni sürümü hazır."** yazar; **Yenile**'ye basın.

### 1.3 Ekip

**Ayarlar → Ekip** bölümünden e-posta ekleyin; yalnız bu listedeki Google hesapları girebilir. Herkes aynı takip listesini, müşterileri, muhasebeyi ve ayarları görür ve değiştirebilir; kaydı kimin ne zaman değiştirdiği yazılır. **Tam yetki ver** dediğiniz kişi ekibi de yönetir (kişi ekler, çıkarır, yetki verir); sahibin kaydına dokunamaz, yetkisini istediğiniz an kaldırırsınız. Listeden çıkarılan kişinin erişimi hemen kapanır. Listede olmayan biri girerse "Bu hesabın erişim izni yok" ekranını görür.

Teklifler herkesin **kendi Google hesabından** gider: her kişi **Ayarlar → Google hesabını bağla** ile kendi hesabını seçer, birden çok hesap ekleyebilir ve Teklif gönder ekranında **Başka hesap seç** ile değiştirebilir. **Tekliflerde sizin adınız** bölümüne yazılan ad ve telefon yalnız o kişinin gönderdiği tekliflerde görünür.

Müşteriye giden teklif linkini bilen herkes o teklifi açabilir (yalnız teklifi görür, uygulamaya giremez). Linki teklif ekranındaki **Önceki teklifler** bölümünden ya da müşteri kartından istediğiniz zaman kapatabilirsiniz.

### Ajansın web sitesi

`site/` klasörü ajansın kendi tanıtım sitesidir (düz HTML, CSS ve JS). Aynı Firebase projesinde ayrı bir adreste, uygulamayla birlikte kendiliğinden yayınlanır; adres `firebase.site.json` içindeki `site` adıdır (`https://<ad>.web.app`). Sitedeki formu dolduranlar uygulamada **Takip → Web sitesinden gelenler** bölümüne düşer: arayın, WhatsApp'tan yazın, **Takibe al** deyin. Günde en çok 200 başvuru alınır; kötüye kullanım ekibin ücretsiz kotasını bitiremez. Kendi projenizde siteyi bir kez oluşturun: `firebase hosting:sites:create <ad>`.

### 1.4 Veri nereden geliyor, ne zaman yenileniyor?

- İşletme verisi **Overture Maps Foundation**'ın açık verisidir: Microsoft, Meta, Amazon, TomTom ve OpenStreetMap kaynaklarını birleştirir. Türkiye'de yaklaşık 1,2 milyon işletme içerir.
- **Google Haritalar, Yandex Haritalar ve Apple Haritalar'dan veri çekilmez.** Üçünün de kullanım şartları toplu veri çekmeyi yasaklar; resmi API'leri ücretlidir ve verinin saklanmasını kısıtlar. Kartlardaki **Yol tarifi** linki ve Excel'deki harita linkleri işletmeyi yalnızca Google Haritalar'da açar. (Komut satırı aracı, kendi Google Places API anahtarınızla Google verisini kullanabilir; bkz. 6. bölüm.)
- **Yenilenme:** iş akışı her ayın 5'inde 05:23'te (Türkiye saati) en yeni Overture verisiyle yeni paket hazırlayıp yayınlar. Overture ayda bir yayımladığı için veri en fazla 1–1,5 aylıktır. Tara ekranının altında "Veri: Overture …, …'da hazırlandı" yazar.
- Takip durumları, müşteriler ve ödemeler işletmenin kimliğine bağlıdır; veri yenilenince kaybolmaz.
- Uygulama açıkken yeni veri yayınlanırsa tarama "Bu arada yeni veri yayımlandı" der; **Uygulamayı yenile** düğmesine basın.
- **Siteleri yokla** düğmesi sitelerin şu an açılıp açılmadığını canlı dener (yalnız güvenli bağlantı, https).
- Harita verisi kusursuz değildir: her işletme veride olmayabilir, telefon ya da site bilgisi eksik veya eski olabilir. Aramadan önce kısa bir kontrol iyi olur.

### 1.5 Ücretsiz plan (Spark) sınırları

| | Sınır | Bu uygulamada |
|---|---|---|
| Hosting depolama | 10 GB | Her yayın yaklaşık 400 MB veri içerir. **Hosting → Release history → ⋮ → Release storage settings** ile en fazla 5 sürüm saklayın. |
| Hosting aktarım | Günde 360 MB | İlk açılış yaklaşık 1 MB, sonra uygulama telefonda saklanır. Bir ilçe taraması çoğunlukla 1 MB'tan az, bütün bir il birkaç on MB'tır. |
| Firestore | Günde 50 bin okuma, 20 bin yazma | Küçük bir ekip için fazlasıyla yeterli. |

### 1.6 Sorun giderme (web)

| Durum | Çözüm |
|---|---|
| Google ile giriş açılmıyor, `redirect_uri_mismatch` hatası | 1.1'deki 6. adımın adresini ekleyin, birkaç dakika bekleyin. |
| "Bu hesabın erişim izni yok" | Sahip ya da tam yetkili biri, **Ayarlar → Ekip**'ten e-postayı eklesin. Sahip hesabı `SAHIP_EPOSTA` ile aynı olmalı. |
| Actions özetinde "Yayın atlandı" | İki secret'ı da ekleyip iş akışını yeniden çalıştırın (1.1, 7. adım). |
| Yayın adımında `403` / `Permission denied` | 1.1'deki 5. adımın iki rolünü ekleyin. |
| "Uygulama başlatılamadı" | Web uygulaması eklenmemiş olabilir (1.1, 4. adım); uygulama `…web.app` adresinden açılmalıdır. |
| "Run workflow" düğmesi yok | İş akışı varsayılan dalda değil (1.1, 8. adım). |
| "Gmail gönderimi Google projenizde henüz açık değil" | 1.1'deki 10. adım: Gmail API'yi etkinleştirin, birkaç dakika sonra **E-postayı yeniden dene**'ye basın. |
| Hesap bağlarken Google "Erişim engellendi" diyor | Projenin Google izin ekranı test aşamasındadır: <https://console.cloud.google.com/auth/audience> → projenizi seçin → **Uygulamayı yayınla** (ya da hesabı test kullanıcısı olarak ekleyin). |
| "E-posta gönderme izni verilmedi" | Yeniden bağlanın ve Google penceresinde "adınıza e-posta gönderme" kutusunu işaretleyin. |
| WhatsApp penceresi kendiliğinden açılmıyor | Tarayıcı engellemiştir; ekrandaki **WhatsApp'ta aç** düğmesine basın. |

## 2. Komut satırı aracı: kurulum

1. **Python 3.10 veya daha yenisini** kurun: <https://www.python.org/downloads/>
   Windows'ta kurulumun ilk ekranında **"Add python.exe to PATH"** kutusunu işaretleyin.
2. Projeyi indirin: GitHub'da bu dalı seçip **Code → Download ZIP**, sonra ZIP'i bir klasöre çıkarın
   (ya da `git clone` ile).
3. Klasörde bir terminal açıp gerekli paketleri kurun:

   ```bash
   pip install -r requirements.txt
   ```

   (Mac/Linux'ta `pip3` / `python3` yazmanız gerekebilir.)

> **Windows kısayolu:** `calistir.bat` dosyasına çift tıklayın. Paketler eksikse kendisi kurar, sonra konumu sorar.

## 3. Kullanım

```bash
python isletme_bul.py "Kazımdirik, Bornova, İzmir"
```

Hiçbir şey yazmadan `python isletme_bul.py` çalıştırırsanız konum, sektör ve yarıçapı tek tek sorar; bitince raporu tarayıcıda açar.

### Konum nasıl yazılır?

| Yazdığınız | Ne aranır |
|---|---|
| `Bornova, İzmir` | Bornova ilçesinin resmi sınırları |
| `Kazımdirik, Bornova, İzmir` | Kazımdirik Mahallesi'nin sınırları |
| `Alsancak, Konak, İzmir` | Alsancak semti |
| `38.4662, 27.2192` | O noktanın çevresi (varsayılan 1 km; `--yaricap` ile değiştirin) |
| `https://www.google.com/maps/...` | Linkteki nokta ve yakınlaştırma seviyesine göre çevre |

İpuçları: Aynı adda birden çok yer varsa (ör. "Kazımdirik" hem İzmir'de hem Kırklareli'nde) **ilçe ve il ekleyin**. Yazım hatasında araç "Bunu mu demek istediniz?" önerileri verir. Haritada bir noktaya sağ tıklayıp kopyaladığınız koordinat her zaman çalışır.

### Seçenekler

| Seçenek | Açıklama |
|---|---|
| `--yaricap 800` | Merkezden 800 metre içini tara (bölge sınırı yerine) |
| `--sektor berber,kuafor,mobilya` | Sadece bu sektörler (liste için `--sektorler`) |
| `--site-kontrol-yok` | Web sitelerini açıp kontrol etme (daha hızlı) |
| `--teklif-sayisi 50` | En iyi 50 işletme için teklif dosyası üret (varsayılan 25) |
| `--format xlsx,html` | Sadece istenen çıktılar (`xlsx, html, csv, json, teklif`) |
| `--kaynak overture` | Veri kaynağı seçimi (`overture, osm, google`) |
| `--google-anahtar ANAHTAR` | Google Places API anahtarı (aşağıya bakın) |
| `--google-max-istek 30` | Tek taramada en fazla Google isteği (maliyet sınırı) |
| `--min-guven 0.5` | Overture güven skoru bunun altındakileri ele (varsayılan 0.4) |
| `--buyuk-alan` | 400 km²'den büyük alanları (ör. bütün il) taramayı onayla |
| `--cikti KLASÖR` | Çıktı klasörü (varsayılan `cikti/`) |
| `--ayarlar DOSYA` | Başka bir ayar dosyası kullan |
| `--ac` | Bitince raporu tarayıcıda aç |
| `--sektorler` | 28 sektörü ve takma adlarını listele |
| `--sablonlari-uret` | `teklif-sablonlari/` klasörünü ayarlarınızla yeniden üret |

Örnekler:

```bash
python isletme_bul.py "Bornova, İzmir" --sektor restoran,kafe --site-kontrol-yok
python isletme_bul.py "38.4371, 27.1421" --yaricap 500 --ac
python isletme_bul.py "Kadıköy, İstanbul" --sektor berber --teklif-sayisi 40
```

## 4. Çıktılar

Her tarama `cikti/<bölge>-<tarih-saat>/` klasörüne yazılır:

| Dosya | İçinde ne var |
|---|---|
| `isletme-listesi.xlsx` | **Özet** · **Web Sitesi Yok** · **Web Sitesi Var** (adres, site durumu, sorunlar) · **Sektör Çözümleri** ("berberler için neler yapılabilir" tabloları) · **Hariç Tutulanlar**. Her satırda önerilen 3 çözüm, önerilen paket ve fiyat, hazır mesaj, tıklanabilir telefon/WhatsApp/e-posta/harita linkleri ve "Takip Durumu" açılır listesi. |
| `rapor.html` | Telefonda da açılan tek dosyalık rapor: arama ve filtreler, **WhatsApp mesajı / Ara / Mesajı kopyala / Teklif / Harita** butonları, takip durumu (tarayıcıda saklanır). |
| `teklifler/` | En yüksek puanlı işletmelere özel, doldurulmuş teklifler. Tarayıcıda açıp **Yazdır → PDF olarak kaydet** ile PDF yapın. |
| `isletmeler.csv`, `isletmeler.json` | Ham liste (başka programlara aktarmak için). |

### Puan nasıl hesaplanıyor?

0–100 arası "satış fırsatı" puanı: web sitesi ihtiyacı (site yok, kapanmış ya da açılmıyorsa yüksek; iyi bir sitesi varsa düşük), ulaşılabilirlik (cep telefonu, e-posta), işletmenin canlılığı (Google yorum sayısı ve puanı, varsa) ve sektörün dijital çözüme yatkınlığı. **🔥 Sıcak ≥ 70**, **🌤️ Ilık 50–69**, **❄️ Soğuk < 50**.

### Kimler listeye girmez?

Kamu kurumları, bankalar, okullar (özel kurslar ve özel okullar hariç), ibadet yerleri; **zincir/marka şubeleri** (Migros, BİM, Starbucks, yetkili servisler…); **eczaneler** (meslek kuralları tanıtımı kısıtlar); **rakip** ajanslar; verisi çok zayıf kayıtlar. Hepsi gerekçesiyle Excel'in "Hariç Tutulanlar" sayfasında durur.

## 5. "Neler yapılabilir?" ve teklif formatları

- **Sektör çözümleri:** Her işletmenin yanında önerilen çözümler; tüm sektörlerin listesi Excel'in "Sektör Çözümleri" sayfasında, raporun "Sektör Çözümleri" sekmesinde ve `teklif-sablonlari/<sektör>.md` dosyalarında.
- **Genel teklif formatı:** [`teklif-sablonlari/00-genel-teklif.md`](teklif-sablonlari/00-genel-teklif.md)
- **Sektörel teklif (A)** ve **çözüm odaklı sektörel teklif (B)**, ilk WhatsApp mesajı, takip mesajı: [`teklif-sablonlari/`](teklif-sablonlari/README.md) içinde her sektör için ayrı dosya; `html/` klasöründe yazdırılabilir sürümleri.
- **İşletmeye özel teklif:** Her taramada `cikti/.../teklifler/` içine otomatik üretilir (tespit edilen site sorunları, sektör sorunları, önerilen çözümler, 3 paket, örnek geri dönüş hesabı, süreç, ticari koşullar).
- Sık itirazlar ve cevapları ("Instagram'ım var yetiyor", "Pahalı"…) ve satış akışı: [`teklif-sablonlari/README.md`](teklif-sablonlari/README.md).

### Kendi adınız ve fiyatlarınız

```bash
copy veri\ayarlar.ornek.yaml ayarlar.yaml      # Windows
cp veri/ayarlar.ornek.yaml ayarlar.yaml        # Mac/Linux
```

`ayarlar.yaml` içine ajans adınızı, telefonunuzu, fiyatlarınızı, KDV ve ödeme koşullarınızı yazın. Mesajlar ve teklifler bu bilgilerle üretilir. Teklif şablonlarını da kendi bilgilerinizle güncellemek için:

```bash
python isletme_bul.py --sablonlari-uret
```

Sektörlerin sorunları, çözümleri, paket içerikleri, fiyat çarpanları ve mesaj metinleri `veri/sektorler.yaml` dosyasındadır; istediğiniz gibi düzenleyebilirsiniz. Eleme kuralları (zincir markalar, kamu kurumları vb.) `veri/kurallar.yaml` içindedir.

## 6. Veri kaynakları

| Kaynak | Ücret | Not |
|---|---|---|
| **Overture Maps** | Ücretsiz, anahtarsız | Meta, Microsoft, OpenStreetMap gibi kaynakları birleştiren açık harita verisi; her ay güncellenir. Araç dünya verisinin tamamını değil, sadece aradığınız bölgenin parçasını indirir. İlk çalıştırmada ~60 MB dizin indirilir ve önbelleğe alınır (Windows: `%LOCALAPPDATA%\isletme-radari`, Mac/Linux: `~/.cache/isletme-radari`). |
| **OpenStreetMap** | Ücretsiz | Overpass servisi üzerinden; Overture'u tamamlar. |
| **Google Places API** | İsteğe bağlı, ücretli olabilir | En güncel telefon, web sitesi, puan ve yorum sayısı. Anahtar: Google Cloud Console → "Places API (New)" etkinleştir → API anahtarı oluştur. Google her ay belirli bir ücretsiz kullanım tanır, sonrası ücretlidir; güncel fiyatları Google Maps Platform fiyat sayfasından kontrol edin. Araç tek taramada en fazla 60 istek atar (`--google-max-istek`). |

Google anahtarını ayar dosyasına yazmak yerine ortam değişkeni olarak vermeniz daha güvenlidir:

```bash
set GOOGLE_PLACES_API_KEY=ANAHTARINIZ          # Windows (cmd)
export GOOGLE_PLACES_API_KEY=ANAHTARINIZ       # Mac/Linux
```

> Google Haritalar sayfalarını kazıyarak (scraping) veri toplamak Google'ın kullanım şartlarına aykırıdır; bu araç bunu yapmaz, sadece resmi API'yi kullanır.

### Doğruluk hakkında

Harita verileri her zaman eksiksiz değildir: kapanmış bir işletme listede kalabilir ya da bir işletmenin sitesi veride yazmıyor olabilir. Araç bunu azaltmak için kurumsal e-posta adresinin alan adını (ör. `info@firma.com.tr` → `firma.com.tr`) dener ve Google'ın 2024'te kapattığı `business.site` sitelerini "kapanmış" olarak işaretler. Yine de aramadan önce işletmeye bir göz atmanız iyi olur. Overture verisindeki Facebook bağlantıları çoğu işletmede bulunduğundan "dijital varlık" sütununda sık görürsünüz.

## 7. GitHub üzerinden çalıştırma (kurulum yapmadan)

`.github/workflows/isletme-tara.yml` iş akışı taramayı GitHub'ın sunucusunda çalıştırır:

1. Repo sayfasında **Actions → İşletme Tara → Run workflow**.
2. Konumu (ve isterseniz yarıçap, sektör) yazıp başlatın.
3. Bitince çalışma sayfasının altındaki **isletme-listesi** dosyasını (ZIP) indirin. Dosya 3 gün saklanır.

Notlar:
- "Run workflow" düğmesi, iş akışı dosyası **varsayılan dalda** olduğunda görünür. Bu dalı varsayılan dala birleştirin ya da **Settings → General → Default branch**'ten bu dalı varsayılan yapın (1.1, 8. adım).
- Google verisi kullanmak için anahtarı **Settings → Secrets and variables → Actions** altında `GOOGLE_PLACES_API_KEY` adıyla ekleyin.
- ⚠️ **Repo herkese açıksa (public)** iş akışı çıktıları da başkaları tarafından indirilebilir. İşletme listeleriniz için repoyu **private** yapmanız önerilir. Bilgisayarınızda ürettiğiniz `cikti/` klasörü ve `ayarlar.yaml` zaten git'e eklenmez.

## 8. Yasal hatırlatmalar

- İşletmelere WhatsApp, SMS veya e-posta ile **ticari ileti** gönderirken 6563 sayılı Elektronik Ticaret Kanunu ve İleti Yönetim Sistemi (İYS) kurallarına uyun; şahıs işletmelerinin bilgileri kişisel veri sayılabilir (KVKK). Mesajları **tek tek, kişisel** gönderin; toplu/otomatik gönderim yapmayın; "RET" diyenleri bir daha aramayın. Hazır mesajların sonundaki RET satırı bu yüzden var.
- Sağlık, avukatlık, eczane, alkollü içki gibi reklamı kısıtlı sektörlerde mevzuata uygun içerik önerin (şablonlarda bu sektörler için uyarılar var).
- Veri atıfları: © Overture Maps Foundation (CDLA-Permissive-2.0), © OpenStreetMap katkıcıları (ODbL), Google verisi Google Maps Platform şartlarına tabidir. Raporlarda bu atıflar otomatik yer alır.
- Teklif şablonlarındaki fiyatlar ve geri dönüş hesapları **örnektir**; kendi fiyatlarınızı `ayarlar.yaml` dosyasına (web uygulamasında **Ayarlar**'a) yazın.
- Web uygulamasının **Muhasebe** bölümü ön muhasebe takibidir: resmî defter, e-fatura ya da beyanname yerine geçmez. KDV sayıları girdiğiniz oranlardan hesaplanır; beyan için mali müşavirinize danışın.

## 9. Sorun giderme (komut satırı aracı)

| Durum | Çözüm |
|---|---|
| "Bölge bulunamadı" | İlçe ve il ekleyin (`"Erenköy, Kadıköy, İstanbul"`) ya da koordinat yapıştırın. |
| "Alan çok büyük" uyarısı | Mahalle/semt yazın, `--yaricap` verin ya da emin iseniz `--buyuk-alan` ekleyin. |
| İlk çalıştırma yavaş | Türkiye bölge dizini ve veri dizini bir kez indirilir; sonraki taramalar saniyeler sürer. |
| Siteler "kontrol edilemedi" | İnternet bağlantınızı ya da şirket ağı/proxy kısıtlarını kontrol edin; `--site-kontrol-yok` ile atlayabilirsiniz. |
| Windows'ta Türkçe karakterler bozuk | Windows Terminal kullanın ya da önce `chcp 65001` yazın. |
| Ayrıntılı hata görmek | `ISLETME_RADARI_HATA_AYIKLA=1` ortam değişkeniyle çalıştırın. |

## 10. Geliştiriciler için

```
isletme_bul.py            çalıştırma dosyası
radar/
  cli.py                  komut satırı ve soru-cevap modu
  tarama.py               hat: konum → kaynaklar → birleştirme → sektör/eleme → site kontrolü → puan
  konum.py                konum çözümleme (Overture bölgeleri, harita linki, Nominatim) ve mahalle ataması
  kaynaklar/              overture.py (S3 parquet, HTTP Range), osm.py (Overpass), google.py (Places API New)
  birlestir.py            aynı işletmenin tekrar eden kayıtlarını birleştirme
  web.py                  web adresi sınıflandırma ve canlı site kontrolü
  sektor.py               sektör eşleştirme, eleme kuralları, çözüm önerileri
  skor.py                 puan, fiyat, kişisel mesaj
  cikti/                  Excel, HTML rapor, CSV/JSON, teklifler
  sablon_uret.py          teklif-sablonlari/ üretimi
  sablonlar/              Jinja2 HTML şablonları (rapor, teklif)
veri/                     sektorler.yaml, kurallar.yaml, ayarlar.ornek.yaml
teklif-sablonlari/        üretilmiş sektörel teklif formatları
tests/                    internetsiz çalışan testler
veri_hazirla.py           web uygulamasının Türkiye veri paketi (radar/veri_paketi.py; GitHub Actions'ta çalışır)
web/                      web uygulaması (Vite + Preact)
  index.html              uygulama; teklif.html: müşterinin linkten açtığı teklif sayfası
  src/lib/                veri okuma, bölge arama, tarama; fiyat, mesaj ve teklif (Python ile birebir aynı);
                          gönderim metinleri, sözleşme ve ödeme planı, muhasebe, Excel, takvim
  src/depo/               Firebase (Firestore + Google girişi), Gmail gönderimi ve Firebase'siz yerel deneme deposu
  src/ui/, src/stil/      ekranlar ve görünümleri
  test/, test-kurallar/   birim ve ekran testleri; Firestore kural testleri (emülatör)
  e2e/                    uçtan uca test (Playwright): tarama, tekliften muhasebeye satış yolu, telefona kurulum
firebase/                 Firestore kural şablonu (sahip e-postası yayında secret'tan yazılır)
.github/workflows/        firebase-yayinla.yml (yayın), isletme-tara.yml (komut satırı aracı)
```

Testler:

```bash
pip install -r requirements-dev.txt
python -m pytest
```

Web uygulaması (Node 22):

```bash
python veri_hazirla.py --il izmir   # yalnız İzmir veri paketi (deneme için, yaklaşık 1 dakika)
cd web
npm ci
npm run dev                         # http://localhost:5173 — Firebase olmadan, veriyi tarayıcıda tutan yerel modda açılır
npm test                            # birim ve ekran testleri
npm run test:kurallar               # Firestore kuralları, emülatörde (Java 25 gerekir)
npx playwright install chromium     # uçtan uca test için bir kez
npm run e2e                         # uçtan uca test (masaüstü + telefon); İzmir paketini kullanır
npm run ikon                        # uygulama simgelerini yeniden üretir (web/public)
```

`npm audit` birkaç bilinen uyarı gösterir: yüksek önemdekiler yalnız Excel indirirken çalışan `exceljs` bağımlılıklarında, orta önemdekiler yalnız derleme araçlarında.

> Bu dal, önceki **Egea Asistan** (Android araç asistanı) projesinin yerini alır. Eski proje `claude/turkish-voice-assistant-headunit-47hg1y` dalında olduğu gibi duruyor.
