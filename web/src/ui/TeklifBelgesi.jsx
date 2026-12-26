// Müşteriye giden teklif belgesi: radar/sablonlar/teklif.html.j2 ile aynı bölümler, aynı sıra, aynı metinler
// (test/teklif-ekrani.test.jsx Python çıktısıyla karşılaştırır). Gönderirken eklenenler (liste fiyatı, özel not) yalnız
// doluysa görünür. Müşterinin açtığı sayfa da bunu kullanır: buraya sektör verisi gibi büyük dosyalar alınmaz.
import { Fragment } from 'preact';
import { useRef } from 'preact/hooks';
import { ilkKucuk } from '../lib/metin.js';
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

function DijitalDurum({ b, no }) {
  return (
    <>
      <Bolum no={no}>Mevcut Dijital Durumunuz</Bolum>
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
    </>
  );
}

const Eski = ({ metin }) => (metin ? <s class="tb-eski">{metin}</s> : null);

/** Gönderirken fiyat değişince yeni tutarın üstünden fosforlu kalem geçer; ilk açılışta hareket yok. */
function Tutar({ metin }) {
  const ilk = useRef(metin);
  return (
    <span key={metin} class={metin === ilk.current ? undefined : 'tb-degisti'}>
      {metin}
    </span>
  );
}

/** Yazdırılan belge. b: teklifBaglami() çıktısı. onizleme: ekranın kendi başlığı var, belgeninki bir alt düzeydir. */
export function TeklifBelgesi({ b, onizleme = false }) {
  const { ajans, teklif, sektor: s, roi } = b;
  let sira = 0;
  const no = () => ++sira; // koşullu bölümler numarayı kaydırmaz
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

      <h1 tabIndex={-1} aria-level={onizleme ? 2 : undefined}>
        {b.firma} için {s.ad} odaklı dijital büyüme önerisi
      </h1>
      <p class="tb-giris">
        Sayın {b.firma} yetkilisi,
        <br />
        {b.eksik ? null : `${b.bolge} bölgesindeki işletmenizin dijital görünürlüğünü inceledik. `}
        {s.giris ?? ''} Aşağıda işletmenize özel {b.eksik ? '' : 'tespitlerimizi, '}önerdiğimiz çözümleri ve paket
        seçeneklerini bulabilirsiniz.
      </p>

      {b.eksik ? null : <DijitalDurum b={b} no={no()} />}

      <Bolum no={no()}>{s.ad} Sektöründe Sık Görülen Sorunlar</Bolum>
      <ul class="tb-liste">
        {(s.sorunlar || []).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={no()}>Size Özel Çözüm Önerilerimiz</Bolum>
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

      <Bolum no={no()}>Paket Seçenekleri</Bolum>
      <div class="tb-paketler">
        {b.paketler.map((p) => (
          <div class={`tb-paket${p.onerilen ? ' tb-paket--onerilen' : ''}`} key={p.id}>
            {p.onerilen ? <span class="tb-rozet">ÖNERİLEN</span> : null}
            <h3>{p.ad}</h3>
            <div class="tb-fiyat">
              <Eski metin={p.liste_kurulum} />
              <Tutar metin={p.kurulum_metin} /> <small>kurulum</small>
            </div>
            <div class="tb-aylik">
              <Eski metin={p.liste_aylik} />+ <Tutar metin={p.aylik_metin} /> / ay
            </div>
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
      {b.ozelNot ? <p class="tb-ozel">{b.ozelNot}</p> : null}

      {roi ? (
        <>
          <Bolum no={no()}>Yatırımın Geri Dönüşü (örnek hesap)</Bolum>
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

      <Bolum no={no()}>Çalışma Süreci</Bolum>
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

      <Bolum no={no()}>Başarıyı Nasıl Ölçeceğiz?</Bolum>
      <ul class="tb-liste">
        {(s.basari_olcutleri || []).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={no()}>Neden Biz?</Bolum>
      <ul class="tb-liste">
        {b.nedenBiz.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <Bolum no={no()}>Ticari Koşullar</Bolum>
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
