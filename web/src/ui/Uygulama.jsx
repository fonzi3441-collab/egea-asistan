// Uygulama kabuğu: oturum ve kayıt dinleyicileri, hash yönlendirme ve menü (telefonda ana menü altta, geniş ekranda
// solda). Ana menü satışın sırasını izler: Tara → Takip → Olumlu → Kazanılan → Muhasebe.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../lib/ayarlar.js';
import { kisiyeGore } from '../lib/ekip.js';
import { kayitBul } from '../lib/kayit.js';
import { bekleyenSayisi } from '../lib/muhasebe.js';
import { takipBolumu } from '../lib/takip.js';
import { hedefGuncelle, tara } from '../lib/tarama.js';
import { AyarlarEkrani } from './AyarlarEkrani.jsx';
import { GirisEkrani } from './GirisEkrani.jsx';
import { HafizaSaglayici } from './hafiza.jsx';
import { musteriAdresi } from './islemler.js';
import { KazanilanEkrani } from './KazanilanEkrani.jsx';
import { MuhasebeEkrani } from './MuhasebeEkrani.jsx';
import { MusteriKarti } from './MusteriKarti.jsx';
import { OlumluEkrani } from './OlumluEkrani.jsx';
import { EkranBasligi, Simge, Tabela, useBugun, YenileDugmesi } from './ortak.jsx';
import { Bildirimler } from './parcalar.jsx';
import { SektorCozumleri } from './SektorCozumleri.jsx';
import { SonucEkrani } from './SonucEkrani.jsx';
import { TakipEkrani } from './TakipEkrani.jsx';
import { TaraEkrani } from './TaraEkrani.jsx';
import { TeklifEkrani } from './TeklifEkrani.jsx';

const SON_TARAMA = 'isletme-radari:son-tarama';

const MENU = [
  ['tara', '#/', 'Tara'],
  ['takip', '#/takip', 'Takip'],
  ['olumlu', '#/olumlu', 'Olumlu'],
  ['kazanilan', '#/kazanilan', 'Kazanılan'],
  ['muhasebe', '#/muhasebe', 'Muhasebe'],
];
const YAN_MENU = [
  ['sektorler', '#/sektorler', 'Sektörler'],
  ['ayarlar', '#/ayarlar', 'Ayarlar'],
];
// Ekranların sırası: ileri giderken yeni ekran sağdan (geniş ekranda alttan), geri dönerken ters yönden gelir.
const EKRANLAR = ['tara', 'sonuc', 'teklif', 'takip', 'olumlu', 'kazanilan', 'musteri', 'muhasebe', 'sektorler', 'ayarlar'];
const MENU_YERI = { sonuc: 'tara', musteri: 'kazanilan' };
// Teklif ekranına bu ekranlardan gelinir; "geri" linki ve menüdeki işaret gelinen yeri gösterir.
const GERI = { sonuc: 'Sonuca dön', takip: 'Takibe dön', olumlu: 'Olumlu listesine dön', musteri: 'Müşteri kartına dön' };
// Müşteri kartına bu ekranlardan gelinir.
const KARTTAN_GERI = { kazanilan: 'Kazanılan listesine dön', muhasebe: 'Muhasebeye dön' };
// Listeden açılan ekranlar daha derindedir: gidilirken listenin kaydırma yeri saklanır, dönünce oradan sürer.
const DERINLIK = { musteri: 1, teklif: 2 };
const BOS = new Map();

const derinlik = (rota) => DERINLIK[rota.ad] ?? 0;
const rotaAdi = (rota) => `${rota.ad}/${rota.id ?? ''}`;
const menuYeri = (ad) => MENU_YERI[ad] ?? ad;

