import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import {
  CutCornerButton, ListBar, Meter, SocialIcons, TrophyCount, ListGroupHeader, MenuItem, SettingsRow, Slideshow,
  SubOptionRow,
} from '../components';
import {
  AWARDS, BLOGS, PROFILE_LINKS, EXPERIENCE, LEADERSHIP, LINKS, MEDIA, PROFILE, PROJECT_TABS, RESUME, SKILLS,
  awardSlides, leadershipIndex, blogCover, blogDate, blogSlides, chapterFigures, chapterMeta, chapterSlides, chapterTitle, chapterYears, firstSentence,
  projectAwards, projectById, projectFigures, projectLine, projectLinks, projectSlides, skillPlace, skillUse, tabIds, type Chapter,
} from '../data';
import { AwardLines, Figures, Highlights, Stack } from '../shared/Work';
import { Gallery, Hobbies } from '../shared/Hobbies';
import { useLightbox } from '../shared/Lightbox';
import { NewsPanel } from '../shared/NewsPanel';
import { NowPanel } from '../shared/NowPanel';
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
  { key: 'message', label: 'Message', ph: 'A few lines is plenty', type: 'text' },
] as const;
export type FormKey = (typeof FIELDS)[number]['key'];

interface SlideItem {
  key: string;
  label: string;
  isNew?: boolean;
  featured?: boolean;
  trailing?: ReactNode;
}

/** Vertical ListBar column with the selection highlight sliding between rows. */
function SlideList({ items, sel, width, bold, onHover, onClick }: {
  items: SlideItem[]; sel: number; width: number; bold?: boolean;
  onHover: (i: number) => void; onClick?: (i: number) => void;
}) {
  return (
    <div className="d-list" style={{ width }}>
      <div className="d-slider" style={{ '--sel': sel, width } as CSSProperties} />
      <div className="d-list__items">
        {items.map((it, i) => (
          <ListBar
            key={it.key}
            className={bold ? 'd-bar d-bar--bold' : 'd-bar'}
            style={{ width }}
            label={it.label}
            isNew={it.isNew}
            featured={it.featured}
            trailing={it.trailing}
            selected={i === sel}
            onMouseEnter={() => onHover(i)}
            onClick={() => (onClick ?? onHover)(i)}
          />
        ))}
      </div>
    </div>
  );
}

