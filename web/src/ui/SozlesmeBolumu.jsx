// Müşteri kartının sözleşme bölümü: başlangıç, bitiş, süre, bedeller; girme, düzenleme ve yenileme formu.
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ayinGunu, gunMetni, gunMi, sureMetni } from '../lib/gun.js';
import { KDV_SECENEKLERI, odemePlani, sozlesmeBitisi, sozlesmeDogrula, sozlesmeDurumu, sozlesmeYenile, sureAyi } from '../lib/musteri.js';
import { kurusGiris, kurusMetni, kurusOku } from '../lib/para.js';
import { Simge } from './ortak.jsx';

const SURELER = [3, 6, 12, 24];

/** Geçen süreyi gösteren çizgi ve altında kalan süre. tarihli: başlangıç ve bitiş günü de yazar. */
export function SozlesmeSeridi({ s, durum, tarihli = false }) {
  if (!s) return <p class="serit-metin"><span class="durum">{durum.ad}</span></p>;
  return (
    <div class={`serit serit--${durum.id}`}>
      <div class="serit-cizgi" aria-hidden="true" style={{ '--oran': durum.oran }}>
        <span class="serit-gecen" />
        {durum.oran > 0 && durum.oran < 1 ? <span class="serit-bugun" /> : null}
      </div>
      <p class="serit-metin">
        {tarihli ? <span class="soluk">{gunMetni(s.baslangic)}</span> : null} <span class={`durum durum--${durum.id}`}>{durum.metin}</span>{' '}
        {tarihli ? <span class="soluk">{gunMetni(s.bitis)}</span> : null}
      </p>
    </div>
  );
}

const kdvMetni = (s) => (s.kdv === 'yok' ? 'Yok' : `%${s.kdvOrani}, ${s.kdv === 'dahil' ? 'bedele dahil' : 'bedelin üstüne eklenir'}`);

