// Uçtan uca: yerel modda Kazımdirik (Bornova, İzmir) taranır; sayılar, WhatsApp bağlantısı, Excel, harita, teklif,
// satışın bütün yolu (gönderim, müşteri sayfası, olumlu, kazanıldı, sözleşme, ödeme, muhasebe) ve telefona
// kurulabilir uygulama (manifest, service worker, çevrimdışı açılış) denetlenir.
// Dış adreslere istek gitmez: harita döşemeleri boş görselle yanıtlanır, WhatsApp penceresi boş açılır, gerisi kesilir.
import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';

const VERI = new URL('../../build/veri/', import.meta.url);
const BOS_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function veriPaketi() {
  if (!existsSync(new URL('surum.json', VERI))) {
    throw new Error('build/veri bulunamadı. Önce depo kökünde çalıştırın: python veri_hazirla.py --il izmir');
  }
  const surum = JSON.parse(readFileSync(new URL('surum.json', VERI), 'utf8'));
  return JSON.parse(readFileSync(new URL(`${surum.paket}/bolgeler.json`, VERI), 'utf8'));
}

const sayiOku = (metin) => Number(/\(([\d.]+)\)/.exec(metin)[1].replaceAll('.', ''));

test.beforeEach(async ({ context }) => {
  await context.route(
    (url) => !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) =>
      route.request().resourceType() === 'image' ? route.fulfill({ contentType: 'image/png', body: BOS_PNG }) : route.abort(),
  );
});

function konsoluIzle(page) {
  const hatalar = [];
  page.on('console', (m) => m.type() === 'error' && hatalar.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => hatalar.push(`pageerror: ${e.message}`));
  return hatalar;
}

async function kazimdirikTara(page) {
  await page.goto('/#/');
  await page.getByLabel('Mahalle, ilçe ya da il').fill('kazimdirik');
  await page.getByRole('option', { name: /Kazımdirik/ }).first().click();
  await page.getByRole('button', { name: 'Tara', exact: true }).click();
  await expect(page.locator('.kart').first()).toBeVisible();
}

test('Kazımdirik: sayılar, WhatsApp bağlantısı, Excel, harita ve teklif', async ({ page }) => {
  const hedef = veriPaketi().mahalleler['izmir/bornova'].find(([ad]) => ad === 'Kazımdirik')[1];
  const hatalar = konsoluIzle(page);

  await page.goto('/#/ayarlar');
  await page.getByLabel('Ajans adı').fill('Örnek Dijital Ajans');
  await page.getByRole('button', { name: 'Ayarları kaydet' }).click();
  await kazimdirikTara(page);

  const yok = sayiOku(await page.getByRole('tab', { name: /^Sitesi Yok/ }).textContent());
  const varOlan = sayiOku(await page.getByRole('tab', { name: /^Sitesi Var/ }).textContent());
  expect(yok).toBeGreaterThan(0);
  expect(yok + varOlan).toBe(hedef);

  const wa = await page.locator('.kart a[href^="https://wa.me/"]').first().getAttribute('href');
  expect(wa).toMatch(/^https:\/\/wa\.me\/905\d{9}\?text=./);
  expect(decodeURIComponent(wa.split('?text=')[1])).toContain('Örnek Dijital Ajans');

  const [indirme] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel indir' }).click()]);
  expect(indirme.suggestedFilename()).toMatch(/^isletme-radari-kazimdirik-bornova-izmir-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const kitap = new ExcelJS.Workbook();
  await kitap.xlsx.readFile(await indirme.path());
  expect(kitap.worksheets.map((s) => s.name)).toEqual(['Sitesi Yok', 'Sitesi Var', 'Hariç', 'Sektör Özeti']);
  expect(kitap.getWorksheet('Sitesi Yok').rowCount - 1).toBe(yok);
  await expect(page.getByText('Excel indirildi.')).toBeVisible();

  await page.getByRole('tab', { name: 'Harita' }).click();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.locator('.leaflet-overlay-pane canvas')).toHaveCount(1);
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');

  await page.getByRole('tab', { name: /^Sitesi Yok/ }).click();
  await page.locator('.kart').first().getByRole('button', { name: 'Teklif gönder' }).click();
  await page.getByRole('button', { name: 'Numara al ve kaydet' }).click();
  await expect(page.locator('.teklif-durum')).toHaveText(/^TKL-\d{4}-\d{4} numarasıyla kaydedildi\./);
  await expect(page.locator('.teklif-belge')).toContainText(/Teklif No: TKL-\d{4}-\d{4}/);

  expect(hatalar).toEqual([]);
});

