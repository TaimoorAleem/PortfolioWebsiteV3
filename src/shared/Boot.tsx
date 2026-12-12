import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { AWARDS, LEADERSHIP, PROJECTS } from '../data';
import { Scramble } from './fx';
import { restSphere } from './SphereViz';

/**
 * The boot screen, shown once per session, and the way in.
 *
 * A short log comes in a line every half second, each resolving out of scrambled glyphs (the same
 * effect as the page titles), built from the site's real numbers:
 *   > mounting projects ........ 8
 *   > loading honours .......... 10
 *   > syncing events ........... 21
 *   > calibrating current ...... ok
 * around it, ASCII glyphs float across the screen. It stays until the visitor clicks (or taps,
 * or presses a key): the screen clears onto the home page and the glyphs build the sphere in
 * the page's top-right corner. The page's own sphere (SphereViz.tsx) is hidden until then. Each
 * glyph flies to one cell of the sphere's glyph grid, shrinking to its size, taking its colour
 * and turning into its character as it lands; there is a glyph for every cell (the floating
 * ones, and more that come in from all over the screen and past its edges). The far rim lands
 * first and the highlight last. Landed cells are drawn on a canvas laid exactly over the real
 * one, in the same way, so when the last one lands the real sphere takes over unseen. It
 * doesn't start the music; that stays the visitor's choice (the player, or their next click on
 * the page).
 */

const LINE_MS = 500;           // a log line every half second
const FIRST_MS = 350;          // the first line, just after the screen appears
const FLIGHT_MS = 620;         // a glyph's flight to its cell
const STAGGER_MS = 680;        // the last glyph sets off this long after the first
const GLYPHS = '-|/\\.:+*';
const MORPH = '.:-=+*#%@';     // what a glyph flickers through as it turns into its cell
const HIDE = 'booting';        // on <html> while the page's own sphere is hidden (boot.css)
const pad = (label: string, width = 30) => `${label} ${'.'.repeat(Math.max(3, width - label.length))} `;

/** Cheap stable random in [0, 1) from an integer. */
const rnd = (n: number) => {
  const v = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return v - Math.floor(v);
};

