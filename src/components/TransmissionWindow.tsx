/* The contact window: the one component in the theme with four sides, and the
   only red thing on the site. Red means an interrupt: something addressing
   you now, and the site has exactly one of those.

   The rules and the "|" columns are real character runs: the top rule starts
   with "+", the bottom one is laid out right to left so its "+" lands on the
   far corner, and each side is a run of "|" in a column one character wide,
   so every "|" wraps onto its own 24px row. */

const RULE = '+' + '-'.repeat(200);
const SIDE = '|'.repeat(60);

interface TransmissionWindowProps {
  name?: string;
  label?: string;
  height?: number;
  portrait?: string;
  hint?: string;
  /** Lines printed on the screen, above the prompt. */
  lines?: string[];
  /** What has been typed after the "$" prompt. */
  prompt?: string;
  /** Blink the cursor. */
  live?: boolean;
}

export function TransmissionWindow({
  name = 'TAIMOOR ALEEM',
  label = 'INCOMING TRANSMISSION',
  height = 120,
  portrait,
  hint,
  lines,
  prompt = 'mail taimoor ',
  live = true,
}: TransmissionWindowProps) {
  return (
    <div className={live ? 'transmission transmission--live' : 'transmission'}>
      <span className="transmission__label">{`>>> ${label}`}</span>
      <div className="transmission__window" style={{ height }}>
        <div className="transmission__rule" aria-hidden>{RULE}</div>
        <div className="transmission__body">
          <span className="transmission__side" aria-hidden>{SIDE}</span>
          <div className="transmission__screen">
            {portrait ? (
              <div className="transmission__portrait"><img src={portrait} alt={name} /></div>
            ) : (
              <>
                {(lines ?? (hint ? [hint] : [])).map((line, i) => (
                  <p className="transmission__line" key={i}>{line}</p>
                ))}
                <p className="transmission__line">
                  <span aria-hidden>$ </span>{prompt}
                  <span className="transmission__cursor" aria-hidden>_</span>
                </p>
              </>
            )}
            <span className="transmission__scan" aria-hidden />
          </div>
          <span className="transmission__side" aria-hidden>{SIDE}</span>
        </div>
        <div className="transmission__rule transmission__rule--bottom" aria-hidden>{RULE}</div>
      </div>
      <span className="transmission__name">{`-- ${name} --`}</span>
    </div>
  );
}
