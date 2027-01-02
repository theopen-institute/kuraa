// What Compile keeps of a folder (0093), in a file in it, `.kuraa-compile.yml`,
// plain YAML that moves with the folder and is read by whoever reads it:
//
//   # Kuraa's Compile: …
//   title: The Coast        the book's title, when this folder is compiled
//   format: docx            how it was last compiled
//   heading: false          compiled inside another, its name is no heading
//   titles: false           its documents' titles are no headings (0106)
//   target-words: 80000     the book's target in words (0094)
//   target-date: 2027-06-30 the day the target is to be reached by (1159)
//   exclude:                what in this folder is left out of any compile
//     - notes.md
//     - research
//   statuses:               only documents with one of these, when this folder is compiled (1134)
//     - Final draft
//   front-matter:           documents in it between a book's title page and its contents (1115)
//     - dedication.md
//
// and the book's own (0106), when this folder is compiled:
//
//   subtitle: A novel
//   author: Ada Byron
//   toc: true               a table of contents
//   lof: true               a list of figures (0501), and lot: true a list of tables
//   numbering: chapters     Chapter 1: …; or sections: 1, 1.1, …
//   chapter-words: true     Chapter One: …, where its chapters are numbered so (1116)
//   chapter-line: true      the number on a line above the title, there too
//   figures-by-chapter: true    Figure 2.3, where its chapters are numbered (1115)
//   parts: true             its top folders as parts: Part I, on a page of its own (1116)
//   separator: "#"          between documents with no heading between them
//   style: manuscript       its export style (0471: .kuraa/styles/manuscript/)
//   reference-doc: templates/manuscript.docx    a Word book's styles (workspace path)
//   cover-image: art/cover.jpg                  an EPUB's cover (workspace path)
//
// What is left out, and what is front matter, is named as the folder's order
// names it: by name, in its own folder. A document left out is left out of every compile that would
// have it: whether it is in a book is the document's own.
import { interchangeOf } from '@kuraa-writer/feature-kit/workspace';
import { isMap, isScalar, parseDocument, stringify, type Scalar } from 'yaml';
import type { CompileRequest } from './compiling.js';

export const COMPILE_FILE = '.kuraa-compile.yml';

export const FORMATS = ['docx', 'pdf', 'html', 'epub'] as const;
export type CompileFormat = (typeof FORMATS)[number];

const HEADER = '# Kuraa’s Compile for this folder: the book’s title, format and settings when it is compiled,\n# and what in it (by name) is left out of any compile.\n';

export const NUMBERINGS = ['chapters', 'sections'] as const;
export type Numbering = (typeof NUMBERINGS)[number];

/** A Word document a Word book may take its styles from; an image an EPUB may have on its cover (0106). */
export const isTemplate = (path: string): boolean => /\.docx$/i.test(path);
/** An export style's id (0471): its folder's name in .kuraa/styles/, as render-pandoc reads it. */
export const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** The export style whose file this is (`.kuraa/styles/<id>/style.yml`, 0471), by its id; null for any other file. */
export function styleIdOf(path: string): string | null {
  const id = /^\.kuraa\/styles\/([^/]+)\/style\.yml$/.exec(path)?.[1];
  return id && STYLE_ID.test(id) ? id : null;
}

/** An export style's name, as its file gives it (`name:`), else its id. */
export function styleName(id: string, text: string): string {
  try {
    const doc = parseDocument(text);
    const name = isMap(doc.contents) ? doc.get('name') : null;
    return typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : id;
  } catch {
    return id;
  }
}
export const isCoverImage = (path: string): boolean => /\.(png|jpe?g|gif|svg|webp)$/i.test(path);

/** Whether a file is a document a book is made of (as the host's compile has them): its type gives Pandoc's Markdown (0428 §4: its `interchange`). */
export const isBookDocument = (type: Parameters<typeof interchangeOf>[0]): boolean => !!interchangeOf(type).pandoc;

