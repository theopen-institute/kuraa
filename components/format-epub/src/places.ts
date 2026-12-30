// Places in a book (0693): its text as features count places in it (FilePlaces, 0202), chapter after chapter in the
// order the book is read, and the way from an offset in it to the text a chapter shows and back. A chapter's text is
// what a reader sees of its body: white space run together as a browser draws it, each block, line break and table
// cell ending a line, and nothing of its scripts, styles or what is hidden. What is read aloud (0254) is that text less
// what a listener would not want said: notes and the marks that call them, page-break numbers, tables, figure
// captions, ruby's readings, and the chapters a book says are not in its reading order (`linear="no"`).
//
// Walked by childNodes, not a TreeWalker, so the same walk serves a chapter parsed on its own (all the book's text, at
// once), the chapter as foliate-js draws it (to mark it and hear where it is clicked), and the chapter as the host reads
// it, without a DOM (./text.ts, for search: 0213), so that all three count places alike; tested on a DOM of its own.

/** The OPS namespace, where `epub:type` is. */
const OPS = 'http://www.idpf.org/2007/ops';

/** Elements whose content is never part of the text: not drawn as text, or not drawn at all. */
const NEVER = new Set(['head', 'script', 'style', 'noscript', 'template', 'title', 'rp', 'iframe', 'object', 'video', 'audio', 'canvas', 'math', 'svg']);

/** Elements that begin and end a line: blocks, and the cells of a table. */
const BLOCKS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset',
  'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main',
  'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

/** `epub:type` (or `role="doc-…"`) values whose content is not read aloud. */
const UNSAID_TYPES = /(^|\s)(footnotes?|endnotes?|rearnotes?|notes?|noteref|pagebreak|annoref|biblioref|glossref)(\s|$)/;
const UNSAID_ROLES = /(^|\s)doc-(footnote|endnotes?|noteref|pagebreak|biblioref|glossref)(\s|$)/;
/** Elements whose content is not read aloud. */
const UNSAID = new Set(['table', 'figcaption', 'rt', 'sup']);

/**
 * A stretch of a chapter's text and where it is in the chapter: `n` characters of the text from `t` (in the book's
 * text), standing for `m` characters of `node` from `o`. A stretch copied has `m === n`; white space run together is
 * one character (`n` 1) for the `m` there; a line's end has no node.
 */
export interface Piece {
  t: number;
  n: number;
  node: Text | null;
  o: number;
  m: number;
}

/** A chapter walked: its text, where it lies in the book's, what of it is not said, and its pieces. */
export interface ChapterText {
  text: string;
  /** Its stretches not read aloud, [from, to) in the book's text, in order. */
  unsaid: [number, number][];
  pieces: Piece[];
}

const ELEMENT = 1;
const TEXT = 3;
const CDATA = 4;

function typeOf(el: Element): string {
  return el.getAttributeNS?.(OPS, 'type') || el.getAttribute('epub:type') || '';
}

/** Whether an element and what is in it are left out of the text: never drawn, or hidden. */
function hidden(el: Element): boolean {
  if (NEVER.has(el.localName)) return true;
  if (el.hasAttribute('hidden')) return true;
  const style = el.getAttribute('style') ?? '';
  return /display\s*:\s*none/i.test(style);
}

/** Whether an element's content is not read aloud. */
function unsaid(el: Element): boolean {
  if (UNSAID.has(el.localName)) return true;
  return UNSAID_TYPES.test(typeOf(el)) || UNSAID_ROLES.test(el.getAttribute('role') ?? '');
}

const isSpace = (c: string) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

/** A chapter parsed: a document, or as much of one as the host makes. */
export type Chapter = Pick<Document, 'body' | 'documentElement'>;

/**
 * A chapter's text as drawn, from `t0` in the book's text (where it starts there). `pieces`: whether to say where each
 * stretch is in the chapter (to mark it); the text and what is not said are the same either way.
 */
