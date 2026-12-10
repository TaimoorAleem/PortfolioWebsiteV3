import { useEffect, useRef } from 'react';

/**
 * Animated ASCII backdrop: a steady current runs down the page from the top-left and
 * meets the two O's of "TAIMOOR" in the hero name. The O's are the bluff bodies: the
 * current parts around them and sheds an alternating row of vortices (a von Karman
 * street) that drifts downstream, grows and fades.
 *
 * The field is a closed-form stream function, so there is no simulation state:
 *   psi = uniform flow + one doublet per O + a train of smoothed point vortices whose
 *         positions and strengths are pure functions of time.
 * Streamlines are the isolines of psi; each cell on an isoline gets the glyph that best
 * matches the local flow direction. A dash pattern riding the velocity potential makes
 * the lines visibly travel downstream (and circulate around the vortices).
 */

// ---- tuning ---------------------------------------------------------------------------
/** Heading of the free stream, degrees clockwise from "to the right" on screen.
 *  90 = straight down: what enters at the top-left leaves at the bottom-left. */
const FLOW_DEG = 90;
const FPS = 12;
const CELL_W = 10;          // px, glyph cell
const CELL_H = 16;
const FONT_PX = 13;
const SPEED = 46;           // px/s, how fast the dash pattern rides the free stream
const CONVECT = 0.72;       // shed vortices travel at this fraction of the free stream
const REMEASURE_EVERY = 6;  // frames between checks of where the O's are

const GLYPH_H = '-';
const GLYPH_V = '|';
const GLYPH_UP = '/';       // rising to the right
const GLYPH_DOWN = '\\';    // falling to the right

interface Pt { x: number; y: number }
/** The two O's, as fractions of a reference box (the 1440x900 frame on desktop, the canvas
 *  on phones) so they survive a resize while the name is off screen. */
interface Anchor { o1: Pt; o2: Pt; r: number }

/** Last place the O's were seen, per layout. Module-level so it outlives route changes
 *  (and a desktop <-> mobile swap of the whole app). */
