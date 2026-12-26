// Tara ekranı: bölge yaz (mahalle/ilçe/il), konumunu kullan ya da harita linki/koordinat yapıştır; sektör seç; tara.
import { useEffect, useId, useMemo, useState } from 'preact/hooks';
import { indirmeBoyutu, sayi, tabelaMetni, tarihSaatMetni, veriYasiMetni } from '../lib/bicim.js';
import { haritaLinkiCoz, koordinatCoz, mesafeMetni, VARSAYILAN_YARICAP, YARICAPLAR, yaricapSec } from '../lib/konum.js';
import { sektor, sektorler as tumSektorler } from '../lib/sektor.js';
import { hedefEtiketi, hedefGuncelle, tara, taramaPlani } from '../lib/tarama.js';
import { EkranBasligi, Simge, Tabela, YenileDugmesi } from './ortak.jsx';
import { Radar } from './parcalar.jsx';

const TUR_ADI = { mahalle: 'mahalle', ilce: 'ilçe', il: 'il' };
const yuvarla6 = (x) => Math.round(x * 1e6) / 1e6;

function oneridenHedef(o) {
  if (o.tur === 'mahalle') return { tur: 'mahalle', ilceKod: o.ilceKod, mIndeks: o.mIndeks, mahalle: o.mahalle };
  if (o.tur === 'ilce') return { tur: 'ilce', ilceKod: o.ilceKod };
  return { tur: 'il', ilKod: o.ilKod };
}

function linktenNokta(metin) {
  const l = haritaLinkiCoz(metin);
  if (l) {
    if (l.kisaLink) {
      return {
        hata:
          'Kısa harita linkleri (maps.app.goo.gl) buradan açılamıyor. Linki tarayıcıda açın ve adres çubuğundaki uzun linki yapıştırın ' +
          'ya da haritada noktaya basılı tutup koordinatı kopyalayın.',
      };
    }
    if (l.hata) return { hata: l.hata };
    if (l.lat === undefined || l.lat === null) {
      return { hata: `Bu linkte koordinat yok${l.ad ? ` (${l.ad})` : ''}. Haritada noktaya basılı tutup koordinatı kopyalayın ve onu yapıştırın.` };
    }
    return { nokta: { lat: l.lat, lon: l.lon, yaricap: yaricapSec(l.yaricap), ad: l.ad || '' } };
  }
  const k = koordinatCoz(metin);
  if (!k) return { hata: 'Bu bir koordinat ya da Google Haritalar linki değil. Örnek koordinat: 38.4662, 27.2192' };
  return { nokta: { lat: k[0], lon: k[1], yaricap: VARSAYILAN_YARICAP, ad: '' } };
}

