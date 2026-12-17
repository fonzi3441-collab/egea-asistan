# İşletme Radarı Web Uygulaması – Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** İşletme Radarı'nı Firebase Hosting'de (Spark) canlı çalışan, Google girişli, telefona kurulabilen bir web uygulaması yapmak.

**Architecture:** GitHub Actions'ta Python hattı tüm Türkiye için Overture verisini işleyip ilçe başına JSON paketleri üretir. Hat, mevcut `radar` paketini aynen kullanır. Vite + Preact uygulaması bu paketleri Hosting'den okur. Ajansa bağlı metinleri (fiyat, mesaj, teklif) tarayıcıda üretir. Takip, ayar ve ekip verisini Firestore'da tutar.

**Tech Stack:**
- Python 3.10+, pyarrow, shapely 2 (yalnız veri hattı);
- Node 22, Vite, Preact, Vitest, Firebase JS SDK, Leaflet, ExcelJS, vite-plugin-pwa;
- firebase-tools (emülatör ve yayın), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-firebase-web-uygulamasi-design.md`

## Global Constraints

- Arayüz dili Türkçedir; kullanıcıya görünen her metin Türkçe olur.
- Firebase Spark planı: Cloud Functions yok, Storage yok, sunucu kodu yok.
- Repoya e-posta, proje kimliği, servis hesabı JSON'u ve gerçek tarama çıktısı girmez. `FIREBASE_SERVICE_ACCOUNT` ve `SAHIP_EPOSTA` yalnızca GitHub Secrets'tadır. Kurallarda yer tutucu `__SAHIP_EPOSTA__` kullanılır.
- `radar` paketi ve CLI Python 3.10 ile çalışmaya devam eder. Shapely yalnızca `radar/veri_paketi.py` içinde, fonksiyon içinde içe aktarılır; CLI'ye bağımlılık eklenmez.
- Veri yolları değişmez: `/veri/surum.json` (no-cache) ve `/veri/<paket>/...` (immutable). `<paket>` = `<overture-sürümü>-<6 hex hat özeti>`.
- Takip anahtarı = Overture UUID'sinin tireleri atılmış ilk 16 karakteri.
- Puan eşikleri: Sıcak ≥ 70, Ilık 50–69, Soğuk < 50. Varsayılan `min_guven` = 0.4.
- Service worker `/__/` altındaki adreslere asla karışmaz (Firebase'in ayrılmış yolları).
- Commit iletileri şu iki satırla biter: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` ve `Claude-Session: https://claude.ai/code/session_01XBZePh9oHGjh4ghqWy2VL7`. Çalışma dalı: `claude/vibrant-cori-22rax7`.

## Review Focus

1. **Türkçe harf ve büyük-küçük harf:** "IZMIR", "izmir", "İzmir" ve "kazimdirik" ile "Kazımdirik Mahallesi" aynı sonucu bulmalı. Test: Task 4 `ara: Türkçe harf duyarsız`.
2. **Aynı mahalle adı birçok ilçede:** "Cumhuriyet" gibi bir arama sessizce yanlış yeri seçmemeli. Tüm eşleşmeler "— İlçe, İl" etiketiyle listelenmeli; ikinci kelime ("cumhuriyet bornova") sıralamayı daraltmalı. Test: Task 4 `ara: aynı ad farklı ilçeler`.
3. **İlçe sınırına yakın yarıçap araması:** iki ilçenin dosyası da yüklenmeli ve aynı kimlik iki kez listelenmemeli. Test: Task 4 `tara: nokta iki ilçeyi kapsar`.
4. **Cep telefonu olmayan veya 444/0850 numaralı işletme:** WhatsApp düğmesi çıkmamalı, "Ara" çalışmalı. Yabancı numara olduğu gibi gösterilmeli. Test: Task 3 `telefon` ve Task 6 `IsletmeKarti: cep yoksa WhatsApp yok`.
5. **İzinsiz hesap ve ajans ayarı yok:**
   - İzinsiz hesap uygulamayı çökertmemeli; "izin yok" ekranı ve çıkış düğmesi görünmeli.
   - Ajans adı varsayılan yer tutucudaysa mesaj ve teklifte "[Ajansınızın Adı]" kalır. Uygulama bunu üstte uyarıyla söylemeli.
   - Testler: Task 5 `oturum: izinsiz` ve Task 6 `ajans ayarı uyarısı`.

---

### Task 1: Sınır ataması (il / ilçe / mahalle)

**Files:**
- Create: `radar/veri_paketi.py` (bu görevde yalnız `SinirAtayici`)
- Create: `requirements-veri.txt` (`shapely>=2.0,<3`)
- Test: `tests/test_veri_paketi.py`