function kimlikCoz(id) {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export function rotaCoz(hash) {
  const yol = String(hash || '').replace(/^#/, '') || '/';
  const [, bolum, id] = /^\/(teklif|musteri)\/(.+)$/.exec(yol) || [];
  if (bolum) return { ad: bolum, id: kimlikCoz(id) };
  return { ad: EKRANLAR.includes(yol.slice(1)) ? yol.slice(1) : 'tara' };
}

function useRota() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const dinle = () => setHash(window.location.hash);
    window.addEventListener('hashchange', dinle);
    // İlk çizimden bu ana dek adres değişmiş olabilir (olayı dinleyen yoktu): bir kez yeniden oku.
    dinle();
    return () => window.removeEventListener('hashchange', dinle);
  }, []);
  return useMemo(() => rotaCoz(hash), [hash]);
}

/** Ekran değişince sayfayı başa, listeye geri dönülünce bırakılan yere kaydırır; odağı yeni ekranın başlığına taşır
 *  (ekran okuyucu duyurur). */
function useEkranYeri(rota) {
  const yerler = useRef(new Map());
  const onceki = useRef(rota);
  if (onceki.current !== rota) {
    // Yeni ekran daha çizilmedi: kaydırma yeri hâlâ bırakılan ekranınkidir.
    if (derinlik(rota) > derinlik(onceki.current)) yerler.current.set(rotaAdi(onceki.current), window.scrollY);
    onceki.current = rota;
  }
  const ilk = useRef(true);
  useLayoutEffect(() => {
    if (ilk.current) {
      ilk.current = false;
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // tarayıcı ayrıca kaydırmasın
      return;
    }
    window.scrollTo?.(0, yerler.current.get(rotaAdi(rota)) ?? 0);
    if (!derinlik(rota)) yerler.current.clear();
    document.querySelector('#icerik h1')?.focus({ preventScroll: true });
  }, [rota.ad, rota.id]);
}

function sonTaramaYaz(sonuc) {
  try {
    sessionStorage.setItem(SON_TARAMA, JSON.stringify({ hedef: sonuc.hedef, sektorler: sonuc.sektorler || [] }));
  } catch {
    /* gizli sekme / kota: yenilemede sonuç yeniden taranamaz, sorun değil */
  }
}

function sonTaramaOku() {
  try {
    return JSON.parse(sessionStorage.getItem(SON_TARAMA) || 'null');
  } catch {
    return null;
  }
}

/** Kayıtlar gelene kadar: "yok" demek yanıltıcı olurdu. */
function Yukleniyor({ baslik }) {
  return (
    <section>
      <EkranBasligi>{baslik}</EkranBasligi>
      <p role="status">Kayıtlar yükleniyor…</p>
    </section>
  );
}

/** Teklif verilecek işletmenin tam kaydı: açık tarama sonucundan, yoksa takipteki özetinden (yalnız kendi ilçesinin
 *  dosyası okunur), o da yoksa son tarama yeniden yapılarak bulunur. */
function IsletmeBul({ id, sonuc, ozet, kaynak, onSonuc, children }) {
  const taramadaki = sonuc?.kayitlar.find((k) => k.id === id);
  const [bulunan, setBulunan] = useState(null);
  const ara = Boolean(!taramadaki && !bulunan && ozet);
  useEffect(() => {
    if (!ara) return undefined;
    let iptal = false;
    kayitBul(id, ozet, kaynak).then((k) => !iptal && setBulunan(k));
    return () => {
      iptal = true;
    };
  }, [ara, id, kaynak]);
  const kayit = taramadaki ?? bulunan;
  if (kayit) return children(kayit);
  if (!ozet && !sonuc) return <SonucYukleyici kaynak={kaynak} onSonuc={onSonuc} baslik="Teklif" />;
  return (
    <section>
      <EkranBasligi>Teklif</EkranBasligi>
      {ozet ? (
        <p role="status">İşletme bilgileri yükleniyor…</p>
      ) : (
        <p class="bos">
          Bu işletme son taramada bulunamadı. <a href="#/sonuc">Sonuca dön</a>
        </p>
      )}
    </section>
  );
}

