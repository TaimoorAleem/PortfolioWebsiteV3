import { useEffect, useRef } from 'react';
import { BODY_D, BODY_X, BODY_Y, NX, NY, STEPS_PER_FRAME, U0, WARM_STEPS, createFlow, streak } from './vortexFlow';
import { BEAT_AT, isPlaying, trackTime } from './backgroundAudio';
import { IDLE_FPS, channelAt, curveAt, lastAtOrBefore, musicMap } from './beatMap';
import { driveSphere, takeEmission } from './SphereViz';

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
 *   across the whole inflow and carried downstream. They run steady, split around the logo,
 *   and once the swirls start they are the flow's own streamlines (from the solver's
 *   velocity): the eddies the logo sheds shove them aside, so they crowd beside the street,
 *   swing with it, and ease back further out. The swirls are that same current, not a layer
 *   over it: no line runs behind them. The music dims and brightens them; it never bends them.
 * - It follows the background music: empty until the music plays, then the grey current
 *   sweeps in from the top-right corner, and when the beat drops (after the track's slow
 *   intro) dye begins to bleed where the current passes the logo and is carried downstream at
 *   the current's own speed, winding up into the eddies as it goes. Pausing fades it all out.
 *   Until that beat the sphere is switched off and only coming on (SphereViz.tsx), and is not in
 *   the current's way at all: the grey lines run straight through where it sits. On the beat
 *   it lights, and only then do the lines split round it and the swirls start from its flanks.
 * - The wake itself is dye bleeding off the logo's two flanks (one colour per flank),
 *   carried by the simulated velocity: it winds up into the eddies and fans out, keeping its colour.
 * - The inflow direction sways slowly and irregularly, so the wake swings from side to
 *   side and each eddy ends up a different distance off the centreline.
 *
 * The sphere is the visualizer of the background track (SphereViz.tsx). This picture follows the
 * same map of the track (beatMap.ts), in these ways and no others:
 * - brightness: the grey current and the swirls are as bright as the track is full. When layers
 *   drop out (the short gaps, the thinned-out passages, the fade) the whole picture dims, and
 *   comes back the moment they do.
 * - the fade-out: as the music fades out at the end of the track the whole picture goes down
 *   to black with it, as slowly as the sound does, and is black when the sound is gone. When
 *   the track starts again the grey current sweeps in from the corner as it did the first time.
 * - black: before each drop the picture eases down to black, fully black a second before the
 *   near-silence and held there until the drop; and all through the break (only the hum and
 *   the laser play there) it is black too: nothing but the sphere and its rings. When
 *   the kick comes back the sphere lights first; the current and the swirls then come back
 *   outward from it, a front that crosses the screen in a little over half a second, as if
 *   the sphere had let its energy go again.
 * - the kick: a burst of dye leaves the sphere's two flanks, and a long, soft packet of
 *   colour runs down the swirls from it, all the way to the far corner of the screen.
 * - heat: dye that left the sphere at a drop stays near the logo's red-orange and amber, with
 *   gold and white-hot cores, and the kick's packets are gold and white-hot there.
 * - time: the picture is drawn eight frames to the beat, in step with the track; its brightness
 *   follows the track on every screen refresh.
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
// s: how far the picture runs ahead of the track's clock. A little behind it, in fact: the
// sound a browser puts out trails the clock it reports by some tens of ms, while a frame is on
// the screen a refresh after it is drawn and the map marks each sound a few ms before it is
// heard. With this the picture lands on the sound or just after it, not before
// (scripts/visualizer-listen.py measures it).
const LEAD = -0.015;
// Brightness: how many of the track's layers are playing.
const BRIGHT_MIN = 0.22;    // of its brightness the picture keeps with every layer gone
const BRIGHT_CURVE = 1.4;   // the map's fullness, raised to this, spans the rest
const BRIGHT_EASE = 0.02;   // s: it follows the track with this time constant
// The swirls carry what the sphere gave off.
const WAKE_SPEED = 0.85;    // the dye travels down the wake at this much of the current's speed
const HISTORY = 1024;       // frames of the sphere's past kept (the dye takes about 680 to cross the strip)
const THREAD = 0.2;         // dye that bleeds from each flank all the time
const BURST_DYE = 0.8;      // and the extra on a full kick
const SWIRL = 1.2;          // the swirls' brightness; dye from a drop is brighter still
const SWIRL_HOT = 1.5;
// The kick's packet of colour.
const BURST_SPEED = 0.55;   // screen diagonals a second it runs down the swirls
const BURST_REACH = 1.1;    // diagonals from the sphere it travels: past the far corner of the screen
const BURST_WIDTH = 0.075;  // diagonals, half-width
const BURST_GAIN = 0.8;     // how much brighter the swirl is at its centre, by the sphere
const BURST_FAR = 0.9;      // and how much more than that at the far end
const BURST_TINT = 0.45;    // the packet shows in its own colour where it is stronger than this
// The swirls push the grey lines aside.
const EDGE_SHARE = 0.03;    // the swirls' edge on each side of a column: this share of its dye lies beyond it
const EDGE_PAD = 2;         // grid cells of open water kept between the swirls' edge and the nearest line
const EDGE_EASE = 0.4;      // how far toward their new place the edges move each frame (keeps them from flickering)
const PUSH_REACH = 42;      // grid cells from the strip's middle out to where the lines are back in their own places
// Black, and the way back from it.
// The grey lines through the stuck record: gone from its start until the deep hum comes in,
// then back slowly as it builds.
const DEEP_HUM_IN = 287.59; // s (site track): the deep humming layer enters (4:47.6)
const GREY_OUT = 1.0;       // s the lines take to go when the loop starts
const GREY_BACK = 14;       // s over which they come back after the hum enters: at once, then filling in (full by about 5:02)
// At the drops the grey lines take on the sphere's molten colour, in a softer shade.
const LINE_WARM = [255, 150, 50], LINE_GOLD = [255, 205, 80];
const LINE_TINT = 1;        // how far toward that colour they go at the hottest
const LINE_LIFT = 0.9;      // and how much brighter they get then (x1.9)
// Before a drop the picture fades to black ahead of the near-silence and holds there till the drop.
const DARK_EARLY = 1.0;     // s before the near-silence by which the picture is fully black
const DARK_RAMP = 1.6;      // s the fade down to black takes
const BREAK_FADE = 0.09;    // s: the time constant it goes black with at the break
const EMERGE_WAIT = 0.07;   // s after the kick's return before anything but the sphere shows
const EMERGE_TIME = 0.6;    // s the front then takes from the sphere to the far corner
const EMERGE_EDGE = 0.22;   // screen diagonals: the front's soft edge
const HOT_FROM = 0.45;      // the map's heat above which dye counts as from a drop (1 = molten gold)
const HOT_SHADES = 0.85;    // dye from a drop is pulled this far back toward red-orange and amber
const FRONT_LEAD = 12;      // grid cells: how far ahead of the dye's tip the swirls' effect on the grey lines ends
/** The four headings, then the dye-density marks. */
const GLYPHS = '-|/\\.:+*_\'';
const G_DASH = 0, G_BAR = 1, G_UP = 2, G_DOWN = 3, G_DOT = 4, G_COLON = 5, G_PLUS = 6, G_STAR = 7, G_LOW = 8, G_HIGH = 9;

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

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

    const ink = css(canvas, '--a-ink-dim', '#a8968c');
    const INK_RGB = /^#[0-9a-f]{6}$/i.test(ink) ? [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)) : [168, 150, 140];
    const gold = css(canvas, '--a-gold', '#ffd23f');
    const fontFamily = css(canvas, '--f-ui', 'monospace');

    const flow = createFlow();
    flow.setBleed(0, 0);                          // no dye until the beat

    // Where the swirls are, column by column: their edge on either side (grid rows). The grey
    // lines keep out of the space between and are pushed aside into the open current.
    const wakeLo = new Float32Array(NX).fill(BODY_Y), wakeHi = new Float32Array(NX).fill(BODY_Y);
    const newLo = new Float32Array(NX), newHi = new Float32Array(NX), wakeTmp = new Float32Array(NX);
    // Which undisturbed grey line each grid point lies on (its stream function, in grid rows).
    const lineRow = new Float32Array(NX * NY);
    const smoothX = (f: Float32Array, r: number) => {
      for (let pass = 0; pass < 2; pass++) {
        wakeTmp.set(f);
        for (let x = 0; x < NX; x++) {
          let acc = 0;
          for (let k = -r; k <= r; k++) acc += wakeTmp[Math.min(NX - 1, Math.max(0, x + k))];
          f[x] = acc / (2 * r + 1);
        }
      }
    };
    /** Refreshes the swirls' width and sideways swing per column; false while they are off. */
    const measureWake = (gain: number) => {
      if (gain <= 0) return false;
      const a = flow.a, b = flow.b;
      dyeEnd = -1;
      for (let x = 0; x < NX; x++) {
        let wsum = 0;
        for (let y = 1; y < NY - 1; y++) wsum += a[x + y * NX] + b[x + y * NX];
        let lo = BODY_Y, hi = BODY_Y;
        if (wsum > 0.3) {
          // The rows within which all but a small share of the column's dye lies, on each side.
          const cut = EDGE_SHARE * wsum;
          let acc = 0;
          lo = -1;
          for (let y = 1; y < NY - 1; y++) {
            acc += a[x + y * NX] + b[x + y * NX];
            if (lo < 0 && acc >= cut) lo = y;
            if (acc >= wsum - cut) { hi = y; break; }
          }
          lo -= EDGE_PAD; hi += EDGE_PAD;
          dyeEnd = x;
        }
        newLo[x] = lo; newHi[x] = hi;
      }
      smoothX(newLo, 3); smoothX(newHi, 3);
      for (let x = 0; x < NX; x++) {
        wakeLo[x] += (Math.min(BODY_Y, newLo[x]) - wakeLo[x]) * EDGE_EASE;
        wakeHi[x] += (Math.max(BODY_Y, newHi[x]) - wakeHi[x]) * EDGE_EASE;
      }
      return true;
    };

    // The sphere's heat, frame by frame: the dye at each column downstream left the sphere a
    // known number of frames ago, and is drawn as hot as the sphere was then.
    const pastHeat = new Float32Array(HISTORY);
    let pastHead = 0, pastCount = 0;
    const colHeat = new Float32Array(NX), colBurst = new Float32Array(NX), colBurstHeat = new Float32Array(NX);
    const remember = (heat: number) => {
      pastHead = (pastHead + 1) % HISTORY; pastCount = Math.min(HISTORY, pastCount + 1);
      pastHeat[pastHead] = heat;
    };
    /**
     * Works out, for every column of the strip, what is passing it: how hot the sphere was when
     * the dye now there left it, and the kick's packets.
     * `reach` is the length of one grid cell in screen diagonals.
     */
    const carry = (reach: number) => {
      const map = musicMap();
      const t = Math.min(musicT, heardTo);
      const live = !!map && t >= 0 && musicT - t < 0.25;
      for (let x = 0; x < NX; x++) {
        const ago = Math.min(pastCount - 1, Math.max(0, Math.round((x - BODY_X - 3) / (U0 * STEPS_PER_FRAME * WAKE_SPEED))));
        colHeat[x] = ago < 0 ? 0 : pastHeat[(pastHead - ago + HISTORY) % HISTORY];
        colBurst[x] = 0; colBurstHeat[x] = 0;
      }
      if (!map || !live) return;
      // The kicks of the last moments: each one's packet is somewhere down the swirls.
      const life = BURST_REACH / BURST_SPEED;
      for (let k = lastAtOrBefore(map.kick.t, t); k >= 0 && t - map.kick.t[k] < life; k--) {
        const at = BURST_SPEED * (t - map.kick.t[k]);
        const strength = 0.4 + 0.6 * (map.kick.s[k] / 255), hot = curveAt(map.heat, map.kick.t[k]);
        const from = Math.max(BODY_X, Math.floor(BODY_X + (at - 2.5 * BURST_WIDTH) / reach));
        const to = Math.min(NX - 1, Math.ceil(BODY_X + (at + 2.5 * BURST_WIDTH) / reach));
        for (let x = from; x <= to; x++) {
          const far = (x - BODY_X) * reach, off = (far - at) / BURST_WIDTH;
          const v = strength * Math.exp(-off * off) * (1 - smooth(0.92 * BURST_REACH, BURST_REACH, far));
          if (v > colBurst[x]) { colBurst[x] = v; colBurstHeat[x] = hot; }
        }
      }
    };

    // The wake's colours drift as it travels: right behind the logo the two flanks are the
    // site's red-orange and amber; further down one turns through magenta to blue and the
    // other through rose to purple. The densest cores are a pale silver-white; gold and
    // white-hot only in dye from a drop.
    const SHADES = 6;
    const hsl = (h: number, sat: number, l: number) => `hsl(${(((h % 360) + 360) % 360).toFixed(1)} ${sat.toFixed(1)}% ${l.toFixed(1)}%)`;
    const ramp = (h0: number, h1: number, s0: number, s1: number, l0: number, l1: number) =>
      Array.from({ length: SHADES }, (_, k) => {
        const t = k / SHADES;
        return hsl(h0 + (h1 - h0) * t, s0 + (s1 - s0) * t, l0 + (l1 - l0) * t);
      });
    const PALETTE = [
      ink,
      ...ramp(11, -130, 100, 100, 61, 68),    // red-orange -> magenta -> blue (230)
      ...ramp(36, -90, 100, 95, 55, 72),      // amber -> rose -> purple (270)
      '#ece8f4',                              // the densest cores: pale silver-white
      gold,                                   // and in dye from a drop: gold,
      '#fff0c8',                              // burnt out toward white
    ];
    const A0 = 1, B0 = 1 + SHADES, PALE = 1 + 2 * SHADES, GOLD = PALE + 1, WHITE_HOT = GOLD + 1;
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

    // ---- the track's clock ------------------------------------------------------------------
    // Where the track is (`musicT`, seconds into it, a touch ahead of the sound). The sphere is
    // driven from it on every screen refresh; this picture is drawn eight frames to the beat.
    let musicT = -1;                              // runs on by itself while paused, so what is under way dies away
    let heardTo = -1;                             // the furthest the track has really played: nothing later is shown
    let bright = 1, brightShown = 1;              // the picture's brightness (the track's fullness), and as last set
    let shade = 1;                                // 0 while the picture is black (a near-silence, the break), else 1
    let faded = 1;                                // how loud the music still is through the fade-out at its end (1 before it)
    let heardAt = -1;                             // where the track was at the last refresh it played
    // Coming back from black: how far from the sphere (screen diagonals) the picture has come back. Infinity: all of it.
    let emerged = Infinity;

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
    const NEVER = -1e9;
    let arrived = -90;
    let wakeFront = NEVER;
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
      // The music's say over the grey lines: the stuck record's gap, and the molten colour.
      const map = musicMap();
      const tNow = map && musicT >= 0 ? Math.min(musicT, heardTo) : -1;
      let greyGain = 1;
      if (map && tNow >= map.loopStart && tNow < DEEP_HUM_IN + GREY_BACK) {
        greyGain = tNow < DEEP_HUM_IN ? 1 - smooth(map.loopStart, map.loopStart + GREY_OUT, tNow) : 1 - Math.pow(1 - Math.min(1, (tNow - DEEP_HUM_IN) / GREY_BACK), 3);
      }
      const molten = tNow >= 0 && map ? Math.max(0, (curveAt(map.heat, tNow) - HOT_FROM) / (1 - HOT_FROM)) : 0;
      if (molten > 0.01) {
        const to = LINE_WARM.map((v, i) => v + (LINE_GOLD[i] - v) * molten);
        const f = Math.min(1, 2 * molten) * LINE_TINT;
        PALETTE[0] = `rgb(${INK_RGB.map((v, i) => Math.round(v + (to[i] - v) * f)).join(',')})`;
      } else PALETTE[0] = ink;

      // Downstream on screen: along the viewport diagonal, top-right to bottom-left.
      const diag = Math.hypot(w, h);
      const dx = (mirror ? w : -w) / diag, dy = h / diag;
      const startX = mirror ? 0 : w;              // the corner the current comes in from
      const px = -dy, py = dx;                    // across the stream (grid +y)
      // Screen px per lattice cell: the body is exactly the logo's box, unless the grid
      // would then stop short of the far corner.
      const across = 2 * Math.max(bhw, bhh);      // the sphere's diameter
      const cell = Math.max(across / BODY_D, (diag * 1.03) / (NX - BODY_X - 8));
      const A = flow.a, B = flow.b, ux = flow.ux, uy = flow.uy, solid = flow.solid, now = clock;
      const front = wakeFront;
      const emerging = emerged !== Infinity, front2 = emerged;
      const mixAt = (sx: number) => 1 - smooth(front - 24, front, sx);
      const swirling = measureWake(wakeGain * liveGain);
      carry(cell / diag);
      /** How much the swirls hold the lines aside at a column: none right by the logo (the lines split round it there). */
      const pushAt = (sx: number) => (!swirling || sx < 0 || sx >= NX - 1 ? 0 : mixAt(sx) * Math.min(1, wakeGain) * smooth(BODY_X + 6, BODY_X + 24, sx));
      /** The swirls' edges at a column, as far as they hold the lines aside there. */
      const edgesAt = (sx: number, g: number) => {
        const x0 = sx | 0, tx = sx - x0;
        top = BODY_Y + (wakeLo[x0] * (1 - tx) + wakeLo[x0 + 1] * tx - BODY_Y) * g;
        bot = BODY_Y + (wakeHi[x0] * (1 - tx) + wakeHi[x0 + 1] * tx - BODY_Y) * g;
        top = Math.max(top, BODY_Y - PUSH_REACH + 6); bot = Math.min(bot, BODY_Y + PUSH_REACH - 6);
      };
      let top = BODY_Y, bot = BODY_Y;
      /** 1 where the grey lines may show, 0 inside the swirls (which have none of their own). */
      const clearAt = (sx: number, sy: number) => {
        const g = pushAt(sx);
        if (g <= 0) return 1;
        edgesAt(sx, 1);
        return 1 - g * smooth(top - 1.5, top + 1.5, sy) * (1 - smooth(bot - 1.5, bot + 1.5, sy));
      };

      // The grey lines are the flow's own streamlines. Where the solver's picture has taken
      // over, each column's stream function (the flow passing below a point) says which
      // undisturbed line a point lies on: the lines bend round the logo and are shoved aside
      // by the eddies the logo sheds, crowding where the current runs fast beside the street
      // and opening up where it is slowed or turned back inside it. Ahead of that, and before
      // the swirls start, they run straight.
      if (front !== NEVER) {
        for (let x = 0; x < NX; x++) {
          let acc = 0;
          lineRow[x] = 0;
          for (let y = 1; y < NY; y++) {
            acc += 0.5 * (ux[x + (y - 1) * NX] + ux[x + y * NX]);
            lineRow[x + y * NX] = acc;
          }
          const scale = acc > 1e-6 ? (NY - 1) / acc : 0;
          for (let y = 0; y < NY; y++) lineRow[x + y * NX] = scale ? lineRow[x + y * NX] * scale : y;
        }
      }
      /** The undisturbed line (grid row) through a grid point. */
      const rowAt = (sx: number, sy: number) => {
        const yy = Math.min(NY - 1.001, Math.max(0, sy));
        const x0 = sx | 0, tx = sx - x0, y0 = yy | 0, ty = yy - y0, j = x0 + y0 * NX;
        return (lineRow[j] * (1 - tx) + lineRow[j + 1] * tx) * (1 - ty) + (lineRow[j + NX] * (1 - tx) + lineRow[j + NX + 1] * tx) * ty;
      };
      /** Streak-line dye of the open current at a screen point: the flow's streamlines where it has taken over, straight lines elsewhere. */
      const lineAt = (qx: number, qy: number) => {
        const rx = qx - bx, ry = qy - by;
        const sx = BODY_X + (dx * rx + dy * ry) / cell;
        const flat = BODY_Y + (px * rx + py * ry) / cell;
        let src = flat;
        if (front !== NEVER && sx >= 0 && sx < NX - 1 && flat >= 0 && flat < NY - 1) {
          const g = mixAt(sx);
          if (g > 0) {
            const q = rowAt(sx, flat);
            src = flat + (q - flat) * g;
            // And every line that came in toward where the swirls now are is shoved out to
            // their edges: the lines crowd along each side of the street, none behind it.
            const push = pushAt(sx);
            if (push > 0) {
              edgesAt(sx, push);
              const F = BODY_Y - PUSH_REACH, G = BODY_Y + PUSH_REACH;
              if (flat > top && flat < bot) return 0;
              if (flat <= top && flat > F) {
                const qe = rowAt(sx, top);
                if (qe - F > 1) src = F + ((src - F) * (BODY_Y - F)) / (qe - F);
              } else if (flat >= bot && flat < G) {
                const qe = rowAt(sx, bot);
                if (G - qe > 1) src = G - ((G - src) * (G - BODY_Y)) / (G - qe);
              }
            }
          }
        }
        const f0 = Math.floor(src), tf = src - f0;
        return streak(sx, f0, now) * (1 - tf) + streak(sx, f0 + 1, now) * tf;
      };

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellH;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * cellW;
          // Nothing exists ahead of the front of the arriving current.
          const reveal = 1 - smooth(arrived - 110 * k, arrived, dx * (x - startX) + dy * y);
          if (reveal <= 0) continue;
          const rx = x - bx, ry = y - by;
          const away = Math.hypot(rx, ry);
          // Coming back from black: nothing beyond the front that is spreading from the sphere.
          const back = emerging ? 1 - smooth(front2 - EMERGE_EDGE, front2, away / diag) : 1;
          if (back <= 0) continue;
          const sx = BODY_X + (dx * rx + dy * ry) / cell;
          const sy = BODY_Y + (px * rx + py * ry) / cell;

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
          // The grey lines: the solver's round the logo, the formula's everywhere else.
          c = lineAt(x, y);

          // Dye shed by the body, lifted so the thin far wake still registers. It is held
          // down right behind the logo, where the caption sits.
          const near = 0.45 + 0.55 * smooth(40 * k, 260 * k, away);
          // Make up for the thinning as the wake spreads, so its colour carries all the way down.
          const downstream = Math.min(1, Math.max(0, (sx - BODY_X) / 140));
          const heat = Math.min(1, 2.3 * Math.pow((a + b) * (1 + 1.8 * downstream), 0.75)) * near;
          const raw = Math.min(1, 2.3 * Math.pow(a + b, 0.75)) * near;   // picks the glyph weight
          // What is passing this column: the kick's packet, and how hot the dye left the sphere.
          const column = sx < 0 ? 0 : sx > NX - 1 ? NX - 1 : sx | 0;
          const hot = Math.max(0, (colHeat[column] - HOT_FROM) / (1 - HOT_FROM));
          const burst = colBurst[column];
          // The coloured swirls only show while the music's beat is on (see wakeGain).
          const wakeAlpha = heat < 0.14 || wakeGain <= 0 ? 0 : (0.1 + 0.34 * Math.min(1, heat)) * wakeGain * liveGain * quiet
            * (SWIRL + (SWIRL_HOT - SWIRL) * hot) * (1 + BURST_GAIN * (1 + BURST_FAR * Math.min(1, Math.max(0, (sx - BODY_X) / (NX - BODY_X)))) * burst) * back;
          // Open-current lines: always present, opacity rising with the travelling band.
          const lineAlpha = c < 0.19 || greyGain <= 0 ? 0 : (0.05 + 0.3 * Math.min(1, c)) * liveGain * clearAt(sx, sy) * (0.5 + 0.5 * quiet) * back * greyGain * (1 + LINE_LIFT * Math.min(1, 2 * molten));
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
            // The wake keeps its flank colour however thin it gets; its densest cores are pale.
            // Dye from a drop stays near the logo's own colours, with gold and white-hot cores.
            const shade = Math.floor(Math.min(SHADES - 1, Math.floor(SHADES * smooth(BODY_X + 25, BODY_X + 170, sx + 6 * Math.sin(sy * 0.21)))) * (1 - HOT_SHADES * hot));
            if (burst > BURST_TINT) {
              // The kick's packet: the flanks' own red-orange and amber; gold and white-hot at a drop.
              const drop = colBurstHeat[column] > 0.8;
              colour = drop ? (burst > 0.8 ? WHITE_HOT : a > b ? A0 : GOLD) : colBurstHeat[column] > HOT_FROM - 0.05 ? B0 : a > b ? A0 : B0;
            } else {
              colour = raw > 0.95 - 0.2 * hot ? (hot > 0.5 ? (raw > 0.93 ? WHITE_HOT : GOLD) : PALE) : (a > b ? A0 : B0) + shade;
            }
            ctx.globalAlpha = Math.min(1, wakeAlpha * reveal);
          } else {
            // A shallow line climbs through a row of cells: low, middle, then high in the
            // cell, so it reads as one unbroken stroke rather than a row of dashes.
            if (Math.abs(sv) < Math.abs(su) * 1.3) {
              const up = lineAt(x, y - cellH * 0.3), down = lineAt(x, y + cellH * 0.3);
              glyph = up > down * 1.3 ? G_HIGH : down > up * 1.3 ? G_LOW : G_DASH;
            }
            ctx.globalAlpha = Math.min(1, lineAlpha * reveal);
          }
          if (colour !== inked) { inked = colour; ctx.fillStyle = PALETTE[colour]; }
          ctx.fillText(GLYPHS[glyph], x, y);
        }
      }

      ctx.globalAlpha = 1;
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);

    const relocate = () => { locate(); };
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) relocate(); }).catch(() => { /* no font API */ });
    window.addEventListener('resize', relocate);

    /** Fast-forwards the solver toward the picture's clock for up to `ms`. True once level. */
    const catchUp = (ms: number) => {
      const until = performance.now() + ms;
      while (flow.steps < clock && performance.now() < until) flow.step(Math.min(STEPS_PER_FRAME, clock - flow.steps));
      return flow.steps >= clock;
    };

    let raf = 0, last = 0, frame = 0, seenAt = 0, shown = -1;
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      // The track's clock is read on every screen refresh, and the sphere is moved on and
      // drawn on every one too (it is small): its swell starts within a refresh of the kick.
      const map = musicMap();
      const at = trackTime();
      const dt = seenAt > 0 ? Math.min(0.1, (ts - seenAt) / 1000) : 0;
      if (at >= 0) { musicT = at + LEAD; heardTo = musicT; }
      else if (musicT >= 0) musicT += dt;
      seenAt = ts;
      driveSphere(map, musicT, heardTo, liveGain, dt);
      // The picture's brightness is the track's fullness of this instant (set on the canvas
      // as a whole, so it changes on this refresh and not at the next drawn frame).
      const full = map && at >= 0 ? channelAt(map.full, map.rate, musicT) : 1;
      bright += (BRIGHT_MIN + (1 - BRIGHT_MIN) * Math.pow(full, BRIGHT_CURVE) - bright) * (1 - Math.exp(-dt / BRIGHT_EASE));
      // The fade-out at the end of the track: the picture goes down to black with the music.
      // (Paused in it, it stays as dim as it was.) When the track then starts again from the
      // top, the grey current sweeps in afresh instead of the whole picture snapping back.
      if (!map) faded = 1;
      else if (at >= 0) {
        if (at < heardAt - 5 && faded < 0.1) {
          arrived = -90;
          shedding = false; flow.setBleed(0, 0); wakeGain = 0;
          if (wakeFront !== NEVER) { flow.clearWake(); dyeEnd = -1; wakeFront = NEVER; }
          draw();
        }
        heardAt = at;
        faded = channelAt(map.level, map.rate, musicT);
      }
      // Black through the near-silence before a drop and through the break; when the kick
      // comes back the picture returns outward from the sphere (see `emerged`, and draw).
      const wasEmerging = emerged !== Infinity;
      let black = false;
      emerged = Infinity;
      // (A short span, the near-silence before a drop, is reached early: looked up that far ahead.)
      const span = map && at >= 0 ? lastAtOrBefore(map.dark.from, musicT + DARK_EARLY + DARK_RAMP) : -1;
      if (map && span >= 0) {
        const from = map.dark.from[span], to = map.dark.to[span];
        const brk = to - from > 2;
        const since = musicT - to;
        if (brk && musicT < from) {
          // The break is not reached early: until it starts, nothing changes.
        } else if (since < 0 && brk) {
          black = true;
          shade *= Math.exp(-dt / BREAK_FADE);
          if (shade < 0.004) shade = 0;
        } else if (since < 0) {
          // Before a drop the picture eases down to black over a second and a half, is fully
          // black a second before the near-silence, and holds there until the drop.
          const fall = 1 - smooth(from - DARK_EARLY - DARK_RAMP, from - DARK_EARLY, musicT);
          black = true;
          shade = Math.min(shade, fall < 0.004 ? 0 : fall);
        } else if (since < EMERGE_WAIT + EMERGE_TIME) {
          emerged = (Math.max(0, since - EMERGE_WAIT) / EMERGE_TIME) * (1.05 + EMERGE_EDGE);
        }
      }
      // (Paused in the black: it comes back slowly, under the fade-out, not in a flash.)
      if (!black) shade = at >= 0 || !map ? 1 : Math.min(1, shade + dt / 0.6);
      const emerging = emerged !== Infinity;
      const lit = bright * shade * faded;
      if (Math.abs(lit - brightShown) > 0.004 || (lit === 0) !== (brightShown === 0)) {
        brightShown = lit;
        canvas.style.filter = lit > 0.996 ? '' : `opacity(${lit.toFixed(3)})`;
      }
      // Level as soon as the ready-made flow has loaded. Without it, the warm-up gets most of
      // each frame until the wake is developed. Once level, only real-time steps run.
      const level = flow.steps >= clock || (snapshot === 'failed' && catchUp(45));
      // With the music the current's frames are the track's own: eight to the beat, each
      // drawn when the track reaches it. Without it they simply tick over at the same rate.
      const n = map && at >= 0 ? lastAtOrBefore(map.frameAt, musicT) : -1;
      if (n >= 0 ? n === shown : ts - last < 1000 / FPS - 2) {
        // Between frames the picture stands, except on its way back from black: the front
        // moves on every screen refresh (and the picture is drawn whole once it has passed).
        if (emerging || wasEmerging) draw();
        return;
      }
      shown = n;
      last = ts;
      if (++frame % REMEASURE_EVERY === 0) locate();
      // The swirls are what the sphere has given off since the last frame: a thread of dye
      // from each flank and a burst on a kick, as hot as the sphere is at the moment.
      // (Before the map has loaded: plain pulses, the two flanks out of step.)
      const given = takeEmission();
      const dye = Math.min(1, THREAD + BURST_DYE * given.burst);
      if (!shedding) flow.setBleed(0, 0);
      else if (!map) flow.setBleed(frame % 6 < 3 ? 1 : 0, (frame + 3) % 6 < 3 ? 1 : 0);
      else flow.setBleed(dye, dye);
      remember(given.heat);
      clock += STEPS_PER_FRAME;
      if (level) flow.step(clock - flow.steps);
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
      // (Until the beat the sphere is not in the current's way at all: it is still coming on.)
      const beat = playing && musicT >= (map && map.kick.t.length ? map.kick.t[0] : BEAT_AT);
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
      // (In the black nothing of it would be seen: the flow runs on, undrawn.)
      if (shade > 0) draw(); else measureWake(wakeGain * liveGain);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      canvas.style.filter = '';
      ro.disconnect();
      window.removeEventListener('resize', relocate);
    };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
