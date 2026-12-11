import { useEffect, useRef } from 'react';
import { FRAMES_PER_BEAT, MODE_HARD, MODE_LOOP, lastAtOrBefore, type MusicMap } from './beatMap';

/**
 * The logo, and the site's music visualizer: a silver sphere drawn live in ASCII.
 *
 * At rest it is the still logo: lit from the top right, a crescent of shadow at the lower
 * left, a faint rim along the bottom (the glyphs of public/sphere.png, which the boot screen
 * still shows). While the background track plays, nearly the whole song is shown on it; the
 * current behind it (VortexBackdrop.tsx) only carries away what the sphere gives off.
 * Everything is looked up in the map of the track (beatMap.ts) by the track's position:
 *
 * - the tune (voice or lead line): a bright, coloured band round the sphere. It sits high on
 *   the sphere for a high note and low for a low one, so it climbs and falls with the melody;
 *   it is as bright as the tune is loud, flares and widens on each new note, and is gone
 *   where there is no tune.
 * - kick: the whole sphere swells (it gains a rim of glyphs) and brightens.
 * - snare: a ring of marks leaves the surface and spreads, and the rows shudder for an instant.
 * - hats and shakers: sparks just off the rim, a few per hit.
 * - bass: the weight of its dark side. The hollow of the crescent fills in on a bass note
 *   and empties in the gaps.
 * - chords: colour. The band, the halo and a trace of the silver itself turn from crimson
 *   through orange to gold as the chords move.
 * - loudness: the halo's reach and strength.
 * - the stuck record: the sphere repeats itself beat for beat (as the sound does), and at
 *   each jump back its rows are torn sideways for an instant.
 * - the distorted riff: molten. The silver turns to embers, amber and gold, and seethes.
 *
 * What it gives off (`takeEmission`) is what the current behind it carries downstream: dye
 * from its upper flank for the high notes and its lower flank for the low ones, a burst from
 * both on a kick, in the sphere's colour of that moment.
 *
 * The `.vortex-sphere` box is the sphere itself (the current treats it as its obstacle); the
 * canvas reaches past it on every side, for the swell, the ring, the sparks and the halo.
 */

/** The still sphere, a glyph per cell (3 x 5 px cells in a 56 px box). */
const BASE = [
  '     #####%%%     ',
  '   ***###%%%%%%   ',
  ' -+***###%%%%%%%% ',
  ' :=++**##%@@@%%%% ',
  ': -=++**#@@@@%%%%#',
  ':  :--++**#%######',
  ':   :::=+***######',
  ' .   .::-=+****## ',
  ' :.    .:-=++**** ',
  '   .     .:==+=   ',
  '     :......:     ',
];
const RAMP = ' .:-=+*#%@';
const TOP = RAMP.length - 1;
const COLS = 18, ROWS = 11;
const LUM = BASE.map((row) => Array.from(row, (ch) => RAMP.indexOf(ch) / TOP));
const BOX = 56;               // px: the box the glyph grid above was drawn for
const CELL_W = 3, CELL_H = 5; // px in that box
const FONT = 4.1;             // px (smaller than the cell: the glyphs stand apart, as in the still logo)
const RADIUS = 27.5;          // px
const REACH = 2.5;            // the canvas is this many boxes across
/** Silver by brightness, dim to bright (the still logo's colours), and the same sphere molten. */
const SILVER = ['#000000', '#39343a', '#55545a', '#74777f', '#9a9fa9', '#adb3be', '#c2c9d5', '#dae1ee', '#eaf0f7', '#f3f6f8'];
const MOLTEN = ['#000000', '#5a1408', '#8a2208', '#b8360c', '#dd4a12', '#f76a1c', '#ff8a24', '#ffab30', '#ffd23f', '#fff0c8'];