**Interfaces:**
- Consumes:
  - `radar.konum.BolgeDizini` (`kayitlar`: dict listesi, alanlar `id, ad, tur, sinif, lon, lat, ilce, il`);
  - `BolgeDizini.en_yakin(lat, lon, azami_m, turler)`;
  - `radar.konum.kisa_ad`;
  - `Overture.tema("divisions","division_area").grup_tablosu(...)` ve `.kesisen_gruplar(kutu)`.
- Produces: `SinirAtayici(iller, ilceler, mahalleler, koyler, dizin=None)`. Her liste elemanı
  `(ad: str, ust: str, geom: shapely.Geometry, kara: bool)` biçimindedir; ilçelerde `ust` il adıdır, mahallelerde
  ilçe adıdır.
  - `SinirAtayici.overture(ov, dizin, kutu, log) -> SinirAtayici`
  - `ata(lon: np.ndarray, lat: np.ndarray) -> list[tuple[str, str, str]]`: her nokta için `(il, ilce, mahalle)`; bulunamayan alan `""` olur.

- [ ] **Step 1: Failing tests** (`pytest.importorskip("shapely")`):
  - `test_ata_ic_ice_poligonlar`: kare il ⊃ iki ilçe ⊃ mahalleler. Beklenen: `("İzmir","Bornova","Kazımdirik")`.
  - `test_resmi_mahalle_once_sonra_kucuk`: aynı noktayı iki mahalle poligonu kapsıyor. Adı "…Mahallesi" olan küçük
    olmasa da kazanır; ikisi de resmiyse küçük alan kazanır. Dönen ad `kisa_ad` ile kısaltılmıştır.
  - `test_kara_once_deniz_sonra`: deniz (kara=False) ilçe poligonu yalnız karaya düşmeyen noktada seçilir.
  - `test_mahalle_yoksa_koy_sonra_en_yakin`: önce köy poligonu, o da yoksa `dizin.en_yakin` (1500 m), o da yoksa `""`.
  - `test_turkiye_disi_bos`: hiçbir ilçeye düşmeyen nokta için `("","","")`.
- [ ] **Step 2:** `pytest tests/test_veri_paketi.py -q` çalıştırılır. Beklenen: FAIL (modül yok).
- [ ] **Step 3: `SinirAtayici` yazılır.**
  - Her seviye için `shapely.STRtree` kurulur. `tree.query(points, predicate="within")` çiftleri, seviye
    anahtarına göre sıralanır; anahtarlar: il/ilçe için `(0 if kara else 1, alan)`, mahalle için
    `(0 if resmi else 1, alan)`. `np.lexsort` + `np.unique(return_index=True)` ile her noktanın en iyisi seçilir.
  - İlçesi bulunamayan noktada il de boş bırakılır.
  - `overture()`:
    - `division_area` satır gruplarını `TR` ve `subtype ∈ {region, county, neighborhood, macrohood, locality}` ile
      süzer;
    - adları ve üstleri `dizin.kayitlar`'dan id ile alır (county → `il`, mahalle → `ilce`);
    - geometriyi `shapely.from_wkb` ile çevirir.
- [ ] **Step 4:** `pytest tests/test_veri_paketi.py -q`. Beklenen: 5 passed.
- [ ] **Step 5: Commit** (`radar/veri_paketi.py requirements-veri.txt tests/test_veri_paketi.py`): "Veri paketi: il/ilçe/mahalle sınır ataması".

### Task 2: Türkiye veri paketi üretimi

**Files:**
- Modify: `radar/veri_paketi.py`
- Create: `veri_hazirla.py`
- Modify: `.gitignore` (`build/`)
- Test: `tests/test_veri_paketi.py`

**Interfaces:**
- Consumes:
  - Task 1 `SinirAtayici`;
  - mevcut `satirdan_isletme`, `_hazirla(bilgi)`, `birlestir`, `sektor_belirle`, `haric_nedeni`,
    `ortak_site_zincirleri`, `skor_hesapla`, `slug`, `kisa_ad`.
