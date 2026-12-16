import { useState, type CSSProperties } from 'react';
import { pointerHover } from './hover';
import { Diamond, Trophy } from '../components';
import { AWARDS, projectAwards, type Award, type Figure } from '../data';
import { CountUp, Scramble } from './fx';

/**
 * Building blocks shared by the Projects and Experience pages (desktop and phone).
 * The pages lead with numbers and names, not paragraphs: a strip of headline figures,
 * feature titles that reveal their one line on demand, and a faint stack line.
 */

/** Headline numbers in dotted cells:   7x / FASTER INFERENCE / 10 to 70 FPS */
export function Figures({ items, className }: { items: Figure[]; className?: string }) {
  if (!items.length) return null;
  return (
    <div className={className ? `w-figs ${className}` : 'w-figs'} style={{ '--n': items.length } as CSSProperties}>
      {items.map((f) => (
        <div key={f.label} className="w-fig">
          <span className="w-fig__value"><CountUp value={f.value} /></span>
          <span className="w-fig__label">{f.label}</span>
          {f.caption && <span className="w-fig__caption">{f.caption}</span>}
        </div>
      ))}
    </div>
  );
}

/**
 * Feature or highlight titles as a list of chips; the chosen one's line shows underneath.
 * Pointing at (or tapping) a chip picks it, so only one sentence is ever on screen.
 */
export function Highlights({ items, label }: { items: [string, string][]; label: string }) {
  const [cur, setCur] = useState(0);
  if (!items.length) return null;
  const i = Math.min(cur, items.length - 1);
  return (
    <div className="w-hl">
      <span className="w-label">{label}</span>
      <div className="w-hl__chips" role="tablist" aria-label={label}>
        {items.map(([t], k) => (
          <button
            key={t + k}
            type="button"
            role="tab"
            aria-selected={k === i}
            className={k === i ? 'btn-reset w-chip is-on' : 'btn-reset w-chip'}
            onMouseEnter={pointerHover(() => setCur(k))}
            onFocus={() => setCur(k)}
            onClick={() => setCur(k)}
          >
            {t}
          </button>
        ))}
      </div>
      {/* The sentence scrambles in when the chip changes (not when the block first shows). */}
      <p className="w-hl__line" role="tabpanel"><Scramble text={items[i][1]} duration={300} initial={false} /></p>
    </div>
  );
}

/** "BUILT WITH  Next.js / TypeScript / ..." on one faint line. */
export function Stack({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="w-stack">
      <span className="w-label">BUILT WITH</span>
      <span className="w-stack__list">{items.join('  /  ')}</span>
    </div>
  );
}

/** A project's awards, one compact line each; each opens that award on the Awards page. */
export function AwardLines({ id, onOpen }: { id: string; onOpen: (awardIdx: number) => void }) {
  const won = projectAwards(id);
  if (!won.length) return null;
  return (
    <div className="w-awards">
      {won.map((a: Award) => (
        <button key={a.result} type="button" className="btn-reset w-award" onClick={() => onOpen(AWARDS.indexOf(a))}>
          {a.icon === 'diamond' ? <Diamond size={12} className="diamond w-award__icon" /> : <Trophy size={12} className="trophy w-award__icon" />}
          <span className="w-award__result">{a.result}</span>
          <span className="w-award__event">{a.event}</span>
        </button>
      ))}
    </div>
  );
}

/** A post's sections as a numbered run of small tags: the shape of the post at a glance. */
export function Contents({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="w-hl w-toc-box">
      <span className="w-label">IN THIS POST / {items.length}</span>
      <ol className="w-toc">
        {items.map((t, k) => (
          <li key={t} className="w-chip w-chip--static"><span className="w-toc__n">{String(k + 1).padStart(2, '0')}</span>{t}</li>
        ))}
      </ol>
    </div>
  );
}
