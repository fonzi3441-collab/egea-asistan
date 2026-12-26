// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bildirimler, bildir, Kase, Pencere, Radar } from '../src/ui/parcalar.jsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Kase', () => {
  it('kaşe büyük harfle basılır, ekran okuyucu yazının kendisini okur (Türkçe i/İ)', () => {
    const { container } = render(<Kase ad="Ödendi" alt="12.01.2027" />);
    expect(container.querySelector('[aria-hidden="true"]').textContent).toBe('ÖDENDİ');
    expect(container.querySelector('.gizli').textContent).toBe('Ödendi');
    expect(container.textContent).toContain('12.01.2027');
  });

  it('yalnız iş o anda olduysa basılma hareketiyle gelir', () => {
    const { container, rerender } = render(<Kase ad="Kazanıldı" />);
    expect(container.querySelector('.kase--basiliyor')).toBeNull();
    rerender(<Kase ad="Kazanıldı" bas />);
    expect(container.querySelector('.kase--basiliyor')).toBeTruthy();
  });
});

function Deneme({ onKapat }) {
  const [acik, setAcik] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAcik(true)}>Aç</button>
      {acik ? (
        <Pencere baslik="Ödeme alındı" onKapat={() => { onKapat(); setAcik(false); }}>
          <label>
            Tutar <input />
          </label>
        </Pencere>
      ) : null}
    </>
  );
}

describe('Pencere', () => {
  function ac() {
    const onKapat = vi.fn();
    render(<Deneme onKapat={onKapat} />);
    const dugme = screen.getByRole('button', { name: 'Aç' });
    dugme.focus();
    fireEvent.click(dugme);
    return { onKapat, dugme };
  }

  it('adıyla açılır, odak pencerenin başlığına geçer; kapanınca açan düğmeye döner', () => {
    const { onKapat, dugme } = ac();
    const pencere = screen.getByRole('dialog', { name: 'Ödeme alındı' });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Ödeme alındı' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(onKapat).toHaveBeenCalledTimes(1);
    expect(pencere.isConnected).toBe(false);
    expect(document.activeElement).toBe(dugme);
  });

  it('Escape ve dışına dokunma kapatır; içine dokunma kapatmaz', () => {
    const { onKapat } = ac();
    fireEvent.click(screen.getByLabelText('Tutar'));
    expect(onKapat).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onKapat).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Aç' }));
    fireEvent.click(screen.getByRole('dialog')); // dialog'un kendisi: arka perde
    expect(onKapat).toHaveBeenCalledTimes(2);
  });
});

describe('Bildirimler', () => {
  it('kısa bildirim okunur ve kendiliğinden kaybolur; "Geri al" çalışınca hemen kapanır', () => {
    vi.useFakeTimers();
    render(<Bildirimler />);
    const geriAl = vi.fn();
    act(() => {
      bildir('Ödeme kaydedildi.');
      bildir('Kayıt silindi.', { eylem: { ad: 'Geri al', calistir: geriAl } });
    });
    expect(screen.getByRole('status').textContent).toContain('Ödeme kaydedildi.');
    fireEvent.click(screen.getByRole('button', { name: 'Geri al' }));
    expect(geriAl).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Kayıt silindi.')).toBeNull();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.queryByText('Ödeme kaydedildi.')).toBeNull();
  });

  it('hata bildirimi kapatılana kadar durur ve hemen okunur', () => {
    vi.useFakeTimers();
    render(<Bildirimler />);
    act(() => bildir('Kaydedilemedi: izin yok', { tur: 'hata' }));
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole('alert').textContent).toContain('Kaydedilemedi: izin yok');
    fireEvent.click(screen.getByRole('button', { name: 'Bildirimi kapat' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Radar', () => {
  it('süs olarak kalır; tararken döner', () => {
    const { container, rerender } = render(<Radar />);
    expect(container.firstChild.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.radar--donuyor')).toBeNull();
    rerender(<Radar doner />);
    expect(container.querySelector('.radar--donuyor')).toBeTruthy();
  });
});