/** r, g, b of a CSS colour as the browser reports it ('rgb(..)', 'color(srgb ..)') or as '#rrggbb'. */
const rgbOf = (colour: string, otherwise: number[]) => {
  if (colour.startsWith('#') && colour.length === 7) { const v = parseInt(colour.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; }
  const nums = (colour.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number);
  if (nums.length < 3) return otherwise;
  const scale = colour.startsWith('color(') ? 255 : 1;
  return nums.slice(0, 3).map((v) => Math.round(v * scale));
};

export function Boot({ onDone, phone = false }: { onDone: () => void; phone?: boolean }) {
  const lines = useMemo(() => {
    const events = LEADERSHIP.reduce((n, c) => n + (c.events?.length ?? 0), 0);
    return [
      ['mounting projects', String(PROJECTS.length)],
      ['loading honours', String(AWARDS.length)],
      ['syncing events', String(events)],
      ['calibrating current', 'ok'],
    ] as const;
  }, []);

  // Floating glyphs: a few dozen, spread over the screen but kept off the middle.
  const scatter = useMemo(() => {
    const n = phone ? 30 : 56;
    return Array.from({ length: n }, (_, i) => {
      let x = rnd(i + 1), y = rnd(i + 101);
      if (Math.abs(x - 0.5) < 0.22 && Math.abs(y - 0.5) < 0.2) x = x < 0.5 ? x - 0.24 : x + 0.24;
      return {
        x: Math.min(0.97, Math.max(0.03, x)), y: Math.min(0.96, Math.max(0.04, y)),
        ch: GLYPHS[Math.floor(rnd(i + 201) * GLYPHS.length)],
        size: 11 + Math.round(rnd(i + 301) * 7),
        fade: 0.25 + rnd(i + 401) * 0.45,
      };
    });
  }, [phone]);

  const [shown, setShown] = useState(0);        // log lines on screen
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);
  const field = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);   // the flying glyphs are drawn here, over everything
  const stop = useRef<() => void>(() => {});     // ends the construction, wherever it has got to
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // The page's own sphere stays hidden until it has been built.
  useLayoutEffect(() => {
    document.documentElement.classList.add(HIDE);
    return () => { stop.current(); document.documentElement.classList.remove(HIDE); };
  }, []);

  // Enter: every glyph flies to its own cell of the page's sphere and becomes it, then hand over.
  const enter = () => {
    if (done.current) return;
    done.current = true;
    const W = window.innerWidth, H = window.innerHeight;
    const rest = restSphere();
    const box = Array.from(document.querySelectorAll<HTMLElement>('.vortex-sphere')).find((b) => b.getBoundingClientRect().width > 1) ?? null;
    const real = box?.querySelector('canvas') ?? null;
    const paper = sky.current, pen = paper?.getContext('2d') ?? null;
    const finish = () => {
      stop.current();
      document.documentElement.classList.remove(HIDE);
      onDoneRef.current();
    };
    if (!paper || !pen) { finish(); return; }
    const family = getComputedStyle(real ?? paper).getPropertyValue('--f-ui').trim() || 'monospace';

    // The canvas the sphere is built on: laid exactly over the real one, and drawn the same way.
    let twin: HTMLCanvasElement | null = null, ink: CanvasRenderingContext2D | null = null;
    if (box && real && real.width > 1) {
      twin = document.createElement('canvas');
      twin.className = 'boot-build';
      twin.width = real.width; twin.height = real.height;
      ink = twin.getContext('2d');
      box.appendChild(twin);
    }

    // The sky: the whole window, drawn as finely as the sphere is.
    const dpr = Math.max(2, Math.min(window.devicePixelRatio || 1, 3));
    paper.width = Math.round(W * dpr); paper.height = Math.round(H * dpr);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';

    // Where the sphere is on screen now: its middle, and screen px per px of its 56 px design.
    const where = () => {
      const r = box?.getBoundingClientRect();
      return r && r.width > 1
        ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width / rest.box }
        : { x: W - 50, y: 50, s: 48 / rest.box };
    };

    // The cells in the order they land: the far rim first, the highlight (the '@' cells) last.
    const bright = rest.cells.filter((c) => c.ch === '@');
    const hx = bright.reduce((a, c) => a + c.x, 0) / Math.max(1, bright.length);
    const hy = bright.reduce((a, c) => a + c.y, 0) / Math.max(1, bright.length);
    const order = rest.cells
      .map((cell, i) => ({ cell, far: 0.55 * Math.hypot(cell.x, cell.y) / rest.radius + 0.45 * Math.hypot(cell.x - hx, cell.y - hy) / (2 * rest.radius) + 0.1 * rnd(i + 811) }))
      .sort((a, b) => b.far - a.far);

    // The glyphs that fly: the floating ones from where they are at this moment, and as many
    // more as the sphere has cells, from all over the screen and past its edges.
    const one = field.current?.querySelector('.boot__glyph');
    const muted = rgbOf(one ? getComputedStyle(one).color : '', [138, 138, 148]);
    const floats = Array.from(field.current?.querySelectorAll<HTMLElement>('.boot__float') ?? []).map((el, i) => {
      const r = el.getBoundingClientRect(), size = r.height || scatter[i].size;
      pen.font = `700 ${size}px ${family}`;
      const m = pen.measureText(scatter[i].ch);
      const up = m.fontBoundingBoxAscent ?? size / 2, down = m.fontBoundingBoxDescent ?? size / 2;
      return {
        x: r.left + r.width / 2, y: r.top + (r.height - (up + down)) / 2 + up, size, ch: scatter[i].ch,
        o: scatter[i].fade * (parseFloat(getComputedStyle(el).opacity) || 1), fresh: false,
      };
    });
    const n = order.length, every = Math.max(1, Math.floor(n / Math.max(1, floats.length)));
    const size0 = floats.length ? floats.reduce((a, g) => a + g.size, 0) / floats.length : 14;
    let used = 0;
    const flock = order.map(({ cell }, i) => {
      // The floating glyphs are dealt evenly through the order, so they and the new ones mix.
      const from = i % every === 0 && used < floats.length
        ? floats[used++]
        : {
          x: (-0.06 + 1.12 * rnd(i + 901)) * W, y: (-0.08 + 1.16 * rnd(i + 1001)) * H,
          size: size0 * (0.75 + 0.5 * rnd(i + 1101)), ch: GLYPHS[Math.floor(rnd(i + 1201) * GLYPHS.length)],
          o: 0.25 + rnd(i + 1301) * 0.45, fresh: true,
        };
      return {
        cell, from, rgb: rgbOf(cell.colour, [200, 200, 210]),
        delay: (i / Math.max(1, n - 1)) * STAGGER_MS, bend: 0.1 + 0.16 * rnd(i + 1401), seed: Math.floor(rnd(i + 1501) * 97),
        landed: false,
      };
    });

    // The same glyphs in the grid's own order, row by row: the order SphereViz draws them in
    // (neighbours' soft edges overlap, so the order shows in the pixels).
    const grid = flock.slice().sort((a, b) => a.cell.row - b.cell.row || a.cell.col - b.cell.col);

    // The sphere so far, drawn as SphereViz draws the still one: the glow, then the landed glyphs.
    const build = (share: number) => {
      if (!twin || !ink || !box) return;
      const side = box.offsetWidth, size = side * rest.reach, u = side / rest.box, mid = size / 2, R = rest.radius * u;
      ink.setTransform(twin.width / size, 0, 0, twin.width / size, 0, 0);
      ink.clearRect(0, 0, size, size);
      const h = rest.halo, tone = h.rgb.join(','), a = h.alpha * share;
      const g = ink.createRadialGradient(mid, mid, R * h.from, mid, mid, Math.min(R * h.to, mid));
      g.addColorStop(0, `rgba(${tone},${a.toFixed(3)})`);
      g.addColorStop(h.knee, `rgba(${tone},${(a * h.kneeAlpha).toFixed(3)})`);
      g.addColorStop(1, `rgba(${tone},0)`);
      ink.fillStyle = g;
      ink.fillRect(0, 0, size, size);
      ink.font = `700 ${rest.font * u}px ${family}`;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      let inked = '';
      for (const p of grid) {
        if (!p.landed) continue;
        if (p.cell.colour !== inked) { inked = p.cell.colour; ink.fillStyle = inked; }
        ink.fillText(p.cell.ch, mid + p.cell.x * u, mid + p.cell.y * u);
      }
    };

    let raf = 0, guard = 0, over = false;
    const t0 = performance.now();
    const frame = () => {
      if (over) return;
      const t = performance.now() - t0, at = where();
      pen.clearRect(0, 0, W, H);
      let landed = 0;
      for (const p of flock) {
        const v = (t - p.delay) / FLIGHT_MS;
        if (v >= 1) { p.landed = true; landed++; continue; }
        const f = p.from;
        if (v <= 0) {
          // Not off yet: a floating glyph waits where it was; a new one hasn't appeared.
          if (!f.fresh) {
            pen.font = `700 ${f.size}px ${family}`;
            pen.globalAlpha = f.o;
            pen.fillStyle = `rgb(${muted.join(',')})`;
            pen.fillText(f.ch, f.x, f.y);
          }
          continue;
        }
        const e = v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
        const tx = at.x + p.cell.x * at.s, ty = at.y + p.cell.y * at.s;
        // A curved way in, every glyph bending the same way round: they wind into the sphere.
        const arc = p.bend * Math.sin(Math.PI * e);
        const x = f.x + (tx - f.x) * e - (ty - f.y) * arc, y = f.y + (ty - f.y) * e + (tx - f.x) * arc;
        const size = f.size + (rest.font * at.s - f.size) * e;
        // It turns into its cell's character on the way: a flicker of sphere glyphs, then the cell's own.
        const ch = v < 0.45 ? f.ch : v > 0.88 ? p.cell.ch : MORPH[(p.seed + Math.floor(t / 55)) % MORPH.length];
        pen.font = `700 ${size}px ${family}`;
        pen.globalAlpha = (f.fresh ? Math.min(1, v * 4) : 1) * (f.o + (1 - f.o) * Math.min(1, e * 1.6));
        pen.fillStyle = `rgb(${muted.map((c, k) => Math.round(c + (p.rgb[k] - c) * e)).join(',')})`;
        pen.fillText(ch, x, y);
      }
      pen.globalAlpha = 1;
      const share = landed / Math.max(1, n);
      build(share * share * (3 - 2 * share));
      if (landed >= n) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    stop.current = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(guard);
      twin?.remove();
    };
    // Should the frames stop coming (the tab is hidden), it still ends.
    guard = window.setTimeout(finish, FLIGHT_MS + STAGGER_MS + 600);
    if (field.current) field.current.style.visibility = 'hidden';
    frame();
    setLeaving(true);
  };
  const enterRef = useRef(enter);
  enterRef.current = enter;

  useEffect(() => {
    const timers = lines.map((_, i) => window.setTimeout(() => setShown(i + 1), FIRST_MS + i * LINE_MS));
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      enterRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('keydown', onKey);
      // Seen once this session, however it ended.
      try { sessionStorage.setItem('ta_booted', '1'); } catch { /* storage blocked */ }
    };
  }, [lines]);

  return (
    <div
      className={`d-boot loading-screen boot${leaving ? ' is-leaving' : ''}${phone ? ' boot--phone' : ''}`}
      onClick={enter}
      role="button"
      tabIndex={-1}
      aria-label="Enter the site"
    >
      <div className="boot__field" ref={field} aria-hidden>
        {scatter.map((g, i) => {
          const style = { '--x': `${g.x * 100}vw`, '--y': `${g.y * 100}vh`, '--o': g.fade, fontSize: g.size } as CSSProperties;
          // The outer span is placed; the inner one floats and twinkles.
          return <span key={i} className="boot__glyph" style={style}><span className="boot__float">{g.ch}</span></span>;
        })}
      </div>
      {createPortal(<canvas className="boot__sky" ref={sky} aria-hidden />, document.body)}
      <div className="boot__center">
        <pre className="boot__log" aria-live="polite">
          {lines.slice(0, shown).map(([label, value]) => (
            <span key={label} className="boot__line">
              <span className="boot__mark">&gt;</span> <Scramble text={pad(label)} duration={420} hold={false} /><span className="boot__value"><Scramble text={value} duration={420} hold={false} /></span>
              {'\n'}
            </span>
          ))}
        </pre>
        <span className={shown >= lines.length ? 'boot__enter is-ready' : 'boot__enter'}>
          [ {phone ? 'TAP' : 'CLICK'} TO ENTER ]
        </span>
      </div>
    </div>
  );
}
