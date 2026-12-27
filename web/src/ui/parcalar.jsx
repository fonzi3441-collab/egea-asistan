// Ekranların ortak hareketli parçaları: kaşe, radar, alttan gelen pencere, kısa bildirimler.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Simge } from './ortak.jsx';

/** Kauçuk kaşe. bas: iş az önce oldu, kaşe kâğıda iner. Ekran okuyucu büyük harfli yazıyı değil, adın kendisini okur. */
export function Kase({ ad, alt = '', renk = 'yesil', kucuk = false, bas = false }) {
  return (
    <span class={['kase', `kase--${renk}`, kucuk && 'kase--kucuk', bas && 'kase--basiliyor'].filter(Boolean).join(' ')}>
      <span class="kase-ad" aria-hidden="true">
        {ad.toLocaleUpperCase('tr')}
      </span>
      <span class="gizli">{ad}</span>
      {alt ? <span class="kase-alt">{alt}</span> : null}
    </span>
  );
}

// Işın geçerken yanan noktalar: [yukarıdan saat yönüne açı, merkeze uzaklık %]
const NOKTALAR = [[78, 22], [118, 38], [165, 27], [212, 41], [248, 18], [296, 34], [338, 25]];

export function Radar({ doner = false }) {
  return (
    <div class={doner ? 'radar radar--donuyor' : 'radar'} aria-hidden="true">
      <svg viewBox="0 0 400 400" fill="none" stroke="currentColor" focusable="false">
        {[196, 147, 98, 49].map((r) => (
          <circle key={r} cx="200" cy="200" r={r} stroke-width="1.5" />
        ))}
        <path d="M200 4v392M4 200h392" stroke-width="1" stroke-dasharray="3 7" />
      </svg>
      <span class="radar-isin" />
      {doner
        ? NOKTALAR.map(([aci, uzaklik]) => {
            const r = (aci * Math.PI) / 180;
            // Işının ön kenarı 45 dereceden başlar; nokta, kenar üstünden geçtiği anda yanar.
            return (
              <span key={aci} class="radar-nokta"
                style={{ left: `${50 + uzaklik * Math.sin(r)}%`, top: `${50 - uzaklik * Math.cos(r)}%`, '--aci': (aci - 45 + 360) % 360 }} />
            );
          })
        : null}
    </div>
  );
}

/** Üstte açılan pencere: telefonda alttan gelir. Escape, dışına dokunma ve geri hareketi kapatır; kapanınca odak,
 *  pencereyi açan düğmeye döner. Açılınca odak başlığa, varsa data-ilk-odak işaretli kutuya gider. */
export function Pencere({ baslik, onKapat, children }) {
  const id = useId();
  const kutu = useRef(null);
  const basilan = useRef(null);
  const canli = useRef(true);

  useLayoutEffect(() => {
    const d = kutu.current;
    const onceki = document.activeElement;
    if (d.showModal) d.showModal();
    else d.setAttribute('open', '');
    (d.querySelector('[data-ilk-odak]') ?? d.querySelector('h2')).focus({ preventScroll: true });
    return () => {
      canli.current = false;
      d.close?.();
      if (onceki?.isConnected) onceki.focus({ preventScroll: true });
    };
  }, []);

  function kapat(e) {
    e?.preventDefault();
    if (canli.current) onKapat();
  }

  return (
    <dialog
      ref={kutu}
      class="pencere"
      aria-labelledby={id}
      onCancel={kapat}
      onClose={() => kapat()}
      onKeyDown={(e) => e.key === 'Escape' && kapat(e)}
      onPointerDown={(e) => {
        basilan.current = e.target;
      }}
      onClick={(e) => {
        // Yazı seçerken dışarıda bırakılan parmak pencereyi kapatmasın: basma da dışarıda başlamış olmalı.
        if (e.target === e.currentTarget && (basilan.current ?? e.target) === e.currentTarget) kapat();
      }}
    >
      <div class="pencere-ust">
        <h2 id={id} tabIndex={-1}>
          {baslik}
        </h2>
        <button type="button" class="dugme-simge" aria-label="Kapat" onClick={kapat}>
          <Simge ad="kapat" />
        </button>
      </div>
      <div class="pencere-ic">{children}</div>
    </dialog>
  );
}

/** Penceredeki formun sonu: düğmeler ve varsa hata. Uzun formda alta yapışık durur; düğmeye basınca çıkan hata, form
 *  başa kaydırılmış olsa da görünür. */
