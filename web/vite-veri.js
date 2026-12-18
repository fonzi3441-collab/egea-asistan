// Geliştirme (npm run dev) ve önizlemede (vite preview, uçtan uca testler) /veri/ isteklerini depo kökündeki
// build/veri klasöründen verir. Yayında bu dosyaları Firebase Hosting verir; bu eklenti derlemeye girmez.
import { createReadStream, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

/** İstek yolunu klasördeki bir dosyaya çevirir; klasör dışına çıkan, olmayan ya da klasör olan yol için null. */
export function veriDosyasi(kok, url) {
  let yol;
  try {
    yol = decodeURIComponent(String(url).split('?')[0]);
  } catch {
    return null;
  }
  const taban = resolve(kok);
  const dosya = resolve(taban, `.${yol.startsWith('/') ? '' : '/'}${yol}`);
  if (!dosya.startsWith(taban + sep)) return null;
  try {
    return statSync(dosya).isFile() ? dosya : null;
  } catch {
    return null;
  }
}

/** Vite eklentisi. Yerel veri her an yeniden üretilebildiği için tarayıcı önbelleği kullanılmaz (no-cache). */
export function veriKlasoru(kok) {
  const ara = (istek, yanit, sonraki) => {
    const dosya = veriDosyasi(kok, istek.url || '/');
    if (!dosya) return sonraki();
    yanit.setHeader('Content-Type', dosya.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream');
    yanit.setHeader('Cache-Control', 'no-cache');
    createReadStream(dosya).pipe(yanit);
    return undefined;
  };
  return {
    name: 'veri-klasoru',
    configureServer(sunucu) {
      sunucu.middlewares.use('/veri', ara);
    },
    configurePreviewServer(sunucu) {
      sunucu.middlewares.use('/veri', ara);
    },
  };
}
