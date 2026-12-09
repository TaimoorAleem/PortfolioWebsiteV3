import { useEffect, useRef } from 'react';

/** Characters the rain draws: printable ASCII only, like the rest of the theme. */
const GLYPHS = '01<>/\\|-+=*#:.[]{}()$%&?';
const CELL = 16;      // px between columns and rows
const FPS = 12;       // slow on purpose: it's ambience, not motion to follow

interface Drop { col: number; y: number; speed: number; len: number; seed: number }

const css = (el: Element, name: string, fallback: string) =>
  getComputedStyle(el).getPropertyValue(name).trim() || fallback;

/**
 * Terminal-style animated backdrop: sparse columns of ASCII characters drifting down,
 * fading out behind them. Dim on purpose so it never competes with the text.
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
    const font = `${CELL - 3}px ${css(canvas, '--f-ui', 'monospace')}`;

    let w = 0, h = 0, cols = 0;
    let drops: Drop[] = [];
    const spawn = (col: number, anywhere: boolean): Drop => ({
      col,
      y: anywhere ? Math.random() * (h / CELL) : -Math.random() * 20,
      speed: 0.15 + Math.random() * 0.35,
      len: 6 + Math.floor(Math.random() * 12),
      seed: Math.floor(Math.random() * 1e6),
    });

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL);
      // About one column in six carries a drop.
      drops = Array.from({ length: Math.max(1, Math.round(cols / 6)) }, () => spawn(Math.floor(Math.random() * cols), true));
    };

    const glyph = (seed: number, row: number) => GLYPHS[(seed + row * 7919) % GLYPHS.length];

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.font = font;
      ctx.textBaseline = 'top';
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
      ctx.globalAlpha = 1;
    };

    const step = () => {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y += d.speed;
        if ((d.y - d.len) * CELL > h) drops[i] = spawn(Math.floor(Math.random() * cols), false);
      }
      draw();
    };

    resize();
    draw();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);
    if (reduce) return () => ro.disconnect();

    const timer = window.setInterval(() => { if (!document.hidden) step(); }, 1000 / FPS);
    return () => { window.clearInterval(timer); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="ascii-bg" aria-hidden />;
}
