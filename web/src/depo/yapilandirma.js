// Firebase Hosting, projenin web yapılandırmasını /__/firebase/init.json adresinde kendisi verir.
const SAKLI_YAPILANDIRMA = 'isletme-radari:firebase-yapilandirma';

/** Yapılandırma ya da null (Hosting dışında çalışıyor). Ağ yokken depolama verilmişse son bilinen yapılandırma döner. */
export async function yapilandirmaBul(getir, depolama = null) {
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

/** Yapılandırma yokken tarayıcı kaydıyla (yerel mod) çalışılsın mı? Yalnız geliştirmede ve test sürümünde. */
export const yerelMi = (ortam) => Boolean(ortam.DEV || ortam.VITE_YEREL === '1');