export interface FolderCompile {
  /** The folder ('' the top level), without a trailing `/`. */
  folder: string;
  title: string | null;
  /** Whether its name is a heading where it is compiled inside another (false: no heading, nor a level, of its own). */
  heading: boolean;
  /** The book's target in words, when this folder is compiled (0094). */
  target: number | null;
  /** The day the target is to be reached by, `2027-06-30` (1159). */
  targetDate: string | null;
  format: CompileFormat | null;
  /** Names in the folder left out of any compile. */
  exclude: string[];
  /** Only documents with one of these statuses, when this folder is compiled (1134); none: whatever their status. */
  statuses: string[];
  /** Names of the documents in the folder that are front matter: between a book's title page and its contents (1115). */
  frontMatter: string[];
  /** Whether its documents' titles are headings (false: they run on, a separator between: 0106). */
  titles: boolean;
  /** The book's own, when this folder is compiled (0106). */
  subtitle: string | null;
  author: string | null;
  toc: boolean;
  /** Lists of the figures and the tables it numbers (0501). */
  lof: boolean;
  lot: boolean;
  numbering: Numbering | null;
  /** Its chapters' numbers in words (Chapter One), and on a line above the title, where it numbers them as chapters (1116). */
  chapterWords: boolean;
  chapterLine: boolean;
  /** Its figures, tables and equations numbered within each chapter (Figure 2.3), where its chapters are numbered (1115). */
  figuresByChapter: boolean;
  /** Its top folders as parts (Part I), what is in them its chapters (1116). */
  parts: boolean;
  separator: string | null;
  /** Its export style's id (0471), in place of the workspace's default. */
  style: string | null;
  /** Workspace paths: a Word template, an EPUB's cover. */
  referenceDoc: string | null;
  cover: string | null;
}

/** A folder Compile says nothing of. */
export const emptyCompile = (folder: string): FolderCompile => ({
  folder, title: null, format: null, heading: true, target: null, targetDate: null, exclude: [], statuses: [], frontMatter: [],
  titles: true, subtitle: null, author: null, toc: false, lof: false, lot: false, numbering: null, chapterWords: false, chapterLine: false, figuresByChapter: false, parts: false, separator: null, style: null, referenceDoc: null, cover: null,
});

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const inFolder = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);

/** The folder a Compile file is about ('' the top), or null if the path is not one. */
export function compileFolder(path: string): string | null {
  if (path === COMPILE_FILE) return '';
  return path.endsWith(`/${COMPILE_FILE}`) ? path.slice(0, -COMPILE_FILE.length - 1) : null;
}

export const compileFileOf = (folder: string): string => inFolder(folder, COMPILE_FILE);

/** Statuses as a file or a request gives them: words, each once. */
export const statusesOf = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.flatMap((s) => (typeof s === 'string' && s.trim() ? [s.trim().slice(0, 200)] : [])))] : []);

/** A folder's Compile settings as its file says; what it does not say well is passed over. */
export function readCompile(folder: string, text: string): FolderCompile {
  let v: unknown;
  try {
    v = parseDocument(text).toJS();
  } catch {
    v = null;
  }
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const title = typeof o.title === 'string' && o.title.trim() ? o.title.trim() : null;
  const format = FORMATS.includes(o.format as CompileFormat) ? (o.format as CompileFormat) : null;
  const names = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x.trim() && !x.includes('/')).map((x) => x.trim()))] : []);
  const target = typeof o['target-words'] === 'number' && o['target-words'] >= 1 ? Math.round(o['target-words']) : null;
  const targetDate = dayOf(o['target-date']);
  const words = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
  const path = (v: unknown, kind: (p: string) => boolean) => (typeof v === 'string' && kind(v.trim()) && !v.split('/').includes('..') ? v.trim().replace(/^\/+/, '') : null);
  return {
    folder, title, format, heading: o.heading !== false, target, targetDate, exclude: names(o.exclude), statuses: statusesOf(o.statuses), frontMatter: names(o['front-matter']),
    titles: o.titles !== false,
    subtitle: words(o.subtitle),
    author: words(o.author),
    toc: o.toc === true,
    lof: o.lof === true,
    lot: o.lot === true,
    numbering: NUMBERINGS.includes(o.numbering as Numbering) ? (o.numbering as Numbering) : null,
    chapterWords: o['chapter-words'] === true,
    chapterLine: o['chapter-line'] === true,
    figuresByChapter: o['figures-by-chapter'] === true,
    parts: o.parts === true,
    separator: words(o.separator),
    style: typeof o.style === 'string' && STYLE_ID.test(o.style.trim()) ? o.style.trim() : null,
    referenceDoc: path(o['reference-doc'], isTemplate),
    cover: path(o['cover-image'], isCoverImage),
  };
}

