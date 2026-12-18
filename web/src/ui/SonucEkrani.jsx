// Tarama sonucu: özet, Excel ve HTTPS yoklaması araçları, sekmeler (Sitesi Yok / Sitesi Var / Harita /
// Sektör Çözümleri / Hariç), süzgeçler, kartlar.
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { ajansAyarliMi } from '../lib/ayarlar.js';
import { adresMetni, sayi, tabelaMetni, tarihSaatMetni } from '../lib/bicim.js';
import { excelDosyaAdi, excelDosyasi } from '../lib/excel.js';
import { guzelAd, sade } from '../lib/metin.js';
import { sektor } from '../lib/sektor.js';
import { oncelik } from '../lib/skor.js';
import { takipOzeti, TAKIP_DURUMLARI } from '../lib/takip.js';
import { telefonlar, tercihEdilen } from '../lib/telefon.js';
import { topluYokla, yoklamayiUygula } from '../lib/yoklama.js';
import { HaritaGorunumu } from './HaritaGorunumu.jsx';
import { IsletmeKarti } from './IsletmeKarti.jsx';
import { dosyaIndir, Tabela } from './ortak.jsx';
import { SektorCozumleri } from './SektorCozumleri.jsx';

const PARCA = 50;
const BOS_SUZGEC = { sektor: '', oncelik: '', takip: '', cep: false, eposta: false, metin: '' };

/** Takip kaydına yazılan işletme özeti (takip ekranı taramadan bağımsız gösterebilsin diye). */
export function kayitOzeti(k) {
  return takipOzeti({
    ad: guzelAd(k.ad),
    sektor: k.s,
    tel: tercihEdilen(telefonlar(k))?.e164 ?? '',
    ilce: k.ilce,
    mahalle: k.mahalle,
    il: k.il,
  });
}

export const teklifeGit = (k) => {
  window.location.hash = `#/teklif/${encodeURIComponent(k.id)}`;
};

/** Sonu görünür olunca bir sonraki parçayı çizer; gözlemci yoksa yalnız düğme çalışır. */
function DahaFazla({ kalan, onDaha }) {
  const isaret = useRef(null);
  useEffect(() => {
    if (!kalan || typeof IntersectionObserver === 'undefined' || !isaret.current) return undefined;
    const g = new IntersectionObserver((girdiler) => girdiler.some((x) => x.isIntersecting) && onDaha(), { rootMargin: '600px 0px' });
    g.observe(isaret.current);
    return () => g.disconnect();
  }, [kalan, onDaha]);
  if (!kalan) return null;
  return (
    <div class="daha-fazla" ref={isaret}>
      <button type="button" class="dugme" onClick={onDaha}>
        Daha fazla göster (kalan {sayi(kalan)})
      </button>
    </div>
  );
}

