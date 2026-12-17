import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { NavBar, PlayerBlock, PromptBar, type Prompt } from '../components';
import { desktopGlows } from '../theme/glowLayout';
import { Boot } from '../shared/Boot';
import { bootSeen } from '../shared/bootOnce';
import { VortexBackdrop } from '../shared/VortexBackdrop';
import { NowPlaying } from '../shared/NowPlaying';
import { startBackgroundAudio } from '../shared/backgroundAudio';
import { Scramble } from '../shared/fx';
import { AWARDS, BLOGS, EXPERIENCE, LEADERSHIP, NOMINATIONS, projectById, projectSlides, tabIds } from '../data';
import { ContactOverlay } from '../shared/ContactOverlay';
import {
  DAwards, DBlogs, DExperience, DHome, DLeadership, DProfile, DProjects, DResume,
  type DCtx,
} from './screens';
import {
  D_INITIAL, D_MENU, D_SCENE, D_TITLES, dFromHash, dToHash, skillRows, type DScreen, type DState,
} from './state';

type Phase = 'in' | 'out' | 'pre';

const SCREENS: Record<DScreen, (c: DCtx) => JSX.Element> = {
  home: DHome, profile: DProfile, experience: DExperience, leadership: DLeadership, projects: DProjects,
  awards: DAwards, blogs: DBlogs, resume: DResume,
};


/** The design is a 1440 x 900 layout. It's scaled so it fits the window, and the stage
 *  around it is stretched to fill the rest so backgrounds reach every edge. */
const DESIGN_W = 1440;
const DESIGN_H = 900;
const viewport = () => ({ w: window.innerWidth, h: window.innerHeight });

