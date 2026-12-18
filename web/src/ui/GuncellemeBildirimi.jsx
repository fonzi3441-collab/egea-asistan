// Telefona kurulan uygulamanın yeni sürümü hazır olunca çıkan şerit. Kendiliğinden yenilenmez: açık ekrandaki iş
// (yazılan not, ayar formu) kaybolmasın diye kullanıcı "Yenile"ye basınca yeni sürüm açılır.
import { useEffect, useRef, useState } from 'preact/hooks';

/** kaydol(bildir): service worker'ı kaydeder, güncelleme fonksiyonunu döndürür; bildir() yeni sürüm bekliyorken çağrılır. */
export function GuncellemeBildirimi({ kaydol }) {
  const [hazir, setHazir] = useState(false);
  const [yenileniyor, setYenileniyor] = useState(false);
  const guncelle = useRef(null);
  useEffect(() => {
    guncelle.current = kaydol(() => setHazir(true));
  }, [kaydol]);

  if (!hazir) return null;
  return (
    <div class="guncelleme" role="status">
      <span>Uygulamanın yeni sürümü hazır.</span>
      <button
        type="button"
        class="dugme dugme--ince dugme--ana"
        disabled={yenileniyor}
        onClick={() => {
          setYenileniyor(true);
          guncelle.current?.();
        }}
      >
        {yenileniyor ? 'Yenileniyor…' : 'Yenile'}
      </button>
    </div>
  );
}