const Rule = ({ left, height = 560 }: { left: number; height?: number }) => (
  <div className="d-vrule" style={{ left, height }} />
);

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
        <h1 className="d-hero__name">TAIMOOR ALEEM</h1>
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
            label: 'Ember: An XR helmet system for firefighters',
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
        <ol className="w-index" aria-label="Projects">
          {ids.map((id, i) => {
            const q = projectById(id)!;
            const n = projectAwards(id).length;
            return (
              <li key={id}>
                <button
                  type="button"
                  className={i === pi ? 'btn-reset w-index__row is-on' : 'btn-reset w-index__row'}
                  onMouseEnter={() => { if (i !== pi) set({ projIdx: i, slideIdx: 0 }); }}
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
        <ol className="w-index w-index--time" aria-label={tab === 0 ? 'Chapters' : 'Leadership roles'}>
          {list.map((x, i) => (
            <li key={x.name}>
              <button
                type="button"
                className={i === idx ? 'btn-reset w-index__row is-on' : 'btn-reset w-index__row'}
                onMouseEnter={() => { if (i !== idx) pick(i); }}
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
              {role && <span className="w-tag">{role}</span>}
              {rest && <span className="w-meta">{rest}</span>}
            </div>
            {e.btn && <CutCornerButton href={e.btn.href} disabled={!e.btn.href}>{e.btn.label}</CutCornerButton>}
          </div>
          {e.intro && <p className="w-line">{firstSentence(e.intro)}</p>}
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

/* ---------------------------------------------------------------- awards */

export function DAwards({ s, set, go }: DCtx) {
  const openProject = (id: string) => go(openProjectPatch(id, s.projTab));
  const lightbox = useLightbox();
  return (
    <div className="d-screen">
      <div className="d-tabs d-awards__top">
        <div className="d-awards__tab">ON RECORD / {AWARDS.length}</div>
      </div>
      <div className="d-awards">
        <div className="d-award-list" onMouseLeave={() => set({ awardIdx: -1 })}>
          {AWARDS.map((a, i) => {
            const open = i === s.awardIdx;
            const slides = awardSlides(a);
            return (
              <div
                key={`${a.event}-${a.result}`}
                className={`d-award${open ? ' is-open' : ''}${a.highlight ? ' is-top' : ''}`}
                tabIndex={0}
                onMouseEnter={() => set({ awardIdx: i })}
                onFocus={() => set({ awardIdx: i })}
              >
                <div className="d-award__main">
                  <span className="d-award__event">{a.result}</span>
                  <span className="d-award__result">{a.event}</span>
                  <span className="d-award__year">{a.year}</span>
                </div>
                <div className="d-award__more" aria-hidden={!open}>
                  <div className="d-award__more-inner">
                    <button
                      type="button"
                      className="btn-reset d-award__img"
                      tabIndex={open ? 0 : -1}
                      aria-label={`View ${a.event} photos`}
                      onClick={() => lightbox.open(a.event, slides, 0, a.result)}
                    >
                      {slides[0].src ? <img className="d-img" src={slides[0].src} alt={a.event} /> : <span>event photo</span>}
                    </button>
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
      </div>
      {lightbox.element}
    </div>
  );
}

/* ---------------------------------------------------------------- skills */

export function DSkills({ s, set, go }: DCtx) {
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
                    onHover={() => { if (!sel) set({ skillIdx: r.idx, skillVal: 0 }); }}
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

export function DProfile({ s, go }: DCtx) {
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
              <span className="d-pstat__value">{st.value}</span>
              <span className="d-pstat__label">{st.label}</span>
              <span className="d-pstat__caption">{st.caption}</span>
              <Meter lit={st.meter} />
            </div>
          ))}
        </div>

        <div className="d-prof__cols">
          <div className="d-prof__col">
            <span className="section-header">CURRENT ROLE</span>
            <div className="d-mission">
              <span className="d-gold">{p.now.title}</span>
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
  return (
    <div className="d-screen">
      <div style={{ position: 'absolute', left: 80, top: 200 }}>
        <ListGroupHeader>Posts {BLOGS.length}</ListGroupHeader>
        <div style={{ marginTop: 10 }}>
          <SlideList
            width={240}
            sel={s.blogIdx}
            items={BLOGS.map((x) => ({ key: x.id, label: x.short, trailing: x.date.slice(0, 4) }))}
            onHover={(i) => { if (i !== s.blogIdx) set({ blogIdx: i }); }}
          />
        </div>
      </div>
      <Rule left={340} />
      <article className="d-blog" key={b.id}>
        <div className="d-blog__col">
          <button type="button" className={`btn-reset blog-cover${b.coverFit === 'contain' ? ' blog-cover--contain' : ''}`} onClick={() => lightbox.open(b.title, blogSlides(b), 0, b.site)}>
            {cover ? <img src={cover} alt="" /> : <span className="blog-cover__ph">cover image</span>}
            <span className="ss__open-tag">[+] VIEW</span>
          </button>
          <div className="d-stack2">
            <span className="section-header">IN THIS POST</span>
            <ol className="blog-toc">
              {b.sections.map((t) => <li key={t}>{t}</li>)}
            </ol>
          </div>
        </div>
        <div className="d-blog__col d-blog__info">
          <span className="blog-meta">{b.site.toUpperCase()} / {blogDate(b.date)} / {b.sections.length} SECTIONS</span>
          <a className="d-blog__title" href={b.href} target="_blank" rel="noopener noreferrer">{b.title}</a>
          {b.quote && <blockquote className="blog-quote">{b.quote}</blockquote>}
          <p className="d-para">{b.summary}</p>
          <div className="d-brief__btns">
            <CutCornerButton href={b.href}>READ ON {b.site.toUpperCase()}</CutCornerButton>
            {related && (
              <CutCornerButton onClick={() => go(openProjectPatch(related.id, s.projTab))}>VIEW {related.short.toUpperCase()}</CutCornerButton>
            )}
          </div>
          {b.images && b.images.length > 0 && (
            <div className="d-stack2 d-blog__figs">
              <span className="section-header">FIGURES</span>
              <Gallery title={b.title} slides={b.images} className="gallery blog-figs" />
            </div>
          )}
        </div>
        {lightbox.element}
      </article>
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
                placeholder={s.contactIdx === n + j ? f.ph : '-'}
                value={form[f.key]}
                onFocus={() => set({ contactIdx: n + j })}
                onChange={(e) => setField(f.key, e.target.value)}
              />
            </SettingsRow>
          ))}
          <button
            type="submit"
            className={`btn-reset d-send${s.contactIdx === n + FIELDS.length ? ' is-selected' : ''}`}
            onMouseEnter={() => set({ contactIdx: n + FIELDS.length })}
          >
            SEND TRANSMISSION
          </button>
        </form>
      </div>
    </div>
  );
}
