import { useEffect, useRef, useState } from 'react';
import { HOBBIES, HOBBY_PHOTOS, hobbySlides } from '../data';
import { useLightbox } from './Lightbox';
import { youTubeThumb } from '../components';
import { muteWhileAway } from './backgroundAudio';

/** Hobby tiles. Photo hobbies open a slideshow overlay; link hobbies open the site in a new tab. */
export function Hobbies({ className = 'hobbies' }: { className?: string }) {
  const lightbox = useLightbox();
  return (
    <>
      <div className={className}>
        {HOBBIES.map((h) => {
          const body = (
            <>
              <span className="hobby__label">{h.label}</span>
              {h.detail && <span className="hobby__detail">{h.detail}</span>}
              {h.items && (
                <span className="hobby__items">
                  {h.items.map((it) => (it.href ? (
                    <a key={it.name} href={it.href} target="_blank" rel="noreferrer" title={it.site}>{it.name} -{'>'}</a>
                  ) : <span key={it.name}>{it.name}</span>))}
                </span>
              )}
              {(h.site || HOBBY_PHOTOS) && (
                <span className="hobby__kind">
                  {h.site ? (h.href ? `${h.site} ->` : 'link coming soon') : 'photos >'}
                </span>
              )}
            </>
          );
          if (h.site) {
            return h.href
              ? <a key={h.label} className="hobby" href={h.href} target="_blank" rel="noreferrer" onClick={h.mutesMusic ? muteWhileAway : undefined}>{body}</a>
              : <div key={h.label} className="hobby is-disabled">{body}</div>;
          }
          if (!HOBBY_PHOTOS) return <div key={h.label} className="hobby is-plain">{body}</div>;
          return (
            <button key={h.label} type="button" className="btn-reset hobby" onClick={() => lightbox.open(h.label, hobbySlides(h), 0, h.detail)}>
              {body}
            </button>
          );
        })}
      </div>
      {lightbox.element}
    </>
  );
}

/**
 * A row of photo thumbnails; each opens the full-screen viewer at that photo. The row scrolls
 * sideways by the wheel, by dragging it with the mouse, by touch, and by the small < > arrows
 * at its ends (each shown only while there is more that way). No scrollbar.
 */
export function Gallery({ title, slides, className = 'gallery' }: { title: string; slides: { src?: string; label: string; video?: string }[]; className?: string }) {
  const lightbox = useLightbox();
  const strip = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ back: false, on: false });

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEnds((v) => {
        const back = el.scrollLeft > 2, on = el.scrollLeft < max - 2;
        return v.back === back && v.on === on ? v : { back, on };
      });
    };
    // The wheel scrolls the row while it can go further that way; then the page takes over.
    const onWheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0 || (d < 0 && el.scrollLeft <= 0) || (d > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += d * (e.deltaMode === 1 ? 32 : 1);
    };
    // Mouse drag: past a few pixels it pans the row, and the click that ends it opens nothing.
    let startX = 0, startLeft = 0, down = false, dragged = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; dragged = false; startX = e.clientX; startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!dragged && Math.abs(dx) > 4) { dragged = true; el.classList.add('is-dragging'); }
      if (dragged) { el.scrollLeft = startLeft - dx; e.preventDefault(); }
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      el.classList.remove('is-dragging');
    };
    const onClick = (e: MouseEvent) => {
      if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
    };
    const stopNativeDrag = (e: DragEvent) => e.preventDefault();
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    el.addEventListener('click', onClick, true);
    el.addEventListener('dragstart', stopNativeDrag);
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', measure);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      el.removeEventListener('click', onClick, true);
      el.removeEventListener('dragstart', stopNativeDrag);
    };
  }, [slides.length]);

  const page = (dir: number) => {
    const el = strip.current;
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.8), behavior: 'smooth' });
  };

  return (
    <>
      <div className="gal">
        <div className={className} ref={strip}>
          {slides.map((s, i) => (
            <button key={i} type="button" className="btn-reset gallery__thumb" aria-label={`View ${s.label}`} onClick={() => lightbox.open(title, slides, i)}>
              {s.video
                ? <><img src={youTubeThumb(s.video)} alt={s.label} loading="lazy" /><span className="gallery__play" aria-hidden>{'>'}</span></>
                : s.src ? <img src={s.src} alt={s.label} loading="lazy" /> : <span>{s.label}</span>}
            </button>
          ))}
        </div>
        <button type="button" className={`btn-reset gal__arrow gal__arrow--back${ends.back ? ' is-on' : ''}`} aria-label="Scroll back" tabIndex={ends.back ? 0 : -1} onClick={() => page(-1)}>{'<'}</button>
        <button type="button" className={`btn-reset gal__arrow gal__arrow--on${ends.on ? ' is-on' : ''}`} aria-label="Scroll on" tabIndex={ends.on ? 0 : -1} onClick={() => page(1)}>{'>'}</button>
      </div>
      {lightbox.element}
    </>
  );
}
