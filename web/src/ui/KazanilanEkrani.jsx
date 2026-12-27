// Kazanılan: günü gelen ödemeler en üstte, altında müşteriler (sözleşmenin neresinde, ne alındı, ne alınacak).
import { useEffect, useId, useMemo, useState } from 'preact/hooks';
import { gunKisa } from '../lib/gun.js';
import { ELLE_ONEKI, yeniKimlik } from '../lib/kayit.js';
import { sade } from '../lib/metin.js';
import { vadesiGelenler } from '../lib/muhasebe.js';
import { hareketMusterisi, musteriListesi } from '../lib/musteri.js';
import { kurusMetni } from '../lib/para.js';
import { SektorYer } from './GorusmeKarti.jsx';
import { useHatirlanan } from './hafiza.jsx';
import { git, musteriAdresi } from './islemler.js';
import { MusteriFormu } from './MusteriFormu.jsx';
import { kaseliListe, Makbuz, odemeGeriAl, OdemePenceresi, useKase } from './Odemeler.jsx';
import { EkranBasligi, Simge } from './ortak.jsx';
import { arkadaYaz } from './parcalar.jsx';
import { SozlesmeSeridi } from './SozlesmeBolumu.jsx';

const ARAMA_SINIRI = 6; // bundan az müşteride arama kutusu kalabalık eder

function MusteriSatiri({ x }) {
  const { siradaki, geciken, alinan, alinacak } = x.odeme;
  return (
    <li class="musteri">
      <div class="musteri-kimlik">
        <h3 class="kart-ad">
          <a href={musteriAdresi(x.id)}>{x.ozet.ad || x.id}</a>
        </h3>
        <SektorYer ozet={x.ozet} />
      </div>
      <div class="musteri-sozlesme">
        <SozlesmeSeridi s={x.musteri?.sozlesme} durum={x.durum} tarihli />
      </div>
      <dl class="musteri-tutarlar">
        <div>
          <dt>Alındı</dt>
          <dd class="tutar tutar--arti">{kurusMetni(alinan)}</dd>
        </div>
        <div>
          <dt>Alınacak</dt>
          <dd class="tutar">{kurusMetni(alinacak)}</dd>
        </div>
        {geciken ? (
          <div>
            <dt>Geciken</dt>
            <dd class="tutar tutar--eksi">{kurusMetni(geciken)}</dd>
          </div>
        ) : siradaki ? (
          <div>
            <dt>Sıradaki</dt>
            <dd class="tutar">{`${gunKisa(siradaki.vade)}, ${kurusMetni(siradaki.tutar)}`}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}

export function KazanilanEkrani({ takipler, musteriler, hareketler, ayar, depo, bugun }) {
  const id = useId();
  const [metin, setMetin] = useHatirlanan('müşteri araması', '');
  const [ekle, setEkle] = useState(false);
  const [eklenen, setEklenen] = useState('');
  const [alinan, setAlinan] = useState(null);
  const [basilan, alindi] = useKase();
  const liste = useMemo(() => musteriListesi({ takipler, musteriler, hareketler, bugun }), [takipler, musteriler, hareketler, bugun]);
  const gelenler = useMemo(() => kaseliListe(hareketler, basilan, (l) => vadesiGelenler(l, bugun)), [hareketler, basilan, bugun]);
  const aramali = liste.length > ARAMA_SINIRI;
  const aranan = aramali ? sade(metin).trim() : '';
  const gorunen = aranan ? liste.filter((x) => sade(`${x.ozet.ad} ${x.ozet.mahalle ?? ''} ${x.ozet.ilce ?? ''} ${x.musteri?.dipnot ?? ''}`).includes(aranan)) : liste;
  const ozeti = (mid) => musteriler.get(mid)?.ozet ?? takipler.get(mid)?.ozet ?? null;

  // Yeni müşterinin kartı, kayıt listeye düşünce açılır; hemen geçilse önce "bulunamadı" yazısı görünürdü.
  useEffect(() => {
    if (eklenen && musteriler.has(eklenen)) git(musteriAdresi(eklenen));
  }, [eklenen, musteriler]);
  function musteriEkle(ozet) {
    const yeni = yeniKimlik(ELLE_ONEKI);
    setEklenen(yeni);
    return arkadaYaz(depo.musteriKaydet(yeni, { ozet, sozlesme: null, dipnot: '', kazanma: bugun }), 'Müşteri eklenemedi');
  }

  return (
    <section class="kazanilan">
      <div class="ekran-ust">
        <EkranBasligi>Kazanılan</EkranBasligi>
        <button type="button" class="dugme" onClick={() => setEkle(true)}>
          <Simge ad="arti" kucuk />
          Müşteri ekle
        </button>
      </div>
      {gelenler.length ? (
        <section class="kagit mk-bolum" aria-labelledby={`${id}-g`}>
          <div class="mk-bolum-ust">
            <h2 id={`${id}-g`}>Günü gelen ödemeler</h2>
          </div>
          <ul class="makbuzlar" aria-label="Günü gelen ödemeler">
            {gelenler.map((h) => (
              <Makbuz key={h.id} h={h} bugun={bugun} ayar={ayar} ozet={ozeti(h.musteriId)} adli={Boolean(h.musteriId)} bas={h.id === basilan}
                onAl={setAlinan} onGeriAl={(x) => odemeGeriAl(depo, x)} />
            ))}
          </ul>
        </section>
      ) : null}
      {liste.length ? (
        <section class="musteriler" aria-labelledby={`${id}-m`}>
          <div class="ekran-ust">
            <h2 id={`${id}-m`}>{`Müşteriler (${liste.length})`}</h2>
            {aramali ? (
              <input type="search" aria-label="Müşteri ara" placeholder="Müşteri ara" value={metin} onInput={(e) => setMetin(e.currentTarget.value)} />
            ) : null}
          </div>
          {gorunen.length ? (
            <ul class="kagit musteri-listesi" aria-label="Müşteriler">
              {gorunen.map((x) => (
                <MusteriSatiri key={x.id} x={x} />
              ))}
            </ul>
          ) : (
            <p class="bos">Bu aramaya uyan müşteri yok.</p>
          )}
        </section>
      ) : (
        <p class="bos">
          Henüz kazanılan müşteri yok. Olumlu ekranında "Kazanıldı" düğmesine basınca müşteri buraya gelir. Taramadan gelmeyen
          müşterilerinizi "Müşteri ekle" ile girebilirsiniz.
        </p>
      )}
      {ekle ? <MusteriFormu onKaydet={musteriEkle} onKapat={() => setEkle(false)} /> : null}
      {alinan ? (
        <OdemePenceresi hareket={alinan} ad={hareketMusterisi(alinan, musteriler, takipler)} hareketler={hareketler} depo={depo} bugun={bugun}
          onKapat={() => setAlinan(null)} onAlindi={alindi} />
      ) : null}
    </section>
  );
}
