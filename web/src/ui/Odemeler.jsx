// Ödeme makbuzu (solda koparılacak koçanda gün, sağda ne ödemesi ve tutar) ve "Ödeme alındı" penceresi.
// Müşteri kartı, Kazanılan ve Muhasebe ekranları kullanır.
import { useEffect, useId, useState } from 'preact/hooks';
import { hatirlatmaLinki } from '../lib/gonderim.js';
import { ayKisa, gunMetni, vadeMetni } from '../lib/gun.js';
import { hareketDurumu, odemeAl, odemeyiGeriAl, yontemAdi, YONTEMLER } from '../lib/muhasebe.js';
import { kurusGiris, kurusMetni, kurusOku } from '../lib/para.js';
import { musteriAdresi } from './islemler.js';
import { Simge } from './ortak.jsx';
import { arkadaYaz, bildir, Kase, Pencere, PencereAlti } from './parcalar.jsx';

const HATIRLATILAN = ['gecikti', 'bugun', 'yakin'];

const KASE_SURESI = 1500; // kaşe iner, okunur, makbuz yerinden çekilir

/** Az önce ödenen kayıt, kaşesi basılırken listede kalır: [kimliği ya da '', alindi(kimlik)]. */
export function useKase() {
  const [basilan, setBasilan] = useState('');
  useEffect(() => {
    if (!basilan) return undefined;
    const z = setTimeout(() => setBasilan(''), KASE_SURESI);
    return () => clearTimeout(z);
  }, [basilan]);
  return [basilan, setBasilan];
}

/** sec(hareketler): listede görünecek bekleyenler. Kaşesi basılan kayıt da ödenmeden önceki yerinde durur. */
export function kaseliListe(hareketler, basilan, sec) {
  const odenen = hareketler.find((h) => h.id === basilan && h.durum === 'odendi');
  if (!odenen) return sec(hareketler);
  return sec(hareketler.map((h) => (h === odenen ? { ...h, durum: 'bekliyor' } : h))).map((h) => (h.id === basilan ? odenen : h));
}

/** Bir ödeme. ozet: müşterinin bugünkü özeti. adli: satırın başında müşterinin adı da yazar (birden çok müşterinin
 *  listesi). bas: az önce ödendi.
 *  onDuzenle verilirse makbuza dokununca çağrılır. */
