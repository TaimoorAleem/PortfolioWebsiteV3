import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  AbilityCard, ChapterCard, CutCornerButton, InfoBox, Meter, SocialIcons, Diamond, Trophy, TrophyCount, MenuItem,
  SectionHeader, SettingsRow, Slideshow, SubOptionRow,
} from '../components';
import {
  AWARDS, BLOGS, PROFILE_LINKS, EMAIL, EXPERIENCE, LEADERSHIP, LINKS, MEDIA, PROFILE, PROJECT_TABS, RESUME, SKILLS,
  awardSlides, leadershipIndex, blogCover, blogDate, blogSlides, chapterSlides, projectAwards, projectById, projectLinks, projectSlides, skillPlace, skillUse, tabIds,
} from '../data';
import { Gallery, Hobbies } from '../shared/Hobbies';
import { EventRow } from '../shared/EventRow';
import { useLightbox } from '../shared/Lightbox';
import { NowPanel } from '../shared/NowPanel';
import { EXP_TABS, currentProjectId, openProject, type AppState } from './state';

export interface Ctx {
  s: AppState;
  /** Update selection without leaving the screen. */
  set: (patch: Partial<AppState>) => void;
  /** Navigate (animated, pushes history). */
  go: (patch: Partial<AppState>) => void;
}

function Head({ title }: { title: string }) {
  return (
    <div className="m-head">
      <h1 className="m-title">{title}</h1>
      <div className="m-hair" />
    </div>
  );
}

/** Steps through a list one item at a time: < current 01/04 >. Tapping the current item opens the
    full list (a native select), so any item is one tap away without a second scrolling bar. */
function Picker({ items, selected, onPick, label }: {
  items: { key: string; text: string; extra?: ReactNode }[];
  selected: number;
  onPick: (i: number) => void;
  label: string;
}) {
  const n = items.length;
  const cur = items[selected] ?? items[0];
  const pad = (v: number) => String(v).padStart(2, '0');
  return (
    <div className="m-picker">
      <button type="button" className="btn-reset m-picker__arrow" aria-label="Previous" disabled={selected <= 0} onClick={() => onPick(selected - 1)}>&lt;</button>
      <label className="m-picker__current">
        <span className="m-picker__text">{cur?.text}</span>
        {cur?.extra}
        <span className="m-picker__count">{pad(selected + 1)}/{pad(n)}</span>
        <select aria-label={label} value={selected} onChange={(e) => onPick(Number(e.target.value))}>
          {items.map((it, i) => <option key={it.key} value={i}>{it.text}</option>)}
        </select>
      </label>
      <button type="button" className="btn-reset m-picker__arrow" aria-label="Next" disabled={selected >= n - 1} onClick={() => onPick(selected + 1)}>&gt;</button>
    </div>
  );
}

/* ------------------------------------------------------------------ home */

export const MENU = [
  { id: 'profile', label: 'PROFILE' },
  { id: 'experience', label: 'EXPERIENCE', subs: EXP_TABS },
  { id: 'projects', label: 'PROJECTS', subs: PROJECT_TABS.map((t) => t.label), isNew: true },
  { id: 'skills', label: 'SKILLS' },
  { id: 'about', label: 'AWARDS' },
  { id: 'blogs', label: 'BLOGS' },
  { id: 'contact', label: 'CONTACT' },
  { id: 'resume', label: 'RESUME', special: true },
] as const satisfies readonly { id: string; label: string; subs?: readonly string[]; isNew?: boolean; special?: boolean }[];

export function activateMenu({ go, set }: Ctx, i: number, j: number) {
  const m = MENU[i];
  set({ menuIdx: i, subIdx: j });
  switch (m.id) {
    case 'projects': go({ screen: 'projects', projTab: j, projId: tabIds(j)[0] ?? '' }); break;
    case 'experience': go({ screen: 'experience', expTab: j }); break;
    case 'about': go({ screen: 'about', awardIdx: -1 }); break;
    case 'blogs': go({ screen: 'blogs', blogIdx: 0 }); break;
    default: go({ screen: m.id });
  }
}

