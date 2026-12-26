// Müşterinin açtığı teklif sayfası tek belge okur. Firebase kitaplığı yüklenmez: sayfa telefonda hızlı açılsın.
import { yapilandirmaBul, yerelMi } from './yapilandirma.js';

const KIMLIK = /^[0-9A-Za-z]{22}$/;

/** Paylaşılan teklif belgesi; kaldırılmışsa ya da link bozuksa null. Bağlantı sorununda hata verir. */
export async function paylasimOku(id, { getir = (...a) => globalThis.fetch(...a), ortam = import.meta.env ?? {}, depolama = globalThis.localStorage } = {}) {
  if (!KIMLIK.test(id)) return null;
  const y = await yapilandirmaBul(getir);
  if (!y) {
    if (yerelMi(ortam)) return JSON.parse(depolama.getItem('isletme-radari:paylasimlar') ?? '{}')[id] ?? null;
    throw new Error('Firebase yapılandırması okunamadı');
  }
  const kok = `https://firestore.googleapis.com/v1/projects/${y.projectId}/databases/(default)/documents`;
  const yanit = await getir(`${kok}/paylasimlar/${id}?key=${y.apiKey}`);
  if (yanit.status === 404) return null;
  if (!yanit.ok) throw new Error(`Teklif okunamadı (${yanit.status})`);
  const { fields } = await yanit.json();
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.stringValue]));
}
