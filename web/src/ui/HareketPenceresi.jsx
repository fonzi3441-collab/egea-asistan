// Gelir ya da gider girme ve düzeltme penceresi. Muhasebe ekranı ve müşteri kartı ("Ödeme ekle") kullanır.
import { useId, useState } from 'preact/hooks';
import { ayAdi, ayAnahtari, ayKaydir, gunMi } from '../lib/gun.js';
import { durumSec, formdanHareketler, hareketFormu, kategoriSec, KDV_ORANLARI, yeniHareketFormu } from '../lib/hareketForm.js';
import { kategorileri, TEKRAR_SINIRI, tekrarinDevami, YONTEMLER } from '../lib/muhasebe.js';
import { kdvAyir, kurusMetni, kurusOku } from '../lib/para.js';
import { musteriAdresi } from './islemler.js';
import { arkadaYaz, bildir, Pencere, PencereAlti } from './parcalar.jsx';

const DURUMLAR = {
  gelir: [['odendi', 'Alındı'], ['bekliyor', 'Alınacak']],
  gider: [['odendi', 'Ödendi'], ['bekliyor', 'Ödenecek']],
};
const ADLAR = {
  gelir: { ekle: 'Gelir ekle', kaydet: 'Geliri ekle', duzenle: 'Geliri düzenle' },
  gider: { ekle: 'Gider ekle', kaydet: 'Gideri ekle', duzenle: 'Gideri düzenle' },
  odeme: { ekle: 'Ödeme ekle', kaydet: 'Ödemeyi ekle', duzenle: 'Ödemeyi düzenle' },
};

function tekrarOzeti(f) {
  const adet = Number(f.adet);
  if (!gunMi(f.gun) || !Number.isInteger(adet) || adet < 2 || adet > TEKRAR_SINIRI) return '';
  const ilk = ayAnahtari(f.gun);
  return `${ayAdi(ilk)} ile ${ayAdi(ayKaydir(ilk, adet - 1))} arasında ${adet} kayıt açılır.${f.durum === 'odendi' ? ' İlki ödendi, kalanı bekliyor olarak yazılır.' : ''}`;
}

/** hareket: düzenlenen kayıt (yoksa yeni). musteri: müşteri kartından açılınca {id, ad, kdvOrani}. musteriler: gelirin
 *  bağlanabileceği müşteriler [{id, ad}]. onYazildi(kayitlar, eski): kaydedildi; silmede çağrılmaz. */
