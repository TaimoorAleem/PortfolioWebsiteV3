import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SkillList, type SkillPlace } from '../shared/SkillList';
import {
  CutCornerButton, Icon, InfoBox, SocialIcons, TrophyCount, MenuItem,
  SectionHeader, SettingsRow, Slideshow, SubOptionRow,
} from '../components';
import {
  AWARDS, BLOGS, PROFILE_LINKS, EMAIL, EXPERIENCE, LEADERSHIP, LINKS, MEDIA, NOMINATIONS, PROFILE, PROJECT_TABS, RESUME,
  awardSlides, experienceIndex, leadershipIndex, blogCover, blogDate, blogSlides, chapterFigures, chapterMeta, chapterSlides, chapterTitle, chapterYears, firstSentence,
  projectAwards, projectById, projectFigures, projectLine, projectLinks, projectSlides, tabIds,
} from '../data';
import { AwardLines, Contents, Figures, Highlights, Stack } from '../shared/Work';
import { Gallery, Hobbies } from '../shared/Hobbies';
import { useLightbox } from '../shared/Lightbox';
import { NewsPanel } from '../shared/NewsPanel';
import { NowPlaying } from '../shared/NowPlaying';
import { NowPanel } from '../shared/NowPanel';
import { CountUp, Scramble } from '../shared/fx';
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
      <h1 className="m-title"><Scramble text={title} /></h1>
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
  { id: 'projects', label: 'PROJECTS', subs: PROJECT_TABS.map((t) => t.label) },
  { id: 'about', label: 'ACHIEVEMENTS' },
  { id: 'blogs', label: 'BLOGS' },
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
    case 'profile': go({ screen: 'profile', profFocus: '' }); break;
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
      {/* The music player heads the page: name and bars on the left, the button on their right. */}
      <NowPlaying className="m-now-playing" />
      <div className="m-hero">
        <h1 className="m-hero__name"><Scramble text={'TAIMOOR\nALEEM'} duration={700} once="ta_fx_name" /></h1>
        <div className="m-hero__roles">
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
      {/* Latest news, as on the desktop home: the same list grammar as NOW above. */}
      <NewsPanel
        className="m-latest"
        title="LATEST"
        mark="*"
        label="Latest"
        items={[
          {
            label: 'Ember: Award winning XR helmet system for firefighters',
            img: MEDIA.latest ? { src: MEDIA.latest, alt: 'Ember team' } : undefined,
            onOpen: () => go(openProject('ember', s.projTab)),
          },
          {
            label: "BearHacks 2026: Mississauga's largest hackathon",
            img: MEDIA.bearhacks ? { src: MEDIA.bearhacks, alt: '' } : undefined,
            onOpen: () => go({ screen: 'experience', expTab: 1, leadIdx: leadershipIndex('BearHacks 2026') }),
          },
          {
            label: 'AI Cricket Coach: First Place Capstone',
            img: MEDIA.cricket ? { src: MEDIA.cricket, alt: '' } : undefined,
            onOpen: () => go(openProject('cricket', s.projTab)),
          },
        ]}
      />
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
        <div className="m-body m-body--tight w-m" key={p.id}>
          <Slideshow contain barBelow ratio="4 / 3" slides={projectSlides(p)} onOpen={(i) => lightbox.open(p.short, projectSlides(p), i, p.gold)} />
          <div className="w-info">
            <h2 className="w-name">{p.short}</h2>
            <span className="w-tag">{p.gold}</span>
            <p className="w-line">{projectLine(p)}</p>
          </div>
          <AwardLines id={p.id} onOpen={(i) => go({ screen: 'about', awardIdx: i })} />
          {links.length > 0 && (
            <div className="m-links" style={{ '--n': links.length } as CSSProperties}>
              {links.map((b) => <CutCornerButton key={b.label} href={b.href}>{b.label}</CutCornerButton>)}
            </div>
          )}
          <Figures items={projectFigures(p)} />
          <Highlights label="FEATURES" items={p.cards} />
          <Stack items={p.stack} />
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
  const { role, rest } = chapterMeta(e);
  // Long event lists start collapsed; the toggle resets whenever the chapter changes.
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [s.expTab, idx]);
  return (
    <>
      <Head title={s.expTab === 1 ? 'MULTIPLAYER' : 'CAMPAIGN'} />
      <div className="m-fixed">
        <SubOptionRow className="m-tabs" label="Experience type" options={EXP_TABS} selected={s.expTab} onSelect={(i) => set({ expTab: i })} />
        <Picker label={s.expTab === 1 ? 'Leadership role' : 'Chapter'} selected={idx} onPick={pick} items={list.map((x) => ({ key: x.name, text: chapterTitle(x), extra: <span className="m-picker__extra w-index__year">{chapterYears(x)}</span> }))} />
      </div>
      <div className="m-body m-body--tight w-m" key={`${s.expTab}-${idx}`}>
        <div className="w-head">
          <span className="w-logo" aria-hidden>
            {e.logo ? <img src={e.logo} alt="" /> : <span>{e.company.charAt(0)}</span>}
          </span>
          <div className="w-head__text">
            <h2 className="w-name">{e.company}</h2>
            {e.soon && <span className="w-soon">COMING SOON</span>}
            {role && <span className="w-tag">{role}</span>}
            {rest && <span className="w-meta">{rest}</span>}
          </div>
        </div>
        {e.btn && (
          <div className="m-btns">
            <CutCornerButton href={e.btn.href} disabled={!e.btn.href}>{e.btn.label}</CutCornerButton>
          </div>
        )}
        {e.intro && <p className="w-line">{firstSentence(e.intro)}</p>}
          {e.call && <p className="w-line w-call">{e.call.text} <a href={e.call.href}>{e.call.link}</a></p>}
        <Figures items={chapterFigures(e)} />
        <Highlights label={e.section} items={e.cards.filter(([t]) => t !== '-')} />
        {e.events && e.events.length > 0 && (
          <div className="w-events">
            <span className="w-label">EVENTS ORGANIZED / {e.events.length}</span>
            <ol className="w-events__list">
              {(showAll ? e.events : e.events.slice(0, EVENTS_PREVIEW)).map((ev) => (
                <li key={ev.name + ev.date}>
                  <span className="w-events__date">{ev.date}</span>
                  {ev.href
                    ? <a className="w-events__name" href={ev.href} target="_blank" rel="noreferrer">{ev.name}</a>
                    : <span className="w-events__name">{ev.name}</span>}
                </li>
              ))}
            </ol>
            {e.events.length > EVENTS_PREVIEW && (
              <button type="button" className="btn-reset m-more" onClick={() => setShowAll((v) => !v)}>
                {showAll ? '[ SHOW FEWER ]' : `[ SHOW ALL ${e.events.length} ]`}
              </button>
            )}
          </div>
        )}
        {chapterSlides(e).length > 0 && <Gallery title={e.company} slides={chapterSlides(e)} className="gallery m-gallery w-gallery" />}
      </div>
    </>
  );
}

