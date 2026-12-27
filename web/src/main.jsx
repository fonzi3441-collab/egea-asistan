import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-ext-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-ext-600.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-ext-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-ext-700.css';
import './stil/temel.css';
import './stil/ekranlar.css';
import './stil/kazanilan.css';
import './stil/muhasebe.css';
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { depoOlustur } from './depo/index.js';
import { veriKaynagi } from './lib/veri.js';
import { GuncellemeBildirimi } from './ui/GuncellemeBildirimi.jsx';
import { Tabela } from './ui/ortak.jsx';
import { Uygulama } from './ui/Uygulama.jsx';

const kok = document.getElementById('app');

function BaslatmaHatasi({ hata }) {
  const yapilandirmaYok = hata?.message === 'firebase-yapilandirma-yok';
  return (
    <main class="giris">
      <Tabela ad="İşletme Radarı" alt="Açılamadı" />
      <div class="giris-kutu">
        <h1>Uygulama başlatılamadı</h1>
        {yapilandirmaYok ? (
          <p>
            Firebase yapılandırması okunamadı. İnternet bağlantınızı kontrol edin; uygulama Firebase Hosting adresinden (…web.app)
            açılmalıdır. Bilgisayarda denemek için yerel modu kullanın: <code>VITE_YEREL=1 npm run dev</code>
          </p>
        ) : (
          <p>{hata?.message || String(hata)}</p>
        )}
        <button type="button" class="dugme dugme--ana" onClick={() => window.location.reload()}>
          Yeniden dene
        </button>
      </div>
    </main>
  );
}

render(
  <main class="acilis" aria-busy="true">
    <Tabela ad="İşletme Radarı" alt="Açılıyor…" />
  </main>,
  kok,
);

depoOlustur()
  .then((depo) => render(<Uygulama depo={depo} kaynak={veriKaynagi('/veri')} />, kok))
  .catch((hata) => render(<BaslatmaHatasi hata={hata} />, kok));

// Service worker (telefona kurulabilir uygulama): yeni sürüm hazır olunca alttaki şerit "Yenile" der.
render(
  <GuncellemeBildirimi kaydol={(bildir) => registerSW({ immediate: true, onNeedRefresh: bildir })} />,
  document.getElementById('guncelleme'),
);
