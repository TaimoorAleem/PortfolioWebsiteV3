/* The 3 x 5 glyph alphabet.
   Every drawn word on the site (the home banner, the chapter numbers) is
   five rows of "#" characters. Three cells a glyph, one cell between, so a
   word is (4n - 1) cells wide.

   This, and not a second typeface, is the display type of the ASCII theme. */

const GLYPHS: Record<string, string> = {
  A: ' # |# #|###|# #|# #', B: '###|# #|## |# #|###', C: '###|#  |#  |#  |###',
  D: '## |# #|# #|# #|## ', E: '###|#  |## |#  |###', F: '###|#  |## |#  |#  ',
  G: '###|#  |# #|# #|###', H: '# #|# #|###|# #|# #', I: '###| # | # | # |###',
  J: '  #|  #|  #|# #|###', K: '# #|# #|## |# #|# #', L: '#  |#  |#  |#  |###',
  M: '# #|###|###|# #|# #', N: '## |# #|# #|# #|  #', O: '###|# #|# #|# #|###',
  P: '###|# #|###|#  |#  ', Q: '###|# #|# #|###|  #', R: '###|# #|## |# #|# #',
  S: '###|#  |###|  #|###', T: '###| # | # | # | # ', U: '# #|# #|# #|# #|###',
  V: '# #|# #|# #|# #| # ', W: '# #|# #|###|###|# #', X: '# #|# #| # |# #|# #',
  Y: '# #|# #| # | # | # ', Z: '###|  #| # |#  |###',
  '0': '###|# #|# #|# #|###', '1': ' ##|  #|  #|  #|  #', '2': '###|  #|###|#  |###',
  '3': '###|  #|###|  #|###', '4': '# #|# #|###|  #|  #', '5': '###|#  |###|  #|###',
  '6': '###|#  |###|# #|###', '7': '###|  #|  #|  #|  #', '8': '###|# #|###|# #|###',
  '9': '###|# #|###|  #|  #',
  ' ': '   |   |   |   |   ', '.': '   |   |   |   | # ', '-': '   |   |###|   |   ',
  '/': '  #|  #| # |#  |#  ', ':': '   | # |   | # |   ', '+': '   | # |###| # |   ',
  '!': ' # | # | # |   | # ', '?': '###|  #| # |   | # ',
};

const ROWS = 5;

/**
 * Draws text as five rows of characters, newline separated. Unknown
 * characters become a space, so the grid never breaks, but check your
 * string: only A-Z, 0-9, space and . - / : + ! ? are drawn.
 */
export function draw(text: string): string {
  const chars = String(text ?? '').toUpperCase().split('');
  const rows = new Array<string>(ROWS).fill('');
  chars.forEach((ch, i) => {
    const g = (GLYPHS[ch] ?? GLYPHS[' ']).split('|');
    for (let r = 0; r < ROWS; r++) rows[r] += (i ? ' ' : '') + g[r];
  });
  return rows.join('\n');
}

/** Width of a drawn string, in character cells. */
export const drawnCells = (text: string) => Math.max(0, String(text ?? '').length * 4 - 1);
