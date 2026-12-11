import { useEffect, useRef } from 'react';
import { BODY_D, BODY_X, BODY_Y, N, NX, NY, RAKE, STEPS_PER_FRAME, U0, WARM_STEPS, createFlow, streak } from './vortexFlow';
import { beatIsOn, isPlaying, trackTime } from './backgroundAudio';
import { FRAMES_PER_BEAT, IDLE_FPS, MODE_BREAK, MODE_HARD, MODE_INTRO, MODE_LOOP, MODE_OUT, lastAtOrBefore, musicMap, type MusicMap } from './beatMap';

/**
 * Animated ASCII backdrop: a real (if coarse) fluid simulation of a current sweeping across
 * the page on the diagonal, from the top-right corner to the bottom-left, and running into
 * the silver sphere logo in the top-right corner on the way (on phones too).
 *
 * - The flow is a D2Q9 lattice-Boltzmann solver (vortexFlow.ts) on a strip of grid laid
 *   along the diagonal. The logo's own box, at its true size and angle, is the solid body.
 *   Reynolds number is about 230, so the wake goes unstable by itself and sheds a von
 *   Karman vortex street: nothing about the eddies is drawn by formula.
 * - The open current is shown as continuous lines with a brighter band travelling along them, released
 *   across the whole inflow and carried downstream. They run straight where nothing
 *   disturbs them, split around the logo, and sway and fold where the wake reaches them.
 * - It follows the background music: empty until the music plays, then the grey current
 *   sweeps in from the top-right corner, and when the beat drops (after the track's slow
 *   intro) that current starts to swirl: dye begins to bleed where it passes the logo and
 *   is carried downstream at the current's own speed, winding up into the eddies as it
 *   goes. Ahead of it there is still only the plain grey current. Pausing fades it all out.
 * - The wake itself is dye bleeding off the logo's two flanks (one colour per flank),
 *   carried by the simulated velocity: it winds up into the eddies and fans out, keeping its colour.
 * - The inflow direction sways slowly and irregularly, so the wake swings from side to
 *   side and each eddy ends up a different distance off the centreline.
 *
 * The whole picture is a visualizer for the background track. Each part of the music moves
 * something of its own (all of it looked up in a map of the track, beatMap.ts, by the track's
 * position; nothing is listened for):
 * - kick: the sphere swells and brightens, and a packet of dye leaves one of its flanks (left,
 *   right, left...), so the swirls are made of the beat itself: beads born on each kick and
 *   carried off by the flow. The swirls nearest the sphere flash with it.
 * - snare: the whole current shudders sideways, a ripple down the grey lines and the swirls,
 *   one way on one snare and the other way on the next.
 * - hats and shakers: glints, a scatter of small light marks beside the grey lines.
 * - bass: the weight of the swirls. With a bass note they thicken into heavy marks; in its
 *   gaps they thin to streaks and specks.
 * - chords: colour. The swirls' palette turns warmer or cooler as the chords change.
 * - voice / lead line: the grey lines brighten with it, and the sphere gets a halo.
 * - the song's parts: quiet stretches and breaks thin the swirls out; where the record "sticks"
 *   and repeats one beat over and over, so does the picture (the same eight frames, with a
 *   tear across them each time it jumps back); in the distorted riff near the end everything
 *   runs hot: amber and gold swirls, a sphere burning amber.
 * - time: the picture is drawn eight frames to the beat, in step with the track, and a frame
 *   that would fall within half a frame of a kick or a snare is drawn on that hit instead.
 */

// ---- drawing --------------------------------------------------------------------------
const FPS = IDLE_FPS;         // frames a second: with the music, exactly eight to the beat (see the tick)
// Glyph cell and type size in the layout's own px. On desktop the page is a fixed-size
// stage scaled to fit the window, so these are multiplied by that scale (see resize):
// otherwise browser zoom would shrink the glyphs to specks while the page itself stays put.
const CELL_W = 10;          // px, glyph cell
const CELL_H = 16;
const FONT_PX = 13;
const REMEASURE_EVERY = 6;  // frames between checks of where the logo is
/** The sphere the current runs into (top right, on desktop and the phone home page);
    without one on screen, a sphere-sized spot in the same corner stands in. */
