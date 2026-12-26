// Ajans ayarları (radar/ayarlar.py VARSAYILAN'ın ajans/teklif/mesaj bölümleri). Kullanıcının kaydettiği
// ayar bu varsayılanların üstüne birleştirilir; eksik alan varsayılandan gelir.

export const PAKETLER = ['baslangic', 'profesyonel', 'premium'];

function dondur(nesne) {
  for (const v of Object.values(nesne)) if (v && typeof v === 'object') dondur(v);
  return Object.freeze(nesne);
}

export const VARSAYILAN_AYAR = dondur({
  ajans: {
    ad: '[Ajansınızın Adı]',
    yetkili: '[Adınız Soyadınız]',
    unvan: 'Dijital Çözümler Danışmanı',
    telefon: '[Telefonunuz]',
    e_posta: '[E-posta adresiniz]',
    web: '',
    adres: '',
    slogan: 'İşletmenizi dijitalde görünür ve kolay ulaşılır kılıyoruz.',
  },
  teklif: {
    gecerlilik_gun: 15,
    para_birimi: 'TL',
    kdv_orani: 20,
    fiyatlara_kdv_dahil: false,
    onerilen_paket: 'profesyonel',
    paket_adlari: { baslangic: 'Başlangıç', profesyonel: 'Profesyonel', premium: 'Premium' },
    fiyatlar: {
      baslangic: { kurulum: 9900, aylik: 490 },
      profesyonel: { kurulum: 19900, aylik: 990 },
      premium: { kurulum: 34900, aylik: 1990 },
    },
    teslim_suresi_gun: { baslangic: 7, profesyonel: 14, premium: 21 },
    odeme_kosullari:
      "Kurulum bedelinin %50'si sipariş onayında, %50'si teslimde ödenir. Aylık hizmet bedeli " +
      'her ayın ilk haftası faturalandırılır; aylık hizmet 30 gün önceden haber verilerek ' +
      'sonlandırılabilir.',
    neden_biz: [
      'Hazır şablon kopyası değil, işletmenize ve sektörünüze göre kurulan çözümler.',
      'Alan adı, site ve tüm hesaplar sizin adınıza açılır; her şey size aittir.',
      'Teslimden sonra da ulaşabileceğiniz tek muhatap ve hızlı destek.',
      'Sabit aylık ücret, sürpriz maliyet yok; taahhüt zorunluluğu yok.',
    ],
  },
  mesaj: { ret_satiri: '(Bu tür mesajlar almak istemezseniz RET yazmanız yeterli.)' },
  // Yalnız uygulamada olan bölüm (Python tarafında yoktur): tekliflerin gideceği Google hesabı.
  gonderim: { eposta: '' },
});

/** Depoya yazılan ve okunan ayar bölümleri. gonderim eski kayıtlarda yoktur. */
export const ayarNesnesi = (a) => ({
  ajans: a?.ajans ?? {},
  teklif: a?.teklif ?? {},
  mesaj: a?.mesaj ?? {},
  ...(a?.gonderim ? { gonderim: a.gonderim } : {}),
});

const nesneMi = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Derin birleştirme; üstteki null/undefined değerler atlanır (Python _birlestir). */
export function ayarBirlestir(taban, ust) {
  const sonuc = structuredClone(taban);
  for (const [k, v] of Object.entries(ust || {})) {
    if (nesneMi(v) && nesneMi(sonuc[k])) sonuc[k] = ayarBirlestir(sonuc[k], v);
    else if (v !== null && v !== undefined) sonuc[k] = structuredClone(v);
  }
  return sonuc;
}

/** Kullanıcı kendi ajans adını yazmış mı (varsayılan yer tutucu değil mi)? */
export function ajansAyarliMi(ayar) {
  const ad = String(ayar?.ajans?.ad ?? '');
  return Boolean(ad) && !ad.startsWith('[') && ad !== 'Ajansınızın Adı';
}
