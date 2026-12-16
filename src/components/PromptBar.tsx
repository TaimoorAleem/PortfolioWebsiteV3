import type { ReactNode } from 'react';
import { Icon } from './Icons';

export interface Prompt {
  k: string;
  label: string;
  onClick?: () => void;
}

/** The key, drawn as keycaps: arrows as arrow icons, so "^v" reads as the up and down keys. */
function Keys({ k }: { k: string }): ReactNode {
  if (k === '^v') return <><kbd className="prompt__cap"><Icon name="up" size={12} /></kbd><kbd className="prompt__cap"><Icon name="down" size={12} /></kbd></>;
  if (k === '<-->') return <><kbd className="prompt__cap"><Icon name="left" size={12} /></kbd><kbd className="prompt__cap"><Icon name="right" size={12} /></kbd></>;
  return <kbd className="prompt__cap prompt__cap--word">{k === 'ENTER' ? 'Enter' : k}</kbd>;
}

/** Desktop key-prompt strip (Enter Select, Esc Back...). */
export function PromptBar({ prompts }: { prompts: Prompt[] }) {
  return (
    <div className="prompt-bar">
      {prompts.map((p) => (
        <button
          key={p.k + p.label}
          type="button"
          className={`btn-reset prompt${p.onClick ? ' is-action' : ''}`}
          onClick={p.onClick}
          tabIndex={p.onClick ? undefined : -1}
        >
          <span className="prompt__key"><Keys k={p.k} /></span>{p.label}
        </button>
      ))}
    </div>
  );
}

/** Mobile bottom bar: a Back control on inner screens, or the (c) line on the home screen. */
export function MobilePromptBar({ onBack }: { onBack?: () => void }) {
  return (
    <footer className="m-footer">
      {onBack ? (
        <button type="button" className="btn-reset m-footer__back" onClick={onBack}>
          <Icon name="back" />Back to home
        </button>
      ) : (
        <span className="m-footer__copy">(c) 2026</span>
      )}
    </footer>
  );
}
