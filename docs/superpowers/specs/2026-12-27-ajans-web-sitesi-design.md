# Fonz Dijital web sitesi: tasarım paketi ve plan

**İstek:** Ajansın kendi web sitesi; 10k-websites becerisi ve 21st.dev'den ilhamla, profesyonel, canlıda.
**Kararlar kullanıcı adına verildi** ("Senin dediğin olsun"); 21st.dev bu ortamdan açılmadı, ilham yalnız arama
sonuçlarındaki bileşen adlarından (bento, spotlight kart, marquee) alındı, kod alınmadı.

## 1. Fikir
Tek fikir: **dükkânın ışığı.** Müşteri işletmeyi önce telefonunda arar; internette ışığı yanmayan dükkân kapalı sanılır.
Açılış filmi akşam çarşısında kapalı kepenkleri, sonra tek tek yanan dükkânları gösterir. Sayfa geceden sabaha ilerler.

## 2. Yaklaşımlar
1. **Ayrı statik site, aynı Firebase projesinde ikinci Hosting sitesi (seçilen):** uygulamanın adresi ve müşteri linkleri değişmez.
2. Uygulamanın kök adresine koymak: ekibin giriş adresi ve gönderilmiş linkler etkilenir. Elendi.
3. Hostinger (becerinin önerisi): bağlı değil ve ücretli. Elendi.
Film: becerinin istediği Higgsfield bağlı değil; sahne Blender ile burada çizildi, ücretsiz.

## 3. Görünüm
- Renkler: akşam `#1b2646`, gece gölgesi `#131b35`, sıva `#e6ebf3`, kâğıt `#f7f9fc`, vitrin ışığı `#ffc766`, tente kırmızısı `#b3261e`, mürekkep `#18213d`.
- Yazı: başlıklar **Tilt Warp** (dükkân tabelası harfleri için çizilmiş), metin **Figtree**. İkisi de siteyle gelir.
- İmza öğe: tente. Bölüm geçişlerinde bir kez, tabela önizlemesinde bir kez kullanılır.
- Vurgu rengi yalnız ana düğmede ve yanan ışıkta.

## 4. Açılış bantları (sahne 560vh)
| Bant | Aralık | Film | Yazı | Giriş |
|---|---|---|---|---|
| 1 | 0–.20 | Kepenkler kapalı | Müşteriniz sizi önce telefonunda arıyor. | yüklenirken belirir |
| 2 | .24–.43 | Komşu fırın yanar | Bulamazsa ışığı yanan yere gidiyor. | kelimeler tabela gibi kırpışarak yanar |
| 3 | .48–.66 | "Sizin Dükkân" kepengi açılır | Sizin ışığınızı da yakalım. | kepenk gibi aşağıdan yukarı açılır |
| 4 | .80–1 | Bütün sokak yanar | İnternette de açık olun. + düğme | kelime kelime yükselir |

Telefon, dikey tablet ve azaltılmış harekette film inmez: yanan sokağın dikey karesi ve 4. bandın yazısı görünür.

## 5. Bölümler
1. **Tabelanızı deneyin** (tek etkileşimli an): ad ve sektör seçilir; tabela, telefon önizlemesi ve o sektöre kurulanlar değişir. Ad forma taşınır.
2. **Neleri kuruyoruz:** farklı boyda kutular (web sitesi, Google haritası, WhatsApp, randevu/sipariş, bakım).
3. **Her şey sizin adınıza:** alan adı, site, hesaplar; ayrılmak isterseniz ne olur.
4. **Nasıl ilerliyor:** dört adım (gerçek sıra).
5. **Sorular.**
6. **Teklif isteyin:** form (tek hedef). 7. Alt bilgi.
Müşteri yorumu, sayı ve referans yazılmaz: elde gerçek veri yok. Telefon, e-posta ve fiyat yayımlanmaz (kullanıcıya sorulacak).

## 6. Başvuru yolu
Site → Firestore `basvurular/{elle-…}` (SDK'sız tek REST isteği). Yapılandırma `/__/firebase/init.json`.
Kurallar: alanlar ve boyları sabit, sunucu saati; aynı istekte `basvuruGunleri/{gün}` sayacı 1 artar, **günde en çok 200**
(ücretsiz kota ekibin uygulamasına kalsın). Yalnız ekip okur ve siler.
Uygulama: Takip ekranının üstünde "Web sitesinden gelenler"; Ara, WhatsApp, **Takibe al**, Sil. Menüde sayı rozeti.

## 7. Plan
1. Kurallar, depo ve Takip ekranı (test önce). 2. Film. 3. `site/` (düz HTML, CSS, JS). 4. Denetim: 375/1280/1440, form, kaydırma,
hızlı kaydırma (120/240/360), en kötü piksel kontrastı ≥ 3,5, taşma, az hareket, film yokken, konsol. 5. İkinci Hosting sitesi, iş akışı, canlı denetim.

## 8. Kapı
Sitede uzun çizgi, basmakalıp söz ve doğrulanamayan iddia bulunmaz.
