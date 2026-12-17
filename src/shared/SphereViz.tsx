import { useEffect, useRef } from 'react';
import { channelAt, curveAt, lastAtOrBefore, type MusicMap } from './beatMap';

/**
 * The logo, and the site's music visualizer: a silver sphere drawn live in ASCII.
 *
 * It is a whole ball of glyphs, lit from the top right (the highlight sits there) and shaded
 * gently toward the lower left, with no dark side: heavy marks where it is bright, lighter
 * ones round the far edge. Until the music plays, and whenever it is paused, it is switched
 * off: the same glyphs in a dim flat grey, with no glow. Through the track's quiet intro it
 * slowly comes on, still subdued, and on the first beat it is lit in full, at once. (The boot screen shows the older drawing of it,
 * public/sphere.png, with a crescent of shadow.) While the background track plays, the song shows on it; the current behind it
 * (VortexBackdrop.tsx) carries away what the sphere gives off. Everything is looked up in the
 * map of the track (beatMap.ts) by the track's position:
 *
 * - the tune: a bright band round the sphere that sits higher the higher the tune's note and
 *   glides to each new note as it sounds (quick in the riffs). The tune is whichever line is on top (the map says
 *   where the band sits for each note): the bass line, every note of the riff at the drops, the
 *   chords' lowest voice in the break, their quick two-note figure in the second part, and the
 *   deep humming layer's tune over the stuck record. The band glows as strongly as the hum (the
 *   sustained chords and drones) sounds: it fades in with the faint held note before the beat
 *   drops. Through the stuck record it shows only over the deep layer's tune.
 * - the kick drum: the whole sphere swells (it gains a rim of glyphs) and brightens.
 * - the laser synth: a ring leaves the rim on each of its pulses (six to the bar wherever it
 *   plays), wider for a longer pulse.
 * - how many layers are playing: the glow round it (small and faint, so it sits quietly in the
 *   page), which dims when they drop out.
 * - colour: one calm colour for the whole of it. Cool silver in the calm parts, a little
 *   warmer as the drums build, warm amber after the first drop; molten gold only at the
 *   drops: it is there with the drop's first hit and builds to full over the bar after it,
 *   with white-hot flashes on the kicks.
 * - the stuck record: the sphere slides a little through each beat and jumps back as the
 *   sound does, its rows torn sideways for an instant.
 * - the loop's twisting: its rows start to wind from side to side and the band to ripple, and
 *   once the twisting is clear a violet, magenta and teal sheen runs over it (the only time
 *   its hue moves), deeper as the twisting builds.
 *
 * What it gives off (`takeEmission`) is what the current behind it carries downstream: a
 * thread of dye from each flank, a burst on a kick, in the sphere's heat of that moment.
 *
 * The `.vortex-sphere` box is the sphere itself (the current treats it as its obstacle); the
 * canvas reaches past it on every side, for the swell, the rings and the glow.
 */

