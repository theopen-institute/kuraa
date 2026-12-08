// Search's quoting rules, in one place: a phrase in quotes (0154), a condition's value in quotes (0203), the part of the
// field suggestions are for (0217). Quotes straight, “typographic”, „German“ or «French», each closed by its own
// closing mark, or not closed yet: being typed, it runs to the query's end. A part of the query is what lies between
// spaces, a part in quotes whole, spaces and all.
//
// No library reads queries so: quotes still being typed, typographic ones, and where the cursor is are the search
// field's own.

/** Each quote that opens a phrase or a value, and the marks that close it. */
const CLOSING: Readonly<Record<string, string>> = { '"': '"', '“': '”', '„': '“”', '«': '»' };
const OPENING = Object.keys(CLOSING).join('');
const CLOSERS = [...new Set(Object.values(CLOSING).join(''))].join('');
/** A value's opening mark at its start, and a closing one at its end. */
const UNQUOTE = new RegExp(`^[${OPENING}]|[${CLOSERS}]$`, 'g');
/** What a value has that it is typed in quotes for: a space, a quote. */
const NEEDS_QUOTES = new RegExp(`[\\s${OPENING}${CLOSERS}]`);
const SPACE = /\s/;

/** A part in quotes: from its opening mark to its closing one (`closed`), or to the query's end (being typed). */
export interface Quoted {
  start: number;
  end: number;
  /** What is between its marks. */
  inner: string;
  closed: boolean;
}

/** The part in quotes that opens at `i`; null where no quote opens there. */
export function quotedAt(q: string, i: number): Quoted | null {
  const closing = i < q.length ? CLOSING[q[i]!] : undefined;
  if (closing === undefined) return null;
  for (let j = i + 1; j < q.length; j++) {
    if (closing.includes(q[j]!)) return { start: i, end: j + 1, inner: q.slice(i + 1, j), closed: true };
  }
  return { start: i, end: q.length, inner: q.slice(i + 1), closed: false };
}

/** Every part in quotes in a query, in order: wherever a quote opens, within a word too. */
export function quotedParts(q: string): Quoted[] {
  const out: Quoted[] = [];
  for (let i = 0; i < q.length;) {
    const p = quotedAt(q, i);
    if (p) {
      out.push(p);
      i = p.end;
    } else i++;
  }
  return out;
}

/** A part of the query: where it starts and ends, and what it is. */
export interface Token {
  start: number;
  end: number;
  text: string;
}

/** The query's parts between spaces, each part in quotes in it whole (closed or still being typed). */
export function tokens(q: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < q.length) {
    if (SPACE.test(q[i]!)) {
      i++;
      continue;
    }
    const start = i;
    while (i < q.length && !SPACE.test(q[i]!)) i = quotedAt(q, i)?.end ?? i + 1;
    out.push({ start, end: i, text: q.slice(start, i) });
  }
  return out;
}

/** Where a value that starts at `i` ends: its part in quotes, else the next space. */
export function valueEnd(q: string, i: number): number {
  const quoted = quotedAt(q, i);
  if (quoted) return quoted.end;
  let end = i;
  while (end < q.length && !SPACE.test(q[end]!)) end++;
  return end;
}

/** A value without its quotes: the opening mark at its start, a closing one at its end (one being typed has none). */
export const unquoted = (v: string): string => v.replace(UNQUOTE, '');

/** A value as it is typed after a key: in straight quotes where it has a space or a quote (its straight ones left out). */
export const asTyped = (v: string): string => (NEEDS_QUOTES.test(v) ? `"${v.replace(/"/g, '')}"` : v);
