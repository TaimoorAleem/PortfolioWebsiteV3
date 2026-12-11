import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Small motion effects, all in the terminal's own vocabulary (styles in src/styles/fx.css):
 *   CountUp        figures count up from zero when they first show
 *   Scramble       text resolves out of the background's glyphs, left to right
 *   TargetCursor   corner brackets that snap around whatever the pointer is over (desktop)
 *   useProximity   index rows brighten by their distance from the pointer (desktop)
 *   useMagnet      the sphere logo leans a few pixels towards a nearby pointer (desktop)
 *   usePhoneFx     dithered scroll edges, section reveals and photo reveals (phone)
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
}

const played = (key: string) => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } };
const markPlayed = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* storage blocked */ } };

/**
 * Text that resolves out of scrambled glyphs, left to right. Each letter keeps its own
 * cell the whole time (the glyph is drawn over it), so the layout never shifts and the
 * real text is always what is in the page.
 */
export function Scramble({ text, duration = 600, initial = true, once }: ScrambleProps) {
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
      if (!start && !booting()) start = now;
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
  }, [text, duration, initial, once]);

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

/* ------------------------------------------------------------- target cursor */

/** What the brackets lock on to. */
const TARGETS = 'a[href], button, [role="button"], [role="tab"], label.settings-row, .m-picker__current, .d-award';
const TARGET_PAD = 5;

/**
 * Desktop only: four thin amber corner brackets that snap around the link, button or row
 * under the pointer and glide from one target to the next. Away from anything clickable
 * they fade out and the normal cursor is all there is. The layer never takes a click, and
 * it measures in window pixels, so the scaled stage needs no special care.
 */
export function TargetCursor() {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !finePointer()) return;
    let target: Element | null = null;
    let raf = 0;
    let last = '';
    let x = -1;
    let y = -1;
    let frames = 0;

    const place = (snap: boolean) => {
      if (!target) return;
      const r = target.getBoundingClientRect();
      const key = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
      if (key === last) return;
      last = key;
      if (snap) el.style.transition = 'opacity 140ms ease';
      el.style.left = `${r.left - TARGET_PAD}px`;
      el.style.top = `${r.top - TARGET_PAD}px`;
      el.style.width = `${r.width + TARGET_PAD * 2}px`;
      el.style.height = `${r.height + TARGET_PAD * 2}px`;
      if (snap) { void el.offsetWidth; el.style.transition = ''; }
    };

    const find = (at: Element | null): Element | null => {
      const hit = at?.closest(TARGETS) ?? null;
      if (!hit || hit.matches(':disabled, [aria-disabled="true"], .is-disabled')) return null;
      const r = hit.getBoundingClientRect();
      // Nothing as big as the page itself.
      if (r.width < 2 || r.height < 2 || (r.width > window.innerWidth * 0.8 && r.height > window.innerHeight * 0.6)) return null;
      return hit;
    };

    const loop = () => {
      raf = 0;
      if (!target) return;
      // The page can change under a still pointer (keyboard, transitions): look again now and then.
      if (!target.isConnected || ++frames % 8 === 0) {
        const next = x < 0 ? null : find(document.elementFromPoint(x, y));
        if (next !== target) { lock(next); return; }
      }
      // A target that moves or grows (an opening row, the magnet sphere) is followed rigidly.
      place(true);
      raf = requestAnimationFrame(loop);
    };

    const lock = (next: Element | null) => {
      const from = target;
      target = next;
      if (!next) {
        el.removeAttribute('data-on');
        last = '';
        return;
      }
      last = '';
      place(!from);
      el.setAttribute('data-on', '');
      if (!raf) raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') { x = -1; if (target) lock(null); return; }
      x = e.clientX; y = e.clientY;
      const next = find(e.target instanceof Element ? e.target : null);
      if (next !== target) lock(next);
    };
    const off = () => { x = -1; if (target) lock(null); };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', off);
    window.addEventListener('blur', off);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onMove);
      document.documentElement.removeEventListener('pointerleave', off);
      window.removeEventListener('blur', off);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="fx-target" ref={box} aria-hidden>
      <i /><i /><i /><i />
    </div>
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

/* -------------------------------------------------------------------- magnet */

/**
 * The element matching `selector` under `host` leans towards the pointer, by at most `pull`
 * pixels, while the pointer is within `reach` pixels of it, and springs back when it leaves.
 * It is moved with a transform on the element itself (the background current reads the
 * element's box and follows it).
 */
