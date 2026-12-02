// A document's comments put into its Word render as Word's own (0216; the renderer's since 0242: RenderRequest.comments),
// in pandoc's tree, after it has read the document, as pandoc's Word writer takes them:
//
//   Span ("", ["comment-start"], [("id", "0"), ("author", "Ed")]) [Str "Which", Space, Str "one?"]   on the words …
//   Span ("", ["comment-end"], [("id", "0")]) []                                                      … to here
//
// What a comment says is put in as words (Str), never read as Markdown, so nothing in it is markup: raw Word XML in
// it is text. Headings keep the identifiers pandoc gave them as it read them.
//
// Its passage is found as a reader sees the text (the kernel's `readable`: whitespace one space, typography plain):
// exactly, the occurrence its prefix and suffix agree with best, else approximately. Inline code, math, a citation or
// an image are not cut: a comment on part of one goes around it. Its replies are comments of their own on the same
// words, by whoever wrote them, after it. A comment on the whole document, or one whose passage is not in this
// version (or is in a code block), is on the start of the text (not in a heading), saying so. A highlight with nothing
// written is left out: a Word comment has words.
import search from 'approx-string-match';
import type { SentComment } from '@kuraa/run-kit';

type Node = { t: string; c?: unknown };
type Attr = [string, string[], [string, string][]];

/**
 * Where a character the reader sees is in the tree: in a Str; in a node not cut (code, math, a quote's mark); between
 * blocks (no comment begins or ends there, but one may go over it); in a code block (no comment is put on it).
 */
type Pos =
  | { kind: 'str'; list: Node[]; node: Node; off: number; len: number; heading: boolean }
  | { kind: 'atom'; list: Node[]; node: Node; heading: boolean; side?: 'before' | 'after' }
  | { kind: 'between' }
  | { kind: 'code' };
type Placeable = Extract<Pos, { list: Node[] }>;

/** One character as a reader sees it (the kernel's `readable`): curly quotes straight, dashes one dash, ligatures taken apart. */
function plain(ch: string): string {
  if (/[‘’‚‛′]/.test(ch)) return "'";
  if (/[“”„‟″]/.test(ch)) return '"';
  if (/[‐‑‒–—―−]/.test(ch)) return '-';
  if (/\s/.test(ch)) return ' ';
  return ch.normalize('NFKC');
}

/** Text as a reader sees it, without where it is: whitespace one space, typography plain. */
const plainText = (s: string) => {
  let out = '';
  for (const c of s) for (const p of plain(c)) if (!(p === ' ' && (out === '' || out.endsWith(' ')))) out += p;
  return out;
};

const BLOCKS = new Set(['Plain', 'Para', 'LineBlock', 'CodeBlock', 'RawBlock', 'BlockQuote', 'OrderedList', 'BulletList', 'DefinitionList', 'Header', 'HorizontalRule', 'Table', 'Figure', 'Div']);
const isNode = (v: unknown): v is Node => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Node).t === 'string';

/** The words of a list of inlines, as a reader sees them. */
function inlineText(v: unknown): string {
  let s = '';
  const walk = (x: unknown) => {
    if (Array.isArray(x)) for (const y of x) walk(y);
    else if (isNode(x)) {
      if (x.t === 'Str') s += x.c as string;
      else if (x.t === 'Space' || x.t === 'SoftBreak' || x.t === 'LineBreak') s += ' ';
      else if (x.t === 'Code' || x.t === 'Math' || x.t === 'RawInline') s += (x.c as [unknown, string])[1];
      else walk(x.c);
    }
  };
  walk(v);
  return s;
}

