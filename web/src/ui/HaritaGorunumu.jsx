// Harita sekmesi: Leaflet yalnız bu sekme açılınca yüklenir. Noktalar canvas ile çizilir:
// sitesi yok kırmızı, sitesi var mavi, sıcak (70+) büyük. Altlık OpenStreetMap (atıflı).
import { useEffect, useRef, useState } from 'preact/hooks';
import { sayi } from '../lib/bicim.js';
import { guzelAd } from '../lib/metin.js';
import { sektor } from '../lib/sektor.js';
import { oncelik } from '../lib/skor.js';
import { telLinki } from '../lib/telefon.js';
import { ONCELIK_ADI, ulasim, yolTarifiLinki } from './IsletmeKarti.jsx';
import { teklifAdresi } from './islemler.js';

// Telefonda akıcı kalsın diye en yüksek puanlı bu kadar nokta çizilir (kayıtlar puana göre sıralı gelir).
export const EN_FAZLA_NOKTA = 3000;
const RENK = { yok: '#bf2a2a', var: '#2f6fc4' };

function baglanti(href, metin, yeniSekme = true) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = metin;
  a.className = 'dugme dugme--ince';
  if (yeniSekme) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}

// Açılır pencere DOM ile kurulur: veri metni HTML olarak yorumlanmaz.
function acilirPencere(k, ayar) {
  const kutu = document.createElement('div');
  kutu.className = 'harita-pencere';
  const ad = document.createElement('strong');
  ad.textContent = guzelAd(k.ad);
  const bilgi = document.createElement('p');
  bilgi.textContent = `${sektor(k.s).ad}. Puan ${k.p}, ${ONCELIK_ADI[oncelik(k.p)].toLocaleLowerCase('tr')}. ${k.w ? 'Sitesi var' : 'Sitesi yok'}.`;
  const eylem = document.createElement('div');
  eylem.className = 'harita-eylem';
  const u = ulasim(k, ayar);
  if (u.whatsapp) eylem.append(baglanti(u.whatsapp, 'WhatsApp'));
  if (u.ara) eylem.append(baglanti(telLinki(u.ara), 'Ara', false));
  eylem.append(baglanti(teklifAdresi(k.id), 'Teklif gönder', false));
  eylem.append(baglanti(yolTarifiLinki(k), 'Yol tarifi'));
  kutu.append(ad, bilgi, eylem);
  return kutu;
}

export function HaritaGorunumu({ kayitlar, ayar }) {
  const kap = useRef(null);
  const [durum, setDurum] = useState('yukleniyor');
  const [deneme, setDeneme] = useState(0);

  useEffect(() => {
    let harita = null;
    let iptal = false;
    setDurum('yukleniyor');
    Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')])
      .then(([mod]) => {
        if (iptal || !kap.current) return;
        const L = mod.default ?? mod;
        harita = L.map(kap.current, { preferCanvas: true });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları',
        }).addTo(harita);
        const cizici = L.canvas({ padding: 0.5 });
        const sinir = [];
        for (const k of kayitlar.slice(0, EN_FAZLA_NOKTA)) {
          L.circleMarker([k.lat, k.lon], {
            renderer: cizici,
            radius: oncelik(k.p) === 'sicak' ? 8 : 5,
            color: '#ffffff',
            weight: 1,
            fillColor: k.w ? RENK.var : RENK.yok,
            fillOpacity: 0.9,
          })
            .bindPopup(() => acilirPencere(k, ayar), { maxWidth: 260 })
            .addTo(harita);
          sinir.push([k.lat, k.lon]);
        }
        if (sinir.length) harita.fitBounds(sinir, { padding: [24, 24], maxZoom: 17 });
        else harita.setView([39, 35], 6);
        setDurum('hazir');
      })
      .catch(() => {
        if (!iptal) setDurum('hata');
      });
    return () => {
      iptal = true;
      harita?.remove();
    };
  }, [kayitlar, ayar, deneme]);

  return (
    <div class="harita-kap">
      <p class="harita-aciklama">
        <span class="nokta nokta--yok" aria-hidden="true" /> Sitesi yok
        <span class="nokta nokta--var" aria-hidden="true" /> Sitesi var. Büyük nokta sıcak (70 ve üstü) işletme; noktaya dokununca
        düğmeler açılır.
      </p>
      {kayitlar.length > EN_FAZLA_NOKTA ? (
        <p class="soluk">Haritada puanı en yüksek {sayi(EN_FAZLA_NOKTA)} işletme gösteriliyor; tamamı listede.</p>
      ) : null}
      {durum === 'yukleniyor' ? <p role="status">Harita yükleniyor…</p> : null}
      {durum === 'hata' ? (
        <p class="uyari uyari--hata" role="alert">
          Harita yüklenemedi. İnternet bağlantınızı kontrol edin.{' '}
          <button type="button" class="dugme dugme--ince" onClick={() => setDeneme((n) => n + 1)}>
            Tekrar dene
          </button>
        </p>
      ) : null}
      <div class="harita" ref={kap} role="region" aria-label="İşletmeler haritası" />
    </div>
  );
}
