// Son altı ayın geliri ve gideri. Her ay yazarkasanın bir tuşudur; basınca o ayın fişi çıkar. Aynı sayılar tablo
// olarak da okunur (AylikTablo); tuşlar orada da durur.
import { ayAdi, ayKisa } from '../lib/gun.js';
import { grafikOlcegi } from '../lib/muhasebe.js';
import { kurusMetni } from '../lib/para.js';

const AD = 'Son altı ayın geliri ve gideri';
const okunan = (a) => `${ayAdi(a.ay)}, ${a.gelir || a.gider ? `gelir ${kurusMetni(a.gelir)}, gider ${kurusMetni(a.gider)}` : 'kayıt yok'}`;

function Sutun({ tur, deger, tavan }) {
  return <span class={`sutun sutun--${tur}`} style={{ height: `${(deger / tavan) * 100}%`, minHeight: deger ? '3px' : undefined }} />;
}

/** aylar: [{ay, gelir, gider}] (kuruş). ay: seçili ay. sutunlu: false ise yalnız ay tuşları. */
export function AylikGrafik({ aylar, ay, onAy, sutunlu = true }) {
  const enBuyuk = Math.max(...aylar.map((a) => Math.max(a.gelir, a.gider)));
  const { tavan, cizgiler } = grafikOlcegi(enBuyuk);
  return (
    <div class={enBuyuk ? 'grafik' : 'grafik grafik--bos'} role="group" aria-label={AD}>
      {sutunlu ? (
        <div class="grafik-cizgiler" aria-hidden="true">
          {enBuyuk ? (
            cizgiler.map((c) => (
              <span key={c.deger} style={{ bottom: `${(c.deger / tavan) * 100}%` }}>
                <span>{c.ad}</span>
              </span>
            ))
          ) : (
            <p>Kayıt girdikçe aylar burada yan yana görünür.</p>
          )}
        </div>
      ) : null}
      {aylar.map((a) => (
        <button key={a.ay} type="button" class="grafik-ay" aria-pressed={a.ay === ay} aria-label={okunan(a)} onClick={() => onAy(a.ay)}>
          {sutunlu ? (
            <span class="grafik-sutunlar" aria-hidden="true">
              <Sutun tur="gelir" deger={a.gelir} tavan={tavan} />
              <Sutun tur="gider" deger={a.gider} tavan={tavan} />
            </span>
          ) : null}
          <span class="tus" aria-hidden="true">
            {ayKisa(a.ay)}
          </span>
          {a.gelir || a.gider ? (
            <span class="ipucu" aria-hidden="true">
              <span>{ayAdi(a.ay)}</span>
              <span class="ipucu-gelir">
                <b>{kurusMetni(a.gelir)}</b> gelir
              </span>
              <span class="ipucu-gider">
                <b>{kurusMetni(a.gider)}</b> gider
              </span>
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function AylikTablo({ aylar, ay }) {
  return (
    <table class="aylik-tablo" aria-label={AD}>
      <thead>
        <tr>
          <th scope="col">Ay</th>
          <th scope="col">Gelir</th>
          <th scope="col">Gider</th>
          <th scope="col">Net</th>
        </tr>
      </thead>
      <tbody>
        {aylar.map((a) => (
          <tr key={a.ay} class={a.ay === ay ? 'aylik-secili' : undefined}>
            <th scope="row">{ayAdi(a.ay)}</th>
            <td>{kurusMetni(a.gelir)}</td>
            <td>{kurusMetni(a.gider)}</td>
            <td>{kurusMetni(a.gelir - a.gider)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
