// Pandoc's ordered list markers (0519): `1.` and `1)`, which CommonMark has too, and those it does not, which Pandoc
// reads as lists (its `fancy_lists`, `startnum`): letters (`a)`, `B.`), Roman numerals (`iv.`, `(ii)`), a number in
// two parentheses (`(1)`) and `#.`. Read as the lists they are (their style, delimiter and first number kept), written
// back as they were, and a paragraph's line starting with one escaped, so the editor and Pandoc read a file alike.

/** How an ordered list's items are numbered: Pandoc's styles; `default`: `#.`, numbered as Pandoc likes (in figures). */
export type ListStyle = 'decimal' | 'lower-alpha' | 'upper-alpha' | 'lower-roman' | 'upper-roman' | 'default';
/** What follows (or encloses) each number: `1.`, `1)`, `(1)`. */
export type ListDelim = '.' | ')' | '()';

/** A marker of an ordered list's item as Pandoc reads one, and how long it is (its spaces after not counted). */
export interface ListMarker {
  style: ListStyle;
  delim: ListDelim;
  /** The number it stands for: `c)` 3, `iv.` 4, `#.` 1. */
  start: number;
  length: number;
  /** What stands for the number: `c`, `iv`, `12`, `#`. */
  body: string;
}

const ROMAN = /^(m*)(cm|cd|d?c{0,4})(xc|xl|l?x{0,4})(ix|iv|v?i{0,4})$/;
const ROMAN_VALUES: Record<string, number> = { m: 1000, d: 500, c: 100, l: 50, x: 10, v: 5, i: 1 };

/** The value of a Roman numeral (`iv` 4, `iiii` 4 too, as Pandoc reads it); null if it is none. */
function romanValue(s: string): number | null {
  const lower = s.toLowerCase();
  if (!lower || !ROMAN.test(lower)) return null;
  let total = 0;
  for (let i = 0; i < lower.length; i++) {
    const v = ROMAN_VALUES[lower[i]!]!;
    const next = ROMAN_VALUES[lower[i + 1] ?? ''] ?? 0;
    total += v < next ? -v : v;
  }
  return total;
}

