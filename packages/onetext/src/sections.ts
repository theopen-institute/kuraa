// What a folder as one text show (docs/decisions/0148-a-folder-as-one-text.md): its
// documents, all through it, in the order the file tree shows them (the tree's
// contract, 0146), one after another; a folder with text of its own (0147) by its
// text, where it stands; a folder without text by a heading, its documents after.
import { buildTree, shownName, type Folder, type FolderTexts, type Orders } from '@kuraa/files/contract';
import type { NavigationFile } from '@kuraa/feature-kit/client';

/** One part of the text: a document to write in, or a folder's heading between them. */
export type Section =
  | { kind: 'document'; path: string; title: string; depth: number }
  | { kind: 'folder'; path: string; name: string; depth: number };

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
  const walk = (d: Folder, depth: number): Section[] => {
    const out: Section[] = [];
    if (d.text && isDocument(d.text.path)) out.push({ kind: 'document', path: d.text.path, title: shownName(d.text), depth });
    for (const c of d.children) {
      if (c.file) {
        if (isDocument(c.file.path)) out.push({ kind: 'document', path: c.file.path, title: shownName(c.file), depth: depth + (d === dir ? 0 : 1) });
        continue;
      }
      const inside = walk(c.folder, depth + 1);
      if (!inside.length) continue;
      // A folder with text is its text, where it stands; one without, a heading over what is in it.
      out.push(...(c.folder.text && inside[0]?.path === c.folder.text.path ? inside : [{ kind: 'folder' as const, path: c.folder.path, name: c.folder.name, depth: depth + 1 }, ...inside]));
    }
    return out;
  };
  return walk(dir, 0);
}

/** The document section after (1) or before (-1) one, folders' headings passed over; null at either end. */
export function nextDocument(list: readonly Section[], path: string, by: 1 | -1): string | null {
  const docs = list.filter((s) => s.kind === 'document');
  const i = docs.findIndex((s) => s.path === path);
  return i < 0 ? null : docs[i + by]?.path ?? null;
}
