// A folder compiled (0093, 0106), in Compile's host half (0126): what a folder's
// book could have, for the panel's outline, and the folder's documents joined
// into one, for the core to render. Through the feature contract alone: the
// files this device holds, their types (which are documents a book is made of,
// their titles, their words: 0123), the folders' orders, and each document as
// it is now (its open room's text, else its file).
import { orderedFolder, parseOrder, type CompiledFolder, type WorkspaceContext, type Json } from '@kuraa-writer/host-kit';
import { interchangeOf, notIncludedText, proseWords, withIncludes } from '@kuraa-writer/feature-kit/workspace';
import { detailsOfText } from '@kuraa-writer/details/contract';
import { inTemplates, TEMPLATES_FOLDERS } from '@kuraa-writer/templates/contract';
import { bookItems, joinBook, type BookItem, type BookPart, type CompileEntry } from './book.js';
import { isBookDocument, isCoverImage, isTemplate, statusesOf, STYLE_ID } from './settings.js';

/** How a folder is compiled (0093, 0106), as the panel asks the core's render for it: its `compile`. */
export interface CompileRequest {
  /** What is left out (workspace paths; a folder's, all in it). */
  exclude?: string[];
  /** Only documents with one of these statuses (1134); none: whatever their status. */
  statuses?: string[];
  /** Folders (paths) whose names are no heading, nor a level. */
  noHeading?: string[];
  /** Folders (paths; '' the top level) whose documents' titles are no headings: what is in them runs on, a separator between (0106). */
  noTitles?: string[];
  /** Documents (paths) of the book's front matter: after its title page, before its contents, without their titles (1115). */
  frontMatter?: string[];
  title?: string;
  subtitle?: string;
  author?: string;
  /** A table of contents. */
  toc?: boolean;
  /** Lists of figures and of tables (0501). */
  lof?: boolean;
  lot?: boolean;
  /** Its top-level headings as chapters (Chapter 1: …), or every heading numbered (1, 1.1, …). */
  numbering?: 'chapters' | 'sections';
  /** Its chapters' numbers in words (Chapter One), and on a line above the title, where it numbers them as chapters (1116). */
  chapterWords?: boolean;
  chapterLine?: boolean;
  /** Its figures, tables and equations numbered within each chapter, where its chapters are numbered (1115: Figure 2.3). */
  figuresByChapter?: boolean;
  /** Its top folders as parts (Part I), what is in them its chapters (1116). */
  parts?: boolean;
  /** Between two documents with no heading between them: a rule (`* * *`, `---`), or this text, centred. */
  separator?: string;
  /** Its export style's id (0471), in place of the workspace's default. */
  style?: string;
  /** A Word document in the workspace whose styles a Word book takes (path). */
  referenceDoc?: string;
  /** An image in the workspace on an EPUB's cover (path). */
  cover?: string;
  /** A Word book with its documents' comments, each on its words (0999): everyone's this device holds, or only yours (1118). */
  comments?: 'everyone' | 'mine';
}

/** What a folder's book could have (the `contents` route): its folders and documents, in the file tree's order. */
export interface BookContent {
  kind: 'folder' | 'document';
  path: string;
  /** A folder's name, or a document's title (its name where it has none). */
  title: string;
  /** How deep it is in the folder compiled: 1 in the folder itself. */
  depth: number;
  /** A document's words, as it is now (0094). */
  words?: number;
  /** A document's status, where it has one (1134). */
  status?: string;
}

/** A compile asked for, checked: paths without slashes at their ends, text cut to length. */
interface Options {
  exclude: string[];
  statuses: string[];
  noHeading: string[];
  noTitles: string[];
  frontMatter: string[];
  title: string;
  subtitle: string | null;
  author: string | null;
  toc: boolean;
  lof: boolean;
  lot: boolean;
  numbering: 'chapters' | 'sections' | null;
  chapterWords: boolean;
  chapterLine: boolean;
  figuresByChapter: boolean;
  parts: boolean;
  separator: string | null;
  style: string | null;
  referenceDoc: string | null;
  cover: string | null;
  comments: 'everyone' | 'mine' | null;
}

