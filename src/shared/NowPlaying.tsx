import { useEffect, useState, type CSSProperties } from 'react';
import { TRACK, useBackgroundAudio } from './backgroundAudio';

// One bar per letter of the track's name: each sits under its letter, so the bars span the name.
const BARS = TRACK.title.length;
const LEVELS = ' .:|';
const still = '.'.repeat(BARS);

/**
 * Now-playing widget for the background music, drawn like the rest of the terminal UI:
 *      NOW PLAYING
 *   || LET IT HAPPEN
 *      .::|:..::|::.
 * The whole widget is one play/pause button. The equaliser moves only while it plays, and
 * runs under the track's name, one bar per letter.
 */
export function NowPlaying({ className }: { className?: string }) {
  const { playing, toggle } = useBackgroundAudio();
  const [eq, setEq] = useState(still);

  useEffect(() => {
    if (!playing) { setEq(still); return; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) { setEq('|:.|:|.:|:.|:|'.slice(0, BARS)); return; }
    let phase = 0;
    const id = window.setInterval(() => {
      phase += 1;
      let s = '';
      for (let i = 0; i < BARS; i++) {
        // A rolling wave plus noise, so it looks like it follows the music.
        const v = 0.5 + 0.35 * Math.sin(phase * 0.55 + i * 0.9) + 0.35 * (Math.random() - 0.5);
        s += LEVELS[Math.max(1, Math.min(LEVELS.length - 1, Math.round(v * (LEVELS.length - 1))))];
      }
      setEq(s);
    }, 140);
    return () => window.clearInterval(id);
  }, [playing]);

  return (
    <button
      type="button"
      className={`btn-reset now-playing${playing ? ' is-playing' : ''}${className ? ` ${className}` : ''}`}
      onClick={toggle}
      aria-pressed={playing}
      aria-label={playing ? `Pause background music: ${TRACK.title}` : `Play background music: ${TRACK.title}`}
      title={playing ? 'Pause music' : 'Play music'}
    >
      <span className="now-playing__status" aria-hidden>
        <span className="now-playing__now">{playing ? 'NOW PLAYING' : 'PAUSED'}</span>
        <span className="now-playing__hint">
          <span className="now-playing__click">CLICK</span><span className="now-playing__tap">TAP</span>{playing ? ' TO PAUSE' : ' TO PLAY'}
        </span>
      </span>
      <span className="now-playing__btn" aria-hidden>{playing ? '||' : '>'}</span>
      <span className="now-playing__title" aria-hidden>{TRACK.title}</span>
      <span className="now-playing__eq" style={{ '--bars': BARS } as CSSProperties} aria-hidden>
        {[...eq].map((c, i) => <span key={i}>{c}</span>)}
      </span>
    </button>
  );
}