/** The document's text as a reader sees it, with where each of its UTF-16 units is in the tree. */
function readTree(blocks: Node[]): { text: string; at: Pos[] } {
  let text = '';
  const at: Pos[] = [];
  const push = (s: string, pos: Pos | ((k: number) => Pos)) => {
    let k = 0;
    for (const c of s) {
      const p = typeof pos === 'function' ? pos(k) : pos;
      for (const q of plain(c)) {
        if (q === ' ' && (text === '' || text.endsWith(' '))) continue;
        text += q;
        for (let u = 0; u < q.length; u++) at.push(p);
      }
      k += c.length;
    }
  };
  const node = (n: Node, list: Node[], heading: boolean): void => {
    switch (n.t) {
      case 'Str': {
        const s = n.c as string;
        push(s, (k) => ({ kind: 'str', list, node: n, off: k, len: (s.codePointAt(k) ?? 0) > 0xffff ? 2 : 1, heading }));
        return;
      }
      case 'Space': case 'SoftBreak': case 'LineBreak':
        push(' ', { kind: 'atom', list, node: n, heading });
        return;
      case 'Code': case 'Math': case 'RawInline':
        push((n.c as [unknown, string])[1], { kind: 'atom', list, node: n, heading });
        return;
      case 'Cite': case 'Image':
        push(inlineText((n.c as [unknown, Node[]])[1]), { kind: 'atom', list, node: n, heading });
        return;
      case 'Quoted': {
        const [type, content] = n.c as [{ t: string }, Node[]];
        const mark = type.t === 'SingleQuote' ? "'" : '"';
        push(mark, { kind: 'atom', list, node: n, heading, side: 'before' });
        walk(content, heading);
        push(mark, { kind: 'atom', list, node: n, heading, side: 'after' });
        return;
      }
      case 'CodeBlock': case 'RawBlock':
        push(' ', { kind: 'between' });
        push((n.c as [unknown, string])[1], { kind: 'code' });
        push(' ', { kind: 'between' });
        return;
      default:
        walk(n.c, heading || n.t === 'Header');
        if (BLOCKS.has(n.t)) push(' ', { kind: 'between' });
    }
  };
  const walk = (v: unknown, heading: boolean): void => {
    if (!Array.isArray(v)) {
      if (v && typeof v === 'object' && !isNode(v)) for (const x of Object.values(v)) walk(x, heading);
      return;
    }
    for (const x of v) {
      if (isNode(x)) node(x, v as Node[], heading);
      else walk(x, heading);
    }
  };
  walk(blocks, false);
  return { text, at };
}

/** Where a passage is in the text read, from its first character to after its last; null where it is not found. */
function findPassage(text: string, q: NonNullable<SentComment['quote']>): [number, number] | null {
  const exact = plainText(q.exact).trim();
  if (!exact) return null;
  const prefix = q.prefix ? plainText(q.prefix) : '';
  const suffix = q.suffix ? plainText(q.suffix) : '';
  let best: { s: number; e: number; score: number } | null = null;
  // Exactly: each occurrence, scored by how much of its prefix and suffix agree.
  for (let s = text.indexOf(exact); s >= 0; s = text.indexOf(exact, s + 1)) {
    const e = s + exact.length;
    let score = 0;
    const before = text.slice(Math.max(0, s - prefix.length), s);
    const after = text.slice(e, e + suffix.length);
    while (score < before.length && before[before.length - 1 - score] === prefix[prefix.length - 1 - score]) score++;
    for (let k = 0; k < after.length && after[k] === suffix[k]; k++) score++;
    if (!best || score > best.score) best = { s, e, score };
  }
  // Else approximately, where it is long enough to tell.
  if (!best && exact.length >= 12) {
    const m = search(text, exact, Math.floor(exact.length / 8));
    if (m.length) {
      const b = m.reduce((a, x) => (x.errors < a.errors ? x : a));
      best = { s: b.start, e: b.end, score: 0 };
    }
  }
  return best && best.e > best.s ? [best.s, best.e] : null;
}

/** A place marks go in: a gap in a list of inlines (before its index), or inside a Str (before a character of it). */
type Place = { list: Node[]; index: number } | { str: Node; list: Node[]; off: number };

/** The place before a character, or after it. */
function placeOf(p: Placeable, side: 'before' | 'after'): Place {
  if (p.kind === 'atom') {
    const where = p.side ?? side;
    const i = p.list.indexOf(p.node);
    return { list: p.list, index: where === 'before' ? i : i + 1 };
  }
  const off = side === 'before' ? p.off : p.off + p.len;
  const i = p.list.indexOf(p.node);
  if (off === 0) return { list: p.list, index: i };
  if (off >= (p.node.c as string).length) return { list: p.list, index: i + 1 };
  return { str: p.node, list: p.list, off };
}

const samePlace = (a: Place, b: Place) => ('str' in a && 'str' in b ? a.str === b.str && a.off === b.off : !('str' in a) && !('str' in b) && a.list === b.list && a.index === b.index);

/** A comment's words as inlines: on one line, as text. */
function words(s: string): Node[] {
  const out: Node[] = [];
  for (const w of s.replace(/\s+/g, ' ').trim().split(' ')) {
    if (!w) continue;
    if (out.length) out.push({ t: 'Space' });
    out.push({ t: 'Str', c: w });
  }
  return out;
}

/** How many comments were put in on their words, and how many at the start (on the whole document, or their words not found). */
export interface CommentsPut {
  placed: number;
  atStart: number;
}