/** The still sphere, a glyph per cell (3 x 5 px cells in a 56 px box): a ball under a soft light, by its normals. */
const BASE = [
  '     **######     ',
  '   **###%%%%%%#   ',
  ' ++**##%%%@@@@%%# ',
  ' +**###%%%@@@@%%# ',
  '++***###%%%%%%%%##',
  '=++***####%%%%%###',
  '=+++***##########*',
  ' =+++*****#####** ',
  ' ===++++********+ ',
  '   ===+++++++++   ',
  '     ========     ',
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
/** Silver by brightness, dim to bright (the still logo's colours); the same sphere warm; and molten. */
const SILVER = ['#000000', '#39343a', '#55545a', '#74777f', '#9a9fa9', '#adb3be', '#c2c9d5', '#dae1ee', '#eaf0f7', '#f3f6f8'];
const AMBER = ['#000000', '#3d2a20', '#5e3f2a', '#835734', '#ad7440', '#c98848', '#e09c52', '#f2b266', '#f9c98c', '#fbe3c2'];
const MOLTEN = ['#000000', '#5a1408', '#8a2208', '#b8360c', '#dd4a12', '#f76a1c', '#ff8a24', '#ffab30', '#ffd23f', '#fff0c8'];

// ---- how each part of the music shows -------------------------------------------------
const KICK_RISE = 0.02;       // s: the swell takes this long to reach its peak
const KICK_FALL = 0.16;       // s: and falls back with this time constant
const KICK_SWELL = 0.13;      // how much the sphere grows at the peak (about a column of glyphs)
const KICK_BRIGHT = 0.14;     // and how much brighter it gets (1 = the whole ramp)
const BAND_HIGH = -0.7;       // where the band sits at the top of its travel (sphere radii; up is negative)
const BAND_LOW = 0.66;        // and at the bottom: the notes the song uses come a row of glyphs apart
const BAND_BOW = 0.14;        // the band sags this much at the middle, like a ring seen from above
const BAND_WIDTH = 0.19;      // half-width, radii
const BAND_GAIN = 0.5;        // brightness it adds at the hum's full strength
const RING_TIME = 0.5;        // s: a laser ring's life
const RING_REACH = 1.05;      // radii it travels beyond the rim
const RING_WIDTH = 0.085;     // half-width, radii, of the shortest pulse's ring
const HALO_REST = 0.07;       // the still logo's glow: this strong at the sphere,
const HALO_FROM = 0.5;        // from this many radii out
const HALO_TO = 1.3;          // to nothing at this many,
const HALO_KNEE = 0.55, HALO_KNEE_ALPHA = 0.38;   // by way of this share of the strength this far along
const HALO_GROW = 0.45;       // radii wider with the music at its most,
const HALO_GAIN = 0.12;       // and this much stronger
const DIM = 0.3;              // of its brightness the sphere keeps when every layer has dropped out
const TEAR_TIME = 0.085;      // s: the tear when the stuck record jumps back
const TEAR = 3;               // columns, at most
const SKIP = 1.1;             // columns the sphere slides through each turn of the loop before it jumps back
const WARP = 1.5;             // columns the rows wind from side to side at the twisting's deepest
const SHEEN = 0.6;            // how far the twisting's sheen colours the sphere at its deepest
const SHEEN_FROM = 0.5;       // the sheen starts once the twisting is this deep (the map's 0..1)
const SHEEN_HUES = [178, 204, 232, 262, 290, 318];   // teal .. violet .. magenta, degrees
const SEETHE = 0.2;           // molten gold's flicker, of the whole ramp
const HEAT_UP = 0.012;         // s: the colour follows the map's heat with this time constant when it rises (a drop lands at once),
const HEAT_DOWN = 0.06;       // and this one when it falls
const OFF = 0.38;              // switched off: this much of its brightness, and no colour
const POWER_INTRO = 0.55;     // how far it has come on by the end of the intro
const BEAT_AT = 5.25;         // s: the first beat, until the map (which has it exactly) has loaded
const WARM_AT = 0.45;         // the map's heat at which the sphere is fully warm amber; above it, toward gold

/** Cheap stable hash of a number to [0, 1). */
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const hex = (c: string) => { const v = parseInt(c.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const SILVER_RGB = SILVER.map(hex), AMBER_RGB = AMBER.map(hex), MOLTEN_RGB = MOLTEN.map(hex);
/** The sphere switched off: each silver in grey, dimmed. */
const OFF_RGB = SILVER_RGB.map((c) => { const v = Math.round(OFF * (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2])); return [v, v, v]; });
const COOL = [196, 222, 255], WARM = [255, 172, 84], GOLD = [255, 224, 128], LASER = [208, 236, 255];
/** r, g, b of an hsl colour (h in degrees, s and l 0..1). */
const hsl = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + h / 30 + 1200) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
};
const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const str = (c: number[]) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

