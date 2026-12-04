// How wide text is where every character has a column (a table drawn in text), as Pandoc counts the columns of a grid
// table: a character Unicode calls wide or fullwidth (East Asian scripts, emoji shown as emoji) two columns, by
// Unicode's own table (get-east-asian-width, 0355); one of ambiguous width one; a combining mark, or a space or joiner
// of no width, none.
import { eastAsianWidth } from 'get-east-asian-width';

// Variation selectors are marks (\p{M}) too.
const ZERO = /\p{M}|[\u200B-\u200F\u2060\uFEFF]/u;

/** How many columns a character takes. */
export function charWidth(ch: string): number {
  if (ZERO.test(ch)) return 0;
  return eastAsianWidth(ch.codePointAt(0)!);
}

/** How many columns text takes, as Pandoc counts them. */
export function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return w;
}