/** Sayfa yenilenince (sonuç bellekte yok) son taramayı yeniden yapar; ilçe dosyaları önbellekten gelir. */
function SonucYukleyici({ kaynak, onSonuc, baslik = 'Sonuç' }) {
  const kayitli = useMemo(sonTaramaOku, []);
  const [hata, setHata] = useState(null); // {mesaj, yenile}
  useEffect(() => {
    if (!kayitli?.hedef) return undefined;
    let iptal = false;
    (async () => {
      try {
        const dizin = await kaynak.bolgeler();
        const h = hedefGuncelle(kayitli.hedef, dizin);
        if (!h) throw new Error('Son taranan bölge güncel veride bulunamadı.');
        const s = await tara(h, { sektorler: kayitli.sektorler || [], kaynak });
        if (!iptal) onSonuc({ ...s, sektorler: kayitli.sektorler || [] });
      } catch (e) {
        if (!iptal) setHata({ mesaj: e.message, yenile: Boolean(e.yenile) });
      }
    })();
    return () => {
      iptal = true;
    };
  }, [kayitli, kaynak]);

  return (
    <section>
      <EkranBasligi>{baslik}</EkranBasligi>
      {!kayitli?.hedef ? (
        <p class="bos">
          Henüz tarama yok. <a href="#/">Bir bölge tarayın</a>.
        </p>
      ) : hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata.mesaj}{' '}
          {hata.yenile ? (
            <YenileDugmesi />
          ) : (
            <>
              <a href="#/">Tara ekranına dönün</a>.
            </>
          )}
        </p>
      ) : (
        <p role="status">Son tarama yeniden yükleniyor…</p>
      )}
    </section>
  );
}

/** rozetler: {ekran adı: [sayı, okunuşu]} */
function AnaMenu({ yer, rozetler }) {
  const sira = MENU.findIndex(([ad]) => ad === yer);
  return (
    <nav class="ana-menu" aria-label="Ana menü">
      <span class={sira < 0 ? 'menu-isaret menu-isaret--yok' : 'menu-isaret'} style={{ '--sira': Math.max(sira, 0) }} aria-hidden="true" />
      {MENU.map(([ad, href, etiket]) => {
        const [n, anlam] = rozetler[ad] ?? [0];
        return (
          <a key={ad} href={href} aria-current={yer === ad ? 'page' : undefined} aria-label={n ? `${etiket}, ${n} ${anlam}` : undefined}>
            <span class="menu-simge">
              <Simge ad={ad} />
              {n ? <span class="rozet">{n > 99 ? '99+' : n}</span> : null}
            </span>
            <span>{etiket}</span>
          </a>
        );
      })}
    </nav>
  );
}

function YanMenu({ rota }) {
  return (
    <nav class="yan-menu" aria-label="Diğer sayfalar">
      {YAN_MENU.map(([ad, href, etiket]) => (
        <a key={ad} href={href} aria-current={rota.ad === ad ? 'page' : undefined}>
          <Simge ad={ad} />
          <span>{etiket}</span>
        </a>
      ))}
    </nav>
  );
}

/** Yeni ekranı menüdeki yönünden getirir; ilk açılışta hareket yok. */
function Ekran({ rota, children }) {
  const onceki = useRef(rota);
  const yon = useRef(0);
  if (onceki.current !== rota) {
    yon.current = Math.sign(EKRANLAR.indexOf(rota.ad) - EKRANLAR.indexOf(onceki.current.ad));
    onceki.current = rota;
  }
  return (
    <div key={rotaAdi(rota)} class={yon.current ? 'ekran ekran--gecis' : 'ekran'} style={{ '--yon': yon.current }}>
      {children}
    </div>
  );
}

/** Teklif ekranının "geri" yeri: 'sonuc' | 'takip' | 'olumlu' | 'musteri'. gelinen: son açılan ekran ya da null. */
function teklifinYeri(id, gelinen, takipler, musteriler) {
  if (gelinen && (gelinen.ad !== 'musteri' || gelinen.id === id)) return gelinen.ad;
  const takip = takipler?.get(id);
  if (!takip) return musteriler?.has(id) ? 'musteri' : 'sonuc';
  const bolum = takipBolumu(takip.durum);
  return bolum === 'kazanilan' ? 'musteri' : bolum;
}

