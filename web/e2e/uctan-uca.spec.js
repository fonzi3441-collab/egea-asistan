// Uçtan uca: yerel modda Kazımdirik (Bornova, İzmir) taranır; sayılar, WhatsApp bağlantısı, Excel, harita, teklif
// ve telefona kurulabilir uygulama (manifest, service worker, çevrimdışı açılış) denetlenir.
// Dış adreslere istek gitmez: harita döşemeleri boş görselle yanıtlanır, gerisi kesilir.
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
  await page.locator('.kart').first().getByRole('button', { name: 'Teklif hazırla' }).click();
  await page.getByRole('button', { name: 'Numara al ve kaydet' }).click();
  await expect(page.locator('.teklif-durum')).toHaveText(/^TKL-\d{4}-\d{4} numarasıyla kaydedildi\./);
  await expect(page.locator('.teklif-belge')).toContainText(/Teklif No: TKL-\d{4}-\d{4}/);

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
