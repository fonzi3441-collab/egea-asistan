// Takvim günleri "YYYY-AA-GG" metnidir: saat dilimi ve yaz saati bir vadeyi bir gün kaydıramaz.
// Metin sıralaması tarih sıralamasıyla aynıdır, doğrudan < ve > ile karşılaştırılır.

const GUN = 86_400_000;
const iki = (n) => String(n).padStart(2, '0');
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const parcala = (gun) => gun.split('-').map(Number);
const birlestir = (y, a, g) => `${String(y).padStart(4, '0')}-${iki(a)}-${iki(g)}`;
const utc = (gun) => {
  const [y, a, g] = parcala(gun);
  return Date.UTC(y, a - 1, g);
};
const utcden = (ms) => {
  const d = new Date(ms);
  return birlestir(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
};
const ayinGunSayisi = (y, a) => new Date(Date.UTC(y, a, 0)).getUTCDate();

/** Kullanıcının yerel günü. */
export const gunYaz = (d = new Date()) => birlestir(d.getFullYear(), d.getMonth() + 1, d.getDate());

/** Bu yüzyılın bir günü mü? Tarih kutusunda yılı yarım yazılmış gün ("0202-12-26") kabul edilmez. */
export const gunMi = (v) => /^20\d{2}-\d{2}-\d{2}$/.test(v ?? '') && utcden(utc(v)) === v;

export const gunEkle = (gun, n) => utcden(utc(gun) + n * GUN);

/** a'dan b'ye gün sayısı (b önceyse eksi). */
export const gunFarki = (a, b) => Math.round((utc(b) - utc(a)) / GUN);

export const ayAnahtari = (gun) => gun.slice(0, 7);

export function ayKaydir(ay, n) {
  const [y, a] = ay.split('-').map(Number);
  const toplam = y * 12 + (a - 1) + n;
  return `${String(Math.floor(toplam / 12)).padStart(4, '0')}-${iki((toplam % 12) + 1)}`;
}

/** Ayın verilen günü; o ayda yoksa (31, 30, 29) ayın son günü. */
export function ayGunu(ay, no) {
  const [y, a] = ay.split('-').map(Number);
  return birlestir(y, a, Math.min(no, ayinGunSayisi(y, a)));
}

/** Aynı günün n ay sonrası; o ayda yoksa ayın son günü. */
export const ayEkle = (gun, n) => ayGunu(ayKaydir(ayAnahtari(gun), n), parcala(gun)[2]);

export const gunMetni = (gun) => (gun ? gun.split('-').reverse().join('.') : '');

export const gunKisa = (gun) => `${parcala(gun)[2]} ${ayKisa(gun)}`;

export const ayAdi = (ay) => `${AYLAR[Number(ay.slice(5, 7)) - 1]} ${ay.slice(0, 4)}`;

export const ayKisa = (ay) => AYLAR[Number(ay.slice(5, 7)) - 1].slice(0, 3);

const EKLER = { 0: 'u', 1: 'i', 2: 'si', 3: 'ü', 4: 'ü', 5: 'i', 6: 'sı', 7: 'si', 8: 'i', 9: 'u' };
/** Ayın günü iyelik ekiyle: 5 -> "5'i", 20 -> "20'si" ("her ayın 5'i"). */
export const ayinGunu = (n) => `${n}'${n === 20 ? 'si' : EKLER[n % 10]}`;

/** Başlangıç ve bitiş günü dahil süre: "12 ay", "11 ay 19 gün", "20 gün". Bitiş önceyse boş. */
export function sureMetni(baslangic, bitis) {
  if (bitis < baslangic) return '';
  const son = gunEkle(bitis, 1);
  let ay = 0;
  while (ayEkle(baslangic, ay + 1) <= son) ay++;
  const gun = gunFarki(ayEkle(baslangic, ay), son);
  return [ay ? `${ay} ay` : '', gun ? `${gun} gün` : ''].filter(Boolean).join(' ');
}

/** Vadenin bugüne göre yeri: "bugün", "yarın", "10 gün sonra", "3 gün gecikti". */
export function vadeMetni(vade, bugun) {
  const n = gunFarki(bugun, vade);
  if (n === 0) return 'bugün';
  if (n === 1) return 'yarın';
  return n > 0 ? `${n} gün sonra` : `${-n} gün gecikti`;
}
