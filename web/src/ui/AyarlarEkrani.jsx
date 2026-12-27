// Ayarlar: tekliflerin gideceği adres, ajans bilgileri (mesaj ve tekliflerde kullanılır), paket fiyatları, KDV,
// geçerlilik; ekip (yalnız sahip düzenler).
import { useEffect, useId, useState } from 'preact/hooks';
import { PAKETLER } from '../lib/ayarlar.js';
import { EkranBasligi, Simge } from './ortak.jsx';
import { arkadaYaz, bildir } from './parcalar.jsx';

const AJANS_ALANLARI = [
  ['ad', 'Ajans adı', 'text', 'organization', 'Örnek: Ege Dijital'],
  ['yetkili', 'Yetkili adı soyadı', 'text', 'name', 'Örnek: Deniz Yılmaz'],
  ['unvan', 'Unvan', 'text', 'organization-title', ''],
  ['telefon', 'Telefon', 'tel', 'tel', '0532 000 00 00'],
  ['e_posta', 'E-posta', 'email', 'email', 'ad@ajansiniz.com'],
  ['web', 'Web sitesi', 'url', 'url', 'https://ajansiniz.com'],
  ['adres', 'Adres', 'text', 'street-address', ''],
  ['slogan', 'Slogan', 'text', 'off', ''],
];

// "[Ajansınızın Adı]" gibi varsayılan yer tutucular alanda yazı olarak durmaz; kullanıcı silmek zorunda kalmasın.
const yerTutucuMu = (v) => typeof v === 'string' && /^\[.*\]$/.test(v.trim());

function Alan({ etiket, deger, degistir, tur = 'text', ...ek }) {
  const id = useId();
  return (
    <div class="alan">
      <label for={id}>{etiket}</label>
      <input id={id} type={tur} value={yerTutucuMu(deger) ? '' : (deger ?? '')} onInput={(e) => degistir(e.currentTarget.value)} {...ek} />
    </div>
  );
}

function SayiAlani({ etiket, deger, degistir, ...ek }) {
  return (
    <Alan etiket={etiket} tur="number" inputMode="numeric" min="0" step="1" deger={deger}
      degistir={(v) => degistir(v === '' ? '' : Number(v))} {...ek} />
  );
}

const gecerliSayi = (x) => Number.isFinite(x) && x >= 0;

