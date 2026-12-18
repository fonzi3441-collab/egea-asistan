// Depo seçimi: Firebase Hosting'de /__/firebase/init.json bulunur ve Firebase kullanılır. Bulunamazsa yalnız
// geliştirmede (ya da VITE_YEREL=1 ile derlenmiş test sürümünde) yerel moda geçilir; üretimde hata verilir.
import { yerelDepo } from './yerel.js';

const SAKLI_YAPILANDIRMA = 'isletme-radari:firebase-yapilandirma';

async function yapilandirmaBul(getir, depolama) {
  let yanit;
  try {
    yanit = await getir('/__/firebase/init.json', { cache: 'no-store' });
  } catch {
    // Ağ yok (örneğin telefona kurulu uygulama çevrimdışı açıldı): son bilinen yapılandırma kullanılır.
    const sakli = depolama?.getItem(SAKLI_YAPILANDIRMA);
    return sakli ? JSON.parse(sakli) : null;
  }
  if (!yanit.ok || !(yanit.headers?.get('content-type') ?? '').includes('json')) return null;
  try {
    const y = await yanit.json();
    if (!y?.apiKey || !y?.projectId) return null;
    depolama?.setItem(SAKLI_YAPILANDIRMA, JSON.stringify(y));
    return y;
  } catch {
    return null;
  }
}

export async function depoOlustur({
  getir = (...a) => globalThis.fetch(...a),
  ortam = import.meta.env ?? {},
  depolama = globalThis.localStorage,
  firebaseYukle = () => import('./firebase.js'),
} = {}) {
  const yapilandirma = await yapilandirmaBul(getir, depolama);
  if (yapilandirma) return (await firebaseYukle()).firebaseIleKur(yapilandirma);
  if (ortam.DEV || ortam.VITE_YEREL === '1') return yerelDepo({ depolama });
  throw new Error('firebase-yapilandirma-yok');
}