/* ---------------------------------------------------------- achievements */

export function AboutScreen({ s, set, go }: Ctx) {
  const lightbox = useLightbox();
  const toggle = (i: number) => set({ awardIdx: s.awardIdx === i ? -1 : i });
  const row = (i: number, key: string, cls: string, title: ReactNode, by: string, year: string, body: ReactNode) => {
    const open = i === s.awardIdx;
    return (
      <div key={key} className={`m-award${open ? ' is-open' : ''}${cls}`}>
        <button type="button" className="btn-reset m-award__main" aria-expanded={open} onClick={() => toggle(i)}>
          <span className="m-award__event">{title}</span>
          <span className="m-award__result">{by}</span>
          <span className="m-award__meta">{year}</span>
          <Icon name="chevron" className="m-award__chev" />
        </button>
        <div className="m-award__more">
          <div className="m-award__more-inner">{body}</div>
        </div>
      </div>
    );
  };
  return (
    <>
      <Head title="ACHIEVEMENTS" />
      <div className="m-body" style={{ gap: 6 }}>
        <span className="m-award-note"><CountUp value={String(AWARDS.length + NOMINATIONS.length)} /> on record / tap a row for the story</span>
        <SectionHeader style={{ marginTop: 6 }}>AWARDS / {AWARDS.length}</SectionHeader>
        {AWARDS.map((a, i) => {
          const slides = awardSlides(a);
          return row(i, `${a.event}-${a.result}`, a.highlight ? ' is-top' : '',
            <>{a.result}{a.isNew && <span className="list-bar__new award-new">NEW</span>}</>, a.event, a.year,
            <>
              {a.images?.length ? (
                <button
                  type="button"
                  className="btn-reset m-award__img"
                  tabIndex={i === s.awardIdx ? 0 : -1}
                  aria-label={`View ${a.event} photos`}
                  onClick={() => lightbox.open(a.event, slides, 0, a.result)}
                >
                  <img src={slides[0].src} alt={a.event} />
                </button>
              ) : null}
              <p className="m-para">{a.details}</p>
              {a.project && (
                <CutCornerButton onClick={() => go(openProject(a.project!, s.projTab))}>
                  VIEW {projectById(a.project)?.short.toUpperCase()}
                </CutCornerButton>
              )}
            </>);
        })}
        <SectionHeader style={{ marginTop: 18 }}>NOMINATIONS / {NOMINATIONS.length}</SectionHeader>
        {NOMINATIONS.map((n, j) => row(AWARDS.length + j, n.title, ' m-award--nom', n.title, n.by, n.year,
          <>
            <p className="m-para">{n.details}</p>
            {n.leadership && (
              <CutCornerButton onClick={() => go({ screen: 'experience', expTab: 1, leadIdx: leadershipIndex(n.leadership!) })}>VIEW {n.leadership.toUpperCase()}</CutCornerButton>
            )}
            {n.experience && (
              <CutCornerButton onClick={() => go({ screen: 'experience', expTab: 0, expIdx: experienceIndex(n.experience!) })}>VIEW {n.experience}</CutCornerButton>
            )}
          </>))}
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
          <Picker label="Post" selected={s.blogIdx} onPick={(i) => set({ blogIdx: i })} items={BLOGS.map((x) => ({ key: x.id, text: x.short, extra: <span className="m-picker__extra w-index__year">{x.date.slice(0, 4)}</span> }))} />
        </div>
      )}
      <article className="m-body m-body--tight w-m" key={b.id}>
        <button type="button" className={`btn-reset blog-cover w-cover${b.coverFit === 'contain' ? ' blog-cover--contain' : ''}`} onClick={() => lightbox.open(b.title, blogSlides(b), 0, b.site)}>
          {cover ? <img src={cover} alt="" /> : <span className="blog-cover__ph">cover image</span>}
        </button>
        <div className="w-info">
          <span className="w-meta">{b.site.toUpperCase()}  /  {blogDate(b.date)}</span>
          <a className="w-name w-name--post" href={b.href} target="_blank" rel="noopener noreferrer">{b.title}</a>
          {b.quote && <blockquote className="w-quote">{b.quote}</blockquote>}
          <p className="w-line">{firstSentence(b.summary)}</p>
        </div>
        <div className="m-btns m-btns--row">
          <CutCornerButton href={b.href}>READ ON {b.site.toUpperCase()}</CutCornerButton>
          {related && <CutCornerButton onClick={() => go(openProject(related.id, s.projTab))}>VIEW {related.short.toUpperCase()}</CutCornerButton>}
        </div>
        <Contents items={b.sections} />
        {b.images && b.images.length > 0 && <Gallery title={b.title} slides={b.images} className="gallery m-gallery w-gallery" />}
        {lightbox.element}
      </article>
    </>
  );
}

