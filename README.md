# 📡 İşletme Radarı

Bir **konum** yazıyorsunuz (ör. `Kazımdirik, Bornova, İzmir`, bir koordinat ya da Google Haritalar linki); araç o bölgedeki ticari işletmeleri bulup şunları hazırlıyor:

- **Web sitesi OLMAYAN işletmeler** ve **web sitesi OLAN işletmeler** ayrı ayrı listelenir (siteli olanlar web adresiyle birlikte).
- Firma adı, **telefon** (cep ise WhatsApp linki), **e-posta**, Instagram/Facebook, adres, semt ve harita linki.
- Her işletmenin yanında **"bu işletmeye neler yapılabilir"** listesi: berbere online randevu, restorana QR menü, mobilyacıya online katalog, markete stok takibi gibi sektöre özel çözümler.
- Siteli işletmelerin sitesi tek tek açılıp kontrol edilir: açılıyor mu, güvenli (HTTPS) mi, telefonda düzgün görünüyor mu, eski mi, "yapım aşamasında" mı.
- Satış önceliğine göre puan (🔥 Sıcak / 🌤️ Ilık / ❄️ Soğuk), işletmeye özel **hazır WhatsApp mesajı**.
- En iyi fırsatlar için işletmeye özel, yazdırılabilir **teklif** dosyaları.
- 28 sektör için **sektörel teklif formatı** ve **çözüm odaklı sektörel teklif formatı** ([teklif-sablonlari/](teklif-sablonlari/README.md)).

Ücretsiz çalışır: veriler Overture Maps ve OpenStreetMap'ten gelir, API anahtarı gerekmez. İsterseniz Google Places API anahtarı ekleyerek en güncel Google Haritalar verisini de kullanabilirsiniz.

---

## 1. Kurulum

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

## 2. Kullanım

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

## 3. Çıktılar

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

## 4. "Neler yapılabilir?" ve teklif formatları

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

## 5. Veri kaynakları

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

## 6. GitHub üzerinden çalıştırma (kurulum yapmadan)

`.github/workflows/isletme-tara.yml` iş akışı taramayı GitHub'ın sunucusunda çalıştırır:

1. Repo sayfasında **Actions → İşletme Tara → Run workflow**.
2. Konumu (ve isterseniz yarıçap, sektör) yazıp başlatın.
3. Bitince çalışma sayfasının altındaki **isletme-listesi** dosyasını (ZIP) indirin. Dosya 3 gün saklanır.

Notlar:
- "Run workflow" düğmesi, iş akışı dosyası **varsayılan dalda** olduğunda görünür. Bu dalı varsayılan dala birleştirin ya da Settings → Branches'tan bu dalı varsayılan yapın.
- Google verisi kullanmak için anahtarı **Settings → Secrets and variables → Actions** altında `GOOGLE_PLACES_API_KEY` adıyla ekleyin.
- ⚠️ **Repo herkese açıksa (public)** iş akışı çıktıları da başkaları tarafından indirilebilir. İşletme listeleriniz için repoyu **private** yapmanız önerilir. Bilgisayarınızda ürettiğiniz `cikti/` klasörü ve `ayarlar.yaml` zaten git'e eklenmez.

## 7. Yasal hatırlatmalar

- İşletmelere WhatsApp, SMS veya e-posta ile **ticari ileti** gönderirken 6563 sayılı Elektronik Ticaret Kanunu ve İleti Yönetim Sistemi (İYS) kurallarına uyun; şahıs işletmelerinin bilgileri kişisel veri sayılabilir (KVKK). Mesajları **tek tek, kişisel** gönderin; toplu/otomatik gönderim yapmayın; "RET" diyenleri bir daha aramayın. Hazır mesajların sonundaki RET satırı bu yüzden var.
- Sağlık, avukatlık, eczane, alkollü içki gibi reklamı kısıtlı sektörlerde mevzuata uygun içerik önerin (şablonlarda bu sektörler için uyarılar var).
- Veri atıfları: © Overture Maps Foundation (CDLA-Permissive-2.0), © OpenStreetMap katkıcıları (ODbL), Google verisi Google Maps Platform şartlarına tabidir. Raporlarda bu atıflar otomatik yer alır.
- Teklif şablonlarındaki fiyatlar ve geri dönüş hesapları **örnektir**; kendi fiyatlarınızı `ayarlar.yaml` dosyasına yazın.

## 8. Sorun giderme

| Durum | Çözüm |
|---|---|
| "Bölge bulunamadı" | İlçe ve il ekleyin (`"Erenköy, Kadıköy, İstanbul"`) ya da koordinat yapıştırın. |
| "Alan çok büyük" uyarısı | Mahalle/semt yazın, `--yaricap` verin ya da emin iseniz `--buyuk-alan` ekleyin. |
| İlk çalıştırma yavaş | Türkiye bölge dizini ve veri dizini bir kez indirilir; sonraki taramalar saniyeler sürer. |
| Siteler "kontrol edilemedi" | İnternet bağlantınızı ya da şirket ağı/proxy kısıtlarını kontrol edin; `--site-kontrol-yok` ile atlayabilirsiniz. |
| Windows'ta Türkçe karakterler bozuk | Windows Terminal kullanın ya da önce `chcp 65001` yazın. |
| Ayrıntılı hata görmek | `ISLETME_RADARI_HATA_AYIKLA=1` ortam değişkeniyle çalıştırın. |

## 9. Geliştiriciler için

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
```

Testler:

```bash
pip install -r requirements-dev.txt
python -m pytest
```

> Bu dal, önceki **Egea Asistan** (Android araç asistanı) projesinin yerini alır. Eski proje, reponun varsayılan dalında (`claude/turkish-voice-assistant-headunit-47hg1y`) olduğu gibi duruyor.
