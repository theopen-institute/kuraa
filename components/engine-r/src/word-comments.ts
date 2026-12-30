// A document's comments put into what R renders as Word (0216), as Word's own
// comments: each on the words it is on, in the Markdown pandoc reads, as pandoc's
// Word writer takes them (the engine's since 0311: it takes comments for Word,
// `takesComments`, as render-pandoc does in pandoc's tree; the core knows no
// format's comments):
//
//   [Which one?]{.comment-start id="0" author="Ed"}the old harbour[]{.comment-end id="0"}
//
// Its passage is found as a device's highlight is (the kernel's readable:
// the text as a reader sees it, each character where it is in the source):
// exactly, the occurrence its prefix and suffix agree with best, else
// approximately. Its replies are comments of their own on the same words, by
// whoever wrote them, after it, as pandoc writes no threads: which are one, and
// which resolved, is given back (`threads`), to put into the file R made
// (author.ts, run-kit's writeWordThreads). A comment on the whole document, or one whose
// passage is not in this version, is on the start of the text, saying so. A
// highlight with nothing written is left out: a Word comment has words.
//
// In a book joined from several documents (0999), a comment that names where its
// document begins (`within`) is found only in that document's part, from the line
// with that identifier to the line with the next of `parts`: at the part's start
// where it is on the whole document, and left out where its words are not there.
import { wordDate, type SentComment, type WordThread } from '@kuraa-writer/run-kit';
import { findQuote, readable } from '@kuraa-writer/feature-kit/workspace';
import { pandocIdentifier } from '@kuraa-writer/links/contract';

/** Where a comment's marks go in the source, and how many were placed on their words and how many at the start. */
export interface Commented {
  text: string;
  /** Comments (threads) on their words. */
  placed: number;
  /** Comments at the start: on the whole document, or their words not found. */
  atStart: number;
  /** In a book: comments left out, their words not in their document's part. */
  leftOut?: number;
  /** Which of the comments put in are one thread, by the ids they were given, and which are resolved. */
  threads: WordThread[];
}

/** Where each of a book's documents is in the source, by its identifier: from its line to the next one's (0999). */
function partsOf(source: string, ids: ReadonlySet<string>): Map<string, [number, number]> {
  const starts: { id: string; at: number }[] = [];
  for (const id of ids) {
    const i = source.indexOf(`{#${id}}`);
    if (i >= 0) starts.push({ id, at: source.lastIndexOf('\n', i - 1) + 1 });
  }
  starts.sort((a, b) => a.at - b.at);
  return new Map(starts.map((x, i) => [x.id, [x.at, starts[i + 1]?.at ?? source.length]]));
}

/**
 * A comment's words for its span, read by pandoc as words and nothing else: on one line, and every ASCII punctuation
 * character that is markup escaped (Pandoc's Markdown lets a backslash stand before any): a commenter's text is no
 * Markdown, and a raw `` `<w:r>…</w:r>`{=openxml} `` in it would otherwise go into the owner's Word file as it is
 * written (an image, a field that fetches something). Quotes, apostrophes, hyphens and full stops are left as they
 * are: inside a span they are markup only for typography (curly quotes, dashes, an ellipsis), which escaping them
 * would undo.
 */