function BolgeKutusu({ dizin, sorgu, setSorgu, onSec }) {
  const id = useId();
  const [acik, setAcik] = useState(false);
  const [aktif, setAktif] = useState(-1);
  const oneriler = useMemo(() => (dizin && acik && sorgu.trim().length >= 2 ? dizin.ara(sorgu, 8) : []), [dizin, sorgu, acik]);

  function sec(o) {
    setAcik(false);
    setAktif(-1);
    onSec(o);
  }

  function tus(e) {
    if (e.key === 'ArrowDown' && oneriler.length) {
      e.preventDefault();
      setAktif((n) => Math.min(n + 1, oneriler.length - 1));
    } else if (e.key === 'ArrowUp' && oneriler.length) {
      e.preventDefault();
      setAktif((n) => Math.max(n - 1, 0));
    } else if (e.key === 'Enter' && oneriler.length) {
      e.preventDefault();
      sec(oneriler[aktif >= 0 ? aktif : 0]);
    } else if (e.key === 'Escape') {
      setAcik(false);
    }
  }

  return (
    <div class="bolge-kutusu">
      <label for={`${id}-kutu`}>Mahalle, ilçe ya da il</label>
      <input
        id={`${id}-kutu`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={oneriler.length > 0}
        aria-controls={`${id}-liste`}
        aria-activedescendant={aktif >= 0 && oneriler.length ? `${id}-o${aktif}` : undefined}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        enterKeyHint="search"
        placeholder={dizin ? 'Örnek: Kazımdirik, Bornova' : 'Bölge listesi yükleniyor…'}
        value={sorgu}
        onInput={(e) => {
          setSorgu(e.currentTarget.value);
          setAcik(true);
          setAktif(-1);
        }}
        onFocus={() => setAcik(true)}
        onBlur={() => setAcik(false)}
        onKeyDown={tus}
      />
      <ul class="oneriler" id={`${id}-liste`} role="listbox" aria-label="Bölge önerileri" hidden={!oneriler.length}>
        {oneriler.map((o, n) => (
          <li
            key={`${o.tur}-${o.ilceKod ?? o.ilKod}-${o.mIndeks ?? ''}`}
            id={`${id}-o${n}`}
            role="option"
            aria-selected={n === aktif}
            class={n === aktif ? 'aktif' : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => sec(o)}
          >
            <span class="oneri-ad">{o.etiket}</span>
            <span class="oneri-tur">
              {TUR_ADI[o.tur]}
              {o.hedef ? `, ${sayi(o.hedef)} işletme` : ''}
            </span>
          </li>
        ))}
      </ul>
      {dizin && acik && sorgu.trim().length >= 2 && !oneriler.length ? (
        <p class="soluk kucuk" role="status">
          Bu adla bir bölge bulunamadı. Mahalle, ilçe ya da il adını Türkçe harfle ya da harfsiz yazabilirsiniz.
        </p>
      ) : null}
    </div>
  );
}

export function TaraEkrani({ kaynak, depo, onSonuc, sonSonuc = null }) {
  const id = useId();
  const [dizin, setDizin] = useState(null);
  const [dizinHata, setDizinHata] = useState(null); // {mesaj, yenile}
  const [deneme, setDeneme] = useState(0);
  const [sorgu, setSorgu] = useState('');
  const [hedef, setHedef] = useState(null);
  const [secili, setSecili] = useState([]);
  const [sektorAcik, setSektorAcik] = useState(false);
  const [link, setLink] = useState('');
  const [linkHata, setLinkHata] = useState('');
  const [konumDurumu, setKonumDurumu] = useState('');
  const [onay, setOnay] = useState(false);
  const [is, setIs] = useState({ durum: 'bos' });
  const [sonTaramalar, setSonTaramalar] = useState(null);

  useEffect(() => {
    let iptal = false;
    setDizinHata(null);
    kaynak.bolgeler().then(
      (d) => !iptal && setDizin(d),
      (h) => !iptal && setDizinHata({ mesaj: h.message, yenile: Boolean(h.yenile) }),
    );
    return () => {
      iptal = true;
    };
  }, [kaynak, deneme]);

  useEffect(() => {
    let iptal = false;
    Promise.resolve(depo.taramalariGetir?.(10) ?? []).then(
      (l) => !iptal && setSonTaramalar(l || []),
      () => !iptal && setSonTaramalar([]),
    );
    return () => {
      iptal = true;
    };
  }, [depo]);

  const plan = useMemo(() => (hedef && dizin ? taramaPlani(hedef, dizin) : null), [hedef, dizin]);
  const etiket = useMemo(() => (hedef && dizin ? hedefEtiketi(hedef, dizin) : ''), [hedef, dizin]);
  const tabela = hedef ? tabelaMetni(hedef, etiket) : null;
  const sektorEksik = Boolean(plan?.sektorGerekir && !secili.length);
  const kapsamDisi = Boolean(plan && !plan.ilceKodlari.length);
  const taraniyor = is.durum === 'taraniyor';

  function hedefSec(h) {
    setHedef(h);
    setOnay(false);
    setIs({ durum: 'bos' });
  }

  async function baslat({ h = hedef, sek = secili, onayli = false } = {}) {
    if (!h || !dizin || taraniyor) return;
    const p = taramaPlani(h, dizin);
    if (!p.ilceKodlari.length || (p.sektorGerekir && !sek.length)) return;
    if (p.onayGerekir && !onayli) {
      setOnay(true);
      return;
    }
    setOnay(false);
    setIs({ durum: 'taraniyor', yuklenen: 0, toplam: p.ilceKodlari.length });
    try {
      const s = await tara(h, {
        sektorler: sek,
        kaynak,
        ilerleme: (yuklenen, toplam) => setIs({ durum: 'taraniyor', yuklenen, toplam }),
      });
      // Geçmişe yazmak taramayı bekletmez (çevrimdışıyken bağlantı gelince yazılır).
      Promise.resolve(depo.taramaEkle?.({ etiket: s.etiket, hedef: h, sektorler: sek, ozet: s.ozet, paket: s.paket })).catch(() => {});
      onSonuc({ ...s, sektorler: sek });
    } catch (hata) {
      setIs({ durum: 'hata', mesaj: hata.message, yenile: Boolean(hata.yenile) });
    }
  }

  function noktayiKullan(e) {
    e.preventDefault();
    if (!link.trim()) return;
    const r = linktenNokta(link);
    if (r.hata) {
      setLinkHata(r.hata);
      return;
    }
    setLinkHata('');
    setSorgu('');
    hedefSec({ tur: 'nokta', ...r.nokta });
  }

  function konumumuKullan() {
    if (!navigator.geolocation) {
      setKonumDurumu('Bu tarayıcı konum vermiyor. Bölge adını yazın ya da koordinat yapıştırın.');
      return;
    }
    setKonumDurumu('Konum alınıyor…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setKonumDurumu('');
        setSorgu('');
        const yaricap = hedef?.tur === 'nokta' ? hedef.yaricap : VARSAYILAN_YARICAP;
        hedefSec({ tur: 'nokta', lat: yuvarla6(p.coords.latitude), lon: yuvarla6(p.coords.longitude), yaricap, ad: 'Konumum' });
      },
      (h) =>
        setKonumDurumu(
          h.code === 1
            ? 'Konum izni verilmedi. Tarayıcı ayarlarından bu siteye konum izni verin ya da bölge adını yazın.'
            : 'Konum alınamadı. Biraz sonra tekrar deneyin ya da bölge adını yazın.',
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function tekrarla(t) {
    const h = dizin ? hedefGuncelle(t.hedef, dizin) : null;
    if (!h) {
      setIs({ durum: 'hata', mesaj: `"${t.etiket}" güncel veride bulunamadı. Bölgeyi yeniden arayın.` });
      return;
    }
    const sek = (t.sektorler || []).filter((x) => sektor(x).id === x);
    setSecili(sek);
    setSorgu(h.tur === 'nokta' ? '' : hedefEtiketi(h, dizin));
    hedefSec(h);
    baslat({ h, sek });
  }

  function sektorDegistir(sid) {
    setSecili((l) => (l.includes(sid) ? l.filter((x) => x !== sid) : [...l, sid]));
    setOnay(false);
  }

  const seciliAdlar = secili.map((x) => sektor(x).ad);

  return (
    <section class="tara">
      <div class="tara-sol">
        <EkranBasligi>Tara</EkranBasligi>

        {sonSonuc ? (
          <p class="son-sonuc">
            <a href="#/sonuc">
              Son sonuca dön: {sonSonuc.etiket}, {sayi(sonSonuc.ozet.hedef)} işletme
            </a>
          </p>
        ) : null}

        {dizinHata ? (
          <p class="uyari uyari--hata" role="alert">
            {dizinHata.mesaj}{' '}
            {dizinHata.yenile ? (
              <YenileDugmesi />
            ) : (
              <button type="button" class="dugme dugme--ince" onClick={() => setDeneme((n) => n + 1)}>
                Tekrar dene
              </button>
            )}
          </p>
        ) : null}

        <div class="tara-form kagit">
          <BolgeKutusu
            dizin={dizin}
            sorgu={sorgu}
            setSorgu={setSorgu}
            onSec={(o) => {
              setSorgu(o.etiket);
              hedefSec(oneridenHedef(o));
            }}
          />

          <div class="nokta-secimi">
            <button type="button" class="dugme" onClick={konumumuKullan}>
              <Simge ad="konum" kucuk />
              Konumumu kullan
            </button>
            {konumDurumu ? (
              <p class="soluk kucuk" role="status">
                {konumDurumu}
              </p>
            ) : null}
            <details class="link-kutusu">
              <summary>Harita linki ya da koordinat yapıştır</summary>
              <form class="satir satir--form" onSubmit={noktayiKullan}>
                <div class="alan">
                  <label for={`${id}-link`}>Harita linki ya da koordinat</label>
                  <input id={`${id}-link`} type="text" inputMode="url" autocomplete="off" value={link}
                    onInput={(e) => setLink(e.currentTarget.value)} placeholder="38.4662, 27.2192 ya da google.com/maps/… linki" />
                </div>
                <button type="submit" class="dugme">
                  Bu noktayı kullan
                </button>
              </form>
              {linkHata ? (
                <p class="uyari uyari--hata" role="alert">
                  {linkHata}
                </p>
              ) : null}
            </details>
            {hedef?.tur === 'nokta' ? (
              <div class="cipler" role="group" aria-label="Arama yarıçapı">
                {YARICAPLAR.map((m) => (
                  <button key={m} type="button" class="cip" aria-pressed={hedef.yaricap === m} onClick={() => hedefSec({ ...hedef, yaricap: m })}>
                    {mesafeMetni(m)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div class="sektor-secimi">
            <button type="button" class="dugme-metin" aria-expanded={sektorAcik || sektorEksik} aria-controls={`${id}-sektorler`}
              onClick={() => setSektorAcik(!sektorAcik)}>
              {secili.length ? `Sektörler: ${seciliAdlar.join(', ')}` : 'Sektör seç (boş bırakılırsa hepsi taranır)'}
            </button>
            {sektorAcik || sektorEksik ? (
              <div class="acilir" id={`${id}-sektorler`}>
                <div class="cipler" role="group" aria-label="Taranacak sektörler">
                  {tumSektorler.map((s) => (
                    <button key={s.id} type="button" class="cip" aria-pressed={secili.includes(s.id)} onClick={() => sektorDegistir(s.id)}>
                      {s.ad}
                    </button>
                  ))}
                  {secili.length ? (
                    <button type="button" class="dugme-metin" onClick={() => setSecili([])}>
                      Seçimi temizle
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div class="tara-alt">
            {plan && !kapsamDisi ? (
              <p class="plan soluk">
                {hedef.tur === 'il' || hedef.tur === 'ilce' ? `Yaklaşık ${sayi(plan.tahminiHedef)} işletme; indirilecek veri ` : 'İndirilecek veri '}
                {indirmeBoyutu(plan.tahminiBayt)}.
              </p>
            ) : null}
            {kapsamDisi ? <p class="uyari">Bu nokta veri kapsamının dışında (Türkiye dışında ya da denizde olabilir).</p> : null}
            {sektorEksik ? (
              <p class="uyari">
                {etiket} ilinin tamamı tek seferde taranamayacak kadar kalabalık ({sayi(plan.tahminiHedef)} işletme). En az bir sektör seçin ya da
                ilçe seçin.
              </p>
            ) : null}

            {onay && plan ? (
              <div class="onay" role="group" aria-label="Büyük tarama onayı">
                <p>
                  {etiket} için {plan.ilceKodlari.length} ilçe dosyası indirilecek ({indirmeBoyutu(plan.tahminiBayt)}). Mobil veride bu
                  internetinizden harcanır; aynı bölge ikinci kez taranınca yeniden inmez.
                </p>
                <div class="satir">
                  <button type="button" class="dugme dugme--ana" onClick={() => baslat({ onayli: true })}>
                    Taramayı başlat
                  </button>
                  <button type="button" class="dugme" onClick={() => setOnay(false)}>
                    Vazgeç
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" class="dugme dugme--ana dugme--genis" disabled={!hedef || !dizin || sektorEksik || kapsamDisi || taraniyor}
                onClick={() => baslat()}>
                Tara
              </button>
            )}

            {taraniyor ? (
              <div class="ilerleme" role="status">
                <progress max={is.toplam || 1} value={is.yuklenen} />
                <span>
                  {is.toplam > 1 ? `${is.yuklenen} / ${is.toplam} ilçe tarandı` : 'Taranıyor…'}
                </span>
              </div>
            ) : null}
            {is.durum === 'hata' ? (
              <p class="uyari uyari--hata" role="alert">
                {is.mesaj}
                {is.yenile ? (
                  <>
                    {' '}
                    <YenileDugmesi />
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div class="tara-sag">
        <div class="tabela-yeri">
          <Radar doner={taraniyor} />
          {tabela ? (
            <Tabela key={`${tabela.ad}|${tabela.alt}`} ad={tabela.ad} alt={tabela.alt} takiliyor />
          ) : (
            <Tabela ad="Bölge seçin" alt="Mahalle, ilçe, il ya da konum" />
          )}
        </div>

        <section class="son-taramalar" aria-labelledby={`${id}-son`}>
          <h2 id={`${id}-son`}>Son taramalar</h2>
          {sonTaramalar === null ? (
            <p class="soluk">Yükleniyor…</p>
          ) : !sonTaramalar.length ? (
            <p class="soluk">Henüz tarama yok. Yaptığınız taramalar burada listelenir ve tek dokunuşla tekrarlanır.</p>
          ) : (
            <ul class="tarama-listesi">
              {sonTaramalar.map((t) => (
                <li key={t.id ?? `${t.etiket}-${tarihSaatMetni(t.zaman)}`}>
                  <div>
                    <span class="tarama-ad">{t.etiket}</span>
                    <span class="soluk kucuk">
                      {sayi(t.ozet?.hedef)} işletme, {tarihSaatMetni(t.zaman)}
                      {t.sektorler?.length ? `, ${t.sektorler.length} sektör` : ''}
                      {depo.mod === 'firebase' && t.kim ? `, ${t.kim}` : ''}
                    </span>
                  </div>
                  <button type="button" class="dugme dugme--ince" disabled={!dizin || taraniyor} aria-label={`${t.etiket} taramasını tekrarla`}
                    onClick={() => tekrarla(t)}>
                    Tekrarla
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {dizin ? <p class="veri-yasi">{veriYasiMetni(dizin)}</p> : null}
      </div>
    </section>
  );
}
