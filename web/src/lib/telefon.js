// Türkiye telefon numaraları (radar/telefon.py karşılığı). Kayıtlardaki numaralar E.164 biçimindedir
// ("+905321234567", "+904441444", yabancı "+442079460958"); telefon() ham biçimleri de çözer.

const RAKAM = /\p{Nd}/u;

/** '+90 (232) 464-10-06', '0532 123 45 67', '444 1 444' -> {e164, ulusal, gorunen, mobil, ozel} | null */
export function telefon(ham) {
  if (!ham) return null;
  const s = String(ham).trim();
  let rakam = Array.from(s).filter((c) => RAKAM.test(c));
  if (!rakam.length) return null;
  let arti = s.startsWith('+');
  if (s.startsWith('00')) {
    rakam = rakam.slice(2);
    arti = true;
  }
  const r = rakam.join('');
  const n = rakam.length;
  let ulusal;
  if (arti) {
    if ((r.startsWith('90') && n === 12) || (r.startsWith('90444') && n === 9)) ulusal = rakam.slice(2).join('');
    else return n >= 8 ? { e164: `+${r}`, ulusal: '', gorunen: `+${r}`, mobil: false, ozel: false } : null;
  } else if (r.startsWith('90') && n === 12) ulusal = rakam.slice(2).join('');
  else if (r.startsWith('0') && n === 11) ulusal = rakam.slice(1).join('');
  else if (n === 10 && '2345789'.includes(rakam[0])) ulusal = r;
  else if (n === 7 && r.startsWith('444')) ulusal = r;
  else return null;

  const u = Array.from(ulusal);
  if (u.length === 7 && ulusal.startsWith('444')) {
    return { e164: `+90${ulusal}`, ulusal, gorunen: `444 ${u[3]} ${u.slice(4).join('')}`, mobil: false, ozel: true };
  }
  if (u.length !== 10) return null;
  const parca = (a, b) => u.slice(a, b).join('');
  return {
    e164: `+90${ulusal}`,
    ulusal,
    gorunen: `0${parca(0, 3)} ${parca(3, 6)} ${parca(6, 8)} ${parca(8, 10)}`,
    mobil: ulusal.startsWith('5'),
    ozel: ['850', '800', '822', '444'].some((o) => ulusal.startsWith(o)),
  };
}

/** Kaydın (t alanı) çözülmüş numaraları. */
export const telefonlar = (kayit) => (kayit?.t || []).map(telefon).filter(Boolean);

/** Önce cep (WhatsApp), sonra çağrı merkezi olmayan sabit hat, yoksa ilk numara. */
export function tercihEdilen(liste) {
  if (!liste?.length) return null;
  return liste.find((t) => t.mobil) || liste.find((t) => !t.ozel) || liste[0];
}

/** Python urllib.parse.quote(s, safe="") ile aynı kodlama. */
export const pyQuote = (s) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** Yalnızca cep numarası için önceden doldurulmuş mesajlı wa.me linki. */
export function whatsappLinki(tel, mesaj) {
  if (!tel?.mobil) return '';
  return `https://wa.me/90${tel.ulusal}` + (mesaj ? `?text=${pyQuote(mesaj)}` : '');
}

export const telLinki = (tel) => (tel ? `tel:${tel.e164}` : '');
