// A folder compiled (0093): its folders and documents, in the order the file
// tree shows them (its order and its folders', what they do not name after, by
// name), joined into one Markdown document to render as any other. How deep
// something is in the tree is its heading's level: in the folder compiled, a
// folder's name and a document's title are `#` headings, one folder down `##`,
// and so on; a document's own headings go below its title; past `######`, at
// `######`. A folder said to have no heading adds none, and no level. Each
// document's header is left out, the book's own given instead (0106: its
// title page, a table of contents, numbering, a Word template, a cover). What
// is asked to be left out (a document, or a folder with all in it) is. A
// folder may give its documents no titles: they run on, a separator between.
// A document of the book's front matter (1115) goes before all of it.
// The top folders may be parts (1116): above the chapters, which are then what
// is in them, a level up, beside any document outside them.
// A folder with text of its own (0147) is headed by its text's title, its text
// first under it, its own headings one level down.
import { arranged, byShownName, draftNames, inAppFolder, isAppPath, KEEP_FILE, type FolderTexts } from '@kuraa-writer/feature-kit/workspace';

/** A file in the workspace as the tree knows it. */
export interface CompileEntry {
  path: string;
  /** A document's title (null: none); absent for other files. */
  title?: string | null;
  /**
   * A document a book is made of: its type gives its text as Pandoc's Markdown
   * (`interchange`, 0428 §4; before, `markdown`, 0123), as Pandoc markdown's and R
   * Markdown's do (R Markdown's chunks are not run when compiled, and show as code).
   */
  book?: boolean;
}

/** What a book is made of, in order: folders' headings, and documents, each at its level (1: `#`); a folder's own text (`text`, 0147) first in it, with no heading of its own. */
export type BookItem =
  | { kind: 'folder'; path: string; name: string; level: number; part?: boolean }
  | { kind: 'document'; path: string; level: number; text?: boolean };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** The app's own files (a folder's order, a component's), and git's placeholder: not in a book. */
const hidden = (path: string) => isAppPath(path) || nameOf(path) === KEEP_FILE;

/**
 * A folder's book ('' the top level): its folders and documents in the order
 * the file tree shows them, all through its folders, each at its level;
 * leaving out what `exclude` names (paths; a folder's, all in it), what is not
 * a document a book is made of, and folders with nothing in the book. The
 * folders `noHeading` names (paths) are passed through without a heading or a
 * level of their own. With `parts` (1116), a folder whose heading would be of
 * the first level is a part, and adds no level.
 */
export function bookItems(folder: string, entries: readonly CompileEntry[], orders: ReadonlyMap<string, readonly string[]>, exclude: readonly string[], noHeading: readonly string[] = [], texts: FolderTexts = () => null, parts = false): BookItem[] {
  const left = (p: string) => exclude.some((x) => p === x || p.startsWith(`${x}/`));
  const titleOf = new Map(entries.map((e) => [e.path, e.title ?? null]));
  /** Each folder's own text's title (0147), whether or not the text is in the book: what heads the folder. */
  const textTitles = new Map<string, string>();
  const walk = (dir: string, level: number, inPart = false): BookItem[] => {
    const prefix = dir ? `${dir}/` : '';
    const folders = new Set<string>();
    const files: CompileEntry[] = [];
    for (const e of entries) {
      if (!e.path.startsWith(prefix)) continue;
      const rest = e.path.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash >= 0) folders.add(rest.slice(0, slash));
      else if (!hidden(e.path)) files.push(e);
    }
    // A folder's own text (0147): first in it, not among what is arranged in it.
    const textName = dir ? texts(dir, [...folders, ...files.map((f) => nameOf(f.path))]) : null;
    const text = textName === null ? undefined : files.find((f) => nameOf(f.path) === textName);
    if (text) {
      files.splice(files.indexOf(text), 1);
      if (titleOf.get(text.path)) textTitles.set(dir, titleOf.get(text.path)!);
    }
    const own: BookItem[] = text && text.book && !left(text.path) ? [{ kind: 'document', path: text.path, level, text: true }] : [];
    // In the order the tree shows them (its contract, 0146): drafts, folders by name, then files by title; then as arranged.
    files.sort(byShownName);
    const shown = arranged(
      [...folders].sort((a, b) => a.localeCompare(b)).map((name) => ({ name, folder: true, book: false })),
      files.map((f) => ({ name: nameOf(f.path), folder: false, book: !!f.book })),
      draftNames(files),
      orders.get(dir),
    );
    return [...own, ...shown.flatMap((c): BookItem[] => {
      const path = prefix + c.name;
      if (left(path) || (c.folder && (inAppFolder(path) || c.name === '.git'))) return [];
      if (!c.folder) return c.book ? [{ kind: 'document', path, level }] : [];
      const headed = !noHeading.includes(path);
      const part = parts && headed && level === 1 && !inPart;
      const inside = walk(path, headed && !part ? level + 1 : level, inPart || part);
      if (!inside.some((i) => i.kind === 'document')) return [];
      // Headed by its text's title, where it has text of its own (0147).
      const name = textTitles.get(path) || c.name;
      return headed ? [{ kind: 'folder', path, name, level, ...(part ? { part } : {}) }, ...inside] : inside;
    })];
  };
  return walk(folder.replace(/\/+$/, ''), 1);
}