/* --------------------------------------------------------------- profile */

function ProfileMain({ s, go }: Ctx) {
  const lightbox = useLightbox();
  const p = PROFILE;
  return (
    <>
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
              <span className="m-pstat__value"><CountUp value={st.value} /></span>
              <span className="m-pstat__label">{st.label}</span>
              <span className="m-pstat__caption">{st.caption}</span>
            </div>
          ))}
        </div>
        <div className="m-stack6">
          <SectionHeader>CURRENT ROLE</SectionHeader>
          <div className="m-mission">
            <span className="m-gold role-now">{p.now.title}</span>
            <p className="m-para">{p.now.text}</p>
            <CutCornerButton onClick={() => go(openProject('ember', s.projTab))}>VIEW EMBER</CutCornerButton>
          </div>
        </div>
        <div className="m-stack6">
          <SectionHeader>SUMMARY</SectionHeader>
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

function SkillsPane({ s, go }: Ctx) {
  const place = (at: SkillPlace) => {
    if ('project' in at) go(openProject(at.project, s.projTab));
    else if ('experience' in at) go({ screen: 'experience', expTab: 0, expIdx: at.experience });
    else go({ screen: 'experience', expTab: 1, leadIdx: at.leadership });
  };
  return (
    <div className="m-body m-skills">
      <p className="m-skills__hint">Tap a skill to see where I used it.</p>
      <SkillList className="m-skill-list" onPlace={place} />
    </div>
  );
}

