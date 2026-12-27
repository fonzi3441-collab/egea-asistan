// Kazanılan müşterinin kartı: iletişim, ödemeler (alındı / alınacak), sözleşme, dipnot, teklifler.
// Kart ilk değişiklikte yazılır; o ana kadar takip kaydından kurulur (musteriKaydi).
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { gunMetni } from '../lib/gun.js';
import { YAKIN_GUN } from '../lib/muhasebe.js';
import {
  bekleyenOdemeler, DIPNOT_SINIRI, eksikPlan, musteriKaydi, musteriOdemeleri, odemePlani, planFarki, planOneki, sozlesmeTaslagi, takvimOlaylari,
} from '../lib/musteri.js';
import { kurusMetni } from '../lib/para.js';
import { durumAdi } from '../lib/takip.js';
import { takvimDosyasi } from '../lib/takvim.js';
import { isletmeTeklifleri } from '../lib/teklif.js';
import { OncekiTeklifler } from './GonderimPaneli.jsx';
import { SektorYer, UlasimBilgisi, UlasimDugmeleri } from './GorusmeKarti.jsx';
import { gectiBildir, git, linkiKapat, takibiYaz, teklifAdresi } from './islemler.js';
import { MusteriFormu } from './MusteriFormu.jsx';
import { HareketPenceresi } from './HareketPenceresi.jsx';
import { kaseliListe, Makbuz, odemeGeriAl, OdemePenceresi, useKase } from './Odemeler.jsx';
import { dosyaIndir, EkranBasligi, Simge } from './ortak.jsx';
import { arkadaYaz, bildir, Kase, OnayliDugme, UzunListe } from './parcalar.jsx';
import { SozlesmeBolumu } from './SozlesmeBolumu.jsx';

const KISA_LISTE = { alinacak: 5, alinan: 3 };

