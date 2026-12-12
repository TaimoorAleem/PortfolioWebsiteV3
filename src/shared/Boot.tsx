import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AWARDS, LEADERSHIP, PROJECTS } from '../data';
import { Scramble } from './fx';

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
 * or presses a key): the floating glyphs rush together into the sphere in the page's top-right
 * corner and fill it, and the screen clears onto the home page. It doesn't start the music; that
 * stays the visitor's choice (the player, or their next click on the page).
 */

const LINE_MS = 500;           // a log line every half second
const FIRST_MS = 350;          // the first line, just after the screen appears
const GATHER_MS = 900;         // glyphs flying into the sphere (plus their stagger)
const STAGGER_MS = 260;
const GLYPHS = '-|/\\.:+*';
const pad = (label: string, width = 30) => `${label} ${'.'.repeat(Math.max(3, width - label.length))} `;

/** Cheap stable random in [0, 1) from an integer. */
const rnd = (n: number) => {
  const v = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return v - Math.floor(v);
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
        // Where in the sphere it lands (a point in the unit disc) and when it sets off.
        a: rnd(i + 501) * Math.PI * 2, r: Math.sqrt(rnd(i + 601)) * 0.8,
        delay: Math.round(rnd(i + 701) * STAGGER_MS),
      };
    });
  }, [phone]);

  const [shown, setShown] = useState(0);        // log lines on screen
  const [target, setTarget] = useState<null | { x: number; y: number; r: number }>(null);
  const done = useRef(false);

  // Enter: send every glyph into the page's sphere, then hand over.
  const field = useRef<HTMLDivElement>(null);
  const enter = () => {
    if (done.current) return;
    done.current = true;
    // Targets are measured from the glyph field's own corner and in its own px: on desktop the
    // boot screen sits inside the page's scaled stage, so screen px are divided by that scale.
    const box = document.querySelector('.vortex-sphere')?.getBoundingClientRect();
    const el = field.current;
    const at = el?.getBoundingClientRect() ?? { left: 0, top: 0, width: 1 };
    const k = el && el.offsetWidth > 0 ? at.width / el.offsetWidth : 1;
    if (box && box.width > 1) {
      setTarget({ x: (box.left + box.width / 2 - at.left) / k, y: (box.top + box.height / 2 - at.top) / k, r: box.width / 2 / k });
    } else setTarget({ x: (window.innerWidth - 50 - at.left) / k, y: (50 - at.top) / k, r: 24 / k });
    window.setTimeout(onDone, GATHER_MS + STAGGER_MS);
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
      className={`d-boot loading-screen boot${target ? ' is-leaving' : ''}${phone ? ' boot--phone' : ''}`}
      onClick={enter}
      role="button"
      tabIndex={-1}
      aria-label="Enter the site"
    >
      <div className="boot__field" ref={field} aria-hidden>
        {scatter.map((g, i) => {
          const style: Record<string, string | number> = {
            '--x': `${g.x * 100}vw`, '--y': `${g.y * 100}vh`, '--o': g.fade, fontSize: g.size,
          };
          if (target) {
            style['--tx'] = `${target.x + Math.cos(g.a) * g.r * target.r}px`;
            style['--ty'] = `${target.y + Math.sin(g.a) * g.r * target.r}px`;
            style['--d'] = `${g.delay}ms`;
          }
          // The outer span is placed (and flown in); the inner one floats and twinkles, so the
          // flight's transition never fights a running animation on the same property.
          return <span key={i} className={target ? 'boot__glyph is-gathered' : 'boot__glyph'} style={style as CSSProperties}><span className="boot__float">{g.ch}</span></span>;
        })}
      </div>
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