// ---- light theme -------------------------------------------------------------------------
// On the light (warm stone) ground the sphere is shaded as a lit ball: each cell takes its colour
// from how much light that point of the ball catches (catchAt, lit from the top right), on a
// fire ramp from deep rust in the shade through red-orange and orange to gold at the
// highlight. Its laser rings and glow are orange. (fire() still colours what is not the ball.)
const isLight = () => typeof document !== 'undefined' && document.documentElement.dataset.theme === 'paper';
const FIRE = [[0, hsl(320, 0.5, 0.2)], [0.4, hsl(350, 0.75, 0.3)], [0.68, hsl(12, 0.9, 0.42)], [0.86, hsl(28, 1, 0.48)], [1, hsl(44, 1, 0.54)]] as const;
const lightOf = (c: number[]) => (Math.max(c[0], c[1], c[2]) + Math.min(c[0], c[1], c[2])) / 510;
const fire = (c: number[]) => {
  // Stretched, so the shaded side reaches deep red even while the whole ball is lit.
  const l = Math.pow(clamp01((lightOf(c) - 0.25) / 0.72), 1.35);
  for (let i = 1; i < FIRE.length; i++) {
    if (l <= FIRE[i][0]) return mix(FIRE[i - 1][1], FIRE[i][1], (l - FIRE[i - 1][0]) / (FIRE[i][0] - FIRE[i - 1][0]));
  }
  return FIRE[FIRE.length - 1][1];
};
/** A coloured state (the twisting's sheen) on the light ground: its own hue, vivid and mid-dark. */
const vivid = (c: number[]) => {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (d < 0.08) return fire(c);
  const h = hi === r ? 60 * (((g - b) / d) % 6) : hi === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return hsl(h, 0.9, 0.3 + 0.18 * lightOf(c));
};
const RING = hex('#e06a1a'), RING_HOT = hex('#f2a52a'), GLOW_LIGHT = [236, 112, 28];
/** Light theme: the ball's colour by how much light a point of it catches (0 in the shade at the
    lower left, 1 at the highlight at the top right), so it is shaded as a ball, not by glyph. */
const BALL: readonly (readonly [number, number[]])[] = [
  [0, hex('#4a1206')], [0.45, hex('#8e2a0e')], [0.75, hex('#cc541c')], [0.9, hex('#ec8a2a')], [1, hex('#f7b52a')],
];
const ballAt = (t: number) => {
  for (let i = 1; i < BALL.length; i++) if (t <= BALL[i][0]) return mix(BALL[i - 1][1], BALL[i][1], (t - BALL[i - 1][0]) / (BALL[i][0] - BALL[i - 1][0]));
  return BALL[BALL.length - 1][1];
};
/** How much light the sphere catches at (x, y) (in radii, y down): lit from the top right and in front. */
const catchAt = (x: number, y: number) => {
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  return clamp01(0.5 * x - 0.5 * y + 0.707 * z);
};
const BALL_STEPS = 24;
const BAND_SHADE = hex('#e9c27a'), BAND_LIT = hex('#fff6dc');
const SOLID = 7;   // the lightest glyph a cell of the light-theme ball is drawn with (of RAMP)

/** Brightness of the still sphere at grid position (col, row), fractional; 0 off the grid. */
const baseAt = (c: number, r: number) => {
  const c0 = Math.floor(c), r0 = Math.floor(r), tc = c - c0, tr = r - r0;
  const at = (i: number, j: number) => (j < 0 || j >= ROWS || i < 0 || i >= COLS ? 0 : LUM[j][i]);
  return (at(c0, r0) * (1 - tc) + at(c0 + 1, r0) * tc) * (1 - tr) + (at(c0, r0 + 1) * (1 - tc) + at(c0 + 1, r0 + 1) * tc) * tr;
};