const LOGO = '.vortex-sphere';
/** The loading overlays shown on a first visit. */
const BOOT = '.d-boot, .loading-screen';
const SNAPSHOT = '/vortex-warm.bin';
// ---- the music ------------------------------------------------------------------------
const LEAD = 0.02;          // s: the picture runs this far ahead of the track's clock, to cover the screen's own delay
// Kick: the sphere's pulse, the dye packets, the flash of the swirls by the sphere.
const KICK_RISE = 0.02;     // s: the sphere's pulse takes this long to reach its peak
const KICK_FALL = 0.17;     // s: and falls back with this time constant
const KICK_SWELL = 0.04;    // how much the sphere grows at the peak
const KICK_BRIGHT = 0.45;   // and how much brighter it gets
const PACKET_FRAMES = 4;    // frames a kick's packet of dye bleeds for (half a beat), tapering
const PACKET_OTHER = 0.5;   // the flank across from the packet's bleeds this much of it
const THREAD = 0.12;        // between kicks the flanks bleed this thin thread (of a packet's strength)
const KICK_GLOW = 1.1;      // how much brighter the swirls by the sphere are on a kick (1 = twice as bright)
const KICK_REACH = 0.4;     // screen diagonals from the sphere at which that has died away
const KICK_CORE = 0.5;      // above this much of the flash the thick dye there turns gold
// Snare: the current's sideways shudder.
const RIPPLE = 3.6;         // lattice cells of sideways shift at its strongest
const RIPPLE_LENGTH = 46;   // cells from one crest to the next along the stream
const RIPPLE_FALL = 0.26;   // s: it dies away with this time constant
const RIPPLE_RUN = 0.5;     // s: the crests take this long to run one wavelength downstream
// Hats: glints beside the grey lines.
const GLINTS = 30;          // glints per hat at full strength (fewer on phones)
const GLINT_FRAMES = 2;     // frames a glint lasts (bright, then faint)
const GLINT_ALPHA = 0.75;
// Bass: the swirls' weight.
const BASS_THIN = 0.75;     // the dye counts for this much with no bass,
const BASS_THICK = 1.3;     // and this much on a full bass note
const BASS_REST = (1 - BASS_THIN) / (BASS_THICK - BASS_THIN);      // where the dye counts as it does with no music
// Voice / lead: the grey lines' brightness, and the sphere's halo.
const VOICE_DIM = 0.7;
const VOICE_BRIGHT = 1.6;
const VOICE_REST = (1 - VOICE_DIM) / (VOICE_BRIGHT - VOICE_DIM);   // where the lines are as bright as with no music
// Chords: the swirls' hue.
const HUE_NEAR = 16;        // degrees the colours by the sphere turn, either way, at the chords' extremes
const HUE_FAR = 55;         // and the colours at the far end of the wake
const HUES = 9;             // palettes kept ready between those extremes
// The song's parts.
const QUIET = 0.5;          // the swirls' strength where the track is at its quietest (1 at its loudest)
const BREAK = 0.72;         // and this much again in a break (no drums)
const HOT_WEIGHT = 0.25;    // in the distorted riff the dye counts for this much more, and both flanks bleed in full
const HOT_SHADES = 0.85;    // in the riff the swirls' colours are pulled this far back toward red-orange and amber
const TEAR = 4;             // glyph cells: the most a strip of rows is torn sideways when the stuck record jumps back
const FRONT_LEAD = 12;      // grid cells: how far ahead of the dye's tip the swirls' effect on the grey lines ends
/** The four headings, then the dye-density marks. */
const GLYPHS = '-|/\\.:+*_\'';
const GLINT_GLYPHS = [9, 4, 5, 4];   // ' . : .
const G_DASH = 0, G_BAR = 1, G_UP = 2, G_DOWN = 3, G_DOT = 4, G_COLON = 5, G_PLUS = 6, G_STAR = 7, G_LOW = 8, G_HIGH = 9;

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

