import type { ReactNode } from 'react';

/** Small line icons, drawn in the text colour (currentColor) on a 16 x 16 grid. */
export type IconName =
  | 'up' | 'down' | 'left' | 'right' | 'back' | 'mail' | 'sound' | 'mute' | 'sun' | 'moon' | 'chevron' | 'enter' | 'esc' | 'close';

const PATHS: Record<IconName, ReactNode> = {
  up: <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />,
  down: <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" />,
  left: <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" />,
  right: <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" />,
  back: <path d="M13.5 8H3M7 4 3 8l4 4" />,
  mail: <><rect x="1.5" y="3.5" width="13" height="9" /><path d="m1.5 4 6.5 5 6.5-5" /></>,
  sound: <><path d="M2 6h3l4-3v10l-4-3H2z" /><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.5a6 6 0 0 1 0 9" /></>,
  mute: <><path d="M2 6h3l4-3v10l-4-3H2z" /><path d="m11 6 4 4M15 6l-4 4" /></>,
  sun: <><circle cx="8" cy="8" r="3" /><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M3 13l1.4-1.4M11.6 4.4 13 3" /></>,
  moon: <path d="M13.5 10A6 6 0 0 1 6 2.5a6 6 0 1 0 7.5 7.5z" />,
  chevron: <path d="m3.5 6 4.5 4.5L12.5 6" />,
  enter: <path d="M13 3v6H3M6.5 5.5 3 9l3.5 3.5" />,
  esc: <path d="M13.5 8H3M7 4 3 8l4 4" />,
  close: <path d="m3.5 3.5 9 9M12.5 3.5l-9 9" />,
};

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      aria-hidden
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