const MARKER = /^(\()?(\d{1,9}|#|[A-Za-z]+)([.)])(?=([ \t]*))/;

/**
 * The ordered list marker `text` starts with, as Pandoc reads one; null if none. After it a space, a tab or the line's
 * end; after a single capital letter and a period, two spaces or a tab (`B. Russell` is a sentence to Pandoc, `B.  One`
 * an item). One letter is a letter (`v.` the 22nd), but `i` and `I` are one in Roman numerals; more are Roman numerals
 * or nothing (`ab)` is no marker). `#` only as `#.` or `#)`.
 */
export function listMarker(text: string): ListMarker | null {
  const m = MARKER.exec(text);
  if (!m) return null;
  const [, paren, body, close, spaces] = m as unknown as [string, string | undefined, string, '.' | ')', string];
  if (paren && close !== ')') return null;
  const delim: ListDelim = paren ? '()' : close;
  const length = m[0].length;
  const rest = text.slice(length);
  if (rest !== '' && !/^[ \t]/.test(rest)) return null;
  let style: ListStyle;
  let start: number;
  if (/^\d/.test(body)) {
    style = 'decimal';
    start = Number(body);
  } else if (body === '#') {
    if (paren) return null;
    style = 'default';
    start = 1;
  } else if (body === 'i' || body === 'I') {
    style = body === 'i' ? 'lower-roman' : 'upper-roman';
    start = 1;
  } else if (body.length === 1) {
    const upper = body === body.toUpperCase();
    style = upper ? 'upper-alpha' : 'lower-alpha';
    start = body.toLowerCase().charCodeAt(0) - 96;
  } else {
    const value = body === body.toLowerCase() || body === body.toUpperCase() ? romanValue(body) : null;
    if (value === null) return null;
    style = body === body.toLowerCase() ? 'lower-roman' : 'upper-roman';
    start = value;
  }
  // A single capital and a period: two spaces or a tab after it, or nothing (Pandoc's rule, for initials).
  if (body.length === 1 && /[A-Z]/.test(body) && close === '.' && !paren && rest.trim() !== '' && !/^(\t| {2})/.test(spaces)) return null;
  return { style, delim, start, length, body };
}

/** Whether a marker is one CommonMark has no reading of (anything but `1.` and `1)`). */
const fancy = (m: ListMarker) => m.style !== 'decimal' || m.delim === '()';

/** What may come before a line's own text: a quote's `>`s and the spaces of the blocks it is in. */
const PREFIX = /^(?:[ \t]*>)*[ \t]*/;
/** A line that starts a bullet list's item. */
const BULLET = /^[-*+](?:[ \t]|$)/;

/**
 * Whether an item's marker goes on a list of `style`, as Pandoc reads one: in its style (`ii` in Roman numerals, `i`
 * in letters too), or `#`, which goes on any; a list of `#.` takes numbers too. Another starts a list of its own.
 */
function goesOn(style: ListStyle, body: string): boolean {
  if (body === '#') return true;
  switch (style) {
    case 'decimal':
    case 'default':
      return /^\d+$/.test(body);
    case 'lower-alpha':
      return /^[a-z]$/.test(body);
    case 'upper-alpha':
      return /^[A-Z]$/.test(body);
    case 'lower-roman':
      return body === body.toLowerCase() && romanValue(body) !== null;
    case 'upper-roman':
      return body === body.toUpperCase() && romanValue(body) !== null;
  }
}

/** Where a fancy marker is in a text, and what it is read as by CommonMark meanwhile (see masked). */
export interface FancyMarker {
  at: number;
  length: number;
  /** The number to give it: 1 where the item is a list's first that may start under a line of text, else another. */
  first: boolean;
  /** The delimiter to give it: its list's other items', another than the list's before it at its place. */
  delim: '.' | ')';
}

/**
 * The lines of a text that start with a marker CommonMark has no reading of, each as micromark is to read it: a
 * number of its length (masked), so it reads the list as Pandoc does, the marker kept for the list's style from the
 * text itself.
 *
 * - A first item (`a)`, `i.`, `(1)`, `#.`) is given 1, which may start a list under a line of text, as Pandoc starts
 *   one within an item; but not under a paragraph's line outside any item (`Foo` then `a) bar`, one paragraph to
 *   Pandoc, at the top or in a quote). Others a number that may not.
 * - An item goes on the list before it at its place where Pandoc's would (its style the list's, or `#`, and the same
 *   delimiter), so it is given that list's delimiter; else it starts a list of its own, and is given the other one, as
 *   a change of delimiter starts another list to CommonMark (`i.` then `A.`: two lists to Pandoc).
 */
export function fancyMarkers(text: string): FancyMarker[] {
  const out: FancyMarker[] = [];
  /** The items open, innermost last: the column their text starts at. */
  const items: number[] = [];
  /** The list last numbered at each column: its style and delimiter, and the delimiter micromark is given for it. */
  const lists = new Map<number, { style: ListStyle; delim: ListDelim; mask: '.' | ')' }>();
  /** The line before, '' where it is blank. */
  let before = '';
  let at = 0;
  for (const line of text.split('\n')) {
    const prefix = PREFIX.exec(line)![0];
    const own = line.slice(prefix.length);
    const indent = prefix.length;
    const offset = at;
    at += line.length + 1;
    if (!own.trim()) {
      before = '';
      continue;
    }
    const m = listMarker(own);
    const item = !!m || BULLET.test(own);
    // A line less indented than an item's text ends it, unless it goes on a paragraph's line (a lazy line).
    if (!(before && !item)) {
      while (items.length && indent < items[items.length - 1]!) items.pop();
      for (const col of [...lists.keys()]) if (col > indent || (col === indent && !item)) lists.delete(col);
    }
    if (m && fancy(m)) {
      const inItem = items.length > 0 && indent >= items[items.length - 1]!;
      const underText = !!before && !inItem && !/^#{1,6}(?:[ \t]|$)/.test(before) && !(listMarker(before) || BULLET.test(before));
      const list = lists.get(indent);
      const goes = !!list && list.delim === m.delim && goesOn(list.style, m.body);
      const delim = goes ? list!.mask : list ? (list.mask === '.' ? ')' : '.') : m.delim === '.' ? '.' : ')';
      out.push({ at: offset + indent, length: m.length, first: m.start === 1 && !underText && !goes, delim });
      if (!goes) lists.set(indent, { style: m.style, delim: m.delim, mask: delim });
    } else if (m) {
      const list = lists.get(indent);
      if (!list || list.delim !== m.delim || !goesOn(list.style, m.body)) lists.set(indent, { style: m.style, delim: m.delim, mask: m.delim === '.' ? '.' : ')' });
    }
    if (item) {
      const marker = m ? m.length : 1;
      const spaces = /^[ \t]*/.exec(own.slice(marker))![0].length;
      items.push(indent + marker + (spaces >= 1 && spaces <= 4 ? spaces : 1));
    }
    before = own;
  }
  return out;
}

/** The text with each marker given as a number of its length (`(a)` as `1) `, `iv.` as `22.`), every offset kept. */
export function masked(text: string, markers: readonly FancyMarker[]): string {
  let out = '';
  let from = 0;
  for (const m of markers) {
    const digits = m.first ? '1' : '2'.repeat(m.length - 1);
    const mask = `${digits}${m.delim}`.padEnd(m.length, ' ');
    out += text.slice(from, m.at) + mask;
    from = m.at + m.length;
  }
  return out + text.slice(from);
}

const alpha = (n: number) => String.fromCharCode(97 + ((((n - 1) % 26) + 26) % 26));

function roman(n: number): string {
  let out = '';
  for (const [v, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

/**
 * The marker of an ordered list's `n`th number, with the space after it: `3. `, `c) `, `(iv) `, `#. `; `C.  ` with
 * two spaces (Pandoc's rule for a capital and a period). Letters past `z` start again at `a`, as Pandoc writes them
 * (only the first item's says what the list is); a number Roman numerals or letters have none for (0) in figures.
 */
export function orderedMarker(style: string, delim: string, n: number): string {
  let num: string;
  if (style === 'default') num = '#';
  else if ((style === 'lower-alpha' || style === 'upper-alpha') && n >= 1) num = style === 'upper-alpha' ? alpha(n).toUpperCase() : alpha(n);
  else if ((style === 'lower-roman' || style === 'upper-roman') && n >= 1) num = style === 'upper-roman' ? roman(n).toUpperCase() : roman(n);
  else num = String(n);
  const marker = delim === '()' ? `(${num})` : `${num}${delim === ')' ? ')' : '.'}`;
  return `${marker}${/^[A-Z]\.$/.test(marker) ? '  ' : ' '}`;
}

/**
 * A line's text with a marker Pandoc would read at its start escaped, so it stays text (`a\) one`, `\(i) one`,
 * `\#. one`): a paragraph whose line starts so is one to the editor. Decimal markers are escaped by the caller.
 */
export function escapeListMarker(rest: string): string | null {
  const m = listMarker(rest);
  if (!m || !fancy(m)) return null;
  if (m.delim === '()' || m.style === 'default') return `\\${rest}`;
  return `${rest.slice(0, m.length - 1)}\\${rest.slice(m.length - 1)}`;
}
