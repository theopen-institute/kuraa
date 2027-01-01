// What an import makes, before anything is written (0116): folders in order,
// documents (a title, their details, their text, the images they show) and
// other files (a research PDF). Then the new files that make it: each folder's
// documents named from their titles as the app names them, their images in
// their own files folder (0109), each folder's order (.kuraa-order) and, where
// it says something, what Compile keeps for it (.kuraa-compile.yml: 0093, 0106);
// a folder's own text as its index.md (0147) and Kuraa's own files it is given
// (a set's .kuraa-set.yml: 0142, 0194); and a document's comments (Scrivener's),
// as the importing person's comments on it (0082: their own file of annotations
// beside it). The plan's types are the contract's, for other components' sources.
import { stringify } from 'yaml';
import { DOCUMENT_ID_FIELD, filesFolderOf, folderName, pathForTitle, relativeTarget, slugify } from '@kuraa-writer/feature-kit/workspace';
import { emptyCompile, writeCompile } from '@kuraa-writer/compile/contract';
import type { NewFile } from '@kuraa-writer/host-kit';
import { EXTENSION, SUFFIX, writePage, type Item } from '@kuraa-writer/annotations/contract';
import type { Details, ImportedComment, PlannedDocument, PlannedFolder } from './contract.js';

export type { Details, ImportedComment, Planned, PlannedDocument, PlannedFile, PlannedFolder } from './contract.js';

/** Who imports: whose comments the imported ones are (their identity, their name); null where there is no one yet. */
export interface Importer {
  id: string;
  name: string;
}

