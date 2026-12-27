import { basvuruGonder, formuDenetle } from './basvuru.js';

const $ = (s, k = document) => k.querySelector(s);
const FILM = ''; // açılış filmi (assets/…mp4); boşken sayfa ışıkları yanık tek kareyle açılır
const kisitla = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const yumusak = (p, a, b) => { const t = kisitla((p - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- Açılış filmi: kaydırma filmin zamanını sürer ---------------------------------------------------------------
const sahne = $('#sahne'), ekran = $('.ekran'), film = $('#film'), halka = $('.halka');
// stil.css'teki kapılarla birebir aynı: bu ekranlarda film hiç indirilmez.
const KAPILAR = ['(max-width: 720px)', '(orientation: portrait) and (max-width: 1024px)', '(orientation: portrait) and (pointer: coarse)',
  '(orientation: landscape) and (pointer: coarse) and (max-height: 560px)', '(prefers-reduced-motion: reduce)'].map((q) => matchMedia(q));

const bantlar = [...document.querySelectorAll('.bant')].map((el) => ({ el, a: +el.dataset.a, b: +el.dataset.b, op: -1, k: -1 }));
for (const { el } of bantlar) {
  const p = $('.iri', el), metin = p.textContent, kelimeler = metin.split(' ');
  p.innerHTML = '<span class="gizli"></span><span aria-hidden="true"></span>';
  p.firstChild.textContent = metin;
  kelimeler.forEach((w, i) => {
    const s = document.createElement('span');
    s.className = 'k'; s.textContent = w; s.style.setProperty('--th', ((i / kelimeler.length) * 0.6).toFixed(3));
    p.lastChild.append(s, ' ');
  });
}

let hedef = 0, gorunen = 0, kare = null, son = 0, ekranda = true, acik = false, basladi = false, yukleme = 0;
const ilerleme = () => kisitla(-sahne.getBoundingClientRect().top / (sahne.offsetHeight - innerHeight));

let mesgul = false, bekleyen = null;
function sar(t) {
  if (!film.duration) return;
  if (mesgul) { bekleyen = t; return; }
  if (Math.abs(film.currentTime - t) < 0.004) return;
  mesgul = true; film.currentTime = t;
}
film.addEventListener('seeked', () => { mesgul = false; if (bekleyen !== null) { const t = bekleyen; bekleyen = null; sar(t); } });
film.addEventListener('error', () => { mesgul = false; bekleyen = null; });
const zaman = () => gorunen * (film.duration - 0.05);

function yazilar(p) {
  bantlar.forEach((b, i) => {
    const f = Math.min(0.02, (b.b - b.a) / 3);
    const op = (i ? yumusak(p, b.a, b.a + f) : 1) * (i < bantlar.length - 1 ? 1 - yumusak(p, b.b - f, b.b) : 1);
    let k = kisitla((p - b.a) / Math.min(0.05, (b.b - b.a) * 0.35));
    if (!i) k = Math.max(k, yukleme);
    if (Math.abs(op - b.op) > 0.004 || (op !== b.op && (op === 0 || op === 1))) {
      b.op = op; b.el.style.opacity = op; b.el.style.visibility = op ? 'visible' : 'hidden';
    }
    if (Math.abs(k - b.k) > 0.008 || (k !== b.k && (k === 0 || k === 1))) { b.k = k; b.el.style.setProperty('--k', k); }
  });
}
function adim(simdi) {
  const dt = Math.min(100, simdi - (son || simdi)); son = simdi;
  gorunen += (hedef - gorunen) * (1 - Math.pow(0.84, dt / 16.667));
  if (Math.abs(hedef - gorunen) < 0.0005) { gorunen = hedef; kare = null; son = 0; } else kare = requestAnimationFrame(adim);
  sar(zaman()); yazilar(gorunen);
}
function kaydi() { hedef = ilerleme(); if (kare === null && ekranda) kare = requestAnimationFrame(adim); }
new IntersectionObserver(([g]) => { ekranda = g.isIntersecting; if (ekranda && acik) kaydi(); }).observe(sahne);

function filmiHazirla() {
  if (basladi) return; basladi = true;
  const bas = performance.now();
  (function yukle(t) { yukleme = kisitla((t - bas) / 900); yazilar(gorunen); if (yukleme < 1) requestAnimationFrame(yukle); })(bas);
  const afis = new Image();
  let cekildi = false;
  const cek = () => { if (!cekildi) { cekildi = true; filmiIndir().catch(() => ekran.classList.add('film-yok')); } };
  afis.onload = afis.onerror = cek; setTimeout(cek, 4000);
  afis.src = 'assets/acilis-ilk.jpg'; $('.afis').style.backgroundImage = `url(${afis.src})`;
}
async function filmiIndir() {
  if (!FILM) throw new Error('film yok');
  // Bütün dosya belleğe alınır: sunucu parça parça indirmeyi desteklemese de her yere sarılabilir.
  const iptal = new AbortController();
  let bekci = setTimeout(() => iptal.abort(), 20000);
  const y = await fetch(FILM, { priority: 'low', signal: iptal.signal });
  if (!y.ok) throw new Error('film yok');
  const toplam = +y.headers.get('content-length') || 6e6, okur = y.body.getReader(), parcalar = [];
  let gelen = 0, sonYazi = 0;
  for (;;) {
    const { done, value } = await okur.read();
    if (done) break;
    clearTimeout(bekci); bekci = setTimeout(() => iptal.abort(), 20000);
    parcalar.push(value); gelen += value.length;
    const t = performance.now();
    if (t - sonYazi > 100) { sonYazi = t; halka.style.setProperty('--ld', Math.round(126 * (1 - Math.min(1, gelen / toplam)))); }
  }
  clearTimeout(bekci);
  await new Promise((tamam, olmadi) => {
    film.addEventListener('canplay', tamam, { once: true }); film.addEventListener('error', olmadi, { once: true });
    film.src = URL.createObjectURL(new Blob(parcalar, { type: 'video/mp4' })); film.load();
  });
  sar(zaman());
  ekran.classList.add('film-hazir');
}
function kapilariUygula() {
  const olsun = !KAPILAR.some((m) => m.matches);
  if (olsun === acik) return;
  acik = olsun;
  if (!acik) { removeEventListener('scroll', kaydi); if (kare !== null) cancelAnimationFrame(kare); kare = null; return; }
  gorunen = hedef = ilerleme();
  filmiHazirla();
  addEventListener('scroll', kaydi, { passive: true });
  yazilar(gorunen); sar(zaman()); kaydi();
}
KAPILAR.forEach((m) => m.addEventListener('change', kapilariUygula));
kapilariUygula();

// ---- Üst çubuk ve bir kez oynayan bölüm hareketleri -------------------------------------------------------------
const ust = $('#ust');
const ustuDoldur = () => ust.classList.toggle('dolu', $('#tabela').getBoundingClientRect().top < 72);
addEventListener('scroll', ustuDoldur, { passive: true });
ustuDoldur();
document.documentElement.classList.add('hareketli');
const gozcu = new IntersectionObserver((l) => l.forEach((g) => { if (g.isIntersecting) { g.target.classList.add('gorundu'); gozcu.unobserve(g.target); } }), { threshold: 0.25 });
document.querySelectorAll('.kutu,.anahtarlar,.adimlar').forEach((e) => gozcu.observe(e));

// ---- Tabela denemesi ---------------------------------------------------------------------------------------------
const ISLER = {
  cicek_hediye: { r: ['#4c6d64', '#173b30', '#1f7a55'], soz: 'Aynı gün teslim çiçek ve hediye', eylem: 'Çiçek siparişi verin', satir: [['Gül buketi', 'Bugün'], ['Orkide', 'Bugün']],
    kur: [['Online sipariş sitesi', 'Müşteri çiçeği, adresi ve teslim saatini kendi seçer.'], ['Sipariş ve teslimat ekranı', 'Hangi buket nereye, saat kaçta, tek yerde görürsünüz.'], ['Özel gün hatırlatması', 'Geçen yıl alan müşteriye doğum gününden önce haber gider.']] },
  berber: { r: ['#5b6a86', '#14264d', '#b3261e'], soz: 'Sıra beklemeden tıraş', eylem: 'Randevu alın', satir: [['Saç', '30 dk'], ['Saç ve sakal', '45 dk']],
    kur: [['7 gün 24 saat randevu', 'Dükkân kapalıyken de müşteri boş saatinizi seçer.'], ['Fiyat listeli site', 'Hizmetler, fiyatlar ve konum tek sayfada.'], ['WhatsApp hatırlatması', 'Randevusunu unutan müşteri azalır.']] },
  kuafor_guzellik: { r: ['#8a4f55', '#4d1c2c', '#8c2f4c'], soz: 'Saç, cilt ve özel gün bakımı', eylem: 'Randevu alın', satir: [['Fön', '40 dk'], ['Cilt bakımı', '60 dk']],
    kur: [['Personel takvimli randevu', 'Müşteri istediği uzmanı ve saati seçer.'], ['Önce ve sonra galerisi', 'İşinizi fotoğraflarla gösteren site.'], ['Seans takibi', 'Kalan seansı müşteri de siz de bilirsiniz.']] },
  restoran: { r: ['#a1713a', '#5a1b12', '#b3261e'], soz: 'Günün yemekleri ve paket servis', eylem: 'Menüyü görün', satir: [['Günün çorbası', 'Menüde'], ['Izgara köfte', 'Menüde']],
    kur: [['QR menü', 'Fiyatı telefondan değiştirirsiniz, baskı masrafı biter.'], ['Komisyonsuz paket sipariş', 'Sipariş platforma uğramadan size gelir.'], ['Masa rezervasyonu', 'Yoğun akşamlar deftersiz yürür.']] },
  kafe_pastane: { r: ['#7b6152', '#3b2318', '#8a4b2a'], soz: 'Taze kahve, günlük pasta', eylem: 'Pasta siparişi verin', satir: [['Filtre kahve', 'Menüde'], ['Yaş pasta', '1 gün önce']],
    kur: [['Özel pasta sipariş formu', 'Boy, tat, tarih ve yazı eksiksiz gelir.'], ['QR menü', 'Fiyat ve ürün değişikliği anında görünür.'], ['Sadakat kartı', 'On kahveye bir hediye, kart basmadan.']] },
  oto: { r: ['#5a6472', '#1d2430', '#d08a12'], soz: 'Bakım, onarım ve lastik', eylem: 'Servis randevusu alın', satir: [['Yağ değişimi', '1 saat'], ['Lastik', '45 dk']],
    kur: [['Araç ve iş emri takibi', 'Müşteri aracının durumunu arayıp sormadan görür.'], ['Servis randevusu', 'Gün içindeki yığılma dağılır.'], ['Bakım hatırlatması', 'Bakımı gelen araca kendiliğinden haber gider.']] },
  yapi_tadilat: { r: ['#86776a', '#3a3128', '#c2621b'], soz: 'Boya, tesisat ve tadilat', eylem: 'Keşif isteyin', satir: [['Ev boyama', 'Keşifle'], ['Banyo yenileme', 'Keşifle']],
    kur: [['Keşif ve fiyat formu', 'Müşteri fotoğraf ve ölçüyü baştan yollar.'], ['İş galerisi', 'Bitirdiğiniz işler önce ve sonra hâliyle.'], ['Bölge aramaları', 'İlçenizde usta arayan kişi sizi bulur.']] },
};
const ad = $('#dukkan-adi'), levha = $('#levha-yazi'), adres = $('#adres-yazi');
const alanAdi = (s) => s.toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (h) => 'cgiosuaiu'['çğıöşüâîû'.indexOf(h)]).replace(/[^a-z0-9]/g, '').slice(0, 24);
function sigdir(el) {
  el.style.fontSize = '';
  const yer = el.parentElement.clientWidth - 24, en = el.scrollWidth;
  if (en > yer) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * yer) / en}px`;
}
function tabelaYaz() {
  const a = ad.value.trim();
  levha.textContent = a || 'Dükkânınız'; $('#tel-ad').textContent = a || 'Dükkânınız';
  $('#tel-adres').textContent = `${alanAdi(a) || 'dukkaniniz'}.com`; adres.textContent = `${alanAdi(a) || 'gulcicek'}.com`;
  sigdir(levha);
}
function isiYaz(yak = true) {
  const kod = $('input[name=is]:checked').value, i = ISLER[kod], c = $('.onizleme');
  ['--d', '--l', '--t'].forEach((n, j) => c.style.setProperty(n, i.r[j]));
  $('#tel-soz').textContent = i.soz; $('#tel-eylem').textContent = i.eylem;
  $('#tel-satir').replaceChildren(...i.satir.map(([x, y]) => { const d = document.createElement('div'); d.append(...[x, y].map((m) => Object.assign(document.createElement('span'), { textContent: m }))); return d; }));
  $('#oneri').replaceChildren(...i.kur.map(([x, y]) => { const l = document.createElement('li'); l.append(Object.assign(document.createElement('b'), { textContent: x }), Object.assign(document.createElement('span'), { textContent: y })); return l; }));
  if (yak) { const t = levha.parentElement; t.classList.remove('yan'); void t.offsetWidth; t.classList.add('yan'); }
}
ad.addEventListener('input', tabelaYaz);
$('#sektorler').addEventListener('change', () => isiYaz());
isiYaz(false); tabelaYaz(); document.fonts?.ready.then(() => sigdir(levha));

// ---- Form --------------------------------------------------------------------------------------------------------
const form = $('#form'), hata = $('#form-hata');
$('#bu-dukkan').addEventListener('click', () => {
  if (ad.value.trim()) form.isletme.value = ad.value.trim();
  form.sektor.value = $('input[name=is]:checked').value;
});
form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hata.textContent = '';
  const veri = Object.fromEntries(new FormData(form));
  const s = formuDenetle(veri);
  if (s.hata) { hata.textContent = s.hata; form[s.alan].setAttribute('aria-invalid', 'true'); form[s.alan].focus(); return; }
  const d = $('button', form);
  d.disabled = true; d.textContent = 'Gönderiliyor…';
  try {
    if (!veri.web) await basvuruGonder(s.deger); // görünmeyen kutuyu yalnız robotlar doldurur
    form.hidden = true;
    const t = $('#tamam'); t.hidden = false;
    $('#tamam-ad').textContent = s.deger.isletme; sigdir($('#tamam-ad')); $('.levha', t).classList.add('yan'); t.focus();
  } catch {
    hata.textContent = 'Başvurunuz gönderilemedi. İnternetinizi denetleyip yeniden deneyin; yazdıklarınız duruyor.';
  } finally {
    d.disabled = false; d.textContent = 'Teklif isteyin';
  }
});
