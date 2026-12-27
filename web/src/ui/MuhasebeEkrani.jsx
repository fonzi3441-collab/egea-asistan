// Muhasebe: yazarkasa (son altı ay ve ay seçimi), yuvasından çıkan ayın fişi ve gelir-gider defteri. Müşteri kartında
// alınan ödemeler de buradadır; ikisi aynı kayıttır.
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { ajansAyarliMi } from '../lib/ayarlar.js';
import { ayAdi, ayAnahtari, ayKaydir, ayKisa, gunMetni, vadeMetni } from '../lib/gun.js';
import { ilkBuyuk } from '../lib/metin.js';
import {
  ayinHareketleri, ayOzeti, grafikSonu, hareketDurumu, hareketleriSuz, kategoriAdi, sonAylar, yontemAdi,
} from '../lib/muhasebe.js';
import { muhasebeDosyaAdi, muhasebeDosyasi } from '../lib/muhasebeExcel.js';
import { hareketMusterisi, musteriListesi } from '../lib/musteri.js';
import { kurusMetni } from '../lib/para.js';
import { AylikGrafik, AylikTablo } from './AylikGrafik.jsx';
import { useHatirlanan } from './hafiza.jsx';
import { HareketPenceresi } from './HareketPenceresi.jsx';
import { kaseliListe, OdemePenceresi, useKase } from './Odemeler.jsx';
import { dosyaIndir, EkranBasligi, Simge } from './ortak.jsx';
import { bildir, Kase, UzunListe } from './parcalar.jsx';

const TURLER = [['', 'Hepsi'], ['gelir', 'Gelir'], ['gider', 'Gider']];
const KISA_DEFTER = 50;
const YENI_SURESI = 2400; // yeni yazılan satır bu kadar parlar

function Yazarkasa({ aylar, ay, buAy, onAy }) {
  const [tablo, setTablo] = useState(false);
  return (
    <div class={tablo ? 'yazarkasa yazarkasa--tablo' : 'yazarkasa'}>
      <div class="kasa-ust">
        <button type="button" class="dugme-simge" aria-label="Önceki ay" onClick={() => onAy(ayKaydir(ay, -1))}>
          <Simge ad="sol" />
        </button>
        <h2 aria-live="polite">{ayAdi(ay)}</h2>
        <button type="button" class="dugme-simge" aria-label="Sonraki ay" onClick={() => onAy(ayKaydir(ay, 1))}>
          <Simge ad="sag" />
        </button>
      </div>
      <div class="kasa-bilgi">
        <p class="gosterge">
          <span class="gosterge-gelir">Gelir</span>
          <span class="gosterge-gider">Gider</span>
        </p>
        {ay === buAy ? null : (
          <button type="button" class="dugme-metin" onClick={() => onAy(buAy)}>
            Bu aya dön
          </button>
        )}
      </div>
      {tablo ? <AylikTablo aylar={aylar} ay={ay} /> : null}
      <div class="kasa-tuslar">
        <button type="button" class="tus tus--islev" onClick={() => setTablo(!tablo)}>
          {tablo ? 'Grafik' : 'Tablo'}
        </button>
        <AylikGrafik aylar={aylar} ay={ay} onAy={onAy} sutunlu={!tablo} />
      </div>
    </div>
  );
}

