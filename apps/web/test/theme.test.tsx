import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeButton } from '~/components/ui/theme-button';
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from '~/theme';

const html = document.documentElement;

function runInitScript() {
  // Run the exact string root.tsx puts in <head>: it ships as text, so test it as text.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function(THEME_INIT_SCRIPT) as () => void;
  run();
}

describe('theme', () => {
  beforeEach(() => {
    html.className = '';
  });

  afterEach(() => {
    html.className = '';
  });

  it('starts dark when nothing is stored and the OS gives no light preference', () => {
    runInitScript();
    expect(html).toHaveClass('dark');
  });

  it('starts with the stored choice', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    runInitScript();
    expect(html).not.toHaveClass('dark');
  });

  it('switches to light and back, and remembers the choice', async () => {
    const user = userEvent.setup();
    html.classList.add('dark');
    render(<ThemeButton />);

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(html).not.toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(html).toHaveClass('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('follows a theme change made in another tab', () => {
    html.classList.add('dark');
    render(<ThemeButton />);

    act(() => {
      window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY }));
    });

    expect(html).not.toHaveClass('dark');
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument();
  });
});