function OdemeBolumu({ id, m, hareketler, ayar, depo, bugun }) {
  const baslik = useId();
  const [alinan, setAlinan] = useState(null); // "Ödeme alındı" penceresi açık ödeme
  const [form, setForm] = useState(null); // ekleme ({}) ya da düzenleme ({hareket}) penceresi
  const [basilan, alindi] = useKase();
  const o = musteriOdemeleri(hareketler, id, bugun);
  const bekleyen = kaseliListe(o.liste, basilan, (l) => l.filter((h) => h.durum !== 'odendi'));
  const odenen = o.liste.filter((h) => h.durum === 'odendi' && !bekleyen.includes(h)).sort((a, b) => (a.odemeTarihi < b.odemeTarihi ? 1 : -1));
  const eksik = eksikPlan(id, m, hareketler);
  const toplam = o.alinan + o.alinacak;
  const satir = (h) => (
    <Makbuz key={h.id} h={h} bugun={bugun} ayar={ayar} ozet={m.ozet} bas={basilan === h.id} onAl={setAlinan} onGeriAl={(x) => odemeGeriAl(depo, x)}
      onDuzenle={(x) => setForm({ hareket: x })} />
  );

  function yazildi(kayitlar, eski) {
    if (eski) return;
    const [h] = kayitlar;
    const ne = `${kurusMetni(h.tutar)} ödeme eklendi`;
    bildir(kayitlar.length > 1 ? `${kayitlar.length} ay için ${ne}.` : h.durum === 'odendi' ? `${ne}.` : `${ne}, vadesi ${gunMetni(h.vade)}.`);
  }

  function takvimeEkle() {
    const olaylar = takvimOlaylari(id, m, o.liste.filter((h) => h.durum !== 'odendi'));
    const metin = takvimDosyasi(olaylar, { ad: `${m.ozet.ad} ödemeleri` });
    dosyaIndir(new Blob([metin], { type: 'text/calendar;charset=utf-8' }), `${m.ozet.ad} ödeme takvimi.ics`);
    bildir('Takvim dosyası indi. Dosyayı açınca ödeme günleri takviminize eklenir.');
  }

  return (
    <section class="kagit mk-bolum mk-odemeler" aria-labelledby={baslik}>
      <div class="mk-bolum-ust">
        <h2 id={baslik}>Ödemeler</h2>
        <button type="button" class="dugme dugme--ince" onClick={() => setForm({})}>
          <Simge ad="arti" kucuk />
          Ödeme ekle
        </button>
      </div>
      {eksik ? (
        <div class="uyari">
          <p>{`Sözleşmenin ${eksik.yaz.length} ödemesi listede yok.`}</p>
          <button type="button" class="dugme dugme--ince" onClick={() => arkadaYaz(depo.hareketleriYaz(eksik), 'Ödeme planı yazılamadı')}>
            Ödeme planını oluştur
          </button>
        </div>
      ) : null}
      {toplam ? (
        <>
          <dl class="mk-toplam">
            <div class="mk-alinan">
              <dt>Alındı</dt>
              <dd>{kurusMetni(o.alinan)}</dd>
            </div>
            <div>
              <dt>Alınacak</dt>
              <dd>{kurusMetni(o.alinacak)}</dd>
            </div>
          </dl>
          <div class="mk-olcek" aria-hidden="true">
            <span class="mk-olcek-alinan" style={{ flexGrow: o.alinan / toplam }} />
            <span class="mk-olcek-geciken" style={{ flexGrow: o.geciken / toplam }} />
            <span class="mk-olcek-kalan" style={{ flexGrow: (o.alinacak - o.geciken) / toplam }} />
          </div>
          {o.geciken ? <p class="mk-geciken">{`${kurusMetni(o.geciken)} gecikti`}</p> : null}
        </>
      ) : eksik ? null : (
        <p class="soluk">Henüz ödeme yok. Sözleşmeyi girince ödeme günleri buraya yazılır; tek bir iş için ödemeyi elle ekleyin.</p>
      )}
      {bekleyen.length ? (
        <>
          <div class="mk-liste-ust">
            <h3>Alınacak</h3>
            <button type="button" class="dugme-metin" onClick={takvimeEkle}>
              <Simge ad="takvim" kucuk />
              Takvime ekle
            </button>
          </div>
          <UzunListe class="makbuzlar" ad="Alınacak ödemeler" liste={bekleyen} kisa={KISA_LISTE.alinacak} ne="ödemeyi">{satir}</UzunListe>
        </>
      ) : null}
      {odenen.length ? (
        <>
          <h3>Alındı</h3>
          <UzunListe class="makbuzlar" ad="Alınan ödemeler" liste={odenen} kisa={KISA_LISTE.alinan} ne="ödemeyi">{satir}</UzunListe>
        </>
      ) : null}
      {alinan ? (
        <OdemePenceresi hareket={alinan} ad={m.ozet.ad} hareketler={hareketler} depo={depo} bugun={bugun} onKapat={() => setAlinan(null)} onAlindi={alindi} />
      ) : null}
      {form ? (
        <HareketPenceresi
          tur="gelir"
          hareket={form.hareket}
          musteri={{ id, ad: m.ozet.ad ?? '', kdvOrani: m.sozlesme ? (m.sozlesme.kdv === 'yok' ? 0 : m.sozlesme.kdvOrani) : undefined }}
          hareketler={hareketler}
          depo={depo}
          ayar={ayar}
          bugun={bugun}
          onYazildi={yazildi}
          onKapat={() => setForm(null)}
        />
      ) : null}
    </section>
  );
}

const YAZMA_ARASI = 1000;

