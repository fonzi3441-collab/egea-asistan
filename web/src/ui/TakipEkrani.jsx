// Takip ekranı: ekibin takip ettiği işletmeler, durum ve notlarıyla (Firestore'da ortak).
import { useMemo, useState } from 'preact/hooks';
import { sayi, tarihSaatMetni } from '../lib/bicim.js';
import { sade } from '../lib/metin.js';
import { sektor } from '../lib/sektor.js';
import { durumAdi, NOT_SINIRI, TAKIP_DURUMLARI } from '../lib/takip.js';
import { telefon, telLinki, whatsappLinki } from '../lib/telefon.js';
import { TakipSecimi } from './IsletmeKarti.jsx';
import { EkranBasligi } from './ortak.jsx';

const zamani = (d) => (d instanceof Date ? d.getTime() : d ? new Date(d).getTime() || 0 : 0);

function TakipKarti({ id, t, kaydet }) {
  const [duzenle, setDuzenle] = useState(false);
  const [not, setNot] = useState(t.not ?? '');
  const o = t.ozet || {};
  const tel = telefon(o.tel);
  const yer = [o.mahalle, o.ilce, o.il].filter(Boolean).join(', ');

  function notuKaydet(e) {
    e.preventDefault();
    kaydet(id, { durum: t.durum, not }, o);
    setDuzenle(false);
  }

  return (
    <article class={`kart takip-kart takip--${t.durum}`}>
      <div class="kart-ust">
        <div class="kart-kimlik">
          <h2 class="kart-ad">{o.ad || id}</h2>
          <p class="kart-sektor">
            {o.sektor ? sektor(o.sektor).ad : ''}
            {o.sektor && yer ? ', ' : ''}
            <span class="soluk">{yer}</span>
          </p>
        </div>
        <p class="durum-etiketi">{durumAdi(t.durum)}</p>
      </div>
      {tel ? (
        <p class="kart-eylemler kart-eylemler--sade">
          {tel.mobil ? (
            <a class="dugme dugme--wa" href={whatsappLinki(tel, '')} target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          ) : null}
          <a class="dugme" href={telLinki(tel)}>
            Ara {tel.gorunen}
          </a>
        </p>
      ) : null}
      {duzenle ? (
        <form class="takip-notu" onSubmit={notuKaydet}>
          <label>
            <span>Not</span>
            <textarea rows={3} maxLength={NOT_SINIRI} value={not} onInput={(e) => setNot(e.currentTarget.value)} />
          </label>
          <div class="satir">
            <button type="submit" class="dugme dugme--ince">Notu kaydet</button>
            <button type="button" class="dugme-metin" onClick={() => { setNot(t.not ?? ''); setDuzenle(false); }}>
              Vazgeç
            </button>
          </div>
        </form>
      ) : (
        <p class="takip-not">
          {t.not ? t.not : <span class="soluk">Not yok.</span>}{' '}
          <button type="button" class="dugme-metin" onClick={() => setDuzenle(true)}>
            {t.not ? 'Notu düzenle' : 'Not ekle'}
          </button>
        </p>
      )}
      <div class="kart-alt">
        <TakipSecimi takip={t} onSec={(durum) => kaydet(id, { durum, not: t.not ?? '' }, o)} />
        <p class="soluk kucuk">
          Son değişiklik {t.guncelleyen || 'bilinmiyor'}, {tarihSaatMetni(t.guncelleme)}
        </p>
      </div>
    </article>
  );
}

export function TakipEkrani({ takipler, depo }) {
  const [durum, setDurum] = useState('');
  const [metin, setMetin] = useState('');
  const [hata, setHata] = useState('');

  const liste = useMemo(
    () => [...takipler].map(([id, t]) => ({ id, t })).sort((a, b) => zamani(b.t.guncelleme) - zamani(a.t.guncelleme)),
    [takipler],
  );
  const sayilar = useMemo(() => {
    const m = new Map();
    for (const { t } of liste) m.set(t.durum, (m.get(t.durum) || 0) + 1);
    return m;
  }, [liste]);
  const aranan = sade(metin).trim();
  const gorunen = liste.filter(
    ({ t }) => (!durum || t.durum === durum) && (!aranan || sade(`${t.ozet?.ad} ${t.ozet?.mahalle} ${t.ozet?.ilce} ${t.not}`).includes(aranan)),
  );

  function kaydet(id, deger, ozet) {
    setHata('');
    // Çevrimdışıyken yazı bağlantı gelince biter; ekran beklemez, dinleyici hemen günceller.
    Promise.resolve(depo.takipKaydet(id, deger, ozet)).catch((h) => setHata(`Takip kaydedilemedi: ${h.message}`));
  }

  return (
    <section class="takip-ekrani">
      <EkranBasligi>Takip</EkranBasligi>
      {!liste.length ? (
        <p class="bos">
          Henüz takip ettiğiniz işletme yok. Bir bölge tarayın, kartlardaki "Takip durumu" menüsünden durum seçin; işletme buraya
          gelir ve ekibin tamamı görür.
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
          {hata ? (
            <p class="uyari uyari--hata" role="alert">
              {hata}
            </p>
          ) : null}
          {gorunen.length ? (
            <div class="liste">
              {gorunen.map(({ id, t }) => (
                <TakipKarti key={id} id={id} t={t} kaydet={kaydet} />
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
