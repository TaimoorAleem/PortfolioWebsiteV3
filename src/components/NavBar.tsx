import { useBackgroundAudio } from '../shared/backgroundAudio';
import { useTheme } from '../shared/theme';
import { Icon } from './Icons';

/**
 * The bar on every page: a Back button on inner pages, and on the right Contact, the music
 * switch and the light / dark switch. Desktop and phone share it; CSS places it.
 */
export function NavBar({ onBack, backLabel = 'Home', onContact, className }: {
  onBack?: () => void;
  backLabel?: string;
  onContact?: () => void;
  className?: string;
}) {
  const { playing, toggle } = useBackgroundAudio();
  const { theme, toggle: toggleTheme } = useTheme();
  return (
    <nav className={`nav-bar${className ? ` ${className}` : ''}`} aria-label="Page">
      {onBack ? (
        <button type="button" className="btn-reset nav-btn nav-btn--back" onClick={onBack}>
          <Icon name="back" /><span>{backLabel}</span>
        </button>
      ) : <span />}
      <div className="nav-bar__tools">
        {onContact && (
          <button type="button" className="btn-reset nav-btn nav-btn--contact" onClick={onContact}>
            <Icon name="mail" /><span>Contact</span>
          </button>
        )}
        <button
          type="button"
          className="btn-reset nav-btn nav-btn--icon"
          data-music-toggle
          onClick={toggle}
          aria-pressed={!playing}
          aria-label={playing ? 'Mute music' : 'Play music'}
          title={playing ? 'Mute music' : 'Play music'}
        >
          <Icon name={playing ? 'sound' : 'mute'} />
        </button>
        <button
          type="button"
          className="btn-reset nav-btn nav-btn--icon"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          title={theme === 'light' ? 'Dark mode' : 'Light mode'}
        >
          <Icon name={theme === 'light' ? 'moon' : 'sun'} />
        </button>
      </div>
    </nav>
  );
}