/** Profile, with Contact to its left and Skills to its right; the arrows under the title slide across. */
export function ProfileScreen(ctx: Ctx) {
  const { s, go } = ctx;
  const pane = s.profFocus;
  const idx = pane === 'contact' ? 0 : pane === 'skills' ? 2 : 1;
  const to = (f: AppState['profFocus']) => go({ profFocus: f });
  // Each switch slides in from the side it came from.
  const prev = useRef(idx);
  const from = idx > prev.current ? 'right' : idx < prev.current ? 'left' : '';
  useEffect(() => { prev.current = idx; }, [idx]);
  const arrow = (side: 'left' | 'right', label: string, f: AppState['profFocus']) => (
    <button type="button" className={`btn-reset m-pane-btn m-pane-btn--${side}`} onClick={() => to(f)}>
      {side === 'left' && <Icon name="left" />}<span>{label}</span>{side === 'right' && <Icon name="right" />}
    </button>
  );
  return (
    <>
      <Head title={idx === 0 ? 'CONTACT' : idx === 2 ? 'SKILLS' : 'PROFILE'} />
      <div className="m-panes-nav">
        {idx === 1 ? arrow('left', 'Contact', 'contact') : idx === 2 ? arrow('left', 'Profile', '') : <span />}
        {idx === 1 ? arrow('right', 'Skills', 'skills') : idx === 0 ? arrow('right', 'Profile', '') : <span />}
      </div>
      <div className={`m-pane${from ? ` m-pane--from-${from}` : ''}`} key={idx}>
        {idx === 0 ? <div className="m-body"><ContactSection {...ctx} /></div> : idx === 2 ? <SkillsPane {...ctx} /> : <ProfileMain {...ctx} />}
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

export function ContactSection({ s, set }: Ctx) {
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
      <div className="m-contact__body">
        <span className="m-contact__sub">CHANNELS</span>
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
        <span className="m-contact__sub">SEND A MESSAGE</span>
        <form onSubmit={(e) => { e.preventDefault(); send(); }}>
          {FIELDS.map((f, j) => (
            <SettingsRow key={f.key} size="md" label={f.label} selected={s.contactIdx === LINKS.length + j}>
              <input
                className="settings-row__input"
                name={f.key}
                type={f.type}
                autoComplete={f.auto}
                placeholder={f.key === 'message' ? 'Hi Taimoor, ...' : f.key === 'email' ? 'you@mail.com' : 'Your name'}
                value={form[f.key]}
                onFocus={() => set({ contactIdx: LINKS.length + j })}
                onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            </SettingsRow>
          ))}
          <button type="submit" className="btn-reset m-send" disabled={!canSend}>SEND MESSAGE</button>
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