// ---- how each part of the music shows -------------------------------------------------
const KICK_RISE = 0.02;       // s: the swell takes this long to reach its peak
const KICK_FALL = 0.16;       // s: and falls back with this time constant
const KICK_SWELL = 0.13;      // how much the sphere grows at the peak (about a column of glyphs)
const KICK_BRIGHT = 0.14;     // and how much brighter it gets (1 = the whole ramp)
const NOTE_RISE = 0.015;      // s: a new note's flare
const NOTE_FALL = 0.24;
const BAND_HIGH = -0.66;      // where the band sits for the tune's highest note (sphere radii; up is negative)
const BAND_LOW = 0.6;         // and its lowest
const BAND_BOW = 0.14;        // the band sags this much at the middle, like a ring seen from above
const BAND_WIDTH = 0.17;      // half-width, radii
const BAND_GAIN = 0.62;       // brightness it adds at full voice
const PITCH_EASE = 0.055;     // s: the band glides to a new note with this time constant
const SNARE_TIME = 0.3;       // s: the ring's life
const SNARE_REACH = 0.6;      // radii it travels beyond the rim
const SNARE_WIDTH = 0.1;      // half-width, radii
const SHUDDER = 0.9;          // columns the rows are thrown sideways as it leaves
const SHUDDER_FALL = 0.045;   // s
const HAT_TIME = 0.11;        // s: a spark's life
const HAT_SPARKS = 4;         // sparks for a full-strength hat
const BASS_FILL = 0.46;       // how far a full bass note fills the dark side
const HALO_REST = 0.13;       // the still logo's glow
const TEAR_TIME = 0.085;      // s: the tear when the stuck record jumps back
const TEAR = 3;               // columns, at most
const SEETHE = 0.2;           // the riff's flicker, of the whole ramp
/** The sphere's own hue: the chords turn it this far either side of orange. */
const HUE = 20, HUE_TURN = 18;

/** Cheap stable hash of a number to [0, 1). */
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hex = (c: string) => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const SILVER_RGB = SILVER.map(hex), MOLTEN_RGB = MOLTEN.map(hex);
/** r, g, b of an hsl colour (h in degrees, s and l 0..1). */
const hsl = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30 + 1200) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
};
const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const str = (c: number[]) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

/** Brightness of the still sphere at grid position (col, row), fractional; 0 off the grid. */
const baseAt = (c: number, r: number) => {
  const c0 = Math.floor(c), r0 = Math.floor(r), tc = c - c0, tr = r - r0;
  const at = (i: number, j: number) => (j < 0 || j >= ROWS || i < 0 || i >= COLS ? 0 : LUM[j][i]);
  return (at(c0, r0) * (1 - tc) + at(c0 + 1, r0) * tc) * (1 - tr) + (at(c0, r0 + 1) * (1 - tc) + at(c0 + 1, r0 + 1) * tc) * tr;
};

// ---- what the sphere is doing right now -------------------------------------------------
const now = {
  on: 0,                        // 0..1: how much of the music shows at all (fades with play / pause)
  kick: 0,                      // the swell, 0..1
  note: 0,                      // a new note's flare, 0..1
  voice: 0,                     // how loud the tune is, 0..1 (0 = no tune)
  pitch: 0.5,                   // how high, 0..1
  bass: 0, chord: 0, energy: 0, hot: 0,
  snareAge: 9, snareAmt: 0, snareSide: 1,
  hatTop: -1,                   // newest hat that may show
  tear: -1,                     // >= 0 while the stuck record's jump shows: which beat
  t: -1,                        // the track's clock
  seethe: 0,                    // a counter that steps a few times a beat, for the riff's flicker
};
let voiced = false;
let map_: MusicMap | null = null;   // the map in use (the hats' sparks are read from it while drawing)
// What the sphere has given off since the current last asked: the most of each.
const out = { high: 0, low: 0, glow: 0, turn: 0, heat: 0 };
export interface Emission {
  /** Dye for the two flanks, 0..1: the upper one carries the high notes, the lower the low ones, both the kick. */
  readonly high: number; readonly low: number;
  /** How bright the sphere is, 0..1; which way the chords have turned its colour, -1..1; how molten, 0..1. */
  readonly glow: number; readonly turn: number; readonly heat: number;
}
/** What the sphere has given off since the last call: the current behind it carries this away. */
export const takeEmission = (): Emission => {
  const e = { ...out };
  out.high = 0; out.low = 0; out.glow = 0;
  return e;
};
/** The sphere's brightness this instant, 0..1. */
export const sphereGlow = () => glowNow;
let glowNow = 0;

const ease = (from: number, to: number, dt: number, tau: number) => from + (to - from) * (1 - Math.exp(-dt / tau));
const pulse = (age: number, rise: number, fall: number) => (age < 0 ? 0 : age < rise ? age / rise : Math.exp(-(age - rise) / fall));