/** Yazdıkça kendiliğinden kaydolan not. Ekrandan çıkılırken ya da uygulama arkaya alınırken bekleyen yazı hemen yazılır. */
function Dipnot({ deger, onKaydet }) {
  const id = useId();
  const [taslak, setTaslak] = useState(null); // null: kayıtlı metin görünür
  const [durum, setDurum] = useState('');
  const bekleyen = useRef(null);
  const saat = useRef(0);
  const yaz = useRef(onKaydet);
  yaz.current = onKaydet;

  function kaydet() {
    clearTimeout(saat.current);
    if (bekleyen.current === null) return false;
    const metin = bekleyen.current;
    bekleyen.current = null;
    yaz.current(metin);
    return true;
  }
  useLayoutEffect(() => {
    const arkayaAlindi = () => document.visibilityState === 'hidden' && kaydet();
    document.addEventListener('visibilitychange', arkayaAlindi);
    return () => {
      document.removeEventListener('visibilitychange', arkayaAlindi);
      kaydet();
    };
  }, []);
  // Yazılan metin kayıttan geri gelince taslak bırakılır; o ana dek kutudaki yazıya dokunulmaz.
  useEffect(() => {
    if (taslak !== null && taslak === deger && bekleyen.current === null) setTaslak(null);
  }, [taslak, deger, durum]);

  return (
    <section class="kagit mk-bolum mk-dipnot">
      <div class="mk-bolum-ust">
        <h2>
          <label for={id}>Dipnot</label>
        </h2>
        <span class="soluk kucuk" role="status">
          {durum}
        </span>
      </div>
      <textarea
        id={id}
        rows={6}
        maxLength={DIPNOT_SINIRI}
        value={taslak ?? deger}
        placeholder="Örnek: Alan adı müşterinin üstüne alındı. Ödemeleri iş yeri sahibinin eşi yapıyor."
        onInput={(e) => {
          const metin = e.currentTarget.value;
          setTaslak(metin);
          setDurum('Yazılıyor…');
          bekleyen.current = metin;
          clearTimeout(saat.current);
          saat.current = setTimeout(() => kaydet() && setDurum('Dipnot kaydedildi'), YAZMA_ARASI);
        }}
        onBlur={() => kaydet() && setDurum('Dipnot kaydedildi')}
      />
    </section>
  );
}

