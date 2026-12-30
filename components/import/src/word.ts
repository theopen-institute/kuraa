// A Word document (or OpenDocument, RTF, EPUB, HTML), as pandoc's Markdown,
// made into a folder of documents (0116): split where its chapters begin
// (its level-1 headings), or its sections too (level 2, its chapters then
// folders), or kept whole. A part's heading is its document's title; the
// headings below it move up a level, as a document's own headings go below its
// title (0093). What comes before the first heading is a document of its own.
// A Word or OpenDocument text's comments (0199, 1116) go with the document their words are in,
// as comments on those words; one on a heading a document is titled by, on
// the whole document; its replies, and whether its thread is resolved, with it.
import { parse } from 'yaml';
import type { ImportedComment, PlannedDocument, PlannedFolder } from './plan.js';
import { quoteAt } from './quote.js';

export type Split = 'chapters' | 'sections' | 'none';

const HEADER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const HEADING = /^(#{1,6})[ \t]+(.*?)[ \t]*(?:\{[^}]*\})?[ \t]*$/;

/** Its header's fields (pandoc writes the file's title and author there), and its text. */
export function splitHeader(markdown: string): { meta: Record<string, unknown>; body: string } {
  const m = HEADER.exec(markdown);
  if (!m) return { meta: {}, body: markdown };
  let meta: unknown;
  try {
    meta = parse(m[1]!);
  } catch {
    meta = null;
  }
  return { meta: meta && typeof meta === 'object' && !Array.isArray(meta) ? (meta as Record<string, unknown>) : {}, body: markdown.slice(m[0].length) };
}

/** A heading's words as a title: its Markdown taken away (emphasis, links, escapes, notes). */
export function plainTitle(markdown: string): string {
  return markdown
    .replace(/\[\^[^\]]*\]/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)(\{[^}]*\})?/g, '$1')
    .replace(/\[([^\]]*)\]\{[^}]*\}/g, '$1')
    .replace(/(\*\*|__|\*|_|~~|`)/g, '')
    .replace(/\\(.)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const metaText = (v: unknown): string | null => {
  if (typeof v === 'string' && v.trim()) return plainTitle(v);
  if (Array.isArray(v)) return v.map(metaText).filter(Boolean).join(', ') || null;
  return null;
};

/** Where a comment is, as the host's convert marks it (0199): `⟦c:ID⟧` before its words, `⟦/c:ID⟧` after. */
const MARKS = /⟦(\/?)c:([^⟧\s]+)⟧/g;
/** The comments a text's marks begin. */
const startsIn = (s: string) => [...s.matchAll(MARKS)].filter((m) => !m[1]).map((m) => m[2]!);

/** A comment the host's convert found in a Word document (0199), or an OpenDocument one (1116). */
export interface WordComment {
  id: string;
  body: string;
  author: string | null;
  date: string | null;
  /** The comment it answers, by its id, where it is a reply. */
  replyTo?: string;
  /** Its thread is resolved. */
  resolved?: boolean;
  /** The program it was written in: 'Word' where unsaid. */
  source?: string;
}

/** A comment that begins a thread, with its replies. */
interface Thread extends WordComment {
  replies: WordComment[];
}

/** The comments by what they answer: those that begin a thread, each with its replies; one that answers none here begins its own. */
function threadsOf(comments: readonly WordComment[]): Thread[] {
  const begins = (c: WordComment) => c.replyTo === undefined || c.replyTo === c.id;
  const threads = new Map(comments.filter(begins).map((c) => [c.id, { ...c, replies: [] as WordComment[] }]));
  for (const c of comments) if (!begins(c)) threads.get(c.replyTo!)?.replies.push(c);
  return comments.flatMap((c) => (begins(c) ? [threads.get(c.id)!] : threads.has(c.replyTo!) ? [] : [{ ...c, replies: [] }]));
}

/** A thread as a comment to make, on the words it quotes or (null) the whole document. */
const imported = (c: Thread, quote: ImportedComment['quote']): ImportedComment => ({
  body: c.body, author: c.author, date: c.date, quote, source: c.source ?? 'Word',
  ...(c.replies.length ? { replies: c.replies.map(({ body, author, date }) => ({ body, author, date })) } : {}),
  ...(c.resolved ? { resolved: true } : {}),
});

/**
 * A document's text without its comments' marks, and the comments they began: each quoting the words between its
 * marks, or on the whole document where it has none (on no words, or ending elsewhere).
 */
export function anchorComments(text: string, comments: ReadonlyMap<string, Thread>): { text: string; comments: ImportedComment[]; found: Set<string> } {
  const starts = new Map<string, number>();
  const ends = new Map<string, number>();
  let out = '';
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    out += text.slice(last, m.index);
    last = m.index! + m[0].length;
    (m[1] ? ends : starts).set(m[2]!, out.length);
  }
  out += text.slice(last);
  const found = new Set<string>();
  const made: ImportedComment[] = [];
  for (const [id, from] of starts) {
    const c = comments.get(id);
    if (!c) continue;
    const to = ends.get(id);
    found.add(id);
    made.push(imported(c, to !== undefined && to >= from ? quoteAt(out, from, to) : null));
  }
  return { text: out, comments: made, found };
}

interface Part { level: number; title: string; lines: string[]; marks: string[] }

/** The text's parts, at each heading of `levels` or above, outside fenced code; a heading's comments' marks taken out of its title. */
function parts(body: string, deepest: number): { before: string[]; parts: Part[] } {
  const before: string[] = [];
  const out: Part[] = [];
  let fence: string | null = null;
  for (const line of body.split('\n')) {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) fence = fence ? null : f;
    const h = fence || f ? null : HEADING.exec(line);
    if (h && h[1]!.length <= deepest) out.push({ level: h[1]!.length, title: plainTitle(h[2]!.replace(MARKS, '')) || 'Untitled', lines: [], marks: startsIn(h[2]!) });
    else (out.at(-1)?.lines ?? before).push(line);
  }
  return { before, parts: out };
}

/** Headings `by` levels up (a document's own sections, under its title), outside fenced code; never above `#`. */
export function headingsUp(text: string, by: number): string {
  if (by <= 0) return text;
  let fence: string | null = null;
  return text.split('\n').map((line) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) {
      fence = fence ? null : f;
      return line;
    }
    const m = fence ? null : /^(#{1,6})([ \t].*)$/.exec(line);
    return m ? `${'#'.repeat(Math.max(1, m[1]!.length - by))}${m[2]}` : line;
  }).join('\n');
}

const trimmed = (lines: string[]) => lines.join('\n').replace(/^\s+|\s+$/g, '');

/**
 * The text's footnotes (`[^1]: …`, with the indented lines that are still theirs), by label, and the
 * text without them. Pandoc writes every one at the end of the file: split, they would all be the
 * last document's, each chapter left with marks for notes it does not hold (0136).
 */
function takeNotes(body: string): { text: string; notes: Map<string, string> } {
  const notes = new Map<string, string>();
  const kept: string[] = [];
  let fence: string | null = null;
  let note: { label: string; lines: string[] } | null = null;
  const done = () => {
    if (note) notes.set(note.label, note.lines.join('\n').replace(/\s+$/, ''));
    note = null;
  };
  for (const line of body.split('\n')) {
    if (note && (line.trim() === '' || /^( {4}|\t)/.test(line))) {
      note.lines.push(line);
      continue;
    }
    done();
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) fence = fence ? null : f;
    const def = fence || f ? null : /^\[\^([^\]\s]+)\]:/.exec(line);
    if (def) note = { label: def[1]!, lines: [line] };
    else kept.push(line);
  }
  done();
  return { text: kept.join('\n'), notes };
}

