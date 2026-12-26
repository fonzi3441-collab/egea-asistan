// Olumlu: "evet" demeye yakın işletmeler, son teklifleriyle. "Kazanıldı" kaşeyi basar ve müşteri kartını açar.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sayi } from '../lib/bicim.js';
import { isletmeTeklifleri } from '../lib/teklif.js';
import { GorusmeKarti } from './GorusmeKarti.jsx';
import { git, musteriAdresi } from './islemler.js';
import { EkranBasligi, Simge } from './ortak.jsx';
import { arkadaYaz, Kase } from './parcalar.jsx';
import { bolumListesi } from './TakipEkrani.jsx';

const KASE_SURESI = 950; // kaşe iner ve okunur, sonra müşteri kartına geçilir

function SonTeklif({ teklif: t }) {
  if (!t) return <p class="son-teklif soluk">Henüz teklif gönderilmedi.</p>;
  return (
    <dl class="son-teklif">
      <dt>Son teklif</dt>
      <dd>
        <b>{`${t.paketAdi}, ${sayi(t.kurulum)} ${t.paraBirimi} + ${sayi(t.aylik)} ${t.paraBirimi} / ay`}</b>{' '}
        <span class="soluk">{`${t.no}, ${t.tarih}`}</span>
      </dd>
    </dl>
  );
}

export function OlumluEkrani({ takipler, teklifler, depo }) {
  const [kazanilan, setKazanilan] = useState(''); // kaşesi basılan işletme; kart geçiş bitene kadar yerinde kalır
  const gecis = useRef(0);
  useEffect(() => () => clearTimeout(gecis.current), []);
  const liste = useMemo(() => {
    const olumlu = bolumListesi(takipler, 'olumlu');
    const t = takipler.get(kazanilan);
    return t && !olumlu.some((x) => x.id === kazanilan) ? [{ id: kazanilan, t }, ...olumlu] : olumlu;
  }, [takipler, kazanilan]);
  const sira = useRef(new Map());
  // Kazanılan kart, kaşe basılırken listedeki yerinden oynamasın.
  if (!kazanilan) sira.current = new Map(liste.map(({ id }, n) => [id, n]));
  const sirali = kazanilan ? [...liste].sort((a, b) => (sira.current.get(a.id) ?? -1) - (sira.current.get(b.id) ?? -1)) : liste;

  function kazan(id, t) {
    if (kazanilan) return;
    setKazanilan(id);
    arkadaYaz(depo.takipKaydet(id, { durum: 'kazanildi', not: t.not ?? '' }, t.ozet ?? {}), 'Takip kaydedilemedi');
    gecis.current = setTimeout(() => git(musteriAdresi(id)), KASE_SURESI);
  }

  return (
    <section>
      <EkranBasligi>Olumlu</EkranBasligi>
      {!sirali.length ? (
        <p class="bos">
          Olumlu dönen işletme yok. Takip ekranında bir işletmenin durumunu "Olumlu" yapınca buraya gelir; anlaşınca "Kazanıldı"
          düğmesiyle müşteri kartı açılır.
        </p>
      ) : (
        <div class="liste kart-kutusu">
          {sirali.map(({ id, t }) => (
            <GorusmeKarti
              key={id}
              id={id}
              t={t}
              depo={depo}
              damga={kazanilan === id ? <Kase ad="Kazanıldı" bas /> : null}
              eylem={
                kazanilan === id ? null : (
                  <button type="button" class="dugme dugme--yesil" onClick={() => kazan(id, t)}>
                    <Simge ad="kazanilan" kucuk />
                    Kazanıldı
                  </button>
                )
              }
            >
              <SonTeklif teklif={isletmeTeklifleri(teklifler, id)[0]} />
            </GorusmeKarti>
          ))}
        </div>
      )}
    </section>
  );
}
