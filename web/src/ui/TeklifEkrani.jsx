// İşletmeye özel teklif sayfası: radar/sablonlar/teklif.html.j2 ile aynı bölümler, aynı sıra, aynı metinler
// (test/teklif-ekrani.test.jsx Python çıktısıyla karşılaştırır). Taslak açılır; "Numara al ve kaydet" yıl bazlı
// numarayı alır, teklif özetini ekibe kaydeder ve işletmenin takip durumunu "Teklif verildi" yapar.
import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { ajansAyarliMi } from '../lib/ayarlar.js';
import { ilkKucuk } from '../lib/metin.js';
import { teklifBaglami, teklifOzeti } from '../lib/teklif.js';
import { durumAdi } from '../lib/takip.js';
import { kayitOzeti } from './SonucEkrani.jsx';
import './teklif.css';

const Bolum = ({ no, children }) => (
  <h2>
    <span class="tb-no">{no}</span>
    {children}
  </h2>
);

function WebSitesiSatiri({ b }) {
  if (b.webVar) {
    return (
      <>
        <span class={b.siteDurumu.endsWith('açılıyor') ? 'tb-var' : 'tb-uyari'}>{b.siteDurumu}</span> – {b.webAlan}
        {b.sorunlar.length ? (
          <ul class="tb-liste">
            {b.sorunlar.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        ) : null}
      </>
    );
  }
  if (b.eskiSite) {
    return (
      <>
        <span class="tb-yok">Yok</span> – Google'ın ücretsiz işletme sitesi (business.site) hizmeti kapandığı için eski
        adresiniz artık açılmıyor.
      </>
    );
  }
  return (
    <>
      <span class="tb-yok">Yok</span> – Google'da sizi arayan müşteri işletmenize ait bir web sitesi bulamıyor.
    </>
  );
}

/** Yazdırılan belge. b: teklifBaglami() çıktısı. */
export function TeklifBelgesi({ b }) {
  const { ajans, teklif, sektor: s, roi } = b;
  const no = (n) => (roi ? n + 1 : n); // örnek kazanç bölümü varsa sonraki bölümler bir kayar
  return (
    <article class="teklif-belge">
      <header class="tb-ust">
        <div class="tb-ajans">
          {ajans.ad}
          <small>{ajans.slogan}</small>
        </div>
        <div class="tb-belge">
          <b>DİJİTAL ÇÖZÜM TEKLİFİ</b>
          Teklif No: {teklif.no}
          <br />
          Tarih: {teklif.tarih}
          <br />
          Geçerlilik: {teklif.gecerlilik} tarihine kadar
        </div>
      </header>

      <h1 tabIndex={-1}>
        {b.firma} için {s.ad} odaklı dijital büyüme önerisi
      </h1>
      <p class="tb-giris">
        Sayın {b.firma} yetkilisi,
        <br />
        {b.bolge} bölgesindeki işletmenizin dijital görünürlüğünü inceledik. {s.giris ?? ''}{' '}
        Aşağıda işletmenize özel tespitlerimizi, önerdiğimiz çözümleri ve paket seçeneklerini bulabilirsiniz.
      </p>

      <Bolum no={1}>Mevcut Dijital Durumunuz</Bolum>
      <table class="tb-durum">
        <tbody>
          <tr>
            <td>Web sitesi</td>
            <td>
              <WebSitesiSatiri b={b} />
            </td>
          </tr>
          <tr>
            <td>Sosyal medya</td>
            <td>
              {b.sosyal.length ? (
                b.sosyal.map((ad, i) => (
                  <Fragment key={ad}>
                    {i ? ' · ' : null}
                    <span class="tb-var">✓ {ad}</span>
                  </Fragment>
                ))
              ) : (
                <span class="tb-yok">Tespit edilemedi</span>
              )}
            </td>
          </tr>
          <tr>
            <td>Online satış / rezervasyon</td>
            <td>
              {b.platformlar.length ? (
                `${b.platformlar.join(', ')} üzerinden (komisyonlu platform)`
              ) : (
                <span class="tb-yok">Kendi online sipariş / randevu sisteminiz yok</span>
              )}
            </td>
          </tr>
          <tr>
            <td>Google değerlendirmeleri</td>
            <td>Kontrol edilecek – yorum sayısını artırmak sıralamayı doğrudan yükseltir</td>
          </tr>
          <tr>
            <td>Müşterinin size ulaşması</td>
            <td>
              {b.mobil
                ? 'WhatsApp hattınız var; otomatik yanıt ve katalogla daha verimli kullanılabilir.'
                : 'Telefon odaklı; mesai dışında gelen talepler kaçıyor olabilir.'}
            </td>
          </tr>
        </tbody>
      </table>

      <Bolum no={2}>{s.ad} Sektöründe Sık Görülen Sorunlar</Bolum>
      <ul class="tb-liste">
        {(s.sorunlar || []).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={3}>Size Özel Çözüm Önerilerimiz</Bolum>
      {b.cozumler.map((c, i) => (
        <div class="tb-cozum" key={c.id}>
          <h3>
            {i + 1}. {c.ad}
          </h3>
          <p>{c.aciklama}</p>
          <p class="tb-fayda">
            <b>Size faydası:</b> {c.fayda}
          </p>
        </div>
      ))}

      <Bolum no={4}>Paket Seçenekleri</Bolum>
      <div class="tb-paketler">
        {b.paketler.map((p) => (
          <div class={`tb-paket${p.onerilen ? ' tb-paket--onerilen' : ''}`} key={p.id}>
            {p.onerilen ? <span class="tb-rozet">ÖNERİLEN</span> : null}
            <h3>{p.ad}</h3>
            <div class="tb-fiyat">
              {p.kurulum_metin} <small>kurulum</small>
            </div>
            <div class="tb-aylik">+ {p.aylik_metin} / ay</div>
            <ul>
              {p.icerik.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            {p.teslim_gun ? <div class="tb-teslim">Teslim: {p.teslim_gun} iş günü</div> : null}
          </div>
        ))}
      </div>
      <p class="tb-not">
        Fiyatlara {teklif.kdvDahil ? 'KDV dahildir' : `KDV (%${teklif.kdvOrani}) dahil değildir`}. Alan adı ve barındırma
        ilk yıl pakete dahildir; ücretli üçüncü taraf hizmetler (SMS, ödeme altyapısı vb.) kullanım oranında ayrıca
        faturalandırılır.
      </p>

      {roi ? (
        <>
          <Bolum no={5}>Yatırımın Geri Dönüşü (örnek hesap)</Bolum>
          <div class="tb-roi">
            <b>{roi.hesap}</b> ≈ aylık <b>{roi.kazanc_metin}</b> ek gelir (hedef: {ilkKucuk(roi.aciklama)}).
            {roi.ay ? (
              <>
                {' '}
                Bu varsayımla <b>{b.onerilen.ad}</b> paket yaklaşık <b>{roi.ay} ayda</b> kendini amorti eder.
              </>
            ) : null}
            <div class="tb-not">Bu hesap sektör ortalamalarına dayanan bir örnektir; gerçek sonuç işletmenize göre değişir.</div>
          </div>
        </>
      ) : null}

      <Bolum no={no(5)}>Çalışma Süreci</Bolum>
      <div class="tb-adimlar">
        <div class="tb-adim">
          <b>1. Tanışma</b>15 dakikalık görüşmede ihtiyaçlarınızı ve hedeflerinizi netleştiriyoruz.
        </div>
        <div class="tb-adim">
          <b>2. Tasarım</b>İşletmenize özel taslağı hazırlayıp onayınıza sunuyoruz.
        </div>
        <div class="tb-adim">
          <b>3. Kurulum</b>Site, sistemler ve hesaplar kurulur; içerikler yerleştirilir.
        </div>
        <div class="tb-adim">
          <b>4. Teslim &amp; Eğitim</b>Kullanımı birlikte öğreniyoruz; destek devam ediyor.
        </div>
      </div>

      <Bolum no={no(6)}>Başarıyı Nasıl Ölçeceğiz?</Bolum>
      <ul class="tb-liste">
        {(s.basari_olcutleri || []).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={no(7)}>Neden Biz?</Bolum>
      <ul class="tb-liste">
        {b.nedenBiz.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={no(8)}>Ticari Koşullar</Bolum>
      <div class="tb-kosullar">
        <p>{teklif.odeme}</p>
        <p>Bu teklif {teklif.gecerlilik} tarihine kadar geçerlidir. Onayınızla birlikte çalışma takvimi paylaşılır.</p>
      </div>

      <div class="tb-imza">
        <div>
          Teklifi veren
          <br />
          <b>{ajans.yetkili}</b>
          <br />
          {ajans.unvan}
        </div>
        <div>
          Müşteri onayı (Ad Soyad / Tarih / İmza)
          <br />
          <b>{b.firma}</b>
        </div>
      </div>

      <footer class="tb-alt">
        <span>
          <b>{ajans.ad}</b>
          {ajans.adres ? ` · ${ajans.adres}` : null}
        </span>
        <span>
          {ajans.telefon ? `☎ ${ajans.telefon}` : null}
          {ajans.e_posta ? ` · ✉ ${ajans.e_posta}` : null}
          {ajans.web ? ` · ${ajans.web}` : null}
        </span>
      </footer>
    </article>
  );
}

const hataMetni = (e) => e?.message || String(e);

/** kayitliTeklif: bu oturumda bu işletmeye alınmış numara {no, tarih (ISO)}; onKaydedildi(id, {no, tarih}). */
export function TeklifEkrani({ kayit, ayar, depo, takip, kayitliTeklif = null, onKaydedildi = () => {} }) {
  const [kayitli, setKayitli] = useState(kayitliTeklif);
  const [aliniyor, setAliniyor] = useState(false);
  const [hata, setHata] = useState('');
  const kazanildi = takip?.durum === 'kazanildi';

  const b = useMemo(
    () => teklifBaglami(kayit, ayar, kayitli ? { no: kayitli.no, tarih: new Date(kayitli.tarih) } : { no: 'Taslak' }),
    [kayit, ayar, kayitli],
  );

  async function numaraAl() {
    setHata('');
    setAliniyor(true);
    let no;
    try {
      no = await depo.teklifNumarasiAl();
    } catch (e) {
      setHata(`Teklif numarası alınamadı: internet bağlantınızı kontrol edip tekrar deneyin. (${hataMetni(e)})`);
      setAliniyor(false);
      return;
    }
    const tarih = new Date();
    const t = { no, tarih: tarih.toISOString() };
    setKayitli(t);
    setAliniyor(false);
    onKaydedildi(kayit.id, t);
    // Yazılar beklenmez (çevrimdışıyken bağlantı gelince biter); hata olursa söylenir, numara ekranda kalır.
    Promise.resolve(depo.teklifKaydet(teklifOzeti(kayit, teklifBaglami(kayit, ayar, { no, tarih })))).catch((e) =>
      setHata(`Teklif kaydedilemedi (${no}): ${hataMetni(e)}`),
    );
    if (!kazanildi) {
      Promise.resolve(depo.takipKaydet(kayit.id, { durum: 'teklif', not: takip?.not ?? '' }, kayitOzeti(kayit))).catch((e) =>
        setHata(`Takip durumu güncellenemedi: ${hataMetni(e)}`),
      );
    }
  }

  return (
    <section class="teklif">
      <div class="teklif-araclari">
        <p class="teklif-geri">
          <a href="#/sonuc">Sonuca dön</a>
        </p>
        {!ajansAyarliMi(ayar) ? (
          <p class="uyari">
            Ajans bilgilerinizi girin: teklifte şimdilik "[Ajansınızın Adı]" yazıyor. <a href="#/ayarlar">Ayarlar</a>
          </p>
        ) : null}
        <div class="teklif-dugmeler">
          {kayitli ? null : (
            <button type="button" class="dugme dugme--ana" onClick={numaraAl} disabled={aliniyor}>
              {aliniyor ? 'Numara alınıyor…' : 'Numara al ve kaydet'}
            </button>
          )}
          <button type="button" class={kayitli ? 'dugme dugme--ana' : 'dugme'} onClick={() => window.print()}>
            Yazdır / PDF
          </button>
        </div>
        <p class="teklif-durum" role="status">
          {kayitli
            ? `${kayitli.no} numarasıyla kaydedildi. ${kazanildi ? `Takip durumu: ${durumAdi('kazanildi')} (değişmedi).` : `Takip durumu: ${durumAdi('teklif')}.`}`
            : 'Taslak: numara alınınca teklif ekibe kaydedilir ve işletmenin takip durumu "Teklif verildi" olur.'}
        </p>
        {hata ? (
          <p class="uyari uyari--hata" role="alert">
            {hata}
          </p>
        ) : null}
      </div>
      <TeklifBelgesi b={b} />
    </section>
  );
}
