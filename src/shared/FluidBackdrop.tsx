import { useEffect, useRef } from 'react';

/**
 * Background: slow ASCII waves with an eclipse near the middle.
 *
 * The waves are wavy rings around the eclipse that travel outward, drifting away from it; each
 * ring is drawn with the character that matches its direction (- / | \), so they read as
 * hand-typed terminal lines. The eclipse is a dark disc with a
 * flickering amber corona of characters and a thin bright rim.
 *
 * Original artwork (a nod to psychedelic album art, not a copy of any cover). Dim on purpose;
 * pauses when the tab is hidden; holds a still frame for reduced-motion users.
 */

const CW = 12;          // cell width, px
const CH = 18;          // cell height, px
const FPS = 10;
const MAJOR = 3;        // every MAJOR-th wave line is amber
const CORONA = '.:+*#'; // corona characters, faint to bright

// Value noise + fbm (small, fast, deterministic).
const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

export function FluidBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const accent = css(canvas, '--a-amber', '#ff5a36');
    const amber = css(canvas, '--a-amber-text', '#ffa31a');
    const ink = css(canvas, '--a-ink-dim', '#a8968c');
    const font = `13px ${css(canvas, '--f-ui', 'monospace')}`;

    let w = 0, h = 0, cols = 0, rows = 0, ex = 0, ey = 0, R = 1, unit = 1, lines = 14;
    let grid = new Float32Array(0);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CW) + 1; rows = Math.ceil(h / CH) + 1;
      grid = new Float32Array(cols * rows);
      const wide = w > h;
      // The eclipse sits a little right of and above centre on wide screens; centred on phones.
      // A small sphere in the middle; the current flows left to right past it.
      // Desktop: just right of the menu, so the wake trails across the open middle of the page.
      ex = w * (wide ? 0.25 : 0.3); ey = h * (wide ? 0.6 : 0.36);
      R = Math.min(w, h) * (wide ? 0.045 : 0.06);
      unit = Math.min(w, h);
      lines = wide ? 30 : 26;
    };

    // Field: the stream function of a current flowing left to right past a small sphere, plus a
    // vortex street the sphere sheds behind it (alternating swirls above and below the wake that
    // are born at the sphere and carried downstream, fading as they go). The isolines of a stream
    // function are the streamlines, so the drawn lines bend around the sphere and curl in the wake.
    const field = (px: number, py: number, t: number) => {
      const x = (px - ex) / unit, y = (py - ey) / unit;
      const r = R / unit;
      const r2 = x * x + y * y;
      // Uniform flow past a cylinder (zero inside the body so lines never cross it).
      // The current bends as if around a body a little larger than the drawn sphere, so the
      // deflection reads at this size.
      const re = r * 2.2;
      let psi = r2 > r * r ? y * (1 - (re * re) / Math.max(r2, re * re * 0.35)) : 0;
      // A slow undulation across the whole current.
      psi += 0.012 * Math.sin(x * 4.2 - t * 0.5) * Math.exp(-Math.abs(y) * 1.2);
      // Shed vortices: a new one every half period, alternating sign and side.
      const spacing = r * 5;          // distance between vortices along the wake
      const half = r * 1.8;             // offset above / below the wake centre line
      const drift = t * 0.05;           // how far the street has moved downstream
      const n = 12;
      for (let k = 0; k < n; k++) {
        const along = ((k * spacing + drift) % (n * spacing));
        const vx = r * 1.6 + along;
        const sign = k % 2 === 0 ? 1 : -1;
        const vy = sign * half;
        const born = Math.min(1, along / (spacing * 0.8));     // grows in as it leaves the sphere
        const fade = Math.exp(-along / (n * spacing * 0.45));  // weakens downstream
        const g = 0.13 * sign * born * fade;
        const dx = x - vx, dy = y - vy;
        psi += g * 0.5 * Math.log(dx * dx + dy * dy + (r * 1.1) ** 2);
      }
      // A little slow noise so the current never looks machined.
      psi += 0.004 * (noise(x * 3 + t * 0.1, y * 3) - 0.5);
      return psi;
    };

    const draw = (time: number) => {
      const t = time * 0.35;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) grid[j * cols + i] = field(i * CW, j * CH, t);

      ctx.clearRect(0, 0, w, h);
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      // Waves.
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const cx = i * CW, cy = j * CH;
          const dist = Math.hypot(cx + CW / 2 - ex, cy + CH / 2 - ey);
          if (dist < R * 1.08) continue; // nothing crosses the disc
          const f = grid[j * cols + i];
          const gx = (grid[j * cols + i + 1] - f) / CW;
          const gy = (grid[(j + 1) * cols + i] - f) / CH;
          const g = Math.hypot(gx, gy) + 1e-6;
          const v = f * lines;
          const level = Math.round(v);
          const off = Math.abs(v - level) / (lines * g);
          if (off > CW * 0.7) continue;
          let a = Math.atan2(gy * CH / CW, gx) + Math.PI / 2;
          a = ((a % Math.PI) + Math.PI) % Math.PI;
          const ch = a < Math.PI / 8 || a >= 7 * Math.PI / 8 ? '-' : a < 3 * Math.PI / 8 ? '\\' : a < 5 * Math.PI / 8 ? '|' : '/';
          const major = ((level % MAJOR) + MAJOR) % MAJOR === 0;
          // Brighter near the eclipse, fading toward the edges of the screen.
          const glow = Math.max(0, 1 - (dist - R) / (Math.min(w, h) * 0.9));
          const close = 1 - off / (CW * 0.7);
          ctx.globalAlpha = (major ? 0.55 : 0.26) * (0.45 + 0.55 * close) * (0.45 + 0.55 * glow);
          ctx.fillStyle = major ? accent : ink;
          ctx.fillText(ch, cx + CW / 2, cy + CH / 2);
        }
      }

      // Eclipse: a dark disc, then a corona of characters that flickers around the rim.
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(ex, ey, R, 0, Math.PI * 2); ctx.fill();
      const reach = R * 0.9;
      for (let j = Math.floor((ey - R - reach) / CH); j <= Math.ceil((ey + R + reach) / CH); j++) {
        for (let i = Math.floor((ex - R - reach) / CW); i <= Math.ceil((ex + R + reach) / CW); i++) {
          const cx = i * CW + CW / 2, cy = j * CH + CH / 2;
          const dist = Math.hypot(cx - ex, cy - ey);
          if (dist < R || dist > R + reach) continue;
          const ang = Math.atan2(cy - ey, cx - ex);
          const flick = noise(ang * 3 + 10, time * 0.8) * 0.6 + noise(ang * 9, time * 1.6) * 0.4;
          const k = (1 - (dist - R) / reach) * (0.55 + 0.45 * flick);
          if (k < 0.18) continue;
          const ch = CORONA[Math.min(CORONA.length - 1, Math.floor(k * CORONA.length))];
          ctx.globalAlpha = 0.12 + 0.5 * k;
          ctx.fillStyle = k > 0.6 ? amber : accent;
          ctx.fillText(ch, cx, cy);
        }
      }
      // A thin bright rim.
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = amber;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(ex, ey, R, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    };

    resize();
    const t0 = performance.now() - Math.random() * 120000;
    draw((performance.now() - t0) / 1000);
    const ro = new ResizeObserver(() => { resize(); draw((performance.now() - t0) / 1000); });
    ro.observe(canvas);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) return () => ro.disconnect();

    let raf = 0, last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 1000 / FPS) return;
      last = now;
      draw((now - t0) / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="fluid-bg" aria-hidden />;
}
