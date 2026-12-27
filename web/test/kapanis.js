import { afterAll } from 'vitest';

// Preact, son çizimin etkilerini en geç 35 ms sonra bir zamanlayıcıyla çalıştırır. Dosya bitip jsdom kapanmadan önce
// bunların bitmesini bekle; yoksa yavaş makinede "window is not defined" ile bütün koşu düşer.
const bekle = globalThis.setTimeout; // testler sahte saat kullanabilir
if (typeof window !== 'undefined') {
  afterAll(async () => {
    for (const ms of [40, 5]) await new Promise((r) => bekle(r, ms));
  });
}