test('satış yolu: teklif gönder, müşteri sayfası, olumlu, kazanıldı, sözleşme, ödeme, muhasebe', async ({ page, context }) => {
  const hatalar = konsoluIzle(page);
  // Açılan pencerenin adresi not edilir, pencere boş açılır: gerçek bir numaraya WhatsApp sayfası istenmez.
  await page.addInitScript(() => {
    const ac = window.open.bind(window);
    window.acilanlar = [];
    window.open = (adres, ...ek) => {
      window.acilanlar.push(String(adres));
      return ac('about:blank', ...ek);
    };
  });
  const menu = (ad) => page.getByRole('navigation').getByRole('link', { name: new RegExp(`^${ad}`) }).filter({ visible: true }).click();

  await page.goto('/#/ayarlar');
  for (const [alan, deger] of [['Ajans adı', 'Örnek Dijital Ajans'], ['Yetkili adı soyadı', 'Deniz Örnek'], ['Telefon', '0532 000 00 00'], ['E-posta', 'bilgi@ornek.example']]) {
    await page.getByLabel(alan, { exact: true }).fill(deger);
  }
  await page.getByRole('button', { name: 'Ayarları kaydet' }).click();
  await kazimdirikTara(page);

  // Teklif: fiyatla oynanır, WhatsApp'tan gider.
  const kart = page.locator('.kart').filter({ has: page.locator('a[href^="https://wa.me/"]') }).first();
  const ad = (await kart.getByRole('heading').first().textContent()).trim();
  await kart.getByRole('button', { name: 'Teklif gönder' }).click();
  await page.getByLabel('Profesyonel kurulum fiyatı').fill('20.000');
  await page.getByLabel('Profesyonel aylık fiyatı').fill('1.000');
  await page.getByRole('checkbox', { name: 'E-posta' }).setChecked(false);
  const [pencere] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'WhatsApp ile gönder', exact: true }).click()]);
  await expect(page.getByRole('heading', { name: "Son adım WhatsApp'ta" })).toBeVisible();
  await pencere.close();
  const [whatsapp, ...fazla] = await page.evaluate(() => window.acilanlar);
  expect(fazla).toEqual([]);
  expect(whatsapp).toMatch(/^https:\/\/wa\.me\/905\d{9}\?text=./);
  const mesaj = new URL(whatsapp).searchParams.get('text');
  const link = /http:\/\/localhost:\d+\/teklif\.html#[\w-]+/.exec(mesaj)[0];

  // Müşterinin açtığı sayfa: yeni fiyat; uygulamanın parçası değildir (manifest yok, service worker karışmaz).
  const musteri = await context.newPage();
  const musteriHatalari = konsoluIzle(musteri);
  expect((await musteri.goto(link)).fromServiceWorker()).toBe(false);
  await expect(musteri.locator('.teklif-belge')).toContainText('20.000 TL');
  await expect(musteri.locator('.teklif-belge')).toContainText('1.000 TL');
  await expect(musteri.locator('link[rel="manifest"]')).toHaveCount(0);
  await expect(musteri.getByRole('link', { name: 'Teklifi onaylıyorum' })).toHaveAttribute('href', /^https:\/\/wa\.me\/905320000000\?text=./);
  expect(musteriHatalari).toEqual([]);
  await musteri.close();

  // Takip → Olumlu → Kazanıldı: kaşe basılır, müşteri kartı açılır.
  await menu('Takip');
  const gorusme = page.getByRole('article', { name: ad, exact: true });
  await expect(gorusme.getByLabel('Takip durumu')).toHaveValue('teklif');
  await gorusme.getByLabel('Takip durumu').selectOption('olumlu');
  await expect(page.getByText('Olumlu bölümüne geçti.')).toBeVisible();
  await menu('Olumlu');
  await expect(gorusme).toContainText('20.000 TL + 1.000 TL / ay');
  await gorusme.getByRole('button', { name: 'Kazanıldı' }).click();
  await expect(page.getByRole('heading', { level: 1, name: ad })).toBeVisible();

  // Sözleşme tekliften dolar; ödeme günleri kendiliğinden çıkar.
  await page.getByRole('button', { name: 'Sözleşmeyi gir' }).click();
  await expect(page.getByLabel('Kurulum bedeli')).toHaveValue('20.000');
  await expect(page.getByLabel('Aylık bedel')).toHaveValue('1.000');
  await page.getByLabel('Kurulum taksiti').fill('1');
  await expect(page.locator('.plan-ozeti')).toContainText('13 ödeme, toplam 38.400 TL (KDV eklenmiş).');
  await page.getByRole('button', { name: 'Sözleşmeyi kaydet' }).click();
  const odemeler = page.getByRole('region', { name: 'Ödemeler' });
  await expect(odemeler.locator('.mk-toplam')).toHaveText(/Alındı\s*0 TL\s*Alınacak\s*38\.400 TL/);

  // İlk ödeme (kurulum, KDV dahil 24.000 TL) alınır.
  await odemeler.getByRole('button', { name: 'Ödeme alındı' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ödemeyi kaydet' }).click();
  await expect(odemeler.locator('.mk-toplam')).toHaveText(/Alındı\s*24\.000 TL\s*Alınacak\s*14\.400 TL/);
  await page.getByLabel('Dipnot').fill('Ödemeleri her ay havaleyle yapıyor.');
  await expect(page.getByText('Dipnot kaydedildi')).toBeVisible();

  // Alınan ödeme muhasebeye kendiliğinden düşer; gider eklenince net değişir.
  await menu('Muhasebe');
  const fis = page.getByRole('region', { name: /özeti$/ });
  await expect(fis).toContainText(/Tahsil edilen\s*24\.000 TL/);
  await page.getByRole('button', { name: 'Gider ekle' }).click();
  const gider = page.getByRole('dialog');
  await gider.getByLabel('Tutar (KDV dahil)').fill('1.200');
  await gider.getByLabel('Kategori').selectOption({ label: 'Reklam' });
  await gider.getByRole('button', { name: 'Gideri ekle' }).click();
  await expect(fis).toContainText(/Net\s*22\.800 TL/);
  await expect(fis).toContainText(/Ödenecek KDV\s*3\.800 TL/);
  const [defter] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel indir' }).click()]);
  expect(defter.suggestedFilename()).toMatch(/^muhasebe-.*\.xlsx$/);

  // Her şey kayıtlı: sayfa yenilenince müşteri, sözleşme ve dipnot yerinde.
  await page.goto('/#/kazanilan');
  await page.reload();
  await page.getByRole('link', { name: ad, exact: true }).last().click();
  await expect(page.getByLabel('Dipnot')).toHaveValue('Ödemeleri her ay havaleyle yapıyor.');
  await expect(page.getByRole('region', { name: 'Sözleşme' })).toContainText('Profesyonel');
  expect(hatalar).toEqual([]);
});

