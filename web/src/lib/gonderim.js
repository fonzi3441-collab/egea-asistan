// Teklifin gönderileceği kanallar ve gönderilen metinler: WhatsApp mesajı, e-posta, ödeme hatırlatması.
import { epostaMi } from './eposta.js';
import { gunMetni } from './gun.js';
import { durumCumlesi } from './mesaj.js';
import { guzelAd, ilkBuyuk } from './metin.js';
import { kurusMetni } from './para.js';
import { telefon, telefonlar, whatsappLinki } from './telefon.js';

/** İşletmeye teklif gönderilebilecek adresler: geçerli e-postalar ve cep numaraları (WhatsApp). ozet: takipteki özet;
 *  oraya elle yazılmış adres ve numara başa gelir. */
export function kanallar(kayit, ozet = null) {
  const epostalar = [...new Set([ozet?.eposta, ...(kayit?.e ?? [])].map((e) => String(e ?? '').trim().toLowerCase()).filter(epostaMi))];
  const numaralar = [telefon(ozet?.tel), ...telefonlar(kayit)].filter((t) => t?.mobil);
  return { epostalar, cepler: [...new Map(numaralar.map((t) => [t.e164, t])).values()] };
}

const AJANS_ALANLARI = [['ad', 'ajans adı'], ['yetkili', 'adınız soyadınız'], ['telefon', 'telefon'], ['e_posta', 'e-posta']];
const yerTutucuMu = (v) => String(v ?? '').startsWith('[');

/** Ayarlarda hâlâ "[Telefonunuz]" gibi duran alanların adları: müşteriye böyle gitmemeli. */
export const yerTutucular = (ayar) => AJANS_ALANLARI.filter(([k]) => yerTutucuMu(ayar.ajans[k])).map(([, ad]) => ad);

const KONUSULAN = ['gorusuldu', 'olumlu', 'kazanildi'];

/** Teklifin başındaki kısa mesaj; gönderen değiştirebilir. İlk temasta tespitle başlar. */
export function kisiselMesaj(kayit, ayar, takip = null) {
  const { ad: ajans, yetkili } = ayar.ajans;
  const firma = guzelAd(kayit.ad);
  const bas = `Merhaba, ben ${yetkili} (${ajans}).`;
  if (KONUSULAN.includes(takip?.durum)) return `${bas} Konuştuğumuz gibi ${firma} için teklifimizi hazırladım.`;
  if (takip?.durum === 'teklif') return `${bas} ${firma} için hazırladığım teklifi yeniden paylaşıyorum. Sorunuz olursa bu mesajı yanıtlamanız yeterli.`;
  const tespit = kayit.eksik ? '' : ` ${ilkBuyuk(durumCumlesi(kayit))}.`;
  return `${bas}${tespit} ${firma} için yapabileceklerimizi ve fiyatlarını kısa bir teklifte topladım.`;
}

const tutar = (ad, metin, liste) => `${ad} ${metin}${liste ? ` (liste fiyatı ${liste})` : ''}`;
const kdvMetni = (b) => (b.teklif.kdvDahil ? 'KDV dahil' : 'KDV hariç');

/** Önerilen paketin fiyatı tek satırda: "kurulum 14.300 TL, aylık 710 TL, KDV hariç". */
export function fiyatOzeti(b) {
  const p = b.onerilen;
  return [
    p.kurulum ? tutar('kurulum', p.kurulum_metin, p.liste_kurulum) : '',
    p.aylik ? tutar('aylık', p.aylik_metin, p.liste_aylik) : '',
    kdvMetni(b),
  ].filter(Boolean).join(', ');
}

const gecerlilikCumlesi = (b) => `${b.teklif.no} numaralı teklif ${b.teklif.gecerlilik} tarihine kadar geçerlidir.`;

/** WhatsApp mesajı (yıldız arası kalın görünür). ret: ayarlardaki RET satırı. */
export function whatsappMetni({ b, mesaj, link, ret = '' }) {
  return [
    mesaj.trim(), '', `*${b.onerilen.ad} paket:* ${fiyatOzeti(b)}`, `Teklifin tamamı: ${link}`, gecerlilikCumlesi(b), ...(ret ? ['', ret] : []),
  ].join('\n');
}

const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const kacir = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => HTML[c]);

const imzaSatirlari = ({ yetkili, unvan, ad, telefon, e_posta, web }) => [yetkili, unvan, ad, telefon, e_posta, web].filter(Boolean);

