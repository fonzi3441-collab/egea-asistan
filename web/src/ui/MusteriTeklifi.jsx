// Müşterinin linkten açtığı sayfa: teklif belgesi, onay ve iletişim. Uygulamadan ayrıdır: ekibin hiçbir bilgisi yok,
// uygulamanın adı geçmez, Firebase kitaplığı ve yazı tipi yüklenmez.
import { useEffect, useState } from 'preact/hooks';
import { paylasimOku } from '../depo/paylasimOku.js';
import { epostaMi, mailtoLinki } from '../lib/eposta.js';
import { gunMetni, gunYaz } from '../lib/gun.js';
import { paylasimCoz } from '../lib/paylasim.js';
import { telefon, telLinki, whatsappLinki } from '../lib/telefon.js';
import { TeklifBelgesi } from './TeklifBelgesi.jsx';

/** Ajansa yazma linki: cep numarası varsa WhatsApp, yoksa e-posta; ikisi de yoksa boş. */
function yazmaLinki(ajans, konu, metin) {
  const tel = telefon(ajans.telefon);
  if (tel?.mobil) return whatsappLinki(tel, metin);
  return epostaMi(ajans.e_posta) ? mailtoLinki({ alici: ajans.e_posta, konu, metin }) : '';
}

function Durum({ baslik, children }) {
  return (
    <main class="mt-durum">
      <h1>{baslik}</h1>
      {children}
    </main>
  );
}

function AcikTeklif({ teklif: { no, gecerlilik, b }, bugun }) {
  const [paketId, setPaketId] = useState(b.onerilen.id);
  const bitti = gecerlilik < bugun;
  const paket = b.paketler.find((p) => p.id === paketId);
  const tel = telefon(b.ajans.telefon);
  const yaz = bitti
    ? yazmaLinki(b.ajans, `${no} numaralı teklif için güncel fiyat`, `Merhaba, ${no} numaralı teklifin süresi dolmuş. Güncel fiyatlarla yeni bir teklif rica ederim.\n${b.firma}`)
    : yazmaLinki(b.ajans, `${no} numaralı teklif onayı`, `Merhaba, ${no} numaralı teklifinizi inceledim. ${paket.ad} paketle başlamak istiyorum.\n${b.firma}`);

  useEffect(() => {
    document.title = `${b.firma} için teklif (${no})`; // PDF'e yazdırınca dosyanın adı da bu olur
  }, [b.firma, no]);

  return (
    <>
      <main class="mt-sayfa">
        <p class="mt-ust">
          <button type="button" class="mt-yazdir" onClick={() => window.print()}>
            Yazdır / PDF
          </button>
        </p>
        {bitti ? <p class="mt-uyari">Bu teklifin süresi {gunMetni(gecerlilik)} tarihinde doldu. Fiyatlar değişmiş olabilir.</p> : null}
        <div class="teklif-onizleme">
          <TeklifBelgesi b={b} />
        </div>
      </main>
      <div class="mt-cubuk" role="region" aria-label="Teklifi yanıtlayın">
        <div class="mt-cubuk-ic">
          {bitti || !yaz ? null : (
            <label class="mt-paket">
              <span>Paket</span>
              <select value={paketId} onChange={(e) => setPaketId(e.currentTarget.value)}>
                {b.paketler.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.ad}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tel ? (
            <a class="mt-dugme" href={telLinki(tel)}>
              Ara
            </a>
          ) : null}
          {yaz ? (
            <a class="mt-dugme mt-dugme--ana" href={yaz} target="_blank" rel="noopener">
              {bitti ? 'Güncel teklif iste' : 'Teklifi onaylıyorum'}
            </a>
          ) : null}
        </div>
      </div>
    </>
  );
}

export function MusteriTeklifi({ id, oku = paylasimOku, bugun = gunYaz() }) {
  const [sonuc, setSonuc] = useState({ durum: 'bekliyor' });
  const [deneme, setDeneme] = useState(0);
  useEffect(() => {
    let iptal = false;
    setSonuc({ durum: 'bekliyor' });
    oku(id).then(
      (belge) => {
        const teklif = paylasimCoz(belge);
        if (!iptal) setSonuc(teklif ? { durum: 'acik', teklif } : { durum: 'yok' });
      },
      () => !iptal && setSonuc({ durum: 'hata' }),
    );
    return () => {
      iptal = true;
    };
  }, [id, deneme, oku]);

  if (sonuc.durum === 'acik') return <AcikTeklif key={id} teklif={sonuc.teklif} bugun={bugun} />;
  if (sonuc.durum === 'yok') {
    return (
      <Durum baslik="Bu teklif yayında değil">
        <p>Link eksik kopyalanmış ya da teklif kaldırılmış olabilir. Size linki gönderen kişiden güncel teklifi isteyin.</p>
      </Durum>
    );
  }
  if (sonuc.durum === 'hata') {
    return (
      <Durum baslik="Teklif açılamadı">
        <p>İnternet bağlantınızı kontrol edip yeniden deneyin.</p>
        <button type="button" class="mt-dugme mt-dugme--ana" onClick={() => setDeneme((n) => n + 1)}>
          Yeniden dene
        </button>
      </Durum>
    );
  }
  return (
    <main class="mt-durum" aria-busy="true">
      <p role="status">Teklif açılıyor…</p>
    </main>
  );
}
