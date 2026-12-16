// Export styles (decision 0471, step 3) as the Export panel chooses and edits them: a workspace's styles, each a folder
// in .kuraa/styles/ with its style.yml (as render-pandoc reads them, which checks every setting as it renders), the
// workspace's default in .kuraa/styles.yml, and Kuraa's starting styles, copied into the workspace once one is used
// (a style used is kept in the workspace, so a render is made from what its commit holds).
//
// What the editor changes is the settings at a style's top: whatever else its file says (its fonts, each format's
// files, comments) is kept as it is.
import { isMap, parse, parseDocument, type Document } from 'yaml';

export const STYLES_DIR = '.kuraa/styles';
export const STYLES_FILE = '.kuraa/styles.yml';
export const STYLE_FILE = 'style.yml';
/** A header's or a book's word for no style, whatever the workspace's default (as render-pandoc reads it). */
export const NO_STYLE = 'none';
/** A style's id: its folder's name. */
export const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** What the editor shows and changes of a style: each setting, or null where it gives none. */
export interface StyleFields {
  mainfont: string | null;
  monofont: string | null;
  /** In points. */
  fontsize: number | null;
  linestretch: number | null;
  papersize: string | null;
  /** One length for every side; null where it gives none, or gives sides of their own (`sides`). */
  margin: string | null;
  /** Whether it gives each side its own margin, which the editor leaves as it is until a length for all is given. */
  sides: boolean;
  columns: number | null;
  pageNumbering: string | null;
  toc: boolean | null;
  numbered: boolean | null;
}

export interface StyleSummary {
  id: string;
  name: string;
  description: string | null;
  fields: StyleFields;
}

export const NO_FIELDS: StyleFields = { mainfont: null, monofont: null, fontsize: null, linestretch: null, papersize: null, margin: null, sides: false, columns: null, pageNumbering: null, toc: null, numbered: null };

/** A style's file, by its id. */
export const styleFile = (id: string): string => `${STYLES_DIR}/${id}/${STYLE_FILE}`;

