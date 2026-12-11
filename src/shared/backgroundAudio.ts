import { useEffect, useState } from 'react';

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

// ---- beat detection -------------------------------------------------------------------
// The background sends a faint pulse down its lines on each strong hit of the kick or bass.
// To hear those, the music is routed through Web Audio (element -> analyser -> speakers)
// and the energy in the lowest band is watched for sudden jumps. The element's own volume
// still applies on that route, so the fades work as before. If any of it can't be set up,
// the music simply plays the ordinary way and there are no pulses.
const BAND_LO = 40, BAND_HI = 150;   // Hz: where the kick and bass sit
const ONSET_RATIO = 1.7;             // a hit: the band's energy this far above its recent average
const ONSET_GAP = 250;               // ms: no second hit sooner than this
const ONSET_FLOOR = 1e-5;           // the quiet intro's own flutter (some 40 dB under the kicks) is not a hit
const AVG_MS = 450;                  // how far back "recent" reaches
const POLL_MS = 16;

/**
 * Turns a stream of band-energy readings into hits. Feed it the energy and the time (ms)
 * of each reading; it answers true on the reading where a hit starts.
 */
export function createBeatDetector() {
  let avg = 0, prev = 0, lastAt = -1e9, lastMs = -1;
  return (energy: number, ms: number) => {
    const dt = lastMs < 0 ? POLL_MS : Math.max(1, ms - lastMs);
    lastMs = ms;
    // Louder than the recent average by a clear margin, still rising, and not right after another.
    const hit = energy > ONSET_FLOOR && energy > avg * ONSET_RATIO && energy > prev && ms - lastAt >= ONSET_GAP;
    if (hit) lastAt = ms;
    avg += (energy - avg) * (1 - Math.exp(-dt / AVG_MS));
    prev = energy;
    return hit;
  };
}

/** Energy between BAND_LO and BAND_HI in an analyser's spectrum (dB per bin, as the analyser gives it). */
export const bandEnergy = (db: Float32Array, sampleRate: number, fftSize: number) => {
  const hz = sampleRate / fftSize;
  const lo = Math.max(1, Math.round(BAND_LO / hz)), hi = Math.max(lo, Math.round(BAND_HI / hz));
  let e = 0;
  for (let i = lo; i <= hi; i++) e += Math.pow(10, db[i] / 10);
  return e;
};

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let spectrum: Float32Array | null = null;
let wired = false;                   // tried once; never again if it failed
let pollTimer = 0;
let beatAt = 0, beatCount = 0;
const detect = createBeatDetector();

const poll = () => {
  if (!ctx || !analyser || !spectrum) return;
  analyser.getFloatFrequencyData(spectrum);
  const now = performance.now();
  if (detect(bandEnergy(spectrum, ctx.sampleRate, analyser.fftSize), now)) { beatAt = now; beatCount++; }
};

/** Routes the element through the analyser. Must first run inside a click or key press. */
const wire = (a: HTMLAudioElement) => {
  if (!wired) {
    wired = true;
    // Nothing to pulse when motion is reduced, so the music is left on its ordinary route.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      const made = new AudioContext();
      const node = made.createAnalyser();
      node.fftSize = 2048;
      node.smoothingTimeConstant = 0;
      // From here on the element is only heard through this context.
      made.createMediaElementSource(a).connect(node);
      node.connect(made.destination);
      ctx = made; analyser = node; spectrum = new Float32Array(node.frequencyBinCount);
      const watch = () => {
        window.clearInterval(pollTimer);
        if (!a.paused) pollTimer = window.setInterval(poll, POLL_MS);
      };
      a.addEventListener('play', watch);
      a.addEventListener('pause', watch);
      // A context the browser put to sleep (tab in the background, phone call) would mute the music.
      document.addEventListener('visibilitychange', () => { if (!document.hidden && !a.paused) made.resume().catch(() => {}); });
      watch();
    } catch { ctx = null; analyser = null; spectrum = null; }
  }
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => { /* stays silent until the next press */ });
};

/** When the last strong hit was heard (performance.now() clock); 0 if none yet. */
export const beatPulse = () => beatAt;
/** How many hits have been heard so far. */
export const beatHits = () => beatCount;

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
  wire(a);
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