/** A document's comments put into pandoc's tree as Word's (see the top of this file). */
export function putComments(tree: { blocks: Node[] }, comments: readonly SentComment[]): CommentsPut {
  const read = readTree(tree.blocks);
  const placeable = (p: Pos): p is Placeable => p.kind === 'str' || p.kind === 'atom';
  // The start of the text: before what reads first, not in a heading (whose words a comment's would join); else a
  // paragraph of its own at the top.
  const first = read.at.find((p): p is Placeable => placeable(p) && !p.heading && !(p.kind === 'atom' && p.node.t === 'Space'));
  let top: Place | null = first ? placeOf(first, 'before') : null;
  const marks = new Map<Node[] | Node, Map<number, { ends: Node[]; starts: Node[] }>>();
  const at = (place: Place) => {
    const key = 'str' in place ? place.str : place.list;
    const pos = 'str' in place ? place.off : place.index;
    const byPos = marks.get(key) ?? new Map<number, { ends: Node[]; starts: Node[] }>();
    marks.set(key, byPos);
    const m = byPos.get(pos) ?? { ends: [], starts: [] };
    byPos.set(pos, m);
    return m;
  };
  let id = 0;
  let placed = 0;
  let atStart = 0;
  for (const c of comments) {
    if (c.highlightOnly && !c.text.trim()) continue;
    let range: [Place, Place] | null = null;
    const found = c.quote ? findPassage(read.text, c.quote) : null;
    if (found) {
      const [from, to] = [read.at[found[0]]!, read.at[found[1] - 1]!];
      // Not on a code block: a comment cannot be put there.
      if (placeable(from) && placeable(to) && !read.at.slice(found[0], found[1]).some((p) => p.kind === 'code')) range = [placeOf(from, 'before'), placeOf(to, 'after')];
    }
    const said = !c.quote ? 'On the document: ' : !range ? `On “${c.quote.exact.slice(0, 80)}${c.quote.exact.length > 80 ? '…' : ''}” (not found in this version): ` : '';
    if (!range && !top) {
      // Nothing to put it before: a paragraph of its own at the top.
      const para: Node[] = [];
      tree.blocks.unshift({ t: 'Para', c: para });
      top = { list: para, index: 0 };
    }
    const [from, to] = range ?? [top!, top!];
    if (range) placed++;
    else atStart++;
    // The comment, then each reply as a comment of its own on the same words.
    for (const [n, w] of [{ by: c.by, text: `${said}${c.text}` }, ...c.replies].entries()) {
      const one = String(id++);
      const author = (w.by || 'Someone').replace(/\s+/g, ' ').trim();
      const text = words(w.text);
      const start: Node = { t: 'Span', c: [['', ['comment-start'], [['id', one], ['author', author]]] satisfies Attr, text.length || n ? text : words('Highlighted')] };
      const end: Node = { t: 'Span', c: [['', ['comment-end'], [['id', one]]] satisfies Attr, []] };
      // On no words (at the start, or a quote's mark alone): its start and end together, in that order.
      if (!range || samePlace(from, to)) at(from).starts.push(start, end);
      else {
        at(from).starts.push(start);
        at(to).ends.unshift(end);
      }
    }
  }
  // Put in: each Str cut where marks go inside it, then each list with its gaps' marks; at one place, the comments
  // ending there before those beginning.
  const out = (m: { ends: Node[]; starts: Node[] } | undefined) => (m ? [...m.ends, ...m.starts] : []);
  const cut = new Map<Node, Node[]>();
  for (const [key, byPos] of marks) {
    if (Array.isArray(key)) continue;
    const s = key.c as string;
    const offs = [...byPos.keys()].sort((a, b) => a - b);
    const pieces: Node[] = [];
    let from = 0;
    for (const off of offs) {
      pieces.push({ t: 'Str', c: s.slice(from, off) }, ...out(byPos.get(off)));
      from = off;
    }
    pieces.push({ t: 'Str', c: s.slice(from) });
    cut.set(key, pieces);
  }
  const lists = new Set<Node[]>();
  for (const key of marks.keys()) if (Array.isArray(key)) lists.add(key);
  for (const p of read.at) if (p.kind === 'str' && cut.has(p.node)) lists.add(p.list);
  for (const list of lists) {
    const gaps = marks.get(list);
    const next: Node[] = [];
    list.forEach((n, i) => next.push(...out(gaps?.get(i)), ...(cut.get(n) ?? [n])));
    next.push(...out(gaps?.get(list.length)));
    list.splice(0, list.length, ...next);
  }
  return { placed, atStart };
}