function Bilgi({ ad, children }) {
  return (
    <div>
      <dt>{ad}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const formdan = (s, { bitisElle, gunElle }) => ({
  ...s, kurulumYazi: s.kurulum ? kurusGiris(s.kurulum) : '', aylikYazi: s.aylik ? kurusGiris(s.aylik) : '', taksitYazi: String(s.taksit), gunYazi: String(s.odemeGunu),
  oranYazi: String(s.kdvOrani), bitisElle, gunElle,
});
const tamsayi = (metin) => (/^\s*\d+\s*$/.test(metin) ? Number(metin) : null);
const bedel = (metin) => (metin.trim() ? kurusOku(metin) : 0);

/** Formdaki yazılardan sözleşme; okunamayan sayı null kalır, sozlesmeDogrula neyin düzeltileceğini söyler. */
const sozlesmeye = ({ kurulumYazi, aylikYazi, taksitYazi, gunYazi, oranYazi, bitisElle: _b, gunElle: _g, ...s }) => ({
  ...s, kurulum: bedel(kurulumYazi), aylik: bedel(aylikYazi), taksit: tamsayi(taksitYazi), odemeGunu: tamsayi(gunYazi), kdvOrani: s.kdv === 'yok' ? 0 : tamsayi(oranYazi),
});

/** Yazılan bedellerden çıkan ödeme planının özeti. */
function PlanOzeti({ id, ozet, form }) {
  let plan = [];
  try {
    plan = odemePlani(id, { ozet, sozlesme: sozlesmeDogrula(sozlesmeye(form)) });
  } catch {
    return null; // eksik ya da yanlış alan kaydederken söylenir
  }
  if (!plan.length) return <p class="alan-notu">Bedel yazılınca ödeme günleri kendiliğinden hesaplanır.</p>;
  const vadeler = plan.map((h) => h.vade).sort();
  return (
    <p class="plan-ozeti">
      {`${plan.length} ödeme, toplam ${kurusMetni(plan.reduce((t, h) => t + h.tutar, 0))}${form.kdv === 'haric' ? ' (KDV eklenmiş)' : ''}. `}
      {`İlk ödeme ${gunMetni(vadeler[0])}${plan.length > 1 ? `, son ödeme ${gunMetni(vadeler.at(-1))}` : ''}.`}
    </p>
  );
}

function SozlesmeFormu({ id: musteriId, ozet, ilk, alinanVar, onKaydet, onVazgec }) {
  const id = useId();
  const [f, setF] = useState(ilk);
  const [hata, setHata] = useState('');
  const ilkAlan = useRef(null);
  useLayoutEffect(() => ilkAlan.current.focus({ preventScroll: true }), []);
  const degistir = (ek) => {
    setHata('');
    setF((eski) => ({ ...eski, ...ek }));
  };

  function baslangicSec(baslangic) {
    if (!gunMi(baslangic)) return degistir({ baslangic });
    const ek = { baslangic };
    if (!f.bitisElle) ek.bitis = sozlesmeBitisi(baslangic, f.sureAy);
    else if (gunMi(f.bitis)) ek.sureAy = sureAyi(baslangic, f.bitis);
    if (!f.gunElle) ek.gunYazi = String(Number(baslangic.slice(8)));
    return degistir(ek);
  }
  const sureSec = (sureAy) => degistir({ sureAy, bitisElle: false, ...(gunMi(f.baslangic) ? { bitis: sozlesmeBitisi(f.baslangic, sureAy) } : {}) });
  const bitisSec = (bitis) => degistir({ bitis, bitisElle: true, ...(gunMi(bitis) && gunMi(f.baslangic) ? { sureAy: sureAyi(f.baslangic, bitis) } : {}) });

  function kaydet(e) {
    e.preventDefault();
    try {
      onKaydet(sozlesmeDogrula(sozlesmeye(f)));
    } catch (x) {
      setHata(x.message);
    }
  }

  const sure = gunMi(f.baslangic) && gunMi(f.bitis) ? sureMetni(f.baslangic, f.bitis) : '';
  const yazi = (alan) => ({ id: `${id}-${alan}`, value: f[alan], onInput: (e) => degistir({ [alan]: e.currentTarget.value }) });
  const sayiAlani = (alan, etiket, ek = {}) => (
    <div class="alan">
      <label for={`${id}-${alan}`}>{etiket}</label>
      <input type="text" inputMode="numeric" autoComplete="off" {...yazi(alan)} {...ek} />
    </div>
  );
  const tutarAlani = (alan, etiket) => (
    <div class="alan">
      <label for={`${id}-${alan}`}>{etiket}</label>
      <span class="tutar-kutusu">
        <input type="text" inputMode="decimal" autoComplete="off" placeholder="0" {...yazi(alan)} />
        <span aria-hidden="true">TL</span>
      </span>
    </div>
  );
  return (
    <form class="sozlesme-formu" aria-label="Sözleşme bilgileri" onSubmit={kaydet} noValidate>
      <div class="alanlar alanlar--dar">
        <div class="alan">
          <label for={`${id}-bas`}>Başlangıç tarihi</label>
          <input id={`${id}-bas`} type="date" ref={ilkAlan} value={f.baslangic} onInput={(e) => baslangicSec(e.currentTarget.value)} />
        </div>
        <div class="alan">
          <label for={`${id}-bit`}>Bitiş tarihi</label>
          <input id={`${id}-bit`} type="date" value={f.bitis} onInput={(e) => bitisSec(e.currentTarget.value)} />
        </div>
      </div>
      <div class="alan">
        <span id={`${id}-sure`}>Süre</span>
        <div class="sozlesme-sure">
          <div class="cipler" role="group" aria-labelledby={`${id}-sure`}>
            {SURELER.map((n) => (
              <button key={n} type="button" class="cip" aria-pressed={!f.bitisElle && f.sureAy === n} onClick={() => sureSec(n)}>
                {n} ay
              </button>
            ))}
          </div>
          {f.bitisElle && sure ? <span class="soluk">{sure}</span> : null}
        </div>
      </div>
      <div class="alanlar alanlar--dar">
        {tutarAlani('kurulumYazi', 'Kurulum bedeli')}
        {sayiAlani('taksitYazi', 'Kurulum taksiti')}
        {tutarAlani('aylikYazi', 'Aylık bedel')}
        {sayiAlani('gunYazi', 'Aylık ödeme günü', { onInput: (e) => degistir({ gunYazi: e.currentTarget.value, gunElle: true }) })}
        <div class="alan">
          <label for={`${id}-kdv`}>KDV</label>
          <select id={`${id}-kdv`} value={f.kdv} onChange={(e) => degistir({ kdv: e.currentTarget.value })}>
            {KDV_SECENEKLERI.map((k) => (
              <option key={k.id} value={k.id}>
                {k.ad}
              </option>
            ))}
          </select>
        </div>
        {f.kdv === 'yok' ? null : sayiAlani('oranYazi', 'KDV oranı (%)')}
      </div>
      <PlanOzeti id={musteriId} ozet={ozet} form={f} />
      <div class="alan">
        <label for={`${id}-paketAdi`}>Paket</label>
        <input type="text" maxLength={100} autoComplete="off" {...yazi('paketAdi')} />
      </div>
      <div class="alan">
        <label for={`${id}-kapsam`}>Yapılacak işler</label>
        <textarea rows={3} maxLength={2000} placeholder="Örnek: 5 sayfalık web sitesi, Google profili, ayda 8 paylaşım." {...yazi('kapsam')} />
      </div>
      {alinanVar ? <p class="alan-notu">Alınmış ödemelere dokunulmaz; bekleyen ödemeler yeni bilgilere göre güncellenir.</p> : null}
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata}
        </p>
      ) : null}
      <div class="satir">
        <button type="submit" class="dugme dugme--ana">
          Sözleşmeyi kaydet
        </button>
        <button type="button" class="dugme" onClick={onVazgec}>
          Vazgeç
        </button>
      </div>
    </form>
  );
}

