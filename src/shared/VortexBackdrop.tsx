import { useEffect, useRef } from 'react';
import { BODY_X, BODY_Y, NX, NY, STEPS_PER_FRAME, U0, WARM_STEPS, createFlow } from './vortexFlow';

/**
 * Animated ASCII backdrop: a real (if coarse) fluid simulation of a current crossing the
 * page on the diagonal, top-right corner to bottom-left, past the [TA] logo.
 *
 * - The flow is a D2Q9 lattice-Boltzmann solver on a small grid laid along the diagonal
 *   (grid x = downstream, grid y = across). The logo's box, turned to its true angle in
 *   that frame, is the solid body. Reynolds number is about 250, so the wake goes
 *   unstable on its own and sheds a von Karman vortex street: nothing about the eddies
 *   is drawn by formula.
 * - What you see is dye, as in a soap-film or water-tunnel photograph: dye bleeds off the
 *   two flanks of the body (one colour per flank), is carried by the simulated velocity,
 *   winds up into the eddies, smears and fades downstream. A rake of thin dye lines
 *   released upstream shows the surrounding current bending and meandering.
 * - The inflow wanders by a few percent so the shedding never locks into a perfect loop.
 */

// ---- drawing --------------------------------------------------------------------------
const FPS = 12;
const CELL_W = 10;          // px, glyph cell
const CELL_H = 16;
const FONT_PX = 13;
const REMEASURE_EVERY = 6;  // frames between checks of where the logo is
/** The desktop logo; phones have none and use a spot in the same corner instead. */
const LOGO = '.d-player .logo-bracket';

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
    const font = `${FONT_PX}px ${css(canvas, '--f-ui', 'monospace')}`;

    const flow = createFlow();

    let w = 0, h = 0, cols = 0, rows = 0;
    // The body on screen, in canvas px: centre and half-size of the logo's box.
    let bx = 0, by = 0, bhw = 22, bhh = 22;
    let seen = false;
    let shape = '';

    /** Re-reads where the body is and, if its outline in the flow changed, reshapes it. */
    const locate = () => {
      const c = canvas.getBoundingClientRect();
      const logo = document.querySelector(LOGO)?.getBoundingClientRect();
      if (logo && logo.width > 1) {
        bx = logo.left + logo.width / 2 - c.left;
        by = logo.top + logo.height / 2 - c.top;
        bhw = logo.width / 2; bhh = logo.height / 2;
        seen = true;
      } else if (!seen || !document.querySelector('.d-stage')) {
        // No logo (phones): a logo-sized spot tucked into the top-right corner.
        bhw = 22; bhh = 22;
        bx = c.width - 20 - bhw;
        by = 20 + bhh;
      }
      if (w < 2 || h < 2) return;
      const diag = Math.hypot(w, h);
      // Only rebuild the body when its proportions or the diagonal's angle really change.
      const key = `${Math.round((Math.atan2(h, w) * 180) / Math.PI / 3)}:${Math.round((bhw / bhh) * 5)}`;
      if (key !== shape) { shape = key; flow.setBody(bhw, bhh, -w / diag, h / diag); }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL_W); rows = Math.ceil(h / CELL_H);
      locate();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      if (w < 2 || h < 2) return;
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      // Downstream on screen: along the viewport diagonal, top-right to bottom-left.
      const diag = Math.hypot(w, h);
      const dx = -w / diag, dy = h / diag;
      const px = -dy, py = dx;                    // across the stream (grid +y)
      // Screen px per lattice cell: the grid spans the whole diagonal.
      const cell = Math.max(5, (diag * 1.03) / (NX - BODY_X - 8));
      const { a: A, b: B, c: C, ux, uy, solid } = flow;
      // While the wake is still developing (first seconds), ease the whole picture in.
      const ready = smooth(WARM_STEPS * 0.15, WARM_STEPS * 0.6, flow.steps);

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * CELL_H;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * CELL_W;
          const rx = x - bx, ry = y - by;
          // Keep the logo itself clear, and hold the dye down around it and its caption.
          if (Math.abs(rx) < bhw + 8 && Math.abs(ry) < bhh + 8) continue;
          const calm = 0.18 + 0.82 * smooth(60, 230, Math.hypot(rx, ry));
          const sx = BODY_X + (dx * rx + dy * ry) / cell;
          const sy = BODY_Y + (px * rx + py * ry) / cell;

          let a = 0, b = 0, c = 0, vx = U0, vy = 0;
          if (sx >= 1 && sx < NX - 2 && sy >= 1 && sy < NY - 2) {
            const x0 = sx | 0, y0 = sy | 0, tx = sx - x0, ty = sy - y0, j = x0 + y0 * NX;
            if (solid[x0 + (tx > 0.5 ? 1 : 0) + (y0 + (ty > 0.5 ? 1 : 0)) * NX]) continue;
            const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
            a = A[j] * w00 + A[j + 1] * w10 + A[j + NX] * w01 + A[j + NX + 1] * w11;
            b = B[j] * w00 + B[j + 1] * w10 + B[j + NX] * w01 + B[j + NX + 1] * w11;
            c = C[j] * w00 + C[j + 1] * w10 + C[j + NX] * w01 + C[j + NX + 1] * w11;
            vx = ux[j] * w00 + ux[j + 1] * w10 + ux[j + NX] * w01 + ux[j + NX + 1] * w11;
            vy = uy[j] * w00 + uy[j + 1] * w10 + uy[j + NX] * w01 + uy[j + NX + 1] * w11;
          } else continue;

          // Dye shed by the body, lifted so the thin far wake still registers.
          const heat = Math.min(1, 1.15 * Math.pow(a + b, 0.62));
          // How much the current is disturbed here, as a fraction of the free stream.
          const stir = Math.hypot(vx - U0, vy) / U0;
          const line = c * smooth(0.07, 0.32, stir);
          if (heat < 0.12 && line < 0.25) continue;

          // Glyph from the local heading on screen (y runs down).
          const su = vx * dx + vy * px, sv = vx * dy + vy * py;
          const au = Math.abs(su), av = Math.abs(sv);
          let glyph = av < au * 0.4142 ? '-' : av > au * 2.4142 ? '|' : su * sv < 0 ? '/' : '\\';

          if (heat >= 0.12 && heat > line * 0.5) {
            // Thin dye reads as specks, the hottest as heavy marks; in between, streaks
            // lying along the flow. Colour runs ink -> red-orange -> amber -> gold.
            if (heat < 0.22) glyph = '.';
            else if (heat < 0.34) glyph = ':';
            else if (heat > 0.9) glyph = '#';
            else if (heat > 0.76) glyph = '*';
            // The two flanks' dye keeps its own colour, so the wound-up bands stay distinct.
            ctx.fillStyle = heat < 0.28 ? ink : heat > 0.84 ? gold : a > b ? red : amber;
            ctx.globalAlpha = (0.13 + 0.45 * heat) * ready * calm;
          } else {
            // Undyed current: only shown where the body and the eddies bend it.
            ctx.fillStyle = ink;
            ctx.globalAlpha = 0.16 * Math.min(1, line) * ready * calm;
          }
          ctx.fillText(glyph, x, y);
        }
      }
      ctx.globalAlpha = 1;
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);

    const relocate = () => { locate(); if (reduce) draw(); };
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) relocate(); }).catch(() => { /* no font API */ });
    window.addEventListener('resize', relocate);

    /** Runs the solver for up to `ms` or until the street has developed. True when done. */
    const warm = (ms: number) => {
      const until = performance.now() + ms;
      while (flow.steps < WARM_STEPS && performance.now() < until) flow.step(STEPS_PER_FRAME);
      return flow.steps >= WARM_STEPS;
    };

    let raf = 0, timer = 0, last = 0, frame = 0;
    if (reduce) {
      // One still frame of a developed street: simulate in short slices, then draw once.
      const slice = () => {
        if (warm(12)) draw(); else timer = window.setTimeout(slice, 0);
      };
      timer = window.setTimeout(slice, 0);
    } else {
      const tick = (ts: number) => {
        raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        // Until the street has formed, use spare time in every frame to fast-forward to it.
        if (flow.steps < WARM_STEPS) warm(9);
        if (ts - last < 1000 / FPS - 2) return;
        last = ts;
        if (++frame % REMEASURE_EVERY === 0) locate();
        if (flow.steps >= WARM_STEPS) flow.step(STEPS_PER_FRAME);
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
