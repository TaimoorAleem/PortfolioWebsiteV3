import { SectionHeader } from '../components';

export interface NewsEntry {
  /** "Name: what it is" - the name heads the row, the rest becomes its sub-label. */
  label: string;
  /** An optional second line under the sub-label (a result, a placement). */
  note?: string;
  /** An optional photo, shown as a framed thumbnail in the row's media column. */
  img?: { src: string; alt: string };
  onOpen: () => void;
}

/** "Name: what it is" -> ["Name", "what it is"]. */
export function splitLabel(label: string): [string, string] {
  const i = label.indexOf(': ');
  return i < 0 ? [label, ''] : [label.slice(0, i), label.slice(i + 2)];
}

/**
 * One block of home-screen news, drawn in the list grammar the rest of the site
 * uses: a section header with its dashed leader, then one row per story - marker
 * column, name, muted sub-label - the same shape as a ListBar row or an award
 * row. A story's photo rides in the row's own framed slot, the way photos are
 * framed everywhere else on the site; what the redesign dropped is the
 * advertisement grammar around them - the full-width hero shot, the headline
 * laid over an image, the two-up promo tiles.
 *
 * Both home blocks are this component, so desktop and mobile stay in step.
 */
export function NewsPanel({ title, mark, items, className, label }: {
  title: string;
  /** Marker column character: ">" for what is running now, "*" for what is notable. */
  mark: '>' | '*';
  items: NewsEntry[];
  className?: string;
  /** Accessible name for the section. */
  label: string;
}) {
  return (
    <section className={className ? `news-panel ${className}` : 'news-panel'} aria-label={label}>
      <SectionHeader>{title}</SectionHeader>
      <ul className="news-panel__list">
        {items.map((it) => {
          const [name, desc] = splitLabel(it.label);
          return (
            <li key={it.label}>
              {/* The marker is drawn by CSS (data-mark), so it stays out of the button's
                  accessible name the way the [NEW] brackets do. */}
              <button type="button" className="btn-reset news-row" data-mark={mark} onClick={it.onOpen}>
                {it.img && (
                  <span className="news-row__media">
                    <img src={it.img.src} alt={it.img.alt} />
                  </span>
                )}
                <span className="news-row__text">
                  <span className="news-row__name">{name}</span>
                  {desc && <span className="news-row__desc">{desc}</span>}
                  {it.note && <span className="news-row__note">{it.note}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
