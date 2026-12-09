import { NOW_WORKING } from '../data';

type Item = (typeof NOW_WORKING)[number];

/** "Name: what it is" -> ["Name", "what it is"]. */
const split = (label: string): [string, string] => {
  const i = label.indexOf(': ');
  return i < 0 ? [label, ''] : [label.slice(0, i), label.slice(i + 2)];
};

/**
 * "Currently working on", drawn as a terminal process list:
 *   $ now --active ........................ 3 running
 *   [RUN] Ember at IgnisXR   Edge AI for firefighter helmets   ->
 * Each row opens what it names.
 */
export function NowPanel({ onOpen, className }: { onOpen: (item: Item) => void; className?: string }) {
  return (
    <section className={className ? `now ${className}` : 'now'} aria-label="Currently working on">
      <div className="now__head">
        <span className="now__prompt">$</span>
        <span className="now__cmd">now --active</span>
        <span className="now__fill" aria-hidden />
        <span className="now__count">{NOW_WORKING.length} running</span>
      </div>
      <ul className="now__list">
        {NOW_WORKING.map((n) => {
          const [name, desc] = split(n.label);
          return (
            <li key={n.label}>
              <button type="button" className="btn-reset now__row" onClick={() => onOpen(n)}>
                <span className="now__tag">[RUN]</span>
                <span className="now__name">{name}</span>
                <span className="now__desc">{desc}</span>
                <span className="now__go" aria-hidden>-&gt;</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