export function HomeScreen(ctx: Ctx) {
  const { s, set, go } = ctx;
  const tap = (i: number) => {
    const m = MENU[i];
    // First tap on an item with options focuses it and reveals the options; a second tap opens it.
    if ('subs' in m && s.menuIdx !== i) set({ menuIdx: i, subIdx: 0 });
    else activateMenu(ctx, i, s.menuIdx === i ? s.subIdx : 0);
  };
  return (
    <div className="m-home">
      <div className="m-hero">
        <h1 className="m-hero__name">TAIMOOR<br />ALEEM<span className="term-cursor" aria-hidden>_</span></h1>
        <div className="m-hero__roles">
          <div className="m-hero__rule" />
          <div className="m-hero__role"><span>SOFTWARE ENGINEER</span><span>COMMUNITY BUILDER</span></div>
        </div>
      </div>
      <nav className="m-menu" aria-label="Main">
        {MENU.map((m, i) => {
          const focused = s.menuIdx === i;
          return (
            <div key={m.id} style={{ display: 'contents' }}>
              <MenuItem
                size="md"
                label={m.label}
                focused={focused}
                special={'special' in m}
                isNew={'isNew' in m}
                onClick={() => tap(i)}
              />
              {focused && 'subs' in m && (
                <SubOptionRow
                  className="m-menu__subs"
                  label={`${m.label} options`}
                  options={[...m.subs]}
                  selected={s.subIdx}
                  onSelect={(j) => activateMenu(ctx, i, j)}
                />
              )}
            </div>
          );
        })}
      </nav>
      <div className="m-home__news">
        <NowPanel
          className="m-now"
          onOpen={(n) => go(n.project ? openProject(n.project, s.projTab) : n.experience !== undefined ? { screen: 'experience', expTab: 0, expIdx: n.experience } : { screen: 'experience', expTab: 1, leadIdx: n.leadership ?? 0 })}
        />
      </div>
      {/* Latest news, as on the desktop home: a lead story and two smaller tiles. */}
      <section className="m-latest" aria-label="Latest">
        <span className="section-header">LATEST</span>
        <button type="button" className="btn-reset m-latest__hero" onClick={() => go(openProject('ember', s.projTab))}>
          {MEDIA.latest && <img src={MEDIA.latest} alt="Ember team" />}
          <span className="m-latest__body">
            <span className="m-latest__title"><span className="news-name">Ember</span>: An XR helmet system for firefighters</span>
            <span className="m-latest__sub">Top 3 in North America at the Google Solution Challenge.</span>
          </span>
        </button>
        <div className="m-latest__tiles">
          <button type="button" className="btn-reset m-latest__tile" onClick={() => go({ screen: 'experience', expTab: 1, leadIdx: leadershipIndex('BearHacks 2026') })}>
            {MEDIA.bearhacks && <img src={MEDIA.bearhacks} alt="" />}
            <span><span className="news-name">BearHacks 2026</span>: Mississauga's largest hackathon</span>
          </button>
          <button type="button" className="btn-reset m-latest__tile" onClick={() => go(openProject('cricket', s.projTab))}>
            {MEDIA.cricket && <img src={MEDIA.cricket} alt="" />}
            <span><span className="news-name">AI Cricket Coach</span>: First Place Capstone</span>
          </button>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------- projects */

export function ProjectsScreen({ s, set, go }: Ctx) {
  const lightbox = useLightbox();
  const ids = tabIds(s.projTab);
  const projId = currentProjectId(s);
  const p = projId ? projectById(projId) : undefined;
  const idx = projId ? ids.indexOf(projId) : 0;
  const links = p ? projectLinks(p) : [];
  const [openFeat, setOpenFeat] = useState(-1);
  useEffect(() => setOpenFeat(-1), [projId]);
  return (
    <>
      <Head title="PROJECTS" />
      <div className="m-fixed">
        <SubOptionRow
          className="m-tabs"
          label="Project type"
          options={PROJECT_TABS.map((t) => t.label)}
          selected={s.projTab}
          onSelect={(i) => set({ projTab: i, projId: tabIds(i)[0] ?? '' })}
        />
        {ids.length > 0 && (
          <Picker
            label="Project"
            selected={Math.max(0, idx)}
            onPick={(i) => set({ projId: ids[i] })}
            items={ids.map((id) => {
              const q = projectById(id)!;
              const n = projectAwards(id).length;
              return {
                key: id,
                text: q.name,
                extra: (q.isNew || n > 0) && (
                  <span className="m-picker__extra">
                    {q.isNew && <span className="list-bar__new">NEW</span>}
                    {n > 0 && <TrophyCount n={n} />}
                  </span>
                ),
              };
            })}
          />
        )}
      </div>
      {p ? (
        <div className="m-body m-body--tight" key={p.id}>
          <Slideshow contain barBelow ratio="4 / 3" slides={projectSlides(p)} onOpen={(i) => lightbox.open(p.short, projectSlides(p), i, p.gold)} />
          <div className="m-stack6">
            <span className="m-gold m-gold--lg">{p.short}</span>
            <span className="m-blue">{p.gold}</span>
            <p className="m-para m-para--first">
              {p.desc.map((d, k) => (d.href
                ? <a key={k} className="m-hl seg-link" href={d.href} target="_blank" rel="noreferrer">{d.t}</a>
                : d.hl ? <span key={k} className="m-hl">{d.t}</span> : d.t))}
            </p>
          </div>
          {links.length > 0 && (
            <div className="m-links" style={{ '--n': links.length } as CSSProperties}>
              {links.map((b) => <CutCornerButton key={b.label} href={b.href}>{b.label}</CutCornerButton>)}
            </div>
          )}
          {projectAwards(p.id).length > 0 && (
            <div className="proj-awards">
              {projectAwards(p.id).map((a) => (
                <button key={a.result} type="button" className="btn-reset proj-award" onClick={() => go({ screen: 'about', awardIdx: AWARDS.indexOf(a) })}>
                  {a.icon === 'diamond' ? <Diamond className="diamond proj-award__icon proj-award__icon--diamond" /> : <Trophy className="trophy proj-award__icon" />}
                  <span className="proj-award__result">{a.result}</span>
                  <span className="proj-award__event">{a.event}</span>
                </button>
              ))}
            </div>
          )}
          <div className="m-stack">
            <span className="m-label">BUILT WITH</span>
            <div className="m-stack__list">{p.stack.join(' / ')}</div>
          </div>
          {/* Features as a tap-to-open list: titles first, detail on demand. */}
          <div className="m-feats">
            <span className="m-label">FEATURES</span>
            {p.cards.map(([t, d], k) => {
              const open = openFeat === k;
              return (
                <div key={t} className={open ? 'm-feat is-open' : 'm-feat'}>
                  <button type="button" className="btn-reset m-feat__head" aria-expanded={open} onClick={() => setOpenFeat(open ? -1 : k)}>
                    <span className="m-feat__title">{t}</span>
                    <span className="m-feat__sign" aria-hidden>{open ? '-' : '+'}</span>
                  </button>
                  {open && <p className="m-feat__desc">{d}</p>}
                </div>
              );
            })}
          </div>
          {lightbox.element}
        </div>
      ) : (
        <div className="m-body"><p className="m-para">No projects in this tab yet.</p></div>
      )}
    </>
  );
}

/* ------------------------------------------------------------ experience */

const EVENTS_PREVIEW = 6;

export function ExperienceScreen({ s, set }: Ctx) {
  const list = s.expTab === 1 ? LEADERSHIP : EXPERIENCE;
  const idx = Math.min(s.expTab === 1 ? s.leadIdx : s.expIdx, list.length - 1);
  const e = list[idx];
  const pick = (i: number) => set(s.expTab === 1 ? { leadIdx: i } : { expIdx: i });
  // Long event lists start collapsed; the toggle resets whenever the chapter changes.
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [s.expTab, idx]);
  return (
    <>
      <Head title={s.expTab === 1 ? 'MULTIPLAYER' : 'CAMPAIGN'} />
      <div className="m-fixed">
        <SubOptionRow className="m-tabs" label="Experience type" options={EXP_TABS} selected={s.expTab} onSelect={(i) => set({ expTab: i })} />
        <Picker label={s.expTab === 1 ? 'Leadership role' : 'Chapter'} selected={idx} onPick={pick} items={list.map((x) => ({ key: x.name, text: x.name }))} />
      </div>
      <div className="m-body m-body--tight" key={`${s.expTab}-${idx}`}>
        <ChapterCard compact logo={e.logo ?? ''} num={e.num} company={e.company} meta={e.meta} />
        {e.btn && (
          <div className="m-btns">
            <CutCornerButton href={e.btn.href} disabled={!e.btn.href}>{e.btn.label}</CutCornerButton>
          </div>
        )}
        {e.cards.length > 0 && <SectionHeader style={{ marginTop: 6 }}>{e.section}</SectionHeader>}
        {e.cards.map(([t, d], k) => <AbilityCard key={t} title={t} desc={d} core={k === 0} />)}
        {e.extra && <p className="m-para">{e.extra}</p>}
        {e.events && e.events.length > 0 && (
          <>
            <SectionHeader style={{ marginTop: 6 }}>EVENTS ORGANIZED / {e.events.length}</SectionHeader>
            <ol className="d-events m-events">
              {(showAll ? e.events : e.events.slice(0, EVENTS_PREVIEW)).map((ev) => <EventRow key={ev.name} ev={ev} />)}
            </ol>
            {e.events.length > EVENTS_PREVIEW && (
              <button type="button" className="btn-reset m-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? '[ SHOW FEWER ]' : `[ SHOW ALL ${e.events.length} ]`}
              </button>
            )}
          </>
        )}
        {chapterSlides(e).length > 0 && (
          <>
            <SectionHeader style={{ marginTop: 6 }}>GALLERY</SectionHeader>
            <Gallery title={e.company} slides={chapterSlides(e)} className="gallery m-gallery" />
          </>
        )}
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- about */

export function AboutScreen({ s, set, go }: Ctx) {
  const lightbox = useLightbox();
  return (
    <>
      <Head title="AWARDS" />
      <div className="m-body" style={{ gap: 6 }}>
        <span className="m-award-note">{AWARDS.length} on record / tap a row for the story</span>
        {AWARDS.map((a, i) => {
          const open = i === s.awardIdx;
          const slides = awardSlides(a);
          return (
            <div key={`${a.event}-${a.result}`} className={`m-award${open ? ' is-open' : ''}${a.highlight ? ' is-top' : ''}`}>
              <button type="button" className="btn-reset m-award__main" aria-expanded={open} onClick={() => set({ awardIdx: open ? -1 : i })}>
                <span className="m-award__event">{a.result}</span>
                <span className="m-award__result">{a.event}</span>
                <span className="m-award__meta">{a.year}</span>
              </button>
              <div className="m-award__more">
                <div className="m-award__more-inner">
                  <button
                    type="button"
                    className="btn-reset m-award__img"
                    tabIndex={open ? 0 : -1}
                    aria-label={`View ${a.event} photos`}
                    onClick={() => lightbox.open(a.event, slides, 0, a.result)}
                  >
                    {slides[0].src ? <img src={slides[0].src} alt={a.event} /> : <span>event photo</span>}
                  </button>
                  <p className="m-para">{a.details}</p>
                  {a.project && (
                    <CutCornerButton onClick={() => go(openProject(a.project!, s.projTab))}>
                      VIEW {projectById(a.project)?.short.toUpperCase()}
                    </CutCornerButton>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {lightbox.element}
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- blogs */

export function BlogsScreen({ s, set, go }: Ctx) {
  const b = BLOGS[s.blogIdx] ?? BLOGS[0];
  const lightbox = useLightbox();
  const cover = blogCover(b);
  const related = b.project ? projectById(b.project) : undefined;
  return (
    <>
      <Head title="DEV LOGS" />
      {BLOGS.length > 1 && (
        <div className="m-fixed">
          <Picker label="Post" selected={s.blogIdx} onPick={(i) => set({ blogIdx: i })} items={BLOGS.map((x) => ({ key: x.id, text: x.short }))} />
        </div>
      )}
      <article className="m-body m-body--tight" key={b.id}>
        <button type="button" className="btn-reset blog-cover" onClick={() => lightbox.open(b.title, blogSlides(b), 0, b.site)}>
          {cover ? <img src={cover} alt="" /> : <span className="blog-cover__ph">cover image</span>}
          <span className="ss__open-tag">[+] VIEW</span>
        </button>
        <div className="m-stack6">
          <span className="blog-meta">{b.site.toUpperCase()} / {blogDate(b.date)}</span>
          <a className="m-blog__title" href={b.href} target="_blank" rel="noopener noreferrer">{b.title}</a>
        </div>
        {b.quote && <blockquote className="blog-quote">{b.quote}</blockquote>}
        <p className="m-para">{b.summary}</p>
        <div className="m-btns m-btns--row">
          <CutCornerButton href={b.href}>READ ON {b.site.toUpperCase()}</CutCornerButton>
          {related && (
            <CutCornerButton onClick={() => go(openProject(related.id, s.projTab))}>VIEW {related.short.toUpperCase()}</CutCornerButton>
          )}
        </div>
        <SectionHeader style={{ marginTop: 6 }}>IN THIS POST</SectionHeader>
        <ol className="blog-toc">{b.sections.map((t) => <li key={t}>{t}</li>)}</ol>
        {b.images && b.images.length > 0 && (
          <>
            <SectionHeader style={{ marginTop: 6 }}>FIGURES</SectionHeader>
            <Gallery title={b.title} slides={b.images} className="gallery m-gallery" />
          </>
        )}
        {lightbox.element}
      </article>
    </>
  );
}

/* --------------------------------------------------------------- profile */

export function ProfileScreen({ s, go }: Ctx) {
  const lightbox = useLightbox();
  const p = PROFILE;
  return (
    <>
      <Head title="PROFILE" />
      <div className="m-body">
        <div className="m-id">
          {MEDIA.portrait ? (
            <button type="button" className="btn-reset m-id__portrait is-zoom" aria-label="View photo" onClick={() => lightbox.open(p.name, [{ src: MEDIA.portrait, label: p.name }], 0)}>
              <img src={MEDIA.portrait} alt={p.name} />
            </button>
          ) : (
            <div className="m-id__portrait"><span>portrait</span></div>
          )}
          <div className="m-id__text">
            <span className="m-id__name">{p.name}</span>
            <span className="m-blue">{p.role}</span>
            <span className="m-id__status"><span className="m-id__dot" />{p.status}</span>
            <SocialIcons links={PROFILE_LINKS} />
          </div>
        </div>
        {p.bio && <p className="m-bio">{p.bio}</p>}
        <div className="m-pstats">
          {p.stats.map((st) => (
            <div key={st.label} className="m-pstat">
              <span className="m-pstat__value">{st.value}</span>
              <span className="m-pstat__label">{st.label}</span>
              <span className="m-pstat__caption">{st.caption}</span>
              <Meter lit={st.meter} />
            </div>
          ))}
        </div>
        <div className="m-stack6">
          <SectionHeader>CURRENT ROLE</SectionHeader>
          <div className="m-mission">
            <span className="m-gold">{p.now.title}</span>
            <p className="m-para">{p.now.text}</p>
            <CutCornerButton onClick={() => go(openProject('ember', s.projTab))}>VIEW EMBER</CutCornerButton>
          </div>
        </div>
        <div className="m-stack6">
          <SectionHeader>FILE</SectionHeader>
          <div>{p.facts.map(([k, v]) => <SettingsRow key={k} label={k} value={v} className="m-fact" />)}</div>
        </div>
        <div className="m-stack6">
          <SectionHeader>HOBBIES &amp; INTERESTS</SectionHeader>
          <Hobbies />
        </div>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- skills */

export function SkillsScreen({ s, set, go }: Ctx) {
  let flat = 0;
  // A "used in" name opens that project or chapter.
  const open = (v: string) => {
    const at = skillPlace(v);
    if (!at) return;
    if ('project' in at) go(openProject(at.project, s.projTab));
    else if ('experience' in at) go({ screen: 'experience', expTab: 0, expIdx: at.experience });
    else go({ screen: 'experience', expTab: 1, leadIdx: at.leadership });
  };
  return (
    <>
      <Head title="LOADOUT CONFIG" />
      <div className="m-body m-skills">
        <p className="m-skills__hint">Tap a skill to see how it was used.</p>
        {SKILLS.map(([group, rows]) => (
          <section key={group} className="m-skills__group">
            <SectionHeader style={{ marginBottom: 4 }}>{group}</SectionHeader>
            {rows.map(([name, vals]) => {
              const idx = flat++;
              const sel = idx === s.skillIdx;
              return (
                <div key={name} className={sel ? 'm-skill is-open' : 'm-skill'}>
                  <button type="button" className="btn-reset m-skill__row" aria-expanded={sel} onClick={() => set({ skillIdx: sel ? -1 : idx, skillVal: 0 })}>
                    <span className="m-skill__name">{name}</span>
                    <span className="m-skill__tags">
                      {vals.map((v) => <span key={v} className="m-tag">{v}</span>)}
                    </span>
                  </button>
                  {sel && (
                    <ul className="m-skill__uses">
                      {vals.map((v) => (
                        <li key={v}>
                          {skillPlace(v)
                            ? <button type="button" className="btn-reset seg-link m-skill__place" onClick={() => open(v)}>{v}</button>
                            : <b>{v}</b>}{' '}
                          {skillUse(name, v)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}

/* --------------------------------------------------------------- contact */

const FIELDS = [
  { key: 'name', label: 'Name', type: 'text', auto: 'name' },
  { key: 'email', label: 'Email', type: 'email', auto: 'email' },
  { key: 'message', label: 'Message', type: 'text', auto: 'off' },
] as const;

type FormKey = (typeof FIELDS)[number]['key'];

export function ContactScreen({ s, set }: Ctx) {
  const [form, setForm] = useState<Record<FormKey, string>>({ name: '', email: '', message: '' });
  const [sent, setSent] = useState(false);
  const canSend = form.message.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    const subject = `Portfolio message${form.name ? ` from ${form.name}` : ''}`;
    const body = `${form.message}\n\n${form.name}${form.email ? ` <${form.email}>` : ''}`.trim();
    // No backend: hand the message to the visitor's mail client.
    window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  return (
    <>
      <Head title="COMMS" />
      <div className="m-body" style={{ gap: 0, paddingTop: 4 }}>
        <SectionHeader style={{ margin: '0 0 4px' }}>CHANNELS</SectionHeader>
        {LINKS.map((l, i) => (
          <SettingsRow
            key={l.label}
            size="md"
            label={l.label}
            gold={l.gold}
            value={l.short}
            selected={s.contactIdx === i}
            href={l.href}
            onClick={() => set({ contactIdx: i })}
          />
        ))}
        <SectionHeader style={{ margin: '18px 0 4px' }}>SEND A MESSAGE</SectionHeader>
        <form onSubmit={(e) => { e.preventDefault(); send(); }}>
          {FIELDS.map((f, j) => (
            <SettingsRow key={f.key} size="md" label={f.label} selected={s.contactIdx === LINKS.length + j}>
              <input
                className="settings-row__input"
                name={f.key}
                type={f.type}
                autoComplete={f.auto}
                placeholder="-"
                value={form[f.key]}
                onFocus={() => set({ contactIdx: LINKS.length + j })}
                onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            </SettingsRow>
          ))}
          <button type="submit" className="btn-reset m-send" disabled={!canSend}>SEND TRANSMISSION</button>
        </form>
      </div>
      {sent && (
        <div className="m-overlay" onClick={() => { setSent(false); setForm({ name: '', email: '', message: '' }); }}>
          <InfoBox>Transmission ready. Your mail app should open with the message filled in. Tap to close.</InfoBox>
        </div>
      )}
    </>
  );
}

/* ---------------------------------------------------------------- resume */

export function ResumeScreen(_: Ctx) {
  const r = RESUME;
  // The page image fits the screen width; if Drive can't serve it, fall back to Drive's viewer.
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <>
      <Head title="RESUME" />
      <div className="m-body">
        {(r.label || r.note) && (
          <div className="m-stack6">
            {r.label && <span className="m-name" style={{ fontSize: 24, lineHeight: '30px' }}>{r.label}</span>}
            {r.note && <p className="m-para">{r.note}</p>}
          </div>
        )}
        {imgFailed ? (
          <div className="m-resume__viewer">
            <iframe title="Resume" src={r.preview} allow="autoplay" />
          </div>
        ) : (
          <a className="m-resume__page" href={r.view} target="_blank" rel="noopener noreferrer" aria-label="Open the resume in Drive">
            <img src={r.image} alt="Resume, page 1" onError={() => setImgFailed(true)} />
          </a>
        )}
        <div className="m-btns m-btns--row">
          <CutCornerButton href={r.download}>DOWNLOAD PDF</CutCornerButton>
          <CutCornerButton href={r.view}>OPEN IN DRIVE</CutCornerButton>
        </div>
      </div>
    </>
  );
}
