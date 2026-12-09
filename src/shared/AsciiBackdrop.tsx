import { useEffect, useRef } from 'react';

/** Characters the rain draws: printable ASCII only, like the rest of the theme. */
const GLYPHS = '01<>/\\|-+=*#:.[]{}()$%&?';
/** Characters some swirl particles draw; the rest are soft dots. */
const SWIRL_GLYPHS = '.:+*o';
const CELL = 16;        // px between rain columns and rows
const RAIN_FPS = 12;    // the rain ticks slowly, like a terminal
const SWIRL_FPS = 30;   // the swirl moves smoothly
const ARMS = 3;

interface Drop { col: number; y: number; speed: number; len: number; seed: number }
interface Mote { arm: number; t: number; speed: number; jitter: number; glyph: string | null; size: number }

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

/** "#ffb000" -> [255, 176, 0]. */
const rgb = (hex: string): [number, number, number] => {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 176, 0];
};

/**
 * Animated backdrop, dim on purpose so it never competes with the text:
 *  - sparse columns of ASCII characters drifting down, fading behind them;
 *  - a slow vortex: particles on spiral arms around an off-centre point, turning faster near
 *    the middle, tinted from amber at the core to cyan at the rim.
 * Pauses when the tab is hidden; holds a still frame for reduced-motion users.
 */
export function AsciiBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const ink = css(canvas, '--a-ink-dim', '#9aab97');
    const amber = css(canvas, '--a-amber', '#ffb000');
    const warm = rgb(amber.startsWith('#') ? amber : '#ffb000');
    const coolHex = css(canvas, '--a-cyan', '#5ad1e6');
    const cool = rgb(coolHex.startsWith('#') ? coolHex : '#5ad1e6');
    const font = `${CELL - 3}px ${css(canvas, '--f-ui', 'monospace')}`;

    let w = 0, h = 0, cols = 0;
    let drops: Drop[] = [];
    let motes: Mote[] = [];
    let cx = 0, cy = 0, rMax = 0;
    let spin = 0;

    const spawnDrop = (col: number, anywhere: boolean): Drop => ({
      col,
      y: anywhere ? Math.random() * (h / CELL) : -Math.random() * 20,
      speed: 0.15 + Math.random() * 0.35,
      len: 6 + Math.floor(Math.random() * 12),
      seed: Math.floor(Math.random() * 1e6),
    });
    // t runs 0 (centre) to 1 (rim); new motes start near the rim and drift inward.
    const spawnMote = (anywhere: boolean): Mote => ({
      arm: Math.floor(Math.random() * ARMS),
      t: anywhere ? Math.sqrt(Math.random()) : 0.85 + Math.random() * 0.15,
      speed: 0.0006 + Math.random() * 0.0012,
      jitter: (Math.random() - 0.5) * 0.6,
      glyph: Math.random() < 0.22 ? SWIRL_GLYPHS[Math.floor(Math.random() * SWIRL_GLYPHS.length)] : null,
      size: 1.2 + Math.random() * 1.6,
    });

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL);
      drops = Array.from({ length: Math.max(1, Math.round(cols / 6)) }, () => spawnDrop(Math.floor(Math.random() * cols), true));
      // The eye sits right of centre on wide screens, centred on phones.
      const wide = w > h;
      cx = w * (wide ? 0.64 : 0.5);
      cy = h * (wide ? 0.52 : 0.45);
      rMax = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) * 0.8;
      const count = Math.round(Math.min(1100, (w * h) / 1400));
      motes = Array.from({ length: count }, () => spawnMote(true));
    };

    const glyph = (seed: number, row: number) => GLYPHS[(seed + row * 7919) % GLYPHS.length];

    const drawSwirl = () => {
      ctx.font = font;
      for (const m of motes) {
        const r = m.t * rMax;
        // Log-spiral arm: angle grows as the radius shrinks, so arms wind tighter at the core.
        const a = spin * (1.6 - m.t) + (m.arm / ARMS) * Math.PI * 2 + Math.log(1 + m.t * 8) * 2.4 + m.jitter * (0.3 + m.t);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r * 0.82;
        if (x < -10 || y < -10 || x > w + 10 || y > h + 10) continue;
        const k = Math.min(1, m.t * 1.4);
        const cr = Math.round(warm[0] + (cool[0] - warm[0]) * k);
        const cg = Math.round(warm[1] + (cool[1] - warm[1]) * k);
        const cb = Math.round(warm[2] + (cool[2] - warm[2]) * k);
        // Brightest a little way out from the eye, fading to nothing at the rim.
        const alpha = 0.5 * Math.sin(Math.min(1, m.t * 1.25) * Math.PI) + 0.05;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
        if (m.glyph) ctx.fillText(m.glyph, x, y);
        else ctx.fillRect(x, y, m.size, m.size);
      }
    };

    const drawRain = () => {
      ctx.font = font;
      for (const d of drops) {
        const head = Math.floor(d.y);
        for (let k = 0; k < d.len; k++) {
          const row = head - k;
          if (row < 0 || row * CELL > h) continue;
          const isHead = k === 0;
          ctx.globalAlpha = isHead ? 0.32 : 0.2 * (1 - k / d.len);
          ctx.fillStyle = isHead && d.seed % 9 === 0 ? amber : ink;
          ctx.fillText(glyph(d.seed, row), d.col * CELL + 3, row * CELL);
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.textBaseline = 'top';
      drawSwirl();
      drawRain();
      ctx.globalAlpha = 1;
    };

    const stepRain = () => {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y += d.speed;
        if ((d.y - d.len) * CELL > h) drops[i] = spawnDrop(Math.floor(Math.random() * cols), false);
      }
    };
    const stepSwirl = () => {
      spin += 0.0045;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.t -= m.speed;
        if (m.t < 0.04) motes[i] = spawnMote(false);
      }
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);
    if (reduce) return () => ro.disconnect();

    let raf = 0, lastSwirl = 0, lastRain = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      let dirty = false;
      if (now - lastSwirl >= 1000 / SWIRL_FPS) { lastSwirl = now; stepSwirl(); dirty = true; }
      if (now - lastRain >= 1000 / RAIN_FPS) { lastRain = now; stepRain(); dirty = true; }
      if (dirty) draw();
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="ascii-bg" aria-hidden />;
}
