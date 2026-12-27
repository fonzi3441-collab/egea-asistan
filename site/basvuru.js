// Formdaki başvuruyu Firestore'a tek istekle yazar (SDK yok). Kurallar: firebase/firestore.rules.sablon, "basvurular".
const ALANLAR = { ad: 80, isletme: 120, telefon: 30, sektor: 40, yer: 80, not: 1000 };

/** Formu denetler. → {deger} ya da {hata, alan} */
export function formuDenetle(ham) {
  const deger = Object.fromEntries(Object.entries(ALANLAR).map(([a, en]) => [a, String(ham[a] ?? '').trim().slice(0, en)]));
  if (!deger.isletme) return { hata: 'Dükkânınızın adını yazın.', alan: 'isletme' };
  if (!deger.ad) return { hata: 'Adınızı yazın.', alan: 'ad' };
  if (deger.telefon.replace(/\D/g, '').length < 10) return { hata: 'Telefonunuzu alan koduyla yazın. Örneğin 0532 000 00 00.', alan: 'telefon' };
  return { deger };
}

export const yeniKimlik = () => 'elle-' + Array.from(crypto.getRandomValues(new Uint8Array(22)), (b) => (b % 36).toString(36)).join('');

/** Başvuru ile günlük sayaç birlikte yazılır. gun: 1970'ten bu yana gün (UTC, sunucu saatiyle). */
export function istekGovdesi(proje, id, deger, gun) {
  const kok = `projects/${proje}/databases/(default)/documents`;
  return {
    writes: [
      {
        update: { name: `${kok}/basvurular/${id}`, fields: Object.fromEntries(Object.entries(deger).map(([k, v]) => [k, { stringValue: v }])) },
        updateTransforms: [{ fieldPath: 'zaman', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      },
      {
        update: { name: `${kok}/basvuruGunleri/${gun}`, fields: { son: { stringValue: id } } },
        updateMask: { fieldPaths: ['son'] },
        updateTransforms: [{ fieldPath: 'adet', increment: { integerValue: '1' } }],
      },
    ],
  };
}

export async function basvuruGonder(deger, { getir = fetch, sunucu = 'https://firestore.googleapis.com' } = {}) {
  const y = await getir('/__/firebase/init.json', { cache: 'no-store' });
  if (!y.ok) throw new Error('yapılandırma okunamadı');
  const { projectId, apiKey } = await y.json();
  const simdi = Date.parse(y.headers.get('date')) || Date.now(); // ziyaretçinin saati yanlış olabilir
  const c = await getir(`${sunucu}/v1/projects/${projectId}/databases/(default)/documents:commit?key=${apiKey}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(istekGovdesi(projectId, yeniKimlik(), deger, Math.floor(simdi / 86400000))),
  });
  if (!c.ok) throw new Error(`gönderilemedi (${c.status})`);
}