/** A day as the file writes it, or null: one that is in the calendar. */
export function dayOf(v: unknown): string | null {
  const day = typeof v === 'string' ? v.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(`${day}T00:00:00Z`).toJSON()?.slice(0, 10) === day ? day : null;
}

/** The words a day, today's among them, that reach the target by its day (1159); null where it is reached, or the day is past. */
export function wordsADay(words: number, target: number, by: string, today: string): number | null {
  const days = (Date.parse(`${by}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000 + 1;
  return words < target && days >= 1 ? Math.ceil((target - words) / days) : null;
}

/** What the file says of a folder's settings, by its keys, in the order a new file has them. */
function bodyOf(c: FolderCompile): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (c.title) body.title = c.title;
  if (c.format) body.format = c.format;
  if (c.subtitle) body.subtitle = c.subtitle;
  if (c.author) body.author = c.author;
  if (c.toc) body.toc = true;
  if (c.lof) body.lof = true;
  if (c.lot) body.lot = true;
  if (c.numbering) body.numbering = c.numbering;
  if (c.chapterWords) body['chapter-words'] = true;
  if (c.chapterLine) body['chapter-line'] = true;
  if (c.figuresByChapter) body['figures-by-chapter'] = true;
  if (c.parts) body.parts = true;
  if (c.separator) body.separator = c.separator;
  if (c.style) body.style = c.style;
  if (c.referenceDoc) body['reference-doc'] = c.referenceDoc;
  if (c.cover) body['cover-image'] = c.cover;
  if (!c.heading) body.heading = false;
  if (!c.titles) body.titles = false;
  if (c.target) body['target-words'] = c.target;
  if (c.targetDate) body['target-date'] = c.targetDate;
  if (c.exclude.length) body.exclude = [...c.exclude].sort();
  if (c.statuses.length) body.statuses = [...c.statuses].sort();
  if (c.frontMatter.length) body['front-matter'] = [...c.frontMatter].sort();
  return body;
}

/** The keys Compile writes; any other in the file is whoever wrote it's. */
const KEYS = ['title', 'format', 'subtitle', 'author', 'toc', 'lof', 'lot', 'numbering', 'chapter-words', 'chapter-line', 'figures-by-chapter', 'parts', 'separator', 'style', 'reference-doc', 'cover-image', 'heading', 'titles', 'target-words', 'target-date', 'exclude', 'statuses', 'front-matter'] as const;

/**
 * A folder's Compile file; null (none) where it says nothing.
 *
 * Given the file as it is (`was`), only what changed is changed in it (0136): the file is plain YAML that people
 * read and write, and written afresh at every change it lost the keys Compile does not know and every comment
 * written in it. A key whose reading is as it was is left as written; with no key left at all there is no file.
 * A file that is not a mapping is written afresh, as one that was not there.
 */
export function writeCompile(c: FolderCompile, was?: string | null): string | null {
  const body = bodyOf(c);
  const fresh = () => (Object.keys(body).length ? HEADER + stringify(body) : null);
  if (!was) return fresh();
  let doc: ReturnType<typeof parseDocument>;
  try {
    doc = parseDocument(was);
  } catch {
    return fresh();
  }
  const map = doc.contents;
  if (doc.errors.length || !isMap(map)) return fresh();
  const before = bodyOf(readCompile(c.folder, was));
  let same = true;
  for (const k of KEYS) {
    const v = body[k];
    if (JSON.stringify(v) === JSON.stringify(before[k])) continue;
    same = false;
    if (v === undefined) {
      // A comment above the key (the file's first lines, where it is the first) stays, above what follows.
      const i = map.items.findIndex((p) => isScalar(p.key) && p.key.value === k);
      const comment = i < 0 ? null : (map.items[i]!.key as Scalar).commentBefore;
      doc.delete(k);
      const next = i < 0 ? null : map.items[i]?.key;
      if (comment && isScalar(next)) next.commentBefore = next.commentBefore ? `${comment}\n${next.commentBefore}` : comment;
      else if (comment && map.items.length) map.comment = map.comment ? `${comment}\n${map.comment}` : comment;
    }
    // (A plain value set in place keeps how it was written, and a comment on its line.)
    else doc.set(k, Array.isArray(v) ? doc.createNode(v) : v);
  }
  // Nothing changed: as it was, to the letter (written out, its spacing would be the writer's).
  if (same && map.items.length) return was;
  return map.items.length ? doc.toString() : null;
}

/** The folders whose documents' titles are no headings (paths, '' the top level: 0106). */
export const noTitlesPaths = (all: readonly FolderCompile[]): string[] => all.filter((c) => !c.titles).map((c) => c.folder);

/** The folders whose names are no heading where they are compiled (paths). */
export const noHeadingPaths = (all: readonly FolderCompile[]): string[] => all.filter((c) => !c.heading && c.folder).map((c) => c.folder);

/** Every path left out, from every folder's settings (a folder's: all in it). */
export const excludedPaths = (all: readonly FolderCompile[]): string[] => all.flatMap((c) => c.exclude.map((n) => inFolder(c.folder, n)));

/**
 * A folder compiled as its settings have it, and those of every folder (`all`): what the panel asks for where nothing
 * in it was changed.
 */
export function requestOf(all: readonly FolderCompile[], folder: string): CompileRequest {
  const c = all.find((x) => x.folder === folder) ?? emptyCompile(folder);
  const under = (x: string) => !folder || x === folder || x.startsWith(`${folder}/`);
  const given = <T>(v: T | null): T | undefined => v ?? undefined;
  return {
    exclude: excludedPaths(all).filter(under),
    statuses: c.statuses,
    noHeading: noHeadingPaths(all).filter((x) => x !== folder && under(x)),
    noTitles: noTitlesPaths(all).filter(under),
    frontMatter: frontMatterPaths(all).filter(under),
    title: given(c.title), subtitle: given(c.subtitle), author: given(c.author),
    toc: c.toc, lof: c.lof, lot: c.lot, numbering: given(c.numbering), chapterWords: c.chapterWords, chapterLine: c.chapterLine,
    figuresByChapter: c.figuresByChapter, parts: c.parts, separator: given(c.separator), style: given(c.style),
    referenceDoc: given(c.referenceDoc), cover: given(c.cover),
  };
}

/** What leaves a path out: it, or a folder it is in; null where nothing does. */
export function excludedBy(all: readonly FolderCompile[], path: string): string | null {
  return excludedPaths(all).find((x) => path === x || path.startsWith(`${x}/`)) ?? null;
}

/** The settings with a path left out of compiles, or put back (in its folder's). */
export function withIncluded(c: FolderCompile, name: string, include: boolean): FolderCompile {
  return { ...c, exclude: include ? c.exclude.filter((n) => n !== name) : [...new Set([...c.exclude, name])] };
}

/** The documents that are front matter (paths: 1115). */
export const frontMatterPaths = (all: readonly FolderCompile[]): string[] => all.flatMap((c) => c.frontMatter.map((n) => inFolder(c.folder, n)));

/** The settings with a document made front matter, or no longer (in its folder's: 1115). */
export function withFrontMatter(c: FolderCompile, name: string, front: boolean): FolderCompile {
  return { ...c, frontMatter: front ? [...new Set([...c.frontMatter, name])] : c.frontMatter.filter((n) => n !== name) };
}

/** A path under a rename: where it is now, if `from` (it, or a folder it is in) moved to `to`. */
const moved = (path: string, from: string, to: string): string | null => (path === from ? to : path.startsWith(`${from}/`) ? to + path.slice(from.length) : null);

/** The settings naming a file or folder no more. */
const forgetting = (c: FolderCompile, name: string): FolderCompile => withFrontMatter(withIncluded(c, name, true), name, false);

/** The folders whose settings change: those in `first`, then any `change` changes (given each folder's settings as `first` left them). */
function changed(byFolder: ReadonlyMap<string, FolderCompile>, first: FolderCompile[], change: (c: FolderCompile) => FolderCompile): FolderCompile[] {
  const out = new Map(first.map((c) => [c.folder, c]));
  for (const c of new Map([...byFolder, ...out]).values()) {
    const next = change(c);
    if (next !== c) out.set(c.folder, next);
  }
  return [...out.values()];
}

/**
 * The folders' settings that change when a file or folder is renamed or moved:
 * left out, or front matter, it stays so, under its new name in its new folder
 * (the document's own). A folder moving takes its own file along.
 * A book's Word template or cover renamed or moved (or a folder it is in) is
 * followed there (0106).
 */
export function afterRename(byFolder: ReadonlyMap<string, FolderCompile>, from: string, to: string): FolderCompile[] {
  const first: FolderCompile[] = [];
  const was = byFolder.get(folderOf(from));
  const [out, front] = [!!was?.exclude.includes(nameOf(from)), !!was?.frontMatter.includes(nameOf(from))];
  if (was && (out || front)) {
    const [fromDir, toDir] = [folderOf(from), folderOf(to)];
    const renamed = (names: string[]) => names.map((n) => (n === nameOf(from) ? nameOf(to) : n));
    if (fromDir === toDir) first.push({ ...was, exclude: renamed(was.exclude), frontMatter: renamed(was.frontMatter) });
    else {
      let there = byFolder.get(toDir) ?? emptyCompile(toDir);
      if (out) there = withIncluded(there, nameOf(to), false);
      if (front) there = withFrontMatter(there, nameOf(to), true);
      first.push(forgetting(was, nameOf(from)), there);
    }
  }
  return changed(byFolder, first, (c) => {
    const referenceDoc = c.referenceDoc && moved(c.referenceDoc, from, to);
    const cover = c.cover && moved(c.cover, from, to);
    return referenceDoc || cover ? { ...c, referenceDoc: referenceDoc || c.referenceDoc, cover: cover || c.cover } : c;
  });
}

/** The folders' settings that change when a file or folder is deleted: it is no longer named, nor a book's template or cover. */
export function afterDelete(byFolder: ReadonlyMap<string, FolderCompile>, path: string): FolderCompile[] {
  const was = byFolder.get(folderOf(path));
  const first = was && (was.exclude.includes(nameOf(path)) || was.frontMatter.includes(nameOf(path))) ? [forgetting(was, nameOf(path))] : [];
  const gone = (p: string | null) => !!p && moved(p, path, path) !== null;
  return changed(byFolder, first, (c) => (gone(c.referenceDoc) || gone(c.cover) ? { ...c, referenceDoc: gone(c.referenceDoc) ? null : c.referenceDoc, cover: gone(c.cover) ? null : c.cover } : c));
}
