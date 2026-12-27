// Ekranların ortak parçaları: sokak tabelası, Kopyala düğmesi, dosya indirme, menü simgeleri.
import { useEffect, useRef, useState } from 'preact/hooks';
import { gunYaz } from '../lib/gun.js';

/** Seçilen bölgeyi emaye sokak tabelası gibi gösterir. Ekran okuyucu büyük harfli metni değil, adın kendisini okur.
 *  takiliyor: yeni seçildi, tabela yerine takılırken sallanır. */
export function Tabela({ ad, alt, kucuk = false, takiliyor = false }) {
  const metin = String(ad ?? '');
  return (
    <div class={['tabela', kucuk && 'tabela--kucuk', takiliyor && 'tabela--takiliyor'].filter(Boolean).join(' ')}>
      <p class="tabela-ad">
        <span aria-hidden="true">{metin.toLocaleUpperCase('tr')}</span>
        <span class="gizli">{metin}</span>
      </p>
      {alt ? <p class="tabela-alt">{alt}</p> : null}
    </div>
  );
}

function eskiYontemleKopyala(metin) {
  const alan = document.createElement('textarea');
  alan.value = metin;
  alan.setAttribute('readonly', '');
  alan.style.position = 'fixed';
  alan.style.opacity = '0';
  document.body.append(alan);
  alan.select();
  const tamam = typeof document.execCommand === 'function' && document.execCommand('copy');
  alan.remove();
  if (!tamam) throw new Error('kopyalanamadı');
}

export async function panoyaKopyala(metin) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('pano yok');
    await navigator.clipboard.writeText(metin);
  } catch {
    eskiYontemleKopyala(metin);
  }
}

export function Kopyala({ metin, etiket = 'Kopyala' }) {
  const [durum, setDurum] = useState('');
  const zamanlayici = useRef(0);
  useEffect(() => () => clearTimeout(zamanlayici.current), []);

  async function kopyala() {
    try {
      await panoyaKopyala(metin);
      setDurum('Kopyalandı');
    } catch {
      setDurum('Kopyalanamadı; metni seçip kopyalayın');
    }
    clearTimeout(zamanlayici.current);
    zamanlayici.current = setTimeout(() => setDurum(''), 2500);
  }

  return (
    <span class="kopyala">
      <button type="button" class="dugme dugme--ince" onClick={kopyala}>
        {etiket}
      </button>
      <span class="kopyala-durum" role="status">
        {durum}
      </span>
    </span>
  );
}

/** Tarayıcıda üretilen dosyayı (Blob) verilen adla indirir; geçici adres bir dakika sonra bırakılır. */
export function dosyaIndir(blob, ad) {
  const adres = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = adres;
  a.download = ad;
  a.rel = 'noopener';
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(adres), 60_000);
}