// ---- what the sphere is doing right now -------------------------------------------------
const now = {
  on: 0,                        // 0..1: how much of the music shows at all (fades with play / pause)
  power: 0,                     // 0 switched off .. 1 lit
  kick: 0,                      // the swell, 0..1
  hum: 0,                       // how strong the hum is, 0..1
  band: 0,                      // how strongly the band shows, 0..1
  pitch: 0.5,                   // how high the band sits for the tune's note, 0..1
  full: 1,                      // how many layers play, 0..1
  heat: 0,                      // the map's heat, 0..1
  twist: 0, wave: 0,            // how deep the loop's twisting is, 0..1, and its wave of the moment, -1..1
  skip: -1,                     // >= 0 inside the stuck record: how far through the present turn, 0..1
  tear: -1,                     // >= 0 while the stuck record's jump shows: which turn
  ringTop: -1,                  // newest laser pulse that may show
  t: -1,                        // the track's clock
  seethe: 0,                    // a counter that steps a few times a beat, for molten gold's flicker
};
let map_: MusicMap | null = null;   // the map in use (the laser rings are read from it while drawing)
// What the sphere has given off since the current last asked: the most of each.
const out = { burst: 0, glow: 0, heat: 0 };
export interface Emission {
  /** The kick's burst, 0..1 (the most since the last call); how bright the sphere is, 0..1; its heat, 0..1. */
  readonly burst: number; readonly glow: number; readonly heat: number;
}
/** What the sphere has given off since the last call: the current behind it carries this away. */
export const takeEmission = (): Emission => {
  const e = { ...out };
  out.burst = 0; out.glow = 0;
  return e;
};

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
  let pitchTo = -1, humTo = 0, bandTo = 0, fullTo = 1, heatTo = 0, twistTo = 0;
  s.kick = 0; s.tear = -1; s.skip = -1; s.ringTop = -1; s.wave = 0;
  if (map && t >= 0 && gain > 0) {
    const upTo = Math.min(t, heardTo);
    const k = lastAtOrBefore(map.kick.t, upTo);
    if (k >= 0) s.kick = (0.4 + 0.6 * (map.kick.s[k] / 255)) * pulse(t - map.kick.t[k], KICK_RISE, KICK_FALL);
    s.ringTop = lastAtOrBefore(map.laser.t, upTo);
    if (t - upTo < 0.25) {
      // The band glides from the note before to this one, in the time the map gives the note.
      const n = lastAtOrBefore(map.note.t, upTo);
      if (n >= 0) {
        const to = map.note.h[n] / 255, from = n > 0 ? map.note.h[n - 1] / 255 : to;
        const k = clamp01((upTo - map.note.t[n]) / (map.note.glide[n] * 0.004));
        pitchTo = from + (to - from) * k * k * (3 - 2 * k);
      }
      humTo = channelAt(map.hum, map.rate, upTo);
      bandTo = channelAt(map.band, map.rate, upTo);
      fullTo = channelAt(map.full, map.rate, upTo);
      heatTo = curveAt(map.heat, upTo);
      twistTo = curveAt(map.twist, upTo);
      s.wave = channelAt(map.wave, map.rate, upTo) * (255 / 127) - 128 / 127;
      if (upTo >= map.loopStart && upTo < map.loopEnd) {
        const turn = (upTo - map.loopStart) / map.loopPeriod, whole = Math.floor(turn);
        s.skip = turn - whole;
        if ((turn - whole) * map.loopPeriod < TEAR_TIME && whole > 0) s.tear = whole;
      }
      s.seethe = Math.floor((upTo - map.first) / (map.period * 0.1875));
    }
  }
  if (pitchTo >= 0) s.pitch = pitchTo;
  // Switched off until the music plays; coming on slowly through the intro; lit on the first
  // beat. Paused, it goes off again (in about half the time the rest of the picture takes).
  // Through the fade-out at the end of the track it goes off with the music, back to grey.
  let powerTo = 0;
  if (t >= 0 && gain > 0) {
    const beatAt = map && map.kick.t.length ? map.kick.t[0] : BEAT_AT;
    const k = clamp01(t / beatAt);
    const left = map ? channelAt(map.level, map.rate, t) : 1;   // how loud the music still is (1 until the fade)
    powerTo = (t >= beatAt ? left : POWER_INTRO * k * k * (3 - 2 * k)) * clamp01(2 * gain - 1);
  }
  s.power = ease(s.power, powerTo, dt, 0.03);
  if (s.power < 0.004) s.power = 0;
  s.hum = ease(s.hum, humTo, dt, 0.1);
  s.band = ease(s.band, bandTo, dt, 0.1);
  s.full = ease(s.full, fullTo, dt, 0.03);
  s.heat = ease(s.heat, heatTo, dt, heatTo > s.heat ? HEAT_UP : HEAT_DOWN);
  s.twist = ease(s.twist, twistTo, dt, twistTo < s.twist ? 0.025 : 0.08);   // it stops dead at the drop
  if (s.heat < 0.004) s.heat = 0;
  if (s.twist < 0.004) s.twist = 0;

  const glow = gain * clamp01((0.12 + 0.14 * s.hum + 0.5 * s.kick + 0.3 * clamp01((s.heat - WARM_AT) / (1 - WARM_AT))) * (DIM + (1 - DIM) * s.full));
  out.burst = Math.max(out.burst, s.kick);
  out.glow = Math.max(out.glow, glow);
  out.heat = s.heat;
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
  light?: boolean;              // drawn for the light theme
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

