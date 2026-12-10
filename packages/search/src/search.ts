// What a search finds (0042, 0124, 0154), and the search for exact text (Match case): the workspace's text files read
// through the feature contract alone, as this device holds them (as .gitignore leaves them, and the spaces it holds),
// read as text (UTF-8, never through a link, large files left out); documents someone has open as their rooms have
// them now, so what was typed a moment ago is found before it reaches the file. What is kept beside a document (a
// feature's companions, its own files) and the app's own files in folders are not searched. Searching by words, from
// an index, is workspace.ts's. Files shown as they are (0198) are searched by the text their format reads (0213: a
// PDF's), as the host reads and keeps it; a line of it is a line of that text, said with the page it is on.
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import type { Condition } from './keys.js';
import { compile, PatternError, wholePattern, type Pattern } from './patterns.js';

/**
 * The page (1-based) a place in a shown file's text is on, where its format says where its pages start (`ShownText.pages`,
 * a PDF's); null where it has none. Search's own: it says a line of a PDF by its page (the kernel's until 0426's seal).
 */
export function pageOf(t: { pages?: number[] }, offset: number): number | null {
  if (!t.pages?.length) return null;
  let n = 1;
  t.pages.forEach((start, i) => {
    if (start <= offset) n = i + 1;
  });
  return n;
}

/** Files larger than this are not searched. */
export const MAX_FILE = 2 * 1024 * 1024;
/** Exact text: the most matches returned in all. */
export const MAX_MATCHES = 1000;
/** The most lines returned for a file. */
export const MAX_LINES = 100;
/** A line is cut to this many characters around what was found. */
const MAX_LINE = 240;
/** Files read at once. */
export const READ_AT_ONCE = 32;

export interface SearchLine {
  /** 1-based. */
  line: number;
  /** The line, cut around what was found if it is long. */
  text: string;
  /** What was found in `text`: [start, end) each, in order. */
  marks: [number, number][];
  /** Where the first of them starts in the whole line, and what it is as written: to find it again. */
  at: number;
  found: string;
  /** The page it is on, in a file with pages (0213: a PDF's text). */
  page?: number;
}

export interface SearchFile {
  path: string;
  /** Its document type, or null. */
  type: string | null;
  /** A document's title (null if it has none); absent for other files. */
  title?: string | null;
  /** Found in the document's open room (what is being edited now), not the file. */
  live: boolean;
  /** Its lines with what was found: by words, those with the most of the query's words first; else in order. */
  lines: SearchLine[];
  /** More lines had something than are listed. */
  more: boolean;
  /** By words with conditions (0203): its values for the properties they are on, as typed in the query. */
  values?: { key: string; value: string }[];
}

export interface SearchResult {
  /** `words`: documents with every word, in any form, best first. `exact`: the text exactly as typed. */
  mode: 'words' | 'exact';
  files: SearchFile[];
  /** More was found than is listed (by words: on the next page, `from` the files listed so far). */
  truncated: boolean;
  /** By words: how many files were found in all, where that is known without reading them (not with a phrase). */
  total?: number | null;
  /** By words: the conditions on properties the query was read to have (0203), to say how it was read. */
  conditions?: Condition[];
  /** Files shown as they are (0213: PDFs) whose text is still being read, not searched yet; absent for none. */
  reading?: number;
  /** Why nothing was searched for (0593: a pattern that is not a regular expression, as RE2 says), files none. */
  problem?: string;
}

/**
 * A text in lower case with every character in its place (0136): one whose lower case is another length (İ, whose
 * lower case is two characters) is left as it is, so a column in what is folded is the same column in the text.
 * (Lower-cased whole, every match after such a character was shown, and found again, a column further on.)
 */
export function lower(text: string): string {
  const l = text.toLowerCase();
  if (l.length === text.length) return l;
  let out = '';
  for (const ch of text) {
    const c = ch.toLowerCase();
    out += c.length === ch.length ? c : ch;
  }
  return out;
}

