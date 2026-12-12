# Teklif Şablonları

> Bu dosya `python isletme_bul.py --sablonlari-uret` komutuyla `veri/sektorler.yaml` ve ayarlardan otomatik üretilir. Kalıcı değişiklik için YAML'ı düzenleyip komutu tekrar çalıştırın. Köşeli parantezli `[...]` yerleri doldurun. Fiyatlar örnektir.

Bu klasörde üç tür teklif formatı var:

1. **[Genel teklif formatı](00-genel-teklif.md)** – her işletmeye uyan sade format.
2. **Sektörel teklif (A)** – sektöre özel paketler ve fiyatlar (her sektör dosyasında).
3. **Çözüm odaklı sektörel teklif (B)** – sorun → çözüm → kazanç → paket akışı (her sektör dosyasında).

Her sektör dosyasında ayrıca **"bu sektöre neler yapılabilir"** listesi, ilk WhatsApp mesajı ve takip mesajı bulunur. `html/` klasöründeki dosyalar aynı teklifin yazdırılabilir (PDF'e çevrilebilir) halidir. Tarama sonrası işletmeye özel doldurulmuş teklifler `cikti/<bölge>/teklifler/` klasörüne otomatik üretilir.

## Sektörler

| Sektör | İlk önerilecek çözümler | Profesyonel paket | Yazdırılabilir |
|---|---|---|---|
| 💈 [Berber & Erkek Kuaförü](berber.md) | 7/24 Online Randevu Sistemi, Mini Web Sitesi + Fiyat Listesi, Otomatik WhatsApp/SMS Hatırlatma | 15.900 TL + 790 TL/ay | [HTML](html/berber.html) |
| 💇‍♀️ [Kuaför & Güzellik Salonu](kuafor_guzellik.md) | Online Randevu + Personel Takvimi, Portfolyo Web Sitesi (Önce/Sonra Galerisi), Paket Seans & Müşteri Kartı Takibi | 17.900 TL + 890 TL/ay | [HTML](html/kuafor_guzellik.html) |
| 🍽️ [Restoran & Lokanta](restoran.md) | QR Menü (Çok Dilli, Anında Güncellenen), Komisyonsuz Online Paket Sipariş, Restoran Web Sitesi | 19.900 TL + 990 TL/ay | [HTML](html/restoran.html) |
| ☕ [Kafe, Pastane & Fırın](kafe_pastane.md) | Online Pasta & Özel Sipariş Formu, QR Menü & Dijital Fiyat Listesi, Kafe/Pastane Web Sitesi | 17.900 TL + 890 TL/ay | [HTML](html/kafe_pastane.html) |
| 🎶 [Bar, Pub & Eğlence Mekânı](bar_eglence.md) | Etkinlik Takvimi & Rezervasyon Sayfası, Online Masa Rezervasyonu (Kaporalı), Mekân Web Sitesi (Etkinlik Odaklı) | 19.900 TL + 990 TL/ay | [HTML](html/bar_eglence.html) |
| 🛒 [Market, Bakkal, Kasap & Şarküteri](market_gida.md) | Barkodlu Stok & Satış Takibi, WhatsApp Sipariş Kataloğu + Mahalle Teslimatı, Dijital Veresiye Defteri | 21.900 TL + 1.090 TL/ay | [HTML](html/market_gida.html) |
| 🛋️ [Mobilya & Ev Dekorasyon](mobilya_dekor.md) | Online Ürün Kataloğu (Kumaş/Renk Seçenekli), Mobilya Mağazası Web Sitesi, Sipariş & Teslimat Takip Ekranı | 23.900 TL + 1.190 TL/ay | [HTML](html/mobilya_dekor.html) |
| 👗 [Giyim, Ayakkabı, Kozmetik & Butik](giyim_moda.md) | Kendi E-Ticaret Siteniz (Komisyonsuz), Beden-Renk Bazlı Stok Takibi, Instagram & WhatsApp Mağaza Entegrasyonu | 21.900 TL + 1.090 TL/ay | [HTML](html/giyim_moda.html) |
| 🚗 [Oto Servis, Yıkama & Galeri](oto.md) | Servis İş Emri & Araç Takip Sistemi, Online Servis / Yıkama Randevusu, Oto Servis Web Sitesi | 19.900 TL + 990 TL/ay | [HTML](html/oto.html) |
| 🏠 [Emlak & Gayrimenkul](emlak.md) | Kurumsal Portföy Sitesi, Müşteri Talep & Portföy Eşleştirme (Emlak CRM), "Evimi Satmak İstiyorum" Değerleme Formu | 21.900 TL + 1.090 TL/ay | [HTML](html/emlak.html) |
| 🦷 [Sağlık (Diş, Klinik, Fizyoterapi, Psikolog, Diyetisyen)](saglik.md) | Online Randevu + Otomatik Hatırlatma, Mevzuata Uygun Bilgilendirme Sitesi, Seans & Kontrol Takibi | 25.900 TL + 1.290 TL/ay | [HTML](html/saglik.html) |
| 🏨 [Otel, Pansiyon & Apart](otel_konaklama.md) | Direkt Rezervasyon Motoru, Çok Dilli Otel Web Sitesi, Kanal Yöneticisi Entegrasyonu | 27.900 TL + 1.390 TL/ay | [HTML](html/otel_konaklama.html) |
| 🏋️ [Spor Salonu, Pilates & Yoga](spor.md) | Üyelik & Ödeme Takibi, Grup Dersi Rezervasyonu (Kontenjanlı), Salon Web Sitesi + Ders Programı | 19.900 TL + 990 TL/ay | [HTML](html/spor.html) |
| 🎓 [Kurs, Etüt, Sürücü Kursu & Kreş](egitim.md) | Online Ön Kayıt & Bilgi Formu, Kurum Web Sitesi (Programlar, Kadro, Başarılar), Veli Bilgilendirme Sistemi | 19.900 TL + 990 TL/ay | [HTML](html/egitim.html) |
| 🐾 [Veteriner & Pet Shop](veteriner_pet.md) | Aşı & Kontrol Hatırlatma Sistemi, Online Randevu, Klinik / Pet Shop Web Sitesi | 19.900 TL + 990 TL/ay | [HTML](html/veteriner_pet.html) |
| ⚖️ [Hukuk, Mali Müşavir, Sigorta & Danışmanlık](hukuk_finans.md) | Bilgilendirici Kurumsal Site (Mevzuata Uygun), Müvekkil/Mükellef Evrak Portalı, Beyanname, Duruşma & Yenileme Hatırlatmaları | 21.900 TL + 1.090 TL/ay | [HTML](html/hukuk_finans.html) |
| 🔧 [Yapı, Tadilat & Usta Hizmetleri](yapi_tadilat.md) | Hizmet Sitesi + Yerel SEO, Online Keşif & Fiyat Teklif Formu, Önce/Sonra İş Galerisi & Referanslar | 19.900 TL + 990 TL/ay | [HTML](html/yapi_tadilat.html) |
| 🧺 [Kuru Temizleme, Halı Yıkama & Terzi](temizlik_terzi.md) | Sipariş & Teslim Takibi (QR Fiş), "Siparişiniz Hazır" Otomatik Mesajı, Hizmet Sitesi + Fiyat Listesi | 15.900 TL + 790 TL/ay | [HTML](html/temizlik_terzi.html) |
| 💍 [Kuyumcu & Döviz](kuyumcu.md) | Canlı Altın/Döviz Fiyat Ekranı & Web Fiyat Tablosu, Kuyumcu Web Sitesi + Ürün Kataloğu, WhatsApp & Instagram Ürün Kataloğu | 21.900 TL + 1.090 TL/ay | [HTML](html/kuyumcu.html) |
| 👓 [Optik](optik.md) | Çerçeve & Güneş Gözlüğü Kataloğu, Optik Web Sitesi, Lens Yenileme & Kontrol Hatırlatma | 19.900 TL + 990 TL/ay | [HTML](html/optik.html) |
| 💐 [Çiçekçi, Hediyelik & Hobi](cicek_hediye.md) | Online Sipariş Sitesi (Aynı Gün Teslimat), Sipariş & Teslimat Paneli, Özel Gün Hatırlatma Servisi | 17.900 TL + 890 TL/ay | [HTML](html/cicek_hediye.html) |
| 📱 [Telefon, Elektronik & Teknik Servis](teknoloji_servis.md) | Teknik Servis Takip Sistemi (QR Fiş), Servis & Mağaza Web Sitesi, Online Arıza Kaydı & Ön Fiyat | 17.900 TL + 890 TL/ay | [HTML](html/teknoloji_servis.html) |
| 📸 [Düğün, Organizasyon & Fotoğraf](organizasyon_foto.md) | Online Müsaitlik Takvimi & Kaporalı Rezervasyon, Portfolyo Web Sitesi (Galeri & Video), Dijital Davetiye & Katılım (LCV) Sayfası | 19.900 TL + 990 TL/ay | [HTML](html/organizasyon_foto.html) |
| 🖨️ [Matbaa, Tabela & Kırtasiye](matbaa_kirtasiye.md) | Online Sipariş & Dosya Yükleme, Anlık Fiyat Hesaplayıcı, Matbaa/Kırtasiye Web Sitesi | 17.900 TL + 890 TL/ay | [HTML](html/matbaa_kirtasiye.html) |
| ✈️ [Seyahat, Tur, Transfer & Taksi](turizm_seyahat.md) | Tur & Paket Kataloğu + Online Rezervasyon, Çok Dilli Acente Sitesi, Transfer/Taksi Rezervasyon Formu | 21.900 TL + 1.090 TL/ay | [HTML](html/turizm_seyahat.html) |
| 🚚 [Nakliyat, Kargo & Lojistik](nakliyat_lojistik.md) | Nakliyat Web Sitesi + Yerel SEO, Online Fiyat Teklifi Formu, Görüntülü Ekspertiz Randevusu | 19.900 TL + 990 TL/ay | [HTML](html/nakliyat_lojistik.html) |
| 🏭 [Üretim, Sanayi & Toptan](uretim_toptan.md) | Çok Dilli Kurumsal Site (İhracat Odaklı), Bayi / B2B Sipariş Portalı, Dijital Ürün Kataloğu & Teknik Föyler | 29.900 TL + 1.490 TL/ay | [HTML](html/uretim_toptan.html) |
| 🏪 [Diğer İşletmeler](diger.md) | Online Talep / Randevu Formu | 19.900 TL + 990 TL/ay | [HTML](html/diger.html) |

## Sık itirazlar ve cevaplar

**"Instagram'ım var, yetiyor."**  
Instagram'da sadece sizi zaten takip edenler görüyor. Google'da "[bölge] [hizmet]" diye arayan yeni müşteri ise web sitesi ve Google profili olan rakibe gidiyor. Site, Instagram'ı da besler: tek tıkla randevu/sipariş, menü, fiyat listesi orada durur.

**"Pahalı."**  
Aylık maliyeti günlük bir çay-simit parasına bölün; ayda [X] yeni müşteri kazandırması yeterli. Başlangıç paketiyle küçük başlayıp sonuç gördükçe büyütebiliriz.

**"Daha önce yaptırdım, işe yaramadı."**  
Çoğu site yapılıp bırakılıyor. Biz siteyi Google profili, yorum toplama ve randevu/sipariş sistemiyle birlikte kuruyor, ilk 3 ay sonuçları (arama, tıklama, talep sayısı) birlikte ölçüyoruz.

**"Zamanım yok."**  
Sizden sadece 15 dakikalık bir görüşme ve birkaç fotoğraf istiyoruz; gerisini biz hazırlıyoruz. Sistem kurulduktan sonra telefonla randevu/sipariş trafiği azaldığı için zaman kazandırıyor.

**"Düşüneyim."**  
Tabii. Kararınızı kolaylaştırmak için size özel kısa bir örnek hazırlayıp göndereyim mi? Bakıp beğenmezseniz hiçbir yükümlülüğünüz olmaz. [Gün] günü tekrar yazabilir miyim?

**"Müşterim zaten mahalleden, internete ihtiyacım yok."**  
Mahalleye yeni taşınanlar ve yoldan geçenler de önce Google'a bakıyor. Mevcut müşteriniz için de online randevu/sipariş ve hatırlatma, gelme sıklığını artırıyor.

## Satış akışı önerisi

1. **İlk mesaj** (WhatsApp, kısa ve kişisel) – işletmeye özel tespiti (ör. "siteniz açılmıyor") söyleyin.
2. **Örnek gösterin** – ilgilenirse 2 dakikalık ekran görüntüsü veya demo link.
3. **15 dakikalık görüşme** – ihtiyaçları dinleyin, çözüm odaklı teklifi (B) kullanın.
4. **Teklif** – işletmeye özel HTML teklifi PDF olarak gönderin; tek paket önerin, iki alternatif bırakın.
5. **Takip** – 3-4 gün sonra tek bir hatırlatma; "RET" diyen veya ilgilenmeyeni tekrar aramayın.

## Mevzuat hatırlatması

Bu liste kamuya açık işletme kayıtlarından (harita verileri) üretilmiştir. İşletmelere ticari ileti (WhatsApp, SMS, e-posta) gönderirken 6563 sayılı Elektronik Ticaret Kanunu ve İleti Yönetim Sistemi (İYS) kurallarını, şahıs işletmelerinin bilgileri için KVKK'yı dikkate alın: kısa ve kişisel yazın, toplu/otomatik gönderim yapmayın, 'RET' diyenleri bir daha aramayın. Sağlık, avukatlık, alkollü içki gibi reklamı kısıtlı sektörlerde mevzuata uygun içerik önerin.