export function chapterText(doc: Chapter, t0: number, o: { pieces?: boolean; said?: boolean } = {}): ChapterText {
  const wantPieces = o.pieces ?? true;
  let text = '';
  /** The text's last character: kept, as looking for it in a text still being joined takes as long as the text is. */
  let last = '';
  const pieces: Piece[] = [];
  const unsaidRanges: [number, number][] = [];
  /** A space seen and not yet put in: put in only before more text in the same line. */
  let pending: { node: Text; o: number; m: number } | null = null;

  const push = (s: string, node: Text | null, at: number, m: number) => {
    if (wantPieces) {
      const before = pieces[pieces.length - 1];
      // A copied stretch running on in the same node joins the one before it.
      if (before && node && before.node === node && before.n === before.m && s.length === m && before.o + before.m === at && before.t + before.n === t0 + text.length) {
        before.n += s.length;
        before.m += m;
      } else pieces.push({ t: t0 + text.length, n: s.length, node, o: at, m });
    }
    text += s;
    last = s.at(-1)!;
  };
  const lineEnd = () => {
    pending = null;
    if (last && last !== '\n') push('\n', null, 0, 0);
  };

  const walk = (node: Node, pre: boolean, quiet: boolean) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === TEXT || child.nodeType === CDATA) {
        const value = (child as Text).data;
        const start = t0 + text.length;
        if (pre) {
          if (value) push(value, child as Text, 0, value.length);
        } else {
          let i = 0;
          while (i < value.length) {
            if (isSpace(value[i]!)) {
              let j = i;
              while (j < value.length && isSpace(value[j]!)) j++;
              if (last && last !== '\n' && last !== ' ' && !pending) pending = { node: child as Text, o: i, m: j - i };
              i = j;
            } else {
              let j = i;
              while (j < value.length && !isSpace(value[j]!)) j++;
              if (pending) {
                const p: { node: Text; o: number; m: number } = pending;
                pending = null;
                push(' ', p.node, p.o, p.m);
              }
              push(value.slice(i, j), child as Text, i, j - i);
              i = j;
            }
          }
        }
        if (quiet && t0 + text.length > start) unsaidRanges.push([start, t0 + text.length]);
      } else if (child.nodeType === ELEMENT) {
        const el = child as Element;
        const name = el.localName;
        if (hidden(el)) continue;
        if (name === 'br') {
          lineEnd();
          continue;
        }
        const block = BLOCKS.has(name);
        if (block) lineEnd();
        const from = t0 + text.length;
        walk(el, pre || name === 'pre', quiet || unsaid(el));
        if (block) lineEnd();
        // A space left pending at a quiet element's end is said or not as what follows it is.
        if (!quiet && unsaid(el) && t0 + text.length > from) unsaidRanges.push([from, t0 + text.length]);
      }
    }
  };
  const body = doc.body ?? doc.documentElement;
  if (body) walk(body, false, o.said === false);
  lineEnd();
  return { text, unsaid: merged(unsaidRanges), pieces };
}

/** Ranges in order, those that touch or overlap made one. */
function merged(ranges: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...ranges].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** A chapter of the book, where it is in the book's text. */
export interface ChapterPlace {
  start: number;
  end: number;
}

/** The book's text: its chapters' one after another, each where it starts, and what is not read aloud. */
export interface BookText {
  text: string;
  chapters: ChapterPlace[];
  unsaid: [number, number][];
}

/**
 * The book's text from its chapters, in the order it is read (`linear` false: not in that order, never said). Each
 * chapter `load`ed as it comes (its own document); one that cannot be had is empty. No more are read once there are
 * `most` characters.
 */
export async function bookText(chapters: readonly { load(): Promise<Chapter>; linear: boolean }[], signal?: AbortSignal, most = Infinity): Promise<BookText> {
  let text = '';
  const places: ChapterPlace[] = [];
  const unsaidAll: [number, number][] = [];
  for (const chapter of chapters) {
    if (signal?.aborted) throw signal.reason ?? new Error('aborted');
    if (text.length >= most) break;
    const start = text.length;
    const doc = await chapter.load().catch(() => null);
    if (doc) {
      const c = chapterText(doc, start, { pieces: false, said: chapter.linear });
      text += c.text;
      if (!chapter.linear && c.text) unsaidAll.push([start, text.length]);
      else unsaidAll.push(...c.unsaid);
    }
    places.push({ start, end: text.length });
  }
  return { text, chapters: places, unsaid: merged(unsaidAll) };
}

/** The chapter a place in the book's text is in; at a chapter's end (the book's), the last with text before it. */
export function chapterAt(chapters: ChapterPlace[], offset: number): number {
  let found = 0;
  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i]!;
    if (c.start > offset) break;
    if (offset < c.end) return i;
    if (c.end > c.start) found = i;
  }
  return found;
}

