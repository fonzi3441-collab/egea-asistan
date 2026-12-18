import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { veriKlasoru } from './vite-veri.js';

// Telefona kurulabilir uygulama (PWA). Uygulama kabuğu ve tembel yüklenen parçalar (Firebase, harita, Excel) önceden
// önbelleğe alınır: yeni sürüm, kullanıcı "Yenile"ye basana kadar beklediği için açık ekran hep kendi sürümünün
// dosyalarıyla çalışır. Veri: surum.json önce ağdan (çevrimdışıysa önbellekten), paket dosyaları önce önbellekten
// (adları sürümlü, değişmez). Firebase'in ayrılmış /__/ yollarına (Google girişi) service worker hiç karışmaz.
const pwa = VitePWA({
  registerType: 'prompt',
  injectRegister: false,
  includeAssets: ['ikon.svg', 'apple-touch-icon.png'],
  manifest: {
    name: 'İşletme Radarı',
    short_name: 'İşletme Radarı',
    description: 'Bölgendeki işletmeleri bul, dijital ihtiyaçlarını gör, teklif hazırla.',
    lang: 'tr',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#163e7a',
    background_color: '#f3f5f7',
    icons: [
      { src: '/ikon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/ikon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    globPatterns: ['**/*.{js,css,html,woff2}'],
    globIgnores: ['veri/**'],
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    navigateFallback: 'index.html',
    navigateFallbackDenylist: [/^\/__\//, /^\/veri\//],
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname === '/veri/surum.json',
        handler: 'NetworkFirst',
        options: { cacheName: 'veri-surum', cacheableResponse: { statuses: [200] } },
      },
      {
        urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/veri/'),
        handler: 'CacheFirst',
        options: {
          cacheName: 'veri-paket',
          cacheableResponse: { statuses: [200] },
          expiration: { maxEntries: 200, purgeOnQuotaError: true },
        },
      },
    ],
  },
});

export default defineConfig({
  plugins: [preact(), pwa, veriKlasoru(fileURLToPath(new URL('../build/veri', import.meta.url)))],
  test: {
    environment: 'node',
    include: ['test/**/*.test.{js,jsx}'],
  },
});
