import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AWARDS, LEADERSHIP, PROJECTS } from '../data';

/**
 * The boot screen, shown once per session.
 *
 * A short log types out one line a second, built from the site's real numbers:
 *   > mounting projects ........ 8
 *   > loading honours .......... 10
 *   > syncing events ........... 21
 *   > calibrating current ...... ok
 * Meanwhile ASCII glyphs scattered across the screen are drawn into the middle, a group per
 * line, and the silver sphere assembles out of them. When the log is done the sphere glides
 * to its place in the corner of the page, the screen clears, and the current starts from it.
 *
 * Any click or key skips it (the apps handle keys; a click lands here).
 */

const LINE_MS = 1000;          // one log line a second
const FIRST_MS = 350;          // the first line, just after the screen appears
const GLIDE_MS = 700;          // the sphere's flight to the corner
const GLYPHS = '-|/\\.:+*';
const pad = (label: string, value: string, width = 30) =>
  `${label} ${'.'.repeat(Math.max(3, width - label.length - value.length))} ${value}`;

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

  // Scattered glyphs: a few dozen, spread over the screen but kept off the middle.
  const scatter = useMemo(() => {
    const n = phone ? 26 : 46;
    return Array.from({ length: n }, (_, i) => {
      let x = rnd(i + 1), y = rnd(i + 101);
      // Push points out of the central band so the log stays clear.
      if (Math.abs(x - 0.5) < 0.22 && Math.abs(y - 0.5) < 0.26) x = x < 0.5 ? x - 0.24 : x + 0.24;
      return {
        x: Math.min(0.97, Math.max(0.03, x)), y: Math.min(0.96, Math.max(0.04, y)),
        ch: GLYPHS[Math.floor(rnd(i + 201) * GLYPHS.length)],
        group: i % lines.length,
        size: 11 + Math.round(rnd(i + 301) * 7),
        fade: 0.25 + rnd(i + 401) * 0.45,
      };
    });
  }, [phone, lines.length]);

  const [shown, setShown] = useState(0);        // lines on screen
  const [gliding, setGliding] = useState<null | CSSProperties>(null);
  const [leaving, setLeaving] = useState(false);
  const sphere = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    const timers: number[] = [];
    lines.forEach((_, i) => timers.push(window.setTimeout(() => setShown(i + 1), FIRST_MS + i * LINE_MS)));
    // After the last line has had its second: fly the sphere to the page's own sphere.
    timers.push(window.setTimeout(() => {
      const from = sphere.current?.getBoundingClientRect();
      const to = document.querySelector('.vortex-sphere')?.getBoundingClientRect();
      if (from && to && to.width > 1) {
        const dx = to.left + to.width / 2 - (from.left + from.width / 2);
        const dy = to.top + to.height / 2 - (from.top + from.height / 2);
        setGliding({ transform: `translate(${dx}px, ${dy}px) scale(${to.width / from.width})` });
      }
      setLeaving(true);
      timers.push(window.setTimeout(finish, GLIDE_MS));
    }, FIRST_MS + lines.length * LINE_MS));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      // Seen once this session, however it ended (played out, clicked or skipped by a key).
      try { sessionStorage.setItem('ta_booted', '1'); } catch { /* storage blocked */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // How much of the sphere has formed: a quarter per line.
  const formed = shown / lines.length;

  return (
    <div className={`d-boot loading-screen boot${leaving ? ' is-leaving' : ''}${phone ? ' boot--phone' : ''}`} onClick={finish} role="presentation">
      <div className="boot__field" aria-hidden>
        {scatter.map((g, i) => {
          const pulled = g.group < shown;
          return (
            <span
              key={i}
              className={pulled ? 'boot__glyph is-pulled' : 'boot__glyph'}
              style={{
                '--x': `${g.x * 100}vw`, '--y': `${g.y * 100}vh`, '--o': g.fade,
                fontSize: g.size, transitionDelay: pulled ? `${(i % 7) * 60}ms` : '0ms',
              } as CSSProperties}
            >
              {g.ch}
            </span>
          );
        })}
      </div>
      <div className="boot__center">
        <div
          ref={sphere}
          className="boot__sphere"
          style={{ '--formed': formed, ...(gliding ?? {}) } as CSSProperties}
          aria-hidden
        >
          <img src="/sphere.png" alt="" draggable={false} />
        </div>
        <pre className="boot__log" aria-live="polite">
          {lines.slice(0, shown).map(([label, value], i) => (
            <span key={label} className={i === shown - 1 ? 'boot__line is-new' : 'boot__line'}>
              <span className="boot__mark">&gt;</span> {pad(label, '')}<span className="boot__value">{value}</span>{'\n'}
            </span>
          ))}
        </pre>
        <span className="boot__skip">{phone ? 'TAP TO SKIP' : 'CLICK OR PRESS ANY KEY TO SKIP'}</span>
      </div>
    </div>
  );
}
