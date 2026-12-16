import { useEffect, useState } from 'react';

/*
 * Light / dark. Dark is the default; light sets <html data-theme="paper"> (tokens.css has the
 * paper palette). The visitor's choice is remembered in this browser.
 */
export type Theme = 'dark' | 'light';
const KEY = 'ta_theme';

const read = (): Theme => {
  try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch { return 'dark'; }
};

const apply = (t: Theme) => {
  const root = document.documentElement;
  if (t === 'light') root.dataset.theme = 'paper';
  else delete root.dataset.theme;
};

let current: Theme = typeof window === 'undefined' ? 'dark' : read();
if (typeof window !== 'undefined') apply(current);

const listeners = new Set<(t: Theme) => void>();

export function setTheme(t: Theme) {
  current = t;
  apply(t);
  try { if (t === 'light') localStorage.setItem(KEY, 'light'); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  listeners.forEach((f) => f(t));
}

export function useTheme() {
  const [theme, set] = useState(current);
  useEffect(() => {
    listeners.add(set);
    set(current);
    return () => { listeners.delete(set); };
  }, []);
  return { theme, toggle: () => setTheme(current === 'light' ? 'dark' : 'light') };
}