/**
 * Moves the sphere on to track time `t` (seconds; < 0 while nothing plays) and draws it.
 * `heardTo` is the furthest the track has really played (nothing later is shown), `gain` how
 * visible the music is in the picture at all (0..1), `dt` the seconds since the last call.
 */
export const driveSphere = (map: MusicMap | null, t: number, heardTo: number, gain: number, dt: number) => {
  const s = now;
  map_ = map;
  s.on = gain;
  s.t = t;
  let pitchTo = -1, voiceTo = 0, bassTo = 0, chordTo = 0, energyTo = 0, hotTo = 0;
  s.kick = 0; s.note = 0; s.snareAmt = 0; s.snareAge = 9; s.hatTop = -1; s.tear = -1;
  if (map && t >= 0 && gain > 0) {
    const upTo = Math.min(t, heardTo);
    const k = lastAtOrBefore(map.kick.t, upTo);
    if (k >= 0) s.kick = (0.45 + 0.55 * (map.kick.s[k] / 255)) * pulse(t - map.kick.t[k], KICK_RISE, KICK_FALL);
    const sn = lastAtOrBefore(map.snare.t, upTo);
    if (sn >= 0 && t - map.snare.t[sn] < SNARE_TIME) {
      s.snareAge = t - map.snare.t[sn]; s.snareAmt = 0.55 + 0.45 * (map.snare.s[sn] / 255); s.snareSide = sn & 1 ? 1 : -1;
    }
    const nt = lastAtOrBefore(map.note.t, upTo);
    if (nt >= 0) s.note = (0.5 + 0.5 * (map.note.s[nt] / 255)) * pulse(t - map.note.t[nt], NOTE_RISE, NOTE_FALL);
    s.hatTop = lastAtOrBefore(map.hat.t, upTo);
    const step = map.period / FRAMES_PER_BEAT;
    const n = Math.floor((upTo - map.first) / step);
    if (n >= 0 && n < map.frames && t - upTo < 0.25) {
      if (map.pitch[n] > 0) { pitchTo = (map.pitch[n] - 1) / 254; voiceTo = Math.max(0.4, map.lead[n] / 255); }
      bassTo = map.bass[n] / 255; chordTo = map.chord[n] / 127.5 - 1; energyTo = map.energy[n] / 255;
      hotTo = map.mode[n] === MODE_HARD ? 1 : 0;
      if (map.mode[n] === MODE_LOOP) {
        const beat = Math.floor((upTo - map.first) / map.period);
        if (upTo - (map.first + beat * map.period) < TEAR_TIME) s.tear = beat;
      }
      s.seethe = Math.floor((upTo - map.first) / (step * 1.5));
    }
  }
  // A new phrase starts on its own note; within one, the band glides from note to note.
  if (pitchTo >= 0) { s.pitch = voiced ? ease(s.pitch, pitchTo, dt, PITCH_EASE) : pitchTo; voiced = true; }
  else if (s.voice < 0.03) voiced = false;
  s.voice = ease(s.voice, voiceTo, dt, voiceTo > s.voice ? 0.04 : 0.11);
  s.bass = ease(s.bass, bassTo, dt, 0.05);
  s.chord = ease(s.chord, chordTo, dt, 0.16);
  s.energy = ease(s.energy, energyTo, dt, 0.4);
  s.hot = ease(s.hot, hotTo, dt, 0.12);
  if (s.hot < 0.005) s.hot = 0;

  // What it gives off: its brightness, and dye for the flank the tune is nearer.
  const sing = s.voice * (0.3 + 0.7 * s.note);
  glowNow = gain * clamp01(0.2 * s.energy + 0.5 * s.kick + 0.45 * sing + 0.12 * s.bass + 0.3 * s.hot);
  const both = 0.07 + 0.08 * s.energy + 0.8 * s.kick + 0.25 * s.hot;
  out.high = Math.max(out.high, clamp01(both + 0.85 * sing * s.pitch));
  out.low = Math.max(out.low, clamp01(both + 0.85 * sing * (1 - s.pitch)));
  out.glow = Math.max(out.glow, glowNow);
  out.turn = s.chord; out.heat = s.hot;
  surfaces.forEach(paint);
};

// ---- drawing ----------------------------------------------------------------------------
interface Surface {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  key: string;                  // what it was last sized for
  u: number;                    // px per px of the 56 px design
  size: number;                 // canvas side, layout px
  font: string;
  still: boolean;               // the still sphere is what is on it now
}
const surfaces = new Set<Surface>();