/** Cheap stable hash of a number to [0, 1). */
const hash = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** "r, g, b" of a #rrggbb colour, for rgba(). */
const rgb = (hex: string, fallback: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return fallback;
  const v = parseInt(m[1], 16);
  return `${v >> 16}, ${(v >> 8) & 255}, ${v & 255}`;
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function VortexBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const ink = css(canvas, '--a-ink-dim', '#a8968c');
    const bright = css(canvas, '--a-ink', '#f1e4dc');
    const gold = css(canvas, '--a-gold', '#ffd23f');
    const brightRgb = rgb(bright, '241, 228, 220'), goldRgb = rgb(gold, '255, 210, 63');
    const amberRgb = rgb(css(canvas, '--a-amber', '#ff5a36'), '255, 90, 54');
    const fontFamily = css(canvas, '--f-ui', 'monospace');

    const flow = createFlow();
    flow.setBleed(0, 0);                          // no dye until the beat

    // The grey lines outside the swirls are nudged by them, the way a passing eddy rocks
    // the water beside it: every line is shifted across the stream by the wake's own
    // sideways swing at that point downstream, less the further it lies from the swirls.
    const SWAY = 14;                              // cells of shift per (wake's sideways speed / U0)
    const SWAY_MAX = 3;                         // cells: the most any line is shifted
    const SWAY_REACH = 30;                        // cells beyond the swirls' edge where it has halved
    const swaySig = new Float32Array(NX), swayHw = new Float32Array(NX), swayTmp = new Float32Array(NX);
    const smoothX = (f: Float32Array, r: number) => {
      for (let pass = 0; pass < 2; pass++) {
        swayTmp.set(f);
        for (let x = 0; x < NX; x++) {
          let acc = 0;
          for (let k = -r; k <= r; k++) acc += swayTmp[Math.min(NX - 1, Math.max(0, x + k))];
          f[x] = acc / (2 * r + 1);
        }
      }
    };
    /** Refreshes the wake's swing and width per column; false while the swirls are off. */
    const updateSway = (gain: number) => {
      if (gain <= 0) return false;
      const uy = vUy, a = vA, b = vB;
      dyeEnd = -1;
      for (let x = 0; x < NX; x++) {
        let swing = 0, wsum = 0, w2 = 0;
        for (let y = BODY_Y - 15; y <= BODY_Y + 15; y++) swing += uy[x + y * NX];
        for (let y = 1; y < NY - 1; y++) {
          const wgt = a[x + y * NX] + b[x + y * NX], off = y - BODY_Y;
          wsum += wgt; w2 += wgt * off * off;
        }
        const ramp = smooth(BODY_X + 4, BODY_X + 30, x) * (1 - smooth(NX - 40, NX - 3, x));
        swaySig[x] = (swing / 31 / U0) * gain * ramp;
        swayHw[x] = wsum > 0.5 ? 1.6 * Math.sqrt(w2 / wsum) : 8;   // half-width of the swirls
        if (wsum > 0.3) dyeEnd = x;
      }
      smoothX(swaySig, 6); smoothX(swayHw, 8);
      return true;
    };

    // The wake's colours drift as it travels: right behind the logo the two flanks are the
    // site's red-orange and amber; further down one turns through magenta to blue and the
    // other through rose to purple. Gold still marks the densest cores. The chords of the music
    // turn the whole set a little warmer or cooler (more at the far end than by the logo): one
    // palette is kept ready for each of HUES steps, the middle one being the plain colours.
    const SHADES = 6;
    const hsl = (h: number, sat: number, l: number) => `hsl(${(((h % 360) + 360) % 360).toFixed(1)} ${sat.toFixed(1)}% ${l.toFixed(1)}%)`;
    const ramp = (h0: number, h1: number, s0: number, s1: number, l0: number, l1: number, turn: number) =>
      Array.from({ length: SHADES }, (_, k) => {
        const t = k / SHADES;
        return hsl(h0 + (h1 - h0) * t + turn * (HUE_NEAR + (HUE_FAR - HUE_NEAR) * t), s0 + (s1 - s0) * t, l0 + (l1 - l0) * t);
      });
    const PALETTES = Array.from({ length: HUES }, (_, i) => {
      const turn = (i / (HUES - 1)) * 2 - 1;
      return [
        ink,
        ...ramp(11, -130, 100, 100, 61, 68, turn),    // red-orange -> magenta -> blue (230)
        ...ramp(36, -90, 100, 95, 55, 72, turn),      // amber -> rose -> purple (270)
        gold,
        '#fff0c8',                                    // white-hot: gold burnt out toward white
        bright,                                       // the hats' glints
      ];
    });
    const A0 = 1, B0 = 1 + SHADES, GOLD = 1 + 2 * SHADES, WHITE_HOT = GOLD + 1, GLINT = GOLD + 2;
    let font = `${FONT_PX}px ${fontFamily}`;
    let cellW = CELL_W, cellH = CELL_H, k = 1;   // k: the stage's scale (1 on phones)

    let w = 0, h = 0, cols = 0, rows = 0;
    // The body on screen, in canvas px: centre and half-size of the logo's box.
    let bx = 0, by = 0, bhw = 22, bhh = 22;
    let seen = false;
    // The current can run the other way (top-left to bottom-right); phones and desktop both
    // use top-right to bottom-left now, with the sphere in the top-right corner.
    const mirror = false;
    // On phones the text runs over the whole background, so the swirls and lines are held back.
    const PHONE_QUIET = 0.45;
    let quiet = 1;
    let shape = '';

    // ---- what the music is doing, as of the frame being drawn ----------------------------
    // All of it follows from where the track is (`musicT`, seconds into it, a touch ahead of
    // the sound) and the map, so it stays on the beat through pauses and the track's loop.
    let musicT = -1;                              // the track's clock; runs on by itself while paused, so what is under way dies away
    let heardTo = -1;                             // the furthest the track has really played: nothing later is shown
    let frameT = -1;                              // the moment in the track the frame being drawn stands for
    let frameStep = 1 / FPS;                      // s from one frame to the next
    let kickNow = 0, kickIndex = -1, kickAge = 9; // the last kick: its flash now (0..1), which one, how long ago
    let rippleAmp = 0, ripplePhase = 0;           // the snare's shudder: cells of shift (signed) and where its crests are
    let glintTop = -1;                            // the newest hat that may show
    let bassNow = BASS_REST, voiceNow = VOICE_REST, chordNow = 0, loudNow = 1, hot = 0;   // eased, frame to frame
    let tearSeed = -1;                            // >= 0 on a frame that is torn (the stuck record jumping back)
    let palette = PALETTES[(HUES - 1) >> 1];
    /** Works out all of the above for map frame n (or, with no frame to go by, for the clock alone). */
    const listen = (map: MusicMap | null, n: number) => {
      if (!map) {
        kickNow = 0; rippleAmp = 0; glintTop = -1; tearSeed = -1;
        bassNow += (BASS_REST - bassNow) * 0.3; voiceNow += (VOICE_REST - voiceNow) * 0.3; loudNow += (1 - loudNow) * 0.3;
        chordNow *= 0.7; hot *= 0.6;
        palette = PALETTES[Math.round((chordNow * 0.5 + 0.5) * (HUES - 1))];
        return;
      }
      const half = frameStep / 2;
      const upTo = Math.min(frameT + half, heardTo + half);
      kickIndex = lastAtOrBefore(map.kick.t, upTo);
      kickAge = kickIndex >= 0 ? Math.max(0, frameT - map.kick.t[kickIndex]) : 9;
      kickNow = kickIndex >= 0 ? (0.45 + 0.55 * (map.kick.s[kickIndex] / 255)) * Math.exp(-kickAge / KICK_FALL) : 0;
      const snare = lastAtOrBefore(map.snare.t, upTo);
      const since = snare >= 0 ? Math.max(0, frameT - map.snare.t[snare]) : 9;
      rippleAmp = snare >= 0 ? (snare & 1 ? 1 : -1) * RIPPLE * (0.5 + 0.5 * (map.snare.s[snare] / 255)) * Math.exp(-since / RIPPLE_FALL) : 0;
      if (Math.abs(rippleAmp) < 0.12) rippleAmp = 0;
      ripplePhase = (2 * Math.PI * since) / RIPPLE_RUN;
      glintTop = lastAtOrBefore(map.hat.t, upTo);
      // The slower things, one value a frame. With no frame (paused) they settle back.
      const on = n >= 0;
      const mode = on ? map.mode[n] : MODE_OUT;
      const loud = on ? QUIET + (1 - QUIET) * smooth(0.4, 0.9, map.energy[n] / 255) : 1;
      bassNow += ((on ? map.bass[n] / 255 : BASS_REST) - bassNow) * 0.7;
      voiceNow += ((on ? map.lead[n] / 255 : VOICE_REST) - voiceNow) * 0.55;
      chordNow += ((on ? map.chord[n] / 127.5 - 1 : 0) - chordNow) * 0.5;
      loudNow += (loud * (mode === MODE_BREAK || mode === MODE_INTRO ? BREAK : 1) - loudNow) * 0.2;
      hot += ((mode === MODE_HARD ? 1 : 0) - hot) * 0.4;
      if (hot < 0.01) hot = 0;
      palette = PALETTES[Math.round((chordNow * 0.5 + 0.5) * (HUES - 1))];
    };

    // The sphere itself follows the kick, the voice and the riff. This runs on every screen
    // refresh (not just the drawn frames) straight off the track's clock, so its pulse starts
    // within a refresh of the kick. Styles are set on the element directly: the glow on the
    // wrapper and the swell on the image, so neither disturbs the image's own hover and
    // dimming, nor the wrapper's box (which `locate` measures).
    let sphere: HTMLElement | null = null, sphereStyle = '', halo = 0;
    const driveSphere = (map: MusicMap | null) => {
      let beat = 0;
      if (map && musicT >= 0) {
        const k = lastAtOrBefore(map.kick.t, Math.min(musicT, heardTo));
        if (k >= 0) {
          const age = musicT - map.kick.t[k];
          beat = (0.45 + 0.55 * (map.kick.s[k] / 255)) * (age < KICK_RISE ? age / KICK_RISE : Math.exp(-(age - KICK_RISE) / KICK_FALL));
        }
      }
      beat *= liveGain;
      halo += ((map && musicT >= 0 ? voiceNow : 0) * liveGain - halo) * 0.12;
      const heat = hot * liveGain;
      let filter = '', scale = '';
      if (beat > 0.004 || halo > 0.02 || heat > 0.01) {
        const glow = Math.min(1, halo + 0.5 * beat);
        filter = `brightness(${(1 + (KICK_BRIGHT + 0.15 * heat) * beat + 0.08 * halo).toFixed(3)})`
          + (heat > 0 ? ` sepia(${(heat * (0.65 + 0.35 * beat)).toFixed(3)}) saturate(${(1 + 3.5 * heat).toFixed(2)})` : '')
          + ` drop-shadow(0 0 ${(3 + 7 * glow + 4 * heat * beat).toFixed(1)}px rgba(${heat > 0.5 ? goldRgb : brightRgb}, ${(0.6 * glow).toFixed(3)}))`
          + (heat > 0 ? ` drop-shadow(0 0 ${(10 + 12 * beat).toFixed(1)}px rgba(${amberRgb}, ${(heat * (0.25 + 0.6 * beat)).toFixed(3)}))` : '');
        scale = (1 + KICK_SWELL * (1 + 0.8 * heat) * beat).toFixed(4);
      }
      const style = filter + scale;
      if (style === sphereStyle) return;
      if (!sphere?.isConnected) sphere = document.querySelector<HTMLElement>(LOGO);
      if (!sphere) return;
      sphereStyle = style;
      sphere.style.filter = filter;
      const img = sphere.firstElementChild as HTMLElement | null;
      if (img) img.style.scale = scale;
    };

    // The stuck record. While the track repeats one beat over and over, so does the picture:
    // the flow as it stood on each of that beat's frames is kept here, and shown again in
    // place of a new step. `vA`... are the fields the frame being drawn reads: the solver's
    // own, or one of these.
    const RING = FRAMES_PER_BEAT;
    type Held = { a: Float32Array; b: Float32Array; c: Float32Array; ux: Float32Array; uy: Float32Array; clock: number; frame: number };
    let ring: Held[] | null = null;
    let vA = flow.a, vB = flow.b, vC = flow.c, vUx = flow.ux, vUy = flow.uy, vClock = WARM_STEPS;
    const hold = (n: number) => {
      ring ??= Array.from({ length: RING }, () => ({
        a: new Float32Array(N), b: new Float32Array(N), c: new Float32Array(N), ux: new Float32Array(N), uy: new Float32Array(N), clock: 0, frame: -1,
      }));
      const slot = ring[n % RING];
      slot.a.set(flow.a); slot.b.set(flow.b); slot.c.set(flow.c); slot.ux.set(flow.ux); slot.uy.set(flow.uy);
      slot.clock = clock; slot.frame = n;
    };
    /** The kept flow to show again on map frame n of a stuck stretch, if there is one from this same stretch. */
    const held = (map: MusicMap, n: number) => {
      const slot = ring?.[n % RING];
      if (!slot || slot.frame < 0 || slot.frame >= n || n - slot.frame > 80 * RING) return null;
      for (let i = slot.frame + RING; i < n; i += RING) if (map.mode[i] !== MODE_LOOP) return null;
      return slot;
    };

    /** Re-reads where the body is and, if its outline in the flow changed, reshapes it. */
    const locate = () => {
      const c = canvas.getBoundingClientRect();
      const logo = document.querySelector(LOGO)?.getBoundingClientRect();
      const phone = !document.querySelector('.d-stage');
      quiet = phone ? PHONE_QUIET : 1;
      if (logo && logo.width > 1) {
        bx = logo.left + logo.width / 2 - c.left;
        by = logo.top + logo.height / 2 - c.top;
        bhw = logo.width / 2; bhh = logo.height / 2;
        seen = true;
      } else if (!seen || phone) {
        // No sphere on screen (phone inner pages): a sphere-sized spot in the top-right corner.
        bhw = 22; bhh = 22;
        bx = c.width - 20 - bhw;
        by = 20 + bhh;
      }
      if (w < 2 || h < 2) return;
      const diag = Math.hypot(w, h);
      // Only rebuild the body when its proportions or the diagonal's angle really change.
      const key = `${mirror}:${Math.round((Math.atan2(h, w) * 180) / Math.PI / 3)}:${Math.round((bhw / bhh) * 5)}`;
      if (key !== shape) { shape = key; flow.setBody(bhw, bhh, (mirror ? w : -w) / diag, h / diag, true); }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      k = canvas.offsetWidth > 0 ? w / canvas.offsetWidth : 1;
      cellW = CELL_W * k; cellH = CELL_H * k;
      font = `${FONT_PX * k}px ${fontFamily}`;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / cellW); rows = Math.ceil(h / cellH);
      locate();
    };

    // The picture's own clock, in solver steps. It starts where a developed wake would be.
    // The developed flow normally comes ready-made (public/vortex-warm.bin), so the eddies are
    // already turning when the music's beat starts to dye them, on any device. (The dye in
    // that file is not used: the swirls' dye is only ever shed from the beat on.) Only if
    // that file can't be had does the solver fast-forward out of sight until it has caught up.
    let clock = WARM_STEPS;
    let snapshot: 'pending' | 'loaded' | 'failed' = 'pending';
    fetch(SNAPSHOT)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((buf) => {
        if (!alive) return;
        if (flow.steps < clock && flow.load(buf)) { flow.clearWake(); clock = flow.steps; snapshot = 'loaded'; }
        else snapshot = 'failed';
      })
      .catch(() => { snapshot = 'failed'; });
    // Load sequence. `arrived`: how far (px, measured down the diagonal from the top-right
    // corner) the current has swept in; nothing is drawn ahead of that front.
    // `wakeFront`: how far downstream (grid cells) the solver's picture, with the wake,
    // has replaced the plain undisturbed current. It keeps just ahead of the dye.
    const NEVER = -1e9, DONE = 1e9;
    let arrived = reduce ? DONE : -90;
    let wakeFront = reduce ? DONE : NEVER;
    let wakeGain = 0;                             // 0..1: how visible the coloured swirls are
    let shedding = false;                         // dye is bleeding off the logo (the beat is on)
    let dyeEnd = -1;                              // furthest column downstream the dye has reached
    let liveGain = 0;                             // 0..1: how visible the whole current is (music on)
    const mountedAt = performance.now();

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      if (w < 2 || h < 2) return;
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      let inked = -1;

      // Downstream on screen: along the viewport diagonal, top-right to bottom-left.
      const diag = Math.hypot(w, h);
      const dx = (mirror ? w : -w) / diag, dy = h / diag;
      const startX = mirror ? 0 : w;              // the corner the current comes in from
      const px = -dy, py = dx;                    // across the stream (grid +y)
      // Screen px per lattice cell: the body is exactly the logo's box, unless the grid
      // would then stop short of the far corner.
      const across = 2 * Math.max(bhw, bhh);      // the sphere's diameter
      const cell = Math.max(across / BODY_D, (diag * 1.03) / (NX - BODY_X - 8));
      const A = vA, B = vB, C = vC, ux = vUx, uy = vUy, solid = flow.solid, now = vClock;
      const front = wakeFront;
      const mixAt = (sx: number) => 1 - smooth(front - 24, front, sx);
      const swaying = updateSway(wakeGain * liveGain);
      // The snare's shudder: everything is shifted across the stream, one way then the other
      // along it, except right round the logo (where the lines still have to split around it).
      const rippling = rippleAmp !== 0;
      const rippleK = (2 * Math.PI) / RIPPLE_LENGTH;
      const rippleAt = (sx: number, sy: number) =>
        rippleAmp * Math.sin(rippleK * (sx - BODY_X) - ripplePhase) * smooth(5, 18, Math.abs(sx - BODY_X) + Math.abs(sy - BODY_Y));
      // What the music sets for the whole frame.
      const thick = BASS_THIN + (BASS_THICK - BASS_THIN) * bassNow + HOT_WEIGHT * hot;
      const voice = VOICE_DIM + (VOICE_BRIGHT - VOICE_DIM) * voiceNow;
      const flashReach = KICK_REACH * diag;
      const goldAt = 0.95 - 0.2 * hot;
      /** Sideways shift of the grey lines at a grid point (also outside the simulated strip). */
      const swayAt = (sx: number, sy: number) => {
        if (!swaying || sx < 0 || sx >= NX - 1) return 0;
        const x0 = sx | 0, tx = sx - x0;
        const sig = swaySig[x0] * (1 - tx) + swaySig[x0 + 1] * tx;
        const hw = swayHw[x0] * (1 - tx) + swayHw[x0 + 1] * tx;
        const out = Math.max(0, Math.abs(sy - BODY_Y) - hw) / SWAY_REACH;
        const v = (SWAY * sig * mixAt(sx)) / (1 + out * out);
        return SWAY_MAX * Math.tanh(v / SWAY_MAX);
      };
      /** 1 where the grey lines may show, 0 inside the swirls (which have none of their own). */
      const clearAt = (sx: number, sy: number) => {
        if (!swaying || sx < 0 || sx >= NX - 1) return 1;
        const x0 = sx | 0, tx = sx - x0;
        const hw = swayHw[x0] * (1 - tx) + swayHw[x0 + 1] * tx;
        const within = 1 - smooth(hw - 3, hw + 5, Math.abs(sy - BODY_Y));
        // Right by the logo the lines still split around it.
        return 1 - within * mixAt(sx) * Math.min(1, wakeGain) * smooth(BODY_X + 6, BODY_X + 24, sx);
      };

      /** Streak-line dye of the open current at a screen point (solver near the logo, formula elsewhere). */
      const lineAt = (qx: number, qy: number) => {
        const rx = qx - bx, ry = qy - by;
        const sx = BODY_X + (dx * rx + dy * ry) / cell;
        const sy0 = BODY_Y + (px * rx + py * ry) / cell;
        const sy = sy0 - swayAt(sx, sy0) - (rippling ? rippleAt(sx, sy0) : 0);
        const y0 = Math.floor(sy), ty = sy - y0;
        let inside = 0;
        if (sx >= 1 && sx < NX - 2 && sy >= 1 && sy < NY - 2) {
          // The solver's own lines only around the logo, where they split around it. Further
          // down they would be churned into the wake and vanish, so there the lines stay the
          // clean formula ones, only swayed by the swirls.
          inside = mixAt(sx) * smooth(0, 7, Math.min(sx - 1, sy - 1, NY - 2 - sy)) * (1 - smooth(BODY_X + 22, BODY_X + 55, sx));
        }
        let v = 0;
        if (inside > 0) {
          const x0 = sx | 0, tx = sx - x0, j = x0 + y0 * NX;
          v = ((C[j] * (1 - tx) + C[j + 1] * tx) * (1 - ty) + (C[j + NX] * (1 - tx) + C[j + NX + 1] * tx) * ty) * inside;
        }
        if (inside < 1) v += (streak(sx, y0, now) * (1 - ty) + streak(sx, y0 + 1, now) * ty) * (1 - inside);
        return v;
      };

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellH;
        // The stuck record jumping back: a few strips of rows show what lies a little to one side.
        let torn = 0;
        if (tearSeed >= 0) {
          const strip = Math.floor(row / 3);
          if (hash(strip * 7.3 + tearSeed) > 0.72) torn = Math.round((hash(strip * 3.1 + tearSeed * 1.7) - 0.5) * 2 * TEAR) * cellW;
        }
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * cellW;
          // Nothing exists ahead of the front of the arriving current.
          const reveal = 1 - smooth(arrived - 110 * k, arrived, dx * (x - startX) + dy * y);
          if (reveal <= 0) continue;
          const rx = x + torn - bx, ry = y - by;
          const sx = BODY_X + (dx * rx + dy * ry) / cell;
          let sy = BODY_Y + (px * rx + py * ry) / cell;
          if (rippling) sy -= rippleAt(sx, sy);

          // How far inside the simulated strip this point is (0 outside, 1 well inside),
          // faded over a few cells so the strip has no visible edge.
          let inside = 0;
          if (sx >= 1 && sx < NX - 2 && sy >= 1 && sy < NY - 2) {
            inside = mixAt(sx) * smooth(0, 7, Math.min(sx - 1, sy - 1, NY - 2 - sy)) * (1 - smooth(NX - 16, NX - 3, sx));
          }

          let a = 0, b = 0, c = 0, vx = U0, vy = 0;
          if (inside > 0) {
            const x0 = sx | 0, y0 = sy | 0, tx = sx - x0, ty = sy - y0, j = x0 + y0 * NX;
            // The body is the logo itself: nothing is drawn on it.
            if (solid[x0 + (tx > 0.5 ? 1 : 0) + (y0 + (ty > 0.5 ? 1 : 0)) * NX]) continue;
            const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
            a = (A[j] * w00 + A[j + 1] * w10 + A[j + NX] * w01 + A[j + NX + 1] * w11) * inside;
            b = (B[j] * w00 + B[j + 1] * w10 + B[j + NX] * w01 + B[j + NX + 1] * w11) * inside;
            vx = U0 + (ux[j] * w00 + ux[j + 1] * w10 + ux[j + NX] * w01 + ux[j + NX + 1] * w11 - U0) * inside;
            vy = (uy[j] * w00 + uy[j + 1] * w10 + uy[j + NX] * w01 + uy[j + NX + 1] * w11) * inside;
          }
          // The grey lines: the solver's inside the strip, the formula's outside, nudged by the swirls.
          c = lineAt(x + torn, y);

          // Dye shed by the body, lifted so the thin far wake still registers. It is held
          // down right behind the logo, where the caption sits.
          const away = Math.hypot(rx, ry);
          const near = 0.45 + 0.55 * smooth(40 * k, 260 * k, away);
          // Make up for the thinning as the wake spreads, so its colour carries all the way down.
          const downstream = Math.min(1, Math.max(0, (sx - BODY_X) / 140));
          // The bass gives the dye its weight: all of it counts for more on a bass note.
          const heat = Math.min(1, 2.3 * Math.pow((a + b) * (1 + 1.8 * downstream), 0.75)) * near * thick;
          const raw = Math.min(1, 2.3 * Math.pow(a + b, 0.75)) * near * thick;   // picks the glyph weight
          // The coloured swirls only show while the music's beat is on (see wakeGain), and are
          // as strong as the track is loud.
          const wakeAlpha = heat < 0.14 || wakeGain <= 0 ? 0 : (0.1 + 0.34 * Math.min(1, heat)) * wakeGain * liveGain * quiet * loudNow;
          // Open-current lines: always present, opacity rising with the travelling band, and
          // with the voice.
          const lineAlpha = c < 0.19 ? 0 : (0.05 + 0.3 * Math.min(1, c)) * liveGain * clearAt(sx, sy) * (0.5 + 0.5 * quiet) * voice;
          if (wakeAlpha === 0 && lineAlpha === 0) continue;

          // Glyph from the local heading on screen (y runs down).
          const su = vx * dx + vy * px, sv = vx * dy + vy * py;
          const au = Math.abs(su), av = Math.abs(sv);
          let glyph = av < au * 0.4142 ? G_DASH : av > au * 2.4142 ? G_BAR : su * sv < 0 ? G_UP : G_DOWN;
          let colour = 0;

          if (wakeAlpha >= lineAlpha) {
            // Thin dye reads as specks, the body of an eddy as streaks lying along the
            // flow, and only its densest core as a heavier mark.
            if (heat >= 0.33 && inside > 0.5) {
              // Draw along the dye band, not the flow: the stroke follows the band's own
              // direction (across its gradient), so the arms of each spiral show their curl.
              const gx0 = sx | 0, gy0 = sy | 0;
              const at = (gx: number, gy: number) => {
                const k = Math.min(NX - 2, Math.max(1, gx)) + Math.min(NY - 2, Math.max(1, gy)) * NX;
                return A[k] + B[k];
              };
              const gX = at(gx0 + 1, gy0) - at(gx0 - 1, gy0), gY = at(gx0, gy0 + 1) - at(gx0, gy0 - 1);
              if (Math.abs(gX) + Math.abs(gY) > 0.04) {
                // Band tangent in grid space is (-gY, gX); turn it into a screen heading.
                const tu = -gY * dx + gX * px, tv = -gY * dy + gX * py;
                const au2 = Math.abs(tu), av2 = Math.abs(tv);
                glyph = av2 < au2 * 0.4142 ? G_DASH : av2 > au2 * 2.4142 ? G_BAR : tu * tv < 0 ? G_UP : G_DOWN;
              }
            }
            if (heat < 0.2) glyph = G_DOT;
            else if (heat < 0.33) glyph = G_COLON;
            else if (raw > 0.95) glyph = G_STAR;
            else if (raw > 0.84) glyph = G_PLUS;
            // Mostly ink; the two flanks' dye shows its own colour where it is thick.
            // The wake keeps its flank colour however thin it gets; gold marks the densest cores.
            // In the riff the colours are pulled back toward the ones by the logo.
            const shade = Math.floor(Math.min(SHADES - 1, Math.floor(SHADES * smooth(BODY_X + 25, BODY_X + 170, sx + 6 * Math.sin(sy * 0.21)))) * (1 - HOT_SHADES * hot));
            // The kick: the swirls by the sphere flash with it, the thick dye among them gold
            // (white-hot in the riff).
            const flash = kickNow * (1 - smooth(0.12 * flashReach, flashReach, away));
            colour = raw > goldAt ? GOLD : (a > b ? A0 : B0) + shade;
            if (flash > KICK_CORE && heat >= 0.33) colour = hot > 0.5 ? WHITE_HOT : GOLD;
            ctx.globalAlpha = Math.min(1, wakeAlpha * (1 + KICK_GLOW * (0.4 + 0.6 * quiet) * flash) * reveal);
          } else {
            // A shallow line climbs through a row of cells: low, middle, then high in the
            // cell, so it reads as one unbroken stroke rather than a row of dashes.
            if (av < au * 1.3) {
              const up = lineAt(x + torn, y - cellH * 0.3), down = lineAt(x + torn, y + cellH * 0.3);
              glyph = up > down * 1.3 ? G_HIGH : down > up * 1.3 ? G_LOW : G_DASH;
            }
            ctx.globalAlpha = Math.min(1, lineAlpha * reveal);
          }
          if (colour !== inked) { inked = colour; ctx.fillStyle = palette[colour]; }
          ctx.fillText(GLYPHS[glyph], x, y);
        }
      }

      // The hats: each one scatters a few small light marks just beside the grey lines, gone
      // again two frames later. Where they land is fixed by which hat it is, so a hat's glints
      // hold still for the frames they last.
      const map = musicMap();
      if (map && glintTop >= 0 && liveGain > 0) {
        ctx.fillStyle = palette[GLINT];
        const each = GLINTS * (quiet < 1 ? 0.4 : 1);
        for (let hat = glintTop; hat >= 0; hat--) {
          const age = frameT - map.hat.t[hat];
          if (age >= (GLINT_FRAMES - 0.5) * frameStep) break;
          const strength = 0.4 + 0.6 * (map.hat.s[hat] / 255);
          const alpha = GLINT_ALPHA * strength * liveGain * (0.6 + 0.4 * quiet) * (age < frameStep * 0.5 ? 1 : 0.4);
          for (let i = Math.round(each * strength); i > 0; i--) {
            const seed = hat * 37.7 + i * 5.3;
            // A random spot on screen, moved across the stream to just beside the nearest grey line.
            const rx = hash(seed) * w - bx, ry = hash(seed + 1.9) * h - by;
            const sx = BODY_X + (dx * rx + dy * ry) / cell;
            const sy0 = BODY_Y + (px * rx + py * ry) / cell;
            const line = BODY_Y - RAKE / 2 + Math.round((sy0 - BODY_Y + RAKE / 2 - 1) / RAKE) * RAKE + 1;
            const sy = line + (hash(seed + 3.1) < 0.5 ? -2.4 : 2.4);
            if (clearAt(sx, sy) < 0.6 || Math.abs(sx - BODY_X) + Math.abs(sy - BODY_Y) < 10) continue;
            const gx = bx + ((sx - BODY_X) * dx + (sy - BODY_Y) * px) * cell, gy = by + ((sx - BODY_X) * dy + (sy - BODY_Y) * py) * cell;
            if (dx * (gx - startX) + dy * gy > arrived - 110 * k) continue;
            ctx.globalAlpha = alpha;
            ctx.fillText(GLYPHS[GLINT_GLYPHS[Math.floor(hash(seed + 4.7) * GLINT_GLYPHS.length)]], (Math.floor(gx / cellW) + 0.5) * cellW, (Math.floor(gy / cellH) + 0.5) * cellH);
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();
    if (!reduce) draw();
    const ro = new ResizeObserver(() => { resize(); if (!reduce || flow.steps >= clock) draw(); });
    ro.observe(canvas);

    const relocate = () => { locate(); if (reduce && flow.steps >= clock) draw(); };
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) relocate(); }).catch(() => { /* no font API */ });
    window.addEventListener('resize', relocate);

    /** Fast-forwards the solver toward the picture's clock for up to `ms`. True once level. */
    const catchUp = (ms: number) => {
      const until = performance.now() + ms;
      while (flow.steps < clock && performance.now() < until) flow.step(Math.min(STEPS_PER_FRAME, clock - flow.steps));
      return flow.steps >= clock;
    };

    let raf = 0, timer = 0, last = 0, frame = 0, seenAt = 0, shown = -1;
    if (reduce) {
      // One still frame of the developed flow: simulate in short slices, then draw once.
      const slice = () => {
        if (catchUp(12)) { vA = flow.a; vB = flow.b; vC = flow.c; vClock = clock; draw(); } else timer = window.setTimeout(slice, 0);
      };
      timer = window.setTimeout(slice, 0);
    } else {
      const tick = (ts: number) => {
        raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        // The track's clock is read on every screen refresh, not just the drawn frames, so
        // the sphere's pulse starts within a refresh of the kick and each frame is drawn
        // within a refresh of the moment it stands for.
        const map = musicMap();
        const at = trackTime();
        if (at >= 0) { musicT = at + LEAD; heardTo = musicT; }
        else if (musicT >= 0 && seenAt > 0) musicT += (ts - seenAt) / 1000;
        seenAt = ts;
        driveSphere(map);
        // Level as soon as the ready-made flow has loaded. Without it, the warm-up gets most of
        // each frame until the wake is developed. Once level, only real-time steps run.
        const level = flow.steps >= clock || (snapshot === 'failed' && catchUp(45));
        // With the music the frames are the track's own: eight to the beat, each drawn when
        // the track reaches it (so on a kick, a snare or a hat there is a frame to show it,
        // not one up to a frame late). Without it they simply tick over at the same rate.
        const n = map && at >= 0 ? lastAtOrBefore(map.frameAt, musicT) : -1;
        if (n >= 0 ? n === shown : ts - last < 1000 / FPS - 2) return;
        shown = n;
        last = ts;
        frameT = map && n >= 0 ? map.frameAt[n] : musicT;
        frameStep = map ? map.period / FRAMES_PER_BEAT : 1 / FPS;
        listen(map, n);
        if (++frame % REMEASURE_EVERY === 0) locate();
        // The stuck record: where the track repeats its last beat, the flow is not stepped on;
        // the picture of this same frame one beat ago is shown again.
        const stuck = map && n >= 0 && map.mode[n] === MODE_LOOP ? held(map, n) : null;
        tearSeed = stuck && n % RING === 0 ? n : -1;
        if (stuck) {
          vA = stuck.a; vB = stuck.b; vC = stuck.c; vUx = stuck.ux; vUy = stuck.uy; vClock = stuck.clock;
        } else {
          // The kick's packet of dye: the flank it mostly leaves from swaps with every kick. Between
          // kicks only a thin thread bleeds, so the swirls are made of the beats themselves.
          // (Without the map: plain pulses, the two flanks out of step.)
          if (!shedding) flow.setBleed(0, 0);
          else if (!map) flow.setBleed(frame % 6 < 3 ? 1 : 0, (frame + 3) % 6 < 3 ? 1 : 0);
          else {
            const packet = kickIndex >= 0 ? (0.6 + 0.4 * (map.kick.s[kickIndex] / 255)) * Math.max(0, 1 - kickAge / ((PACKET_FRAMES - 0.5) * frameStep)) ** 0.5 : 0;
            const thread = THREAD * loudNow * (1 + 2 * hot), other = packet * (PACKET_OTHER + (1 - PACKET_OTHER) * hot);
            flow.setBleed(Math.max(thread, kickIndex & 1 ? other : packet), Math.max(thread, kickIndex & 1 ? packet : other));
          }
          clock += STEPS_PER_FRAME;
          if (level) flow.step(clock - flow.steps);
          vA = flow.a; vB = flow.b; vC = flow.c; vUx = flow.ux; vUy = flow.uy; vClock = clock;
          // Keep the frames a stuck stretch will repeat: its own first beat, and the one before.
          if (map && n >= 0 && level && (map.mode[n] === MODE_LOOP || map.mode[Math.min(map.frames - 1, n + RING)] === MODE_LOOP)) hold(n);
        }
        // The current sweeps in from the top-right corner, crossing the screen in about 4 s.
        const diag = Math.hypot(w, h);
        // It also waits for the boot screen, which would hide the arrival.
        // Everything follows the music. Nothing moves until it plays; then the grey current
        // sweeps in, and the swirls join when the beat drops. Pausing fades it all out, and
        // the next play sweeps the current in again.
        const playing = isPlaying();
        liveGain = Math.max(0, Math.min(1, liveGain + (playing ? 1 : -1) / (1.2 * FPS)));
        if (!playing && liveGain === 0) arrived = -90;
        const waiting = !level && performance.now() - mountedAt < 2500;
        if (arrived < 0 && (document.querySelector(BOOT) || waiting || !playing)) arrived = -90;
        else if (arrived < diag + 200) arrived += diag / (4 * FPS);
        // The swirls belong to the music, and they are not faded or swept in: when the beat
        // drops (after the track's slow intro) dye starts to bleed where the current passes
        // the logo's flanks, and the flow itself carries it downstream and winds it up, at
        // the same speed everything else moves. Ahead of the dye the picture stays the plain
        // grey current. When the music is paused or loops back to its intro the swirls fade
        // out and the dye is thrown away, so the next beat starts them from the logo again.
        const beat = beatIsOn();
        if (!beat && shedding) { shedding = false; flow.setBleed(0, 0); }
        if (!shedding) {
          wakeGain = Math.max(0, wakeGain - 1 / (1.5 * FPS));
          if (wakeGain === 0) {
            if (wakeFront !== NEVER) { flow.clearWake(); dyeEnd = -1; wakeFront = NEVER; }
            if (beat && level && arrived >= 0) {
              shedding = true;
              wakeGain = 1; wakeFront = BODY_X - 6;
            }
          }
        }
        // The solver's picture reaches a little beyond the dye (and always round the logo).
        if (wakeFront !== NEVER) wakeFront = Math.min(Math.max(BODY_X + 12, dyeEnd + FRONT_LEAD), wakeFront + 2);
        draw();
      };
      raf = requestAnimationFrame(tick);
    }

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener('resize', relocate);
    };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
