import { useEffect, useState } from 'react';
import { loadMusicMap } from './beatMap';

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

// ---- the track's clock ------------------------------------------------------------------
// The sphere is a visualizer for this track (SphereViz.tsx): its hum, its kick drum, its laser
// synth, how full it is and its drops each show on it, and the current behind it carries that
// away. None of that is listened for while it plays (that always hears a hit late, and takes
// bass notes for kicks): what happens when in the track was worked out once from the
// instrumental it was made from (scripts/visualizer-map.py -> public/visualizer.bin, read by
// beatMap.ts), and the picture simply looks up where the track is. That stays right through
// pausing and looping, and leaves the music on its ordinary route to the speakers.
// (scripts/visualizer-listen.py records what a browser really plays and checks the picture
// against it.)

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
  loadMusicMap();                  // the background's map of the track: only needed once it plays
  return a.play().then(() => { if (wanted) fadeTo(VOLUME, 1800); else a.pause(); });
};

export const pause = () => {
  wanted = false;
  writeOff(true);
  fadeTo(0, 400, () => audio().pause());
};

export const isPlaying = () => !!el && !el.paused;

/**
 * Mutes the music while the visitor is away at a link that plays its own sound (a video), and
 * unmutes it when they come back to this tab. The track keeps running meanwhile, so the
 * background stays in step with it. If the link opened in a background tab and this page never
 * lost sight, the music comes back on its own after a moment.
 */
let awayDone: (() => void) | null = null;
export const muteWhileAway = () => {
  const a = audio();
  awayDone?.();
  a.muted = true;
  let left = false;
  const away = () => { if (document.hidden || !document.hasFocus()) left = true; };
  const back = () => {
    if (!left || document.hidden) return;
    a.muted = false;
    cleanup();
  };
  const cleanup = () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('blur', away);
    window.removeEventListener('focus', back);
    window.clearTimeout(stay);
    awayDone = null;
  };
  awayDone = cleanup;
  const onVis = () => { away(); back(); };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('blur', away);
  window.addEventListener('focus', back);
  // Never left (the link opened behind this page): unmute after a moment.
  const stay = window.setTimeout(() => { away(); if (!left) { a.muted = false; cleanup(); } }, 1500);
};

/** Seconds into the track where the beat drops, after the slow intro (its first kick is at 5.27). */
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
    if (e.target instanceof Element && e.target.closest('.now-playing, [data-music-toggle]')) return;
    // Entering past the boot screen is not a request for music: wait for the next interaction.
    if (document.querySelector('.boot')) return;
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