export function PencereAlti({ hata = '', children }) {
  return (
    <div class="pencere-alt">
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** Geri alınamayan işlerde ikinci dokunuş ister. */
export function OnayliDugme({ children, soru, onay, onOnay, class: sinif = 'dugme dugme--ince' }) {
  const [soruluyor, setSoruluyor] = useState(false);
  const evet = useRef(null);
  const ilk = useRef(null);
  const acildi = useRef(false);
  useLayoutEffect(() => {
    if (soruluyor) {
      acildi.current = true;
      evet.current.focus({ preventScroll: true });
    } else if (acildi.current) ilk.current.focus({ preventScroll: true });
  }, [soruluyor]);
  if (!soruluyor) {
    return (
      <button type="button" class={sinif} ref={ilk} onClick={() => setSoruluyor(true)}>
        {children}
      </button>
    );
  }
  return (
    <span class="onay-sorusu" role="group" aria-label={soru}>
      <span>{soru}</span>
      <button
        type="button"
        class="dugme dugme--ince dugme--kirmizi"
        ref={evet}
        onClick={() => {
          setSoruluyor(false);
          onOnay();
        }}
      >
        {onay}
      </button>
      <button type="button" class="dugme dugme--ince" onClick={() => setSoruluyor(false)}>
        Vazgeç
      </button>
    </span>
  );
}

/** Uzun listenin başı; kalanı düğmeyle açılır ("Kalan 12 kaydı göster"). */
export function UzunListe({ ad, liste, kisa, ne, children, class: sinif }) {
  const [hepsi, setHepsi] = useState(false);
  const gorunen = hepsi || liste.length <= kisa + 1 ? liste : liste.slice(0, kisa);
  return (
    <>
      <ul class={sinif} aria-label={ad}>
        {gorunen.map(children)}
      </ul>
      {gorunen.length < liste.length ? (
        <button type="button" class="dugme-metin liste-devam" onClick={() => setHepsi(true)}>
          {`Kalan ${liste.length - gorunen.length} ${ne} göster`}
        </button>
      ) : null}
    </>
  );
}

const dinleyenler = new Set();
let sira = 0;

/** Ekranın altında kısa bildirim gösterir. eylem: {ad, calistir} ("Geri al"). Hata, kapatılana kadar durur. */
export function bildir(metin, { tur = 'tamam', eylem = null } = {}) {
  const b = { id: ++sira, metin, tur, eylem };
  for (const ekle of dinleyenler) ekle(b);
}

/** Yazma bağlantı gelince biter, ekran beklemez; olmazsa söylenir. Dönen söz: yazıldı mı. */
export function arkadaYaz(soz, olmazsa) {
  return Promise.resolve(soz).then(
    () => true,
    (h) => {
      bildir(`${olmazsa}: ${h?.message || h}`, { tur: 'hata' });
      return false;
    },
  );
}

function Bildirim({ b, kapat }) {
  useEffect(() => {
    if (b.tur === 'hata') return undefined;
    const z = setTimeout(kapat, b.eylem ? 8000 : 5000);
    return () => clearTimeout(z);
  }, []);
  return (
    <div class={`bildirim bildirim--${b.tur}`} role={b.tur === 'hata' ? 'alert' : undefined}>
      <span>{b.metin}</span>
      {b.eylem ? (
        <button
          type="button"
          class="dugme-metin"
          onClick={() => {
            kapat();
            b.eylem.calistir();
          }}
        >
          {b.eylem.ad}
        </button>
      ) : null}
      <button type="button" class="dugme-simge" aria-label="Bildirimi kapat" onClick={kapat}>
        <Simge ad="kapat" />
      </button>
    </div>
  );
}

export function Bildirimler() {
  const [liste, setListe] = useState([]);
  useLayoutEffect(() => {
    const ekle = (b) => setListe((l) => [...l, b].slice(-3));
    dinleyenler.add(ekle);
    return () => dinleyenler.delete(ekle);
  }, []);
  const ciz = (hata) =>
    liste.filter((b) => (b.tur === 'hata') === hata).map((b) => <Bildirim key={b.id} b={b} kapat={() => setListe((l) => l.filter((x) => x.id !== b.id))} />);
  return (
    <div class="bildirimler">
      {ciz(true)}
      <div role="status">{ciz(false)}</div>
    </div>
  );
}