const words = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[!#$%&()*+,/:;<=>?@[\\\]^_`{|}~]/g, '\\$&');
/** A value in a span's attributes: in its quotes, on one line, its quotes and backslashes escaped. */
const attr = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/(["\\])/g, '\\$1');

/** Where code and math are in the source (fenced, `inline`, $math$): a passage's marks go outside them. */
function guarded(source: string): { blocks: [number, number][]; inline: [number, number][] } {
  const blocks: [number, number][] = [];
  const re = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\1[^\n]*(?:\n|$)|$)/gm;
  for (const m of source.matchAll(re)) blocks.push([m.index!, m.index! + m[0].length]);
  const inline: [number, number][] = [];
  for (const m of source.matchAll(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)|\$\$[\s\S]+?\$\$|\$(?=\S)[^$\n]*?\S\$(?!\d)/g)) inline.push([m.index!, m.index! + m[0].length]);
  return { blocks, inline };
}

/** Where a passage is in the source, from its first character to after its last; null where it is not found. */
function findPassage(source: string, read: { text: string; at: number[] }, q: NonNullable<SentComment['quote']>, [lo, hi]: [number, number] = [0, read.text.length]): [number, number] | null {
  const exact = readable(q.exact, false).text.trim();
  if (!exact) return null;
  const prefix = q.prefix ? readable(q.prefix, false).text : '';
  const suffix = q.suffix ? readable(q.suffix, false).text : '';
  // Exactly, the occurrence its prefix and suffix agree with best; else approximately (the kernel's findQuote). In
  // what is read from `lo` to `hi` (a book's document's part, 0999).
  const best = findQuote(read.text.slice(lo, hi), exact, { prefix, suffix });
  if (!best || best.end <= best.start) return null;
  const from = read.at[best.start + lo]!;
  const last = read.at[best.end - 1 + lo]!;
  const to = last + ((source.codePointAt(last) ?? 0) > 0xffff ? 2 : 1);
  return [from, to];
}

/** A document's Markdown with its comments as Word's (see the top of this file). */
export function withWordComments(source: string, comments: readonly SentComment[], bookParts: readonly string[] = []): Commented {
  const read = readable(source);
  const { blocks, inline } = guarded(source);
  // The start of the text: where what reads first is (after the header), else the end of the header; not in a
  // heading, whose identifier pandoc makes from all its words, a comment's too.
  const header = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\r?\n/.exec(source);
  const inHeading = (i: number) => /^ {0,3}#/.test(source.slice(source.lastIndexOf('\n', i - 1) + 1));
  const top = read.at.find((i) => !inHeading(i)) ?? read.at[0] ?? (header ? header[0].length : 0);
  const marks = new Map<number, { ends: string[]; starts: string[]; after: string[] }>();
  const at = (pos: number) => {
    const m = marks.get(pos) ?? { ends: [], starts: [], after: [] };
    marks.set(pos, m);
    return m;
  };
  /** Headings whose identifier is written out, by where their line starts. */
  const named = new Set<number>();
  let id = 0;
  let placed = 0;
  let atStart = 0;
  let leftOut = 0;
  const threads: WordThread[] = [];
  // A book's documents' parts (0999), where its comments name them: each to where the next document begins.
  const book = comments.some((c) => c.within !== undefined);
  const parts = book ? partsOf(source, new Set([...bookParts, ...comments.flatMap((c) => (c.within !== undefined ? [c.within] : []))])) : new Map<string, [number, number]>();
  /** Where in what is read each part is, from its first character read to after its last. */
  const first = (a: number) => {
    const i = read.at.findIndex((x) => x >= a);
    return i < 0 ? read.at.length : i;
  };
  const partsRead = new Map([...parts].map(([k, [a, b]]) => [k, [first(a), first(b)] as [number, number]]));
  for (const c of comments) {
    if (c.highlightOnly && !c.text.trim()) continue;
    const inPart = c.within !== undefined ? partsRead.get(c.within) : undefined;
    let range = c.quote && (c.within === undefined || inPart) ? findPassage(source, read, c.quote, inPart) : null;
    if (range) {
      let [from, to] = range;
      // An escape's backslash stays with what it escapes.
      if (from > 0 && source[from - 1] === '\\' && source[from - 2] !== '\\') from--;
      // Outside code and math: inline, around it; in a fenced block, not placed.
      for (const [a, b] of inline) {
        if (from > a && from < b) from = a;
        if (to > a && to < b) to = b;
      }
      if (blocks.some(([a, b]) => (from >= a && from < b) || (to > a && to <= b))) range = null;
      else range = [from, to];
    }
    const said = !c.quote ? 'On the document: ' : !range ? `On “${c.quote.exact.slice(0, 80)}${c.quote.exact.length > 80 ? '…' : ''}” (not found in this version): ` : '';
    if (c.within !== undefined && !range) {
      // In a book: on the whole document, at the start of its part (not in a heading, where there is more); else left out.
      const reads = inPart ? read.at.slice(inPart[0], inPart[1]) : [];
      const start = c.quote ? undefined : (reads.find((i) => !inHeading(i)) ?? reads[0]);
      if (start === undefined) {
        leftOut++;
        continue;
      }
      range = [start, start];
    }
    const [from, to] = range ?? [top, top];
    if (range && c.quote) placed++;
    else atStart++;
    // In a heading with no identifier of its own: the one its words make, written out after it.
    for (const pos of new Set([from, to])) {
      const lineStart = source.lastIndexOf('\n', pos - 1) + 1;
      const lineEnd = source.indexOf('\n', pos) < 0 ? source.length : source.indexOf('\n', pos);
      const line = source.slice(lineStart, lineEnd);
      if (!/^ {0,3}#{1,6}[ \t]/.test(line) || /\{[^}]*\}[ \t]*#*[ \t]*$/.test(line) || named.has(lineStart)) continue;
      named.add(lineStart);
      at(lineEnd).after.push(` {#${pandocIdentifier(readable(line).text.replace(/[ \t]#+[ \t]*$/, '').trim())}}`);
    }
    // The comment, then each reply as a comment of its own on the same words.
    const thread: WordThread = { ids: [], resolved: c.resolved === true };
    threads.push(thread);
    for (const [n, w] of [{ by: c.by, text: `${said}${c.text}`, date: c.date }, ...c.replies].entries()) {
      const one = String(id++);
      thread.ids.push(one);
      const date = wordDate(w.date);
      const start = `[${words(w.text) || (n ? '' : 'Highlighted')}]{.comment-start id="${one}" author="${attr(w.by || 'Someone')}"${date ? ` date="${date}"` : ''}}`;
      const end = `[]{.comment-end id="${one}"}`;
      // On no words: its start and end together, in that order.
      if (from === to) at(from).starts.push(start + end);
      else {
        at(from).starts.push(start);
        at(to).ends.unshift(end);
      }
    }
  }
  // Put in from the end, so each place is where it was: at one place, comments ending before those beginning.
  let text = source;
  for (const pos of [...marks.keys()].sort((a, b) => b - a)) {
    const m = marks.get(pos)!;
    text = `${text.slice(0, pos)}${m.ends.join('')}${m.starts.join('')}${m.after.join('')}${text.slice(pos)}`;
  }
  return { text, placed, atStart, ...(book ? { leftOut } : {}), threads };
}
