/** Small cut-gem icon (finalist and placement results); inherits the text colour. */
export function Diamond({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg className={className ?? 'diamond'} width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
      <path fill="currentColor" d="M4 2h8l3 4-7 8-7-8 3-4Zm.6 1.2L2.7 5.6h2.6l1-2.4H4.6Zm2.9 0-1 2.4h3l-1-2.4h-1Zm2.3 0 1 2.4h2.5l-1.9-2.4H9.8ZM2.9 6.8l4.2 4.8-1.8-4.8H2.9Zm3.7 0L8 10.7l1.4-3.9H6.6Zm4.1 0-1.8 4.8 4.2-4.8h-2.4Z" />
    </svg>
  );
}

/** Small trophy icon; inherits the text colour. */
export function Trophy({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg className={className ?? 'trophy'} width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M4 1h8v1h3v2.5A3.5 3.5 0 0 1 11.8 8 4.5 4.5 0 0 1 9 10.4V12h2.5v1.5h1V15h-9v-1.5h1V12H7v-1.6A4.5 4.5 0 0 1 4.2 8 3.5 3.5 0 0 1 1 4.5V2h3V1Zm8 2.5v2.8a2 2 0 0 0 1.5-1.8v-1H12ZM4 3.5H2.5v1A2 2 0 0 0 4 6.3V3.5Z"
      />
    </svg>
  );
}

/** One trophy per award, for list cells. Renders nothing for 0. */
export function TrophyCount({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="trophy-count" role="img" aria-label={`${n} award${n > 1 ? 's' : ''}`}>
      {Array.from({ length: n }, (_, i) => <Trophy key={i} size={12} />)}
    </span>
  );
}