function Ekip({ depo, oturum }) {
  const id = useId();
  const [ekip, setEkip] = useState(null);
  const [eposta, setEposta] = useState('');
  const [hata, setHata] = useState('');
  const sahip = oturum?.rol === 'sahip';
  useEffect(() => depo.ekipDinle?.((l) => setEkip(l)), [depo]);

  async function ekle(e) {
    e.preventDefault();
    setHata('');
    try {
      await depo.uyeEkle(eposta);
      setEposta('');
    } catch (h) {
      setHata(h.message);
    }
  }

  async function cikar(kim) {
    if (!window.confirm(`${kim} ekipten çıkarılsın mı? Bu hesap uygulamaya giremez.`)) return;
    setHata('');
    try {
      await depo.uyeSil(kim);
    } catch (h) {
      setHata(h.message);
    }
  }

  return (
    <section class="ayar-bolumu" aria-labelledby={`${id}-baslik`}>
      <h2 id={`${id}-baslik`}>Ekip</h2>
      <p class="soluk">Uygulamaya yalnız bu listedeki Google hesapları girebilir. {sahip ? '' : 'Listeyi sahip düzenler.'}</p>
      {ekip === null ? (
        <p role="status">Ekip yükleniyor…</p>
      ) : (
        <ul class="ekip-listesi">
          {ekip.map((u) => (
            <li key={u.eposta}>
              <span class="ekip-eposta">{u.eposta}</span>
              <span class="etiket">{u.rol === 'sahip' ? 'sahip' : 'üye'}</span>
              {sahip && u.rol !== 'sahip' ? (
                <button type="button" class="dugme-metin" aria-label={`${u.eposta} adresini ekipten çıkar`} onClick={() => cikar(u.eposta)}>
                  Çıkar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {sahip ? (
        <form class="satir satir--form" onSubmit={ekle}>
          <div class="alan">
            <label for={`${id}-eposta`}>Eklenecek e-posta</label>
            <input id={`${id}-eposta`} type="email" autocomplete="off" required value={eposta} onInput={(e) => setEposta(e.currentTarget.value)}
              placeholder="ornek@gmail.com" />
          </div>
          <button type="submit" class="dugme">Ekibe ekle</button>
        </form>
      ) : null}
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata}
        </p>
      ) : null}
    </section>
  );
}

/** Teklifin gideceği adres. Bağlanınca hemen kaydedilir; formdaki yarım kalmış değişiklikler buna karışmaz. */
function GonderenAdresi({ ayar, depo, onDegisti }) {
  const [hata, setHata] = useState(null);
  const [suruyor, setSuruyor] = useState(false);
  const adres = ayar.gonderim.eposta;
  useEffect(() => {
    depo.eposta.hazirla();
  }, [depo]);

  async function bagla() {
    setHata(null);
    setSuruyor(true);
    try {
      const gonderim = { ...ayar.gonderim, eposta: await depo.eposta.bagla('') };
      onDegisti(gonderim);
      arkadaYaz(depo.ayarlariKaydet({ ...ayar, gonderim }), 'Gönderen adresi kaydedilemedi');
      if (gonderim.eposta !== adres) bildir(`Teklifler bundan sonra ${gonderim.eposta} adresinden gider.`);
    } catch (h) {
      setHata(h);
    } finally {
      setSuruyor(false);
    }
  }

  return (
    <section class="ayar-bolumu">
      <h2>Teklif hangi e-postadan gitsin?</h2>
      {adres ? (
        <p class="gonderen-adresi">
          <Simge ad="eposta" />
          <strong>{adres}</strong>
        </p>
      ) : (
        <p class="soluk">Bir Google hesabı bağlayın; "Teklif gönder" dediğinizde e-posta o adresten çıkar ve Gmail'inizin "Gönderilenler" kutusunda durur.</p>
      )}
      <button type="button" class={adres ? 'dugme' : 'dugme dugme--ana'} onClick={bagla} disabled={suruyor}>
        {suruyor ? 'Google penceresi bekleniyor…' : adres ? 'Başka hesap seç' : 'Google hesabını bağla'}
      </button>
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata.message}{' '}
          {hata.baglanti ? (
            <a href={hata.baglanti} target="_blank" rel="noopener">
              Google sayfasını aç
            </a>
          ) : null}
        </p>
      ) : null}
      <details class="soluk">
        <summary>Google "Bu uygulama doğrulanmadı" derse</summary>
        <p>
          Bu uyarı, uygulamanın yalnız size ait olmasından çıkar. "Gelişmiş" yazısına, sonra "devam et" linkine basın ve "adınıza e-posta gönderme" kutusunu
          işaretleyin. İzin yalnız e-posta göndermek içindir; gelen kutunuz okunmaz.
        </p>
      </details>
    </section>
  );
}

export function AyarlarEkrani({ ayar, depo, oturum }) {
  const [taslak, setTaslak] = useState(() => structuredClone(ayar));
  const [degisti, setDegisti] = useState(false);
  const [durum, setDurum] = useState({ tur: '', metin: '' });

  // Başka bir cihazdan gelen ayar, düzenleme yapılmıyorsa ekrana yansır.
  useEffect(() => {
    if (!degisti) setTaslak(structuredClone(ayar));
  }, [ayar]);

  const guncelle = (bolum, alan) => (v) => {
    setDegisti(true);
    setTaslak((t) => ({ ...t, [bolum]: { ...t[bolum], [alan]: v } }));
  };
  const paketGuncelle = (grup, paket, alan) => (v) => {
    setDegisti(true);
    setTaslak((t) => {
      const eski = t.teklif[grup] || {};
      const yeni = alan ? { ...eski, [paket]: { ...eski[paket], [alan]: v } } : { ...eski, [paket]: v };
      return { ...t, teklif: { ...t.teklif, [grup]: yeni } };
    });
  };

  function kaydet(e) {
    e.preventDefault();
    const t = taslak.teklif;
    const sayilar = [
      ...PAKETLER.flatMap((p) => [t.fiyatlar?.[p]?.kurulum, t.fiyatlar?.[p]?.aylik, t.teslim_suresi_gun?.[p]]),
      t.kdv_orani,
      t.gecerlilik_gun,
    ];
    if (!sayilar.every(gecerliSayi)) {
      setDurum({ tur: 'hata', metin: 'Fiyat, gün ve KDV alanları boş bırakılamaz; 0 ya da daha büyük bir sayı yazın.' });
      return;
    }
    const kaydedilecek = {
      ...taslak,
      teklif: { ...t, neden_biz: (t.neden_biz || []).map((x) => x.trim()).filter(Boolean) },
    };
    setDurum({ tur: '', metin: 'Kaydediliyor…' });
    // Çevrimdışıyken yazı bağlantı gelince biter; dinleyici ayarı hemen günceller, ekranı bekletmeyiz.
    Promise.resolve(depo.ayarlariKaydet(kaydedilecek))
      .then(() => setDurum({ tur: '', metin: 'Ayarlar kaydedildi.' }))
      .catch((h) => setDurum({ tur: 'hata', metin: `Ayarlar kaydedilemedi: ${h.message}` }));
    setDegisti(false);
  }

  const a = taslak.ajans;
  const t = taslak.teklif;
  const firebase = depo.mod === 'firebase';

  return (
    <section class="ayarlar">
      <EkranBasligi>Ayarlar</EkranBasligi>
      {depo.eposta ? <GonderenAdresi ayar={ayar} depo={depo} onDegisti={(gonderim) => setTaslak((x) => ({ ...x, gonderim }))} /> : null}

      <form onSubmit={kaydet} class="ayar-formu">
        <section class="ayar-bolumu">
          <h2>Ajans</h2>
          <p class="soluk">WhatsApp mesajlarında ve tekliflerde bu bilgiler yazar.</p>
          <div class="alanlar">
            {AJANS_ALANLARI.map(([alan, etiket, tur, oto, ornek]) => (
              <Alan key={alan} etiket={etiket} tur={tur} autocomplete={oto} placeholder={ornek || undefined} deger={a[alan]}
                degistir={guncelle('ajans', alan)} />
            ))}
          </div>
        </section>

        <section class="ayar-bolumu">
          <h2>Paketler ve fiyatlar</h2>
          <p class="soluk">Taban fiyatlar; her sektörün çarpanıyla yuvarlanarak tekliflere girer.</p>
          {PAKETLER.map((p) => (
            <fieldset key={p} class="paket-alani">
              <legend>{t.paket_adlari?.[p] || p}</legend>
              <div class="alanlar alanlar--dar">
                <Alan etiket="Paket adı" deger={t.paket_adlari?.[p]} degistir={paketGuncelle('paket_adlari', p)} />
                <SayiAlani etiket={`Kurulum (${t.para_birimi || 'TL'})`} deger={t.fiyatlar?.[p]?.kurulum} degistir={paketGuncelle('fiyatlar', p, 'kurulum')} />
                <SayiAlani etiket={`Aylık (${t.para_birimi || 'TL'})`} deger={t.fiyatlar?.[p]?.aylik} degistir={paketGuncelle('fiyatlar', p, 'aylik')} />
                <SayiAlani etiket="Teslim (iş günü)" deger={t.teslim_suresi_gun?.[p]} degistir={paketGuncelle('teslim_suresi_gun', p)} />
              </div>
            </fieldset>
          ))}
          <div class="alanlar">
            <div class="alan">
              <label for="ayar-onerilen">Önerilen paket</label>
              <select id="ayar-onerilen" value={t.onerilen_paket} onChange={(e) => guncelle('teklif', 'onerilen_paket')(e.currentTarget.value)}>
                {PAKETLER.map((p) => (
                  <option key={p} value={p}>
                    {t.paket_adlari?.[p] || p}
                  </option>
                ))}
              </select>
            </div>
            <SayiAlani etiket="KDV oranı (%)" deger={t.kdv_orani} degistir={guncelle('teklif', 'kdv_orani')} />
            <SayiAlani etiket="Teklif geçerlilik süresi (gün)" deger={t.gecerlilik_gun} degistir={guncelle('teklif', 'gecerlilik_gun')} />
            <Alan etiket="Para birimi" deger={t.para_birimi} degistir={guncelle('teklif', 'para_birimi')} maxLength={8} />
          </div>
          <label class="suzgec-onay">
            <input type="checkbox" checked={Boolean(t.fiyatlara_kdv_dahil)} onChange={(e) => guncelle('teklif', 'fiyatlara_kdv_dahil')(e.currentTarget.checked)} />
            <span>Fiyatlara KDV dahil</span>
          </label>
          <div class="alan">
            <label for="ayar-odeme">Ödeme koşulları</label>
            <textarea id="ayar-odeme" rows={3} value={t.odeme_kosullari} onInput={(e) => guncelle('teklif', 'odeme_kosullari')(e.currentTarget.value)} />
          </div>
          <div class="alan">
            <label for="ayar-neden">Neden biz? (her satıra bir madde)</label>
            <textarea id="ayar-neden" rows={4} value={(t.neden_biz || []).join('\n')}
              onInput={(e) => guncelle('teklif', 'neden_biz')(e.currentTarget.value.split('\n'))} />
          </div>
        </section>

        <section class="ayar-bolumu">
          <h2>Mesaj</h2>
          <Alan etiket="Mesajın son satırı" deger={taslak.mesaj?.ret_satiri} degistir={guncelle('mesaj', 'ret_satiri')} />
          <p class="soluk">İstenmeyen ileti kuralları gereği mesajın sonunda "almak istemezseniz RET yazın" gibi bir satır bulunmalı.</p>
        </section>

        <div class="kaydet-cubugu">
          <button type="submit" class="dugme dugme--ana">Ayarları kaydet</button>
          <span role="status" class={durum.tur === 'hata' ? 'hata-metni' : 'soluk'}>
            {durum.metin}
          </span>
        </div>
      </form>

      {firebase ? <Ekip depo={depo} oturum={oturum} /> : null}

      <section class="ayar-bolumu">
        <h2>Hesap</h2>
        {firebase ? (
          <div class="satir">
            <p>
              Giriş yapan: <strong>{oturum?.kullanici?.eposta}</strong> ({oturum?.rol === 'sahip' ? 'sahip' : 'üye'})
            </p>
            <button type="button" class="dugme" onClick={() => depo.cikisYap()}>
              Çıkış yap
            </button>
          </div>
        ) : (
          <p class="soluk">Yerel mod: giriş yok, takip ve ayarlar yalnız bu tarayıcıda saklanır.</p>
        )}
      </section>
    </section>
  );
}