/** Where a phrase is in a text: [start, end) each, at most `max`. */
export function occurrences(text: string, phrase: string, caseSensitive: boolean, max = Infinity): [number, number][] {
  const hay = caseSensitive ? text : lower(text);
  const needle = caseSensitive ? phrase : lower(phrase);
  const out: [number, number][] = [];
  if (!needle) return out;
  for (let i = hay.indexOf(needle); i >= 0 && out.length < max; i = hay.indexOf(needle, i + needle.length)) out.push([i, i + needle.length]);
  return out;
}

/** A found range, and which of the query's words or phrases it is (to rank lines by how many they have). */
export type Mark = [start: number, end: number, of: number];

/**
 * The lines of a text with what was found in them, each cut around its first mark. `ranked`: those with the most of
 * the query's words first (then in order); else in order. At most `max`, and whether there were more.
 */
export function linesOf(text: string, found: Mark[], ranked: boolean, max = MAX_LINES, pages?: number[]): { lines: SearchLine[]; more: boolean } {
  if (!found.length) return { lines: [], more: false };
  const marks = [...found].sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const byLine: { line: number; start: number; end: number; marks: [number, number][]; of: Set<number> }[] = [];
  let line = 1;
  let start = 0;
  let end = text.indexOf('\n');
  if (end < 0) end = text.length;
  for (const [s, e, of] of marks) {
    while (s > end) {
      line++;
      start = end + 1;
      end = text.indexOf('\n', start);
      if (end < 0) end = text.length;
    }
    let cur = byLine[byLine.length - 1];
    if (!cur || cur.line !== line) byLine.push((cur = { line, start, end: text[end - 1] === '\r' ? end - 1 : end, marks: [], of: new Set() }));
    const last = cur.marks[cur.marks.length - 1];
    const e2 = Math.min(e, cur.end);
    // Marks that overlap (pairs of characters) are one.
    if (last && s <= last[1]) last[1] = Math.max(last[1], e2);
    else cur.marks.push([s, e2]);
    cur.of.add(of);
  }
  if (ranked) byLine.sort((a, b) => b.of.size - a.of.size || a.line - b.line);
  const lines = byLine.slice(0, max).map((l) => {
    const full = text.slice(l.start, l.end);
    const first = l.marks[0]!;
    const at = first[0] - l.start;
    const length = first[1] - first[0];
    const cut = full.length <= MAX_LINE ? 0 : Math.max(0, Math.min(at - Math.floor((MAX_LINE - length) / 2), full.length - MAX_LINE));
    const prefix = cut > 0 ? '…' : '';
    const shown = prefix + full.slice(cut, cut + MAX_LINE) + (cut + MAX_LINE < full.length ? '…' : '');
    const shift = prefix.length - cut - l.start;
    const top = prefix.length + Math.min(MAX_LINE, full.length - cut);
    const marks = l.marks
      .map(([s, e]) => [Math.max(s + shift, prefix.length), Math.min(e + shift, top)] as [number, number])
      .filter(([s, e]) => e > s);
    const page = pages ? pageOf({ pages }, l.start) : null;
    return { line: l.line, text: shown, marks, at, found: text.slice(first[0], first[1]), ...(page ? { page } : {}) };
  });
  return { lines, more: byLine.length > max };
}

/** Whether a query can be searched for: what is wrong with it, or null. */
export function badQuery(query: string): string | null {
  return !query.trim() || query.length > 500 || query.includes('\n') ? 'Search for words or a phrase of up to 500 characters, on one line' : null;
}

/**
 * The app's own files: in folders (0093: a folder's order, a manuscript's), about the folder, not in it; and the
 * workspace's own, in .kuraa (its settings, its codebook, its bibliography: 0195), which the file list leaves out too.
 */