const cache: { d?: Anchor; m?: Anchor } = {};
/** Used until the home screen has been seen once (measured from the real layouts). */
const FALLBACK: { d: Anchor; m: Anchor } = {
  d: { o1: { x: 0.235, y: 0.35 }, o2: { x: 0.288, y: 0.35 }, r: 0.0264 },
  m: { o1: { x: 0.426, y: 0.159 }, o2: { x: 0.519, y: 0.159 }, r: 0.0465 },
};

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

    const rad = (FLOW_DEG * Math.PI) / 180;
    const dx = Math.cos(rad), dy = Math.sin(rad);   // unit vector of the free stream
    const px = -dy, py = dx;                        // across the stream

    let w = 0, h = 0, cols = 0, rows = 0;
    // The bodies, in canvas px.
    let o1: Pt = { x: 0, y: 0 }, o2: Pt = { x: 0, y: 0 }, radius = 16;

    // ---- where the O's are -------------------------------------------------------------
    const refBox = () => {
      const frame = document.querySelector('.d-frame');
      return { key: frame ? 'd' as const : 'm' as const, rect: (frame ?? canvas).getBoundingClientRect() };
    };

    /** Finds the two O glyphs of the hero name with a DOM Range; null off the home screen. */
    const measure = (): Anchor | null => {
      const name = document.querySelector('.d-hero__name, .m-hero__name');
      const text = name?.firstChild;
      if (!name || !text || text.nodeType !== Node.TEXT_NODE) return null;
      const at = (text.textContent ?? '').indexOf('OO');
      if (at < 0) return null;
      const box = (i: number) => {
        const range = document.createRange();
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        return range.getBoundingClientRect();
      };
      const a = box(at), b = box(at + 1);
      if (a.width < 1 || b.width < 1) return null;
      // Phones scroll the page over a fixed canvas: pin the bodies to where the name
      // sits when the page is at the top, so the field does not slide with the scroll.
      const scrolled = name.closest('.m-screen')?.scrollTop ?? 0;
      const { rect } = refBox();
      if (rect.width < 1 || rect.height < 1) return null;
      const norm = (r: DOMRect): Pt => ({
        x: (r.left + r.width / 2 - rect.left) / rect.width,
        y: (r.top + r.height / 2 + scrolled - rect.top) / rect.height,
      });
      return { o1: norm(a), o2: norm(b), r: (a.width + b.width) / 4 / rect.width };
    };

    /** Re-reads the O's (or falls back to the cached / estimated spot). True if they moved. */
    const locate = () => {
      const { key, rect } = refBox();
      const seen = measure();
      if (seen) cache[key] = seen;
      const a = cache[key] ?? FALLBACK[key];
      const c = canvas.getBoundingClientRect();
      const place = (p: Pt): Pt => ({ x: rect.left - c.left + p.x * rect.width, y: rect.top - c.top + p.y * rect.height });
      const n1 = place(a.o1), n2 = place(a.o2), nr = Math.max(6, a.r * rect.width);
      const moved = Math.abs(n1.x - o1.x) + Math.abs(n1.y - o1.y) + Math.abs(n2.x - o2.x) + Math.abs(n2.y - o2.y) + Math.abs(nr - radius) > 0.5;
      o1 = n1; o2 = n2; radius = nr;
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

    // ---- the shed vortices (closed form in time) ---------------------------------------
    const MAX_V = 24;
    const vx = new Float64Array(MAX_V), vy = new Float64Array(MAX_V);
    const vg = new Float64Array(MAX_V), vc2 = new Float64Array(MAX_V), vreach2 = new Float64Array(MAX_V);
    let nv = 0;

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      if (w < 2 || h < 2) return;
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      // Geometry of the street, scaled to the viewport so phones get a tighter wake.
      const scale = Math.min(1.3, Math.max(0.75, Math.sqrt(w * h) / 1140));
      const cx = (o1.x + o2.x) / 2, cy = (o1.y + o2.y) / 2;
      const a = radius * 1.12;                    // effective body radius (the O's nearly touch)
      const a2 = a * a;
      const pitch = 260 * scale;                  // distance between vortices of the same row
      const half = 74 * scale;                    // each row's final distance from the wake axis
      const spacing = 40 * scale;                 // px between streamlines in the free stream
      const dashLen = 150 * scale;                // period of the travelling dash pattern
      // How far across the stream each O's outer edge sits: where its vortices peel off.
      const lat0 = Math.max(Math.abs((o1.x - cx) * px + (o1.y - cy) * py), Math.abs((o2.x - cx) * px + (o2.y - cy) * py)) + a * 0.5;
      // Distance downstream until the wake leaves the canvas.
      let reach = Math.hypot(w, h);
      if (dx > 1e-3) reach = Math.min(reach, (w - cx) / dx); else if (dx < -1e-3) reach = Math.min(reach, -cx / dx);
      if (dy > 1e-3) reach = Math.min(reach, (h - cy) / dy); else if (dy < -1e-3) reach = Math.min(reach, -cy / dy);
      reach = Math.max(reach + 40, pitch);

      const uc = SPEED * CONVECT;
      const period = pitch / 2 / uc;              // seconds between sheds (alternating sides)
      const newest = Math.floor(t / period);
      nv = 0;
      for (let k = 0; k < MAX_V; k++) {
        const n = newest - k;
        const s = a * 0.6 + (t - n * period) * uc;   // distance downstream of the body centre
        if (s > reach) break;
        const side = (n & 1) === 0 ? 1 : -1;          // +1: peels off the O on the +p side
        const settle = 1 - Math.exp(-s / (pitch * 0.55));
        const lat = side * (lat0 + (half - lat0) * settle) + (hash(n) - 0.5) * 14 * scale * settle;
        const core = a * 0.55 + (pitch * 0.19 - a * 0.55) * settle;
        // Strength: rolls up just behind the body, slowly spends itself, fades at the edge.
        const env = smooth(0, pitch * 0.45, s) * (0.5 + 0.5 * Math.exp(-s / (pitch * 2.5))) * (1 - smooth(reach * 0.72, reach, s));
        if (env < 0.01) continue;
        vx[nv] = cx + dx * s + px * lat;
        vy[nv] = cy + dy * s + py * lat;
        // Peak swirl speed ~1.35x the free stream; the sign makes the wake axis run slow.
        vg[nv] = -side * 2 * core * 1.35 * env;        // = Gamma / (2 pi), in units of the free stream
        vc2[nv] = core * core;
        vreach2[nv] = core * core * 30;
        nv++;
      }

      const drift = (t * SPEED) / dashLen;

      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * CELL_H;
        for (let col = 0; col < cols; col++) {
          const x = (col + 0.5) * CELL_W;

          // Free stream (unit speed), measured from the body centre.
          const rx = x - cx, ry = y - cy;
          let psi = dx * ry - dy * rx;
          let phi = dx * rx + dy * ry;
          let u = dx, v = dy;

          // The two O's: a doublet each, nothing drawn inside them.
          const x1 = x - o1.x, y1 = y - o1.y, x2 = x - o2.x, y2 = y - o2.y;
          const r1 = x1 * x1 + y1 * y1, r2 = x2 * x2 + y2 * y2;
          if (r1 < a2 * 0.8 || r2 < a2 * 0.8) continue;
          {
            const q = Math.max(r1, a2), cr = dx * y1 - dy * x1, k = a2 / q;
            psi -= cr * k; phi += (dx * x1 + dy * y1) * k;
            u -= k * (dx - (2 * cr * y1) / q); v += k * (-dy - (2 * cr * x1) / q);
          }
          {
            const q = Math.max(r2, a2), cr = dx * y2 - dy * x2, k = a2 / q;
            psi -= cr * k; phi += (dx * x2 + dy * y2) * k;
            u -= k * (dx - (2 * cr * y2) / q); v += k * (-dy - (2 * cr * x2) / q);
          }

          // The vortex train. Each vortex is windowed to a finite disc so it only bends
          // the streamlines near it and the far field stays a clean, steady current.
          let su = 0, sv = 0, best = 0, bestX = 0;
          for (let i = 0; i < nv; i++) {
            const ex = x - vx[i], ey = y - vy[i];
            const rr = ex * ex + ey * ey, lim = vreach2[i];
            if (rr >= lim) continue;
            const q = rr + vc2[i];
            const g = vg[i];
            const m = 1 - rr / lim, win = m * m;
            const lg = 0.5 * Math.log(q / (lim + vc2[i]));
            psi -= g * lg * win;
            phi += g * Math.atan2(ey, ex) * win;
            // d(psi)/dx = -g x k, d(psi)/dy = -g y k
            const k = win / q - (4 * lg * m) / lim;
            const iu = -g * ey * k, iv = g * ex * k;
            su += iu; sv += iv;
            const mag = iu * iu + iv * iv;
            if (mag > best) { best = mag; bestX = ex; }
          }
          u += su; v += sv;

          const speed = Math.hypot(u, v);
          if (speed < 0.06) continue;
          // Is a streamline within this cell? (distance to the nearest isoline, in px)
          const level = psi / spacing - 0.5;
          const near = Math.round(level);
          const dist = (Math.abs(level - near) * spacing) / speed;
          // Thin test: one glyph per row on steep lines, one per column on shallow ones.
          const reachCell = (0.5 * Math.max(Math.abs(v) * CELL_W, Math.abs(u) * CELL_H)) / speed;
          if (dist > reachCell) continue;
          // Where the flow is fast the isolines crowd; draw every other one there.
          if (speed > 1.7 && (near & 1) !== 0) continue;

          // Glyph from the local heading (screen y runs down).
          const au = Math.abs(u), av = Math.abs(v);
          const swirl = Math.sqrt(best);                    // how much of this is one vortex
          let glyph = av < au * 0.4142 ? GLYPH_H : av > au * 2.4142 ? GLYPH_V : u * v < 0 ? GLYPH_UP : GLYPH_DOWN;
          // Round off the flanks of a curl.
          if (glyph === GLYPH_V && swirl > 0.75) glyph = bestX < 0 ? '(' : ')';

          // Dashes ride the potential downstream; each streamline gets its own offset.
          const ph = phi / dashLen - drift + hash(near) * 7;
          const f = ph - Math.floor(ph);
          const dash = f > 0.62 ? (f - 0.62) / 0.38 : 0;   // ramps up to a bright head

          let alpha = 0.13 + 0.2 * dash;
          if (swirl > 0.9) { ctx.fillStyle = dash > 0.75 ? gold : red; alpha = 0.34 + 0.22 * dash; }
          else if (swirl > 0.3) { ctx.fillStyle = amber; alpha = 0.24 + 0.22 * dash; }
          else ctx.fillStyle = ink;
          ctx.globalAlpha = alpha;
          ctx.fillText(glyph, x, y);
        }
      }
      ctx.globalAlpha = 1;
    };

    // A still frame taken well into the run, so the street is fully formed.
    const STILL_T = 60;
    const start = performance.now();
    const now = () => (reduce ? STILL_T : STILL_T + (performance.now() - start) / 1000);

    resize();
    draw(now());
    const ro = new ResizeObserver(() => { resize(); draw(now()); });
    ro.observe(canvas);

    const relocate = () => { if (locate() && reduce) draw(now()); };
    let alive = true;
    document.fonts?.ready.then(() => { if (alive) relocate(); }).catch(() => { /* no font API */ });
    // Route changes re-render the page a beat later (there is a short transition).
    const later: number[] = [];
    const onRoute = () => { for (const ms of [0, 200, 500]) later.push(window.setTimeout(relocate, ms)); };
    window.addEventListener('hashchange', onRoute);
    window.addEventListener('popstate', onRoute);
    window.addEventListener('resize', relocate);

    let raf = 0, last = 0, frame = 0;
    // In-app navigation uses pushState (no event), so both modes also poll for the name.
    const poll = reduce ? window.setInterval(relocate, 700) : 0;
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
      window.clearInterval(poll);
      later.forEach((id) => window.clearTimeout(id));
      ro.disconnect();
      window.removeEventListener('hashchange', onRoute);
      window.removeEventListener('popstate', onRoute);
      window.removeEventListener('resize', relocate);
    };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