export function Makbuz({ h, bugun, ayar, ozet = null, adli = false, bas = false, onAl, onGeriAl, onDuzenle = null }) {
  const neKimligi = useId();
  const durum = hareketDurumu(h, bugun);
  const odendi = durum === 'odendi';
  const gun = odendi ? h.odemeTarihi : h.vade;
  const hatirlatma = HATIRLATILAN.includes(durum) ? hatirlatmaLinki({ hareket: h, ozet, ayar, bugun }) : null;
  const aciklama = h.aciklama || (h.tur === 'gelir' ? 'Ödeme' : 'Gider');
  const sonSoz = aciklama.lastIndexOf(' ') + 1; // kalem simgesi satır sonunda tek başına kalmasın
  return (
    <li class={bas && odendi ? `makbuz makbuz--${durum} makbuz--basiliyor` : `makbuz makbuz--${durum}`}>
      <time class="makbuz-kocan" dateTime={gun} title={gunMetni(gun)}>
        <b>{Number(gun.slice(8))}</b> <span>{ayKisa(gun)}</span>
        {gun.slice(0, 4) === bugun.slice(0, 4) ? null : <span class="makbuz-yil"> {gun.slice(0, 4)}</span>}
      </time>
      <div class="makbuz-ic">
        <div class="makbuz-ne">
          {adli ? (
            <a class="makbuz-ad" href={musteriAdresi(h.musteriId)}>
              {ozet?.ad || h.musteriAd}
            </a>
          ) : null}
          <p id={neKimligi}>
            {onDuzenle ? (
              <button type="button" class="makbuz-duzenle" title="Düzenle" onClick={() => onDuzenle(h)}>
                {aciklama.slice(0, sonSoz)}
                <span>
                  {aciklama.slice(sonSoz)}
                  <Simge ad="duzenle" kucuk />
                </span>
              </button>
            ) : (
              aciklama
            )}
          </p>
          <p class="makbuz-durum">
            {odendi ? (
              yontemAdi(h.yontem) || 'Ödendi'
            ) : (
              <span class={`durum durum--${durum}`}>{vadeMetni(h.vade, bugun)}</span>
            )}
          </p>
        </div>
        {odendi ? (
          <p class="makbuz-kase">
            <Kase ad="Ödendi" kucuk bas={bas} />
          </p>
        ) : null}
        <p class="makbuz-tutar tutar">{kurusMetni(h.tutar)}</p>
        <div class="makbuz-eylem">
          {odendi ? (
            <button type="button" class="dugme-metin kucuk" aria-describedby={neKimligi} onClick={() => onGeriAl(h)}>
              Geri al
            </button>
          ) : (
            <>
              {hatirlatma ? (
                <a class="dugme dugme--ince" href={hatirlatma.adres} target="_blank" rel="noopener noreferrer" aria-describedby={neKimligi}>
                  <Simge ad={hatirlatma.kanal} kucuk />
                  Hatırlat
                </a>
              ) : null}
              <button
                type="button"
                class={HATIRLATILAN.includes(durum) ? 'dugme dugme--ince dugme--yesil' : 'dugme dugme--ince'}
                aria-describedby={neKimligi}
                onClick={() => onAl(h)}
              >
                Ödeme alındı
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}

let sonYontem = 'havale'; // bir oturumda ödemeler genelde aynı yolla girilir

/** Bekleyen kaydı ödenmiş yapar; eksik tutarda kalan ayrı kayıt olarak bekler. ad: müşterinin bugünkü adı (kartında
 *  düzeltilmiş olabilir). onAlindi(id): kaydedildi. */
export function OdemePenceresi({ hareket: h, ad = '', hareketler, depo, bugun, onKapat, onAlindi }) {
  const id = useId();
  const [tutar, setTutar] = useState(() => kurusGiris(h.tutar));
  const [tarih, setTarih] = useState(bugun);
  const [yontem, setYontem] = useState(sonYontem);
  const [hata, setHata] = useState('');
  const kurus = kurusOku(tutar);
  const eksik = kurus !== null && kurus > 0 && kurus < h.tutar;

  function kaydet(e) {
    e.preventDefault();
    let yeniler;
    try {
      if (tarih > bugun) throw new Error('Ödeme tarihi bugünden sonra olamaz.');
      yeniler = odemeAl(h, { tutar: kurus, tarih, yontem }, new Set(hareketler.map((x) => x.id)));
    } catch (x) {
      setHata(x.message);
      return;
    }
    sonYontem = yontem;
    arkadaYaz(depo.hareketleriYaz({ yaz: yeniler }), 'Ödeme kaydedilemedi');
    const geriAl = () => arkadaYaz(depo.hareketleriYaz({ yaz: [h], sil: yeniler.slice(1).map((x) => x.id) }), 'Ödeme geri alınamadı');
    bildir(`${kurusMetni(kurus)} ödeme kaydedildi.`, { eylem: { ad: 'Geri al', calistir: geriAl } });
    onAlindi?.(h.id);
    onKapat();
  }

  return (
    <Pencere baslik={h.tur === 'gelir' ? 'Ödeme alındı' : 'Ödeme yapıldı'} onKapat={onKapat}>
      <p>
        {ad ? <b>{ad}: </b> : null}
        {h.aciklama || 'Ödeme'} <span class="soluk">(vadesi {gunMetni(h.vade)})</span>
      </p>
      <form class="pencere-form" onSubmit={kaydet} noValidate>
        <div class="alanlar alanlar--dar">
          <div class="alan">
            <label for={`${id}-t`}>Tutar</label>
            <span class="tutar-kutusu">
              <input id={`${id}-t`} type="text" inputMode="decimal" autoComplete="off" value={tutar} onInput={(e) => setTutar(e.currentTarget.value)} />
              <span aria-hidden="true">TL</span>
            </span>
          </div>
          <div class="alan">
            <label for={`${id}-g`}>Ödeme tarihi</label>
            <input id={`${id}-g`} type="date" max={bugun} value={tarih} onInput={(e) => setTarih(e.currentTarget.value)} />
          </div>
        </div>
        {eksik ? <p class="alan-notu">{`Kalan ${kurusMetni(h.tutar - kurus)} bekleyen ödeme olarak durur.`}</p> : null}
        <div class="alan">
          <span id={`${id}-y`}>Nasıl ödendi?</span>
          <div class="cipler" role="group" aria-labelledby={`${id}-y`}>
            {YONTEMLER.map((y) => (
              <button key={y.id} type="button" class="cip" aria-pressed={yontem === y.id} onClick={() => setYontem(yontem === y.id ? '' : y.id)}>
                {y.ad}
              </button>
            ))}
          </div>
        </div>
        <PencereAlti hata={hata}>
          <button type="button" class="dugme" onClick={onKapat}>
            Vazgeç
          </button>
          <button type="submit" class="dugme dugme--yesil">
            Ödemeyi kaydet
          </button>
        </PencereAlti>
      </form>
    </Pencere>
  );
}

/** Ödenmiş kaydı yeniden bekleyene çevirir. */
export function odemeGeriAl(depo, h) {
  arkadaYaz(depo.hareketleriYaz({ yaz: [odemeyiGeriAl(h)] }), 'Ödeme geri alınamadı');
}