/** The documents of a folder's book, in order. */
export const documentsInOrder = (folder: string, entries: readonly CompileEntry[], orders: ReadonlyMap<string, readonly string[]>, exclude: readonly string[]): string[] =>
  bookItems(folder, entries, orders, exclude).flatMap((i) => (i.kind === 'document' ? [i.path] : []));

const HEADER = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/** A document's text without its header. */
export const withoutHeader = (text: string): string => text.replace(HEADER, '');

/**
 * A text that begins where `anchor` is (0182: links to a document with no heading of its own go there): on its first
 * heading, where that has no identifier of its own; else at the start of its first paragraph of plain words; else a
 * paragraph of its own, before it.
 */
export function anchored(text: string, anchor: string): string {
  const lines = text.split('\n');
  const i = lines.findIndex((l) => l.trim() !== '');
  const first = i < 0 ? '' : lines[i]!;
  if (/^\s{0,3}#{1,6}[ \t]+\S/.test(first) && !/\{[^}]*\}\s*$/.test(first)) lines[i] = `${first.trimEnd()} {#${anchor}}`;
  else if (i >= 0 && /^[\p{L}\p{N}"'‘“(]/u.test(first)) lines[i] = `[]{#${anchor}}${first}`;
  else return `[]{#${anchor}}\n\n${text}`;
  return lines.join('\n');
}

/** A heading at a level, at `######` at most. */
const heading = (level: number, text: string) => `${'#'.repeat(Math.min(6, Math.max(1, level)))} ${text}`;

/** A heading given attributes (`#an-identifier .a-class`): in the braces it ends with where they mark it (`# Preface {-}`), as Pandoc reads the last braces alone. */
const attributed = (line: string, attributes: string) => {
  const marked = /\{((?:\s*(?:-|\.[\w-]+))+\s*)\}\s*$/.exec(line);
  return marked ? `${line.slice(0, marked.index)}{${attributes} ${marked[1]!.trim()}}` : `${line} {${attributes}}`;
};

/** A heading with an identifier, where it is given one. */
const identified = (line: string, anchor: string | undefined) => (anchor ? attributed(line, `#${anchor}`) : line);

/** ATX headings `by` levels down (a document's own sections, under its title), outside fenced code; past `######`, at `######`. */
export function headingsDown(text: string, by = 1): string {
  if (by <= 0) return text;
  let fence: string | null = null;
  return text.split('\n').map((line) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) {
      fence = fence ? null : f;
      return line;
    }
    const m = fence ? null : /^\s{0,3}(#{1,6})(\s.*|)$/.exec(line);
    return m ? `${'#'.repeat(Math.min(6, m[1]!.length + by))}${m[2]}` : line;
  }).join('\n');
}

/** What a book is joined from: a folder's heading, or a document (its title: null for none, or where its folder gives its documents none; and its text). */
export type BookPart = {
  kind: 'folder'; name: string; level: number;
  /** A part of the book, above its chapters (1116). */
  part?: boolean;
  /** The folder (as the book's items have it). */
  path?: string;
  /** Its heading's identifier, where it begins a document (0182: a folder's own text, which has no heading of its own). */
  anchor?: string;
} | {
  kind: 'document'; title: string | null; text: string; level: number;
  /** Its heading's identifier (0182: links to the document go there); none without a heading of its own. */
  anchor?: string;
  /** Front matter (1115): between the title page and the contents, on a page of its own, its title not printed. */
  front?: boolean;
};

/** What a book says of itself (0106): its title page, and how it is put together. */
export interface BookMeta {
  title: string;
  subtitle?: string | null;
  author?: string | null;
  /** A table of contents. */
  toc?: boolean;
  /** Lists of figures and of tables (0501). */
  lof?: boolean;
  lot?: boolean;
  /** Its top-level headings as chapters (Chapter 1: …), or every heading numbered (pandoc's `number-sections`). */
  numbering?: 'chapters' | 'sections' | null;
  /** Its chapters' numbers in words (Chapter One), and on a line above the title, where it numbers them as chapters (1116). */
  chapterWords?: boolean;
  chapterLine?: boolean;
  /** Its figures, tables and equations numbered within each chapter, where its chapters are numbered (1115: Figure 2.3). */
  figuresByChapter?: boolean;
  /** Between two documents with no heading between them: a rule (`* * *`, `---`, `___`), or this text, centred. */
  separator?: string | null;
  /** Its export style's id (0471). */
  style?: string | null;
  /** Files beside the book, by name: a Word template (`reference-doc`), an EPUB's cover (`cover-image`). */
  referenceDoc?: string | null;
  cover?: string | null;
}

/** A Markdown rule: `* * *`, `---`, `___` and the like. */
const RULE = /^ {0,3}([*_-])(?:[ \t]*\1){2,}[ \t]*$/;

/** What goes between two documents with nothing between them: a rule, or the text centred, as it is (its Markdown escaped). */
export function separatorBlock(separator: string): string {
  const text = separator.trim();
  if (!text) return '';
  if (RULE.test(text)) return '* * *';
  const escaped = text.replace(/[!-/:-@[-`{-~]/g, (c) => `\\${c}`);
  return `::: {.scene-break custom-style="Scene break" style="text-align: center"}\n${escaped}\n:::`;
}

/** The class of a part's heading (1116), and of what is between a number and its title where the number has a line of its own: a line's end in the heading, `: ` in the contents (render-pandoc's parts.ts). */
export const PART = 'kuraa-part';
export const NUMBER_LINE = 'kuraa-number-line';
const ON_ITS_LINE = `[: ]{.${NUMBER_LINE}}`;

/** Marked as neither numbered nor counted (`{-}`, `.unnumbered`). */
const UNNUMBERED = /\{(?:[^}]*\s)?(?:-|\.unnumbered)(?=[\s}])[^}]*\}\s*$/;

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

/** A chapter's number in words, as a title has it (Twenty-One, One Hundred Five); in numerals from a thousand. */
export function inWords(n: number): string {
  if (n >= 1000) return String(n);
  if (n >= 100) return `${ONES[Math.floor(n / 100)]} Hundred ${inWords(n % 100)}`.trim();
  return n < 20 ? ONES[n]! : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join('-');
}

const ROMAN = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const;

/** A part's number, in Roman numerals. */
export function roman(n: number): string {
  let [said, left] = ['', n];
  for (const [value, letters] of ROMAN) for (; left >= value; left -= value) said += letters;
  return said;
}

/**
 * The top-level headings, outside fenced code, as chapters (Chapter 1: …, Chapter 2: …; 1116: Chapter One, the number
 * on a line of its own); one marked unnumbered, as a part is, left as it is.
 */
export function chapters(text: string, o: { words?: boolean; line?: boolean } = {}): string {
  let fence: string | null = null;
  let n = 0;
  return text.split('\n').map((line) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) {
      fence = fence ? null : f;
      return line;
    }
    const m = fence ? null : /^\s{0,3}#[ \t]+(.*)$/.exec(line);
    if (!m || UNNUMBERED.test(line)) return line;
    n++;
    return `# Chapter ${o.words ? inWords(n) : n}${o.line ? ON_ITS_LINE : ': '}${m[1]}`;
  }).join('\n');
}

/** The class of the div a front matter document is in, for what renders the book to place it (render-pandoc's front-matter.ts). */
export const FRONT_MATTER = 'kuraa-front-matter';

/** A document's text without its header, nor its title where it begins with that as a heading. */
function untitled(text: string, title: string | null): string {
  const body = withoutHeader(text).trim();
  return title && body.split('\n', 1)[0]!.trim() === `# ${title}` ? body.slice(body.indexOf('\n') + 1 || body.length).trim() : body;
}

/**
 * The book: its header (title, subtitle, author; a table of contents, numbered
 * sections, a Word template and a cover where asked), its front matter, each
 * document of it without its title (1115), then each folder's heading (a
 * part's with its number: 1116) and each document at its level: its title as
 * its heading (unless it begins with that heading already) and its own
 * headings below it; a document without a title, its own headings below its
 * folder's, and the separator before it where it follows another document with
 * no heading between them.
 */
export function joinBook(book: BookMeta | string, parts: readonly BookPart[]): string {
  const meta: BookMeta = typeof book === 'string' ? { title: book } : book;
  const sep = meta.separator ? separatorBlock(meta.separator) : '';
  const front: string[] = [];
  const out: string[] = [];
  let afterDocument = false;
  let part = 0;
  for (const p of parts) {
    if (p.kind === 'document' && p.front) {
      front.push(`::: {${p.anchor ? `#${p.anchor} ` : ''}.${FRONT_MATTER}}\n${headingsDown(untitled(p.text, p.title))}\n:::`);
      continue;
    }
    if (p.kind === 'folder') {
      // A part is not numbered as a heading is: neither with the chapters, nor by pandoc.
      out.push(p.part
        ? attributed(heading(1, UNNUMBERED.test(p.name) ? p.name : `Part ${roman(++part)}${ON_ITS_LINE}${p.name}`), `${p.anchor ? `#${p.anchor} ` : ''}.${PART} .unnumbered`)
        : identified(heading(p.level, p.name), p.anchor));
      afterDocument = false;
      continue;
    }
    const body = untitled(p.text, p.title);
    if (!p.title) {
      if (sep && afterDocument) out.push(sep);
      const down = headingsDown(body, p.level - 1);
      out.push(p.anchor ? anchored(down, p.anchor) : down);
    } else {
      out.push(`${identified(heading(p.level, p.title), p.anchor)}\n\n${headingsDown(body, p.level)}`.trim());
    }
    afterDocument = true;
  }
  const yaml = (s: string) => JSON.stringify(s);
  const header = [`title: ${yaml(meta.title)}`];
  if (meta.subtitle) header.push(`subtitle: ${yaml(meta.subtitle)}`);
  if (meta.author) header.push(`author: ${yaml(meta.author)}`);
  if (meta.toc) header.push('toc: true');
  if (meta.lof) header.push('lof: true');
  if (meta.lot) header.push('lot: true');
  if (meta.numbering === 'sections') header.push('number-sections: true');
  // By chapter only where its chapters show their numbers; as Quarto's header says it.
  if (meta.numbering && meta.figuresByChapter) header.push('crossref:\n  chapters: true');
  if (meta.style) header.push(`style: ${yaml(meta.style)}`);
  if (meta.referenceDoc) header.push(`reference-doc: ${yaml(meta.referenceDoc)}`);
  if (meta.cover) header.push(`cover-image: ${yaml(meta.cover)}`);
  const text = out.filter(Boolean).join('\n\n');
  return `---\n${header.join('\n')}\n---\n\n${[...front, meta.numbering === 'chapters' ? chapters(text, { words: meta.chapterWords, line: meta.chapterLine }) : text].join('\n\n')}\n`;
}
