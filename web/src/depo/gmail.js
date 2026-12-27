// Teklifi gönderen kişinin seçtiği Google hesabından gönderir (Gmail API). Tarayıcıdan, sunucusuz çalışır: Google penceresinden alınan
// jeton yalnız bellekte durur ve yaklaşık bir saat geçerlidir; süre dolunca bir tıkla yeniden bağlanılır.
import { base64url, mimeMesaji } from '../lib/eposta.js';

const GONDER = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const JETON_SURESI = 50 * 60_000; // Google 60 dakika verir; gönderirken dolmasın

/** kod: 'kapali' | 'izin' | 'oturum' | 'hesap' | 'alici' | 'gmail-yok' | 'sinir' | 'ag' | 'pencere' | 'vazgecildi' |
 *  'bilinmeyen'. baglanti: sorunun giderileceği sayfa (varsa). */
export class GmailHatasi extends Error {
  constructor(kod, mesaj, baglanti = '') {
    super(mesaj);
    this.name = 'GmailHatasi';
    this.kod = kod;
    this.baglanti = baglanti;
  }
}

const AG = () => new GmailHatasi('ag', "Google'a ulaşılamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.");
const IZIN = () =>
  new GmailHatasi('izin', "E-posta gönderme izni verilmedi. Yeniden bağlanın ve Google penceresinde \"adınıza e-posta gönderme\" kutusunu işaretleyin.");

function pencereHatasi(h, projeId) {
  switch (h?.code) {
    case 'auth/popup-blocked':
      return new GmailHatasi('pencere', 'Tarayıcı Google penceresini engelledi. Adres çubuğundan bu siteye pencere açma izni verip yeniden deneyin.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return new GmailHatasi(
        'vazgecildi',
        'Google penceresi tamamlanmadan kapandı. Pencerede "Erişim engellendi" yazdıysa uygulamayı Google Cloud\'da yayınlayın ya da hesabı test kullanıcısı olarak ekleyin.',
        `https://console.cloud.google.com/auth/audience?project=${projeId}`,
      );
    case 'auth/network-request-failed':
      return AG();
    default:
      return new GmailHatasi('bilinmeyen', `Google hesabı bağlanamadı (${h?.code ?? h?.message ?? h}).`);
  }
}

function yanitHatasi(durum, govde, projeId) {
  const e = govde?.error ?? {};
  const nedenler = [...(e.errors ?? []), ...(e.details ?? [])].map((x) => x?.reason);
  const biri = (...l) => l.some((x) => nedenler.includes(x));
  if (durum === 401) return new GmailHatasi('oturum', 'Gmail bağlantısının süresi doldu. Yeniden bağlanıp gönderin.');
  if (biri('accessNotConfigured', 'SERVICE_DISABLED')) {
    return new GmailHatasi(
      'kapali',
      'Gmail gönderimi Google projenizde henüz açık değil. Açılan sayfada "Etkinleştir"e bir kez basın, birkaç dakika sonra yeniden gönderin.',
      `https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${projeId}`,
    );
  }
  if (biri('insufficientPermissions', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT')) return IZIN();
  if (durum === 429 || biri('rateLimitExceeded', 'userRateLimitExceeded', 'dailyLimitExceeded', 'quotaExceeded')) {
    return new GmailHatasi('sinir', "Gmail'in gönderim sınırına ulaşıldı. Bir süre sonra yeniden deneyin.");
  }
  if (durum === 400 && biri('failedPrecondition')) return new GmailHatasi('gmail-yok', "Seçilen Google hesabında Gmail yok. Gmail'i olan bir hesap bağlayın.");
  if (durum === 400) return new GmailHatasi('alici', 'Gmail iletiyi kabul etmedi. Alıcı adresini kontrol edin.');
  return new GmailHatasi('bilinmeyen', `Gmail iletiyi gönderemedi (${durum}${e.message ? `: ${e.message}` : ''}).`);
}

/** pencereAc(eposta) -> {eposta, jeton}: Google hesap penceresi (firebase.js). */
export function gmailGonderici({ pencereAc, projeId, getir = (...a) => globalThis.fetch(...a), saat = () => Date.now() }) {
  const oturumlar = new Map(); // eposta -> {jeton, son}: hesaplar arasında geçilince öteki de bağlı kalır
  const kucult = (e) => String(e ?? '').trim().toLowerCase();
  const suruyor = (o) => Boolean(o && o.son > saat());
  const bagli = (eposta = '') => (eposta ? suruyor(oturumlar.get(kucult(eposta))) : [...oturumlar.values()].some(suruyor));

  return {
    /** Bu adresle (verilmezse herhangi bir hesapla) hemen gönderilebilir mi? */
    bagli,

    /** Google penceresini açar; bağlanan adresi döndürür. eposta verilirse başka hesap kabul edilmez. */
    async bagla(eposta = '') {
      let s;
      try {
        s = await pencereAc(eposta);
      } catch (h) {
        throw pencereHatasi(h, projeId);
      }
      const gelen = kucult(s.eposta);
      if (eposta && gelen !== kucult(eposta)) {
        throw new GmailHatasi('hesap', `Gönderen adresi ${kucult(eposta)}, ama pencerede ${gelen} seçildi. Aynı hesabı seçin ya da önce "Başka hesap seç" ile gönderen adresini değiştirin.`);
      }
      if (!s.jeton) throw IZIN();
      oturumlar.set(gelen, { jeton: s.jeton, son: saat() + JETON_SURESI });
      return gelen;
    },

    /** Uygulamadan çıkılınca: bu sekmeyi sonra açan kişi önceki kişinin hesabından gönderemesin. */
    unut: () => oturumlar.clear(),

    /** ileti: {gonderen: {ad, eposta}, alici, konu, metin, html} */
    async gonder(ileti) {
      const gonderen = kucult(ileti.gonderen.eposta);
      if (!bagli(gonderen)) throw new GmailHatasi('oturum', 'Gmail bağlı değil. Önce gönderen hesabı bağlayın.');
      const govde = JSON.stringify({ raw: base64url(mimeMesaji(ileti)) });
      let yanit;
      try {
        yanit = await getir(GONDER, { method: 'POST', headers: { authorization: `Bearer ${oturumlar.get(gonderen).jeton}`, 'content-type': 'application/json' }, body: govde });
      } catch {
        throw AG();
      }
      const sonuc = await yanit.json().catch(() => null);
      if (yanit.ok) return sonuc ?? {};
      const hata = yanitHatasi(yanit.status, sonuc, projeId);
      if (hata.kod === 'oturum' || hata.kod === 'izin') oturumlar.delete(gonderen);
      throw hata;
    },
  };
}
