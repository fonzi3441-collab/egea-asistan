// Teklif gönderme ekranının parçaları: fiyat ayarı, gidecek adresler, mesaj, gönderim sonucu, önceki teklifler.
// Durum ve akış TeklifEkrani.jsx'te.
import { useId, useRef, useState } from 'preact/hooks';
import { epostaMi } from '../lib/eposta.js';
import { gunEkle, gunMetni } from '../lib/gun.js';
import { whatsappMetni } from '../lib/gonderim.js';
import { paylasimLinki } from '../lib/paylasim.js';
import { INDIRIMLER, indirimOrani, indirimUygula, OZEL_NOT_SINIRI, tlOku } from '../lib/teklifForm.js';
import { sayi, tarihSaatMetni } from '../lib/bicim.js';
import { Kopyala, Simge } from './ortak.jsx';
import { Kase, OnayliDugme } from './parcalar.jsx';

/** Yazarken kişinin yazdığı görünür; değer dışarıdan değişince (hazır indirim) kutu yeni değeri gösterir. */
function SayiKutusu({ deger, onDeger, oku = tlOku, yaz = sayi, ...ek }) {
  const [metin, setMetin] = useState('');
  const gorunen = deger === null || oku(metin) === deger ? metin : yaz(deger);
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={gorunen}
      aria-invalid={deger === null || undefined}
      onInput={(e) => {
        setMetin(e.currentTarget.value);
        onDeger(oku(e.currentTarget.value));
      }}
      onBlur={() => deger !== null && setMetin(yaz(deger))}
      {...ek}
    />
  );
}

function Fiyat({ etiket, deger, liste, onDeger }) {
  return (
    <div class="pf-fiyat">
      <SayiKutusu deger={deger} onDeger={onDeger} aria-label={etiket} />
      {deger !== null && deger !== liste ? (
        <span class="pf-liste">
          <span class="gizli">Liste fiyatı </span>
          <s>{sayi(liste)}</s>
        </span>
      ) : null}
    </div>
  );
}

/** form değişince onForm(yeniForm). paketler: teklifBaglami().paketler (adları için). */
export function FiyatBolumu({ form, liste, paketler, birim, onForm }) {
  const id = useId();
  const oran = indirimOrani(form, liste);
  const indirimli = paketler.some(({ id: p }) => ['kurulum', 'aylik'].some((k) => form.fiyatlar[p][k] !== null && form.fiyatlar[p][k] < liste[p][k]));
  const fiyat = (p, alan) => (deger) => onForm({ ...form, fiyatlar: { ...form.fiyatlar, [p]: { ...form.fiyatlar[p], [alan]: deger } } });
  return (
    <fieldset class="tg-bolum">
      <legend>Fiyat</legend>
      <div class="tg-indirim">
        <span id={`${id}-i`}>İndirim</span>
        <div class="secenekler" role="group" aria-labelledby={`${id}-i`}>
          {[0, ...INDIRIMLER].map((o) => (
            <button key={o} type="button" aria-pressed={oran === o} onClick={() => onForm(indirimUygula(form, liste, o))}>
              {o ? `%${o}` : 'Yok'}
            </button>
          ))}
        </div>
      </div>
      <div class="pf">
        <div class="pf-satir pf-baslik" aria-hidden="true">
          <span>Önerilen paket</span>
          <span>{`Kurulum (${birim})`}</span>
          <span>{`Aylık (${birim})`}</span>
        </div>
        {paketler.map((p) => (
          <div key={p.id} class={form.onerilen === p.id ? 'pf-satir pf-satir--secili' : 'pf-satir'}>
            <label class="pf-paket">
              <input type="radio" name={`${id}-p`} checked={form.onerilen === p.id} onChange={() => onForm({ ...form, onerilen: p.id })} />
              {p.ad}
            </label>
            <Fiyat etiket={`${p.ad} kurulum fiyatı`} deger={form.fiyatlar[p.id].kurulum} liste={liste[p.id].kurulum} onDeger={fiyat(p.id, 'kurulum')} />
            <Fiyat etiket={`${p.ad} aylık fiyatı`} deger={form.fiyatlar[p.id].aylik} liste={liste[p.id].aylik} onDeger={fiyat(p.id, 'aylik')} />
          </div>
        ))}
      </div>
      {indirimli ? (
        <label class="onay-kutusu">
          <input type="checkbox" checked={form.listeGoster} onChange={(e) => onForm({ ...form, listeGoster: e.currentTarget.checked })} />
          Eski fiyatı üstü çizili göster
        </label>
      ) : null}
    </fieldset>
  );
}

