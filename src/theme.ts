import { useSyncExternalStore } from 'react';

/**
 * Themes. Each one is a set of CSS tokens under :root[data-theme='<id>'] in
 * styles.css (classic light/dark) and themes.css (the rest). 'auto' isn't a
 * theme of its own: it means classic light or dark, following the device.
 */
export type ThemeId =
  | 'light'
  | 'dark'
  | 'terminal'
  | 'broadsheet'
  | 'neon'
  | 'greenback'
  | 'penthouse'
  | 'outcryview'
  | 'outcryview-dark';
export type ThemeChoice = ThemeId | 'auto';

export interface ThemeInfo {
  id: ThemeChoice;
  name: string;
  blurb: string;
  /** Colors for the little preview: background, top bar, accent, up, down. */
  swatch: [string, string, string, string, string];
  special?: boolean;
}

export const THEMES: ThemeInfo[] = [
  { id: 'auto', name: 'Classic', blurb: 'Light or dark, matching your device', swatch: ['#e6ebf1', '#16233a', '#ffc61a', '#0a7552', '#c1312b'] },
  { id: 'light', name: 'Classic light', blurb: 'The trading pit by day', swatch: ['#e6ebf1', '#16233a', '#ffc61a', '#0a7552', '#c1312b'] },
  { id: 'dark', name: 'Classic dark', blurb: 'The night trading floor', swatch: ['#0c131f', '#080d16', '#ffc61a', '#3fcf8e', '#ff7b71'] },
  { id: 'terminal', name: 'Terminal', blurb: 'Amber on black, all monospace', swatch: ['#050505', '#000000', '#ffb000', '#33e07a', '#ff5555'] },
  { id: 'broadsheet', name: 'Broadsheet', blurb: 'Salmon newsprint and serif type', swatch: ['#fbe9dc', '#2b2622', '#0f4c81', '#0d7680', '#c2181b'] },
  { id: 'neon', name: 'Neon', blurb: 'Synthwave after hours', swatch: ['#130b26', '#0b0619', '#ff2bd6', '#2af5c6', '#ff4f8b'] },
  { id: 'greenback', name: 'Greenback', blurb: 'Banknote green and engraved gold', swatch: ['#e7eee2', '#1d3a2b', '#c9a646', '#1d7a43', '#a8322d'] },
  { id: 'penthouse', name: 'Penthouse', blurb: 'Black marble and gold leaf', swatch: ['#0e0d0b', '#000000', '#d4af37', '#7fd19b', '#e5735f'] },
  { id: 'outcryview', name: 'OutcryView', blurb: 'Clean charting-site look, blue accents, pill buttons', swatch: ['#ffffff', '#ffffff', '#2962ff', '#089981', '#f23645'], special: true },
  { id: 'outcryview-dark', name: 'OutcryView dark', blurb: 'The same charting-site look, at night', swatch: ['#0f0f0f', '#1a1a1a', '#2962ff', '#22ab94', '#f7525f'], special: true },
];

const IDS = new Set<string>(THEMES.map((t) => t.id));

/** Browser bar color for each theme (meta theme-color). */
const BAR: Record<ThemeId, string> = {
  light: '#16233a',
  dark: '#080d16',
  terminal: '#000000',
  broadsheet: '#2b2622',
  neon: '#0b0619',
  greenback: '#1d3a2b',
  penthouse: '#000000',
  outcryview: '#ffffff',
  'outcryview-dark': '#0f0f0f',
};

/** Must match the key read by the inline script in index.html. */
const THEME_KEY = 'open-outcry.theme';

function saved(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v && IDS.has(v) ? (v as ThemeChoice) : 'auto';
  } catch {
    return 'auto';
  }
}

function systemTheme(): ThemeId {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(c: ThemeChoice): ThemeId {
  return c === 'auto' ? systemTheme() : c;
}

const listeners = new Set<() => void>();
let current: ThemeChoice = saved();

function apply(c: ThemeChoice) {
  const t = resolveTheme(c);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t]);
}
apply(current);

// On Classic, follow the device setting as it changes.
if (typeof matchMedia === 'function') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
    if (current !== 'auto') return;
    apply(current);
    listeners.forEach((l) => l());
  });
}

export function setTheme(c: ThemeChoice) {
  current = c;
  apply(c);
  try {
    if (c === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, c);
  } catch {
    // Blocked storage: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l());
}

/** The player's choice ('auto' for Classic following the device). */
export function useTheme(): ThemeChoice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
