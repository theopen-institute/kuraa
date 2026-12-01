// Templates' contract (docs/decisions/0200-templates.md): what other components
// may use of @kuraa/templates. Plain data and pure functions, no framework and
// no state.
//
// A templates folder is a folder with a file in it, `.kuraa-templates.yml`
// (`templates: true`), as a set's folder has its own: it moves, is renamed and
// is deleted with its folder, and needs no setting to follow it. Every document
// in it (and in folders inside it) is a template. A new document from a
// template is a copy of its text as it is now, with the title it is given.
import { parse, stringify } from 'yaml';
import type { DocumentTitle } from '@kuraa/kernel';

/** The file that makes its folder a templates folder. */
export const TEMPLATES_FILE = '.kuraa-templates.yml';

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** A folder's templates file ('' the top level, which is never a templates folder). */
export const templatesFileOf = (folder: string): string => `${folder}/${TEMPLATES_FILE}`;

/** What a templates file says: whether its folder's documents are templates (absent, or not `false`: they are). */
export function readTemplatesFile(text: string): { templates: boolean } {
  try {
    const data = parse(text) as unknown;
    if (data && typeof data === 'object' && !Array.isArray(data) && (data as Record<string, unknown>).templates === false) return { templates: false };
  } catch {
    // A file that does not parse still says what its name says.
  }
  return { templates: true };
}

/** A templates file's text. */
export function writeTemplatesFile(): string {
  return `# This folder's documents are templates, for New from template (Kuraa, decision 0200).\n${stringify({ templates: true })}`;
}

/** The folder a templates file is in, if the path is one (never the top level's). */
export function templatesFolderOf(path: string): string | null {
  return nameOf(path) === TEMPLATES_FILE && path.includes('/') ? folderOf(path) : null;
}

/** The templates folder a file or folder is in (the innermost, where one is inside another), or null. */
export function inTemplates(path: string, folders: readonly string[]): string | null {
  let found: string | null = null;
  for (const f of folders) if (path.startsWith(`${f}/`) && (found === null || f.length > found.length)) found = f;
  return found;
}

/**
 * A new document's text from a template's: the template's text as it is, with
 * the title given. Its other header fields (label, status, keywords, its
 * synopsis) are the template's: what the template is for. An id the template
 * carries (0182) is given the copy afresh by Links, as a copy's is.
 */
export function fromTemplate(title: DocumentTitle, template: string, newTitle: string): string {
  return title.write(template, newTitle);
}
