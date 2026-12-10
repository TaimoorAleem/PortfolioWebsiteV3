import { useEffect, useRef } from 'react';

/**
 * Animated ASCII backdrop: a steady current crosses the page on the diagonal, from the
 * top-right corner to the bottom-left. The [TA] logo in the top-right corner is the bluff
 * body: the current bends around it and sheds a von Karman vortex street - eddies that
 * peel off alternate sides, turn in opposite senses, and drift down the diagonal while
 * they grow and fade.
 *
 * The picture is the isolines (streamlines) of one closed-form stream function:
 *   psi = free stream
 *       - the slow core of the wake (a sech^2 velocity deficit behind the body)
 *       + a doublet for the body
 *       + a train of smoothed vortices whose positions are pure functions of time.
 * Inside the slow wake the eddies out-run the local stream, so their streamlines close
 * into rings and the lines between them meander from side to side. There is no
 * simulation state; every frame is computed from the clock.
 */

// ---- tuning ---------------------------------------------------------------------------
const FPS = 12;
const CELL_W = 10;          // px, glyph cell
const CELL_H = 16;
const FONT_PX = 13;
const DRIFT = 30;           // px/s, how fast the eddies travel down the street
const DEFICIT = 0.55;       // how much slower the wake core runs than the free stream
const SWIRL = 1.0;          // peak eddy speed, as a fraction of the free stream
const REMEASURE_EVERY = 6;  // frames between checks of where the logo is

