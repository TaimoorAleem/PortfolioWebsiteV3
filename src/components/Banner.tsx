import { draw } from './ascii';

interface BannerProps {
  text: string;
  /** xl 28px (desktop), lg 20px (phone), sm 11px (inline). */
  size?: 'xl' | 'lg' | 'sm';
  tone?: 'amber' | 'ghost';
  className?: string;
}

/**
 * The wordmark, drawn from the glyph alphabet. There is no script face in a
 * terminal, so a heading that has to carry a whole screen is drawn, not set.
 * One per screen: a drawn word takes about four times as long to read.
 */
export function Banner({ text, size = 'xl', tone, className }: BannerProps) {
  const classes = ['banner', `banner--${size}`, tone && `banner--${tone}`, className]
    .filter(Boolean)
    .join(' ');
  return (
    <pre className={classes} role="img" aria-label={text}>{draw(text)}</pre>
  );
}