function epostaHtml({ b, mesaj, link, ret }) {
  const yazi = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const hucre = `${yazi}font-size:14px;line-height:20px;padding:10px 12px;border-top:1px solid #d5dee7;`;
  const fiyat = (metin, liste) => `${liste ? `<s style="color:#5b6875">${kacir(liste)}</s><br>` : ''}<b>${kacir(metin)}</b>`;
  const satirlar = b.paketler
    .map((p) => {
      const zemin = p.onerilen ? 'background:#e8eff8;' : '';
      return `<tr><td style="${hucre}${zemin}">${p.onerilen ? `<b>${kacir(p.ad)}</b><br><span style="color:#12356b">Önerimiz</span>` : kacir(p.ad)}</td><td align="right" style="${hucre}${zemin}">${fiyat(p.kurulum_metin, p.liste_kurulum)}</td><td align="right" style="${hucre}${zemin}">${fiyat(p.aylik_metin, p.liste_aylik)}</td></tr>`;
    })
    .join('');
  const baslik = `${yazi}font-size:13px;color:#4a5866;padding:0 12px 6px;`;
  const p = (icerik, ek = '') => `<p style="${yazi}font-size:15px;line-height:23px;margin:0 0 16px;${ek}">${icerik}</p>`;
  return `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${kacir(b.firma)} için teklif</title></head>
<body style="margin:0;padding:0;background:#e9eef3;color:#17212e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef3"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff">
<tr><td style="${yazi}background:#12356b;color:#ffffff;padding:20px 24px;font-size:21px;font-weight:700">${kacir(b.ajans.ad)}${b.ajans.slogan ? `<div style="font-size:13px;font-weight:400;padding-top:4px">${kacir(b.ajans.slogan)}</div>` : ''}</td></tr>
<tr><td style="padding:24px 24px 8px">
${p(kacir(mesaj.trim()).replace(/\r\n|\r|\n/g, '<br>'))}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-bottom:1px solid #d5dee7">
<tr><td style="${baslik}">Paket</td><td align="right" style="${baslik}">Kurulum</td><td align="right" style="${baslik}">Aylık</td></tr>
${satirlar}</table>
${p(b.teklif.kdvDahil ? 'Fiyatlara KDV dahildir.' : `Fiyatlara KDV (%${kacir(b.teklif.kdvOrani)}) dahil değildir.`, 'font-size:13px;line-height:19px;color:#4a5866;')}
${b.ozelNot ? p(kacir(b.ozelNot).replace(/\r\n|\r|\n/g, '<br>'), 'border-left:3px solid #12356b;padding-left:12px;') : ''}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="background:#12356b"><a href="${kacir(link)}" style="${yazi}display:inline-block;padding:13px 22px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none">Teklifin tamamını aç</a></td></tr></table>
${p(kacir(gecerlilikCumlesi(b)))}
${p(imzaSatirlari(b.ajans).map(kacir).join('<br>'))}
${ret ? p(kacir(ret), 'font-size:12px;line-height:18px;color:#5b6875;') : ''}
</td></tr></table></td></tr></table></body></html>`;
}

/** {konu, metin, html}: düz metin okuyan posta kutusu da aynı bilgiyi görür. */
export function teklifEpostasi({ b, mesaj, link, ret = '' }) {
  return {
    konu: `${b.firma} için dijital çözüm teklifi (${b.teklif.no})`,
    metin: [
      mesaj.trim(), '', `${b.onerilen.ad} paket: ${fiyatOzeti(b)}`, ...(b.ozelNot ? [b.ozelNot] : []), `Teklifin tamamı: ${link}`, gecerlilikCumlesi(b),
      '', ...imzaSatirlari(b.ajans), ...(ret ? ['', ret] : []),
    ].join('\n'),
    html: epostaHtml({ b, mesaj, link, ret }),
  };
}

/** Hesap bağlı değilken: Gmail'in yazma penceresi, istenen hesapla ve metin dolu açılır. */
export function gmailLinki({ gonderen, alici, konu, metin }) {
  const u = new URL('https://mail.google.com/mail/');
  if (gonderen) u.searchParams.set('authuser', gonderen);
  for (const [k, v] of Object.entries({ view: 'cm', fs: '1', to: alici, su: konu, body: metin })) u.searchParams.set(k, v);
  return u.href;
}

/** Vadesi gelen ödeme için müşteriye yazılacak kısa mesaj. */
export function odemeHatirlatmasi({ hareket: h, ayar, bugun }) {
  const para = kurusMetni(h.tutar);
  const ne = h.aciklama ? ` (${h.aciklama})` : '';
  const metin =
    h.vade < bugun
      ? `Merhaba, ${gunMetni(h.vade)} tarihli ${para} ödemeniz${ne} henüz ulaşmadı. Uygun olduğunuzda tamamlayabilir misiniz? Ödediyseniz bu mesajı dikkate almayın, teşekkürler.`
      : h.vade === bugun
        ? `Merhaba, ${para} tutarındaki ödemenizin${ne} günü bugün.`
        : `Merhaba, ${para} tutarındaki ödemenizin${ne} günü ${gunMetni(h.vade)}. Şimdiden hatırlatmak istedim.`;
  const imza = [ayar.ajans.yetkili, ayar.ajans.ad].filter((x) => x && !yerTutucuMu(x)).join(', ');
  return imza ? `${metin}\n${imza}` : metin;
}

/** Hatırlatmayı açan link: cep numarası varsa WhatsApp, yoksa Gmail'in yazma penceresi. İkisi de yoksa null. */
export function hatirlatmaLinki({ hareket, ozet, ayar, bugun }) {
  const metin = odemeHatirlatmasi({ hareket, ayar, bugun });
  const { cepler, epostalar } = kanallar(null, ozet);
  if (cepler.length) return { kanal: 'whatsapp', adres: whatsappLinki(cepler[0], metin) };
  if (!epostalar.length) return null;
  return {
    kanal: 'eposta',
    adres: gmailLinki({ gonderen: ayar.gonderim?.eposta, alici: epostalar[0], konu: `Ödeme hatırlatması: ${kurusMetni(hareket.tutar)}`, metin }),
  };
}