function Ozet({ ozet }) {
  const kalemler = [
    ['işletme', ozet.hedef],
    ['sitesi yok', ozet.webYok],
    ['sitesi var', ozet.webVar],
    ['sıcak', ozet.sicak],
    ['cep telefonlu', ozet.mobil],
    ['e-postalı', ozet.eposta],
    ['hariç', ozet.haric],
  ];
  return (
    <dl class="ozet">
      {kalemler.map(([ad, n]) => (
        <div key={ad} class="ozet-kalem">
          <dt>{ad}</dt>
          <dd>{sayi(n)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Excel dosyasını üretip indirir (ExcelJS ilk kullanımda yüklenir). */
export async function varsayilanExcelIndir(sonuc, ayar, secenek) {
  dosyaIndir(await excelDosyasi(sonuc, ayar, secenek), excelDosyaAdi(sonuc));
}

const hataMetni = (e) => e?.message || String(e);

/**
 * Excel indirme ve HTTPS yoklaması. Yoklama bitince yeni sonuç onSonucGuncelle(yeni, eski) ile verilir; üst bileşen,
 * bu arada başka bir tarama yapılmışsa (eski artık güncel değilse) sonucu yok sayar.
 */
function Araclar({ sonuc, ayar, takipler, excelIndir, yokla, onSonucGuncelle }) {
  const [excel, setExcel] = useState({ durum: '', hata: '' });
  const [yoklama, setYoklama] = useState(null);
  const [yoklamaHata, setYoklamaHata] = useState('');
  const canli = useRef(true);
  useEffect(
    () => () => {
      canli.current = false;
    },
    [],
  );
  const siteli = sonuc.ozet.webVar;

  async function excelAl() {
    setExcel({ durum: 'hazirlaniyor', hata: '' });
    try {
      await excelIndir(sonuc, ayar, { takipler });
      if (canli.current) setExcel({ durum: 'indi', hata: '' });
    } catch (e) {
      if (canli.current) setExcel({ durum: '', hata: `Excel oluşturulamadı: ${hataMetni(e)}` });
    }
  }

  async function yoklaBaslat() {
    const eski = sonuc;
    const siteliler = eski.kayitlar.filter((k) => k.w);
    setYoklamaHata('');
    setYoklama({ a: 0, b: siteliler.length });
    try {
      const sonuclar = await yokla(siteliler, { ilerleme: (a, b) => canli.current && setYoklama({ a, b }) });
      onSonucGuncelle(yoklamayiUygula(eski, sonuclar), eski);
    } catch (e) {
      if (canli.current) setYoklamaHata(`Siteler yoklanamadı: ${hataMetni(e)}`);
    } finally {
      if (canli.current) setYoklama(null);
    }
  }

  const yoklamaDurumu = yoklama
    ? `Yoklanıyor: ${sayi(yoklama.a)} / ${sayi(yoklama.b)}`
    : sonuc.yoklama
      ? `HTTPS yoklaması: ${sayi(sonuc.yoklama.aciliyor)} site açıldı, ${sayi(sonuc.yoklama.acilmadi)} site açılmadı.`
      : '';

  return (
    <div class="araclar">
      <div class="arac-dugmeleri">
        <button type="button" class="dugme" onClick={excelAl} disabled={excel.durum === 'hazirlaniyor'}>
          {excel.durum === 'hazirlaniyor' ? 'Excel hazırlanıyor…' : 'Excel indir'}
        </button>
        {siteli ? (
          <button type="button" class="dugme" onClick={yoklaBaslat} disabled={Boolean(yoklama)}>
            {`Siteleri yokla (${sayi(siteli)})`}
          </button>
        ) : null}
      </div>
      {siteli ? <p class="arac-not">Yalnız güvenli bağlantı (https) denenir; açılmayan bir site http ile açılıyor olabilir.</p> : null}
      <p class="arac-durum" role="status">
        {excel.durum === 'indi' ? 'Excel indirildi.' : ''}
      </p>
      <p class="arac-durum" role="status">
        {yoklamaDurumu}
      </p>
      {excel.hata ? (
        <p class="uyari uyari--hata" role="alert">
          {excel.hata}
        </p>
      ) : null}
      {yoklamaHata ? (
        <p class="uyari uyari--hata" role="alert">
          {yoklamaHata}
        </p>
      ) : null}
    </div>
  );
}

const GENIS_EKRAN = '(min-width: 960px)';

function Suzgecler({ suzgec, degistir, sektorSecenekleri }) {
  const id = useId();
  const [genis] = useState(() => Boolean(globalThis.matchMedia?.(GENIS_EKRAN).matches));
  const alan = (ad) => (e) => degistir({ [ad]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  const etkin = ['sektor', 'oncelik', 'takip', 'cep', 'eposta'].filter((k) => suzgec[k]).length;
  return (
    <>
      <label class="arama-kutusu" for={`${id}-metin`}>
        <span>İşletme ara</span>
        <input id={`${id}-metin`} type="search" value={suzgec.metin} onInput={alan('metin')} placeholder="Ad, adres ya da kategori" />
      </label>
      <details class="suzgec-kutusu" open={genis}>
        <summary>Süzgeçler{etkin ? ` (${etkin} etkin)` : ''}</summary>
        <div class="suzgecler">
          <label class="suzgec" for={`${id}-sektor`}>
            <span>Sektör</span>
            <select id={`${id}-sektor`} value={suzgec.sektor} onChange={alan('sektor')}>
              <option value="">Tümü</option>
              {sektorSecenekleri.map(([sid, n]) => (
                <option key={sid} value={sid}>
                  {sektor(sid).ad} ({sayi(n)})
                </option>
              ))}
            </select>
          </label>
          <label class="suzgec" for={`${id}-oncelik`}>
            <span>Öncelik</span>
            <select id={`${id}-oncelik`} value={suzgec.oncelik} onChange={alan('oncelik')}>
              <option value="">Tümü</option>
              <option value="sicak">Sıcak (70 ve üstü)</option>
              <option value="ilik">Ilık (50–69)</option>
              <option value="soguk">Soğuk (50'nin altı)</option>
            </select>
          </label>
          <label class="suzgec" for={`${id}-takip`}>
            <span>Takip</span>
            <select id={`${id}-takip`} value={suzgec.takip} onChange={alan('takip')}>
              <option value="">Tümü</option>
              <option value="yok">Takipte olmayanlar</option>
              <option value="var">Takipte olanlar</option>
              {TAKIP_DURUMLARI.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.ad}
                </option>
              ))}
            </select>
          </label>
          <label class="suzgec-onay">
            <input type="checkbox" checked={suzgec.cep} onChange={alan('cep')} />
            <span>Cep telefonu var</span>
          </label>
          <label class="suzgec-onay">
            <input type="checkbox" checked={suzgec.eposta} onChange={alan('eposta')} />
            <span>E-postası var</span>
          </label>
        </div>
      </details>
    </>
  );
}

function Liste({ kayitlar, ayar, takipler, onTakip, onTeklif, suzgecli }) {
  const [gosterilen, setGosterilen] = useState(PARCA);
  const daha = useMemo(() => () => setGosterilen((g) => g + PARCA), []);
  if (!kayitlar.length) {
    return <p class="bos">{suzgecli ? 'Bu süzgeçlere uyan işletme yok. Süzgeçleri gevşetin.' : 'Bu sekmede işletme yok.'}</p>;
  }
  return (
    <>
      <div class="liste">
        {kayitlar.slice(0, gosterilen).map((k) => (
          <IsletmeKarti key={k.id} kayit={k} ayar={ayar} takip={takipler.get(k.id) ?? null} onTakip={onTakip} onTeklif={onTeklif} />
        ))}
      </div>
      <DahaFazla kalan={Math.max(0, kayitlar.length - gosterilen)} onDaha={daha} />
    </>
  );
}

function HaricListesi({ haric }) {
  const [gosterilen, setGosterilen] = useState(PARCA);
  const daha = useMemo(() => () => setGosterilen((g) => g + PARCA), []);
  if (!haric.length) return <p class="bos">Listeden çıkarılan işletme yok.</p>;
  return (
    <>
      <p class="aciklama">
        Bunlar listeye alınmadı: zincir mağaza şubeleri, kamu kurumları, verisi güvenilmez kayıtlar ve benzerleri. Neden alınmadığı
        her satırda yazıyor.
      </p>
      <ul class="haric-listesi">
        {haric.slice(0, gosterilen).map((h) => (
          <li key={h.id}>
            <span class="haric-ad">{guzelAd(h.ad)}</span>
            <span class="haric-neden">{h.h}</span>
            <span class="soluk">{[sektor(h.s).ad, h.mahalle, h.ilce].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
      <DahaFazla kalan={Math.max(0, haric.length - gosterilen)} onDaha={daha} />
    </>
  );
}

export function SonucEkrani({
  sonuc,
  ayar,
  takipler,
  depo,
  onTeklif = teklifeGit,
  excelIndir = varsayilanExcelIndir,
  yokla = topluYokla,
  onSonucGuncelle = () => {},
}) {
  const id = useId();
  const [sekme, setSekme] = useState('yok');
  const [suzgec, setSuzgec] = useState(BOS_SUZGEC);
  const [hata, setHata] = useState('');
  const sekmeler = useRef({});

  const ek = useMemo(() => {
    const cep = new Set();
    const metin = new Map();
    const sektorSayilari = new Map();
    for (const k of sonuc.kayitlar) {
      if (telefonlar(k).some((t) => t.mobil)) cep.add(k.id);
      metin.set(k.id, sade(`${k.ad} ${adresMetni(k.a)} ${k.k} ${k.mahalle}`));
      sektorSayilari.set(k.s, (sektorSayilari.get(k.s) || 0) + 1);
    }
    return { cep, metin, sektorSayilari };
  }, [sonuc]);

  const sekmeKayitlari = useMemo(
    () => sonuc.kayitlar.filter((k) => (sekme === 'var' ? Boolean(k.w) : !k.w)),
    [sonuc, sekme],
  );

  const sektorSecenekleri = useMemo(() => {
    const m = new Map();
    for (const k of sekmeKayitlari) m.set(k.s, (m.get(k.s) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [sekmeKayitlari]);

  const suzgecli = Object.entries(suzgec).some(([k, v]) => v !== BOS_SUZGEC[k]);
  const gorunen = useMemo(() => {
    if (!suzgecli) return sekmeKayitlari;
    const aranan = sade(suzgec.metin).trim();
    return sekmeKayitlari.filter((k) => {
      if (suzgec.sektor && k.s !== suzgec.sektor) return false;
      if (suzgec.oncelik && oncelik(k.p) !== suzgec.oncelik) return false;
      if (suzgec.cep && !ek.cep.has(k.id)) return false;
      if (suzgec.eposta && !k.e?.length) return false;
      if (suzgec.takip) {
        const t = takipler.get(k.id);
        if (suzgec.takip === 'yok' ? t : suzgec.takip === 'var' ? !t : t?.durum !== suzgec.takip) return false;
      }
      if (aranan && !ek.metin.get(k.id).includes(aranan)) return false;
      return true;
    });
  }, [sekmeKayitlari, suzgec, suzgecli, takipler, ek]);

  function onTakip(k, deger) {
    setHata('');
    // Firestore yazısı çevrimdışıyken bağlantı gelince biter; ekranı bekletmeyiz, dinleyici hemen günceller.
    Promise.resolve(depo.takipKaydet(k.id, deger, kayitOzeti(k))).catch((h) => setHata(`Takip kaydedilemedi: ${h.message}`));
  }

  function sekmeSec(ad) {
    setSekme(ad);
    if ((ad === 'yok' || ad === 'var') && ad !== sekme) setSuzgec(BOS_SUZGEC);
  }

  const SEKMELER = [
    ['yok', `Sitesi Yok (${sayi(sonuc.ozet.webYok)})`],
    ['var', `Sitesi Var (${sayi(sonuc.ozet.webVar)})`],
    ['harita', 'Harita'],
    ['sektor', 'Sektör Çözümleri'],
    ['haric', `Hariç (${sayi(sonuc.ozet.haric)})`],
  ];

  function sekmeTusu(e) {
    const n = SEKMELER.findIndex(([ad]) => ad === sekme);
    const yon = { ArrowRight: 1, ArrowLeft: -1, Home: -n, End: SEKMELER.length - 1 - n }[e.key];
    if (yon === undefined) return;
    e.preventDefault();
    const yeni = SEKMELER[(n + yon + SEKMELER.length) % SEKMELER.length][0];
    sekmeSec(yeni);
    sekmeler.current[yeni]?.focus();
  }

  const tabela = tabelaMetni(sonuc.hedef, sonuc.etiket);
  const secilenSektorler = (sonuc.sektorler || []).map((s) => sektor(s).ad);

  return (
    <section class="sonuc">
      <header class="sonuc-baslik">
        <h1 class="gizli" tabIndex={-1}>
          {sonuc.etiket} tarama sonucu
        </h1>
        <Tabela ad={tabela.ad} alt={tabela.alt} />
        <p class="sonuc-bilgi">
          {tarihSaatMetni(sonuc.tarih)} taraması
          {secilenSektorler.length ? `, yalnız ${secilenSektorler.join(', ')}` : ''}.{' '}
          <a href="#/">Yeni tarama</a>
        </p>
      </header>

      <Ozet ozet={sonuc.ozet} />
      <Araclar sonuc={sonuc} ayar={ayar} takipler={takipler} excelIndir={excelIndir} yokla={yokla} onSonucGuncelle={onSonucGuncelle} />

      {!ajansAyarliMi(ayar) ? (
        <p class="uyari">
          Ajans bilgilerinizi girin: mesajlarda ve tekliflerde şimdilik "[Ajansınızın Adı]" yazıyor. <a href="#/ayarlar">Ayarlar</a>
        </p>
      ) : null}
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata}
        </p>
      ) : null}

      <div class="sekmeler" role="tablist" aria-label="Sonuç görünümleri" onKeyDown={sekmeTusu}>
        {SEKMELER.map(([ad, etiket]) => (
          <button
            key={ad}
            type="button"
            role="tab"
            id={`${id}-sekme-${ad}`}
            aria-selected={sekme === ad}
            aria-controls={`${id}-panel`}
            tabIndex={sekme === ad ? 0 : -1}
            ref={(el) => {
              sekmeler.current[ad] = el;
            }}
            onClick={() => sekmeSec(ad)}
          >
            {etiket}
          </button>
        ))}
      </div>

      <div class="sekme-paneli" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-sekme-${sekme}`}>
        {sekme === 'yok' || sekme === 'var' ? (
          <>
            <Suzgecler suzgec={suzgec} degistir={(d) => setSuzgec((s) => ({ ...s, ...d }))} sektorSecenekleri={sektorSecenekleri} />
            <p class="sayac" aria-live="polite">
              {suzgecli ? `${sayi(gorunen.length)} / ${sayi(sekmeKayitlari.length)} işletme` : `${sayi(gorunen.length)} işletme, puanı yüksekten düşüğe`}
            </p>
            {/* Sekme ya da süzgeç değişince liste baştan (ilk 50) çizilir; takip değişikliği yerini bozmaz. */}
            <Liste key={`${sekme}|${JSON.stringify(suzgec)}`} kayitlar={gorunen} ayar={ayar} takipler={takipler} onTakip={onTakip} onTeklif={onTeklif} suzgecli={suzgecli} />
          </>
        ) : null}
        {sekme === 'harita' ? <HaritaGorunumu kayitlar={sonuc.kayitlar} ayar={ayar} /> : null}
        {sekme === 'sektor' ? <SektorCozumleri ayar={ayar} sayilar={ek.sektorSayilari} /> : null}
        {sekme === 'haric' ? <HaricListesi haric={sonuc.haric} /> : null}
      </div>
    </section>
  );
}
