import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { cls } from './cls';
import { pointerHover } from '../shared/hover';

interface ListBarProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  isNew?: boolean;
  featured?: boolean;
  /** Right-aligned meta (e.g. a count). */
  trailing?: ReactNode;
  state?: 'hover';
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  onMouseEnter?: () => void;
}

export const ListBar = forwardRef<HTMLButtonElement, ListBarProps>(function ListBar(
  { label, selected, disabled, isNew, featured, trailing, state, className, style, onClick, onMouseEnter },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cls('btn-reset list-bar', selected && 'is-selected', featured && 'is-featured', className)}
      style={style}
      data-state={state}
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      onMouseEnter={pointerHover(onMouseEnter)}
    >
      {/* The marker column is two cells wide on every row, so selection
          changes a row's colour and never its position. */}
      <span className="list-bar__mark" aria-hidden>{selected ? '>' : featured ? '*' : '\u00a0'}</span>
      <span>{label}</span>
      {isNew && <span className="list-bar__new">NEW</span>}
      {trailing !== undefined && <span className="list-bar__trailing">{trailing}</span>}
    </button>
  );
});

export function ListGroupHeader({ children }: { children: ReactNode }) {
  return <div className="list-group-header">{children}</div>;
}
