// Ajansın web sitesindeki formdan gelen başvurular (site/). Ekip bunları Takip ekranında görür ve takibe alır.
import { sektor } from './sektor.js';
import { NOT_SINIRI, takipOzeti } from './takip.js';
import { telefon } from './telefon.js';

/** Depodaki belge ya da kayıt → {id, ad, isletme, telefon, sektor, yer, not, zaman: Date|null} */
export const basvuruNesnesi = (id, d, zaman) => ({
  id, ad: d.ad ?? '', isletme: d.isletme ?? '', telefon: d.telefon ?? '', sektor: d.sektor ?? '', yer: d.yer ?? '', not: d.not ?? '', zaman,
});

/** Takip kaydının işletme özeti. */
export const basvuruOzeti = (b) =>
  takipOzeti({
    ad: b.isletme,
    sektor: sektor(b.sektor).id,
    tel: telefon(b.telefon)?.e164 ?? b.telefon,
    ilce: b.yer,
  });

export const basvuruNotu = (b) => `Web sitesinden başvurdu: ${b.ad}. ${b.not}`.trim().slice(0, NOT_SINIRI);