const SIMGELER = {
  tara: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 12 18.5 5.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </>
  ),
  takip: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1.2 1.2L7 4.8M3.5 12l1.2 1.2L7 10.8" />
      <circle cx="5" cy="18" r="1.3" />
    </>
  ),
  sektorler: (
    <>
      <path d="M3 10h18l-1.5-5h-15z" />
      <path d="M4.5 10v9h15v-9" />
      <path d="M10 19v-5h4v5" />
    </>
  ),
  ayarlar: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  olumlu: <path d="M7 11v9H4v-9zm0 0 4-7.5a2 2 0 0 1 2 2V9h5.4a2 2 0 0 1 2 2.4l-1.3 6.9a2 2 0 0 1-2 1.7H7" />,
  kazanilan: (
    <>
      <circle cx="12" cy="5.2" r="2.4" />
      <path d="M11 7.5 10 13h4l-1-5.5M5 13h14v4H5zM5 20.5h14" />
    </>
  ),
  muhasebe: <path d="M6 3h12v18l-2-1.6-2 1.6-2-1.6-2 1.6-2-1.6L6 21zM9 7.5h6M9 11.5h6M9 15.5h3" />,
  gonder: <path d="M21 3 10.5 13.5M21 3l-6.4 18-4.1-7.5L3 9.4z" />,
  eposta: <path d="M3 5.5h18v13H3zM3.5 6l8.5 7 8.5-7" />,
  whatsapp: (
    <>
      <path d="M12 3a9 9 0 0 0-7.8 13.4L3 21l4.7-1.2A9 9 0 1 0 12 3z" />
      <path d="M9.4 7.8 8.3 8.9c0 3.8 3 6.8 6.8 6.8l1.1-1.1-2.1-1.5-1.1.8a5 5 0 0 1-2.8-2.8l.8-1.1z" />
    </>
  ),
  telefon: <path d="M6.4 3.5h3l1.5 4-2 1.6a11 11 0 0 0 6 6l1.6-2 4 1.5v3a2 2 0 0 1-2.2 2A16.4 16.4 0 0 1 4.4 5.7a2 2 0 0 1 2-2.2z" />,
  konum: (
    <>
      <path d="M12 21s-6.8-6.2-6.8-11.2a6.8 6.8 0 0 1 13.6 0C18.8 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
  web: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c5 5 5 12 0 17-5-5-5-12 0-17z" />
    </>
  ),
  sosyal: <path d="M4 5h16v11h-8l-4 4v-4H4z" />,
  liste: <path d="M4 6h16M4 12h16M4 18h10" />,
  takvim: <path d="M4 5.5h16V20H4zM4 10h16M8.5 3v4M15.5 3v4" />,
  arti: <path d="M12 5v14M5 12h14" />,
  kapat: <path d="m6 6 12 12M18 6 6 18" />,
  sol: <path d="m15 5-7 7 7 7" />,
  sag: <path d="m9 5 7 7-7 7" />,
  indir: <path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14" />,
  duzenle: <path d="M4 20h4L19.5 8.5l-4-4L4 16zM13 7l4 4" />,
  tekrar: <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7" />,
};

export function Simge({ ad, kucuk = false }) {
  return (
    <svg class={kucuk ? 'simge simge--kucuk' : 'simge'} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      {SIMGELER[ad]}
    </svg>
  );
}

/** Sayfayı yeniden yükler (testlerde yerine sahtesi konur). */
export const sayfa = { yenile: () => window.location.reload() };

/** Telefona kurulu uygulamada tarayıcının yenile düğmesi yoktur; yenilemek gereken hatalarda bu düğme çıkar. */
export function YenileDugmesi() {
  return (
    <button type="button" class="dugme dugme--ince" onClick={() => sayfa.yenile()}>
      Uygulamayı yenile
    </button>
  );
}

const UYGULAMA_ADI = 'İşletme Radarı';

/** Sekmenin adı; PDF'e yazdırınca dosya adı da bu olur. yalin: uygulamanın adı eklenmez (müşteriye giden PDF). */
export function useSayfaAdi(ad, yalin = false) {
  useEffect(() => {
    if (!ad) return undefined;
    document.title = yalin ? ad : `${ad} – ${UYGULAMA_ADI}`;
    return () => {
      document.title = UYGULAMA_ADI;
    };
  }, [ad, yalin]);
}

/** Yeni sekmede açar; tarayıcı pencereyi engellerse false döner (engellenince kişiye dokunacağı bir link gösterilir). */
export function yeniSekme(adres) {
  const p = window.open(adres, '_blank');
  if (!p) return false;
  try {
    p.opener = null;
  } catch {
    /* sayfa çoktan başka siteye geçmiş */
  }
  return true;
}

/** Bugünün günü (YYYY-AA-GG). Uygulama gece açık kalırsa gün dönünce kendiliğinden yenilenir. */
export function useBugun() {
  const [bugun, setBugun] = useState(() => gunYaz());
  useEffect(() => {
    const bak = () => setBugun(gunYaz());
    const z = setInterval(bak, 60_000);
    document.addEventListener('visibilitychange', bak);
    return () => {
      clearInterval(z);
      document.removeEventListener('visibilitychange', bak);
    };
  }, []);
  return bugun;
}

/** Ekran başlığı: rota değişince odak buraya taşınır (ekran okuyucu yeni ekranı duyurur). dosyaAdi: ekran PDF'e
 *  yazdırılıyorsa dosyanın adı. */
export function EkranBasligi({ children, dosyaAdi = '', ...ek }) {
  useSayfaAdi(dosyaAdi || (typeof children === 'string' ? children : ''), Boolean(dosyaAdi));
  return (
    <h1 class="ekran-basligi" tabIndex={-1} {...ek}>
      {children}
    </h1>
  );
}