const MAX_RINGS = 6;
const ringAt = new Float32Array(MAX_RINGS), ringUp = new Float32Array(MAX_RINGS), ringWide = new Float32Array(MAX_RINGS);

let fitCheck = 0;
const paint = (f: Surface) => {
  const s = now, on = s.on;
  // Sizes are checked now and then (a resize, a zoom, a different screen), not on every frame.
  if (on > 0 ? ++fitCheck % 30 === 0 : !f.still) fit(f);
  if (!f.key) return;
  const light = isLight();
  if (on <= 0 && f.still && f.light === light) return;
  f.light = light;
  const ink = light ? (c: number[]) => str(fire(c)) : str;
  // The ball's colours this frame, by the light each point catches.
  const ballInk: string[] = [];
  // (A kick flares the whole ball toward its highlight, the way it flashes it bright on the dark ground.)
  if (light) for (let q = 0; q < BALL_STEPS; q++) ballInk.push(str(ballAt(Math.min(1, q / (BALL_STEPS - 1) + 0.5 * s.kick * on))));
  // The hum's band, crossing the ball as a pale cream stripe (the way it is a bright one on the dark
  // ground), shaded with the ball so it stays on its surface.
  const bandInk: string[] = [];
  if (light) for (let q = 0; q < BALL_STEPS; q++) bandInk.push(str(mix(BAND_SHADE, BAND_LIT, q / (BALL_STEPS - 1))));
  const { ctx, u, size } = f;
  const mid = size / 2, R = RADIUS * u, cw = CELL_W * u, ch = CELL_H * u;
  const kick = s.kick * on, hum = s.hum * on, banded = s.band * on, heat = s.heat * on, twist = s.twist * on;
  const lit = 1 - on * (1 - DIM) * (1 - s.full);        // 1 with every layer playing (and at rest), DIM with none
  const warm = clamp01(heat / WARM_AT), gold = clamp01((heat - WARM_AT) / (1 - WARM_AT));
  const sheen = SHEEN * clamp01((twist - SHEEN_FROM) / (1 - SHEEN_FROM));
  const swell = 1 + KICK_SWELL * kick * (1 + 0.4 * gold);
  ctx.clearRect(0, 0, size, size);

  // The colours of this moment: silver, warmed by the map's heat; molten at the drops.
  const tone = mix(mix(COOL, WARM, warm), GOLD, gold);
  const body: string[] = [], band: string[] = [], ring: string[] = [];
  const metals: number[][] = [];
  for (let i = 0; i <= TOP; i++) {
    const metal = mix(OFF_RGB[i], mix(mix(SILVER_RGB[i], AMBER_RGB[i], 0.8 * Math.pow(warm, 1.2)), MOLTEN_RGB[i], gold), s.power);
    // A kick at the drops flashes white-hot.
    const flash = mix(metal, [255, 244, 214], gold * kick * 0.55 * (i / TOP));
    metals.push(flash);
    body.push(ink(flash));
    band.push(ink(mix(flash, [tone[0] * (0.6 + 0.4 * (i / TOP)), tone[1] * (0.6 + 0.4 * (i / TOP)), tone[2] * (0.6 + 0.4 * (i / TOP))], 0.78)));
    ring.push(light ? str(mix(RING, RING_HOT, gold)) : str(mix(mix(LASER, tone, 0.35 + 0.65 * gold), flash, 0.25)));
  }
  // The twisting's sheen: the same sphere in six hues from teal through violet to magenta.
  const sheens: string[][] = [];
  if (sheen > 0.01) {
    for (const h of SHEEN_HUES) sheens.push(metals.map((m, i) => (light ? (c: number[]) => str(vivid(c)) : str)(mix(m, hsl(h, 0.95, 0.42 + 0.36 * (i / TOP)), sheen))));
  }

  // Glow: the still logo's soft glow; a little wider with the hum and the kick, fainter when layers drop out.
  const glow = on * clamp01(0.12 + 0.15 * hum + 0.3 * kick + 0.25 * gold + 0.08 * twist * s.wave) * lit;
  const haloR = R * (HALO_TO + HALO_GROW * glow);
  const haloTone = mix(mix(mix([205, 214, 232], tone, on * clamp01(0.2 + 0.3 * hum + 0.3 * kick)), [255, 138, 36], gold), hsl(275, 0.9, 0.7), sheen * 0.6);
  const haloRgb = (light ? GLOW_LIGHT : haloTone).map(Math.round).join(',');
  const g = ctx.createRadialGradient(mid, mid, R * HALO_FROM, mid, mid, Math.min(haloR, mid));
  // On the light ground a glow this faint is invisible: there it is three times as strong.
  const haloA = (HALO_REST * lit + HALO_GAIN * glow) * s.power * (light ? 3 : 1);
  g.addColorStop(0, `rgba(${haloRgb},${haloA.toFixed(3)})`);
  g.addColorStop(HALO_KNEE, `rgba(${haloRgb},${(haloA * HALO_KNEE_ALPHA).toFixed(3)})`);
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

  // The laser's rings under way: where each is, how strong, how wide.
  let rings = 0;
  if (on > 0 && map_ && s.ringTop >= 0) {
    for (let p = s.ringTop; p >= 0 && rings < MAX_RINGS; p--) {
      const age = s.t - map_.laser.t[p];
      if (age >= RING_TIME) break;
      if (age < 0) continue;
      const life = age / RING_TIME;
      ringAt[rings] = swell * 1.07 + RING_REACH * Math.pow(life, 0.7);
      ringUp[rings] = on * (0.5 + 0.5 * (map_.laser.s[p] / 255)) * Math.pow(1 - life, 1.1);
      ringWide[rings] = RING_WIDTH * (1 + Math.min(1.2, (map_.laser.len[p] * 0.004) / 0.2));
      rings++;
    }
  }

  // The band's place and strength; the loop's slide and tear; the twisting's winding.
  const bandY = BAND_LOW + (BAND_HIGH - BAND_LOW) * s.pitch;
  const bandUp = banded * BAND_GAIN;
  const tear = on > 0 ? s.tear : -1;
  const slide = on > 0 && s.skip >= 0 ? SKIP * on * (s.skip - 0.5) : 0;
  const wind = WARP * Math.pow(twist, 1.5);
  const spin = s.t * 2.6;
  const spanC = Math.floor(mid / cw), spanR = Math.floor(mid / ch);
  for (let j = -spanR; j <= spanR; j++) {
    const y = j * ch, Y = y / R;
    let slip = slide;
    if (wind > 0) slip += wind * Math.sin(j * 0.85 + spin);
    if (tear >= 0 && hash(j * 7.3 + tear) > 0.55) slip += Math.round((hash(j * 3.1 + tear * 1.7) - 0.5) * 2 * TEAR);
    for (let i = -spanC; i <= spanC; i++) {
      const x = (i + 0.5) * cw, X = x / R;
      const r = Math.hypot(X, Y);
      let lum = 0, colour = body, alpha = 1, shade = -1;
      if (r < swell + 0.25 + 0.06 * Math.abs(slip)) {
        const rest = baseAt((COLS - 1) / 2 + (i + 0.5 - slip) / swell, (ROWS - 1) / 2 + j / swell);
        if (rest > 0.04) {
          lum = rest + KICK_BRIGHT * kick * (1 + 0.6 * gold);
          const xs = (X - (slip * cw) / R) / swell, ys = Y / swell;
          if (light) shade = catchAt(xs, ys);
          // The hum's band.
          if (bandUp > 0.01) {
            const ripple = twist > 0 ? 0.07 * twist * Math.sin(xs * 5 + spin * 1.7) : 0;
            const off = (ys - bandY - ripple - BAND_BOW * Math.sqrt(Math.max(0, 1 - xs * xs))) / BAND_WIDTH;
            const shine = Math.exp(-off * off);
            if (shine > 0.05) { lum += bandUp * shine; if (shine > 0.4) colour = band; }
          }
          if (gold > 0) lum += SEETHE * gold * (hash(i * 13.7 + j * 31.3 + s.seethe * 7.1) - 0.5);
          if (twist > 0) lum += 0.1 * twist * s.wave;
          lum *= 0.72 + 0.28 * lit;
          if (sheens.length && colour === body) {
            // Which hue: bands of colour that wind round the sphere and drift with the twisting.
            const where = Math.atan2(ys, xs) * 2 + Math.hypot(xs, ys) * 4.5 - spin * 0.9 + 1.2 * s.wave;
            colour = sheens[Math.min(SHEEN_HUES.length - 1, Math.floor((0.5 + 0.5 * Math.sin(where)) * SHEEN_HUES.length))];
          }
        }
      }
      if (lum <= 0 && rings > 0 && r > swell) {
        let most = 0;
        for (let q = 0; q < rings; q++) {
          const off = (r - ringAt[q]) / ringWide[q];
          if (off > -1.7 && off < 1.7) most = Math.max(most, ringUp[q] * Math.exp(-off * off));
        }
        if (most > 0.05) { lum = 0.25 + 0.45 * Math.min(1, most * 1.4); alpha = Math.min(1, 1.5 * most); colour = ring; }
      }
      const level = lum >= 1 ? TOP : Math.round(lum * TOP);
      if (level <= 0) continue;
      // Light theme: the ball's own cells take their colour from the light they catch.
      // The ball is drawn solid: the shade is in the colour, not in thinner glyphs (which on a light
      // ground let it show through, and the ball looked hollow).
      if (light && shade >= 0 && (colour === body || colour === band)) {
        const step = Math.round(shade * (BALL_STEPS - 1));
        put(RAMP[Math.max(level, SOLID)], colour === band ? bandInk[step] : ballInk[step], alpha, mid + x, mid + y);
      }
      else put(RAMP[level], colour[level], alpha, mid + x, mid + y);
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
    // A switch between light and dark redraws it in the other theme's colours.
    const themed = new MutationObserver(redraw);
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => { alive = false; surfaces.delete(f); window.removeEventListener('resize', redraw); themed.disconnect(); };
  }, []);
  return (
    <span className={className ? `vortex-sphere ${className}` : 'vortex-sphere'} aria-hidden>
      <canvas ref={ref} />
    </span>
  );
}

