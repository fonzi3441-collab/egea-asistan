// Uçtan uca testler: yerel mod derlemesi (giriş yok, veri localStorage'da) + ../build/veri veri paketi, vite preview.
// Çalıştırma: npm run e2e   (önce: python veri_hazirla.py --il izmir)
// Bilgisayarda kurulu bir Chromium kullanmak için: CHROMIUM_YOLU=/yol/chrome npm run e2e
import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    trace: 'off',
    acceptDownloads: true,
    launchOptions: process.env.CHROMIUM_YOLU ? { executablePath: process.env.CHROMIUM_YOLU } : {},
  },
  projects: [
    { name: 'masaustu', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefon', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build:yerel && npx vite preview --outDir e2e-dist --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