/**
 * What is read aloud: the book's text less what is not said, and where each stretch said is in the book's text
 * (speech [s, s + n) from [from, to), copied), as FilePlaces.speech gives it.
 */
export function speechOf(book: Pick<BookText, 'text' | 'unsaid'>): { text: string; runs: { s: number; n: number; from: number; to: number }[] } {
  let text = '';
  const runs: { s: number; n: number; from: number; to: number }[] = [];
  let at = 0;
  const keep = (from: number, to: number) => {
    if (to <= from) return;
    let piece = book.text.slice(from, to);
    // Two lines' ends where a stretch between them was left out are one.
    if (text.endsWith('\n') && piece.startsWith('\n')) {
      piece = piece.slice(1);
      from += 1;
    }
    if (!piece) return;
    runs.push({ s: text.length, n: piece.length, from, to });
    text += piece;
  };
  for (const [a, b] of book.unsaid) {
    keep(at, a);
    at = Math.max(at, b);
  }
  keep(at, book.text.length);
  return { text, runs };
}

/** Where a place in the book's text is in a chapter drawn: its node and offset there; null for none (a line's end alone). */
export function pointAt(pieces: Piece[], offset: number, side: 'start' | 'end'): { node: Text; o: number } | null {
  if (!pieces.length) return null;
  // The first piece ending after the offset (a start), or at or after it (an end).
  let lo = 0;
  let hi = pieces.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const p = pieces[mid]!;
    const ends = p.t + p.n;
    if (side === 'start' ? ends <= offset : ends < offset) lo = mid + 1;
    else hi = mid;
  }
  if (side === 'start') {
    for (let i = lo; i < pieces.length; i++) {
      const p = pieces[i]!;
      if (!p.node) continue;
      const within = Math.max(0, offset - p.t);
      return { node: p.node, o: p.o + (p.n === p.m ? Math.min(within, p.m) : 0) };
    }
    return null;
  }
  for (let i = Math.min(lo, pieces.length - 1); i >= 0; i--) {
    const p = pieces[i]!;
    if (!p.node || p.t >= offset) continue;
    const within = Math.min(p.n, offset - p.t);
    return { node: p.node, o: p.o + (p.n === p.m ? within : p.m) };
  }
  return null;
}

/**
 * Where a point of a chapter drawn (a node and an offset in it, as a selection's ends are) is in the book's text: the
 * text node it is in or before, and the place there; a point in what is not text (an element) taken to the text after
 * it. Null where the chapter has no text there or after it.
 */
export function offsetAt(pieces: Piece[], node: Node, o: number): number | null {
  let target: Node | null = node;
  let at = o;
  if (node.nodeType !== TEXT && node.nodeType !== CDATA) {
    // The child the point is before, else the first text after the element's end.
    const child: Node | null = node.childNodes[o] ?? null;
    target = child ? firstText(child) ?? nextText(child) : nextText(node, true);
    at = 0;
  }
  const byNode = new Map<Node, Piece[]>();
  for (const p of pieces) if (p.node) (byNode.get(p.node) ?? byNode.set(p.node, []).get(p.node)!).push(p);
  for (let n = target; n; n = nextText(n)) {
    const ps = byNode.get(n);
    if (!ps) {
      at = 0;
      continue;
    }
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      // In white space run away before it.
      if (at < p.o) return p.t;
      if (at < p.o + p.m || (at === p.o + p.m && i === ps.length - 1)) return p.n === p.m ? p.t + (at - p.o) : at === p.o ? p.t : p.t + p.n;
    }
    return ps[ps.length - 1]!.t + ps[ps.length - 1]!.n;
  }
  const last = pieces[pieces.length - 1];
  return last ? last.t + last.n : null;
}

function firstText(node: Node): Node | null {
  if (node.nodeType === TEXT || node.nodeType === CDATA) return node;
  for (let c = node.firstChild; c; c = c.nextSibling) {
    const t = firstText(c);
    if (t) return t;
  }
  return null;
}

/** The next text node after `node` in the document's order (past its own content, or into it where `into`). */
function nextText(node: Node, past = false): Node | null {
  let n: Node | null = node;
  if (!past && n.firstChild && n.nodeType !== TEXT) {
    const t = firstText(n.firstChild);
    if (t) return t;
  }
  while (n) {
    for (let s = n.nextSibling; s; s = s.nextSibling) {
      const t = firstText(s);
      if (t) return t;
    }
    n = n.parentNode;
  }
  return null;
}