export function Uygulama({ depo, kaynak }) {
  const [oturum, setOturum] = useState(null);
  const [ayarHam, setAyarHam] = useState(null);
  const [kisi, setKisi] = useState(null);
  // Takip, müşteri ve hareketler null: henüz gelmedi.
  const [takipler, setTakipler] = useState(null);
  const [musteriler, setMusteriler] = useState(null);
  const [hareketler, setHareketler] = useState(null);
  const [teklifler, setTeklifler] = useState([]);
  const [basvurular, setBasvurular] = useState([]);
  const [sonuc, setSonuc] = useState(null);
  const hafiza = useMemo(() => new Map(), []);
  const rota = useRota();
  useEkranYeri(rota);
  const gelinen = useRef(null);
  if (GERI[rota.ad]) gelinen.current = rota;
  const karttan = useRef('kazanilan');
  if (KARTTAN_GERI[rota.ad]) karttan.current = rota.ad;
  const bugun = useBugun();

  useEffect(() => depo.oturumDinle(setOturum), [depo]);
  const hazir = oturum?.durum === 'hazir';
  const ben = hazir ? oturum.kullanici.eposta : '';
  useEffect(() => (hazir ? depo.ayarlariDinle(setAyarHam) : undefined), [depo, hazir]);
  // Kişiye özeldir: aynı sekmede başka biri girerse öncekininki ekranda kalmaz.
  useEffect(() => {
    if (!ben) return undefined;
    const birak = depo.kisiDinle(setKisi);
    return () => {
      birak();
      setKisi(null);
    };
  }, [depo, ben]);
  useEffect(() => (hazir ? depo.takipleriDinle(setTakipler) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.musterileriDinle(setMusteriler) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.hareketleriDinle(setHareketler) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.teklifleriDinle(setTeklifler) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.basvurulariDinle(setBasvurular) : undefined), [depo, hazir]);
  const ortakAyar = useMemo(() => ayarBirlestir(VARSAYILAN_AYAR, ayarHam), [ayarHam]);
  const ayar = useMemo(() => kisiyeGore(ortakAyar, kisi, ben), [ortakAyar, kisi, ben]);

  if (!oturum || oturum.durum === 'yukleniyor') {
    return (
      <main class="acilis" aria-busy="true">
        <Tabela ad="İşletme Radarı" alt="Açılıyor…" />
      </main>
    );
  }
  if (!hazir) return <GirisEkrani oturum={oturum} depo={depo} />;

  function sonucGeldi(s) {
    setSonuc(s);
    sonTaramaYaz(s);
    window.location.hash = '#/sonuc';
  }

  // HTTPS yoklaması bitene kadar yeni bir tarama yapılmışsa eski taramanın sonucu yenisinin üstüne yazılmaz.
  const sonucGuncelle = (yeni, eski) => setSonuc((s) => (s === eski ? yeni : s));

  const hepsiGeldi = Boolean(takipler && musteriler && hareketler);
  // Teklif ekranı nereden açıldıysa oraya döner; sayfa orada yenilendiyse işletmenin bulunduğu ekrana.
  const teklifYeri = rota.ad === 'teklif' ? teklifinYeri(rota.id, gelinen.current, takipler, musteriler) : '';
  const teklifGeri = { ad: GERI[teklifYeri], adres: teklifYeri === 'musteri' ? musteriAdresi(rota.id) : `#/${teklifYeri}` };

  let ekran;
  switch (rota.ad) {
    case 'sonuc':
      ekran = sonuc ? (
        <SonucEkrani sonuc={sonuc} ayar={ayar} takipler={takipler ?? BOS} depo={depo} onSonucGuncelle={sonucGuncelle} />
      ) : (
        <SonucYukleyici kaynak={kaynak} onSonuc={setSonuc} />
      );
      break;
    case 'takip':
      ekran = takipler ? <TakipEkrani takipler={takipler} basvurular={basvurular} depo={depo} /> : <Yukleniyor baslik="Takip" />;
      break;
    case 'olumlu':
      ekran = takipler ? <OlumluEkrani takipler={takipler} teklifler={teklifler} depo={depo} /> : <Yukleniyor baslik="Olumlu" />;
      break;
    case 'kazanilan':
      ekran = hepsiGeldi ? (
        <KazanilanEkrani takipler={takipler} musteriler={musteriler} hareketler={hareketler} ayar={ayar} depo={depo} bugun={bugun} />
      ) : (
        <Yukleniyor baslik="Kazanılan" />
      );
      break;
    case 'muhasebe':
      ekran = hepsiGeldi ? (
        <MuhasebeEkrani takipler={takipler} musteriler={musteriler} hareketler={hareketler} ayar={ayar} depo={depo} bugun={bugun} />
      ) : (
        <Yukleniyor baslik="Muhasebe" />
      );
      break;
    case 'musteri': {
      const geri = { adres: `#/${karttan.current}`, ad: KARTTAN_GERI[karttan.current] };
      const musteri = musteriler?.get(rota.id) ?? null;
      const takip = takipler?.get(rota.id) ?? null;
      if (!hepsiGeldi) ekran = <Yukleniyor baslik="Müşteri" />;
      else if (musteri || takip) {
        ekran = (
          <MusteriKarti key={rota.id} id={rota.id} musteri={musteri} takip={takip} hareketler={hareketler} teklifler={teklifler} ayar={ayar} depo={depo} bugun={bugun} geri={geri} />
        );
      } else {
        ekran = (
          <section>
            <EkranBasligi>Müşteri</EkranBasligi>
            <p class="bos">
              Bu müşteri bulunamadı, silinmiş olabilir. <a href={geri.adres}>{geri.ad}</a>
            </p>
          </section>
        );
      }
      break;
    }
    case 'sektorler':
      ekran = (
        <section>
          <EkranBasligi>Sektörler</EkranBasligi>
          <p class="aciklama">Her sektör için neler yapılabileceği, teklif formatları (A–E), ilk ve takip mesajları ile itirazlara cevaplar.</p>
          <SektorCozumleri ayar={ayar} />
        </section>
      );
      break;
    case 'ayarlar':
      ekran = <AyarlarEkrani ayar={ortakAyar} kisi={kisi} depo={depo} oturum={oturum} />;
      break;
    case 'teklif': {
      const musteri = musteriler?.get(rota.id) ?? null;
      // Elle eklenen müşterinin takip kaydı yoktur; o zaten kazanılmıştır.
      const takip = takipler?.get(rota.id) ?? (musteri && { durum: 'kazanildi', not: '', ozet: musteri.ozet });
      ekran =
        takipler && musteriler ? (
          <IsletmeBul key={rota.id} id={rota.id} sonuc={sonuc} ozet={musteri?.ozet ?? takip?.ozet} kaynak={kaynak} onSonuc={setSonuc}>
            {(k) => (
              <TeklifEkrani kayit={k} ayar={ayar} depo={depo} takip={takip} musteri={musteri} teklifler={teklifler} bugun={bugun} geri={teklifGeri} />
            )}
          </IsletmeBul>
        ) : (
          <Yukleniyor baslik="Teklif" />
        );
      break;
    }
    default:
      ekran = <TaraEkrani kaynak={kaynak} depo={depo} onSonuc={sonucGeldi} sonSonuc={sonuc} />;
  }

  return (
    <div class="kabuk">
      <button type="button" class="atla dugme" onClick={() => document.getElementById('icerik').focus()}>
        İçeriğe geç
      </button>
      <header class="kenar">
        <a class="marka" href="#/">
          <Simge ad="tara" />
          İşletme Radarı
        </a>
        <AnaMenu yer={menuYeri(teklifYeri || rota.ad)} rozetler={{
          takip: [basvurular.length, 'yeni başvuru var'],
          kazanilan: [bekleyenSayisi(hareketler ?? [], bugun), 'ödemenin günü geldi'],
        }} />
        <YanMenu rota={rota} />
      </header>
      <main class="icerik" id="icerik" tabIndex={-1}>
        <HafizaSaglayici value={hafiza}>
          <Ekran rota={rota}>{ekran}</Ekran>
        </HafizaSaglayici>
      </main>
      <Bildirimler />
    </div>
  );
}