- Produces (Task 4 bu biçimi okur):
  - `ALANLAR = ["id","ad","s","k","lat","lon","m","a","t","e","w","wt","es","os","so","pl","dz","g","d","p"]`
  - `HARIC_ALANLAR = ["id","ad","s","k","lat","lon","m","h"]`
  - İlçe dosyası: `{"v":1,"paket","kod":"izmir/bornova","ilce","il","mahalleler":[ad...],"alanlar","kayitlar":[[...]],"haric_alanlar","haric":[[...]]}`
    - `m`: `mahalleler` içindeki sıra, yoksa -1.
    - `t`: E.164 listesi.
    - `so`, `pl`, `dz`: `{ad: url}` (sosyal / platform / rehber).
    - `wt`: `"kendi"|"ucretsiz"|""`.
    - `es`, `os`: URL veya `""`.
    - `g`: 2 basamak veya null.
    - `d`: `""|"gecici_kapali"`.
    - `p`: int.
    - Kayıtlar `p` azalan sıradadır.
  - `bolgeler.json`: `{"v":1,"paket","overture","tarih","iller":[[kod,ad,bbox]],"ilceler":[[kod,ad,il_kodu,bbox,hedef,haric,bayt]],"mahalleler":{ilce_kodu:[[ad,hedef]]}}`. Buradaki mahalle sırası ilçe dosyasındakiyle aynıdır.
  - `surum.json`: `{"paket","overture","tarih","sayilar":{"hedef","haric","ilce"}}`
  - `paket_kimligi(overture_surum: str) -> str`: `radar/*.py`, `radar/kaynaklar/*.py` ve `veri/*.yaml` içeriğinin sha1'inin ilk 6 hex'i, başında sürüm.
  - `paket_uret(ov, cikti: Path, bilgi, ayar, log, is_parcacigi=4, kutu=TR_KUTU, il_suzgeci: str|None=None) -> dict` (surum.json içeriği)
  - CLI: `python veri_hazirla.py --cikti build/veri [--overture-surum S] [--il izmir] [--is N] [--paket-kimligi]`. Son seçenek yalnız kimliği yazar; CI önbellek anahtarı için kullanır.

- [ ] **Step 1: Failing tests:**
  - `test_ilce_paketi_bicimi`: sentetik `Isletme` listesi (biri zincir, biri kalıcı kapalı, iki yinelenen) →
    - kalıcı kapalı atılır;
    - yinelenenler tek kayıt olur;
    - zincir `haric`e gider;
    - satır uzunlukları `ALANLAR`/`HARIC_ALANLAR` ile aynıdır;
    - `id` 16 karakterdir;
    - `p` azalan sıradadır.
  - `test_puan_cli_ile_ayni`: aynı kayıtlar için `p` = `skor_hesapla` (site denetimi yokken).
  - `test_bolgeler_ve_surum_yazimi`: iki ilçeli sahte üretimde `bolgeler.json` ilçe sayıları, mahalle sırası ve
    `surum.json` doğru; dosya yolu `ilce/<il>/<ilce>.json`.
  - `test_ayni_slug_cakismasi`: aynı il içinde slug'ı çakışan iki ilçe `-2` ekiyle ayrılır.
  - `test_paket_kimligi_degismez`: aynı girdiyle aynı kimlik; `veri/*.yaml` değişince farklı kimlik.
- [ ] **Step 2:** testler çalıştırılır. Beklenen: FAIL.
- [ ] **Step 3: Uygulama.**
  - Aşama 1 (`ProcessPoolExecutor`, satır grubu başına):
    - satırlar okunur → `satirdan_isletme` → ham alanlar dict olarak toplanır;
    - ana süreç `SinirAtayici.ata` ile atar;
    - her kayıt `semt/ilce/il` ile `tmp/<ilce_kodu>.jsonl`'e eklenir (aç-ekle-kapat).
  - Aşama 2 (ilçe başına süreç havuzu): CLI'nin `tara()` adım sırasıyla işlenir:
    - `hazirla` → `birlestir` → `sektor_belirle`/`haric_nedeni(min_guven=ayar)`;
    - `ortak_site_zincirleri` → `site_degerlendirme = degerlendirme(None, web_turu)` → `skor_hesapla`;
    - sıkıştırılmış satırlar yazılır.
  - Ayrıntılar:
    - JSON `separators=(",",":")`, `ensure_ascii=False`;
    - koordinatlar 5 basamak;
    - geçici dosyalar en sonda silinir.
- [ ] **Step 4:** `pytest -q` (tüm Python testleri). Beklenen: hepsi geçer.
- [ ] **Step 5: Gerçek ölçüm.**
  - `python veri_hazirla.py --cikti build/veri --il izmir` çalıştırılır. Beklenen:
    - Bornova dosyasında Kazımdirik hedef sayısı, CLI'nin (`--kaynak overture --site-kontrol-yok`) Kazımdirik
      sonucuyla ±%3 içinde;
    - süre ve boyut not edilir.
  - Ardından tam Türkiye çalıştırılır. Süre, toplam boyut, en büyük 5 dosya ve mahalle atanma oranı (poligon / köy /
    en yakın / yok) not edilir.
- [ ] **Step 6: Commit:** "Veri paketi: Türkiye geneli ilçe dosyaları ve bölge dizini".

### Task 3: Web iskeleti ve Python mantığının birebir JS karşılığı

**Files:**
- Create:
  - `web/package.json`, `web/vite.config.js`, `web/index.html`;
  - `web/scripts/bilgi-hazirla.mjs`: `veri/sektorler.yaml` + `veri/kurallar.yaml` → `web/src/uretilen/bilgi.json`; gitignore'lu; `predev`/`prebuild`/`pretest` çalıştırır.
