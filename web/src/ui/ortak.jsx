// Ekranların ortak parçaları: sokak tabelası, Kopyala düğmesi, dosya indirme, menü simgeleri.
import { useEffect, useRef, useState } from 'preact/hooks';

/** Seçilen bölgeyi emaye sokak tabelası gibi gösterir. Ekran okuyucu büyük harfli metni değil, adın kendisini okur. */
export function Tabela({ ad, alt, kucuk = false }) {
  const metin = String(ad ?? '');
  return (
    <div class={kucuk ? 'tabela tabela--kucuk' : 'tabela'}>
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
};

export function Simge({ ad }) {
  return (
    <svg class="simge" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      {SIMGELER[ad]}
    </svg>
  );
}

/** Ekran başlığı: rota değişince odak buraya taşınır (ekran okuyucu yeni ekranı duyurur). */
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

export function EkranBasligi({ children, ...ek }) {
  return (
    <h1 class="ekran-basligi" tabIndex={-1} {...ek}>
      {children}
    </h1>
  );
}