export function DesktopApp({ grain = true, bootScreen = true }: { grain?: boolean; bootScreen?: boolean }) {
  const [s, setS] = useState<DState>(() => ({ ...D_INITIAL, ...dFromHash(window.location.hash, D_INITIAL) }));
  const [phase, setPhase] = useState<Phase>('in');
  const [vp, setVp] = useState(viewport);
  // Contact is an overlay over whatever page is showing; #/contact links open it over home.
  const [contactOpen, setContactOpen] = useState(() => window.location.hash.startsWith('#/contact'));
  const [loading, setLoading] = useState(() => {
    // Every page load (a refresh too) opens on the boot screen; once per load, so switching
    // between the desktop and phone layouts doesn't bring it back.
    return !!bootScreen && !bootSeen();
  });

  const ref = useRef(s);
  ref.current = s;
  const timer = useRef<number>();

  // Background music: starts on the visitor's first interaction unless they switched it off.
  useEffect(() => { startBackgroundAudio(); }, []);

  useEffect(() => {
    const fit = () => setVp(viewport());
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);


  const set = useCallback((patch: Partial<DState>) => setS((v) => ({ ...v, ...patch })), []);

  const go = useCallback((patch: Partial<DState>) => {
    const next = { ...ref.current, ...patch };
    const hash = dToHash(next);
    if (hash !== window.location.hash) window.history.pushState(null, '', hash);
    if (next.screen === ref.current.screen) { setS(next); return; }
    window.clearTimeout(timer.current);
    setPhase('out');
    timer.current = window.setTimeout(() => {
      setS((v) => ({ ...v, ...patch }));
      setPhase('pre');
      requestAnimationFrame(() => requestAnimationFrame(() => setPhase('in')));
    }, 120);
  }, []);

  const back = useCallback(() => {
    if (ref.current.screen !== 'home') go({ screen: 'home' });
  }, [go]);

  const closeContact = useCallback(() => {
    setContactOpen(false);
    if (window.location.hash.startsWith('#/contact')) window.history.replaceState(null, '', '#/');
  }, []);

  // The nav's Contact button opens the contact overlay over any page.
  const contact = useCallback(() => {
    setContactOpen(true);
  }, [go]);

  const activate = useCallback((mi: number, si: number) => {
    const m = D_MENU[mi];
    set({ menuIdx: mi, subIdx: si });
    switch (m.id) {
      case 'projects': go({ screen: 'projects', projTab: si, projIdx: 0, slideIdx: 0 }); break;
      case 'experience': go({ screen: si === 1 ? 'leadership' : 'experience' }); break;
      case 'about': go({ screen: 'awards', awardIdx: -1 }); break;
      case 'profile': go({ screen: 'profile', profFocus: '' }); break;
      case 'blogs': go({ screen: 'blogs', blogIdx: 0 }); break;
      default: go({ screen: m.id });
    }
  }, [go, set]);

  // Browser back/forward.
  useEffect(() => {
    const sync = () => {
      if (window.location.hash.startsWith('#/components')) return;
      if (window.location.hash.startsWith('#/contact')) setContactOpen(true);
      setS((v) => ({ ...v, ...dFromHash(window.location.hash, v) }));
      setPhase('in');
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('hashchange', sync); };
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Keyboard navigation, ported from the design's onKey handler.
  const live = useRef({ loading, contactOpen, activate, back, go, set });
  live.current = { loading, contactOpen, activate, back, go, set };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const L = live.current;
      const st = ref.current;
      // The boot screen takes the key itself (it starts the music on the way in).
      if (L.loading) return;
      const k = e.key;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const typing = tag === 'input' || tag === 'textarea';
      // The contact overlay takes the keyboard (it closes itself on Esc).
      if (L.contactOpen) return;
      if (k === 'Escape') { e.preventDefault(); if (typing) { (e.target as HTMLElement).blur(); return; } L.back(); return; }
      if (typing && (k === 'ArrowLeft' || k === 'ArrowRight')) return;
      // Profile: Page Down / Page Up slide to the skills and back.
      if (st.screen === 'profile' && !typing && (k === 'PageDown' || k === 'PageUp')) {
        e.preventDefault(); L.go({ profFocus: k === 'PageDown' ? 'skills' : '' }); return;
      }
      const dir = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
      const h = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
      const enter = k === 'Enter';
      if (!dir && !h && !enter) return;
      // Let a focused button/link handle its own Enter.
      if (enter && !typing && e.target instanceof HTMLElement && e.target.closest('button, a')) return;
      e.preventDefault();
      const wrap = (v: number, n: number) => (v + n) % n;
      switch (st.screen) {
        case 'profile':
          // Down on the profile goes to the skills; there, up / down pick a skill.
          if (st.profFocus !== 'skills') { if (dir > 0) L.go({ profFocus: 'skills' }); break; }
          if (dir) L.set({ skillIdx: wrap(st.skillIdx + dir, skillRows().length), skillVal: 0 });
          // Left / right step through where the chosen skill was used.
          if (h) { const n = skillRows()[st.skillIdx].vals.length; L.set({ skillVal: wrap(st.skillVal + h, n) }); }
          break;
        case 'home': {
          const n = D_MENU.length;
          if (dir) L.set({ menuIdx: wrap(st.menuIdx + dir, n), subIdx: 0 });
          const m = D_MENU[st.menuIdx];
          if (h && 'subs' in m) L.set({ subIdx: wrap(st.subIdx + h, m.subs.length) });
          if (enter) L.activate(st.menuIdx, st.subIdx);
          break;
        }
        case 'projects': {
          const ids = tabIds(st.projTab);
          if (!ids.length) break;
          if (dir) L.set({ projIdx: wrap(st.projIdx + dir, ids.length), slideIdx: 0 });
          if (h) {
            const p = projectById(ids[Math.min(st.projIdx, ids.length - 1)]);
            if (p) L.set({ slideIdx: wrap(st.slideIdx + h, projectSlides(p).length) });
          }
          break;
        }
        case 'experience':
          if (dir) L.set({ expIdx: wrap(st.expIdx + dir, EXPERIENCE.length) });
          if (h) L.go({ screen: 'leadership' });
          break;
        case 'leadership':
          if (dir) L.set({ leadIdx: wrap(st.leadIdx + dir, LEADERSHIP.length) });
          if (h) L.go({ screen: 'experience' });
          break;
        case 'awards': if (dir) L.set({ awardIdx: wrap(Math.max(st.awardIdx, dir > 0 ? -1 : 0) + dir, AWARDS.length + NOMINATIONS.length) }); break;
        case 'blogs':
          if (dir) L.set({ blogIdx: wrap(st.blogIdx + dir, BLOGS.length) });
          if (enter) window.open(BLOGS[st.blogIdx].href, '_blank', 'noopener');
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const esc: Prompt = { k: 'Esc', label: 'Home', onClick: back };
  const prompts: Record<DScreen, Prompt[]> = {
    home: [{ k: 'ENTER', label: 'Select', onClick: () => activate(s.menuIdx, s.subIdx) }, { k: '^v', label: 'Navigate' }, { k: '<-->', label: 'Options' }],
    projects: [{ k: '^v', label: 'Project' }, { k: '<-->', label: 'Images' }, esc],
    profile: s.profFocus === 'skills'
      ? [{ k: '^v', label: 'Skill' }, { k: '<-->', label: 'Where used' }, { k: 'PgUp', label: 'Profile', onClick: () => go({ profFocus: '' }) }, esc]
      : [{ k: 'PgDn', label: 'Skills', onClick: () => go({ profFocus: 'skills' }) }, esc],
    experience: [{ k: '^v', label: 'Chapter' }, { k: '<-->', label: 'Leadership', onClick: () => go({ screen: 'leadership' }) }, esc],
    leadership: [{ k: '^v', label: 'Chapter' }, { k: '<-->', label: 'Professional', onClick: () => go({ screen: 'experience' }) }, esc],
    awards: [{ k: '^v', label: 'Open next' }, esc],
    blogs: [{ k: 'ENTER', label: 'Read', onClick: () => window.open(BLOGS[s.blogIdx].href, '_blank', 'noopener') }, ...(BLOGS.length > 1 ? [{ k: '^v', label: 'Post' }] : []), esc],
    resume: [esc],
  };

  const scene = D_SCENE[s.screen];
  const title = s.screen === 'profile' && s.profFocus === 'skills' ? 'SKILLS' : D_TITLES[s.screen];
  const Screen = SCREENS[s.screen];
  const ctx: DCtx = { s, set, go, activate };

  // Fill the window: scale to fit, then grow the stage to cover the leftover space.
  const scale = Math.min(vp.w / DESIGN_W, vp.h / DESIGN_H);
  const stageW = vp.w / scale;
  const stageH = vp.h / scale;
  const gx = (stageW - DESIGN_W) / 2;
  const gy = (stageH - DESIGN_H) / 2;
  const stageStyle = {
    width: stageW, height: stageH, transform: `scale(${scale})`,
    '--gx': `${gx}px`, '--gy': `${gy}px`, ...desktopGlows(s.screen),
  } as CSSProperties;
  const frameStyle: CSSProperties = { left: gx, top: gy };

  return (
    <div className="d-root">
      <div className="d-stage" style={stageStyle} data-phase={phase} data-inner={s.screen !== 'home' || undefined}>
        <div className="d-scene d-scene--a" style={{ opacity: scene === 'A' ? 1 : 0 }} />
        <div className="d-scene d-scene--b" style={{ opacity: scene === 'B' ? 1 : 0 }} />
        <div className="d-scene d-scene--c" style={{ opacity: scene === 'C' ? 1 : 0 }} />
        <VortexBackdrop />
        <div className="d-vignette" />
        <div className="bg-dim" aria-hidden />
        {grain && <div className="d-grain" />}

        <div className="d-frame" style={frameStyle}>
          <NavBar
            className="d-nav"
            onBack={s.screen === 'home' ? undefined : back}
            onContact={contact}
          />

          {title && (
            <>
              <h1 className="d-title"><Scramble text={title} /></h1>
              <div className="d-title-hair" />
            </>
          )}

          <div className="d-player">
            <PlayerBlock
              onClick={() => go({ screen: 'profile', profFocus: '' })}
              hideXp
            />
            {/* The background-music player sits where the quest tracker used to, on home. */}
            {s.screen === 'home' && <NowPlaying className="d-now-playing" />}
          </div>

          <main className="d-content" key={s.screen}>
            <Screen {...ctx} />
          </main>

          <div className="d-prompts"><PromptBar prompts={prompts[s.screen]} /></div>
        </div>

        <ContactOverlay open={contactOpen} onClose={closeContact} />

        {loading && <Boot onDone={() => setLoading(false)} />}
      </div>
    </div>
  );
}
