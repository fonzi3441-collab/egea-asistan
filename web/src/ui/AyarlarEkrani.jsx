// Ayarlar. Kişiye özel: tekliflerin gideceği Google hesabı, tekliflerde yazacak ad ve telefon. Ortak: ajans bilgileri
// (mesaj ve tekliflerde kullanılır), paket fiyatları, KDV, geçerlilik; ekip (sahip ve tam yetkililer düzenler).
import { useEffect, useId, useState } from 'preact/hooks';
import { PAKETLER } from '../lib/ayarlar.js';
import { ekibiYonetir, hesapCikar, hesapEkle, kisiNesnesi, kisiyeGore, ROLLER } from '../lib/ekip.js';
import { ekipEpostasi } from '../lib/takip.js';
import { EkranBasligi } from './ortak.jsx';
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
  const [tam, setTam] = useState(false);
  const [hata, setHata] = useState('');
  const yonetir = ekibiYonetir(oturum?.rol);
  const ben = oturum?.kullanici?.eposta;
  useEffect(() => depo.ekipDinle?.((l) => setEkip(l)), [depo]);

  async function yap(is) {
    setHata('');
    try {
      await is();
    } catch (h) {
      setHata(h.message);
    }
  }

  function ekle(e) {
    e.preventDefault();
    return yap(async () => {
      const yeni = ekipEpostasi(eposta);
      if (ekip?.some((u) => u.eposta === yeni)) throw new Error('Bu hesap zaten ekipte. Yetkisini listedeki düğmeden değiştirebilirsiniz.');
      await depo.uyeKaydet(yeni, tam ? 'yonetici' : 'uye');
      setEposta('');
      setTam(false);
    });
  }

  const cikar = (kim) =>
    window.confirm(`${kim} ekipten çıkarılsın mı? Bu hesap uygulamaya giremez.`) ? yap(() => depo.uyeSil(kim)) : undefined;

  return (
    <section class="ayar-bolumu" aria-labelledby={`${id}-baslik`}>
      <h2 id={`${id}-baslik`}>Ekip</h2>
      <p class="soluk">
        Uygulamaya yalnız bu listedeki Google hesapları girebilir. {yonetir ? 'Tam yetkililer sizin gibi kişi ekler, çıkarır ve yetki verir.' : 'Listeyi sahip ve tam yetkililer düzenler.'}
      </p>
      {ekip === null ? (
        <p role="status">Ekip yükleniyor…</p>
      ) : (
        <ul class="ekip-listesi">
          {ekip.map((u) => {
            const tamYetkili = u.rol === 'yonetici';
            const yetkiDugmesi = tamYetkili ? 'Tam yetkiyi kaldır' : 'Tam yetki ver';
            return (
              <li key={u.eposta}>
                <span class="ekip-eposta">{u.eposta}</span>
                <span class="etiket">{ROLLER[u.rol]}</span>
                {yonetir && u.rol !== 'sahip' && u.eposta !== ben ? (
                  <span class="ekip-islem">
                    <button type="button" class="dugme-metin" aria-label={`${u.eposta}: ${yetkiDugmesi}`}
                      onClick={() => yap(() => depo.uyeKaydet(u.eposta, tamYetkili ? 'uye' : 'yonetici'))}>
                      {yetkiDugmesi}
                    </button>
                    <button type="button" class="dugme-metin" aria-label={`${u.eposta} adresini ekipten çıkar`} onClick={() => cikar(u.eposta)}>
                      Çıkar
                    </button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {yonetir ? (
        <form class="ekip-ekle" onSubmit={ekle}>
          <div class="satir satir--form">
            <div class="alan">
              <label for={`${id}-eposta`}>Eklenecek e-posta</label>
              <input id={`${id}-eposta`} type="email" autocomplete="off" required value={eposta} onInput={(e) => setEposta(e.currentTarget.value)}
                placeholder="ornek@gmail.com" />
            </div>
            <button type="submit" class="dugme">Ekibe ekle</button>
          </div>
          <label class="suzgec-onay">
            <input type="checkbox" checked={tam} onChange={(e) => setTam(e.currentTarget.checked)} />
            <span>Tam yetkili olsun (ekibe kişi ekleyip çıkarabilir)</span>
          </label>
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

/** Kişinin tekliflerinin gideceği Google hesabı. Seçince hemen kaydedilir; aşağıdaki ortak ayarlar buna karışmaz.
 *  gonderim: {eposta, hesaplar} (lib/ekip.js). */
function GonderenHesabi({ gonderim, depo }) {
  const id = useId();
  const [hata, setHata] = useState(null);
  const [suruyor, setSuruyor] = useState(false);
  const { eposta: secili, hesaplar } = gonderim;
  useEffect(() => {
    depo.eposta.hazirla();
  }, [depo]);

  const kaydet = (alanlar) => {
    arkadaYaz(depo.kisiKaydet(alanlar), 'Gönderen hesabı kaydedilemedi');
    if (alanlar.gonderen && alanlar.gonderen !== secili) bildir(`Teklifleriniz bundan sonra ${alanlar.gonderen} adresinden gider.`);
  };

  async function bagla() {
    setHata(null);
    setSuruyor(true);
    try {
      kaydet(hesapEkle(gonderim, await depo.eposta.bagla('')));
    } catch (h) {
      setHata(h);
    } finally {
      setSuruyor(false);
    }
  }

  return (
    <section class="ayar-bolumu" aria-labelledby={`${id}-baslik`}>
      <h2 id={`${id}-baslik`}>Teklif hangi e-postadan gitsin?</h2>
      <p class="soluk">
        {hesaplar.length
          ? 'Bu seçim yalnız size aittir; ekipteki herkes kendi hesabından gönderir.'
          : 'Bir Google hesabı bağlayın; "Teklif gönder" dediğinizde e-posta o adresten çıkar ve Gmail\'inizin "Gönderilenler" kutusunda durur. Ekipteki herkes kendi hesabını seçer.'}
      </p>
      {hesaplar.length ? (
        <ul class="hesap-listesi">
          {hesaplar.map((h, i) => (
            <li key={h}>
              <input type="radio" name={`${id}-hesap`} id={`${id}-${i}`} checked={h === secili} onChange={() => kaydet(hesapEkle(gonderim, h))} />
              <label for={`${id}-${i}`}>{h}</label>
              <button type="button" class="dugme-metin" aria-label={`${h} hesabını listeden çıkar`} onClick={() => kaydet(hesapCikar(gonderim, h))}>
                Çıkar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" class={hesaplar.length ? 'dugme' : 'dugme dugme--ana'} onClick={bagla} disabled={suruyor}>
        {suruyor ? 'Google penceresi bekleniyor…' : hesaplar.length ? 'Başka hesap ekle' : 'Google hesabını bağla'}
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
          Bu uyarı, uygulamanın yalnız ekibinize ait olmasından çıkar. "Gelişmiş" yazısına, sonra "devam et" linkine basın ve "adınıza e-posta gönderme" kutusunu
          işaretleyin. İzin yalnız e-posta göndermek içindir; gelen kutunuz okunmaz.
        </p>
      </details>
    </section>
  );
}

const IMZA_ALANLARI = [
  ['yetkili', 'Adınız soyadınız', 'text', 'name'],
  ['unvan', 'Unvanınız', 'text', 'organization-title'],
  ['telefon', 'Telefonunuz', 'tel', 'tel'],
  ['e_posta', 'E-postanız', 'email', 'email'],
];

/** Kişinin gönderdiği teklif ve mesajlarda ajans yetkilisinin yerine yazacak bilgiler. ajans: ortak ajans bilgileri. */
function KisiBilgileri({ imza, ajans, depo }) {
  const id = useId();
  const [taslak, setTaslak] = useState(null);
  const [durum, setDurum] = useState('');
  const gorunen = taslak ?? imza;
  const dolu = Object.values(imza).some(Boolean);

  function kaydet(e) {
    e.preventDefault();
    const temiz = Object.fromEntries(Object.entries(gorunen).map(([k, v]) => [k, v.trim()]));
    arkadaYaz(depo.kisiKaydet({ imza: temiz }), 'Bilgileriniz kaydedilemedi');
    setTaslak(null);
    setDurum('Bilgileriniz kaydedildi.');
  }

  return (
    <form class="ayar-bolumu" onSubmit={kaydet} role="group" aria-labelledby={`${id}-baslik`}>
      <h2 id={`${id}-baslik`}>Tekliflerde sizin adınız</h2>
      <p class="soluk">
        Sizin gönderdiğiniz teklif ve mesajlarda bunlar yazar; müşteri sizi arar. Boş bıraktığınız yerde ajansın bilgisi kalır
        {dolu ? '.' : `, şu an ${yerTutucuMu(ajans.yetkili) ? 'yetkili adı girilmemiş' : `"${ajans.yetkili}" yazıyor`}.`}
      </p>
      <div class="alanlar">
        {IMZA_ALANLARI.map(([alan, etiket, tur, oto]) => (
          <Alan key={alan} etiket={etiket} tur={tur} autocomplete={oto} placeholder={yerTutucuMu(ajans[alan]) ? undefined : ajans[alan] || undefined}
            deger={gorunen[alan]} maxLength={200}
            degistir={(v) => {
              setDurum('');
              setTaslak({ ...gorunen, [alan]: v });
            }} />
        ))}
      </div>
      <div class="satir">
        <button type="submit" class="dugme">Bilgilerimi kaydet</button>
        <span role="status" class="soluk">
          {durum}
        </span>
      </div>
    </form>
  );
}

/** ayar: ortak ajans ayarları; kisi: giren kişinin kendi kaydı (lib/ekip.js). */
export function AyarlarEkrani({ ayar, kisi = null, depo, oturum }) {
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
      {depo.eposta ? (
        <>
          <GonderenHesabi gonderim={kisiyeGore(ayar, kisi, oturum?.kullanici?.eposta).gonderim} depo={depo} />
          <KisiBilgileri imza={kisiNesnesi(kisi).imza} ajans={ayar.ajans} depo={depo} />
        </>
      ) : null}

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
              Giriş yapan: <strong>{oturum?.kullanici?.eposta}</strong> ({ROLLER[oturum?.rol] ?? ROLLER.uye})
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
