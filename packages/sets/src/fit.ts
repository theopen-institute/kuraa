// Whether a set's columns fit the width its list has (0541): about how wide its table would be with each column as
// wide as its heading or its widest value (a long text's no wider than 20em, as the table draws it), worked out from
// the values' text, not drawn and measured, so that a list never goes back and forth between its two forms while it
// decides. Where they do not fit, the list is drawn as a list of documents, each with its values after its title, not
// as a table to scroll across. Widths are in em of the list's type (13px), measured against the table as drawn.
import { isInnate } from './innate.js';
import type { Property } from './set.js';
import type { SetItem } from './values.js';

/** A character of a value (the list's type), of a heading (11px, bold) and of a history column's value (12px). */
const CHAR = 0.55;
const HEADING_CHAR = 0.5;
const INNATE_CHAR = 0.51;
/** A field's border and padding, both sides; a heading's padding; a history column's. */
const FIELD = 1;
const HEADING = 0.8;
const INNATE = 0.77;
/**
 * Room for the title: more than the table's least (12em), as a title squeezed to its least, cut short, reads worse
 * than the list's, which wraps.
 */
const TITLE = 16;
/** The gap between two columns, ↗'s column and a row's padding. */
const GAP = 0.62;
const OPEN = 2;
const ROW = 1;
/** A date's field (its digits and the picker's mark), as wide whatever it holds. */
const DATE = 9;
/** A long text's column, at its widest. */
const WIDEST = 20;

/**
 * About how wide, in em, the table of these columns (null: the title) would be to show these documents' values whole:
 * each column as wide as its heading or its widest value as `text` gives it.
 */
export function tableWidth(columns: (Property | null)[], items: SetItem[], text: (i: SetItem, p: Property) => string): number {
  let width = OPEN + ROW + GAP * columns.length;
  for (const p of columns) {
    if (!p) {
      width += TITLE;
      continue;
    }
    const heading = p.name.length * HEADING_CHAR + HEADING;
    if (p.type === 'checkbox') {
      width += heading;
      continue;
    }
    const innate = isInnate(p.key);
    if (p.type === 'date' && !innate) {
      width += Math.max(heading, DATE);
      continue;
    }
    let longest = 0;
    for (const i of items) longest = Math.max(longest, text(i, p).length);
    const value = innate ? longest * INNATE_CHAR + INNATE : longest * CHAR + FIELD;
    width += Math.min(WIDEST, Math.max(heading, value));
  }
  return width;
}
