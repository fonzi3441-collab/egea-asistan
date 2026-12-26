import { describe, expect, it } from 'vitest';
import { ayarBirlestir, VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { epostaMi, mailtoLinki, mimeMesaji } from '../src/lib/eposta.js';
import {
  fiyatOzeti, gmailLinki, hatirlatmaLinki, kanallar, kisiselMesaj, odemeHatirlatmasi, teklifEpostasi, whatsappMetni, yerTutucular,
} from '../src/lib/gonderim.js';
import { teklifBaglami } from '../src/lib/teklif.js';
import { indirimUygula, listeFiyatlari, teklifFormu } from '../src/lib/teklifForm.js';

const AYAR = ayarBirlestir(VARSAYILAN_AYAR, {
  ajans: { ad: 'Ege Dijital', yetkili: 'Deniz Örnek', telefon: '0532 000 00 00', e_posta: 'bilgi@ornek.example', web: 'ornek.example' },
});
const KAYIT = {
  id: 'x1', ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', t: ['+902324641006', '+905321234567', '+905321234567'],
  e: ['makas@ornek.example', 'bozuk adres', 'MAKAS@ornek.example'], w: '', so: { Instagram: 'https://instagram.com/makas' },
  pl: {}, dz: {}, il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const LINK = 'https://radar.ornek.example/teklif.html#Kimlik123';
const RET = AYAR.mesaj.ret_satiri;
const form = indirimUygula(teklifFormu(KAYIT, AYAR), listeFiyatlari(KAYIT, AYAR), 10);
const b = teklifBaglami(KAYIT, AYAR, { no: 'TKL-2026-0007', tarih: new Date(2026, 11, 26), form });

describe('kanallar', () => {
  it('geçerli e-postaları ve cep numaralarını bir kez verir', () => {
    const k = kanallar(KAYIT);
    expect(k.epostalar).toEqual(['makas@ornek.example']);
    expect(k.cepler.map((t) => t.gorunen)).toEqual(['0532 123 45 67']);
    expect(kanallar({ t: ['+902324641006'], e: [] })).toEqual({ epostalar: [], cepler: [] });
    expect(kanallar({})).toEqual({ epostalar: [], cepler: [] });
  });
});

describe('mesaj metinleri', () => {
  it('ilk temasta kendini tanıtır, görüşülmüşse konuşmaya, teklif verilmişse önceki teklife bağlanır', () => {
    expect(kisiselMesaj(KAYIT, AYAR)).toBe(
      "Merhaba, ben Deniz Örnek (Ege Dijital). Instagram hesabınız var ama Google'da sizi arayanların ulaşabileceği bir web siteniz görünmüyor. " +
        'Makas Erkek Kuaförü için yapabileceklerimizi ve fiyatlarını kısa bir teklifte topladım.',
    );
    expect(kisiselMesaj({ ...KAYIT, w: 'https://makas.example' }, AYAR, { durum: 'yeni' })).toContain('. Web sitenizi (makas.example) inceledim. ');
    expect(kisiselMesaj(KAYIT, AYAR, { durum: 'gorusuldu' })).toBe(
      'Merhaba, ben Deniz Örnek (Ege Dijital). Konuştuğumuz gibi Makas Erkek Kuaförü için teklifimizi hazırladım.',
    );
    expect(kisiselMesaj(KAYIT, AYAR, { durum: 'teklif' })).toContain('Makas Erkek Kuaförü için hazırladığım teklifi yeniden paylaşıyorum.');
  });

  it('fiyat özeti: indirimde liste fiyatı, sıfır bedel yazılmaz', () => {
    expect(fiyatOzeti(b)).toBe('kurulum 14.300 TL (liste fiyatı 15.900 TL), aylık 710 TL (liste fiyatı 790 TL), KDV hariç');
    const sade = teklifBaglami(KAYIT, ayarBirlestir(AYAR, { teklif: { fiyatlara_kdv_dahil: true } }), {
      no: 'x', form: { ...form, listeGoster: false, fiyatlar: { ...form.fiyatlar, profesyonel: { kurulum: 5000, aylik: 0 } } },
    });
    expect(fiyatOzeti(sade)).toBe('kurulum 5.000 TL, KDV dahil');
  });

  it('WhatsApp metni: mesaj, fiyat, link, geçerlilik ve RET satırı', () => {
    expect(whatsappMetni({ b, mesaj: '  Merhaba.  ', link: LINK, ret: RET })).toBe(
      [
        'Merhaba.',
        '',
        '*Profesyonel paket:* kurulum 14.300 TL (liste fiyatı 15.900 TL), aylık 710 TL (liste fiyatı 790 TL), KDV hariç',
        `Teklifin tamamı: ${LINK}`,
        'TKL-2026-0007 numaralı teklif 10.01.2027 tarihine kadar geçerlidir.',
        '',
        RET,
      ].join('\n'),
    );
    expect(whatsappMetni({ b, mesaj: 'Merhaba.', link: LINK, ret: '' }).endsWith('geçerlidir.')).toBe(true);
  });

  it('e-posta: konu, düz metin ve biçimli hâli aynı bilgiyi verir; işletmeden gelen yazı HTML olarak çalışmaz', () => {
    const kotu = teklifBaglami({ ...KAYIT, ad: 'A<script>alert(1)</script> "B" & C' }, AYAR, { no: 'TKL-2026-0008', form: { ...form, ozelNot: 'İlk ay <b>bedava</b>' } });
    const e = teklifEpostasi({ b, mesaj: 'Merhaba.\nİkinci satır', link: LINK, ret: RET });
    expect(e.konu).toBe('Makas Erkek Kuaförü için dijital çözüm teklifi (TKL-2026-0007)');
    for (const parca of ['Merhaba.', 'Profesyonel paket: kurulum 14.300 TL', LINK, '10.01.2027', 'Deniz Örnek', 'Ege Dijital', '0532 000 00 00', RET]) {
      expect(e.metin, parca).toContain(parca);
    }
    expect(e.metin).not.toContain('*');
    for (const parca of ['Merhaba.<br>İkinci satır', '14.300 TL', '15.900 TL', '7.110 TL', `href="${LINK}"`, 'Deniz Örnek', RET]) expect(e.html, parca).toContain(parca);
    const k = teklifEpostasi({ b: kotu, mesaj: '<img src=x onerror=alert(1)>', link: LINK, ret: RET });
    expect(k.html).not.toMatch(/<script|<img|<b>bedava/i);
    expect(k.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(k.html).toContain('İlk ay &lt;b&gt;bedava&lt;/b&gt;');
  });

  it('yedek yollar: Gmail yazma penceresi seçilen hesapla, yoksa mailto', () => {
    const g = new URL(gmailLinki({ gonderen: 'ajans@ornek.example', alici: 'makas@ornek.example', konu: 'Teklif & fiyat', metin: 'Satır 1\nSatır 2' }));
    expect(g.origin + g.pathname).toBe('https://mail.google.com/mail/');
    expect(Object.fromEntries(g.searchParams)).toEqual({ authuser: 'ajans@ornek.example', view: 'cm', fs: '1', to: 'makas@ornek.example', su: 'Teklif & fiyat', body: 'Satır 1\nSatır 2' });
    expect(new URL(gmailLinki({ gonderen: '', alici: 'a@b.co', konu: 'k', metin: 'm' })).searchParams.has('authuser')).toBe(false);
    expect(mailtoLinki({ alici: 'makas@ornek.example', konu: 'Teklif & fiyat', metin: 'Satır 1\nSatır 2' })).toBe('mailto:makas@ornek.example?subject=Teklif%20%26%20fiyat&body=Sat%C4%B1r%201%0D%0ASat%C4%B1r%202');
  });

  it('ödeme hatırlatması vadeye göre değişir', () => {
    const h = { tutar: 94800, vade: '2027-01-05', aciklama: 'Aylık hizmet, Ocak 2027' };
    const m = (bugun) => odemeHatirlatmasi({ hareket: h, ayar: AYAR, bugun });
    expect(m('2027-01-02')).toBe('Merhaba, 948 TL tutarındaki ödemenizin (Aylık hizmet, Ocak 2027) günü 05.01.2027. Şimdiden hatırlatmak istedim.\nDeniz Örnek, Ege Dijital');
    expect(m('2027-01-05')).toContain('ödemenizin (Aylık hizmet, Ocak 2027) günü bugün.');
    expect(m('2027-01-09')).toContain('05.01.2027 tarihli 948 TL ödemeniz (Aylık hizmet, Ocak 2027) henüz ulaşmadı.');
    expect(m('2027-01-09')).toContain('Ödediyseniz bu mesajı dikkate almayın');
    expect(odemeHatirlatmasi({ hareket: h, ayar: VARSAYILAN_AYAR, bugun: '2027-01-09' })).not.toContain('[');
  });

  it('hatırlatma cep varsa WhatsApp, yoksa e-posta ile gider; ikisi de yoksa link yok', () => {
    const h = { tutar: 94800, vade: '2027-01-05', aciklama: '' };
    const l = (ozet) => hatirlatmaLinki({ hareket: h, ozet, ayar: AYAR, bugun: '2027-01-05' });
    const wa = l({ tel: '+905321234567', eposta: 'makas@ornek.example' });
    expect(wa).toMatchObject({ kanal: 'whatsapp', adres: expect.stringMatching(/^https:\/\/wa\.me\/905321234567\?text=/) });
    expect(decodeURIComponent(wa.adres.split('?text=')[1])).toBe('Merhaba, 948 TL tutarındaki ödemenizin günü bugün.\nDeniz Örnek, Ege Dijital');
    const e = l({ tel: '+902324641006', eposta: 'makas@ornek.example' });
    expect(e.kanal).toBe('eposta');
    const u = new URL(e.adres);
    expect(u.origin).toBe('https://mail.google.com');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ to: 'makas@ornek.example', su: 'Ödeme hatırlatması: 948 TL', body: expect.stringContaining('günü bugün') });
    expect(l({ tel: '+902324641006' })).toBeNull();
    expect(l(undefined)).toBeNull();
  });

  it('doldurulmamış ajans bilgileri adıyla söylenir (teklifte yer tutucu görünmesin)', () => {
    expect(yerTutucular(VARSAYILAN_AYAR)).toEqual(['ajans adı', 'adınız soyadınız', 'telefon', 'e-posta']);
    expect(yerTutucular(AYAR)).toEqual([]);
    expect(yerTutucular(ayarBirlestir(AYAR, { ajans: { telefon: '' } }))).toEqual([]); // boş bırakılan satır belgede çıkmaz
  });
});

describe('MIME iletisi', () => {
  const coz = (metin) => Buffer.from(metin, 'base64').toString('utf8');
  // RFC 2047: art arda gelen kodlu kelimeler arasındaki satır başı yok sayılır, diğer satır başları boşluktur.
  const kelimeCoz = (deger) => deger.replace(/\?=\r\n =\?/g, '?==?').replace(/\r\n /g, ' ').replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, x) => coz(x));
  const uzunKonu = `Şükrü'nün Çiğköftecisi ve Ağaç Ürünleri İmalathanesi için dijital çözüm teklifi (TKL-2026-0007) ${'ğ'.repeat(60)}`;
  const ileti = mimeMesaji({ gonderen: { ad: 'Ege Dijital, Ç', eposta: 'ajans@ornek.example' }, alici: 'makas@ornek.example', konu: uzunKonu, metin: 'Düz ğüşiöç\nsatır', html: '<p>Biçimli ğüşiöç</p>'.repeat(40) });
  const [bas, ...govde] = ileti.split('\r\n\r\n');

  it('başlıklar ASCII, kodlu kelimeler en çok 75 karakter ve harf ortasından bölünmez', () => {
    expect(bas).toMatch(/^[\x20-\x7e\r\n]+$/);
    for (const k of bas.match(/=\?UTF-8\?B\?[^?]*\?=/g)) {
      expect(k.length).toBeLessThanOrEqual(75);
      expect(coz(k.slice(10, -2))).not.toContain('\uFFFD');
    }
    const basliklar = Object.fromEntries(bas.replace(/\r\n /g, '\u0000').split('\r\n').map((s) => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 2).replaceAll('\u0000', '\r\n ')]));
    expect(kelimeCoz(basliklar.Subject)).toBe(uzunKonu);
    expect(kelimeCoz(basliklar.From)).toBe('Ege Dijital, Ç <ajans@ornek.example>');
    expect(basliklar.To).toBe('makas@ornek.example');
    expect(basliklar['MIME-Version']).toBe('1.0');
  });

  it('düz metin ve HTML parçaları birlikte gider', () => {
    const sinir = /boundary="([^"]+)"/.exec(bas)[1];
    const parcalar = govde.join('\r\n\r\n').split(`--${sinir}`).slice(1, -1).map((p) => p.split('\r\n\r\n'));
    expect(parcalar.map(([h]) => /Content-Type: ([^;]+)/.exec(h)[1])).toEqual(['text/plain', 'text/html']);
    expect(coz(parcalar[0][1])).toBe('Düz ğüşiöç\r\nsatır');
    expect(coz(parcalar[1][1])).toContain('Biçimli ğüşiöç');
    for (const satir of ileti.split('\r\n')) expect(satir.length).toBeLessThanOrEqual(78);
  });

  it('başlığa ek alıcı ya da satır sokulamaz', () => {
    const temel = { gonderen: { ad: 'A', eposta: 'a@ornek.example' }, alici: 'b@ornek.example', konu: 'k', metin: 'm', html: 'h' };
    for (const alici of ['b@ornek.example\r\nBcc: c@ornek.example', 'b@ornek.example, c@ornek.example', '<b@ornek.example>', 'b@ornek', '']) {
      expect(() => mimeMesaji({ ...temel, alici }), alici).toThrow('Alıcı e-posta adresi geçerli değil.');
    }
    const i = mimeMesaji({ ...temel, konu: 'Merhaba\r\nBcc: c@ornek.example' });
    expect(i).not.toMatch(/^Bcc:/m);
    expect(epostaMi('a.b+c@alt.ornek.example')).toBe(true);
    expect(epostaMi('a b@ornek.example')).toBe(false);
  });
});