/** Scrivener's dates (2026-06-15 09:14:00 +0000) as ISO ones; null if it is not one. */
export function isoDate(s: string | null): string | null {
  const m = s ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(s.trim()) : null;
  if (!m) return null;
  const zone = !m[3] || m[3] === 'Z' ? 'Z' : `${m[3].slice(0, 3)}:${m[3].slice(-2)}`;
  const t = Date.parse(`${m[1]}T${m[2]}${zone}`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/**
 * A comment as annotations of the importer's (0082), saying what it came from (Scrivener, Word: 0199): itself, its
 * replies, and, where its thread is resolved, that it is.
 */
function commentItems(c: ImportedComment, docName: string, by: Importer, now: string): Item[] {
  const source = c.source ?? 'Scrivener';
  let last = Number.NaN;
  let latest = -Infinity;
  /** `at`: when it was made; one of the same second as the one before it (Word says no less), or of no time, just after that. */
  const item = (motivation: 'commenting' | 'replying' | 'moderating', value: string, at: number, target: Item['target']): Item => {
    if (Number.isNaN(at) || Math.floor(at / 1000) === Math.floor(last / 1000)) at = Number.isNaN(last) ? Date.parse(now) : last + 1;
    last = at;
    latest = Math.max(latest, at);
    const when = new Date(at).toISOString();
    return {
      id: `urn:uuid:${globalThis.crypto.randomUUID()}`,
      type: 'Annotation',
      motivation,
      created: when,
      modified: when,
      creator: { id: `urn:kuraa:person:${by.id}`, type: 'Person', name: by.name },
      body: { type: 'TextualBody', value, format: 'text/markdown', purpose: motivation },
      target,
      generator: { type: 'Software', name: source },
    };
  };
  const written = (w: { body: string; author: string | null }) => (w.author && w.author !== by.name ? `${w.body}\n\n— ${w.author}, in ${source}` : w.body);
  const made = (w: { date: string | null }) => Date.parse(isoDate(w.date) ?? '');
  const comment = item('commenting', written(c), made(c), c.quote ? { source: `../${docName}`, selector: [{ type: 'TextQuoteSelector', exact: c.quote.exact, prefix: c.quote.prefix, suffix: c.quote.suffix }] } : `../${docName}`);
  const id = String(comment.id);
  const replies = (c.replies ?? []).map((r) => item('replying', written(r), made(r), id));
  // The last word said in a thread is the one that holds.
  return [comment, ...replies, ...(c.resolved ? [item('moderating', 'resolved', latest + 1, id)] : [])];
}

/** The header fields a plan writes itself, never taken from a document's other fields. */
const OWN_FIELDS = new Set(['title', 'synopsis', 'label', 'status', 'keywords']);

/** A document's file: its header (title, details and other fields) and its text. */
export function documentText(title: string | null, details: Details | undefined, body: string, fields?: Record<string, unknown>): string {
  const header: Record<string, unknown> = {};
  if (title) header.title = title;
  if (details?.synopsis?.trim()) header.synopsis = details.synopsis.trim();
  if (details?.label?.trim()) header.label = details.label.trim();
  if (details?.status?.trim()) header.status = details.status.trim();
  if (details?.keywords?.length) header.keywords = details.keywords;
  for (const [k, v] of Object.entries(fields ?? {})) {
    if (v === undefined || v === null || (OWN_FIELDS.has(k) && k in header) || k === 'title') continue;
    header[k] = v;
  }
  const text = body.replace(/^\s+|\s+$/g, '');
  const head = Object.keys(header).length ? `---\n${stringify(header, { lineWidth: 0 })}---\n\n` : '';
  return `${head}${text}${text ? '\n' : ''}`;
}

const extOf = (name: string) => {
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
};
const stemOf = (name: string) => {
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
};
const IMAGE = /^\.(png|jpe?g|gif|webp|svg|bmp|tiff?|avif|heic)$/;
/** A folder's own Kuraa file a plan may give it: not its order or Compile's, which the plan writes. */
const OWN_FILE = /^\.kuraa-[a-z][a-z0-9-]*\.(yml|yaml|json)$/;

/** A document included by its id, as a source writes it (PlannedDocument.body). */
const INCLUDED = '{{< include doc:';

/** What a plan writes, and how much of each kind. */
export interface Written {
  files: NewFile[];
  /** The folder the import made (its path). */
  root: string;
  /** The first document, to open. */
  first: string | null;
  documents: number;
  folders: number;
  images: number;
  /** Other files: a research PDF, an attachment kept with a document. */
  others: number;
  /** Comments made, and those that could not be (no one to make them as yet). */
  comments: number;
  commentsLeft: number;
}

/**
 * The new files that make a planned folder, put in `into` ('' the top): the
 * folder named from its title (made unique among `taken`, the names already in
 * `into`), and everything in it.
 */
export function writePlan(root: PlannedFolder, into: string, taken: string[], by: Importer | null = null): Written {
  const out: Written = { files: [], root: '', first: null, documents: 0, folders: 0, images: 0, others: 0, comments: 0, commentsLeft: 0 };
  const now = new Date().toISOString();
  /** Where each document with an id is written, for those that include it. */
  const places = new Map<string, string>();
  const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);
  /** A document written at `file` (`name` within its folder). */
  const document = (item: PlannedDocument, file: string, name: string) => {
    // Its images and other files in its own files folder, named as they were (made unique), its text naming them there.
    let body = item.body;
    const fields = { ...item.header };
    const named = (name: string) => Object.keys(fields).filter((k) => typeof fields[k] === 'string' && (fields[k] as string).includes(name));
    const used = new Set<string>();
    for (const m of item.media) {
      const inHeader = named(m.name);
      if (!body.includes(m.name) && !inHeader.length) continue;
      const ext = extOf(m.name);
      let stem = slugify(stemOf(m.name));
      for (let n = 2; used.has(`${stem}${ext}`); n++) stem = `${slugify(stemOf(m.name))}-${n}`;
      used.add(`${stem}${ext}`);
      const at = `${filesFolderOf(file)}/${stem}${ext}`;
      out.files.push({ path: at, bytes: m.bytes });
      if (IMAGE.test(ext)) out.images++;
      else out.others++;
      const now = `${filesFolderOf(name)}/${stem}${ext}`;
      body = body.split(m.name).join(now);
      for (const k of inHeader) fields[k] = (fields[k] as string).split(m.name).join(now);
    }
    if (typeof fields[DOCUMENT_ID_FIELD] === 'string') places.set(fields[DOCUMENT_ID_FIELD], file);
    out.files.push({ path: file, text: documentText(item.title, item.details, body, fields) });
    out.documents++;
    // Its comments: the importer's own file of annotations beside it.
    if (item.comments?.length) {
      if (by) {
        const page = writePage(item.comments.flatMap((c) => commentItems(c, name, by, now)), by.id);
        if (page) out.files.push({ path: `${file}${SUFFIX}/@${by.id}${EXTENSION}`, text: page });
        out.comments += item.comments.length;
      } else out.commentsLeft += item.comments.length;
    }
    out.first ??= file;
  };
  const folder = (f: PlannedFolder, parent: string, names: string[]): string => {
    const path = join(parent, folderName(f.title, names));
    out.folders++;
    // Its own text first (0147): what opens first, and not among the names in its order.
    const here: string[] = [];
    const paths: string[] = [];
    if (f.text) {
      document(f.text, `${path}/index.md`, 'index.md');
      paths.push(`${path}/index.md`);
    }
    const leftOut: string[] = [];
    for (const item of f.items) {
      let name: string;
      if (item.kind === 'folder') {
        name = folder(item, path, here).slice(path.length + 1);
      } else if (item.kind === 'document') {
        const file = pathForTitle(item.title ?? item.name ?? 'Untitled', '.md', `${path}/`, paths);
        name = file.slice(path.length + 1);
        document(item, file, name);
      } else {
        const file = pathForTitle(item.title, item.extension, `${path}/`, paths);
        name = file.slice(path.length + 1);
        out.files.push({ path: file, bytes: item.bytes });
        out.others++;
      }
      here.push(name);
      paths.push(join(path, name));
      if (item.leftOut) leftOut.push(name);
    }
    // Its order: as it was.
    if (here.length) out.files.push({ path: `${path}/.kuraa-order`, text: `# The order of this folder in Kuraa: one file or folder name per line; others come first, by name.\n${here.map((n) => `${n}\n`).join('')}` });
    const compile = writeCompile({ ...emptyCompile(path), ...f.compile, folder: path, exclude: leftOut });
    if (compile) out.files.push({ path: `${path}/.kuraa-compile.yml`, text: compile });
    for (const o of f.own ?? []) {
      if (OWN_FILE.test(o.name) && o.name !== '.kuraa-compile.yml') out.files.push({ path: `${path}/${o.name}`, text: o.text });
    }
    // A folder with nothing in it still is one (git keeps no empty folder).
    if (!f.items.length && !f.text) out.files.push({ path: `${path}/.gitkeep`, text: '' });
    return path;
  };
  out.root = folder(root, into, taken);
  for (const f of out.files) {
    if (f.text === undefined || !f.text.includes(INCLUDED)) continue;
    f.text = f.text.replace(/^(\s*\{\{< include )doc:(\w+)( >\}\}[ \t]*)$/gm, (line, before: string, id: string, after: string) => {
      const to = places.get(id);
      const name = to && relativeTarget(f.path, to);
      return name ? `${before}${/\s/.test(name) ? `"${name}"` : name}${after}` : line;
    });
  }
  return out;
}