function Satirlar({ satirlar }) {
  const dolu = satirlar.filter(Boolean);
  if (!dolu.length) return null;
  return (
    <dl>
      {dolu.map(([ad, kurus, sinif]) => (
        <div key={ad} class={sinif}>
          <dt>{ad}</dt>
          <dd class="tutar">{kurusMetni(kurus)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ayın fişi: seçilen ay değişince yazarkasanın yuvasından yeniden basılır. */
function Fis({ ay, o, ajans }) {
  const { hesaplanan, indirilecek, fark } = o.kdv;
  return (
    <section class="fis" aria-label={`${ayAdi(ay)} özeti`}>
      <div class="fis-kagit" key={ay}>
        <p class="fis-baslik">
          <b>{ajans}</b>
          <span>{ayAdi(ay)}</span>
        </p>
        <Satirlar satirlar={[['Tahsil edilen', o.tahsil], ['Gider', o.gider], ['Net', o.net, o.net < 0 ? 'fis-net fis-net--eksi' : 'fis-net']]} />
        <Satirlar satirlar={[
          o.beklenen && ['Alınacak', o.beklenen],
          o.geciken && ['Geciken', o.geciken, 'fis-geciken'],
          o.giderBekleyen && ['Ödenecek gider', o.giderBekleyen],
        ]} />
        {hesaplanan || indirilecek ? (
          <Satirlar satirlar={[
            ['Hesaplanan KDV', hesaplanan],
            ['İndirilecek KDV', indirilecek],
            [fark < 0 ? 'Devreden KDV' : 'Ödenecek KDV', Math.abs(fark), 'fis-kdv'],
          ]} />
        ) : null}
        <p class="fis-son">Bilgi fişidir, mali değeri yoktur.</p>
      </div>
    </section>
  );
}

/** Defterin bir satırı. ad: müşterinin adı (yoksa ''). bas: az önce ödendi, kaşesi basılıyor. */
function Kayit({ h, ad, bugun, bas, yeni, onAc, onOde }) {
  const altKimligi = useId();
  const durum = hareketDurumu(h, bugun);
  const odendi = durum === 'odendi';
  const gun = odendi ? h.odemeTarihi : h.vade;
  const kategori = kategoriAdi(h.kategori);
  const ne = ad ? h.aciklama || kategori : h.aciklama ? kategori : '';
  const alt = [ne, odendi && yontemAdi(h.yontem)].filter(Boolean).join(', ');
  return (
    <li class={['kayit', `kayit--${h.tur}`, bas && 'kayit--basiliyor', yeni && 'kayit--yeni'].filter(Boolean).join(' ')}>
      <time class={odendi ? 'kayit-gun' : `kayit-gun kayit-gun--${durum}`} dateTime={gun} title={gunMetni(gun)}>
        <b>{Number(gun.slice(8))}</b> <span>{ayKisa(gun)}</span>
      </time>
      <div class="kayit-ne">
        <button type="button" aria-describedby={altKimligi} onClick={() => onAc(h)}>
          {ad || h.aciklama || kategori}
        </button>
        <p id={altKimligi}>{alt}</p>
      </div>
      {odendi && !bas ? null : (
        <div class="kayit-eylem">
          {bas ? (
            <Kase ad="Ödendi" kucuk bas />
          ) : (
            <>
              <span class={`durum durum--${durum}`}>{vadeMetni(h.vade, bugun)}</span>
              <button type="button" class="dugme dugme--ince" aria-describedby={altKimligi} onClick={() => onOde(h)}>
                {h.tur === 'gelir' ? 'Ödeme alındı' : 'Ödendi'}
              </button>
            </>
          )}
        </div>
      )}
      <p class="kayit-tutar tutar">
        <span class="gizli">{h.tur === 'gelir' ? 'Gelir ' : 'Gider '}</span>
        <span class="kayit-isaret" aria-hidden="true">
          {h.tur === 'gelir' ? '+' : '-'}
        </span>
        {kurusMetni(h.tutar)}
      </p>
    </li>
  );
}

/** "Gelir 3.000 TL, gider 1.860 TL"; adlar: {gelir, gider}. */
function toplamMetni(liste, adlar) {
  const topla = (tur) => liste.reduce((n, h) => n + (h.tur === tur ? h.tutar : 0), 0);
  return ilkBuyuk(['gelir', 'gider'].filter(topla).map((tur) => `${adlar[tur]} ${kurusMetni(topla(tur))}`).join(', '));
}

/** Muhasebenin Excel dosyasını üretip indirir (ExcelJS ilk kullanımda yüklenir). */
async function varsayilanExcelIndir(veri) {
  dosyaIndir(await muhasebeDosyasi(veri), muhasebeDosyaAdi(veri.ay));
}

function ExcelDugmesi({ veri, excelIndir }) {
  const [durum, setDurum] = useState({ calisiyor: false, hata: '' });
  const canli = useRef(true);
  useEffect(
    () => () => {
      canli.current = false;
    },
    [],
  );
  async function indir() {
    setDurum({ calisiyor: true, hata: '' });
    let hata = '';
    try {
      await excelIndir(veri);
      bildir('Excel indirildi.');
    } catch (e) {
      hata = `Excel oluşturulamadı: ${e?.message || e}`;
    }
    if (canli.current) setDurum({ calisiyor: false, hata });
  }
  return (
    <>
      <button type="button" class="dugme dugme--ince" onClick={indir} disabled={durum.calisiyor}>
        <Simge ad="indir" kucuk />
        {durum.calisiyor ? 'Hazırlanıyor…' : 'Excel indir'}
      </button>
      {durum.hata ? (
        <p class="uyari uyari--hata" role="alert">
          {durum.hata}
        </p>
      ) : null}
    </>
  );
}

export function MuhasebeEkrani({ hareketler, musteriler, takipler, ayar, depo, bugun, excelIndir = varsayilanExcelIndir }) {
  // ay: '' = bu ay. Müşteri kartına gidip dönünce bakılan ay ve süzgeç durur.
  const [gorunum, setGorunum] = useHatirlanan('muhasebe', { ay: '', tur: '', ara: '' });
  const degistir = (deger) => setGorunum((g) => ({ ...g, ...deger }));
  const id = useId();
  const [form, setForm] = useState(null); // açık kayıt penceresi: {tur, hareket}
  const [odenen, setOdenen] = useState(null); // ödeme penceresi açık kayıt
  const [basilan, alindi] = useKase();
  const [yeni, setYeni] = useState('');
  useEffect(() => {
    if (!yeni) return undefined;
    const z = setTimeout(() => setYeni(''), YENI_SURESI);
    return () => clearTimeout(z);
  }, [yeni]);

  const buAy = ayAnahtari(bugun);
  const ay = gorunum.ay || buAy;
  const { tur, ara } = gorunum;
  const adi = (h) => hareketMusterisi(h, musteriler, takipler);
  const suz = (l) => hareketleriSuz(l, { tur, metin: ara, adi });
  const bekleyen = kaseliListe(hareketler, basilan, (l) => suz(ayinHareketleri(l, ay, bugun).bekleyen));
  const gerceklesen = suz(ayinHareketleri(hareketler, ay, bugun).gerceklesen).filter((h) => !bekleyen.includes(h));
  const ozet = useMemo(() => ayOzeti(hareketler, ay, bugun), [hareketler, ay, bugun]);
  const aylar = useMemo(() => sonAylar(hareketler, grafikSonu(ay, buAy)), [hareketler, ay, buAy]);
  const musteriSecenekleri = useMemo(
    () =>
      musteriListesi({ takipler, musteriler, hareketler, bugun })
        .map((x) => ({ id: x.id, ad: x.ozet.ad || x.id }))
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
    [takipler, musteriler, hareketler, bugun],
  );
  const aySec = (yeniAy) => degistir({ ay: yeniAy === buAy ? '' : yeniAy });
  const suzuluyor = Boolean(tur || ara.trim());

  /** Yazılan kayıt açık defterde görünmüyorsa süzgeç kalkar ya da hangi aya yazıldığı söylenir. */
  function yazildi(kayitlar, eski) {
    const [h] = kayitlar;
    const { bekleyen: b, gerceklesen: g } = ayinHareketleri([h], ay, bugun);
    const ne = `${kayitlar.length > 1 ? `${kayitlar.length} ay için ` : ''}${kurusMetni(h.tutar)} ${h.tur}`;
    setYeni(h.id);
    if (b.length || g.length) {
      if (!suz([h]).length) degistir({ tur: '', ara: '' });
      if (!eski) bildir(`${ne} eklendi.`);
      return;
    }
    const yazilanAy = ayAnahtari(h.durum === 'odendi' ? h.odemeTarihi : h.vade);
    const goster = () => degistir({ ay: yazilanAy === buAy ? '' : yazilanAy, tur: '', ara: '' });
    bildir(`${ne} ${ayAdi(yazilanAy)} defterine ${eski ? 'geçti' : 'eklendi'}.`, { eylem: { ad: 'Göster', calistir: goster } });
  }

  const satir = (h) => (
    <Kayit key={h.id} h={h} ad={adi(h)} bugun={bugun} bas={h.id === basilan && h.durum === 'odendi' && bekleyen.includes(h)} yeni={h.id === yeni}
      onAc={(x) => setForm({ tur: x.tur, hareket: x })} onOde={setOdenen} />
  );
  const bolum = (ad, liste, toplam) =>
    liste.length ? (
      <div class="defter-bolum">
        <div class="defter-bolum-ust">
          <h3>{ad}</h3>
          <p class="tutar">{toplam}</p>
        </div>
        <UzunListe key={`${ay}/${tur}`} class="kayitlar" ad={`${ad} kayıtlar`} liste={liste} kisa={KISA_DEFTER} ne="kaydı">
          {satir}
        </UzunListe>
      </div>
    ) : null;

  return (
    <section class="muhasebe">
      <div class="ekran-ust">
        <EkranBasligi>Muhasebe</EkranBasligi>
        <div class="muhasebe-ekle">
          <button type="button" class="dugme" onClick={() => setForm({ tur: 'gider' })}>
            <Simge ad="arti" kucuk />
            Gider ekle
          </button>
          <button type="button" class="dugme dugme--yesil" onClick={() => setForm({ tur: 'gelir' })}>
            <Simge ad="arti" kucuk />
            Gelir ekle
          </button>
        </div>
      </div>
      <div class="muhasebe-govde">
        <div class="kasa">
          <Yazarkasa aylar={aylar} ay={ay} buAy={buAy} onAy={aySec} />
          <Fis ay={ay} o={ozet} ajans={ajansAyarliMi(ayar) ? ayar.ajans.ad : 'İşletme Radarı'} />
        </div>
        <section class="kagit defter" aria-labelledby={`${id}-d`}>
          <div class="defter-ust">
            <h2 id={`${id}-d`}>Defter</h2>
            <ExcelDugmesi veri={{ hareketler, musteriler, takipler, ay, bugun }} excelIndir={excelIndir} />
          </div>
          <div class="defter-suzgec">
            <div class="secenekler" role="group" aria-label="Hangi kayıtlar?">
              {TURLER.map(([deger, etiket]) => (
                <button key={deger} type="button" aria-pressed={tur === deger} onClick={() => degistir({ tur: deger })}>
                  {etiket}
                </button>
              ))}
            </div>
            <input type="search" aria-label="Defterde ara" placeholder="Defterde ara" value={ara} onInput={(e) => degistir({ ara: e.currentTarget.value })} />
          </div>
          <div class="defter-kagit">
            <p class="defter-sutunlar" aria-hidden="true">
              <span>Gün</span>
              <span>Kayıt</span>
              <span>Gelir</span>
              <span>Gider</span>
            </p>
            {bolum('Bekleyen', bekleyen, toplamMetni(bekleyen.filter((h) => h.durum !== 'odendi'), { gelir: 'alınacak', gider: 'ödenecek' }))}
            {bolum('Gerçekleşen', gerceklesen, toplamMetni(gerceklesen, { gelir: 'gelir', gider: 'gider' }))}
            {bekleyen.length || gerceklesen.length ? null : (
              <p class="defter-bos">
                {suzuluyor
                  ? 'Bu ay, seçtiklerinize uyan kayıt yok.'
                  : 'Bu ay kayıt yok. Gelir ya da gider ekleyin; müşteri kartında alınan ödemeler buraya kendiliğinden yazılır.'}
              </p>
            )}
          </div>
        </section>
      </div>
      {form ? (
        <HareketPenceresi
          tur={form.tur}
          hareket={form.hareket}
          musteriler={musteriSecenekleri}
          hareketler={hareketler}
          depo={depo}
          ayar={ayar}
          bugun={bugun}
          onYazildi={yazildi}
          onKapat={() => setForm(null)}
        />
      ) : null}
      {odenen ? (
        <OdemePenceresi hareket={odenen} ad={adi(odenen)} hareketler={hareketler} depo={depo} bugun={bugun} onKapat={() => setOdenen(null)} onAlindi={alindi} />
      ) : null}
    </section>
  );
}
