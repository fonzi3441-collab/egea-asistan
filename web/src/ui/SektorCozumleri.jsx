// Sektörlere göre "neler yapılabilir" ve teklif formatları (A–E) ile itiraz cevapları; her bölüm kopyalanabilir.
import { useId, useState } from 'preact/hooks';
import { sayi } from '../lib/bicim.js';
import { sektor, sektorler } from '../lib/sektor.js';
import { cozumTeklifiMetni, ITIRAZLAR, itirazlarMetni, paketTeklifiMetni, sektorBolumleri } from '../lib/sektorSablon.js';
import { PaketTablosu } from './IsletmeDetay.jsx';
import { Kopyala, Simge } from './ortak.jsx';

function Bolum({ baslik, kopya, children }) {
  return (
    <section class="bolum">
      <div class="bolum-ust">
        <h3>{baslik}</h3>
        {kopya ? <Kopyala metin={kopya} /> : null}
      </div>
      {children}
    </section>
  );
}

function SektorAyrintisi({ s, ayar }) {
  const b = sektorBolumleri(s, ayar);
  return (
    <div class="sektor-ayrinti">
      {b.nedenSimdi ? <p class="neden-simdi">{b.nedenSimdi}</p> : null}
      {b.uyari ? <p class="uyari">{b.uyari}</p> : null}

      {b.sorunlar.length ? (
        <Bolum baslik="Sık yaşanan sorunlar">
          <ul>
            {b.sorunlar.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Bolum>
      ) : null}

      <Bolum baslik={`${s.ad} için neler yapılabilir?`}>
        <ol class="cozum-listesi">
          {b.cozumler.map((c) => (
            <li key={c.id}>
              <strong>{c.ad}</strong>
              {c.aciklama ? <p>{c.aciklama}</p> : null}
              {c.fayda ? <p class="fayda">Faydası: {c.fayda}</p> : null}
            </li>
          ))}
        </ol>
        <p class="soluk">
          Her sektörde ayrıca: Google İşletme Profili düzenleme, WhatsApp Business kurulumu, Google yorum toplama, yerel SEO ve sosyal
          medya içerik paketi.
        </p>
      </Bolum>

      <Bolum baslik="A. Paket teklifi" kopya={paketTeklifiMetni(s, ayar)}>
        <PaketTablosu paketler={b.A.paketler} />
        <p class="soluk">
          Fiyatlara {b.A.kdvMetni}. Teklif {b.A.gecerlilikGun} gün geçerli. Ödeme: {b.A.odeme}
        </p>
      </Bolum>

      <Bolum baslik="B. Çözüm odaklı teklif" kopya={cozumTeklifiMetni(s, ayar)}>
        <p>
          <strong>Konu:</strong> {b.B.konu}
        </p>
        <ol>
          {b.B.cozumler.map((c) => (
            <li key={c.id}>
              {c.ad}: {c.fayda}
            </li>
          ))}
        </ol>
        {b.B.roi ? (
          <p>
            Örnek hesap: {b.B.roi.hesap} ≈ aylık {b.B.roi.kazanc_metin}.
            {b.B.roi.ay ? ` ${b.B.onerilen.ad} paket yaklaşık ${b.B.roi.ay} ayda kendini öder.` : ''}
          </p>
        ) : null}
        <p class="soluk">
          Önerilen: {b.B.onerilen.ad}, {b.B.onerilen.kurulum_metin} kurulum ve {b.B.onerilen.aylik_metin} aylık; teslim{' '}
          {b.B.teslimGun} iş günü.
        </p>
      </Bolum>

      <Bolum baslik="C. İlk mesaj" kopya={b.C}>
        <pre class="mesaj">{b.C}</pre>
      </Bolum>

      <Bolum baslik="D. Takip mesajı" kopya={b.D}>
        <p class="soluk">Cevap gelmezse 3–4 gün sonra gönderin.</p>
        <pre class="mesaj">{b.D}</pre>
      </Bolum>

      <Bolum baslik="E. Başarı ölçütleri" kopya={b.E.map((x) => `- ${x}`).join('\n')}>
        <ul>
          {b.E.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Bolum>

      <Bolum baslik="İtirazlara cevaplar" kopya={itirazlarMetni()}>
        <dl class="itirazlar">
          {ITIRAZLAR.map(([itiraz, cevap]) => (
            <div key={itiraz}>
              <dt>{itiraz}</dt>
              <dd>{cevap}</dd>
            </div>
          ))}
        </dl>
      </Bolum>
    </div>
  );
}

/** sayilar verilirse (sonuç ekranı) yalnız sonuçtaki sektörler sayılarıyla; yoksa tüm sektörler listelenir. */
export function SektorCozumleri({ ayar, sayilar }) {
  const id = useId();
  const [acik, setAcik] = useState(null);
  const liste = sayilar
    ? [...sayilar].sort((a, b) => b[1] - a[1]).map(([sid, n]) => [sektor(sid), n])
    : sektorler.map((s) => [s, null]);

  if (!liste.length) return <p class="bos">Bu taramada sektör yok.</p>;
  return (
    <ul class="sektor-listesi">
      {liste.map(([s, n]) => (
        <li key={s.id} class={acik === s.id ? 'acik' : undefined}>
          <button type="button" class="sektor-dugme" aria-expanded={acik === s.id} aria-controls={acik === s.id ? `${id}-${s.id}` : undefined}
            onClick={() => setAcik(acik === s.id ? null : s.id)}>
            <span class="sektor-ad">{s.ad}</span>
            {n !== null ? <span class="sektor-sayi">{sayi(n)} işletme</span> : null}
            <Simge ad="sag" kucuk />
          </button>
          {acik === s.id ? (
            <div id={`${id}-${s.id}`} class="acilir">
              <SektorAyrintisi s={s} ayar={ayar} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
