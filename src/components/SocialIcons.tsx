/* Profile links. The SVG glyph set is gone: in a 7-bit interface a link is a
   bracketed word, which also tells you where it goes before you click it. */

const SHORT: Record<string, string> = {
  linkedin: 'IN',
  github: 'GH',
  devpost: 'DP',
  medium: 'MD',
  devto: 'DV',
  spotify: 'SP',
  youtube: 'YT',
  strava: 'ST',
};

export interface SocialLink { id: string; label: string; href: string }

export function SocialIcons({ links, className = 'social' }: { links: SocialLink[]; className?: string }) {
  return (
    <div className={className}>
      {links.map((l) => (
        <a key={l.id} className="social__btn" href={l.href} target="_blank" rel="noreferrer" aria-label={l.label} title={l.label}>
          [{SHORT[l.id] ?? l.label.slice(0, 2).toUpperCase()}]
        </a>
      ))}
    </div>
  );
}
