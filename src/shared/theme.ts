import { useEffect, useState } from 'react';

/*
 * Light / dark. Every page load opens in dark; the switch changes the theme for the rest of the
 * visit only (it is not remembered). Light sets <html data-theme="paper"> (tokens.css has the
 * light palette).
 */
export type Theme = 'dark' | 'light';

const apply = (t: Theme) => {
  const root = document.documentElement;
  if (t === 'light') root.dataset.theme = 'paper';
  else delete root.dataset.theme;
};

let current: Theme = 'dark';
if (typeof window !== 'undefined') {
  apply(current);
  // An older version remembered the choice; forget it so nothing reads it by mistake.
  try { localStorage.removeItem('ta_theme'); } catch { /* storage blocked */ }
}

const listeners = new Set<(t: Theme) => void>();

export function setTheme(t: Theme) {
  current = t;
  apply(t);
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