/** The desktop logo; phones have none and use a spot in the same corner instead. */
const LOGO = '.d-player .logo-bracket';
const SPINNER = ['|', '/', '-', '\\'];   // read left to right it turns clockwise

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Cheap stable hash to [0, 1). */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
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

    let w = 0, h = 0, cols = 0, rows = 0;
    // The body, in canvas px: centre and half-size of the logo's box.
    let bx = 0, by = 0, bhalf = 22;
    let seen = false;

    /** Re-reads where the body is. True if it moved. */
    const locate = () => {
      const c = canvas.getBoundingClientRect();
      const logo = document.querySelector(LOGO)?.getBoundingClientRect();
      let nx = bx, ny = by, nh = bhalf;
      if (logo && logo.width > 1) {
        nx = logo.left + logo.width / 2 - c.left;
        ny = logo.top + logo.height / 2 - c.top;
        nh = Math.max(logo.width, logo.height) / 2;
        seen = true;
      } else if (!seen || !document.querySelector('.d-stage')) {
        // No logo (phones): a logo-sized spot tucked into the top-right corner.
        nh = 22;
        nx = c.width - 20 - nh;
        ny = 20 + nh;
      }
      const moved = Math.abs(nx - bx) + Math.abs(ny - by) + Math.abs(nh - bhalf) > 0.5;
      bx = nx; by = ny; bhalf = nh;
      return moved;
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

    // ---- the shed eddies (closed form in time) -----------------------------------------
    const MAX_V = 28;
    const vx = new Float64Array(MAX_V), vy = new Float64Array(MAX_V);
    const vg = new Float64Array(MAX_V), vc2 = new Float64Array(MAX_V), vreach2 = new Float64Array(MAX_V);
    const venv = new Float64Array(MAX_V), vspin = new Float64Array(MAX_V);
    let nv = 0;

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      if (w < 2 || h < 2) return;
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      // Free stream: along the viewport diagonal, top-right corner to bottom-left corner.
      const diag = Math.hypot(w, h);
      const dx = -w / diag, dy = h / diag;
      const px = -dy, py = dx;                    // across the stream

      const scale = Math.min(1.3, Math.max(0.72, Math.sqrt(w * h) / 1140));
      const a = Math.max(bhalf * 1.15, 22 * scale);   // effective body radius
      const a2 = a * a;
      const pitch = 300 * scale;                  // distance between eddies of the same row
      const half = 78 * scale;                    // each row's distance from the wake axis
      const band = half * 1.55;                   // half-width of the slow wake core
      const spacing = 30 * scale;                 // psi between drawn streamlines
      const grow = pitch * 0.5;                   // how quickly the wake develops behind the body

      // Distance downstream until the wake leaves the canvas.
      let reach = diag;
      reach = Math.min(reach, -bx / dx, (h - by) / dy);
      reach = Math.max(reach + 60 * scale, pitch);

      const period = pitch / 2 / DRIFT;           // seconds between sheds (alternating sides)
      const newest = Math.floor(t / period);
      nv = 0;
      for (let k = 0; k < MAX_V; k++) {
        const n = newest - k;
        const s = a * 0.8 + (t - n * period) * DRIFT;   // distance downstream of the body
        if (s > reach) break;
        const side = (n & 1) === 0 ? 1 : -1;
        const settle = 1 - Math.exp(-s / (pitch * 0.45));
        const lat = side * (a * 0.9 + (half - a * 0.9) * settle) + (hash(n) - 0.5) * 10 * scale * settle;
        // The core rolls up small behind the body, then keeps slowly growing.
        const core = (a * 0.6 + (pitch * 0.17 - a * 0.6) * settle) * (1 + (0.35 * s) / reach);
        // Strength: rolls up, slowly spends itself, fades out before the edge.
        const env = smooth(0, pitch * 0.5, s) * (0.55 + 0.45 * Math.exp(-s / (pitch * 3))) * (1 - smooth(reach * 0.78, reach, s));
        if (env < 0.02) continue;
        vx[nv] = bx + dx * s + px * lat;
        vy[nv] = by + dy * s + py * lat;
        // Gamma / (2 pi), in units of the free stream. The sign makes the wake axis run slow,
        // so the two rows turn in opposite senses.
        vg[nv] = -side * 2 * core * SWIRL * env;
        vc2[nv] = core * core;
        vreach2[nv] = core * core * 26;
        venv[nv] = env;
        vspin[nv] = -side;                         // +1 turns clockwise on screen
        nv++;
      }

      const turn = t * 0.9;                        // radians: how far the eddies have turned

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * CELL_H;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * CELL_W;

          const rx = x - bx, ry = y - by;
          const r2 = rx * rx + ry * ry;
          if (r2 < a2 * 0.7) continue;             // nothing inside the body

          // Stream coordinates: s along the current, n across it.
          const s = dx * rx + dy * ry;
          const n = px * rx + py * ry;

          // Free stream minus the slow wake core.
          let wake = 0, ps = 0, pn = 1, psi = n;
          if (s > 0) {
            const ramp = 1 - Math.exp(-s / grow);
            const th = Math.tanh(n / band);
            const sech2 = 1 - th * th;
            wake = ramp * sech2;
            psi -= DEFICIT * ramp * band * th;
            pn -= DEFICIT * wake;
            ps = -DEFICIT * (1 - ramp) / grow * band * th;
          }
          // u = d(psi)/dy, v = -d(psi)/dx
          let u = ps * dy + pn * dx;
          let v = -(ps * dx - pn * dy);

          // The body: a doublet.
          {
            const q = Math.max(r2, a2), k = a2 / q;
            psi -= n * k;
            u -= k * (dx - (2 * n * ry) / q);
            v += k * (-dy - (2 * n * rx) / q);
          }

          // The eddies. Each is windowed to a finite disc so it only stirs its own patch.
          let best = 0, bi = -1, bex = 0, bey = 0;
          for (let i = 0; i < nv; i++) {
            const ex = x - vx[i], ey = y - vy[i];
            const rr = ex * ex + ey * ey, lim = vreach2[i];
            if (rr >= lim) continue;
            const q = rr + vc2[i];
            const g = vg[i];
            const m = 1 - rr / lim, win = m * m;
            const lg = 0.5 * Math.log(q / (lim + vc2[i]));
            psi -= g * lg * win;
            const k = win / q - (4 * lg * m) / lim;
            const iu = -g * ey * k, iv = g * ex * k;
            u += iu; v += iv;
            const mag = iu * iu + iv * iv;
            if (mag > best) { best = mag; bi = i; bex = ex; bey = ey; }
          }

          // The eye of an eddy: a little spinner turning the way the eddy does.
          if (bi >= 0 && Math.abs(bex) <= CELL_W / 2 && Math.abs(bey) <= CELL_H / 2) {
            const step = Math.floor((turn * 4) / Math.PI + bi * 1.7);
            const idx = (((vspin[bi] > 0 ? step : -step) % 4) + 4) % 4;
            ctx.fillStyle = gold;
            ctx.globalAlpha = 0.25 + 0.4 * venv[bi];
            ctx.fillText(SPINNER[idx], x, y);
            continue;
          }

          const speed = Math.hypot(u, v);
          if (speed < 0.03) continue;
          // Is a streamline within this cell? (distance to the nearest isoline, in px)
          const level = psi / spacing - 0.5;
          const near = Math.round(level);
          const dist = (Math.abs(level - near) * spacing) / speed;
          // Thin test: one glyph per row on steep lines, one per column on shallow ones.
          const reachCell = (0.5 * Math.max(Math.abs(v) * CELL_W, Math.abs(u) * CELL_H)) / speed;
          if (dist > reachCell) continue;

          // Outside the wake only every third line is drawn, so the open field stays calm.
          const swirl = Math.sqrt(best);
          const lively = Math.max(wake * 0.8, swirl * 1.6);
          let fade = 1;
          if (((near % 3) + 3) % 3 !== 0) {
            // ...and the same thinning wherever the flow runs fast and the lines crowd.
            fade = Math.min(smooth(0.2, 0.5, lively), 1 - smooth(1.0, 1.3, speed));
            if (fade <= 0) continue;
          }

          // Glyph from the local heading (screen y runs down).
          const au = Math.abs(u), av = Math.abs(v);
          let glyph = av < au * 0.4142 ? '-' : av > au * 2.4142 ? '|' : u * v < 0 ? '/' : '\\';
          // Round off the flanks of an eddy.
          if (glyph === '|' && swirl > 0.3) glyph = bex < 0 ? '(' : ')';

          let alpha: number;
          if (bi >= 0 && swirl > 0.28) {
            // In an eddy: two bright arms sweep round with it, which is what shows the spin.
            const ang = Math.atan2(bey, bex);
            const arm = 0.5 + 0.5 * Math.cos(2 * (ang - vspin[bi] * turn) + bi);
            const e = venv[bi];
            ctx.fillStyle = arm > 0.86 ? gold : swirl > 0.6 ? red : amber;
            alpha = (0.32 + 0.42 * arm) * (0.5 + 0.5 * e);
          } else if (lively > 0.3) {
            ctx.fillStyle = ink;
            alpha = 0.15 + 0.1 * Math.min(1, lively);
          } else {
            ctx.fillStyle = ink;
            alpha = 0.11;
          }
          ctx.globalAlpha = alpha * fade;
          ctx.fillText(glyph, x, y);
        }
      }
      ctx.globalAlpha = 1;
    };

    // The clock starts well into the run, so the street is fully formed from the first frame.
    const STILL_T = 120;
    const start = performance.now();
    const now = () => (reduce ? STILL_T : STILL_T + (performance.now() - start) / 1000);

    resize();
    draw(now());
    const ro = new ResizeObserver(() => { resize(); draw(now()); });
    ro.observe(canvas);

    const relocate = () => { if (locate() && reduce) draw(now()); };
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) relocate(); }).catch(() => { /* no font API */ });
    window.addEventListener('resize', relocate);

    let raf = 0, last = 0, frame = 0;
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || ts - last < 1000 / FPS - 2) return;
      last = ts;
      if (++frame % REMEASURE_EVERY === 0) locate();
      draw(now());
    };
    if (!reduce) raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', relocate);
    };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
