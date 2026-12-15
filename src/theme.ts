import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

/** Must match the key read by the inline script in index.html. */
const THEME_KEY = 'open-outcry.theme';
const BAR = { light: '#16233a', dark: '#080d16' } as const;

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const listeners = new Set<() => void>();
let current: Theme = saved() ?? systemTheme();

function apply(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
}
apply(current);

// Until the player picks a theme, follow the device setting as it changes.
if (typeof matchMedia === 'function') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (saved()) return;
    current = systemTheme();
    apply(current);
    listeners.forEach((l) => l());
  });
}

export function setTheme(t: Theme) {
  current = t;
  apply(t);
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    // Blocked storage: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
