import { useEffect, useState } from 'react';

/**
 * Site-wide background music. One <audio> element for the whole app, so the track keeps
 * playing while the visitor moves between pages.
 *
 * Browsers block sound until the visitor interacts with the page, so the music starts on
 * their first click, tap or key press (unless they switched it off earlier; that choice is
 * remembered). It fades in rather than starting at full volume.
 */

export const TRACK = { title: 'SLOWED AND MUFFLED', src: '/audio/slowed-and-muffled.mp3' };
const VOLUME = 0.35;
const KEY = 'bg-audio';            // localStorage: 'off' once the visitor pauses it

let el: HTMLAudioElement | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

const audio = () => {
  if (!el) {
    el = new Audio();
    el.src = TRACK.src;
    el.loop = true;
    el.preload = 'none';           // nothing downloads until it actually plays
    el.volume = 0;
    el.addEventListener('play', notify);
    el.addEventListener('pause', notify);
  }
  return el;
};

const readOff = () => {
  try { return localStorage.getItem(KEY) === 'off'; } catch { return false; }
};
const writeOff = (off: boolean) => {
  try { if (off) localStorage.setItem(KEY, 'off'); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
};

let fadeTimer = 0;
const fadeTo = (target: number, ms: number, done?: () => void) => {
  const a = audio();
  window.clearInterval(fadeTimer);
  const from = a.volume, start = performance.now();
  fadeTimer = window.setInterval(() => {
    const k = Math.min(1, (performance.now() - start) / ms);
    a.volume = from + (target - from) * k;
    if (k >= 1) { window.clearInterval(fadeTimer); done?.(); }
  }, 40);
};

// What the visitor last asked for. play() resolves late (the file has to start loading), so a
// pause that lands in the meantime must win.
let wanted = false;

export const play = () => {
  const a = audio();
  wanted = true;
  writeOff(false);
  return a.play().then(() => { if (wanted) fadeTo(VOLUME, 1800); else a.pause(); });
};

export const pause = () => {
  wanted = false;
  writeOff(true);
  fadeTo(0, 400, () => audio().pause());
};

export const isPlaying = () => !!el && !el.paused;

/** Seconds into the track where the beat drops, after the slow intro (measured from the waveform). */
export const BEAT_AT = 5.25;
/** The swirls start this much before the drop: they start at 4.5 s and take about 1.5 s to fade in and a moment
    to grow out from the logo, so they are already turning when the beat lands. */
export const SWIRL_LEAD = 0.75;
/** True while the music is playing past its intro (less the lead): the background's swirls follow this. */
export const beatIsOn = () => !!el && !el.paused && el.currentTime >= BEAT_AT - SWIRL_LEAD;

/** Call once when the app mounts: starts the music on the first interaction, unless switched off. */
let armed = false;
export function startBackgroundAudio() {
  if (armed || typeof window === 'undefined') return;
  armed = true;
  if (readOff()) return;
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  const kick = (e: Event) => {
    // A press on the player itself is handled by the player's own toggle.
    if (e.target instanceof Element && e.target.closest('.now-playing')) return;
    events.forEach((ev) => window.removeEventListener(ev, kick, true));
    if (!readOff() && !isPlaying()) play().catch(() => { /* still blocked; the player button works */ });
  };
  events.forEach((e) => window.addEventListener(e, kick, true));
}

/** Playing state for UI. */
export function useBackgroundAudio() {
  const [playing, setPlaying] = useState(isPlaying);
  useEffect(() => {
    const f = () => setPlaying(isPlaying());
    listeners.add(f);
    f();
    return () => { listeners.delete(f); };
  }, []);
  return { playing, toggle: () => (isPlaying() ? pause() : play().catch(() => {})) };
}