const fit = (f: Surface) => {
  const box = f.canvas.parentElement;
  if (!box) return false;
  // Drawn at twice the screen's own resolution at least: 5 px glyphs need it to stay glyphs.
  const dpr = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
  const side = box.offsetWidth;
  // The desktop page is a stage scaled to the window: draw at the size it is really shown.
  const shown = box.getBoundingClientRect().width || side;
  const key = `${side}:${shown.toFixed(2)}:${dpr}`;
  if (key === f.key) return true;
  if (side < 2) return false;
  f.key = key;
  f.u = side / BOX;
  f.size = side * REACH;
  const px = Math.max(1, Math.round(shown * REACH * dpr));
  f.canvas.width = px; f.canvas.height = px;
  f.ctx.setTransform(px / f.size, 0, 0, px / f.size, 0, 0);
  const family = getComputedStyle(f.canvas).getPropertyValue('--f-ui').trim() || 'monospace';
  f.font = `700 ${FONT * f.u}px ${family}`;
  f.still = false;
  return true;
};

let fitCheck = 0;
const paint = (f: Surface) => {
  const s = now, on = s.on;
  // Sizes are checked now and then (a resize, a zoom, a different screen), not on every frame.
  if (on > 0 ? ++fitCheck % 30 === 0 : !f.still) fit(f);
  if (!f.key) return;
  if (on <= 0 && f.still) return;
  const { ctx, u, size } = f;
  const mid = size / 2, R = RADIUS * u, cw = CELL_W * u, ch = CELL_H * u;
  const kick = s.kick * on, voice = s.voice * on, note = s.note * on, bass = s.bass * on, hot = s.hot * on, energy = s.energy * on;
  const swell = 1 + KICK_SWELL * kick * (1 + 0.4 * hot);
  ctx.clearRect(0, 0, size, size);

  // Colours of this moment: silver, turned a little toward the chords' hue; embers in the riff.
  const hue = HUE + HUE_TURN * s.chord + 14 * hot;
  const tone = hsl(hue, 1, 0.6);
  const tint = on * (0.05 + 0.1 * voice + 0.06 * kick);
  const body: string[] = [], band: string[] = [];
  for (let i = 0; i <= TOP; i++) {
    const metal = mix(mix(SILVER_RGB[i], tone, tint * (i / TOP)), MOLTEN_RGB[i], hot);
    body.push(str(metal));
    band.push(str(mix(metal, hsl(hue + 22 * hot, 1, 0.5 + 0.3 * (i / TOP) + 0.06 * hot), 0.8)));
  }

  // Halo: the still logo's soft glow, reaching further and stronger the louder the music.
  const glow = on * clamp01(0.55 * energy + 0.35 * kick + 0.3 * voice * (0.5 + 0.5 * note) + 0.3 * hot);
  const haloR = R * (1.45 + 0.95 * glow);
  const haloRgb = mix(mix([205, 214, 232], tone, on * clamp01(0.25 + 0.5 * voice + 0.3 * kick)), [255, 138, 36], hot).map(Math.round).join(',');
  const g = ctx.createRadialGradient(mid, mid, R * 0.5, mid, mid, Math.min(haloR, mid));
  const haloA = HALO_REST + 0.26 * glow;
  g.addColorStop(0, `rgba(${haloRgb},${haloA.toFixed(3)})`);
  g.addColorStop(0.55, `rgba(${haloRgb},${(haloA * 0.38).toFixed(3)})`);
  g.addColorStop(1, `rgba(${haloRgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.font = f.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let inked = '';
  const put = (ch: string, colour: string, alpha: number, x: number, y: number) => {
    if (colour !== inked) { inked = colour; ctx.fillStyle = colour; }
    ctx.globalAlpha = alpha;
    ctx.fillText(ch, x, y);
  };

  // The band's place and strength; the snare's ring; the shudder and the tear.
  const bandY = BAND_LOW + (BAND_HIGH - BAND_LOW) * s.pitch;
  const bandW = BAND_WIDTH * (1 + 0.45 * note);
  const bandUp = voice * BAND_GAIN * (0.5 + 0.5 * note);
  const ringOn = on > 0 && s.snareAmt > 0;
  const ringAt = 1.06 + SNARE_REACH * Math.pow(s.snareAge / SNARE_TIME, 0.7);
  const ringUp = ringOn ? s.snareAmt * on * (1 - s.snareAge / SNARE_TIME) : 0;
  const shudder = ringOn ? SHUDDER * s.snareAmt * on * s.snareSide * Math.exp(-s.snareAge / SHUDDER_FALL) : 0;
  const tear = on > 0 ? s.tear : -1;
  const spanC = Math.floor(mid / cw), spanR = Math.floor(mid / ch);
  for (let j = -spanR; j <= spanR; j++) {
    const y = j * ch, Y = y / R;
    let slip = j & 1 ? shudder : -shudder;
    if (tear >= 0 && hash(j * 7.3 + tear) > 0.55) slip += Math.round((hash(j * 3.1 + tear * 1.7) - 0.5) * 2 * TEAR);
    for (let i = -spanC; i <= spanC; i++) {
      const x = (i + 0.5) * cw, X = x / R;
      const r = Math.hypot(X, Y);
      let lum = 0, colour = body, alpha = 1;
      if (r < swell + 0.25) {
        const rest = baseAt((COLS - 1) / 2 + (i + 0.5 - slip) / swell, (ROWS - 1) / 2 + j / swell);
        if (rest > 0.04) {
          lum = rest + KICK_BRIGHT * kick;
          const xs = X / swell, ys = Y / swell;
          // Bass: the dark side fills in.
          lum += BASS_FILL * bass * (1 - rest) * (1 - rest) * Math.max(0, 1 - 0.8 * (xs * xs + ys * ys));
          // The tune's band.
          if (bandUp > 0.01) {
            const off = (ys - bandY - BAND_BOW * Math.sqrt(Math.max(0, 1 - xs * xs))) / bandW;
            const lit = Math.exp(-off * off);
            if (lit > 0.05) { lum += bandUp * lit; if (lit > 0.4) colour = band; }
          }
          if (hot > 0) lum += SEETHE * hot * (hash(i * 13.7 + j * 31.3 + s.seethe * 7.1) - 0.5);
        }
      }
      if (lum <= 0 && ringUp > 0.02 && r > swell) {
        const off = (r - ringAt) / SNARE_WIDTH;
        if (off > -1.6 && off < 1.6) { lum = 0.5 * Math.exp(-off * off); alpha = Math.min(1, 1.3 * ringUp); colour = hot > 0.5 ? band : body; }
      }
      const level = lum >= 1 ? TOP : Math.round(lum * TOP);
      if (level <= 0) continue;
      put(RAMP[level], colour[level], alpha, mid + x, mid + y);
    }
  }

  // Hats: sparks just off the rim. Where they land is fixed by which hat it is.
  if (on > 0 && map_ && s.hatTop >= 0) {
    for (let hat = s.hatTop; hat >= 0; hat--) {
      const age = s.t - map_.hat.t[hat];
      if (age >= HAT_TIME) break;
      const strength = 0.4 + 0.6 * (map_.hat.s[hat] / 255);
      for (let q = Math.round(HAT_SPARKS * strength); q > 0; q--) {
        const seed = hat * 37.7 + q * 5.3;
        const angle = hash(seed) * 2 * Math.PI, far = swell * (1.16 + 0.3 * hash(seed + 1.9));
        const i = Math.round((Math.cos(angle) * far * R) / cw - 0.5), j = Math.round((Math.sin(angle) * far * R) / ch);
        put("*+'*"[Math.floor(hash(seed + 4.7) * 4)], hot > 0.5 ? band[TOP] : body[TOP], on * strength * (1 - age / HAT_TIME) ** 0.6, mid + (i + 0.5) * cw, mid + j * ch);
      }
    }
  }
  ctx.globalAlpha = 1;
  f.still = on <= 0;
};

/** The logo: a silver sphere drawn in ASCII. The background current treats it as its obstacle. */
export function Sphere({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const f: Surface = { canvas, ctx, key: '', u: 1, size: BOX * REACH, font: '', still: false };
    surfaces.add(f);
    const redraw = () => { f.key = ''; f.still = false; paint(f); };
    redraw();
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) redraw(); }).catch(() => { /* no font API */ });
    window.addEventListener('resize', redraw);
    return () => { alive = false; surfaces.delete(f); window.removeEventListener('resize', redraw); };
  }, []);
  return (
    <span className={className ? `vortex-sphere ${className}` : 'vortex-sphere'} aria-hidden>
      <canvas ref={ref} />
    </span>
  );
}
