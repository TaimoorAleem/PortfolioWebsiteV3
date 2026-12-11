import { useEffect, useRef } from 'react';
import { BODY_D, BODY_X, BODY_Y, NX, NY, STEPS_PER_FRAME, U0, WARM_STEPS, createFlow, streak } from './vortexFlow';
import { beatIsOn, isPlaying } from './backgroundAudio';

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
 */

// ---- drawing --------------------------------------------------------------------------
const FPS = 12;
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
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const ink = css(canvas, '--a-ink-dim', '#a8968c');
    const red = css(canvas, '--a-amber', '#ff5a36');
    const amber = css(canvas, '--a-amber-text', '#ffa31a');
    const gold = css(canvas, '--a-gold', '#ffd23f');
    const fontFamily = css(canvas, '--f-ui', 'monospace');

    const flow = createFlow();
    flow.setBleed(false);                         // no dye until the beat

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
      const { uy, a, b } = flow;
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
    // other through rose to purple. Gold still marks the densest cores.
    const SHADES = 6;
    const hsl = (h: number, sat: number, l: number) => `hsl(${((h % 360) + 360) % 360} ${sat}% ${l}%)`;
    const ramp = (h0: number, h1: number, s0: number, s1: number, l0: number, l1: number) =>
      Array.from({ length: SHADES - 1 }, (_, k) => {
        const t = (k + 1) / SHADES;
        return hsl(h0 + (h1 - h0) * t, s0 + (s1 - s0) * t, l0 + (l1 - l0) * t);
      });
    const COLOURS = [
      ink,
      red, ...ramp(11, -130, 100, 100, 61, 68),      // red-orange -> magenta -> blue (230)
      amber, ...ramp(36, -90, 100, 95, 55, 72),     // amber -> rose -> purple (270)
      gold,
    ];
    const A0 = 1, B0 = 1 + SHADES, GOLD = 1 + 2 * SHADES;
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
      const { a: A, b: B, c: C, ux, uy, solid } = flow;
      const front = wakeFront;
      const mixAt = (sx: number) => 1 - smooth(front - 24, front, sx);
      const swaying = updateSway(wakeGain * liveGain);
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
        const sy = sy0 - swayAt(sx, sy0);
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
        if (inside < 1) v += (streak(sx, y0, clock) * (1 - ty) + streak(sx, y0 + 1, clock) * ty) * (1 - inside);
        return v;
      };

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * cellH;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * cellW;
          // Nothing exists ahead of the front of the arriving current.
          const reveal = 1 - smooth(arrived - 110 * k, arrived, dx * (x - startX) + dy * y);
          if (reveal <= 0) continue;
          const rx = x - bx, ry = y - by;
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
          // The grey lines: the solver's inside the strip, the formula's outside, nudged by the swirls.
          c = lineAt(x, y);

          // Dye shed by the body, lifted so the thin far wake still registers. It is held
          // down right behind the logo, where the caption sits.
          const near = 0.45 + 0.55 * smooth(40 * k, 260 * k, Math.hypot(rx, ry));
          // Make up for the thinning as the wake spreads, so its colour carries all the way down.
          const downstream = Math.min(1, Math.max(0, (sx - BODY_X) / 140));
          const heat = Math.min(1, 2.3 * Math.pow((a + b) * (1 + 1.8 * downstream), 0.75)) * near;
          const raw = Math.min(1, 2.3 * Math.pow(a + b, 0.75)) * near;   // picks the glyph weight
          // The coloured swirls only show while the music's beat is on (see wakeGain).
          const wakeAlpha = heat < 0.14 || wakeGain <= 0 ? 0 : (0.1 + 0.34 * heat) * wakeGain * liveGain * quiet;
          // Open-current lines: always present, opacity rising with the travelling band.
          const lineAlpha = c < 0.19 ? 0 : (0.05 + 0.3 * Math.min(1, c)) * liveGain * clearAt(sx, sy) * (0.5 + 0.5 * quiet);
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
            const shade = Math.min(SHADES - 1, Math.floor(SHADES * smooth(BODY_X + 25, BODY_X + 170, sx + 6 * Math.sin(sy * 0.21))));
            colour = raw > 0.95 ? GOLD : (a > b ? A0 : B0) + shade;
            ctx.globalAlpha = wakeAlpha * reveal;
          } else {
            // A shallow line climbs through a row of cells: low, middle, then high in the
            // cell, so it reads as one unbroken stroke rather than a row of dashes.
            if (av < au * 1.3) {
              const up = lineAt(x, y - cellH * 0.3), down = lineAt(x, y + cellH * 0.3);
              glyph = up > down * 1.3 ? G_HIGH : down > up * 1.3 ? G_LOW : G_DASH;
            }
            ctx.globalAlpha = lineAlpha * reveal;
          }
          if (colour !== inked) { inked = colour; ctx.fillStyle = COLOURS[colour]; }
          ctx.fillText(GLYPHS[glyph], x, y);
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

    let raf = 0, timer = 0, last = 0, frame = 0;
    if (reduce) {
      // One still frame of the developed flow: simulate in short slices, then draw once.
      const slice = () => {
        if (catchUp(12)) draw(); else timer = window.setTimeout(slice, 0);
      };
      timer = window.setTimeout(slice, 0);
    } else {
      const tick = (ts: number) => {
        raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        // Level as soon as the ready-made flow has loaded. Without it, the warm-up gets most of
        // each frame until the wake is developed. Once level, only real-time steps run.
        const level = flow.steps >= clock || (snapshot === 'failed' && catchUp(45));
        if (ts - last < 1000 / FPS - 2) return;
        last = ts;
        if (++frame % REMEASURE_EVERY === 0) locate();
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
        const beat = beatIsOn();
        if (!beat && shedding) { shedding = false; flow.setBleed(false); }
        if (!shedding) {
          wakeGain = Math.max(0, wakeGain - 1 / (1.5 * FPS));
          if (wakeGain === 0) {
            if (wakeFront !== NEVER) { flow.clearWake(); dyeEnd = -1; wakeFront = NEVER; }
            if (beat && level && arrived >= 0) {
              shedding = true; flow.setBleed(true);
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
