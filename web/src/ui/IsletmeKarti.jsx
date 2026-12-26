// Sonuç listesindeki işletme kartı: kim, nasıl ulaşılır, ne önerilir, ne kadar tutar, takipte nerede.
import { useId, useState } from 'preact/hooks';
import { adresMetni, guvenliLink } from '../lib/bicim.js';
import { onerilenPaketId, paketTablosu } from '../lib/fiyat.js';
import { mesajOlustur } from '../lib/mesaj.js';
import { guzelAd } from '../lib/metin.js';
import { cozumOner, sektor } from '../lib/sektor.js';
import { alanAdi } from '../lib/site.js';
import { oncelik } from '../lib/skor.js';
import { TAKIP_DURUMLARI } from '../lib/takip.js';
import { telefonlar, telLinki, tercihEdilen, whatsappLinki } from '../lib/telefon.js';
import { IsletmeDetay } from './IsletmeDetay.jsx';
import { Simge } from './ortak.jsx';

export const ONCELIK_ADI = { sicak: 'Sıcak', ilik: 'Ilık', soguk: 'Soğuk' };

export const yolTarifiLinki = (k) => `https://www.google.com/maps/dir/?api=1&destination=${k.lat},${k.lon}`;

const EPOSTA = /^[^@\s"<>]+@[^@\s"<>]+\.[^@\s"<>]+$/;

/** Kartın WhatsApp ve Ara bağlantıları için numaralar ve ilk mesaj. */
export function ulasim(kayit, ayar) {
  const tumu = telefonlar(kayit);
  const cep = tumu.find((t) => t.mobil) || null;
  const mesaj = mesajOlustur(kayit, sektor(kayit.s), ayar);
  return { tumu, cep, ara: tercihEdilen(tumu), mesaj, whatsapp: cep ? whatsappLinki(cep, mesaj) : '' };
}

function DisLink({ href, children }) {
  const guvenli = guvenliLink(href);
  if (!guvenli) return <span>{children}</span>;
  return (
    <a href={guvenli} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Hesaplar({ sozluk, ek = '' }) {
  const adlar = Object.keys(sozluk || {});
  if (!adlar.length) return null;
  return adlar.map((ad, n) => (
    <>
      {n ? ', ' : ''}
      <DisLink href={sozluk[ad]}>{ek ? `${ad} ${ek}` : ad}</DisLink>
    </>
  ));
}

/** Kartın iletişim satırı: başında türünü gösteren küçük simge. */
export function BilgiSatiri({ simge, soluk = false, children }) {
  return (
    <li class={soluk ? 'soluk' : undefined}>
      <Simge ad={simge} kucuk />
      <span>{children}</span>
    </li>
  );
}

export function TakipSecimi({ takip, onSec }) {
  return (
    <label class="takip-secim">
      <span>Takip durumu</span>
      <select value={takip?.durum ?? ''} onChange={(e) => onSec(e.currentTarget.value)}>
        {takip ? null : <option value="">Takipte değil</option>}
        {TAKIP_DURUMLARI.map((d) => (
          <option key={d.id} value={d.id}>
            {d.ad}
          </option>
        ))}
      </select>
    </label>
  );
}

export function IsletmeKarti({ kayit, ayar, takip, onTakip, onTeklif }) {
  const [acik, setAcik] = useState(false);
  const id = useId();
  const s = sektor(kayit.s);
  const o = oncelik(kayit.p);
  const u = ulasim(kayit, ayar);
  const cozumler = cozumOner(kayit);
  const paket = paketTablosu(s, ayar, onerilenPaketId(kayit, ayar)).find((p) => p.onerilen);
  const adres = adresMetni(kayit.a);
  const yer = [kayit.mahalle, kayit.ilce].filter(Boolean).join(', ');
  const site = guvenliLink(kayit.w);

  return (
    <article class="kart kart--ikili" data-puan={kayit.p} aria-labelledby={`${id}-ad`}>
      <div class="kart-ust">
        <p class={`puan puan--${o}`} title="Satış fırsatı puanı (100 üzerinden)">
          <span class="puan-sayi">{kayit.p}</span>
          <span>{ONCELIK_ADI[o]}</span>
        </p>
        <div class="kart-kimlik">
          <h3 class="kart-ad" id={`${id}-ad`}>
            {guzelAd(kayit.ad)}
          </h3>
          <p class="kart-sektor">
            {s.ad}
            {kayit.k ? <span class="soluk"> ({kayit.k})</span> : null}
          </p>
        </div>
      </div>

      <div class="kart-govde">
        <div>
          {kayit.d === 'gecici_kapali' ? <p class="kart-not">Geçici olarak kapalı görünüyor.</p> : null}
          <ul class="kart-bilgi">
            {u.tumu.map((t) => (
              <BilgiSatiri key={t.e164} simge="telefon">
                <a href={telLinki(t)}>{t.gorunen}</a>
                {t.mobil ? <span class="etiket">cep</span> : null}
                {t.ozel ? <span class="etiket">çağrı merkezi</span> : null}
              </BilgiSatiri>
            ))}
            {(kayit.e || []).map((e) => (
              <BilgiSatiri key={e} simge="eposta">
                {EPOSTA.test(e) ? <a href={`mailto:${e}`}>{e}</a> : e}
              </BilgiSatiri>
            ))}
            {kayit.w ? (
              <BilgiSatiri simge="web">
                {site ? (
                  <a href={site} target="_blank" rel="noopener noreferrer">
                    {alanAdi(site) || site}
                  </a>
                ) : (
                  kayit.w
                )}
                {kayit.wt === 'ucretsiz' ? <span class="etiket">ücretsiz alt alan</span> : null}
                {kayit.site === 'acilmadi' ? <span class="etiket etiket--uyari">HTTPS ile açılmadı</span> : null}
                {kayit.site === 'aciliyor' ? <span class="etiket">HTTPS ile açılıyor</span> : null}
              </BilgiSatiri>
            ) : null}
            {!kayit.w && kayit.es ? (
              <BilgiSatiri simge="web" soluk>
                Eski adresi {alanAdi(kayit.es)} (business.site kapandı)
              </BilgiSatiri>
            ) : null}
            {!kayit.w && kayit.os ? (
              <BilgiSatiri simge="web" soluk>
                E-posta alan adı {alanAdi(kayit.os)}: sitesi olabilir, önce bakın
              </BilgiSatiri>
            ) : null}
            {Object.keys(kayit.so || {}).length ? (
              <BilgiSatiri simge="sosyal">
                <Hesaplar sozluk={kayit.so} />
              </BilgiSatiri>
            ) : null}
            {Object.keys(kayit.pl || {}).length ? (
              <BilgiSatiri simge="sosyal">
                <Hesaplar sozluk={kayit.pl} ek="sayfası" />
              </BilgiSatiri>
            ) : null}
            {adres || yer ? (
              <BilgiSatiri simge="konum">
                {adres}
                {adres && yer ? ', ' : ''}
                <span class="soluk">{yer}</span>
              </BilgiSatiri>
            ) : null}
          </ul>
        </div>

        <div class="kart-oneri">
          <h4 class="kart-alt-baslik">Önerilen çözümler</h4>
          <ol class="kart-cozumler">
            {cozumler.map((c) => (
              <li key={c.id}>{c.ad}</li>
            ))}
          </ol>
          {paket ? (
            <p class="kart-paket">
              {paket.ad} paket: <strong>{paket.kurulum_metin}</strong> kurulum, <strong>{paket.aylik_metin}</strong> aylık
            </p>
          ) : null}
        </div>
      </div>

      <div class="kart-eylemler">
        {u.whatsapp ? (
          <a class="dugme dugme--wa" href={u.whatsapp} target="_blank" rel="noopener noreferrer">
            <Simge ad="whatsapp" kucuk />
            WhatsApp
          </a>
        ) : null}
        {u.ara ? (
          <a class="dugme" href={telLinki(u.ara)}>
            <Simge ad="telefon" kucuk />
            Ara
          </a>
        ) : null}
        <button type="button" class="dugme dugme--ana" onClick={() => onTeklif?.(kayit)}>
          <Simge ad="gonder" kucuk />
          Teklif gönder
        </button>
        <a class="dugme" href={yolTarifiLinki(kayit)} target="_blank" rel="noopener noreferrer">
          <Simge ad="konum" kucuk />
          Yol tarifi
        </a>
      </div>

      <div class="kart-alt">
        <TakipSecimi takip={takip} onSec={(durum) => onTakip?.(kayit, { durum, not: takip?.not ?? '' })} />
        <button type="button" class="dugme-metin" aria-expanded={acik} aria-controls={acik ? `${id}-detay` : undefined} onClick={() => setAcik(!acik)}>
          {acik ? 'Ayrıntıları kapat' : 'Ayrıntılar'}
        </button>
      </div>
      {acik ? (
        <div id={`${id}-detay`} class="acilir">
          <IsletmeDetay kayit={kayit} ayar={ayar} takip={takip} onTakip={onTakip} mesaj={u.mesaj} />
        </div>
      ) : null}
    </article>
  );
}
