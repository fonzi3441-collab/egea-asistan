// Teklif gönderme ekranı: fiyat ayarı, gidecek adresler, mesaj ve müşterinin göreceği belge (canlı önizleme).
// Gönderirken sıra: Google hesabı (izin yoksa) → teklif numarası ve kaydı → müşteri linki → e-posta → WhatsApp.
// Hesap, kayıt ya da link adımı olmazsa gönderim durur (hesap bağlanamazsa numara harcanmaz); yalnız e-posta gitmezse
// WhatsApp yine açılır. Kaydı tamamlanmış teklif değişmediyse aynı numara ve linkle yeniden gider.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hesapEkle } from '../lib/ekip.js';
import { epostaMi } from '../lib/eposta.js';
import { gmailLinki, kanallar as adresler, kisiselMesaj, teklifEpostasi, whatsappMetni, yerTutucular } from '../lib/gonderim.js';
import { gunYaz } from '../lib/gun.js';
import { kayitOzeti } from '../lib/kayit.js';
import { guzelAd } from '../lib/metin.js';
import { icerikIzi, paylasimBelgesi, paylasimKimligi, paylasimLinki } from '../lib/paylasim.js';
import { TEKLIFTEN_ILERI } from '../lib/takip.js';
import { isletmeTeklifleri, teklifBaglami, teklifGecerliMi, teklifOzeti, teklifTarihi } from '../lib/teklif.js';
import { formDogrula, listeFiyatlari, teklifFormu } from '../lib/teklifForm.js';
import { telefon, telefonlar, whatsappLinki } from '../lib/telefon.js';
import { FiyatBolumu, GonderimSonucu, KanalBolumu, KosulBolumu, MesajBolumu, MusteriLinki, OncekiTeklifler } from './GonderimPaneli.jsx';
import { linkiKapat } from './islemler.js';
import { EkranBasligi, Simge, yeniSekme } from './ortak.jsx';
import { arkadaYaz, bildir } from './parcalar.jsx';
import { TeklifBelgesi } from './TeklifBelgesi.jsx';

const hataMetni = (e) => e?.message || String(e);

/** Bağlantı var görünüp çalışmıyorsa ekran sonsuza dek beklemesin. */
function suresinde(soz, ms = 20_000) {
  let z;
  const dolan = new Promise((_, red) => {
    z = setTimeout(() => red(new Error('bağlantı yanıt vermiyor, internetinizi kontrol edip yeniden deneyin')), ms);
  });
  return Promise.race([soz, dolan]).finally(() => clearTimeout(z));
}

/** Kişiye gösterilecek hata: {mesaj, baglanti: {adres, ad}}. */
class Durdur extends Error {
  constructor(mesaj, baglanti = null) {
    super(mesaj);
    this.baglanti = baglanti;
  }
}

const AYARLAR = { adres: '#/ayarlar', ad: "Ayarlar'ı aç" };
const SONUCA = { adres: '#/sonuc', ad: 'Sonuca dön' };

function dugmeAdi({ epostaSecili, telSecili }) {
  if (epostaSecili && telSecili) return 'E-posta ve WhatsApp ile gönder';
  if (epostaSecili) return 'E-posta ile gönder';
  return telSecili ? 'WhatsApp ile gönder' : 'Gönder';
}

/** teklifler: bütün teklif kayıtları; musteri: kazanılan müşterinin yazılmış kartı; geri: {adres, ad} gelinen ekran;
 *  sekmeAc(adres) -> pencere açıldı mı. */