const bare = (p: string) => p.replace(/^\/+|\/+$/g, '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** What a compiled folder's book is called by default: the folder's name ('Book' for the top level). */
export const defaultTitle = (folder: string): string => (folder ? nameOf(folder) : 'Book');

/** A request as the core passes it (JSON, as the panel sent it), checked. */
export function optionsOf(folder: string, request: Json): Options {
  const r = (request && typeof request === 'object' && !Array.isArray(request) ? request : {}) as Record<string, unknown>;
  const paths = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!bare(x)).map(bare) : []);
  const text = (v: unknown, most = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, most) : null);
  return {
    exclude: paths(r.exclude),
    statuses: statusesOf(r.statuses),
    noHeading: paths(r.noHeading),
    // The top level ('') is a folder too: its documents may have no titles.
    noTitles: Array.isArray(r.noTitles) ? r.noTitles.filter((x): x is string => typeof x === 'string').map(bare) : [],
    frontMatter: paths(r.frontMatter),
    title: text(r.title) ?? defaultTitle(folder),
    subtitle: text(r.subtitle),
    author: text(r.author),
    toc: r.toc === true,
    lof: r.lof === true,
    lot: r.lot === true,
    numbering: r.numbering === 'chapters' || r.numbering === 'sections' ? r.numbering : null,
    chapterWords: r.chapterWords === true,
    chapterLine: r.chapterLine === true,
    figuresByChapter: r.figuresByChapter === true,
    parts: r.parts === true,
    separator: text(r.separator, 100),
    style: typeof r.style === 'string' && STYLE_ID.test(r.style) ? r.style : null,
    referenceDoc: text(r.referenceDoc, 1000) && bare(text(r.referenceDoc, 1000)!),
    cover: text(r.cover, 1000) && bare(text(r.cover, 1000)!),
    comments: r.comments === 'everyone' || r.comments === 'mine' ? r.comments : null,
  };
}

/** A folder's own text (0147), as the core says, where it says (a core from before it says none). */
const folderTexts = (ctx: WorkspaceContext) => (folder: string, names: readonly string[]) => ctx.folderText(folder, names);

/** A file's text as it is now: its open room's, else its file's. */
const textOf = async (ctx: WorkspaceContext, path: string): Promise<string | null> => (await ctx.live(path)) ?? (await ctx.read(path));

/**
 * A folder ('' the top level) as its book sees it: its files, all through it, but those kept beside documents, each
 * saying whether it is a document a book is made of, with its title; its folders' orders; and the texts read for
 * them, each read once, and their statuses (0136: every titled document of the workspace was read to compile one folder, and the
 * folder's own a second time for their words or their text). `paths` is every file of the workspace. A templates folder
 * in it (0211) is no part of its book, but a templates folder compiled for itself is a book of its templates.
 */
async function workspace(ctx: WorkspaceContext, folder: string): Promise<{ paths: string[]; entries: CompileEntry[]; orders: Map<string, string[]>; texts: Map<string, string | null>; statuses: Map<string, string> }> {
  const paths = await ctx.list();
  const entries: CompileEntry[] = [];
  const orders = new Map<string, string[]>();
  const texts = new Map<string, string | null>();
  const statuses = new Map<string, string>();
  const at = folder.replace(/\/+$/, '');
  const prefix = at ? `${at}/` : '';
  const templates = (await ctx.service(TEMPLATES_FOLDERS)?.list()) ?? [];
  const ofTemplates = inTemplates(prefix, templates) !== null;
  for (const path of paths) {
    if (!path.startsWith(prefix) || (!ofTemplates && inTemplates(path, templates) !== null)) continue;
    const ordered = orderedFolder(path);
    if (ordered !== null) {
      const text = await ctx.read(path);
      if (text !== null) orders.set(ordered, parseOrder(text));
    }
    if (ctx.belongsTo(path) !== null) continue;
    const type = ctx.typeOf(path);
    const titled = type?.header?.title;
    if (!type || !titled) {
      entries.push({ path });
      continue;
    }
    const text = await textOf(ctx, path);
    texts.set(path, text);
    const status = text === null ? null : detailsOfText(type, text).status;
    if (status) statuses.set(path, status);
    entries.push({ path, title: text === null ? null : titled.read(text), book: isBookDocument(type) });
  }
  return { paths, entries, orders, texts, statuses };
}

/** What a folder's book could have ('' the top level): all its folders and documents, nothing left out, in the file tree's order, each with its words. */
export async function bookContents(ctx: WorkspaceContext, folder: string): Promise<BookContent[]> {
  const { entries, orders, texts, statuses } = await workspace(ctx, folder);
  const titles = new Map(entries.map((e) => [e.path, e.title ?? null]));
  const out: BookContent[] = [];
  for (const i of bookItems(folder, entries, orders, [], [], folderTexts(ctx))) {
    // A document's words (0094), as it is now.
    const words = i.kind === 'document' ? proseWords(ctx.typeOf(i.path), (texts.has(i.path) ? texts.get(i.path) : await textOf(ctx, i.path)) ?? '') ?? undefined : undefined;
    out.push({ kind: i.kind, path: i.path, title: i.kind === 'folder' ? i.name : titles.get(i.path) || nameOf(i.path), depth: i.level, ...(words !== undefined ? { words } : {}), ...(statuses.has(i.path) ? { status: statuses.get(i.path)! } : {}) });
  }
  return out;
}

/**
 * A folder compiled ('' the top level), to render in a format: its documents
 * in the file tree's order, but those left out, each as it is now, joined into
 * one Markdown document, its front matter first (1115); with the folders they are in, where what they refer
 * to is found, and its Word template or cover beside it. A string says why
 * there is nothing.
 */
