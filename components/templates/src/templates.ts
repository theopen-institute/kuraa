// Templates' own reading of its files and its documents (docs/decisions/0211-templates.md): plain data and pure
// functions, no framework and no state.
//
// A templates folder is a folder whose `.kuraa-templates.yml` says
// `templates: true`, as a set's folder has its own: it moves, is renamed and is
// deleted with its folder, and needs no setting to follow it. Every document in
// it (and in folders inside it) is a template. A new document from a template
// is a copy of its text as it is now, with the title given.
//
// The same file says which template a folder's new documents begin with
// (`new: Templates/scene.md`, step 2): a draft made there (New document, ＋)
// begins with that template's text, its title left to type. The top level's is
// `.kuraa-templates.yml` at the top, which says only that. Or it names a shape
// in its place (`shape: survey.visit`, 0591 §2): a draft there begins with what
// that shape begins documents with. One or the other, never both.
//
// What a folder names is for the folders inside it too, until one names its own (1110); one whose new documents are
// blank all the same says `blank: true`. A templates folder takes nothing from above it: its documents are templates.
import { parse, stringify } from 'yaml';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { fillDocument, fillIn, type Fills } from './fill.js';

/** The file that makes its folder a templates folder, and names the template its new documents begin with. */
export const TEMPLATES_FILE = '.kuraa-templates.yml';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** What a folder's file says: whether its documents are templates, and the template (or shape) its new documents begin with. */
export interface TemplatesFile {
  templates: boolean;
  new: string | null;
  /** The shape its new documents begin with, in place of a template (0591 §2). */
  shape?: string | null;
  /** Its new documents blank, whatever a folder above it names (1110). */
  blank?: true;
}

/** A folder's file ('' the top level, which may name a template for new documents but is never a templates folder). */
export const templatesFileOf = (folder: string): string => (folder ? `${folder}/${TEMPLATES_FILE}` : TEMPLATES_FILE);

/** The folder whose file a path is ('' the top level's), if it is one. */
export function settingsFolderOf(path: string): string | null {
  return nameOf(path) === TEMPLATES_FILE ? folderOf(path) : null;
}

/** What a folder's file says; one that does not parse says nothing. */
export function readTemplatesFile(text: string): TemplatesFile {
  try {
    const data = parse(text) as unknown;
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const d = data as Record<string, unknown>;
      const named = typeof d.new === 'string' && d.new.trim() ? d.new.trim() : null;
      // A template named wins where a file says both, as written by hand.
      const shape = !named && typeof d.shape === 'string' && d.shape.trim() ? d.shape.trim() : null;
      return { templates: d.templates === true, new: named, shape, ...(!named && !shape && d.blank === true ? { blank: true } : {}) };
    }
  } catch {
    // Says nothing.
  }
  return { templates: false, new: null, shape: null };
}

/** A folder's file's text, or null where it says nothing (the file then taken away). */
export function writeTemplatesFile(f: TemplatesFile): string | null {
  const shape = f.new ? null : (f.shape ?? null);
  const blank = !f.new && !shape && !!f.blank;
  if (!f.templates && !f.new && !shape && !blank) return null;
  const data: Record<string, unknown> = {};
  if (f.templates) data.templates = true;
  if (f.new) data.new = f.new;
  if (shape) data.shape = shape;
  if (blank) data.blank = true;
  return `# Templates (Kuraa, decisions 0211, 0591, 1110): templates, this folder's documents are templates; new, the one new documents in it and in the folders inside it begin with; shape, or the shape they begin with; blank, or that they are blank.\n${stringify(data)}`;
}

/** The templates folder a templates file is in, if the path is one (never the top level's). */
export function templatesFolderOf(path: string): string | null {
  return nameOf(path) === TEMPLATES_FILE && path.includes('/') ? folderOf(path) : null;
}

/**
 * The folder whose choice a folder's new documents begin with (1110): its own, else that of the nearest folder above it
 * that names a template or a shape, or says blank; null where none does. None is looked for above a templates folder.
 */
export async function choiceFor(folder: string, fileOf: (folder: string) => TemplatesFile | undefined | Promise<TemplatesFile | undefined>): Promise<{ folder: string; file: TemplatesFile } | null> {
  for (let at = folder; ; at = folderOf(at)) {
    const file = await fileOf(at);
    if (file && (file.new || file.shape || file.blank)) return { folder: at, file };
    if (!at || file?.templates) return null;
  }
}

type Filled = Pick<DocumentType, 'header' | 'schema' | 'parse' | 'serialize'>;

/**
 * A new document's text from a template's: the template's text, its words
 * filled in (./fill.ts), with the title given. Its other header fields (label,
 * status, keywords, its synopsis) are the template's: what the template is for.
 * An id the template carries (0182) is given the copy afresh by Links, as a
 * copy's is.
 */
export function fromTemplate(type: Filled, template: string, newTitle: string, fills: Fills): string {
  const text = fillDocument(type, template, fills);
  return type.header?.title?.write(text, newTitle) ?? text;
}

/**
 * What a draft begins with from its folder's template: the template's text,
 * its words filled in, its title taken away for the person to type (the page
 * shows the title's place) unless it had words to fill in, its other fields
 * and its text kept.
 */
export function draftFrom(type: Filled, template: string, fills: Fills): string {
  const text = fillDocument(type, template, fills);
  const title = type.header?.title?.read(template) ?? '';
  if (!type.header || fillIn(title, fills) !== title) return text;
  try {
    return type.header.write(text, { title: null });
  } catch {
    return text;
  }
}

/** A template named for new documents, after a file or folder is renamed or moved: where it is now, or as it was. */
export function followRename(named: string, from: string, to: string): string {
  if (named === from) return to;
  return named.startsWith(`${from}/`) ? to + named.slice(from.length) : named;
}

/** Whether a template named for new documents went with a file or folder deleted. */
export const goneWith = (named: string, deleted: string): boolean => named === deleted || named.startsWith(`${deleted}/`);