const gunOku = (metin) => (/^\s*\d{1,3}\s*$/.test(metin) ? Number(metin) : null);

export function KosulBolumu({ form, bugun, onForm }) {
  const id = useId();
  const gun = form.gecerlilikGun;
  return (
    <fieldset class="tg-bolum">
      <legend>Koşullar</legend>
      <div class="alan">
        <label for={`${id}-n`}>Teklife not (isteğe bağlı)</label>
        <textarea
          id={`${id}-n`}
          rows={2}
          maxLength={OZEL_NOT_SINIRI}
          placeholder="Örnek: Kurulumla birlikte ilk ay hizmet bedeli alınmaz."
          value={form.ozelNot}
          onInput={(e) => onForm({ ...form, ozelNot: e.currentTarget.value })}
        />
      </div>
      <div class="tg-gecerlilik">
        <label for={`${id}-g`}>Geçerlilik (gün)</label>
        <SayiKutusu id={`${id}-g`} deger={gun} oku={gunOku} yaz={String} onDeger={(d) => onForm({ ...form, gecerlilikGun: d })} />
        <span class="soluk">{gun ? `${gunMetni(gunEkle(bugun, gun))} tarihine kadar` : 'Gün sayısı yazın'}</span>
      </div>
    </fieldset>
  );
}

function Kanal({ ad, simge, secili, onSecim, children }) {
  return (
    <div class={secili ? 'kanal kanal--acik' : 'kanal'}>
      <label class="kanal-ad">
        <input type="checkbox" checked={secili} onChange={(e) => onSecim(e.currentTarget.checked)} />
        <Simge ad={simge} />
        {ad}
      </label>
      {children}
    </div>
  );
}

