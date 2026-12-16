import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import { pointerHover } from '../shared/hover';
import {
  CutCornerButton, Icon, SocialIcons, TrophyCount, MenuItem, SettingsRow, Slideshow,
  SubOptionRow,
} from '../components';
import {
  AWARDS, BLOGS, PROFILE_LINKS, EXPERIENCE, LEADERSHIP, LINKS, MEDIA, NOMINATIONS, PROFILE, PROJECT_TABS, RESUME,
  SKILLS, awardSlides, experienceIndex, leadershipIndex, blogCover, blogDate, blogSlides, chapterFigures, chapterMeta, chapterSlides, chapterTitle, chapterYears, firstSentence,
  projectAwards, projectById, projectFigures, projectLine, projectLinks, projectSlides, skillPlace, skillUse, tabIds, type Chapter,
} from '../data';
import { AwardLines, Contents, Figures, Highlights, Stack } from '../shared/Work';
import { Gallery, Hobbies } from '../shared/Hobbies';
import { useLightbox } from '../shared/Lightbox';
import { NewsPanel } from '../shared/NewsPanel';
import { NowPanel } from '../shared/NowPanel';
import { CountUp, Scramble, useProximity } from '../shared/fx';
import { D_MENU, EXP_TABS, openProjectPatch, skillRows, titleCase, type DState } from './state';

export interface DCtx {
  s: DState;
  set: (patch: Partial<DState>) => void;
  go: (patch: Partial<DState>) => void;
  activate: (mi: number, si: number) => void;
  openLink: (i: number) => void;
  send: () => void;
  form: Record<FormKey, string>;
  setField: (k: FormKey, v: string) => void;
}

export const FIELDS = [
  { key: 'name', label: 'Name', ph: 'Your name', type: 'text' },
  { key: 'email', label: 'Email', ph: 'you@company.com', type: 'email' },
  { key: 'message', label: 'Message', ph: 'Hi Taimoor, ...', type: 'text' },
] as const;
export type FormKey = (typeof FIELDS)[number]['key'];

/* ------------------------------------------------------------------ home */

/** Index of the option pill closest to the cursor horizontally. */
function pillUnderCursor(e: MouseEvent<HTMLElement>): number {
  const pills = e.currentTarget.closest('.d-menu__item')?.querySelectorAll('.sub-opt') ?? [];
  let best = 0;
  let bestD = Infinity;
  pills.forEach((p, j) => {
    const r = p.getBoundingClientRect();
    const d = e.clientX < r.left ? r.left - e.clientX : e.clientX > r.right ? e.clientX - r.right : 0;
    if (d < bestD) { bestD = d; best = j; }
  });
  return best;
}

