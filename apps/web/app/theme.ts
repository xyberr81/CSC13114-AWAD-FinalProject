import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'leetkob.theme';

/**
 * Runs in <head> before the first paint (see root.tsx), so a reload never flashes the other theme:
 * the stored choice wins, otherwise the OS preference, otherwise dark. A fixed string, not a
 * serialized function: the dev server's prerender and the client bundle must render it byte for
 * byte the same, or React reports a hydration mismatch.
 */
export const THEME_INIT_SCRIPT =
  '(function(){var d=document.documentElement;try{' +
  `var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});` +
  "if(t!=='light'&&t!=='dark'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}" +
  "d.classList.toggle('dark',t==='dark')}catch(e){d.classList.add('dark')}})();";

const listeners = new Set<() => void>();

function readStoredTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
}

function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

/** The theme on screen: the class on <html> is the single source of truth. */
export function getTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Show `theme` now, remember it for the next visit, and tell every `useTheme` caller. */
export function setTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked (private mode, quota): the theme still applies for this page.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changed the theme: follow it.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    applyTheme(readStoredTheme() ?? systemTheme());
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useTheme(): readonly [Theme, (theme: Theme) => void] {
  // The SPA shell is prerendered at build time with no document: it renders dark, as before.
  const theme = useSyncExternalStore(subscribe, getTheme, () => 'dark' as const);
  return [theme, setTheme] as const;
}
