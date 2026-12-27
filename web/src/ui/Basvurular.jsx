// Ajansın web sitesindeki formdan gelenler; takibe alınana ya da silinene kadar Takip ekranının başında durur.
import { useId } from 'preact/hooks';
import { tarihSaatMetni } from '../lib/bicim.js';
import { basvuruNotu, basvuruOzeti } from '../lib/basvuru.js';
import { SektorYer, UlasimBilgisi, UlasimDugmeleri } from './GorusmeKarti.jsx';
import { arkadaYaz, bildir } from './parcalar.jsx';

function Basvuru({ b, depo }) {
  const id = useId();
  const ozet = basvuruOzeti(b);
  function takibeAl() {
    arkadaYaz(depo.basvuruyuTakibeAl(b.id, { durum: 'yeni', not: basvuruNotu(b) }, ozet), 'Başvuru takibe alınamadı');
    bildir(`${b.isletme} takibe alındı.`);
  }
  function sil() {
    if (window.confirm(`${b.isletme} başvurusu silinsin mi? Geri alınamaz.`)) arkadaYaz(depo.basvuruSil(b.id), 'Başvuru silinemedi');
  }
  return (
    <article class="kart gorusme" aria-labelledby={id}>
      <div class="kart-kimlik">
        <h3 class="kart-ad" id={id}>
          {b.isletme}
        </h3>
        <SektorYer ozet={ozet} />
        <UlasimBilgisi ozet={ozet} />
      </div>
      <p class="takip-not">
        <strong>{b.ad}</strong>
        {b.not ? `: ${b.not}` : ' not yazmadı.'}
      </p>
      <div class="kart-eylemler">
        <button type="button" class="dugme dugme--ana" onClick={takibeAl}>
          Takibe al
        </button>
        <UlasimDugmeleri ozet={ozet} />
        <button type="button" class="dugme-metin" onClick={sil}>
          Sil
        </button>
      </div>
      <p class="soluk kucuk gorusme-son">Geldi: {tarihSaatMetni(b.zaman)}</p>
    </article>
  );
}

export function Basvurular({ basvurular, depo }) {
  const id = useId();
  if (!basvurular.length) return null;
  return (
    <section class="basvurular" aria-labelledby={id}>
      <h2 id={id}>Web sitesinden gelenler</h2>
      <div class="liste kart-kutusu">
        {basvurular.map((b) => (
          <Basvuru key={b.id} b={b} depo={depo} />
        ))}
      </div>
    </section>
  );
}
