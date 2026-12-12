import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Small motion effects, all in the terminal's own vocabulary (styles in src/styles/fx.css):
 *   CountUp        figures count up from zero when they first show
 *   Scramble       text resolves out of the background's glyphs, left to right
 *   useProximity   index rows brighten by their distance from the pointer (desktop)
 *   usePhoneFx     dithered scroll edges and section reveals (phone)
 * Every one of them shows its final state straight away under prefers-reduced-motion.
 */

/** The glyphs the background current is drawn with. */
const GLYPHS = '-|/\\.:+*';

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** The boot screen still covers the page (it keeps these class names; .is-leaving is its way out). */
const booting = () => !!document.querySelector('.d-boot:not(.is-leaving), .loading-screen:not(.is-leaving)');

/* ------------------------------------------------------------------ count up */

interface Countable { prefix: string; target: number; decimals: number; group: boolean; suffix: string }

/** "$1,750+" -> $ / 1750 / +.  Anything that isn't a plain figure ("JWT", "Top 6", "8x22B", "2nd") is left alone. */
function parseFigure(value: string): Countable | null {
  const m = /^([$<~]?)(\d[\d,]*)(?:\.(\d+))?( ?(?:\+|%|x|[KMB]\+?|FPS|Hz|s))?$/.exec(value);
  if (!m) return null;
  const target = Number(`${m[2].replace(/,/g, '')}${m[3] ? `.${m[3]}` : ''}`);
  // Nothing to count on the way from 0 to 1.
  if (!Number.isFinite(target) || (target <= 1 && !m[3])) return null;
  return { prefix: m[1], target, decimals: m[3]?.length ?? 0, group: m[2].includes(','), suffix: m[4] ?? '' };
}

function formatFigure(c: Countable, v: number): string {
  const fixed = v.toFixed(c.decimals);
  const [int, frac] = fixed.split('.');
  const whole = c.group ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : int;
  return `${c.prefix}${whole}${frac ? `.${frac}` : ''}${c.suffix}`;
}

/**
 * A figure that counts up from zero the first time it is on screen (about 0.9 s, ease-out).
 * The final value stays in the page, unseen, to hold the width, so nothing around it moves.
 */
export function CountUp({ value, duration = 900 }: { value: string; duration?: number }) {
  const live = useRef<HTMLSpanElement>(null);
  const fig = parseFigure(value);
  const animate = !!fig && !reduced();

  useLayoutEffect(() => {
    const el = live.current;
    const c = parseFigure(value);
    if (!el || !c || reduced()) return;
    el.textContent = formatFigure(c, 0);
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      // Not behind the boot screen.
      if (!start && booting()) { raf = requestAnimationFrame(tick); return; }
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      el.textContent = t >= 1 ? value : formatFigure(c, c.target * easeOut(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    if (typeof IntersectionObserver === 'undefined') { el.textContent = value; return; }
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, duration]);

  if (!animate) return <>{value}</>;
  return (
    <span className="fx-count">
      <span className="fx-count__final">{value}</span>
      <span className="fx-count__live" ref={live} aria-hidden />
    </span>
  );
}

/* ------------------------------------------------------------------ scramble */

interface ScrambleProps {
  /** The text; "\n" breaks the line. */
  text: string;
  /** How long the whole line takes to resolve, in ms. */
  duration?: number;
  /** Play when the text first mounts (default) or only when it changes afterwards. */
  initial?: boolean;
  /** sessionStorage key: play once per visit, then never again until the tab closes. */
  once?: string;
  /** Wait for the boot screen to go before playing (default). The boot screen's own text doesn't. */
  hold?: boolean;
}

const played = (key: string) => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } };
const markPlayed = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* storage blocked */ } };

/**
 * Text that resolves out of scrambled glyphs, left to right. Each letter keeps its own
 * cell the whole time (the glyph is drawn over it), so the layout never shifts and the
 * real text is always what is in the page.
 */
