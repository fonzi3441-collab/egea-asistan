import { describe, expect, it, vi } from 'vitest';
import { VARSAYILAN_AYAR } from '../src/lib/ayarlar.js';
import { kanallar, kisiselMesaj } from '../src/lib/gonderim.js';
import { kayitBul, kayitOzeti, ozetKaydi, yeniKimlik } from '../src/lib/kayit.js';
import { teklifBaglami } from '../src/lib/teklif.js';
import { fiksturKaynagi } from './yardimci.js';

const MAKAS = '00000001eeee4fff';
const KAYIT = {
  id: MAKAS, ad: 'MAKAS ERKEK KUAFÖRÜ', s: 'berber', t: ['+902324641006', '+905321234567'], e: ['makas@ornek.example'], w: '', so: {}, pl: {}, dz: {},
  il: 'İzmir', ilce: 'Bornova', mahalle: 'Kazımdirik',
};
const OZET = { ad: 'Makas Erkek Kuaförü', sektor: 'berber', tel: '+905321234567', eposta: 'makas@ornek.example', ilce: 'Bornova', mahalle: 'Kazımdirik', il: 'İzmir' };

describe('yeniKimlik', () => {
  it('elle eklenen kayıtların kimliği tekrarlanmaz ve veritabanı kuralına uyar', () => {
    const k = new Set(Array.from({ length: 500 }, () => yeniKimlik('elle-')));
    expect(k.size).toBe(500);
    for (const x of k) expect(x).toMatch(/^elle-[0-9a-z]{14}$/);
  });
});

describe('kayitOzeti', () => {
  it('takipte gösterilecek kısa bilgi: ad, sektör, aranacak numara, e-posta, yer', () => {
    expect(kayitOzeti(KAYIT)).toEqual(OZET);
    expect(kayitOzeti({ ...KAYIT, t: [], e: [] })).toMatchObject({ tel: '', eposta: '' });
  });

  it('elle yazılmış e-posta ve numara, veridekinin üstüne yazılmaz', () => {
    expect(kayitOzeti(KAYIT, { eposta: 'patron@ornek.example', tel: '+905559998877' })).toMatchObject({ eposta: 'patron@ornek.example', tel: '+905559998877' });
    expect(kayitOzeti(KAYIT, { eposta: '', tel: '' })).toEqual(OZET);
  });

  it('gönderirken önce takipteki adresler önerilir', () => {
    const k = kanallar(KAYIT, { eposta: 'patron@ornek.example', tel: '+905559998877' });
    expect(k.epostalar).toEqual(['patron@ornek.example', 'makas@ornek.example']);
    expect(k.cepler.map((t) => t.e164)).toEqual(['+905559998877', '+905321234567']);
  });
});

describe('kayitBul', () => {
  it('takipteki işletmenin tam kaydını ilçesinin veri dosyasından bulur', async () => {
    const { kaynak, istekler } = fiksturKaynagi();
    const k = await kayitBul(MAKAS, OZET, kaynak);
    expect(k).toMatchObject({ id: MAKAS, il: 'İzmir', ilce: 'Bornova', s: 'berber' });
    expect(k.eksik).toBeUndefined();
    expect(istekler.filter((u) => u.includes('/ilce/'))).toHaveLength(1);
  });

  it('veride yoksa, ilçesi bilinmiyorsa ya da internet yoksa takipteki özetle açılır', async () => {
    const { kaynak, istekler } = fiksturKaynagi();
    const eksik = { ad: 'Makas Erkek Kuaförü', s: 'berber', t: ['+905321234567'], e: ['makas@ornek.example'], il: 'İzmir', ilce: 'Bornova', eksik: true };
    expect(await kayitBul('ffffffffffffffff', OZET, kaynak)).toMatchObject({ id: 'ffffffffffffffff', ...eksik });
    expect(await kayitBul(MAKAS, { ...OZET, ilce: 'Olmayan' }, kaynak)).toMatchObject({ ...eksik, ilce: 'Olmayan' });
    const agYok = { bolgeler: vi.fn(async () => { throw new Error('ağ yok'); }) };
    expect(await kayitBul(MAKAS, OZET, agYok)).toMatchObject(eksik);
    istekler.length = 0;
    expect(await kayitBul('elle-1', OZET, kaynak)).toMatchObject({ id: 'elle-1', eksik: true });
    expect(istekler).toEqual([]); // elle eklenen müşteri veride aranmaz
  });

  it('özetten açılan kayıtta bilinmeyen şey söylenmez: "siteniz yok" yazılmaz', () => {
    const k = ozetKaydi('elle-1', { ad: 'Yeni Müşteri' });
    expect(k).toMatchObject({ ad: 'Yeni Müşteri', s: 'diger', t: [], e: [], eksik: true });
    expect(teklifBaglami(k, VARSAYILAN_AYAR, { no: 'x' }).eksik).toBe(true);
    expect(teklifBaglami(KAYIT, VARSAYILAN_AYAR, { no: 'x' })).not.toHaveProperty('eksik');
    expect(kisiselMesaj(k, VARSAYILAN_AYAR)).toMatch(/^Merhaba, ben .+\. Yeni Müşteri için yapabileceklerimizi ve fiyatlarını kısa bir teklifte topladım\.$/);
  });
});
