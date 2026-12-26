// Uygulama kabuğu: oturum ve kayıt dinleyicileri, hash yönlendirme ve menü (telefonda ana menü altta, geniş ekranda
// solda). Ana menü satışın sırasını izler: Tara → Takip → Olumlu → Kazanılan → Muhasebe.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../lib/ayarlar.js';
import { bekleyenSayisi } from '../lib/muhasebe.js';
import { hedefGuncelle, tara } from '../lib/tarama.js';
import { AyarlarEkrani } from './AyarlarEkrani.jsx';
import { GirisEkrani } from './GirisEkrani.jsx';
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
const MENU_YERI = { sonuc: 'tara', teklif: 'tara', musteri: 'kazanilan' };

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

function AnaMenu({ rota, bekleyen }) {
  const yer = MENU_YERI[rota.ad] ?? rota.ad;
  const sira = MENU.findIndex(([ad]) => ad === yer);
  return (
    <nav class="ana-menu" aria-label="Ana menü">
      <span class={sira < 0 ? 'menu-isaret menu-isaret--yok' : 'menu-isaret'} style={{ '--sira': Math.max(sira, 0) }} aria-hidden="true" />
      {MENU.map(([ad, href, etiket]) => {
        const n = ad === 'kazanilan' ? bekleyen : 0;
        return (
          <a key={ad} href={href} aria-current={yer === ad ? 'page' : undefined} aria-label={n ? `${etiket}, ${n} ödemenin günü geldi` : undefined}>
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
    <div key={`${rota.ad}/${rota.id ?? ''}`} class={yon.current ? 'ekran ekran--gecis' : 'ekran'} style={{ '--yon': yon.current }}>
      {children}
    </div>
  );
}

export function Uygulama({ depo, kaynak }) {
  const [oturum, setOturum] = useState(null);
  const [ayarHam, setAyarHam] = useState(null);
  const [takipler, setTakipler] = useState(() => new Map());
  const [hareketler, setHareketler] = useState([]);
  const [sonuc, setSonuc] = useState(null);
  // Bu oturumda alınan teklif numaraları (işletme kimliği → {no, tarih}); teklif sayfası yeniden açılınca numara korunur.
  const [teklifler, setTeklifler] = useState(() => new Map());
  const rota = useRota();
  const bugun = useBugun();
  const ilkRota = useRef(true);

  useEffect(() => depo.oturumDinle(setOturum), [depo]);
  const hazir = oturum?.durum === 'hazir';
  useEffect(() => (hazir ? depo.ayarlariDinle(setAyarHam) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.takipleriDinle(setTakipler) : undefined), [depo, hazir]);
  useEffect(() => (hazir ? depo.hareketleriDinle(setHareketler) : undefined), [depo, hazir]);
  const ayar = useMemo(() => ayarBirlestir(VARSAYILAN_AYAR, ayarHam), [ayarHam]);

  // Ekran değişince başa kaydır ve odağı yeni ekranın başlığına taşı (ekran okuyucu duyurur). Bu iş bir kare
  // sonra çalışır: kişi o arada yeni ekranda bir alana dokunduysa (yavaş telefon) ne kaydır ne odağı elinden al.
  useEffect(() => {
    if (ilkRota.current) {
      ilkRota.current = false;
      return;
    }
    const icerik = document.getElementById('icerik');
    const odak = document.activeElement;
    if (odak !== icerik && icerik?.contains(odak)) return;
    window.scrollTo?.(0, 0);
    icerik?.querySelector('h1')?.focus({ preventScroll: true });
  }, [rota.ad, rota.id]);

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

  let ekran;
  switch (rota.ad) {
    case 'sonuc':
      ekran = sonuc ? (
        <SonucEkrani sonuc={sonuc} ayar={ayar} takipler={takipler} depo={depo} onSonucGuncelle={sonucGuncelle} />
      ) : (
        <SonucYukleyici kaynak={kaynak} onSonuc={setSonuc} />
      );
      break;
    case 'takip':
      ekran = <TakipEkrani takipler={takipler} depo={depo} ayar={ayar} />;
      break;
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
      ekran = <AyarlarEkrani ayar={ayar} depo={depo} oturum={oturum} />;
      break;
    case 'teklif': {
      const k = sonuc?.kayitlar.find((x) => x.id === rota.id);
      ekran = !sonuc ? (
        <SonucYukleyici kaynak={kaynak} onSonuc={setSonuc} baslik="Teklif" />
      ) : k ? (
        <TeklifEkrani
          key={k.id}
          kayit={k}
          ayar={ayar}
          depo={depo}
          takip={takipler.get(k.id) ?? null}
          kayitliTeklif={teklifler.get(k.id) ?? null}
          onKaydedildi={(id, t) => setTeklifler((m) => new Map(m).set(id, t))}
        />
      ) : (
        <section>
          <EkranBasligi>Teklif</EkranBasligi>
          <p class="bos">
            Bu işletme son taramada bulunamadı. <a href="#/sonuc">Sonuca dön</a>
          </p>
        </section>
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
        <AnaMenu rota={rota} bekleyen={bekleyenSayisi(hareketler, bugun)} />
        <YanMenu rota={rota} />
      </header>
      <main class="icerik" id="icerik" tabIndex={-1}>
        <Ekran rota={rota}>{ekran}</Ekran>
      </main>
      <Bildirimler />
    </div>
  );
}