export function Scramble({ text, duration = 600, initial = true, once, hold = true }: ScrambleProps) {
  const root = useRef<HTMLSpanElement>(null);
  const mounted = useRef(false);

  useLayoutEffect(() => {
    const el = root.current;
    const first = !mounted.current;
    mounted.current = true;
    if (!el || reduced() || (first && !initial) || (once && played(once))) return;
    const cells = Array.from(el.querySelectorAll<HTMLElement>('.fx-ch'));
    const n = cells.length;
    if (!n) return;
    const pick = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    cells.forEach((c) => c.setAttribute('data-g', pick()));
    let raf = 0;
    let start = 0;
    let lastTick = -1;
    let done = 0;
    const frame = (now: number) => {
      // Hold the scramble while the boot screen still covers the page.
      if (!start && !(hold && booting())) start = now;
      const p = start ? Math.min(1, (now - start) / duration) : 0;
      const upTo = p >= 1 ? n : Math.floor(p * (n + 1));
      for (; done < upTo; done++) cells[done].removeAttribute('data-g');
      const tick = Math.floor(now / 45);
      if (tick !== lastTick) {
        lastTick = tick;
        for (let i = done; i < n; i++) cells[i].setAttribute('data-g', pick());
      }
      if (done < n) raf = requestAnimationFrame(frame);
      else if (once) markPlayed(once);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); cells.forEach((c) => c.removeAttribute('data-g')); };
  }, [text, duration, initial, once, hold]);

  return (
    <span className="fx-scr" ref={root}>
      {text.split('\n').map((line, li) => (
        <span key={li}>
          {li > 0 && <br />}
          {line.split(' ').map((word, wi) => (
            <span key={wi}>
              {wi > 0 && ' '}
              <span className="fx-w">
                {[...word].map((ch, ci) => <span key={ci} className="fx-ch">{ch}</span>)}
              </span>
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/* ----------------------------------------------------------------- proximity */

/**
 * Rows of an index list brighten by how close the pointer is, not only the one it is on.
 * Sets --prox (0 to 1) on every `selector` row under the returned ref; the CSS does the rest.
 */
export function useProximity<T extends HTMLElement>(selector = '.w-index__row'): RefObject<T> {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!finePointer()) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    let lit = false;
    const apply = () => {
      raf = 0;
      const root = ref.current;
      if (!root) return;
      let any = false;
      root.querySelectorAll<HTMLElement>(selector).forEach((row) => {
        const r = row.getBoundingClientRect();
        const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
        const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
        // The reach is about three rows, whatever the stage is scaled to.
        const reach = Math.max(1, r.height) * 3;
        const p = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
        const v = (p * p * (3 - 2 * p)).toFixed(2);
        if (p > 0) any = true;
        if (row.style.getPropertyValue('--prox') !== v) row.style.setProperty('--prox', v);
      });
      lit = any;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      const root = ref.current;
      if (!root) return;
      // Far from the list with nothing lit: nothing to update.
      if (!lit) {
        const r = root.getBoundingClientRect();
        if (x < r.left - 200 || x > r.right + 200 || y < r.top - 200 || y > r.bottom + 200) return;
      }
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const off = () => { x = -9999; y = -9999; if (!raf) raf = requestAnimationFrame(apply); };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', off);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', off);
      cancelAnimationFrame(raf);
    };
  }, [selector]);
  return ref;
}

/* --------------------------------------------------------------------- phone */

/** Height of the dithered band at the top and bottom of the scrolling page (matches fx.css). */
const EDGE = 40;
/** Blocks of a long page that ease in as they scroll into view. */
const SECTIONS = '.m-body > *:not([hidden])';

/**
 * Phone page effects, driven from the one scroller (.m-screen):
 *  - the page dissolves into a dither at the top and bottom edges instead of a hard cut
 *    (--fx-t / --fx-b are how much of each band is showing; under a pinned picker bar the
 *    dither hangs from the bar instead),
 *  - each block of a long page wipes in once as it scrolls into view.
 * Nothing here touches layout or taps: it only sets attributes and custom properties.
 */
export function usePhoneFx(scroller: RefObject<HTMLElement>) {
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const still = reduced();
    let raf = 0;

    const edges = () => {
      raf = 0;
      const room = root.scrollHeight - root.clientHeight;
      let t = Math.min(EDGE, Math.max(0, root.scrollTop));
      const bar = root.querySelector<HTMLElement>('.m-fixed');
      if (bar) {
        // The picker bar pins to the top: the band gives way to it, and the bar grows the dither.
        const top = bar.getBoundingClientRect().top - root.getBoundingClientRect().top;
        t = Math.max(0, Math.min(t, top));
        bar.toggleAttribute('data-fx-stuck', top <= 0.5 && root.scrollTop > 0);
      }
      const b = Math.min(EDGE, Math.max(0, room - root.scrollTop));
      root.style.setProperty('--fx-t', `${t.toFixed(1)}px`);
      root.style.setProperty('--fx-b', `${b.toFixed(1)}px`);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(edges); };

    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    };
    const onSight = (entries: IntersectionObserverEntry[]) => {
      // Nothing plays behind the boot screen: look again once it has gone.
      if (booting()) { later(() => onSight(entries), 150); return; }
      let k = 0;
      entries.forEach((e) => {
        const el = e.target as HTMLElement;
        if (!e.isIntersecting) return;
        io?.unobserve(el);
        // Blocks arriving together follow one another down the page.
        el.style.setProperty('--fx-d', `${Math.min(k++, 6) * 45}ms`);
        el.setAttribute('data-fx-sec', 'in');
      });
    };
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(onSight, { root, threshold: [0, 0.5], rootMargin: '0px 0px -5% 0px' });

    const scan = () => {
      if (io) {
        if (!still) {
          root.querySelectorAll<HTMLElement>(SECTIONS).forEach((el) => {
            if (el.hasAttribute('data-fx-sec')) return;
            el.setAttribute('data-fx-sec', 'wait');
            io.observe(el);
          });
        }
      }
      // The page inside the scroller is replaced on every navigation: keep watching its height.
      const page = root.firstElementChild;
      if (page && page !== watched) { watched = page; ro?.observe(page); }
      queue();
    };

    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(queue);
    ro?.observe(root);
    let watched: Element | null = null;
    // Runs before the browser paints, so a new block never shows for a frame before it hides.
    const mo = new MutationObserver(scan);
    mo.observe(root, { childList: true, subtree: true });
    scan();
    edges();
    root.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);

    return () => {
      mo.disconnect();
      io?.disconnect();
      ro?.disconnect();
      root.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      root.querySelectorAll('[data-fx-sec]').forEach((el) => el.removeAttribute('data-fx-sec'));
    };
  }, [scroller]);
}