function Secenekler({ liste, secili, onSec, ad, kapali = false }) {
  if (liste.length < 2) return null;
  return (
    <div class="cipler" {...(ad ? { role: 'group', 'aria-label': ad } : {})}>
      {liste.map((x) => (
        <button key={x} type="button" class="cip" aria-pressed={x === secili} disabled={kapali} onClick={() => onSec(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}

/** E-postanın hangi Google hesabından gideceği; kişi burada başka hesabına geçebilir. */
function GonderenHesap({ gonderim: { eposta, hesaplar }, onHesap, onBaskaHesap, mesgul }) {
  if (!eposta) {
    return <p class="alan-notu">Hangi adresten gideceğini açılan Google penceresinde seçersiniz; sonrakiler de oradan gider.</p>;
  }
  return (
    <div class="gonderen-hesap">
      <p class="alan-notu">
        {`${eposta} adresinden gider. `}
        <button type="button" class="dugme-metin" onClick={onBaskaHesap} disabled={mesgul}>
          Başka hesap seç
        </button>
      </p>
      <Secenekler ad="Gönderen hesap" liste={hesaplar} secili={eposta} onSec={onHesap} kapali={mesgul} />
    </div>
  );
}

/** kime: {eposta, tel, epostaSecili, telSecili}; onKime(degisen alanlar). kanallar: lib/gonderim.js kanallar().
 *  gonderim: {eposta, hesaplar}; null ise (yerel mod) e-posta Gmail penceresinde elle gönderilir. */
export function KanalBolumu({ kime, kanallar, sabit, onKime, gonderim, onHesap, onBaskaHesap, mesgul }) {
  return (
    <fieldset class="tg-bolum">
      <legend>Kime gidecek?</legend>
      <Kanal ad="E-posta" simge="eposta" secili={kime.epostaSecili} onSecim={(epostaSecili) => onKime({ epostaSecili })}>
        <input
          type="email"
          aria-label="E-posta adresi"
          autoComplete="off"
          autoCapitalize="none"
          spellcheck={false}
          placeholder={kanallar.epostalar.length ? '' : 'Kayıtta yok; öğrendiyseniz yazın'}
          value={kime.eposta}
          onInput={(e) => onKime({ eposta: e.currentTarget.value, epostaSecili: e.currentTarget.value.trim() !== '' })}
        />
        <Secenekler liste={kanallar.epostalar} secili={kime.eposta} onSec={(eposta) => onKime({ eposta, epostaSecili: true })} />
        {!kime.epostaSecili ? null : gonderim ? (
          <GonderenHesap gonderim={gonderim} onHesap={onHesap} onBaskaHesap={onBaskaHesap} mesgul={mesgul} />
        ) : (
          <p class="alan-notu">Metni hazır olarak Gmail'de açılır; göndermek için oradan onaylarsınız.</p>
        )}
      </Kanal>
      <Kanal ad="WhatsApp" simge="whatsapp" secili={kime.telSecili} onSecim={(telSecili) => onKime({ telSecili })}>
        <input
          type="tel"
          aria-label="Cep numarası"
          autoComplete="off"
          placeholder={kanallar.cepler.length ? '' : 'Kayıtta cep yok; öğrendiyseniz yazın'}
          value={kime.tel}
          onInput={(e) => onKime({ tel: e.currentTarget.value, telSecili: e.currentTarget.value.trim() !== '' })}
        />
        <Secenekler liste={kanallar.cepler.map((t) => t.gorunen)} secili={kime.tel} onSec={(tel) => onKime({ tel, telSecili: true })} />
        {!kanallar.cepler.length && sabit ? (
          <p class="alan-notu">
            Sormak için arayın: <a href={`tel:${sabit.e164}`}>{sabit.gorunen}</a>
          </p>
        ) : null}
      </Kanal>
    </fieldset>
  );
}

/** WhatsApp'ın yıldızla kalınlaştırması. */
const kalinlastir = (metin) => metin.split(/\*([^*\n]+)\*/).map((p, i) => (i % 2 ? <b key={i}>{p}</b> : p));

export function MesajBolumu({ mesaj, onMesaj, onerilenMesaj, b, ret }) {
  const id = useId();
  const taslak = { ...b, teklif: { ...b.teklif, no: /\d/.test(b.teklif.no) ? b.teklif.no : 'TKL-…' } };
  return (
    <fieldset class="tg-bolum">
      <legend>
        <label for={id}>Mesaj</label>
      </legend>
      <textarea id={id} rows={4} value={mesaj} onInput={(e) => onMesaj(e.currentTarget.value)} />
      {mesaj !== onerilenMesaj ? (
        <button type="button" class="dugme-metin" onClick={() => onMesaj(null)}>
          Önerilen mesaja dön
        </button>
      ) : null}
      <details class="wa-onizleme">
        <summary>WhatsApp'ta böyle görünür</summary>
        <div class="wa-zemin">
          <p class="wa-balon">{kalinlastir(whatsappMetni({ b: taslak, mesaj, link: '(teklif linki)', ret }))}</p>
        </div>
      </details>
    </fieldset>
  );
}

function EpostaHatasi({ hata, gmail, onYeniden, onElle, mesgul }) {
  return (
    <div class="uyari uyari--hata" role="alert">
      <p>E-posta gitmedi. {hata.message}</p>
      <div class="satir">
        {hata.baglanti ? (
          <a class="dugme dugme--ince" href={hata.baglanti} target="_blank" rel="noopener">
            Google sayfasını aç
          </a>
        ) : null}
        <button type="button" class="dugme dugme--ince" onClick={onYeniden} disabled={mesgul}>
          E-postayı yeniden dene
        </button>
        <a class="dugme dugme--ince" href={gmail} target="_blank" rel="noopener" onClick={onElle}>
          Gmail'de elle gönder
        </a>
      </div>
    </div>
  );
}

function sonucBasligi({ eposta, whatsapp }) {
  if (eposta?.durum === 'gonderildi') return 'Teklif müşteride';
  if (whatsapp) return "Son adım WhatsApp'ta";
  return eposta?.durum === 'elle' ? "Son adım Gmail'de" : 'Teklif henüz gitmedi';
}

/** sonuc: TeklifEkrani.gonder() çıktısı; onElle(kanal): kişi hazırlanan pencereyi kendisi açtı. */
export function GonderimSonucu({ sonuc, baslikRef, onYeniden, onElle, mesgul }) {
  const { eposta, whatsapp, kime, no } = sonuc;
  const gitti = eposta?.durum === 'gonderildi';
  return (
    <div class={gitti ? 'kagit tg-sonuc sarsilir' : 'kagit tg-sonuc'}>
      <div class="tg-sonuc-ust">
        <h2 tabIndex={-1} ref={baslikRef}>
          {sonucBasligi(sonuc)}
        </h2>
        {gitti ? <Kase ad="Gönderildi" alt={no} bas /> : null}
      </div>
      {gitti ? <p>{`${kime.eposta} adresine gitti.`}</p> : null}
      {eposta?.durum === 'elle' ? (
        <a class="dugme dugme--ana dugme--genis" href={eposta.gmail} target="_blank" rel="noopener" onClick={() => onElle('gmail')}>
          <Simge ad="eposta" />
          E-postayı Gmail'de aç
        </a>
      ) : null}
      {whatsapp?.durum === 'acildi' ? (
        <p>
          {`WhatsApp açıldı, ${kime.tel.gorunen} için mesaj hazır. Göndermek için oradaki gönder tuşuna basın. `}
          <a href={whatsapp.adres} target="_blank" rel="noopener">
            Yeniden aç
          </a>
        </p>
      ) : null}
      {whatsapp?.durum === 'engellendi' ? (
        <>
          <p>{`Mesaj ${kime.tel.gorunen} için hazır. Açılan pencerede gönder tuşuna basın.`}</p>
          <a class="dugme dugme--wa dugme--genis" href={whatsapp.adres} target="_blank" rel="noopener" onClick={() => onElle('whatsapp')}>
            <Simge ad="whatsapp" />
            WhatsApp'ta aç
          </a>
        </>
      ) : null}
      {eposta?.durum === 'hata' ? (
        <EpostaHatasi hata={eposta.hata} gmail={eposta.gmail} onYeniden={onYeniden} onElle={() => onElle('gmail')} mesgul={mesgul} />
      ) : null}
    </div>
  );
}

/** Ekipte birden çok kişi gönderir: e-postada çıktığı hesap, ötekilerde gönderen kişi yazar. */
const gonderenAdi = (g) => (g.gonderen ? `${g.gonderen} hesabından` : epostaMi(g.kim) ? g.kim : '');

const KANAL_ADI = { eposta: 'E-posta', gmail: 'Gmail', whatsapp: 'WhatsApp', link: 'Link' };

export function MusteriLinki({ adres }) {
  const id = useId();
  const kutu = useRef(null);
  return (
    <div class="alan tg-link">
      <label for={id}>Müşteri linki</label>
      <div class="satir">
        <input id={id} ref={kutu} type="text" readOnly value={adres} onFocus={() => kutu.current.select()} />
        <Kopyala metin={adres} etiket="Linki kopyala" />
      </div>
      <p class="alan-notu">Linki bilen herkes teklifi görür. İstediğiniz zaman aşağıdan kapatabilirsiniz.</p>
    </div>
  );
}

/** İşletmeye verilmiş bütün teklifler, son numara önce. */
export function OncekiTeklifler({ teklifler, koken, onLinkKapat }) {
  const id = useId();
  if (!teklifler.length) return null;
  return (
    <section class="onceki-teklifler">
      <h2 id={id}>Önceki teklifler</h2>
      <ul aria-labelledby={id} class="kagit">
        {teklifler.map((t) => (
          <li key={t.no}>
            <div class="ot-ust">
              <b>{t.no}</b>
              <span class="soluk">{t.tarih}</span>
              <span class="ot-fiyat">{`${t.paketAdi}: ${sayi(t.kurulum)} ${t.paraBirimi} + ${sayi(t.aylik)} ${t.paraBirimi} / ay`}</span>
            </div>
            {t.gonderimler?.length ? (
              <ul class="ot-gonderimler">
                {t.gonderimler.map((g, i) => (
                  <li key={i}>
                    {[KANAL_ADI[g.kanal] ?? g.kanal, g.alici, g.zaman ? tarihSaatMetni(g.zaman) : ''].filter(Boolean).join(', ')}
                    {gonderenAdi(g) ? <span class="soluk">{` (${gonderenAdi(g)})`}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p class="alan-notu">Gönderilmedi.</p>
            )}
            {t.paylasimId ? (
              <div class="satir">
                <a class="dugme dugme--ince" href={paylasimLinki(koken, t.paylasimId)} target="_blank" rel="noopener">
                  Linki aç
                </a>
                <OnayliDugme soru="Müşteri bu linki bir daha açamaz." onay="Evet, kapat" onOnay={() => onLinkKapat(t)}>
                  Linki kapat
                </OnayliDugme>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
