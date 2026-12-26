// Müşterinin adı ve iletişim bilgileri: elle müşteri eklerken ve müşteri kartında düzenlerken.
import { useId, useRef, useState } from 'preact/hooks';
import { epostaMi } from '../lib/eposta.js';
import { sektorler } from '../lib/sektor.js';
import { telefon } from '../lib/telefon.js';
import { Pencere } from './parcalar.jsx';

/** ilk: düzenlenecek özet. onKaydet(ozet) pencereyi kapatır ya da başka ekrana geçer; false döner (ya da onun sözünü
 *  verirse) kayıt yazılamamıştır, pencere yazılanlarla açık kalır. */
export function MusteriFormu({ ilk = null, onKaydet, onKapat }) {
  const id = useId();
  const [f, setF] = useState(() => ({
    ad: ilk?.ad ?? '', sektor: ilk?.sektor || 'diger', tel: telefon(ilk?.tel)?.gorunen ?? '', eposta: ilk?.eposta ?? '', ilce: ilk?.ilce ?? '', il: ilk?.il ?? '',
  }));
  const [hata, setHata] = useState('');
  const yaziliyor = useRef(false);

  async function kaydet(e) {
    e.preventDefault();
    if (yaziliyor.current) return undefined;
    const ad = f.ad.trim();
    const eposta = f.eposta.trim().toLowerCase();
    const tel = telefon(f.tel);
    if (!ad) return setHata('Müşterinin adını yazın.');
    if (f.tel.trim() && !tel) return setHata('Telefon numarasını kontrol edin (örnek: 0532 123 45 67).');
    if (eposta && !epostaMi(eposta)) return setHata('E-posta adresini kontrol edin (örnek: isletme@gmail.com).');
    setHata('');
    yaziliyor.current = true;
    if ((await onKaydet({ ...ilk, ad, sektor: f.sektor, tel: tel?.e164 ?? '', eposta, ilce: f.ilce.trim(), il: f.il.trim() })) === false) {
      yaziliyor.current = false;
      setHata('Müşteri kaydedilemedi. Yeniden deneyin.');
    }
    return undefined;
  }

  const alan = (ad, etiket, ek = {}) => (
    <div class="alan">
      <label for={`${id}-${ad}`}>{etiket}</label>
      <input id={`${id}-${ad}`} type="text" autoComplete="off" maxLength={200} value={f[ad]} onInput={(e) => setF({ ...f, [ad]: e.currentTarget.value })} {...ek} />
    </div>
  );
  return (
    <Pencere baslik={ilk ? 'Müşteri bilgileri' : 'Müşteri ekle'} onKapat={onKapat}>
      <form class="pencere-form" onSubmit={kaydet} noValidate>
        {alan('ad', 'Müşteri adı')}
        <div class="alan">
          <label for={`${id}-s`}>Sektör</label>
          <select id={`${id}-s`} value={f.sektor} onChange={(e) => setF({ ...f, sektor: e.currentTarget.value })}>
            {sektorler.map((s) => (
              <option key={s.id} value={s.id}>
                {s.ad}
              </option>
            ))}
          </select>
        </div>
        <div class="alanlar alanlar--dar">
          {alan('tel', 'Telefon', { type: 'tel', inputMode: 'tel' })}
          {alan('eposta', 'E-posta', { type: 'email', inputMode: 'email' })}
          {alan('ilce', 'İlçe')}
          {alan('il', 'İl')}
        </div>
        {hata ? (
          <p class="uyari uyari--hata" role="alert">
            {hata}
          </p>
        ) : null}
        <div class="pencere-alt">
          <button type="button" class="dugme" onClick={onKapat}>
            Vazgeç
          </button>
          <button type="submit" class="dugme dugme--ana">
            {ilk ? 'Kaydet' : 'Müşteriyi ekle'}
          </button>
        </div>
      </form>
    </Pencere>
  );
}
