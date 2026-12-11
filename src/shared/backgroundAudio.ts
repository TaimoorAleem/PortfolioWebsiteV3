import { useEffect, useState } from 'react';
import { BEAT_COUNT, BEAT_FIRST, BEAT_KICKS, BEAT_PERIOD } from './beatMap';

/**
 * Site-wide background music. One <audio> element for the whole app, so the track keeps
 * playing while the visitor moves between pages.
 *
 * Browsers block sound until the visitor interacts with the page, so the music starts on
 * their first click, tap or key press (unless they switched it off earlier; that choice is
 * remembered). It fades in rather than starting at full volume.
 */

export const TRACK = { title: 'LET IT HAPPEN', src: '/audio/slowed-and-muffled.mp3' };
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

// ---- the beat --------------------------------------------------------------------------
// The background's sphere flashes, and sends a burst down its swirls, on each kick of the
// music. The kicks are not listened for while it plays (that always hears them late, and
// takes bass notes for kicks): the track keeps strict time, so where its beats fall was
// worked out once from the audio file (scripts/beat-map.py -> beatMap.ts) and here the
// track's own position is simply looked up. That stays right through pausing and looping,
// and leaves the music on its ordinary route to the speakers.

// The track's position, steadied: some browsers only move currentTime forward in steps of
// tens of ms, so its offset from the page's clock is averaged (and taken afresh after any
// jump: a start, a loop back, a stall).
let clockOff = NaN;                  // s: currentTime less the page clock
/** Seconds into the track right now, or -1 while it isn't playing. */
export const trackTime = () => {
  if (!el || el.paused) { clockOff = NaN; return -1; }
  const now = performance.now() / 1000, off = el.currentTime - now;
  if (!(Math.abs(off - clockOff) < 0.08)) clockOff = off;
  else clockOff += (off - clockOff) * 0.05;
  return Math.max(0, clockOff + now);
};

/** Seconds into the track of beat n. */
export const beatTime = (n: number) => BEAT_FIRST + n * BEAT_PERIOD;
/** The last beat at or before `t` seconds into the track (negative before the first). */
export const beatBefore = (t: number) => Math.floor((t - BEAT_FIRST) / BEAT_PERIOD);
/** True if beat n carries a kick. */
export const beatKicks = (n: number) =>
  n >= 0 && n < BEAT_COUNT && (parseInt(BEAT_KICKS[n >> 2], 16) & (8 >> (n & 3))) !== 0;
/** Where the track hits hardest, in seconds (measured from the audio's energy above the bass,
    beat by beat): everything stops for a beat at 7:21 and the distorted riff comes in on the
    next one, twelve bars long; the same riff returns for the last bars before the fade-out. */
const HARD: ReadonlyArray<readonly [number, number]> = [[441.2, 468.3], [509.0, 533.8]];
/** True if beat n falls in one of the track's hardest stretches. */
export const beatIsHard = (n: number) => {
  const t = beatTime(n);
  return HARD.some(([from, to]) => t >= from && t < to);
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