/** The id of the style whose file this is, or null. */
export function styleIdOf(path: string): string | null {
  const m = /^\.kuraa\/styles\/([^/]+)\/style\.yml$/.exec(path);
  return m && STYLE_ID.test(m[1]!) ? m[1]! : null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

/** A style's file read for the editor: its name and description, and its settings at the top. */
export function readStyleFile(id: string, source: string): StyleSummary {
  let v: unknown;
  try {
    v = parse(source);
  } catch {
    v = null;
  }
  const o = isObj(v) ? v : {};
  const margin = o.margin;
  return {
    id,
    name: text(o.name)?.slice(0, 80) ?? id,
    description: text(o.description),
    fields: {
      mainfont: text(o.mainfont),
      monofont: text(o.monofont),
      fontsize: num(o.fontsize),
      linestretch: num(o.linestretch),
      papersize: text(o.papersize),
      margin: typeof margin === 'string' ? text(margin) : null,
      sides: isObj(margin),
      columns: num(o.columns),
      pageNumbering: typeof o['page-numbering'] === 'number' ? String(o['page-numbering']) : text(o['page-numbering']),
      toc: bool(o.toc),
      numbered: bool(o['number-sections']),
    },
  };
}

/** Set a key at the document's top, or take it away (null). */
function put(doc: Document, key: string, value: unknown): void {
  if (value === null || value === undefined || value === '') doc.delete(key);
  else doc.set(key, value);
}

/** A style's file (`source`, null for a new one) with its name, description and settings as given; the rest as it was. */
export function writeStyleFile(source: string | null, s: { name: string; description: string | null; fields: StyleFields }): string {
  const doc = source !== null ? parseDocument(source) : parseDocument('');
  if (!isMap(doc.contents)) doc.contents = doc.createNode({}) as unknown as typeof doc.contents;
  if (source === null) doc.commentBefore = ' An export style (0471): how a document looks to its readers, in every format.';
  const f = s.fields;
  put(doc, 'name', s.name.trim() || null);
  put(doc, 'description', s.description?.trim() || null);
  put(doc, 'mainfont', f.mainfont);
  put(doc, 'monofont', f.monofont);
  put(doc, 'fontsize', f.fontsize);
  put(doc, 'linestretch', f.linestretch);
  put(doc, 'papersize', f.papersize);
  // A margin for every side given, or none given where it had no sides of their own: those are kept until one is.
  if (f.margin || !f.sides) put(doc, 'margin', f.margin);
  put(doc, 'columns', f.columns && f.columns > 1 ? f.columns : null);
  put(doc, 'page-numbering', f.pageNumbering);
  put(doc, 'toc', f.toc);
  put(doc, 'number-sections', f.numbered);
  return doc.toString();
}

/** The workspace's default style's id, from .kuraa/styles.yml. */
export function readDefault(source: string | null): string | null {
  if (!source) return null;
  try {
    const v: unknown = parse(source);
    const id = isObj(v) ? text(v.default) : null;
    return id && STYLE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** .kuraa/styles.yml naming this default (null: none), the rest as it was. */
export function writeDefault(source: string | null, id: string | null): string {
  const doc = parseDocument(source ?? '');
  if (!isMap(doc.contents)) doc.contents = doc.createNode({}) as unknown as typeof doc.contents;
  if (source === null) doc.commentBefore = ' The workspace’s export styles (0471): the one each document takes unless it names another.';
  put(doc, 'default', id);
  return doc.toString();
}

/** An id for a new style from its name, not one of `taken`. */
export function freeId(name: string, taken: readonly string[]): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 56) || 'style';
  const id = STYLE_ID.test(base) && base !== NO_STYLE ? base : `style-${base}`.slice(0, 56);
  if (!taken.includes(id)) return id;
  for (let i = 2; ; i++) if (!taken.includes(`${id}-${i}`)) return `${id}-${i}`;
}

/** The style a document's header names (`style:`), as written; null where it names none. */
export function headerStyle(source: string | null): string | null {
  const yaml = source ? /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(source)?.[1] : undefined;
  if (!yaml) return null;
  try {
    const v: unknown = parse(yaml);
    return isObj(v) ? text(v.style) : null;
  } catch {
    return null;
  }
}

const fields = (f: Partial<StyleFields>): StyleFields => ({ ...NO_FIELDS, ...f });

/**
 * Kuraa's starting styles, in fonts Typst has (Libertinus Serif, New Computer Modern, DejaVu Sans Mono), so a PDF is
 * set as the style says on every computer; HTML and Word name them, and fall back to the reader's serif.
 */
export const STARTERS: readonly StyleSummary[] = [
  {
    id: 'manuscript',
    name: 'Manuscript',
    description: 'For sending out: double-spaced, an inch of margin, numbered pages.',
    fields: fields({ mainfont: 'Libertinus Serif', monofont: 'DejaVu Sans Mono', fontsize: 12, linestretch: 2, papersize: 'us-letter', margin: '1in', pageNumbering: '1' }),
  },
  {
    id: 'book',
    name: 'Book',
    description: 'A book’s page: A5, generous margins, its contents first.',
    fields: fields({ mainfont: 'Libertinus Serif', monofont: 'DejaVu Sans Mono', fontsize: 11, linestretch: 1.3, papersize: 'a5', margin: '2cm', pageNumbering: '1', toc: true }),
  },
  {
    id: 'article',
    name: 'Article',
    description: 'An academic paper: A4, numbered sections.',
    fields: fields({ mainfont: 'New Computer Modern', monofont: 'DejaVu Sans Mono', fontsize: 11, linestretch: 1.2, papersize: 'a4', margin: '2.5cm', pageNumbering: '1', numbered: true }),
  },
  {
    id: 'plain',
    name: 'Plain',
    description: 'Pandoc’s own look, with room to read and numbered pages.',
    fields: fields({ fontsize: 11, linestretch: 1.4, margin: '2.5cm', pageNumbering: '1' }),
  },
];

/** A starting style's file, as it is copied into a workspace. */
export const starterFile = (s: StyleSummary): string => writeStyleFile(null, s).replace(/^#[^\n]*\n/, `# Kuraa’s ${s.name} style, copied into this workspace when it was first used: yours to change (0471).\n`);

/** A style a component brings, by its key: the component's id and its folder's name (acme.house/manuscript). */
export const broughtKey = (component: string, id: string): string => `${component}/${id}`;
const KEY_IN_COMMENT = /^#[^\n]*\((@?[A-Za-z0-9][A-Za-z0-9._-]{0,127}\/[a-z0-9][a-z0-9_-]{0,63})[),]/;

/**
 * The style a workspace's was copied from, as its first line says: a component's ("(acme.house/manuscript)"), or
 * another workspace's ("(@<its key>/memo, version …)"); null for any other.
 */
export const originOf = (source: string): string | null => KEY_IN_COMMENT.exec(source)?.[1] ?? null;

/** A style of another of the person's workspaces, by its key: `@`, the workspace's key, and its id there (@3f9a…/memo). */
export const workspaceStyleKey = (workspace: string, id: string): string => `@${workspace}/${id}`;

/** A style imported from another workspace, as its copy's first line says: from which, what it is called, and its version there. */
export interface ImportedFrom {
  /** One of your own styles (0471, step 5), kept with your settings. */
  yours: boolean;
  key: string;
  workspace: string;
  id: string;
  name: string;
  version: string;
}
const IMPORTED = /^# (?:(.{1,200})’s|Your) style \((@([0-9a-z-]{8,80})\/([a-z0-9][a-z0-9_-]{0,63})), version ([0-9a-f]{7,64})\)/;
/** What your own styles are called where they are offered and updated from. */
export const YOUR_STYLES = 'your styles';

/** Where a workspace's style was imported from, and its version then; null for one not imported. */
export function importedFrom(source: string): ImportedFrom | null {
  const m = IMPORTED.exec(source);
  return m ? { yours: m[1] === undefined, name: m[1] ?? YOUR_STYLES, key: m[2]!, workspace: m[3]!, id: m[4]!, version: m[5]! } : null;
}

/** The first line of another workspace's style imported into this one: where it is from, and its version there. */
export const importedComment = (name: string, workspace: string, id: string, version: string, yours = false): string =>
  yours
    ? `# Your style (${workspaceStyleKey(workspace, id)}, version ${version}), one of yours: Update from your styles brings it up to date, Save to your styles makes yours this (0471).\n`
    : `# ${name.replace(/[\n’]/g, ' ')}’s style (${workspaceStyleKey(workspace, id)}, version ${version}), imported: Update from ${name.replace(/\n/g, ' ')} brings it up to date (0471).\n`;

/** A style's style.yml with its first line saying where it is from: in place of the one there, where it said so. */
export const withFirstLine = (line: string, yml: string): string => line + (KEY_IN_COMMENT.test(yml) ? yml.slice(yml.indexOf('\n') + 1) : yml);

/** The first line of a component's style copied into a workspace, saying where it came from. */
export const broughtComment = (label: string, key: string): string => `# ${label}’s style (${key}), copied into this workspace when it was first used: yours to change (0471).\n`;
