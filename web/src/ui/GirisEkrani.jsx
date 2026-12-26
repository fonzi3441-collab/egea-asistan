// Giriş, izin yok ve bağlantı hatası ekranları.
import { useState } from 'preact/hooks';
import { Tabela } from './ortak.jsx';
import { Radar } from './parcalar.jsx';

export function GirisEkrani({ oturum, depo }) {
  const [hata, setHata] = useState('');
  const [bekliyor, setBekliyor] = useState(false);

  async function giris() {
    setHata('');
    setBekliyor(true);
    try {
      await depo.girisYap();
    } catch (h) {
      setHata(`Google girişi tamamlanamadı: ${h.message}`);
    } finally {
      setBekliyor(false);
    }
  }

  async function cikis() {
    try {
      await depo.cikisYap();
    } catch (h) {
      setHata(h.message);
    }
  }

  const durum = oturum?.durum;
  const eposta = oturum?.kullanici?.eposta;

  return (
    <main class="giris">
      <Radar />
      <Tabela ad="İşletme Radarı" alt="Ajans saha aracı" />
      {durum === 'izinsiz' ? (
        <div class="giris-kutu">
          <h1>Bu hesabın erişim izni yok</h1>
          <p>
            <strong>{eposta}</strong> ile giriş yaptınız ama bu hesap ekipte değil. Uygulamanın sahibinden bu e-postayı Ayarlar &gt; Ekip
            bölümünden eklemesini isteyin, sonra yeniden girin.
          </p>
          <button type="button" class="dugme dugme--ana" onClick={cikis}>
            Çıkış yap
          </button>
        </div>
      ) : durum === 'hata' ? (
        <div class="giris-kutu">
          <h1>Bağlantı kurulamadı</h1>
          <p role="alert">{oturum.hata || 'Erişim bilgisi okunamadı.'}</p>
          <div class="satir">
            <button type="button" class="dugme dugme--ana" onClick={() => window.location.reload()}>
              Tekrar dene
            </button>
            <button type="button" class="dugme" onClick={cikis}>
              Çıkış yap
            </button>
          </div>
        </div>
      ) : (
        <div class="giris-kutu">
          <h1>Giriş yapın</h1>
          <p>Bölgenizdeki işletmeleri bulmak, takip etmek ve teklif hazırlamak için ekibinize eklenmiş Google hesabıyla girin.</p>
          <button type="button" class="dugme dugme--ana dugme--genis" onClick={giris} disabled={bekliyor}>
            Google ile giriş yap
          </button>
        </div>
      )}
      {oturum?.hata && durum !== 'hata' ? (
        <p class="uyari uyari--hata" role="alert">
          {oturum.hata}
        </p>
      ) : null}
      {hata ? (
        <p class="uyari uyari--hata" role="alert">
          {hata}
        </p>
      ) : null}
    </main>
  );
}
