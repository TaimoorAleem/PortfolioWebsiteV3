/** The system's trophy: three asterisks. There is no icon set, and an icon
 *  would be the only non-character mark in the interface, and "***" says the
 *  same thing in any font. `size` is kept for callers and maps to a size. */
export function Trophy({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <span
      className={className ?? 'trophy'}
      style={{ fontSize: size + 1, letterSpacing: 0 }}
      aria-hidden
    >
      ***
    </span>
  );
}

/** One asterisk per award, for list cells. Renders nothing for 0. */
export function TrophyCount({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="trophy-count" role="img" aria-label={`${n} award${n > 1 ? 's' : ''}`}>
      {'*'.repeat(n)}
    </span>
  );
}
