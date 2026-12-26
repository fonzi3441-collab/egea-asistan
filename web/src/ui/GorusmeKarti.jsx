// Takip ve Olumlu ekranlarının kartı: kim, ne konuşuldu, nasıl ulaşılır, görüşme nerede kaldı.
import { useId, useState } from 'preact/hooks';
import { tarihSaatMetni } from '../lib/bicim.js';
import { epostaMi } from '../lib/eposta.js';
import { sektor } from '../lib/sektor.js';
import { NOT_SINIRI } from '../lib/takip.js';
import { telefon, telLinki, whatsappLinki } from '../lib/telefon.js';
import { takibiYaz, teklifAdresi } from './islemler.js';
import { BilgiSatiri, TakipSecimi } from './IsletmeKarti.jsx';
import { Simge } from './ortak.jsx';

/** "Berber & Erkek Kuaförü, Kazımdirik, Bornova, İzmir" */
export function SektorYer({ ozet: o }) {
  const yer = [o.mahalle, o.ilce, o.il].filter(Boolean).join(', ');
  return (
    <p class="kart-sektor">
      {o.sektor ? sektor(o.sektor).ad : ''}
      {o.sektor && yer ? ', ' : ''}
      <span class="soluk">{yer}</span>
    </p>
  );
}

/** Özetteki numara ve e-posta, okunacak hâliyle. */
export function UlasimBilgisi({ ozet }) {
  const tel = telefon(ozet.tel);
  const eposta = epostaMi(ozet.eposta) ? ozet.eposta : '';
  if (!tel && !eposta) return null;
  return (
    <ul class="kart-bilgi">
      {tel ? (
        <BilgiSatiri simge="telefon">
          <a href={telLinki(tel)}>{tel.gorunen}</a>
        </BilgiSatiri>
      ) : null}
      {eposta ? (
        <BilgiSatiri simge="eposta">
          <a href={`mailto:${eposta}`}>{eposta}</a>
        </BilgiSatiri>
      ) : null}
    </ul>
  );
}

/** Özetteki numara için WhatsApp ve Ara düğmeleri. */
export function UlasimDugmeleri({ ozet }) {
  const tel = telefon(ozet.tel);
  if (!tel) return null;
  return (
    <>
      {tel.mobil ? (
        <a class="dugme dugme--wa" href={whatsappLinki(tel, '')} target="_blank" rel="noopener noreferrer">
          <Simge ad="whatsapp" kucuk />
          WhatsApp
        </a>
      ) : null}
      <a class="dugme" href={telLinki(tel)}>
        <Simge ad="telefon" kucuk />
        Ara
      </a>
    </>
  );
}

function GorusmeNotu({ not, onKaydet }) {
  const [duzenle, setDuzenle] = useState(false);
  const [metin, setMetin] = useState(not);
  if (!duzenle) {
    return (
      <p class="takip-not">
        {not ? `${not} ` : null}
        <button
          type="button"
          class="dugme-metin"
          onClick={() => {
            setMetin(not);
            setDuzenle(true);
          }}
        >
          {not ? 'Notu düzenle' : 'Not ekle'}
        </button>
      </p>
    );
  }
  return (
    <form
      class="takip-notu"
      onSubmit={(e) => {
        e.preventDefault();
        setDuzenle(false);
        onKaydet(metin);
      }}
    >
      <label>
        <span>Not</span>
        <textarea rows={3} maxLength={NOT_SINIRI} value={metin} onInput={(e) => setMetin(e.currentTarget.value)} />
      </label>
      <div class="satir">
        <button type="submit" class="dugme dugme--ince">Notu kaydet</button>
        <button type="button" class="dugme-metin" onClick={() => setDuzenle(false)}>
          Vazgeç
        </button>
      </div>
    </form>
  );
}

/** eylem: kartın asıl işi (Olumlu'da "Kazanıldı"); yoksa asıl iş teklif göndermektir. damga: az önce basılan kaşe. */
export function GorusmeKarti({ id, t, depo, children, eylem = null, damga = null }) {
  const adKimligi = useId();
  const o = t.ozet || {};
  return (
    <article class={damga ? 'kart gorusme sarsilir' : 'kart gorusme'} aria-labelledby={adKimligi}>
      <div class="gorusme-ust">
        <div class="kart-kimlik">
          <h2 class="kart-ad" id={adKimligi}>
            {o.ad || id}
          </h2>
          <SektorYer ozet={o} />
          <UlasimBilgisi ozet={o} />
        </div>
        <TakipSecimi takip={t} onSec={(durum) => takibiYaz(depo, id, t, { durum })} />
      </div>
      {children}
      <GorusmeNotu not={t.not ?? ''} onKaydet={(not) => takibiYaz(depo, id, t, { not })} />
      <div class="kart-eylemler">
        {eylem}
        <a class={eylem ? 'dugme' : 'dugme dugme--ana'} href={teklifAdresi(id)}>
          <Simge ad="gonder" kucuk />
          Teklif gönder
        </a>
        <UlasimDugmeleri ozet={o} />
      </div>
      <p class="soluk kucuk gorusme-son">
        Son değişiklik {t.guncelleyen || 'bilinmiyor'}, {tarihSaatMetni(t.guncelleme)}
      </p>
      {damga ? <div class="gorusme-damga">{damga}</div> : null}
    </article>
  );
}