- Create: `web/src/lib/metin.js`, `telefon.js`, `ayarlar.js`, `fiyat.js`, `sektor.js`, `mesaj.js`, `skor.js`, `sektorSablon.js`
- Create:
  - `radar/parite.py`: `python -m radar.parite web/test/parite.json`;
  - `web/test/parite.json` (üretilmiş, commit'lenir);
  - `web/test/parite.test.js`, `tests/test_parite.py`.

**Interfaces:**
- Produces (JS):
  - `kucuk(s)`, `sade(s)`, `slug(s)`, `guzelAd(ad)`, `kisaAd(ad)`;
  - `telefon(e164) -> {e164, ulusal, gorunen, mobil, ozel}`, `whatsappLinki(tel, mesaj)`, `telLinki(tel)`, `tercihEdilen(telefonlar)`;
  - `VARSAYILAN_AYAR`, `ayarBirlestir(taban, ust)`, `ajansAyarliMi(ayar)`;
  - `paketFiyatlari(sektor, ayar)`, `para(x, birim)`, `geriDonusAyi(kurulum, aylik, kazanc)`, `paketTablosu(sektor, ayar, onerilen, bolge)`, `onerilenPaketId(kayit, ayar)`;
  - `sektorler`, `sektor(id)`, `durumAnahtarlari(kayit)`, `cozumOner(kayit, bolge, adet)`;
  - `durumCumlesi(kayit)`, `mesajOlustur(kayit, sektor, ayar, bolge)`, `takipMesaji(sektor)`;
  - `oncelik(p) -> "sicak"|"ilik"|"soguk"`, `siteDegerlendirme(kayit)`, `siteSonucuUygula(kayit, "acilmadi"|"aciliyor")`;
  - `sektorBolumleri(sektor, ayar) -> {nedenSimdi, sorunlar, cozumler, A, B, C, D, E}`, `ITIRAZLAR`.
- Kayıt nesnesi (Task 4 üretir, burada tüketilir): Task 2'deki alan adları + `ilce`, `il`, `mahalle`, `kod`, `site` (`null` | `"acilmadi"` | `"aciliyor"`).

- [ ] **Step 1: Failing tests.** `radar/parite.py` şu verileri JSON'a döker:
  - `VARSAYILAN`, `ITIRAZLAR`;
  - her sektör için `paket_fiyatlari` (varsayılan ve %37 artırılmış özel fiyat);
  - 12 örnek kayıt için:
    - `cozum_oner` id listesi, `durum_cumlesi`, `mesaj_olustur` (varsayılan ve dolu ajans);
    - `onerilen_paket_id`, `teklif_baglami` alt kümesi (paketler, önerilen, roi).
    - Örnekler şunları kapsar: site yok/var/ücretsiz, eski business.site, e-postadan site, platform, yalnız Instagram,
      hiçbiri, geçici kapalı.
  - 15 ham telefon için `normalize`;
  - 10 ad için `guzel_ad`;
  - 5 ad için `kisa_ad`.
  - `parite.test.js` her biri için JS çıktısının birebir eşitliğini dener.
  - `test_parite.py` commit'teki dosyanın güncel olduğunu (yeniden üretip karşılaştırarak) dener.
- [ ] **Step 2:** `cd web && npm test`. Beklenen: FAIL (modüller yok).
- [ ] **Step 3: Modüller yazılır.**
  - Python fonksiyonları aynen taşınır.
  - `kucuk`, Türkçe `I→ı`, `İ→i` dönüşümü yapar.
  - `para`, binlik ayırıcı olarak nokta kullanır.
  - Yuvarlama `max(taban, round(x/adim)*adim - eksi)`'dir. Python `round` banker yuvarlamasıdır: `.5` durumunda çifte
    yuvarlanır; JS'de bu açıkça yazılır.
- [ ] **Step 4:** `npm test` ve `pytest tests/test_parite.py`. Beklenen: PASS.
- [ ] **Step 5: Commit:** "Web: iskelet ve Python ile birebir aynı fiyat/çözüm/mesaj mantığı".

### Task 4: Veri okuma, bölge arama ve tarama

**Files:**
- Create: `web/src/lib/konum.js`, `bolgeler.js`, `veri.js`, `tarama.js`
- Test: `web/test/konum.test.js`, `bolgeler.test.js`, `tarama.test.js`. Fikstürler `web/test/fikstur/`: iki ilçeli küçük paket, Task 2 biçiminde.

**Interfaces:**
- Consumes: Task 2 dosya biçimi; Task 3 `sade`, `kisaAd`, `telefon`, `tercihEdilen`, `oncelik`.
- Produces:
  - `koordinatCoz(metin) -> [lat, lon] | null`
  - `haritaLinkiCoz(url) -> {lat, lon, yaricap, ad} | {ad} | {kisaLink:true} | null`
  - `mesafeM(lat1, lon1, lat2, lon2)`
  - `class BolgeDizini { constructor(bolgelerJson); ara(metin, adet=8) -> Oneri[] }`
    - `Oneri = {tur:"il"|"ilce"|"mahalle", etiket, il, ilce?, mahalle?, ilKod, ilceKod?, mIndeks?, hedef}`
  - `veriKaynagi(tabanUrl="/veri")`, şu metotlarla:
    - `.surum()`;
    - `.bolgeler() -> BolgeDizini`;
    - `.ilce(kod) -> {kod, ilce, il, mahalleler, kayitlar: Kayit[], haric: Haric[]}`: dizilerden nesneye çevrilmiş; `ilce`, `il`, `mahalle`, `kod` doldurulmuş.
  - `taramaPlani(hedef, dizin) -> {ilceKodlari, tahminiBayt, onayGerekir}`. Onay şu durumlarda gerekir: il hedefi, 8'den fazla dosya ya da 15 MB üstü.
  - `tara(hedef, {sektorler, kaynak, ilerleme}) -> Sonuc`
    - `hedef = {tur:"mahalle", ilceKod, mIndeks} | {tur:"ilce", ilceKod} | {tur:"il", ilKod} | {tur:"nokta", lat, lon, yaricap}`
    - `Sonuc = {etiket, hedef, kayitlar, haric, ozet:{hedef, webYok, webVar, sicak, ilik, soguk, mobil, eposta, haric}, paket, tarih}`. `kayitlar` `p` azalan sıradadır.

- [ ] **Step 1: Failing tests:**
  - `koordinatCoz`: "38.4662, 27.2192" → [38.4662, 27.2192]; "38,4662 27,2192" → aynı; "27.2192, 38.4662" sıra
    düzeltilmez (iki değer de ≤90); "abc" → null.
  - `haritaLinkiCoz`: `!3d…!4d…` ve `@lat,lon,15z` linkleri; `maps.app.goo.gl/x` → `{kisaLink:true}`; yarıçap zoom'dan
    hesaplanır, 300–5000 m arasında kalır.
  - `ara: Türkçe harf duyarsız`: "IZMIR", "izmir", "İzmir" ilk öneride `il` İzmir; "kazimdirik" ve "Kazımdirik
    Mahallesi" → mahalle Kazımdirik.
  - `ara: aynı ad farklı ilçeler`: "cumhuriyet" iki ilçeden iki öneri döndürür; "cumhuriyet bornova" ilk sırada
    Bornova'yı verir.
  - `tara: mahalle`: yalnız `m` eşleşen kayıtlar gelir; `ozet` sayıları doğrudur.
  - `tara: sektör süzgeci`: yalnız seçili sektörler gelir.
  - `tara: nokta iki ilçeyi kapsar`: iki dosya yüklenir, aynı id bir kez gelir, mesafe dışı kayıtlar elenir.
  - `taramaPlani: il onay ister`.
- [ ] **Step 2:** `npm test`. Beklenen: FAIL.
- [ ] **Step 3: Uygulama.**
  - `ara` puanı: tam eşleşme 3, önek 2, içerir 1; her fazladan kelimenin ilçe/il adıyla eşleşmesi +2; türe göre il
    +0,5, ilçe +0,4; `log10(hedef+1)*0,1`.
  - Fetch `fetch(url)` iledir; sıkıştırmayı Hosting yapar. `ilerleme(yuklenen, toplam)`.
- [ ] **Step 4:** `npm test`. Beklenen: PASS.
- [ ] **Step 5: Commit:** "Web: bölge arama, veri okuma ve tarama".

### Task 5: Depo katmanı (yerel ve Firestore), oturum ve Firestore kuralları

**Files:**
- Create: `web/src/depo/index.js`, `web/src/depo/yerel.js`, `web/src/depo/firebase.js`
- Create: `firebase.json`, `firebase/firestore.rules.sablon`, `scripts/kurallari-hazirla.mjs` (`--eposta` → `build/firestore.rules`)
- Test: `web/test/depo-yerel.test.js`, `web/test-kurallar/kurallar.test.js` (`npm run test:kurallar`, emülatörle)

**Interfaces:**
- Produces: `depoOlustur() -> Promise<Depo>`.
  - `/__/firebase/init.json` varsa Firebase kullanılır.
  - Yoksa:
    - geliştirmede (`import.meta.env.DEV` veya `VITE_YEREL=1`) yerel mod;
    - üretimde `Error("firebase-yapilandirma-yok")`.
  - `Depo` arayüzü:
    - Oturum ve ekip:
      - `mod: "firebase"|"yerel"`
      - `oturumDinle(cb)`: `cb({durum:"yukleniyor"|"giris"|"izinsiz"|"hazir", kullanici:{eposta, ad, foto}|null, rol:"sahip"|"uye"|null})`
      - `girisYap()`, `cikisYap()`
      - `ekipDinle(cb)`, `uyeEkle(eposta)`, `uyeSil(eposta)`
    - Ayarlar ve takip:
      - `ayarlariDinle(cb)`, `ayarlariKaydet(ayar)`
      - `takipleriDinle(cb)`: `Map<id, Takip>`
      - `takipKaydet(id, {durum, not}, ozet)`
      - `Takip = {durum, not, ozet:{ad, sektor, tel, ilce, mahalle, il}, guncelleyen, guncelleme, gecmis:[{durum, kim, zaman}] (son 20)}`
    - Tarama ve teklif:
      - `taramaEkle(t)`, `taramalariGetir(adet=20)`
      - `teklifNumarasiAl() -> "TKL-2026-0001"`
      - `teklifKaydet(teklif)`
- Kural davranışı:
  - **Sahip:** `request.auth.token.email.lower() == '__SAHIP_EPOSTA__'` ve `email_verified`.
  - **Üye:** `exists(izinliler/<e-posta küçük harf>)`.
  - **izinliler:** sahip ve üye okur; yalnız sahip yazar.
  - **Ortak koleksiyonlar:** `ayarlar`, `takip`, `taramalar`, `teklifler`, `sayaclar` koleksiyonlarını izinliler okur ve yazar.
  - **Belge doğrulaması:** takip `durum` izinli listede olmalı, `not` ≤ 2000 karakter, belge ≤ 50 alan.
  - Diğer her yol reddedilir.

- [ ] **Step 1: Failing tests:**
  - Yerel depo:
    - takip kaydı → dinleyici günceller;
    - `gecmis` 20 ile sınırlı;
    - teklif numarası 0001, 0002 diye artar;
    - yıl değişince sıfırlanır.
  - Kurallar (emülatör):
    - `oturum: izinsiz`: yabancı hesap `takip` okuyamaz/yazamaz ve `izinliler/kendisi` okuyamaz;
    - doğrulanmamış e-postalı sahip reddedilir;
    - sahip `izinliler` yazar, üye yazamaz;
    - üye `takip` yazar;
    - geçersiz `durum` reddedilir;
    - `foo/bar` reddedilir.
- [ ] **Step 2:** `npm test` ve `npm run test:kurallar`. Beklenen: FAIL.
- [ ] **Step 3: Uygulama.**
  - Firebase modu:
    - `authDomain = location.host`;
    - `initializeFirestore(..., {localCache: persistentLocalCache({tabManager: persistentMultipleTabManager()})})`;
    - Google girişi açılır pencereyle; `auth/popup-blocked` hatasında veya kurulu PWA'da (`display-mode: standalone`)
      `signInWithRedirect`.
  - Erişim:
    - `izinliler/<eposta>` okunur;
    - `permission-denied` → `izinsiz`;
    - belge yoksa `rol:"sahip"` ile yazmayı dener: başarılıysa sahip, reddedilirse `izinsiz`.
  - Sayaç `runTransaction` ile artar.
- `firebase.json`:
  - `public: web/dist`;
  - başlıklar: `/veri/surum.json`, `/index.html`, `/sw.js` için `no-cache`; `/assets/**` ve `/veri/**` için `public, max-age=31536000, immutable`;
  - `firestore.rules: build/firestore.rules`;
  - emülatör portu 8080.
- [ ] **Step 4:** testler. Beklenen: PASS.
- [ ] **Step 5: Commit:** "Web: yerel/Firestore depo, Google girişi ve erişim kuralları".

### Task 6: Arayüz – giriş, Tara, Sonuç, kartlar, harita, sektörler, takip, ayarlar

**Files:**
- Create:
  - `web/src/main.jsx`, `web/src/ui/Uygulama.jsx` (hash yönlendirme: `#/`, `#/sonuc`, `#/takip`, `#/sektorler`, `#/ayarlar`, `#/teklif/<id>`);
  - `ui/GirisEkrani.jsx`, `ui/TaraEkrani.jsx`, `ui/SonucEkrani.jsx`, `ui/IsletmeKarti.jsx`, `ui/IsletmeDetay.jsx`;
  - `ui/HaritaGorunumu.jsx` (Leaflet sonradan yüklenir), `ui/SektorCozumleri.jsx`, `ui/TakipEkrani.jsx`, `ui/AyarlarEkrani.jsx`;
  - `web/src/stil.css`.
- Test: `web/test/ui.test.jsx` (Vitest + @testing-library/preact, jsdom)

**Interfaces:**
- Consumes: Task 3 lib, Task 4 `tara`/`BolgeDizini`/`veriKaynagi`, Task 5 `Depo`.
- Produces: `IsletmeKarti({kayit, ayar, takip, onTakip, onTeklif})`, `SonucEkrani({sonuc, ayar, takipler, depo})`. Task 7 teklif düğmesine bağlanır.

- [ ] **Step 1: Failing tests:**
  - `IsletmeKarti: cep yoksa WhatsApp yok`: yalnız sabit hatlı kayıtta WhatsApp bağlantısı yoktur, `tel:` bağlantısı vardır.
  - `IsletmeKarti: cep varsa wa.me + mesaj`: bağlantı `https://wa.me/90532…?text=` ile başlar; mesajda firma adı vardır.
  - `IsletmeKarti: çözüm ve fiyat`: ilk 3 çözüm adı ve önerilen paket fiyatı görünür.
  - `SonucEkrani: sekmeler`:
    - "Sitesi Yok (n)" ve "Sitesi Var (n)" sayıları `ozet`le aynı;
    - süzgeç "sıcak" yalnız p≥70'i bırakır;
    - 120 kayıtta ilk çizimde 50 kart görünür.
  - `ajans ayarı uyarısı`: varsayılan ayarda "Ajans bilgilerinizi girin" uyarısı ve Ayarlar bağlantısı görünür.
  - `GirisEkrani: izinsiz`: "Bu hesabın erişim izni yok" metni ve "Çıkış yap" düğmesi görünür.
- [ ] **Step 2:** `npm test`. Beklenen: FAIL.
- [ ] **Step 3: Arayüz yazılır.**
  - Önce mobil tasarlanır. Alt menü: Tara · Takip · Sektörler · Ayarlar.
  - Kartlar 50'şer çizilir (IntersectionObserver).
  - Harita noktaları: sitesi yok kırmızı, var mavi, sıcak büyük; açılır pencerede düğmeler; atıf "© OpenStreetMap".
  - Taramalar Firestore'a yazılır; Tara ekranında son 10 tarama tek dokunuşla tekrarlanır.
  - Tara ekranının altında veri yaşı yazılır ("Veri: Overture 2026-12-16 · 17.12.2026'da hazırlandı").
  - "Konumumu kullan" `navigator.geolocation` ile `{tur:"nokta"}` hedefi oluşturur; yarıçap seçenekleri 500 m, 1, 2 ve 5 km, varsayılan 1 km.
  - Sektör Çözümleri sekmesi: sonuçtaki sektörler sayılarıyla listelenir; açılınca `sektorBolumleri` A–E ve itirazlar
    görünür, her bölümde "Kopyala" düğmesi vardır.
- [ ] **Step 4:** `npm test` ve `npm run build`. Beklenen: PASS, derleme hatasız.
- [ ] **Step 5: Commit:** "Web: uygulama ekranları".

### Task 7: Teklif sayfası, Excel ve HTTPS yoklaması

**Files:**
- Create: `web/src/lib/teklif.js` (`teklifBaglami`), `web/src/ui/TeklifEkrani.jsx` (+ `teklif.css`, yazdırma kuralları), `web/src/lib/excel.js`, `web/src/lib/yoklama.js`
- Test: `web/test/teklif.test.js`, `web/test/excel.test.js`, `web/test/yoklama.test.js`

**Interfaces:**
- Produces:
  - `teklifBaglami(kayit, ayar, {no, tarih, bolge}) -> {firma, bolge, sektor, siteDurumu, sorunlar, sosyal, platformlar, mobil, cozumler, paketler, onerilen, roi, nedenBiz, ajans, teklif:{no, tarih, gecerlilik, kdvDahil, kdvOrani, odeme}}`
  - `excelDosyasi(sonuc, ayar) -> Promise<Blob>`: sayfalar "Sitesi Yok", "Sitesi Var", "Hariç", "Sektör Özeti".
  - `httpsYokla(url, {zamanAsimi=8000, fetchFn}) -> Promise<"aciliyor"|"acilmadi">`
  - `topluYokla(kayitlar, {esZamanli=6, ilerleme}) -> Promise<Map<id, sonuc>>`

- [ ] **Step 1: Failing tests:**
  - `teklifBaglami` paketler/önerilen/roi alanları `parite.json`daki Python `teklif_baglami` alt kümesiyle eşit.
  - Geçerlilik tarihi = tarih + `gecerlilik_gun`.
  - `excelDosyasi`: 4 sayfa; "Sitesi Yok" satır sayısı = webYok; başlık satırı Türkçe sütun adlarıyla.
  - `httpsYokla`:
    - fetch çözülürse `aciliyor`;
    - reddedilirse ya da zaman aşımında `acilmadi`;
    - `http://` adres `https://`'e çevrilir.
  - `siteSonucuUygula` (Task 3) sonrası:
    - p, ücretsiz alanda 20'den, kendi alanında 10'dan 40 tabana geçer;
    - çözümlerde `site_yenileme` öne çıkar.
- [ ] **Step 2:** `npm test`. Beklenen: FAIL.
- [ ] **Step 3: Uygulama.**
  - Teklif ekranı Python `teklif.html.j2` bölümlerini aynı sırayla ve aynı metinlerle verir.
  - "Yazdır / PDF" `window.print()` çağırır; yazdırmada uygulama çerçevesi gizlenir.
  - Teklif numarası `depo.teklifNumarasiAl()` ile alınır; teklif kaydedilir ve takip durumu "Teklif verildi"ye çekilir.
  - ExcelJS ve Leaflet `import()` ile sonradan yüklenir.
- [ ] **Step 4:** `npm test`. Beklenen: PASS.
- [ ] **Step 5: Commit:** "Web: teklif sayfası, Excel ve HTTPS yoklaması".

### Task 8: PWA, yayın iş akışı, uçtan uca test ve belgeler

**Files:**
- Modify: `web/vite.config.js` (vite-plugin-pwa)
- Create:
  - `web/public/ikon-192.png`, `web/public/ikon-512.png` (betikle üretilir);
  - `.github/workflows/firebase-yayinla.yml`;
  - `web/e2e/uctan-uca.spec.js`, `web/playwright.config.js`.
- Modify: `README.md` (Türkçe kurulum bölümü), `.gitignore`

**Interfaces:**
- Consumes: hepsi.

- [ ] **Step 1: Failing e2e test** (yerel mod, `VITE_YEREL=1` derlemesi + `build/veri` İzmir paketi, `vite preview`):
  - "kazimdirik" yazılır, öneri seçilir, Tara'ya basılır.
  - Sitesi Yok sayısı `bolgeler.json`daki hedef sayısıyla tutarlı.
  - İlk kartın WhatsApp bağlantısı geçerli.
  - Teklif açılır, teklif no `TKL-` ile başlar.
  - Excel indirilir.
  - Harita sekmesi yüklenir.
  - Konsolda hata yoktur.
- [ ] **Step 2:** `npx playwright test --trace off`. Beklenen: FAIL, sonra uygulama tamamlanınca PASS.
- [ ] **Step 3: PWA ayarı.**
  - `navigateFallbackDenylist: [/^\/__\//]`.
  - `/veri/surum.json` NetworkFirst; diğer `/veri/` için CacheFirst (200 dosya).
  - Manifest: ad "İşletme Radarı", tema rengi `#1f3a5f`.
- [ ] **Step 4: İş akışı.**
  - Tetikleyiciler:
    - push (dal + main/master; yollar: `web/**`, `radar/**`, `veri/**`, `firebase/**`, `firebase.json`, `veri_hazirla.py`, `requirements*.txt`, iş akışının kendisi);
    - `schedule: "23 2 5 * *"`;
    - `workflow_dispatch` (`veriyi_yenile`).
  - Adımlar:
    - pytest;
    - `--paket-kimligi`;
    - `actions/cache` (`build/veri`, anahtar `veri-<paket>`);
    - önbellek boşsa paket üretimi;
    - `npm ci`, `npm test`, `npm run build`, `npm run test:kurallar` (Java 21);
    - `build/veri` → `web/dist/veri`.
  - Secret'lar yoksa özet yazılır ve yayın atlanır. Varsa:
    - e-posta biçimi denetlenip kurallar hazırlanır;
    - `firebase-tools deploy --only hosting,firestore:rules --project <project_id> --non-interactive` çalışır
      (`GOOGLE_APPLICATION_CREDENTIALS` ile).
  - Eylem sürümleri GitHub API'den güncel ana sürümle doğrulanır; `actionlint` temiz çıkmalıdır.
- [ ] **Step 5: README.** Türkçe, adım adım:
  - Firebase projesi, Google girişi, Firestore (eur3), web uygulaması + Hosting;
  - servis hesabı anahtarı ve gerekli roller;
  - iki GitHub secret'ı, Actions'tan ilk çalıştırma;
  - ekip ekleme, veri yenilenme takvimi, kota notları.
- [ ] **Step 6: Doğrulama.**
  - Testler: `pytest -q`, `cd web && npm test && npm run build && npx playwright test --trace off`.
  - Ekran görüntüleri: telefon (iPhone emülasyonu) ve masaüstü. Bakılacak ekranlar: Tara, Sonuç, kart detayı, Harita, Sektör Çözümleri, Teklif.
- [ ] **Step 7: Commit + push:** "Firebase yayını: PWA, iş akışı, uçtan uca test ve kurulum rehberi".
