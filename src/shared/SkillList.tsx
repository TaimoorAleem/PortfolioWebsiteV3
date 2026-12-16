import { useState } from 'react';
import { SKILLS, skillPlace, skillUse } from '../data';
import { Icon } from '../components/Icons';

export type SkillPlace = NonNullable<ReturnType<typeof skillPlace>>;

/**
 * Profile > Skills: grouped rows that open on click to show where each skill was used.
 * A project or chapter name in the open row links there.
 */
export function SkillList({ onPlace, className }: { onPlace: (at: SkillPlace) => void; className?: string }) {
  const [open, setOpen] = useState('Python');
  return (
    <div className={`skill-list${className ? ` ${className}` : ''}`}>
      {SKILLS.map(([group, rows]) => (
        <section key={group} className="skill-list__group">
          <h3 className="skill-list__head">{group}</h3>
          {rows.map(([name, vals]) => {
            const on = open === name;
            return (
              <div key={name} className={on ? 'skill is-open' : 'skill'}>
                <button type="button" className="btn-reset skill__row" aria-expanded={on} onClick={() => setOpen(on ? '' : name)}>
                  <span className="skill__name">{name}</span>
                  <Icon name="chevron" size={14} className="skill__chev" />
                </button>
                {on && (
                  <ul className="skill__uses">
                    {vals.map((v) => {
                      const at = skillPlace(v);
                      return (
                        <li key={v}>
                          {at
                            ? <button type="button" className="btn-reset seg-link skill__place" onClick={() => onPlace(at)}>{v}</button>
                            : <b className="skill__place">{v}</b>}
                          <span className="skill__use">{skillUse(name, v)}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
