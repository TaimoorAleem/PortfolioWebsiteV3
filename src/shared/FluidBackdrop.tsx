import { useEffect, useRef } from 'react';

/**
 * A live ASCII contour map of a slowly swirling field. The field is warped noise twisted
 * around an off-centre eye; its isolines are drawn with the character that matches their
 * direction (- / | \), so the flow reads as hand-typed terminal lines. Every fourth line is
 * amber, the rest dim ink. Dim on purpose; pauses when hidden; still for reduced motion.
 */

const CW = 12;          // cell width, px
const CH = 18;          // cell height, px
const FPS = 10;
const LINES = 8;        // isolines across the field's range
const MAJOR = 3;        // every MAJOR-th line is amber
const SPEED = 0.05;     // field drift per second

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
const fbm = (x: number, y: number, oct: number) => {
  let v = 0, a = 0.5;
  for (let i = 0; i < oct; i++) {
    v += a * noise(x, y);
    const nx = 1.6 * x - 1.2 * y, ny = 1.2 * x + 1.6 * y;
    x = nx; y = ny; a *= 0.5;
  }
  return v;
};

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

export function FluidBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const amber = css(canvas, '--a-amber', '#ffb000');
    const ink = css(canvas, '--a-ink-dim', '#9aab97');
    const font = `13px ${css(canvas, '--f-ui', 'monospace')}`;

    let w = 0, h = 0, cols = 0, rows = 0, ex = 0, ey = 0, unit = 1, lines = LINES, wide = true;
    let grid = new Float32Array(0);

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CW) + 1; rows = Math.ceil(h / CH) + 1;
      grid = new Float32Array(cols * rows);
      wide = w > h;
      // Wide screens: a spiral eye right of centre. Phones: curving streams that fan out from
      // just past the bottom right corner toward the top, the top left and the left.
      ex = wide ? w * 0.66 : w * 1.04; ey = wide ? h * 0.5 : h * 1.02;
      unit = wide ? Math.min(w, h) * 0.55 : h * 0.62;
      lines = wide ? LINES : 9;
    };

    // Field value at a pixel: logarithmic spiral arms around the eye (the swirl), roughened by
    // twisted, warped noise (the liquid), so the isolines wind inward but never look machined.
    const field = (px: number, py: number, t: number) => {
      const dx = (px - ex) / unit, dy = (py - ey) / unit;
      if (!wide) {
        // Streams: the angle around the corner (0 = left, 1 = straight up) bent by noise and a
        // slow wave along each stream, so they curve as they travel up and to the left.
        const r = Math.hypot(dx, dy);
        const a = Math.atan2(-dy, -dx) / (Math.PI / 2);
        const bend = 0.09 * Math.sin(r * 3.2 - t * 4 + a * 2) + 0.18 * (fbm(dx * 1.4 + t, dy * 1.4 - t, 3) - 0.5);
        return a + bend;
      }
      const r = Math.hypot(dx, dy) + 0.02;
      const th = Math.atan2(dy, dx);
      const spiral = 0.5 + 0.5 * Math.sin(2 * th + 4.2 * Math.log(r) - t * 3);
      const ang = th + 3.5 * Math.exp(-r * 1.2) + t * 0.6;
      const x = Math.cos(ang) * r * 1.1, y = Math.sin(ang) * r * 1.1;
      const qx = fbm(x + t, y, 2), qy = fbm(x + 5.2, y + 1.3 - t, 2);
      const liquid = fbm(x + 1.6 * qx + 1.7, y + 1.6 * qy + 9.2, 3);
      return 0.55 * spiral + 0.45 * liquid;
    };

    const draw = (time: number) => {
      const t = time * SPEED;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) grid[j * cols + i] = field(i * CW, j * CH, t);

      ctx.clearRect(0, 0, w, h);
      ctx.font = font;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const f = grid[j * cols + i];
          const gx = (grid[j * cols + i + 1] - f) / CW;
          const gy = (grid[(j + 1) * cols + i] - f) / CH;
          const g = Math.hypot(gx, gy) + 1e-6;
          const v = f * lines;
          const level = Math.round(v);
          // Distance (px) from this cell to the nearest isoline.
          const dist = Math.abs(v - level) / (lines * g);
          if (dist > CW * 0.7) continue;
          // The line runs across the gradient; pick the character for that direction.
          let a = Math.atan2(gy * CH / CW, gx) + Math.PI / 2;
          a = ((a % Math.PI) + Math.PI) % Math.PI;
          const ch = a < Math.PI / 8 || a >= 7 * Math.PI / 8 ? '-' : a < 3 * Math.PI / 8 ? '\\' : a < 5 * Math.PI / 8 ? '|' : '/';
          const major = level % MAJOR === 0;
          // Lines fade toward the screen edges and brighten a little near the eye.
          const cx = i * CW, cy = j * CH;
          const er = Math.hypot((cx - ex) / unit, (cy - ey) / unit);
          const fade = Math.max(0, 1 - er * (wide ? 0.55 : 0.4));
          const close = 1 - dist / (CW * 0.7);
          ctx.globalAlpha = (major ? 0.42 : 0.2) * (0.4 + 0.6 * close) * (0.35 + 0.65 * fade);
          ctx.fillStyle = major ? amber : ink;
          ctx.fillText(ch, cx + CW / 2, cy + CH / 2);
        }
      }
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