/** One glyph of the still sphere: where its middle sits (px from the box's centre, in the 56 px design), what it is and its colour. */
export interface RestCell { readonly col: number; readonly row: number; readonly x: number; readonly y: number; readonly ch: string; readonly colour: string }
/**
 * The still sphere (switched off, as it is before the music), glyph by glyph, as `paint` draws it at rest: for the boot screen, which
 * builds the sphere out of its own glyphs (Boot.tsx). Sizes are px in the 56 px design; the
 * canvas is `reach` boxes across, centred on the box; glyphs are drawn bold, centred on (x, y).
 */
export const restSphere = () => {
  const cells: RestCell[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const level = RAMP.indexOf(BASE[row][col]);
      if (level > 0) cells.push({ col, row, x: (col - (COLS - 1) / 2) * CELL_W, y: (row - (ROWS - 1) / 2) * CELL_H, ch: isLight() ? RAMP[Math.max(level, SOLID)] : RAMP[level], colour: isLight() ? str(ballAt(0.85 * catchAt((col - (COLS - 1) / 2) * CELL_W / RADIUS, (row - (ROWS - 1) / 2) * CELL_H / RADIUS))) : `rgb(${OFF_RGB[level].join(',')})` });
    }
  }
  return {
    box: BOX, reach: REACH, font: FONT, radius: RADIUS, cells,
    /** The glow behind it: a radial gradient from `from` to `to` radii, in this colour, at this strength in the middle. */
    halo: { rgb: isLight() ? GLOW_LIGHT : [205, 214, 232], alpha: 0, from: HALO_FROM, to: HALO_TO, knee: HALO_KNEE, kneeAlpha: HALO_KNEE_ALPHA },
  };
};
