// Ekranların hafızası: listeden teklif ya da müşteri ekranına gidip dönünce sekme, süzgeç ve açılmış kartlar
// bırakıldığı gibi durur. Yalnız bellekte yaşar; sayfa yenilenince sıfırlanır.
import { createContext } from 'preact';
import { useContext, useState } from 'preact/hooks';

const Hafiza = createContext(null);

/** value: ekranların son değerlerini tutan Map */
export const HafizaSaglayici = Hafiza.Provider;

/** useState gibidir; ekran kapanıp yeniden açılınca son değerinden sürer. */
export function useHatirlanan(anahtar, ilk) {
  const hafiza = useContext(Hafiza);
  const [deger, setDeger] = useState(() => hafiza?.get(anahtar) ?? ilk);
  hafiza?.set(anahtar, deger);
  return [deger, setDeger];
}