test('telefona kurulabilir: manifest, service worker; /__/ adresleri ve çevrimdışı açılış', async ({ page, context }) => {
  const hatalar = konsoluIzle(page);
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  const manifest = await (await page.request.get(await page.locator('link[rel="manifest"]').getAttribute('href'))).json();
  expect(manifest).toMatchObject({ name: 'İşletme Radarı', lang: 'tr', display: 'standalone', start_url: '/' });
  expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active.state)).toBe('activated');
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  // Uygulama adresleri service worker'dan gelir; Firebase'in ayrılmış /__/ yolları (Google girişi) hiç karışmaz.
  expect((await page.goto('/olmayan-bir-sayfa')).fromServiceWorker()).toBe(true);
  expect((await page.goto('/__/auth/handler')).fromServiceWorker()).toBe(false);

  // İlk tarama ilçe dosyasını önbelleğe alır; internet kesilince uygulama açılır ve aynı bölge yeniden taranır.
  await kazimdirikTara(page);
  const ilk = await page.getByRole('tab', { name: /^Sitesi Yok/ }).textContent();
  expect(hatalar).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await kazimdirikTara(page);
  await expect(page.getByRole('tab', { name: /^Sitesi Yok/ })).toHaveText(ilk);
  await context.setOffline(false);
  // Çevrimdışıyken yalnız ağ isteğinin (Firebase yapılandırması) kurulamadığı yazılabilir; uygulama hatası olmaz.
  expect(hatalar.filter((h) => !h.includes('net::ERR_INTERNET_DISCONNECTED'))).toEqual([]);
});
