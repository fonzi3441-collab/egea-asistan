// Kartın "Ayrıntılar" bölümü: tespit, ilk mesaj, tüm çözümler, paketler, örnek kazanç hesabı, takip notu.
import { useEffect, useId, useState } from 'preact/hooks';
import { tarihSaatMetni } from '../lib/bicim.js';
import { onerilenPaketId, paketTablosu, roiHesapla } from '../lib/fiyat.js';
import { durumCumlesi, mesajOlustur } from '../lib/mesaj.js';
import { bolgeAdi, dijitalVarlik } from '../lib/site.js';
import { cozumOner, sektor } from '../lib/sektor.js';
import { durumAdi, NOT_SINIRI } from '../lib/takip.js';
import { Kopyala } from './ortak.jsx';

const ilkHarfiBuyut = (s) => (s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s);

export function PaketTablosu({ paketler }) {
  return (
    <div class="tablo-kap">
      <table class="paket-tablosu">
        <thead>
          <tr>
            <th scope="col">Paket</th>
            <th scope="col">Kurulum</th>
            <th scope="col">Aylık</th>
            <th scope="col">Teslim</th>
          </tr>
        </thead>
        <tbody>
          {paketler.map((p) => (
            <tr key={p.id} class={p.onerilen ? 'onerilen' : undefined}>
              <th scope="row">
                {p.ad}
                {p.onerilen ? <span class="etiket">önerilen</span> : null}
              </th>
              <td>{p.kurulum_metin}</td>
              <td>{p.aylik_metin}</td>
              <td>{p.teslim_gun ? `${p.teslim_gun} iş günü` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TakipNotu({ kayit, takip, onTakip }) {
  const id = useId();
  const [not, setNot] = useState(takip?.not ?? '');
  const [durum, setDurum] = useState('');
  useEffect(() => setNot(takip?.not ?? ''), [takip?.not]);

  function kaydet(e) {
    e.preventDefault();
    // Yazma çevrimdışıyken ancak bağlantı gelince biter; ekranı bekletmeyiz (dinleyici hemen günceller).
    Promise.resolve(onTakip?.(kayit, { durum: takip?.durum || 'yeni', not })).catch((h) => setDurum(`Not kaydedilemedi: ${h.message}`));
    setDurum('Not kaydedildi.');
  }

  return (
    <form class="takip-notu" onSubmit={kaydet}>
      <label for={`${id}-not`}>Takip notu</label>
      <textarea id={`${id}-not`} rows={3} maxLength={NOT_SINIRI} value={not} onInput={(e) => setNot(e.currentTarget.value)}
        placeholder="Örnek: Salı öğleden sonra tekrar uğra, sahibi Mehmet Bey." />
      <div class="satir">
        <button type="submit" class="dugme dugme--ince">Notu kaydet</button>
        <span role="status" class="soluk">{durum}</span>
      </div>
      {takip?.gecmis?.length ? (
        <ol class="gecmis" reversed>
          {[...takip.gecmis].reverse().map((g, n) => (
            <li key={n}>
              {durumAdi(g.durum)}: {g.kim}, {tarihSaatMetni(g.zaman)}
            </li>
          ))}
        </ol>
      ) : null}
    </form>
  );
}

export function IsletmeDetay({ kayit, ayar, takip, onTakip, mesaj }) {
  const s = sektor(kayit.s);
  const bolge = bolgeAdi(kayit);
  const ilkMesaj = mesaj ?? mesajOlustur(kayit, s, ayar);
  const cozumler = cozumOner(kayit, bolge, 0);
  const paketler = paketTablosu(s, ayar, onerilenPaketId(kayit, ayar), bolge);
  const onerilen = paketler.find((p) => p.onerilen);
  const roi = roiHesapla(s, onerilen, ayar.teklif.para_birimi ?? 'TL');

  return (
    <div class="detay">
      <section>
        <h4 class="kart-alt-baslik">Tespit</h4>
        <p>{ilkHarfiBuyut(durumCumlesi(kayit))}.</p>
        <p class="soluk">Bilinen dijital varlık: {dijitalVarlik(kayit)}</p>
      </section>

      <section>
        <h4 class="kart-alt-baslik">İlk mesaj</h4>
        <pre class="mesaj">{ilkMesaj}</pre>
        <Kopyala metin={ilkMesaj} />
      </section>

      <section>
        <h4 class="kart-alt-baslik">Neler yapılabilir</h4>
        <ol class="cozum-listesi">
          {cozumler.map((c) => (
            <li key={c.id}>
              <strong>{c.ad}</strong>
              {c.aciklama ? <p>{c.aciklama}</p> : null}
              {c.fayda ? <p class="fayda">Faydası: {c.fayda}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h4 class="kart-alt-baslik">Paketler</h4>
        <PaketTablosu paketler={paketler} />
        {onerilen?.icerik?.length ? <p class="soluk">{onerilen.ad} içeriği: {onerilen.icerik.join('; ')}</p> : null}
        {roi ? (
          <p>
            Örnek hesap: {roi.hesap} ≈ aylık {roi.kazanc_metin} ({roi.aciklama}).
            {roi.ay ? ` Bu varsayımla ${onerilen.ad} paket yaklaşık ${roi.ay} ayda kendini öder.` : ''}
          </p>
        ) : null}
      </section>

      <section>
        <h4 class="kart-alt-baslik">Takip</h4>
        <TakipNotu kayit={kayit} takip={takip} onTakip={onTakip} />
      </section>

      <p class="detay-kimlik soluk">
        Konum {kayit.lat}, {kayit.lon}. Veri güveni {String(kayit.g ?? '').replace('.', ',')}. Kayıt {kayit.id}.
      </p>
    </div>
  );
}