export function TeklifEkrani({
  kayit, ayar, depo, takip = null, musteri = null, teklifler = [], geri = SONUCA, bugun = gunYaz(), koken = window.location.origin, sekmeAc = yeniSekme,
}) {
  const firma = guzelAd(kayit.ad);
  const oncekiler = useMemo(() => isletmeTeklifleri(teklifler, kayit.id), [teklifler, kayit.id]);
  // Bu ekranda alınan numara; teklifler listesine düşene kadar burada durur. kayitli: sunucuya yazıldı.
  const [yerel, setYerel] = useState(null);
  const [son] = isletmeTeklifleri([...oncekiler, ...(yerel && !oncekiler.some((t) => t.no === yerel.no) ? [yerel] : [])], kayit.id);

  const [taslak, setTaslak] = useState(null); // dokunulmadıysa son teklifin (yoksa liste) fiyatları
  const form = useMemo(() => taslak ?? teklifFormu(kayit, ayar, son), [taslak, kayit, ayar, son]);
  const liste = useMemo(() => listeFiyatlari(kayit, ayar), [kayit, ayar]);
  const sonGecerli = useRef(form);
  const formSorunu = useMemo(() => {
    try {
      formDogrula(form, ayar);
      return '';
    } catch (e) {
      return hataMetni(e);
    }
  }, [form, ayar]);
  if (!formSorunu) sonGecerli.current = form;
  const gorunen = sonGecerli.current;

  const baglam = (no, tarih, f = gorunen) => teklifBaglami(kayit, ayar, { no, tarih, form: f });
  const iz = useMemo(() => icerikIzi(baglam('', new Date()), gorunen), [kayit, ayar, gorunen]);
  const ayni = son && son.iz === iz && teklifGecerliMi(son, bugun) ? son : null;
  const b = useMemo(() => (ayni ? baglam(ayni.no, teklifTarihi(ayni)) : baglam('Taslak', new Date())), [kayit, ayar, gorunen, ayni?.no, bugun]);
  const kayitli = Boolean(ayni) && ayni.kayitli !== false;

  const ozet = musteri?.ozet ?? takip?.ozet;
  const adres = useMemo(() => adresler(kayit, ozet), [kayit, ozet]);
  const [kimeTaslak, setKimeTaslak] = useState({});
  const ilkEposta = adres.epostalar[0] ?? '';
  const ilkCep = adres.cepler[0]?.gorunen ?? '';
  const kime = { eposta: ilkEposta, tel: ilkCep, epostaSecili: Boolean(ilkEposta), telSecili: Boolean(ilkCep), ...kimeTaslak };

  const onerilenMesaj = kisiselMesaj(kayit, ayar, takip);
  const [mesajTaslak, setMesaj] = useState(null);
  const mesaj = mesajTaslak ?? onerilenMesaj;

  const [adim, setAdim] = useState(''); // sürerken ne yapıldığı
  const [hata, setHata] = useState(null);
  const [sonuc, setSonuc] = useState(null);
  const [link, setLink] = useState('');
  const canli = useRef(true);
  const sonucBasligi = useRef(null);
  const sol = useRef(null);
  const belge = useRef(null);
  const takibeYazilan = useRef('');
  const elleAcilan = useRef(new Set());
  const sonucSirasi = useRef(0);
  const eksikler = yerTutucular(ayar);

  useEffect(() => {
    canli.current = true;
    depo.eposta?.hazirla();
    return () => {
      canli.current = false;
    };
  }, [depo]);
  // Sonuç panelin başında çıkar. Geniş ekranda yalnız sol sütun başa kayar, belge yerinde kalır; telefonda sayfa kayar.
  useLayoutEffect(() => {
    if (!sonuc) return;
    sonucBasligi.current.focus({ preventScroll: true });
    sol.current.scrollTop = 0;
    if (getComputedStyle(sol.current).display === 'contents') window.scrollTo(0, 0);
  }, [sonuc?.sira, sonuc?.odak]);

  function ajansKontrolu() {
    if (eksikler.length) throw new Durdur(`Önce ajans bilgilerinizi girin: ${eksikler.join(', ')}. Teklif müşteriye bu bilgilerle gider.`, AYARLAR);
  }
  function genelKontrol() {
    if (formSorunu) throw new Durdur(formSorunu);
    if (navigator.onLine === false) throw new Durdur('İnternet bağlantısı yok. Bağlantı gelince yeniden deneyin.');
  }

  /** Bir işi yürütür: düğmeler kapanır, hata söylenir. Kişi başka ekrana geçtiyse hata bildirim olarak çıkar. */
  async function yurut(is) {
    setHata(null);
    setAdim('Hazırlanıyor…');
    try {
      await is();
    } catch (e) {
      if (canli.current) setHata({ mesaj: hataMetni(e), baglanti: e.baglanti?.adres ? e.baglanti : e.baglanti ? { adres: e.baglanti, ad: 'Google sayfasını aç', dis: true } : null });
      else bildir(`${firma}: ${hataMetni(e)}`, { tur: 'hata' });
    } finally {
      setAdim('');
    }
  }

  /** Numarası alınmış ve kaydedilmiş teklif; linkli: müşterinin açacağı sayfası da hazır. */
  async function teklifiHazirla({ linkli }) {
    let t = ayni;
    if (!kayitli) {
      let no = yerel && !yerel.kayitli ? yerel.no : ''; // kaydı tamamlanmamış numara boşa gitmez
      if (!no) {
        setAdim('Teklif numarası alınıyor…');
        try {
          no = await suresinde(depo.teklifNumarasiAl());
        } catch (e) {
          throw new Durdur(`Teklif numarası alınamadı: internet bağlantınızı kontrol edip tekrar deneyin. (${hataMetni(e)})`);
        }
      }
      const ozet = teklifOzeti(kayit, baglam(no, new Date(), form), { form, iz, paylasimId: '' });
      t = { ...ozet, kayitli: true };
      setYerel({ ...ozet, kayitli: false });
      setAdim('Teklif kaydediliyor…');
      try {
        await suresinde(depo.teklifKaydet(ozet));
      } catch (e) {
        throw new Durdur(`Teklif kaydedilemedi (${no}): ${hataMetni(e)}`);
      }
      setYerel(t);
    }
    if (linkli && !t.paylasimId) {
      setAdim('Müşteri linki hazırlanıyor…');
      const paylasimId = paylasimKimligi();
      await suresinde(depo.paylasimAc(t.no, paylasimId, paylasimBelgesi(baglam(t.no, teklifTarihi(t), form)))).catch((e) => {
        throw new Durdur(`Teklif gönderilemedi: müşteri linki kaydedilemedi (${hataMetni(e)}).`);
      });
      t = { ...t, paylasimId };
      setYerel(t);
    }
    return t;
  }

  /** Takipte "Teklif verildi" yapar; olumlu ya da kazanılmış işletme geri alınmaz, yalnız yeni adresi saklanır
   *  (müşteri kartı varsa oraya). */
  function takibeYaz(no, { eposta = '', tel = '' } = {}) {
    if (takibeYazilan.current === no) return;
    takibeYazilan.current = no;
    const ileri = TEKLIFTEN_ILERI.includes(takip?.durum);
    const eski = ozet ?? {};
    const yeni = { eposta: eposta || eski.eposta, tel: tel || eski.tel };
    const degisti = yeni.eposta !== eski.eposta || yeni.tel !== eski.tel;
    if (musteri && degisti) {
      arkadaYaz(depo.musteriKaydet(kayit.id, { ...musteri, ozet: { ...musteri.ozet, ...yeni } }, ['ozet']), 'Yeni adres müşteri kartına yazılamadı');
    }
    if (ileri && (musteri || !degisti)) return;
    arkadaYaz(depo.takipKaydet(kayit.id, { durum: ileri ? takip.durum : 'teklif', not: takip?.not ?? '' }, kayitOzeti(kayit, yeni)), 'Takip durumu güncellenemedi');
  }

  function isle({ no, kime: k }, kanal, alici, gonderen) {
    arkadaYaz(depo.teklifGonderimi(no, { kanal, alici, ...(gonderen ? { gonderen } : {}) }), 'Gönderim kaydedilemedi');
    takibeYaz(no, { eposta: k.eposta, tel: k.tel?.e164 });
  }

  function alicilar() {
    if (!kime.epostaSecili && !kime.telSecili) throw new Durdur('Teklif nereye gitsin? E-posta ya da WhatsApp seçin.');
    const eposta = kime.eposta.trim().toLowerCase();
    if (kime.epostaSecili && !epostaMi(eposta)) throw new Durdur('E-posta adresini kontrol edin (örnek: isletme@gmail.com).');
    const tel = telefon(kime.tel);
    if (kime.telSecili && !tel?.mobil) throw new Durdur('WhatsApp için 5 ile başlayan cep numarası yazın (örnek: 0532 123 45 67).');
    return { eposta: kime.epostaSecili ? eposta : '', tel: kime.telSecili ? tel : null };
  }

  async function epostaYolla(g) {
    const ileti = teklifEpostasi({ b: g.b, mesaj: g.mesaj, link: g.link, ret: g.ret });
    const gmail = gmailLinki({ gonderen: g.gonderen, alici: g.kime.eposta, konu: ileti.konu, metin: ileti.metin });
    if (!depo.eposta) return { durum: 'elle', gmail };
    setAdim('E-posta gönderiliyor…');
    try {
      await depo.eposta.gonder({ gonderen: { ad: ayar.ajans.ad, eposta: g.gonderen }, alici: g.kime.eposta, ...ileti });
    } catch (h) {
      if (!canli.current) bildir(`${firma}: e-posta gitmedi. ${hataMetni(h)}`, { tur: 'hata' });
      return { durum: 'hata', hata: h, gmail };
    }
    isle(g, 'eposta', g.kime.eposta, g.gonderen);
    return { durum: 'gonderildi', gmail };
  }

  /** Bundan sonra bu kişinin teklifleri bu hesaptan gider. */
  const gonderenYap = (eposta) => arkadaYaz(depo.kisiKaydet(hesapEkle(ayar.gonderim, eposta)), 'Gönderen hesabı kaydedilemedi');

  /** Gönderen hesabın izni; gerekiyorsa Google penceresi açılır (dokunuşun hemen ardından açılmalı). gonderen boşsa
   *  pencerede seçilen hesap kişinin gönderen hesabı olur. */
  async function hesapBagla(gonderen) {
    if (gonderen && depo.eposta.bagli(gonderen)) return gonderen;
    setAdim('Google penceresinde hesabınızı seçin…');
    const bagli = await depo.eposta.bagla(gonderen);
    if (!gonderen) gonderenYap(bagli);
    return bagli;
  }

  const baskaHesap = () => yurut(() => hesapBagla(''));

  const gonder = () =>
    yurut(async () => {
      genelKontrol();
      ajansKontrolu();
      const giden = alicilar();
      setSonuc(null);
      let gonderen = ayar.gonderim.eposta;
      if (giden.eposta && depo.eposta) gonderen = await hesapBagla(gonderen);
      const t = await teklifiHazirla({ linkli: true });
      const g = {
        sira: ++sonucSirasi.current, no: t.no, b: baglam(t.no, teklifTarihi(t), form), link: paylasimLinki(koken, t.paylasimId), mesaj, ret: ayar.mesaj?.ret_satiri ?? '',
        kime: giden, gonderen, eposta: null, whatsapp: null,
      };
      if (giden.eposta) g.eposta = await epostaYolla(g);
      if (giden.tel) {
        const wa = whatsappLinki(giden.tel, whatsappMetni(g));
        const acildi = sekmeAc(wa);
        if (acildi) isle(g, 'whatsapp', giden.tel.e164);
        g.whatsapp = { durum: acildi ? 'acildi' : 'engellendi', adres: wa };
      }
      setLink('');
      setSonuc(g);
    });

  const epostaYeniden = () =>
    yurut(async () => {
      let yeni;
      try {
        await hesapBagla(sonuc.gonderen);
        yeni = await epostaYolla(sonuc);
      } catch (h) {
        yeni = { ...sonuc.eposta, durum: 'hata', hata: h };
      }
      setSonuc({ ...sonuc, eposta: yeni, odak: (sonuc.odak ?? 0) + (yeni.durum === 'gonderildi' ? 1 : 0) });
    });

  /** Kişi hazırlanan WhatsApp ya da Gmail penceresini kendisi açtı. Aynı pencere yeniden açılırsa bir daha işlenmez. */
  function elleAcildi(kanal) {
    const anahtar = `${sonuc.sira}/${kanal}`;
    if (elleAcilan.current.has(anahtar)) return;
    elleAcilan.current.add(anahtar);
    isle(sonuc, kanal, kanal === 'whatsapp' ? sonuc.kime.tel.e164 : sonuc.kime.eposta);
    if (kanal === 'whatsapp') setSonuc({ ...sonuc, whatsapp: { ...sonuc.whatsapp, durum: 'acildi' } });
  }

  const linkAl = () =>
    yurut(async () => {
      genelKontrol();
      ajansKontrolu();
      const t = await teklifiHazirla({ linkli: true });
      isle({ no: t.no, kime: {} }, 'link', '');
      setLink(paylasimLinki(koken, t.paylasimId));
    });

  const numaraAl = () =>
    yurut(async () => {
      genelKontrol();
      const t = await teklifiHazirla({ linkli: false });
      takibeYaz(t.no);
    });

  function linkKapat(t) {
    if (yerel?.no === t.no) setYerel({ ...yerel, paylasimId: '' });
    linkiKapat(depo, t);
    setLink('');
  }

  const p = b.onerilen;
  const mesgul = Boolean(adim);
  const yineden = Boolean(sonuc && ayni && sonuc.no === ayni.no);
  return (
    <section class="teklif">
      <div class="teklif-sol" ref={sol}>
        <div class="teklif-ust">
          <a class="geri" href={geri.adres}>
            <Simge ad="sol" kucuk />
            {geri.ad}
          </a>
          <EkranBasligi dosyaAdi={ayni ? `${firma} için teklif (${ayni.no})` : `${firma} için teklif`}>{`${firma} için teklif`}</EkranBasligi>
          <p class="teklif-durum" role="status">
            {kayitli ? `${ayni.no} numarasıyla kaydedildi.` : 'Taslak. Gönderince numara alır ve ekibe kaydedilir.'}
          </p>
          {eksikler.length ? (
            <p class="uyari">
              Ajans bilgilerinizi girin: {eksikler.join(', ')} eksik. Girmeden teklif gönderilemez. <a href="#/ayarlar">Ayarlar</a>
            </p>
          ) : null}
        </div>

        <div class="teklif-panel">
          {sonuc ? <GonderimSonucu sonuc={sonuc} baslikRef={sonucBasligi} onYeniden={epostaYeniden} onElle={elleAcildi} mesgul={mesgul} /> : null}
          <div class="kagit tg">
            <FiyatBolumu form={form} liste={liste} paketler={b.paketler} birim={b.teklif.paraBirimi} onForm={setTaslak} />
            <KanalBolumu
              kime={kime}
              kanallar={adres}
              sabit={telefonlar(kayit).find((t) => !t.mobil)}
              onKime={(ek) => setKimeTaslak((k) => ({ ...k, ...ek }))}
              gonderim={depo.eposta ? ayar.gonderim : null}
              onHesap={gonderenYap}
              onBaskaHesap={baskaHesap}
              mesgul={mesgul}
            />
            <MesajBolumu mesaj={mesaj} onMesaj={setMesaj} onerilenMesaj={onerilenMesaj} b={b} ret={ayar.mesaj?.ret_satiri ?? ''} />
            <KosulBolumu form={form} bugun={bugun} onForm={setTaslak} />
            <div class="tg-baska">
              {kayitli ? null : (
                <button type="button" class="dugme dugme--ince" onClick={numaraAl} disabled={mesgul}>
                  Numara al ve kaydet
                </button>
              )}
              <button type="button" class="dugme dugme--ince" onClick={linkAl} disabled={mesgul}>
                Müşteri linki al
              </button>
              <button type="button" class="dugme dugme--ince" onClick={() => window.print()}>
                Yazdır / PDF
              </button>
              {link ? <MusteriLinki adres={link} /> : null}
            </div>
          </div>
          <OncekiTeklifler teklifler={oncekiler} koken={koken} onLinkKapat={linkKapat} />
        </div>

        <div class="gonder-cubugu">
          {hata ? (
            <p class="uyari uyari--hata" role="alert">
              {hata.mesaj}{' '}
              {hata.baglanti ? (
                <a href={hata.baglanti.adres} {...(hata.baglanti.dis ? { target: '_blank', rel: 'noopener' } : {})}>
                  {hata.baglanti.ad}
                </a>
              ) : null}
            </p>
          ) : null}
          <div class="gonder-ozet">
            <p>
              <b>{p.ad}</b> <span class="tutar">{p.kurulum_metin}</span> + <span class="tutar">{`${p.aylik_metin}/ay`}</span>
            </p>
            <button type="button" class="dugme-metin belgeye-git" onClick={() => belge.current.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              Belgeyi gör
            </button>
          </div>
          <button
            type="button"
            class={['dugme dugme--genis', !yineden && 'dugme--ana', mesgul && 'dugme--gidiyor'].filter(Boolean).join(' ')}
            onClick={gonder}
            disabled={mesgul}
          >
            <Simge ad="gonder" />
            {adim || (yineden ? 'Yeniden gönder' : dugmeAdi(kime))}
          </button>
          <p class="gizli" role="status">
            {adim}
          </p>
        </div>
      </div>

      <section class="teklif-onizleme" aria-label="Müşterinin göreceği teklif" ref={belge}>
        <TeklifBelgesi b={b} onizleme />
      </section>
    </section>
  );
}
