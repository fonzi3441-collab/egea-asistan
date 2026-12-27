// Emülatör testlerinin ortak ayarları. Çalıştırma: npm run test:kurallar (Firestore + Auth emülatörü açılır).
import { readFileSync } from 'node:fs';
import { kurallariHazirla } from '../../scripts/kurallari-hazirla.mjs';

export const PROJE = 'demo-isletme-radari'; // "demo-" önekli proje gerçek Firebase'e hiç bağlanmaz
export const SAHIP = 'sahip@ornek.example';
export const UYE = 'uye@ornek.example';
export const YONETICI = 'yonetici@ornek.example'; // tam yetkili üye
export const YABANCI = 'yabanci@ornek.example';
export const FIRESTORE = { host: '127.0.0.1', port: 8080 };
export const AUTH_URL = 'http://127.0.0.1:9099';

export const kurallar = () =>
  kurallariHazirla(readFileSync(new URL('../../firebase/firestore.rules.sablon', import.meta.url), 'utf8'), SAHIP);