const appFile = (path: string) => path.startsWith('.kuraa/') || path.slice(path.lastIndexOf('/') + 1).startsWith('.kuraa-');
/** Tables of data (0154): figures, not words to find, and often large. */
const dataFile = (path: string) => /\.csv$/i.test(path);

/** The files searched: those this device holds, not the app's own, tables of data, nor what is kept beside a document. */
export async function searchable(ctx: WorkspaceContext): Promise<string[]> {
  return (await ctx.list()).filter((p) => !appFile(p) && !dataFile(p) && ctx.belongsTo(p) === null).sort();
}

/** A file's text as searched (`pages`: where each page starts, in a shown file's). */
export interface FileText {
  text: string;
  live: boolean;
  pages?: number[];
}

/**
 * A file's text as searched: its open room's, else its file's; where that is not text, the text its format reads of
 * a file shown as it is (0213: a PDF's), unless `shown` is false (it may take a while the first time). Null where it
 * has none.
 */
export async function textOf(ctx: WorkspaceContext, path: string, room = true, shown = true): Promise<FileText | null> {
  const live = room ? await ctx.live(path) : null;
  const text = live ?? (await ctx.read(path, { maxBytes: MAX_FILE }));
  // Not text: binary files git would not search either; a PDF, by the text its format reads.
  if (text === null || text.includes('\0')) {
    const read = shown ? await ctx.shownText(path).catch(() => null) : null;
    return read ? { text: read.text, live: false, ...(read.pages ? { pages: read.pages } : {}) } : null;
  }
  return { text, live: live !== null };
}

/** A file's type and title, as the result lists it. */
export function described(ctx: WorkspaceContext, path: string, text: string): Pick<SearchFile, 'type' | 'title'> {
  const type = ctx.typeOf(path);
  const titled = type?.header?.title;
  return { type: type?.id ?? null, ...(titled ? { title: titled.read(text) } : {}) };
}

/**
 * The workspace searched for exact text (its case too), as this device holds it and its open documents are now; files
 * shown as they are (0213: PDFs) only where `shownRead` says their text has been read already (by the index, in the
 * background), so that a search never waits for a PDF to be read. A query that is one pattern between slashes, and
 * nothing else, is a regular expression found in its case (0593).
 */
export async function searchExact(ctx: WorkspaceContext, query: string, shownRead: (path: string) => boolean = () => false): Promise<SearchResult> {
  const source = wholePattern(query);
  let pattern: Pattern | null = null;
  if (source !== null) {
    try {
      pattern = compile(source, true);
    } catch (e) {
      if (e instanceof PatternError) return { mode: 'exact', files: [], truncated: false, problem: e.message };
      throw e;
    }
  }
  const paths = await searchable(ctx);
  const files: SearchFile[] = [];
  let total = 0;
  let truncated = false;
  for (let i = 0; i < paths.length && !truncated; i += READ_AT_ONCE) {
    const read = await Promise.all(paths.slice(i, i + READ_AT_ONCE).map(async (path) => ({ path, got: await textOf(ctx, path, true, shownRead(path)) })));
    for (const { path, got } of read) {
      if (!got) continue;
      // Most files hold no match: said at once, without going through their lines.
      if (pattern ? !pattern.in(got.text) : !got.text.includes(query)) continue;
      if (total >= MAX_MATCHES) {
        truncated = true;
        break;
      }
      const found = pattern ? pattern.find(got.text, MAX_MATCHES - total + 1) : occurrences(got.text, query, true, MAX_MATCHES - total + 1);
      if (found.length > MAX_MATCHES - total) {
        found.length = MAX_MATCHES - total;
        truncated = true;
      }
      const { lines, more } = linesOf(got.text, found.map(([s, e]) => [s, e, 0]), false, MAX_LINES, got.pages);
      total += lines.reduce((n, l) => n + l.marks.length, 0);
      if (more) truncated = true;
      files.push({ path, ...described(ctx, path, got.text), live: got.live, lines, more });
    }
  }
  return { mode: 'exact', files, truncated };
}