export function DHome({ s, set, activate, go }: DCtx) {
  return (
    <div className="d-screen">
      <NowPanel
        className="d-news"
        onOpen={(n) => go(n.project ? openProjectPatch(n.project, s.projTab) : n.experience !== undefined ? { screen: 'experience', expIdx: n.experience } : { screen: 'leadership', leadIdx: n.leadership ?? 0 })}
      />

      <div className="d-hero">
        <h1 className="d-hero__name"><Scramble text="TAIMOOR ALEEM" duration={700} once="ta_fx_name" /></h1>
        <div className="d-hero__roles">
          <span>SOFTWARE ENGINEER</span>
          <span className="d-hero__sep" aria-hidden>/</span>
          <span>COMMUNITY BUILDER</span>
        </div>
      </div>

      <nav className="d-menu" aria-label="Main">
        {D_MENU.map((m, i) => {
          const f = i === s.menuIdx;
          const subs = 'subs' in m ? m.subs : null;
          // Over the word itself, highlight whichever option sits under the cursor.
          const track = (e: MouseEvent<HTMLElement>) => {
            const j = subs ? pillUnderCursor(e) : 0;
            if (s.menuIdx !== i || s.subIdx !== j) set({ menuIdx: i, subIdx: j });
          };
          return (
            <div key={m.id} className="d-menu__item">
              <div className="d-menu__row" onMouseMove={track} onMouseEnter={track}>
                <MenuItem
                  label={m.label}
                  focused={f}
                  special={'special' in m}
                  isNew={'isNew' in m}
                  onClick={() => activate(i, f ? s.subIdx : 0)}
                />
              </div>
              {/* Every item gets the (collapsed) options row so spacing stays even, as in the design. */}
              <div className="d-menu__subs" style={{ height: f && subs ? 34 : 0 }} aria-hidden={!(f && subs)}>
                {subs && (
                  <SubOptionRow
                    label={`${m.label} options`}
                    options={[...subs]}
                    selected={f ? s.subIdx : -1}
                    onSelect={(j) => activate(i, j)}
                  />
                )}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Latest news: the same list grammar as NOW above, so the two blocks read as one voice. */}
      <NewsPanel
        className="d-latest"
        title="LATEST"
        mark="*"
        label="Latest"
        items={[
          {
            label: 'Ember: Award winning XR helmet system for firefighters',
            img: MEDIA.latest ? { src: MEDIA.latest, alt: 'Ember team' } : undefined,
            onOpen: () => go(openProjectPatch('ember', s.projTab)),
          },
          {
            label: "BearHacks 2026: Mississauga's largest hackathon",
            img: MEDIA.bearhacks ? { src: MEDIA.bearhacks, alt: '' } : undefined,
            onOpen: () => go({ screen: 'leadership', leadIdx: leadershipIndex('BearHacks 2026') }),
          },
          {
            label: 'AI Cricket Coach: First Place Capstone',
            img: MEDIA.cricket ? { src: MEDIA.cricket, alt: '' } : undefined,
            onOpen: () => go(openProjectPatch('cricket', s.projTab)),
          },
        ]}
      />

      <div className="d-sig">
        <span>(c) 2026 Taimoor Aleem</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- projects */

export function DProjects({ s, set, go }: DCtx) {
  const ids = tabIds(s.projTab);
  const pi = Math.min(s.projIdx, Math.max(0, ids.length - 1));
  const p = ids.length ? projectById(ids[pi])! : null;
  const lightbox = useLightbox();
  const prox = useProximity<HTMLOListElement>();
  return (
    <div className="d-screen">
      <div className="d-tabs">
        <SubOptionRow
          label="Project type"
          options={PROJECT_TABS.map((t, i) => `${t.label} | ${tabIds(i).length}`)}
          selected={s.projTab}
          onSelect={(i) => set({ projTab: i, projIdx: 0, slideIdx: 0 })}
        />
      </div>
      <div className="w-page">
        {/* The index: numbered names, the chosen one marked like the home menu. */}
        <ol className="w-index" aria-label="Projects" ref={prox}>
          {ids.map((id, i) => {
            const q = projectById(id)!;
            const n = projectAwards(id).length;
            return (
              <li key={id}>
                <button
                  type="button"
                  className={i === pi ? 'btn-reset w-index__row is-on' : 'btn-reset w-index__row'}
                  onClick={() => set({ projIdx: i, slideIdx: 0 })}
                >
                  <span className="w-index__num">{String(i + 1).padStart(2, '0')}</span>
                  <span className="w-index__name">{q.short}</span>
                  {q.isNew && <span className="list-bar__new">NEW</span>}
                  {n > 0 && <TrophyCount n={n} />}
                </button>
              </li>
            );
          })}
        </ol>
        {p ? (
          <div className="w-main" key={p.id}>
            <div className="w-hero">
              <div className="w-media">
                <Slideshow
                  contain
                  slides={projectSlides(p)}
                  index={s.slideIdx}
                  onIndex={(i) => set({ slideIdx: i })}
                  onOpen={(i) => lightbox.open(p.short, projectSlides(p), i, p.gold)}
                />
              </div>
              <div className="w-info">
                <h2 className="w-name">{p.short}</h2>
                <span className="w-tag">{p.gold}</span>
                <p className="w-line">{projectLine(p)}</p>
                <AwardLines id={p.id} onOpen={(i) => go({ screen: 'awards', awardIdx: i })} />
                <div className="w-btns">
                  {projectLinks(p).map((b) => <CutCornerButton key={b.label} href={b.href}>{b.label}</CutCornerButton>)}
                </div>
              </div>
            </div>
            <Figures items={projectFigures(p)} />
            <Highlights label="FEATURES" items={p.cards} />
            <Stack items={p.stack} />
            {lightbox.element}
          </div>
        ) : (
          <div className="w-main"><span className="d-pending">NO PROJECTS IN THIS TAB YET</span></div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------- experience / leadership */

function DChapters({ set, go, list, idx, tab }: DCtx & { list: Chapter[]; idx: number; tab: 0 | 1 }) {
  const e = list[idx];
  const pick = (i: number) => set(tab === 0 ? { expIdx: i } : { leadIdx: i });
  const { role, rest } = chapterMeta(e);
  const photos = chapterSlides(e);
  const prox = useProximity<HTMLOListElement>();
  return (
    <div className="d-screen">
      <div className="d-tabs">
        <SubOptionRow
          label="Experience type"
          options={EXP_TABS}
          selected={tab}
          onSelect={(i) => { if (i !== tab) go({ screen: i === 0 ? 'experience' : 'leadership' }); }}
        />
      </div>
      <div className="w-page">
        {/* The timeline: one node per chapter, newest first. */}
        <ol className="w-index w-index--time" aria-label={tab === 0 ? 'Chapters' : 'Leadership roles'} ref={prox}>
          {list.map((x, i) => (
            <li key={x.name}>
              <button
                type="button"
                className={i === idx ? 'btn-reset w-index__row is-on' : 'btn-reset w-index__row'}
                onClick={() => pick(i)}
              >
                <span className="w-index__node" aria-hidden>{i === idx ? '@' : 'o'}</span>
                <span className="w-index__name">{chapterTitle(x)}</span>
                <span className="w-index__year">{chapterYears(x)}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="w-main" key={`${tab}-${idx}`}>
          <div className="w-head">
            <span className="w-logo" aria-hidden>
              {e.logo ? <img src={e.logo} alt="" /> : <span>{e.company.charAt(0)}</span>}
            </span>
            <div className="w-head__text">
              <h2 className={e.company.length > 22 ? 'w-name w-name--long' : 'w-name'}>{e.company}</h2>
              {e.soon && <span className="w-soon">COMING SOON</span>}
            {role && <span className="w-tag">{role}</span>}
              {rest && <span className="w-meta">{rest}</span>}
            </div>
            {e.btn && <CutCornerButton href={e.btn.href} disabled={!e.btn.href}>{e.btn.label}</CutCornerButton>}
          </div>
          {e.intro && <p className="w-line">{firstSentence(e.intro)}</p>}
          {e.call && <p className="w-line w-call">{e.call.text} <a href={e.call.href}>{e.call.link}</a></p>}
          <Figures items={chapterFigures(e)} />
          <Highlights label={e.section} items={e.cards.filter(([t]) => t !== '-')} />
          {e.events?.length ? (
            <div className="w-events">
              <span className="w-label">EVENTS ORGANIZED / {e.events.length}</span>
              <ol className="w-events__list">
                {e.events.map((ev) => (
                  <li key={ev.name + ev.date}>
                    <span className="w-events__date">{ev.date}</span>
                    {ev.href
                      ? <a className="w-events__name" href={ev.href} target="_blank" rel="noreferrer" title={ev.note}>{ev.name}</a>
                      : <span className="w-events__name" title={ev.note}>{ev.name}</span>}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {photos.length > 0 && <Gallery title={e.company} slides={photos} className="gallery w-gallery" />}
        </div>
      </div>
    </div>
  );
}

export const DExperience = (c: DCtx) => <DChapters {...c} list={EXPERIENCE} idx={c.s.expIdx} tab={0} />;
export const DLeadership = (c: DCtx) => <DChapters {...c} list={LEADERSHIP} idx={c.s.leadIdx} tab={1} />;

/* ---------------------------------------------------------- achievements */

export function DAwards({ s, set, go }: DCtx) {
  const openProject = (id: string) => go(openProjectPatch(id, s.projTab));
  const lightbox = useLightbox();
  // Rows open on click (and close on a second click); the chevron shows which way.
  const toggle = (i: number) => set({ awardIdx: s.awardIdx === i ? -1 : i });
  const nomBase = AWARDS.length;
  return (
    <div className="d-screen">
      <div className="d-tabs d-awards__top">
        <div className="d-awards__tab"><span>ON RECORD / <CountUp value={String(AWARDS.length + NOMINATIONS.length)} /></span></div>
      </div>
      <div className="d-awards">
        <p className="d-awards__hint">Click a row for the story.</p>
        <span className="section-header">AWARDS / {AWARDS.length}</span>
        <div className="d-award-list" style={{ '--n': AWARDS.length } as CSSProperties}>
          {AWARDS.map((a, i) => {
            const open = i === s.awardIdx;
            const slides = awardSlides(a);
            return (
              <div key={`${a.event}-${a.result}`} className={`d-award${open ? ' is-open' : ''}${a.highlight ? ' is-top' : ''}`}>
                <button type="button" className="btn-reset d-award__main" aria-expanded={open} onClick={() => toggle(i)}>
                  <span className="d-award__event">{a.result}{a.isNew && <span className="list-bar__new award-new">NEW</span>}</span>
                  <span className="d-award__result">{a.event}</span>
                  <span className="d-award__year">{a.year}</span>
                  <Icon name="chevron" className="d-award__chev" />
                </button>
                <div className="d-award__more" aria-hidden={!open}>
                  <div className="d-award__more-inner">
                    {a.images?.length ? (
                      <button
                        type="button"
                        className="btn-reset d-award__img"
                        tabIndex={open ? 0 : -1}
                        aria-label={`View ${a.event} photos`}
                        onClick={() => lightbox.open(a.event, slides, 0, a.result)}
                      >
                        <img className="d-img" src={slides[0].src} alt={a.event} />
                      </button>
                    ) : null}
                    <div className="d-award__detail">
                      <p className="d-para">{a.details}</p>
                      {a.project && (
                        <CutCornerButton onClick={() => openProject(a.project!)}>VIEW {projectById(a.project)?.short.toUpperCase()}</CutCornerButton>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <span className="section-header d-awards__noms">NOMINATIONS / {NOMINATIONS.length}</span>
        <div className="d-award-list">
          {NOMINATIONS.map((n, j) => {
            const i = nomBase + j;
            const open = i === s.awardIdx;
            return (
              <div key={n.title} className={`d-award d-award--nom${open ? ' is-open' : ''}`}>
                <button type="button" className="btn-reset d-award__main" aria-expanded={open} onClick={() => toggle(i)}>
                  <span className="d-award__event">{n.title}</span>
                  <span className="d-award__result">{n.by}</span>
                  <span className="d-award__year">{n.year}</span>
                  <Icon name="chevron" className="d-award__chev" />
                </button>
                <div className="d-award__more" aria-hidden={!open}>
                  <div className="d-award__more-inner">
                    <div className="d-award__detail">
                      <p className="d-para">{n.details}</p>
                      {n.leadership && (
                        <CutCornerButton onClick={() => go({ screen: 'leadership', leadIdx: leadershipIndex(n.leadership!) })}>VIEW {n.leadership.toUpperCase()}</CutCornerButton>
                      )}
                      {n.experience && (
                        <CutCornerButton onClick={() => go({ screen: 'experience', expIdx: experienceIndex(n.experience!) })}>VIEW {n.experience}</CutCornerButton>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {lightbox.element}
    </div>
  );
}

/* ---------------------------------------------------------------- skills */

function DSkillsPane({ s, set, go }: DCtx) {
  // A "used in" name opens that project or chapter.
  const open = (v: string) => {
    const at = skillPlace(v);
    if (!at) return;
    if ('project' in at) go(openProjectPatch(at.project, s.projTab));
    else if ('experience' in at) go({ screen: 'experience', expIdx: at.experience });
    else go({ screen: 'leadership', leadIdx: at.leadership });
  };
  const rows = skillRows();
  const sr = rows[s.skillIdx];
  const cur = sr.vals[s.skillVal % sr.vals.length];
  // Keep the selected row in view inside the 570px window.
  let flat = 0, y = 0, selY = 0;
  const groups = SKILLS.map(([g, list]) => {
    y += 30;
    const out = { g, rows: list.map(([name, vals]) => { const idx = flat++; if (idx === s.skillIdx) selY = y; y += 32; return { idx, name, vals }; }) };
    y += 14;
    return out;
  });
  const scroll = -Math.max(0, Math.min(y - 570, selY - 300));
  const cycle = (d: number) => set({ skillVal: (s.skillVal + d + sr.vals.length) % sr.vals.length });

  return (
    <div className="d-screen">
      <div className="d-skills">
        <div className="d-skills__inner" style={{ transform: `translateY(${scroll}px)` }}>
          {groups.map(({ g, rows: rs }) => (
            <div key={g} style={{ display: 'flex', flexDirection: 'column', marginBottom: 14 }}>
              <span className="section-header" style={{ paddingBottom: 5, marginBottom: 4 }}>{g}</span>
              {rs.map((r) => {
                const sel = r.idx === s.skillIdx;
                return (
                  <SettingsRow
                    key={r.name}
                    label={r.name}
                    selected={sel}
                    value={sel ? r.vals[s.skillVal % r.vals.length] : r.vals.join(', ')}
                    onPrev={() => cycle(-1)}
                    onNext={() => cycle(1)}
                    onClick={() => { if (!sel) set({ skillIdx: r.idx, skillVal: 0 }); }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="d-skill-panel" key={s.skillIdx}>
        <div className="d-stack2">
          <span className="d-h30">{sr.name}</span>
          <span className="d-blue">{titleCase(sr.group)}</span>
        </div>
        {sr.vals.map((v) => (
          <p key={v} className="d-skill-para" style={{ opacity: v === cur ? 1 : 0.5 }}>
            {skillPlace(v)
              ? <button type="button" className="btn-reset seg-link d-skill-place" onClick={() => open(v)}>{v}</button>
              : <span className="d-hl" style={{ fontWeight: 600 }}>{v}</span>}
            : {skillUse(sr.name, v)}
          </p>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- profile */

function DProfileMain({ s, go }: DCtx) {
  const lightbox = useLightbox();
  const p = PROFILE;
  return (
    <div className="d-screen">
      <div className="d-id">
        {MEDIA.portrait ? (
          <button type="button" className="btn-reset d-id__portrait is-zoom" aria-label="View photo" onClick={() => lightbox.open(p.name, [{ src: MEDIA.portrait, label: p.name }], 0)}>
            <img className="d-img" src={MEDIA.portrait} alt={p.name} />
          </button>
        ) : (
          <div className="d-id__portrait"><span>portrait</span></div>
        )}
        <span className="d-id__name">{p.name}</span>
        <span className="d-blue">{p.role}</span>
        <span className="d-id__status"><span className="d-id__dot" />{p.status}</span>
        <SocialIcons links={PROFILE_LINKS} />
      </div>

      <div className="d-prof">
        {p.bio && <p className="d-prof__bio">{p.bio}</p>}

        <div className="d-prof__stats">
          {p.stats.map((st) => (
            <div key={st.label} className="d-pstat">
              <span className="d-pstat__value"><CountUp value={st.value} /></span>
              <span className="d-pstat__label">{st.label}</span>
              <span className="d-pstat__caption">{st.caption}</span>
            </div>
          ))}
        </div>

        <div className="d-prof__cols">
          <div className="d-prof__col">
            <span className="section-header">CURRENT ROLE</span>
            <div className="d-mission">
              <span className="d-gold role-now">{p.now.title}</span>
              <p className="d-para">{p.now.text}</p>
              <CutCornerButton onClick={() => go(openProjectPatch('ember', s.projTab))}>VIEW EMBER</CutCornerButton>
            </div>
          </div>
          <div className="d-prof__col">
            <span className="section-header">SUMMARY</span>
            <div>
              {p.facts.map(([k, v]) => <SettingsRow key={k} label={k} value={v} />)}
            </div>
          </div>
        </div>

        <div className="d-prof__col">
          <span className="section-header">HOBBIES &amp; INTERESTS</span>
          <Hobbies />
        </div>
      </div>
    </div>
  );
}

/** An arrow on the page's edge that slides the profile over to the next page. */
function EdgeArrow({ side, label, onClick }: { side: 'left' | 'right'; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`btn-reset d-edge d-edge--${side}`} onClick={onClick} aria-label={`Go to ${label}`}>
      <Icon name={side} size={22} />
      <span className="d-edge__label">{label}</span>
    </button>
  );
}

/**
 * Profile, with Contact on its left and Skills on its right: three pages side by side.
 * The edge arrows (and the left / right keys) slide the whole screen across.
 */
export function DProfile(c: DCtx) {
  const pane = c.s.profFocus;
  const idx = pane === 'contact' ? 0 : pane === 'skills' ? 2 : 1;
  const to = (f: DState['profFocus']) => c.go({ profFocus: f });
  return (
    <div className="d-screen d-panes">
      <div className="d-panes__track" style={{ transform: `translateX(${-idx * 1440}px)` }}>
        <div className={idx === 0 ? 'd-pane is-on' : 'd-pane'} aria-hidden={idx !== 0}><DContact {...c} /></div>
        <div className={idx === 1 ? 'd-pane is-on' : 'd-pane'} aria-hidden={idx !== 1}><DProfileMain {...c} /></div>
        <div className={idx === 2 ? 'd-pane is-on' : 'd-pane'} aria-hidden={idx !== 2}><DSkillsPane {...c} /></div>
      </div>
      {idx === 1 && <EdgeArrow side="left" label="Contact" onClick={() => to('contact')} />}
      {idx === 1 && <EdgeArrow side="right" label="Skills" onClick={() => to('skills')} />}
      {idx === 0 && <EdgeArrow side="right" label="Profile" onClick={() => to('')} />}
      {idx === 2 && <EdgeArrow side="left" label="Profile" onClick={() => to('')} />}
    </div>
  );
}

/* ---------------------------------------------------------------- resume */

export function DResume(_: DCtx) {
  const r = RESUME;
  return (
    <div className="d-screen">
      <div className="d-resume">
        <div className="d-resume__head">
          <div className="d-stack2">
            {r.label && <span className="d-h30">{r.label}</span>}
            {r.note && <span className="d-para">{r.note}</span>}
          </div>
          <div className="d-resume__btns">
            <CutCornerButton href={r.download}>DOWNLOAD PDF</CutCornerButton>
            <CutCornerButton href={r.view}>OPEN IN DRIVE</CutCornerButton>
          </div>
        </div>
        <div className="d-resume__viewer">
          <iframe title="Resume" src={r.inline} />
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- blogs */

export function DBlogs({ s, set, go }: DCtx) {
  const b = BLOGS[s.blogIdx] ?? BLOGS[0];
  const lightbox = useLightbox();
  const cover = blogCover(b);
  const related = b.project ? projectById(b.project) : undefined;
  const prox = useProximity<HTMLOListElement>();
  return (
    <div className="d-screen">
      <div className="w-page">
        <ol className="w-index" aria-label="Posts" ref={prox}>
          {BLOGS.map((x, i) => (
            <li key={x.id}>
              <button
                type="button"
                className={i === s.blogIdx ? 'btn-reset w-index__row is-on' : 'btn-reset w-index__row'}
                onClick={() => set({ blogIdx: i })}
              >
                <span className="w-index__num">{String(i + 1).padStart(2, '0')}</span>
                <span className="w-index__name">{x.short}</span>
                <span className="w-index__year">{x.date.slice(0, 4)}</span>
              </button>
            </li>
          ))}
        </ol>
        <article className="w-main" key={b.id}>
          <div className="w-hero">
            <button type="button" className={`btn-reset blog-cover w-cover${b.coverFit === 'contain' ? ' blog-cover--contain' : ''}`} onClick={() => lightbox.open(b.title, blogSlides(b), 0, b.site)}>
              {cover ? <img src={cover} alt="" /> : <span className="blog-cover__ph">cover image</span>}
            </button>
            <div className="w-info">
              <span className="w-meta">{b.site.toUpperCase()}  /  {blogDate(b.date)}</span>
              <a className="w-name w-name--post" href={b.href} target="_blank" rel="noopener noreferrer">{b.title}</a>
              {b.quote && <blockquote className="w-quote">{b.quote}</blockquote>}
              <p className="w-line">{firstSentence(b.summary)}</p>
              <div className="w-btns">
                <CutCornerButton href={b.href}>READ ON {b.site.toUpperCase()}</CutCornerButton>
                {related && <CutCornerButton onClick={() => go(openProjectPatch(related.id, s.projTab))}>VIEW {related.short.toUpperCase()}</CutCornerButton>}
              </div>
            </div>
          </div>
          <Contents items={b.sections} />
          {b.images && b.images.length > 0 && <Gallery title={b.title} slides={b.images} className="gallery w-gallery" />}
          {lightbox.element}
        </article>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- contact */

export function DContact({ s, set, send, form, setField }: DCtx) {
  const n = LINKS.length;
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  // Keyboard selection onto a field focuses its input.
  useEffect(() => {
    const j = s.contactIdx - n;
    if (j >= 0 && j < FIELDS.length) refs.current[j]?.focus();
  }, [s.contactIdx, n]);

  return (
    <div className="d-screen">
      <div className="d-contact">
        <span className="section-header" style={{ paddingBottom: 5, marginBottom: 4 }}>CHANNELS</span>
        {LINKS.map((l, i) => (
          <SettingsRow
            key={l.label}
            label={l.label}
            gold={l.gold}
            value={l.value}
            selected={s.contactIdx === i}
            href={l.href}
            onHover={() => set({ contactIdx: i })}
            onClick={() => set({ contactIdx: i })}
          />
        ))}
        <span className="section-header" style={{ paddingBottom: 5, margin: '22px 0 4px' }}>SEND A MESSAGE</span>
        <form onSubmit={(e) => { e.preventDefault(); send(); }}>
          {FIELDS.map((f, j) => (
            <SettingsRow key={f.key} label={f.label} className="d-field" selected={s.contactIdx === n + j} onHover={() => set({ contactIdx: n + j })}>
              <input
                ref={(el) => { refs.current[j] = el; }}
                className="settings-row__input"
                name={f.key}
                type={f.type}
                placeholder={f.ph}
                value={form[f.key]}
                onFocus={() => set({ contactIdx: n + j })}
                onChange={(e) => setField(f.key, e.target.value)}
              />
            </SettingsRow>
          ))}
          <button
            type="submit"
            className={`btn-reset d-send${s.contactIdx === n + FIELDS.length ? ' is-selected' : ''}`}
            onMouseEnter={pointerHover(() => set({ contactIdx: n + FIELDS.length }))}
          >
            SEND MESSAGE
          </button>
        </form>
      </div>
    </div>
  );
}
