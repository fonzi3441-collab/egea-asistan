// Takip: süren ve olumsuz biten görüşmeler. Olumlu dönenler ve kazanılanlar kendi ekranlarındadır; kart durumu
// değişince oraya geçer.
import { useMemo } from 'preact/hooks';
import { sayi } from '../lib/bicim.js';
import { sade } from '../lib/metin.js';
import { TAKIP_DURUMLARI, takipBolumu } from '../lib/takip.js';
import { Basvurular } from './Basvurular.jsx';
import { GorusmeKarti } from './GorusmeKarti.jsx';
import { useHatirlanan } from './hafiza.jsx';
import { EkranBasligi } from './ortak.jsx';

const zamani = (t) => (t.guncelleme instanceof Date ? t.guncelleme.getTime() : 0);

/** Bölümdeki işletmeler, son değişen başta: [{id, t}] */
export const bolumListesi = (takipler, bolum) =>
  [...takipler]
    .filter(([, t]) => takipBolumu(t.durum) === bolum)
    .map(([id, t]) => ({ id, t }))
    .sort((a, b) => zamani(b.t) - zamani(a.t));

export function TakipEkrani({ takipler, basvurular = [], depo }) {
  const [secilen, setDurum] = useHatirlanan('takip durumu', '');
  const [metin, setMetin] = useHatirlanan('takip araması', '');

  const liste = useMemo(() => bolumListesi(takipler, 'takip'), [takipler]);
  const sayilar = useMemo(() => {
    const m = new Map();
    for (const { t } of liste) m.set(t.durum, (m.get(t.durum) || 0) + 1);
    return m;
  }, [liste]);
  const durum = sayilar.has(secilen) ? secilen : ''; // seçili durumdaki son kart da başka duruma geçtiyse hepsi görünür
  const aranan = sade(metin).trim();
  const gorunen = liste.filter(
    ({ t }) => (!durum || t.durum === durum) && (!aranan || sade(`${t.ozet?.ad} ${t.ozet?.mahalle} ${t.ozet?.ilce} ${t.not}`).includes(aranan)),
  );

  return (
    <section class="takip-ekrani">
      <EkranBasligi>Takip</EkranBasligi>
      <Basvurular basvurular={basvurular} depo={depo} />
      {!liste.length ? (
        <p class="bos">
          Süren görüşme yok. Bir bölge tarayın, karttaki "Takip durumu" menüsünden durum seçin; işletme buraya gelir ve ekibin
          tamamı görür.
        </p>
      ) : (
        <>
          <div class="suzgecler">
            <label class="suzgec">
              <span>Durum</span>
              <select value={durum} onChange={(e) => setDurum(e.currentTarget.value)}>
                <option value="">Tümü ({sayi(liste.length)})</option>
                {TAKIP_DURUMLARI.filter((d) => sayilar.has(d.id)).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.ad} ({sayi(sayilar.get(d.id))})
                  </option>
                ))}
              </select>
            </label>
            <label class="suzgec suzgec--arama">
              <span>Ara</span>
              <input type="search" value={metin} onInput={(e) => setMetin(e.currentTarget.value)} placeholder="İşletme, mahalle ya da not" />
            </label>
          </div>
          {gorunen.length ? (
            <div class="liste kart-kutusu">
              {gorunen.map(({ id, t }) => (
                <GorusmeKarti key={id} id={id} t={t} depo={depo} />
              ))}
            </div>
          ) : (
            <p class="bos">Bu süzgece uyan takip yok.</p>
          )}
        </>
      )}
    </section>
  );
}