export async function compileFolder(ctx: WorkspaceContext, folder: string, request: Json, format: string): Promise<CompiledFolder | string> {
  const o = optionsOf(folder, request);
  const { paths, entries, orders, texts, statuses } = await workspace(ctx, folder);
  // Only the documents of a status, where asked for (1134), front matter too.
  const exclude = [...o.exclude, ...(o.statuses.length ? entries.flatMap((e) => (o.statuses.includes(statuses.get(e.path) ?? '') ? [] : [e.path])) : [])];
  // Its front matter first, in that order too, and not among the rest (1115): a folder with nothing else in it adds no heading.
  const frontMatter = new Set(o.frontMatter);
  const isFront = (i: BookItem) => i.kind === 'document' && frontMatter.has(i.path);
  const items = [
    ...bookItems(folder, entries, orders, exclude, o.noHeading, folderTexts(ctx)).filter(isFront),
    ...bookItems(folder, entries, orders, [...exclude, ...frontMatter], o.noHeading, folderTexts(ctx), o.parts),
  ];
  const docs = items.flatMap((i) => (i.kind === 'document' ? [i.path] : []));
  if (!docs.length) return `${folder ? `${folder}/` : 'The workspace'} has no documents to compile${exclude.length ? ' that are not left out' : ''}.`;
  const titles = new Map(entries.map((e) => [e.path, e.title ?? null]));
  // A Word template for a Word book, a cover for an EPUB (0106): files in the workspace, put beside the book.
  const files: { name: string; path: string }[] = [];
  const beside = (path: string | null, kind: (p: string) => boolean, what: string, name: (ext: string) => string): string | null => {
    if (!path) return null;
    if (!kind(path) || !paths.includes(path)) return `${what} ${path} is not there${kind(path) ? '' : ', or is not one'}.`;
    files.push({ name: name(path.slice(path.lastIndexOf('.') + 1).toLowerCase()), path });
    return null;
  };
  const missing = (format === 'docx' ? beside(o.referenceDoc, isTemplate, 'The Word template', () => 'reference.docx') : null)
    ?? (format === 'epub' ? beside(o.cover, isCoverImage, 'The cover image', (ext) => `cover.${ext}`) : null);
  if (missing) return missing;
  const noTitles = new Set(o.noTitles);
  const parts: BookPart[] = [];
  // Where each document with a heading of its own begins (0182): links to it go there.
  const anchors: { [path: string]: string } = {};
  for (const i of items) {
    if (i.kind === 'folder') {
      parts.push(i);
      continue;
    }
    const read = texts.has(i.path) ? texts.get(i.path)! : await textOf(ctx, i.path);
    if (read === null) return `${i.path} could not be read.`;
    // Joined as Pandoc's Markdown, as its type writes it (0428 §4: its `interchange`).
    // The documents it includes put in first (1158).
    const whole = await withIncludes(i.path, read, { typeOf: (p) => ctx.typeOf(p), read: (p) => textOf(ctx, p) });
    if (whole.missing.length) return notIncludedText(whole.missing);
    const text = interchangeOf(ctx.typeOf(i.path)).pandoc?.(whole.text) ?? whole.text;
    const anchor = `kuraa-document-${Object.keys(anchors).length + 1}`;
    anchors[i.path] = anchor;
    if (isFront(i)) {
      parts.push({ kind: 'document', level: i.level, title: titles.get(i.path) ?? null, text, anchor, front: true });
      continue;
    }
    // A folder's own text (0147) has no heading of its own: its folder's is its title.
    const title = i.text || noTitles.has(folderOf(i.path)) ? null : titles.get(i.path) ?? null;
    // A folder's own text begins at its folder's heading, just before it; any other, at its own heading or first words.
    const folder = i.text ? parts.at(-1) : undefined;
    if (folder?.kind === 'folder' && folder.path === folderOf(i.path)) {
      folder.anchor = anchor;
      parts.push({ kind: 'document', level: i.level, title, text });
    } else parts.push({ kind: 'document', level: i.level, title, text, anchor });
  }
  const named = (n: string) => files.find((f) => f.name.startsWith(n))?.name ?? null;
  const text = joinBook({ title: o.title, subtitle: o.subtitle, author: o.author, toc: o.toc, lof: o.lof, lot: o.lot, numbering: o.numbering, chapterWords: o.chapterWords, chapterLine: o.chapterLine, figuresByChapter: o.figuresByChapter, separator: o.separator, style: o.style, referenceDoc: named('reference.'), cover: named('cover.') }, parts);
  // Its documents' comments, in a Word book where asked for (0999): the core puts them in, each in its document's part.
  return { text, folders: [...new Set(docs.map(folderOf))], files, anchors, ...(o.comments && format === 'docx' ? { comments: o.comments === 'mine' ? o.comments : true } : {}) };
}
