// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GuncellemeBildirimi } from '../src/ui/GuncellemeBildirimi.jsx';

afterEach(cleanup);

describe('GuncellemeBildirimi', () => {
  it('yeni sürüm hazır olana kadar görünmez; hazır olunca Yenile güncellemeyi başlatır', async () => {
    let bildir;
    const guncelle = vi.fn();
    const kaydol = vi.fn((b) => {
      bildir = b;
      return guncelle;
    });
    render(<GuncellemeBildirimi kaydol={kaydol} />);
    expect(kaydol).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Yenile' })).toBeNull();
    bildir();
    expect(await screen.findByText('Uygulamanın yeni sürümü hazır.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yenile' }));
    expect(guncelle).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Yenileniyor…' }).disabled).toBe(true);
  });
});