export function HareketPenceresi({ tur, hareket: eski = null, musteri = null, musteriler = [], hareketler, depo, ayar, bugun, onYazildi, onKapat }) {
  const id = useId();
  const [f, setF] = useState(() => (eski ? hareketFormu(eski) : yeniHareketFormu({ tur, ayar, bugun, musteri })));
  const [hata, setHata] = useState('');
  const ad = ADLAR[musteri ? 'odeme' : tur];
  const alan = (a) => (e) => setF({ ...f, [a]: e.currentTarget.value });
  const odendi = f.durum === 'odendi';
  const kdv = kdvAyir(kurusOku(f.tutar) ?? 0, Number(f.kdvOrani));
  const devami = eski ? tekrarinDevami(hareketler, eski) : [];
  const planli = Boolean(eski && eski.kaynak !== 'elle'); // sözleşmeden gelen ödeme başka müşteriye geçirilemez
  const bagli = f.musteriId && musteriler.some((m) => m.id === f.musteriId);
  const secenekler = !f.musteriId || bagli ? musteriler : [...musteriler, { id: f.musteriId, ad: eski?.musteriAd }];
  const oranlar = [...new Set([...KDV_ORANLARI, Number(f.kdvOrani)])].sort((a, b) => a - b);

  function kaydet(e) {
    e.preventDefault();
    let yeniler;
    try {
      yeniler = formdanHareketler(f, { tur, eski, bugun, musteriAdi: (mid) => (musteri?.id === mid ? musteri.ad : musteriler.find((m) => m.id === mid)?.ad) });
    } catch (x) {
      setHata(x.message);
      return;
    }
    arkadaYaz(depo.hareketleriYaz({ yaz: yeniler }), 'Kayıt yazılamadı');
    onYazildi(yeniler, eski);
    onKapat();
  }

  function sil(kayitlar) {
    arkadaYaz(depo.hareketleriYaz({ sil: kayitlar.map((h) => h.id) }), 'Kayıt silinemedi');
    const geriAl = () => arkadaYaz(depo.hareketleriYaz({ yaz: kayitlar }), 'Kayıt geri alınamadı');
    bildir(kayitlar.length > 1 ? `${kayitlar.length} kayıt silindi.` : 'Kayıt silindi.', { eylem: { ad: 'Geri al', calistir: geriAl } });
    onKapat();
  }

  return (
    <Pencere baslik={eski ? ad.duzenle : ad.ekle} onKapat={onKapat}>
      <form class="pencere-form" onSubmit={kaydet} noValidate>
        <div class="alanlar tutar-satiri">
          <div class="alan">
            <label for={`${id}-t`}>Tutar (KDV dahil)</label>
            <span class="tutar-kutusu">
              <input id={`${id}-t`} type="text" inputMode="decimal" autoComplete="off" value={f.tutar} onInput={alan('tutar')} data-ilk-odak={eski ? undefined : ''} />
              <span aria-hidden="true">TL</span>
            </span>
          </div>
          <div class="alan">
            <label for={`${id}-k`}>KDV oranı</label>
            <select id={`${id}-k`} value={String(f.kdvOrani)} onChange={(e) => setF({ ...f, kdvOrani: Number(e.currentTarget.value), kdvElle: true })}>
              {oranlar.map((o) => (
                <option key={o} value={String(o)}>
                  {o ? `%${o}` : 'KDV yok'}
                </option>
              ))}
            </select>
          </div>
          {kdv.kdv ? <p class="alan-notu">{`${kurusMetni(kdv.net)} + ${kurusMetni(kdv.kdv)} KDV`}</p> : null}
        </div>
        <div class="alan">
          <label for={`${id}-c`}>Kategori</label>
          <select id={`${id}-c`} value={f.kategori} onChange={(e) => setF(kategoriSec(f, e.currentTarget.value, ayar))}>
            {f.kategori ? null : <option value="">Seçin</option>}
            {kategorileri(tur).map((k) => (
              <option key={k.id} value={k.id}>
                {k.ad}
              </option>
            ))}
          </select>
        </div>
        {tur === 'gelir' && !musteri && !planli && secenekler.length ? (
          <div class="alan">
            <label for={`${id}-m`}>Müşteri</label>
            <select id={`${id}-m`} value={f.musteriId} onChange={alan('musteriId')}>
              <option value="">Müşteriye bağlı değil</option>
              {secenekler.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ad}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {bagli && !musteri ? (
          <p class="hareket-musterisi">
            {planli ? <b>{musteriler.find((m) => m.id === f.musteriId).ad}</b> : null}
            <a href={musteriAdresi(f.musteriId)}>Müşteri kartını aç</a>
          </p>
        ) : null}
        <div class="alan">
          <label for={`${id}-a`}>Açıklama</label>
          <input id={`${id}-a`} type="text" autoComplete="off" maxLength={500} value={f.aciklama} onInput={alan('aciklama')} />
        </div>
        <div class="secenekler" role="group" aria-label="Ödeme durumu">
          {DURUMLAR[tur].map(([deger, etiket]) => (
            <button key={deger} type="button" aria-pressed={f.durum === deger} onClick={() => setF(durumSec(f, deger, { eski, bugun }))}>
              {etiket}
            </button>
          ))}
        </div>
        <div class="alan">
          <label for={`${id}-g`}>{odendi ? 'Ödeme tarihi' : 'Vade'}</label>
          <input id={`${id}-g`} type="date" max={odendi ? bugun : undefined} value={f.gun} onInput={alan('gun')} />
        </div>
        {odendi ? (
          <div class="alan">
            <span id={`${id}-y`}>Nasıl ödendi?</span>
            <div class="cipler" role="group" aria-labelledby={`${id}-y`}>
              {YONTEMLER.map((y) => (
                <button key={y.id} type="button" class="cip" aria-pressed={f.yontem === y.id} onClick={() => setF({ ...f, yontem: f.yontem === y.id ? '' : y.id })}>
                  {y.ad}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {eski ? null : (
          <div class="tekrar">
            <label class="onay-kutusu">
              <input type="checkbox" checked={f.tekrar} onChange={(e) => setF({ ...f, tekrar: e.currentTarget.checked })} />
              Her ay tekrarla
            </label>
            {f.tekrar ? (
              <div class="acilir">
                <div class="tekrar-ic">
                  <div class="alan">
                    <label for={`${id}-n`}>Kaç ay?</label>
                    <input id={`${id}-n`} type="number" inputMode="numeric" min="2" max={TEKRAR_SINIRI} value={f.adet} onInput={alan('adet')} />
                  </div>
                  <p class="alan-notu">{tekrarOzeti(f)}</p>
                </div>
              </div>
            ) : null}
          </div>
        )}
        {devami.length ? (
          <p class="tekrar-notu">
            Bu kayıt her ay tekrarlanıyor.
            <button type="button" class="dugme-metin hata-metni" onClick={() => sil([eski, ...devami])}>
              {`Sonraki ${devami.length} ayla birlikte sil`}
            </button>
          </p>
        ) : null}
        <PencereAlti hata={hata}>
          {eski ? (
            <span class="sola">
              <button type="button" class="dugme dugme--kirmizi" onClick={() => sil([eski])}>
                Sil
              </button>
            </span>
          ) : null}
          <button type="button" class="dugme" onClick={onKapat}>
            Vazgeç
          </button>
          <button type="submit" class={eski ? 'dugme dugme--ana' : 'dugme dugme--yesil'}>
            {eski ? 'Kaydet' : ad.kaydet}
          </button>
        </PencereAlti>
      </form>
    </Pencere>
  );
}