/** m: musteriKaydi; taslak(): yeni sözleşmenin ilk hâli; onKaydet(sozlesme) */
export function SozlesmeBolumu({ id, m, bugun, taslak, alinanVar, onKaydet }) {
  const baslik = useId();
  const [form, setForm] = useState(null);
  const s = m.sozlesme;
  const durum = sozlesmeDurumu(s, bugun);
  const kapat = () => setForm(null);
  return (
    <section class="kagit mk-bolum" aria-labelledby={baslik}>
      <div class="mk-bolum-ust">
        <h2 id={baslik}>Sözleşme</h2>
        {s && !form ? (
          <button type="button" class="dugme dugme--ince" onClick={() => setForm(formdan(s, { bitisElle: sozlesmeBitisi(s.baslangic, s.sureAy) !== s.bitis, gunElle: true }))}>
            Düzenle
          </button>
        ) : null}
      </div>
      {form ? (
        <SozlesmeFormu
          id={id}
          ozet={m.ozet}
          ilk={form}
          alinanVar={alinanVar && form.donem === s?.donem}
          onVazgec={kapat}
          onKaydet={(yeni) => {
            onKaydet(yeni);
            kapat();
          }}
        />
      ) : s ? (
        <>
          <SozlesmeSeridi s={s} durum={durum} />
          {durum.id === 'bitiyor' || durum.id === 'bitti' ? (
            <p>
              <button type="button" class="dugme dugme--ana" onClick={() => setForm(formdan(sozlesmeYenile(s), { bitisElle: false, gunElle: true }))}>
                <Simge ad="tekrar" kucuk />
                Sözleşmeyi yenile
              </button>
            </p>
          ) : null}
          <dl class="bilgiler">
            <Bilgi ad="Başlangıç">{gunMetni(s.baslangic)}</Bilgi>
            <Bilgi ad="Bitiş">{gunMetni(s.bitis)}</Bilgi>
            <Bilgi ad="Süre">{sureMetni(s.baslangic, s.bitis)}</Bilgi>
            {s.aylik ? <Bilgi ad="Ödeme günü">{`Her ayın ${ayinGunu(s.odemeGunu)}`}</Bilgi> : null}
            {s.kurulum ? <Bilgi ad="Kurulum">{`${kurusMetni(s.kurulum)}${s.taksit > 1 ? `, ${s.taksit} taksit` : ''}`}</Bilgi> : null}
            {s.aylik ? <Bilgi ad="Aylık">{kurusMetni(s.aylik)}</Bilgi> : null}
            {s.paketAdi ? <Bilgi ad="Paket">{s.paketAdi}</Bilgi> : null}
            <Bilgi ad="KDV">{kdvMetni(s)}</Bilgi>
            {s.teklifNo ? <Bilgi ad="Teklif no">{s.teklifNo}</Bilgi> : null}
          </dl>
          {s.kapsam ? <p class="sozlesme-kapsam">{s.kapsam}</p> : null}
        </>
      ) : (
        <>
          <p>Başlangıç ve bitiş tarihini, bedelleri ve ödeme gününü girin; ödeme takvimi kendiliğinden çıkar.</p>
          <button type="button" class="dugme dugme--ana" onClick={() => setForm(formdan(taslak(), { bitisElle: false, gunElle: false }))}>
            Sözleşmeyi gir
          </button>
        </>
      )}
    </section>
  );
}