export function MusteriKarti({ id, musteri = null, takip = null, hareketler, teklifler, ayar, depo, bugun, geri, koken = window.location.origin }) {
  const m = musteriKaydi({ musteri, takip, bugun });
  // Art arda gelen iki değişiklik (sözleşme ve dipnot) birbirinin yazdığını silmesin: ikincisi, dinleyici daha
  // güncellenmeden de ilkinin sonucunun üstüne yazılır.
  const son = useRef({ kayitli: false, m: null });
  if (musteri) son.current = { kayitli: true, m };
  else if (!son.current.kayitli) son.current.m = m;
  const [duzenle, setDuzenle] = useState(false);

  const ad = m.ozet.ad || 'Müşteri';
  const teklifleri = isletmeTeklifleri(teklifler, id);
  const bekleyen = bekleyenOdemeler(hareketler, id);

  function kaydet(parca) {
    const yeni = { ...son.current.m, ...parca };
    const alanlar = son.current.kayitli ? Object.keys(parca) : null;
    son.current = { kayitli: true, m: yeni };
    arkadaYaz(depo.musteriKaydet(id, yeni, alanlar), 'Müşteri kartı kaydedilemedi');
    return yeni;
  }

  /** Sözleşmeyi ve ondan çıkan ödeme planını yazar. Alınmış ödemelere ve sözleşmede değişmeyen, elle düzeltilmiş
   *  günlere dokunmaz. */
  function sozlesmeKaydet(sozlesme) {
    const onceki = son.current.m;
    const oncekiPlan = eksikPlan(id, onceki, hareketler) ? [] : odemePlani(id, onceki);
    const yeni = kaydet({ sozlesme });
    const fark = planFarki(hareketler.filter((h) => h.musteriId === id), odemePlani(id, yeni), planOneki(id, sozlesme), oncekiPlan);
    arkadaYaz(depo.hareketleriYaz(fark), 'Ödeme planı kaydedilemedi');
    bildir('Sözleşme kaydedildi.');
  }

  function bekleyenleriSil() {
    if (bekleyen.length) arkadaYaz(depo.hareketleriYaz({ sil: bekleyen.map((h) => h.id) }), 'Bekleyen ödemeler silinemedi');
  }
  function listedenCikar() {
    bekleyenleriSil();
    arkadaYaz(depo.takipKaydet(id, { durum: 'olumlu', not: takip.not ?? '' }, m.ozet), 'Takip kaydedilemedi');
    git('#/kazanilan');
    gectiBildir(id, ad, 'kazanildi', 'olumlu');
  }
  function sil() {
    bekleyenleriSil();
    arkadaYaz(depo.musteriSil(id), 'Müşteri silinemedi');
    git('#/kazanilan');
    bildir(`${ad} silindi.`);
  }

  const n = bekleyen.length;
  return (
    <section class="musteri-karti">
      <a class="geri" href={geri.adres}>
        <Simge ad="sol" kucuk />
        {geri.ad}
      </a>
      <header class="kagit mk-ust">
        <div class="mk-kimlik">
          <EkranBasligi>{ad}</EkranBasligi>
          <SektorYer ozet={m.ozet} />
          <UlasimBilgisi ozet={m.ozet} />
        </div>
        <Kase ad="Kazanıldı" alt={gunMetni(m.kazanma)} />
        <div class="kart-eylemler">
          <a class="dugme dugme--ana" href={teklifAdresi(id)}>
            <Simge ad="gonder" kucuk />
            Teklif gönder
          </a>
          <UlasimDugmeleri ozet={m.ozet} />
          <button type="button" class="dugme" onClick={() => setDuzenle(true)}>
            Bilgileri düzenle
          </button>
        </div>
      </header>
      {takip && takip.durum !== 'kazanildi' ? (
        <div class="uyari">
          <p>{`Bu işletme Kazanılan listesinde görünmez. Takip durumu "${durumAdi(takip.durum)}".`}</p>
          <button type="button" class="dugme dugme--ince" onClick={() => takibiYaz(depo, id, { ...takip, ozet: m.ozet }, { durum: 'kazanildi' })}>
            Kazanıldı yap
          </button>
        </div>
      ) : null}
      <div class="mk-govde">
        <SozlesmeBolumu
          id={id}
          m={m}
          bugun={bugun}
          taslak={() => sozlesmeTaslagi({ teklif: teklifleri[0] ?? null, ayar, bugun })}
          alinanVar={hareketler.some((h) => h.musteriId === id && h.durum === 'odendi')}
          onKaydet={sozlesmeKaydet}
        />
        <OdemeBolumu id={id} m={m} hareketler={hareketler} ayar={ayar} depo={depo} bugun={bugun} />
        <Dipnot deger={m.dipnot} onKaydet={(dipnot) => kaydet({ dipnot })} />
        <OncekiTeklifler teklifler={teklifleri} koken={koken} onLinkKapat={(t) => linkiKapat(depo, t)} />
      </div>
      <p class="mk-son">
        {takip ? (
          takip.durum === 'kazanildi' ? (
            <OnayliDugme
              soru={n ? `${n} bekleyen ödeme silinir, alınanlar muhasebede kalır.` : 'Müşteri Olumlu listesine geri döner.'}
              onay="Evet, çıkar"
              onOnay={listedenCikar}
            >
              Kazanılanlardan çıkar
            </OnayliDugme>
          ) : null
        ) : (
          <OnayliDugme
            soru={`Sözleşme ve dipnot${n ? `, ${n} bekleyen ödemeyle birlikte` : ''} silinir; alınan ödemeler muhasebede kalır.`}
            onay="Evet, sil"
            onOnay={sil}
          >
            Müşteriyi sil
          </OnayliDugme>
        )}
      </p>
      {duzenle ? (
        <MusteriFormu
          ilk={m.ozet}
          onKapat={() => setDuzenle(false)}
          onKaydet={(ozet) => {
            kaydet({ ozet });
            setDuzenle(false);
          }}
        />
      ) : null}
    </section>
  );
}