/** Each document given the notes it marks, where it first marks them; any that none marks, the last one's. */
function giveNotes(documents: PlannedDocument[], notes: Map<string, string>): void {
  const left = new Map(notes);
  const add = (d: PlannedDocument, labels: string[]) => {
    const mine = labels.filter((l) => left.has(l)).map((l) => left.get(l)!);
    for (const l of labels) left.delete(l);
    if (mine.length) d.body = `${d.body.replace(/\s+$/, '')}\n\n${mine.join('\n\n')}`;
  };
  for (const d of documents) {
    // Those a note of its own marks in turn go with it.
    for (let labels = marked(d.body); labels.some((l) => left.has(l)); labels = marked(d.body)) add(d, labels);
  }
  const last = documents.at(-1);
  if (last) add(last, [...left.keys()]);
}

/** The notes a text marks (`[^1]`), in order, each once. */
function marked(text: string): string[] {
  return [...new Set([...text.matchAll(/\[\^([^\]\s]+)\](?!:)/g)].map((m) => m[1]!))];
}

/**
 * The folder an imported file makes: named by its title (its own, or `name`),
 * its title and author kept for Compile; its documents as `split` says; its
 * comments (0199, marked in the Markdown) on them.
 */
export function planWord(markdown: string, name: string, split: Split, media: { name: string; bytes: Uint8Array }[], comments: readonly WordComment[] = []): PlannedFolder {
  const { meta, body: whole } = splitHeader(markdown);
  const title = metaText(meta.title) ?? name;
  const author = metaText(meta.author);
  const folder: PlannedFolder = { kind: 'folder', title, items: [], compile: { title, ...(author ? { author } : {}) } };
  const documents: PlannedDocument[] = [];
  /** Comments on a heading a document is titled by: on that whole document. */
  const onWhole = new Map<PlannedDocument, string[]>();
  let pending: string[] = [];
  const doc = (t: string | null, text: string, fallback?: string, marks: string[] = []): PlannedDocument => {
    const d: PlannedDocument = { kind: 'document', title: t, ...(fallback ? { name: fallback } : {}), body: text, media };
    documents.push(d);
    onWhole.set(d, [...pending, ...marks]);
    pending = [];
    return d;
  };
  const done = () => {
    withComments(documents, comments, onWhole);
    return folder;
  };
  if (split === 'none') {
    folder.items.push(doc(title, whole.trim()));
    return done();
  }
  // Its notes apart, each to go with the document that marks it (giveNotes).
  const { text: body, notes } = takeNotes(whole);
  const { before, parts: found } = parts(body, split === 'chapters' ? 1 : 2);
  // No headings to split at: one document.
  if (!found.length) {
    folder.items.push(doc(title, whole.trim()));
    return done();
  }
  // What comes before the first heading: a document of its own, untitled where the book's title stands for it.
  if (trimmed(before)) folder.items.push(doc(null, trimmed(before), title));
  let chapter: PlannedFolder | null = null;
  for (const p of found) {
    if (split === 'sections' && p.level === 1) {
      // A chapter: a folder (its name its heading), what it says before its first section a document without a title of its own.
      chapter = { kind: 'folder', title: p.title, items: [] };
      folder.items.push(chapter);
      // Comments on the chapter's heading: on the first document in it.
      pending.push(...p.marks);
      if (trimmed(p.lines)) chapter.items.push(doc(null, headingsUp(trimmed(p.lines), 2), p.title));
      continue;
    }
    const d = doc(p.title, headingsUp(trimmed(p.lines), p.level), undefined, p.marks);
    (chapter ?? folder).items.push(d);
  }
  if (pending.length && documents.length) onWhole.get(documents.at(-1)!)!.push(...pending);
  giveNotes(documents, notes);
  return done();
}

/** Each document given the comments whose marks are in it (its text without them); any found nowhere, the first's, on the whole of it. */
function withComments(documents: PlannedDocument[], comments: readonly WordComment[], onWhole: Map<PlannedDocument, string[]>): void {
  if (!comments.length) return;
  const threads = threadsOf(comments);
  const byId = new Map(threads.map((c) => [c.id, c]));
  const placed = new Set<string>();
  for (const d of documents) {
    const r = anchorComments(d.body, byId);
    d.body = r.text;
    // A comment's start is in one place only: a heading (taken out of its words) or a text.
    const onIt = (onWhole.get(d) ?? []).filter((id) => byId.has(id) && !placed.has(id));
    for (const id of [...onIt, ...r.found]) placed.add(id);
    const mine = [...onIt.map((id) => imported(byId.get(id)!, null)), ...r.comments];
    if (mine.length) d.comments = [...(d.comments ?? []), ...mine];
  }
  const nowhere = threads.filter((c) => !placed.has(c.id));
  const first = documents[0];
  if (first && nowhere.length) first.comments = [...nowhere.map((c) => imported(c, null)), ...(first.comments ?? [])];
}
