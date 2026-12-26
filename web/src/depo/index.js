// Depo seçimi: Firebase Hosting'de /__/firebase/init.json bulunur ve Firebase kullanılır. Bulunamazsa yalnız
// geliştirmede (ya da VITE_YEREL=1 ile derlenmiş test sürümünde) yerel moda geçilir; üretimde hata verilir.
import { yapilandirmaBul, yerelMi } from './yapilandirma.js';
import { yerelDepo } from './yerel.js';

export async function depoOlustur({
  getir = (...a) => globalThis.fetch(...a),
  ortam = import.meta.env ?? {},
  depolama = globalThis.localStorage,
  firebaseYukle = () => import('./firebase.js'),
} = {}) {
  const yapilandirma = await yapilandirmaBul(getir, depolama);
  if (yapilandirma) return (await firebaseYukle()).firebaseIleKur(yapilandirma);
  if (yerelMi(ortam)) return yerelDepo({ depolama });
  throw new Error('firebase-yapilandirma-yok');
}