export function useMagnet(host: RefObject<HTMLElement>, selector: string, pull = 6, reach = 140) {
  useEffect(() => {
    if (!finePointer() || reduced()) return;
    let raf = 0;
    let px = 0, py = 0;        // where it is, in its own (unscaled) pixels
    let vx = 0, vy = 0;
    let tx = 0, ty = 0;        // where it wants to be
    let prev = 0;
    const el = () => host.current?.querySelector<HTMLElement>(selector) ?? null;

    const step = (now: number) => {
      raf = 0;
      const node = el();
      if (!node) return;
      const dt = Math.min(0.032, prev ? (now - prev) / 1000 : 0.016);
      prev = now;
      // A soft, slightly underdamped spring.
      vx += ((tx - px) * 170 - vx * 16) * dt;
      vy += ((ty - py) * 170 - vy * 16) * dt;
      px += vx * dt;
      py += vy * dt;
      const rest = Math.abs(tx - px) < 0.02 && Math.abs(ty - py) < 0.02 && Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5;
      if (rest) { px = tx; py = ty; vx = 0; vy = 0; prev = 0; }
      node.style.transform = px || py ? `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0)` : '';
      if (!rest) raf = requestAnimationFrame(step);
    };
    const aim = (x: number, y: number) => {
      tx = x; ty = y;
      if (!raf && (tx !== px || ty !== py)) raf = requestAnimationFrame(step);
    };
    const onMove = (e: PointerEvent) => {
      const node = el();
      if (!node || e.pointerType !== 'mouse') return;
      const r = node.getBoundingClientRect();
      const scale = node.offsetWidth ? r.width / node.offsetWidth : 1;
      // Its resting centre: where it is now, less the offset it currently carries.
      const dx = (e.clientX - (r.left + r.width / 2)) / scale + px;
      const dy = (e.clientY - (r.top + r.height / 2)) / scale + py;
      const d = Math.hypot(dx, dy);
      if (d >= reach || d < 0.001) { aim(0, 0); return; }
      // Full pull through the middle of the field, easing to nothing at its rim and at the centre.
      const rim = Math.min(1, (reach - d) / (reach * 0.4));
      const k = pull * Math.min(1, d / 28) * rim * rim * (3 - 2 * rim);
      aim((dx / d) * k, (dy / d) * k);
    };
    const off = () => aim(0, 0);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', off);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', off);
      cancelAnimationFrame(raf);
      const node = el();
      if (node) node.style.transform = '';
    };
  }, [host, selector, pull, reach]);
}

/* --------------------------------------------------------------------- phone */

/** Height of the dithered band at the top and bottom of the scrolling page (matches fx.css). */
const EDGE = 40;
/** Blocks of a long page that ease in as they scroll into view. */
const SECTIONS = '.m-body > *:not([hidden])';
/** Photos that sit as a halftone until they are looked at (the same list as in fx.css). */
const PHOTOS = '.gallery__thumb img, .news-row__media img, .m-award__img img, .ss__slide img, .ss__fit img';

/**
 * Phone page effects, driven from the one scroller (.m-screen):
 *  - the page dissolves into a dither at the top and bottom edges instead of a hard cut
 *    (--fx-t / --fx-b are how much of each band is showing; under a pinned picker bar the
 *    dither hangs from the bar instead),
 *  - each block of a long page wipes in once as it scrolls into view,
 *  - halftoned photos turn full colour while they are in view.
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
    const seen = new WeakSet<Element>();
    const onSight = (entries: IntersectionObserverEntry[]) => {
      // Nothing plays behind the boot screen: look again once it has gone.
      if (booting()) { later(() => onSight(entries), 150); return; }
      let k = 0;
      entries.forEach((e) => {
        const el = e.target as HTMLElement;
        if (el.tagName === 'IMG') {
          if (e.isIntersecting && e.intersectionRatio >= 0.5) later(() => el.setAttribute('data-fx-lit', ''), still ? 0 : 160);
          else if (!e.isIntersecting) el.removeAttribute('data-fx-lit');
          return;
        }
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
        root.querySelectorAll<HTMLElement>(PHOTOS).forEach((el) => {
          if (seen.has(el) || el.closest('.ss-overlay')) return;
          seen.add(el);
          io.observe(el);
        });
      } else {
        root.querySelectorAll<HTMLElement>(PHOTOS).forEach((el) => el.setAttribute('data-fx-lit', ''));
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
