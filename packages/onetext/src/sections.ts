// What a folder as one text shows (docs/decisions/0148-a-folder-as-one-text.md):
// its documents, all through it, in the order the file tree shows them (the
// tree's contract, 0146), one after another; a folder with text of its own
// (0147) by its text, where it stands; a folder without text by a heading, its
// documents after. Or the files and folders chosen in the file tree (0150), in
// its order, a folder chosen with all that is in it.
import { buildTree, shownName, type Folder, type FolderTexts, type Orders } from '@kuraa-writer/feature-kit/workspace';
import type { NavigationFile } from '@kuraa-writer/feature-kit/client';

/** One part of the text: a document to write in, or a folder's heading between them. */
export type Section =
  | { kind: 'document'; path: string; title: string; depth: number }
  | { kind: 'folder'; path: string; name: string; depth: number };

/** A folder's own sections, all through it: its text first, then each document, and each folder by its text or a heading. */
function folderSections(d: Folder, depth: number, isDocument: (path: string) => boolean): Section[] {
  const out: Section[] = [];
  if (d.text && isDocument(d.text.path)) out.push({ kind: 'document', path: d.text.path, title: shownName(d.text), depth });
  for (const c of d.children) {
    if (c.file) {
      if (isDocument(c.file.path)) out.push({ kind: 'document', path: c.file.path, title: shownName(c.file), depth: depth + 1 });
      continue;
    }
    out.push(...inFolder(c.folder, depth + 1, isDocument));
  }
  return out;
}

/** A folder where it stands in another: by its text, where it has one; else a heading over what is in it; nothing, with nothing to write in. */
function inFolder(f: Folder, depth: number, isDocument: (path: string) => boolean): Section[] {
  const inside = folderSections(f, depth, isDocument);
  if (!inside.length) return [];
  return f.text && inside[0]?.path === f.text.path ? inside : [{ kind: 'folder', path: f.path, name: f.name, depth }, ...inside];
}

/**
 * A folder's sections ('' the top level), in the tree's order, all through it:
 * the folder's own text first, where it has one; then each document, and each
 * folder in it by its text, or by a heading and what is in it. Only documents
 * (`isDocument`: of a type with words to write); a folder with none in it, not at all.
 */
export function sections(files: NavigationFile[], folder: string, orders: Orders, texts: FolderTexts, isDocument: (path: string) => boolean): Section[] {
  let dir: Folder | undefined = buildTree(files, orders, texts);
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  if (!dir) return [];
  // The folder's own documents at its own depth: what is directly in it is not indented under it.
  return folderSections(dir, -1, isDocument).map((s) => (s.path === dir!.text?.path ? { ...s, depth: 0 } : s));
}

/**
 * The files and folders chosen in the file tree (0150: a folder's path ending
 * in `/`), in the tree's order wherever they are: each document chosen; each
 * folder chosen with all that is in it, as it stands in a folder's text.
 */
export function chosenSections(files: NavigationFile[], chosen: readonly string[], orders: Orders, texts: FolderTexts, isDocument: (path: string) => boolean): Section[] {
  const set = new Set(chosen);
  const pick = (d: Folder): Section[] => {
    const out: Section[] = [];
    for (const c of d.children) {
      if (c.file) {
        if (set.has(c.file.path) && isDocument(c.file.path)) out.push({ kind: 'document', path: c.file.path, title: shownName(c.file), depth: 0 });
        continue;
      }
      out.push(...(set.has(`${c.folder.path}/`) ? inFolder(c.folder, 0, isDocument) : pick(c.folder)));
    }
    return out;
  };
  return pick(buildTree(files, orders, texts));
}

/** The document section after (1) or before (-1) one, folders' headings passed over; null at either end. */
export function nextDocument(list: readonly Section[], path: string, by: 1 | -1): string | null {
  const docs = list.filter((s) => s.kind === 'document');
  const i = docs.findIndex((s) => s.path === path);
  return i < 0 ? null : docs[i + by]?.path ?? null;
}
