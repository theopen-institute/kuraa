// `kuraa.page.files` (0434 §5): other workspaces a link may import from, a workspace file dragged within the page, and
// what was dropped from the computer. Apart from index.ts since 0792 R7.
import type { NavigationFile } from './shared.js';

/**
 * Other workspaces this device holds, as a link may import a document of theirs (0415).
 * @since kuraa.page.files 1.0
 */
export interface Elsewhere {
  /** Each other workspace open here, by the hub's id, with its name. */
  workspaces: { id: string; name: string }[];
  /** A workspace's files, as its file tree has them: documents with their titles. */
  documents(workspace: string): Promise<NavigationFile[]>;
  /**
   * A document of a workspace imported into the open one (0415): a copy as it was at its last commit there, read only
   * here, which a link names by its id (`doc:<id>`). One imported before is used again (`already`).
   */
  import(workspace: string, path: string): Promise<{ path: string; id: string; already: boolean }>;
}

/**
 * What a drag of a workspace file within the page carries (0161, 0178): `{ kind: FILE_DRAG, path }`, as Pragmatic
 * drag and drop's data, kept in the page. A navigation view's rows carry it; the main area's panes take it (a file
 * dropped on a pane opens there, or in a new pane beside it). A component that drags no rows of its own makes and takes
 * one with `ctx.files.dragFile` and `ctx.files.dropTarget` (0424), as the sidebar's header does (to the top level); a
 * row of its own carries one too with `ctx.drag.item`'s `file` (0426 H4).
 * @since kuraa.page.files 1.0
 */
export const FILE_DRAG = 'kuraa-path';

// ── What was dropped from the computer (0209, 0297, 0301; in the kit since 0407, for any component taking files):
// files on their own, and folders walked to their files, each with its path in the folder dropped (the folder's name
// first). Hidden files and folders (a name starting with a dot: .DS_Store, .git) are left out, as the computer's own
// file manager leaves them unshown. A dropped item says whether it is a folder only while the drop is going on
// (`webkitGetAsEntry`), so the items are taken at once (`droppedItems`) and walked after (`droppedFiles`). The point
// `kuraa.page.files`' (0434 §5), with the files' drags.

/**
 * A dropped file, and its path in the folder dropped ('' for one dropped on its own).
 * @since kuraa.page.files 1.0
 */
export interface DroppedFile {
  file: File;
  path: string;
}

/**
 * An item dropped, as it was while the drop went on: its file, and its entry (a folder's, to walk).
 * @since kuraa.page.files 1.0
 */
export interface DroppedItem {
  file: File | null;
  entry: FileSystemEntry | null;
}

/**
 * The items dropped, taken while the drop is going on (in the drop's own handler, before any await).
 * @since kuraa.page.files 1.0
 */
export function droppedItems(items: Iterable<DataTransferItem>): DroppedItem[] {
  return [...items].filter((i) => i.kind === 'file').map((i) => ({ file: i.getAsFile(), entry: typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null }));
}

/** Files found in dropped folders past which the walk stops: the app adds far fewer at once, and says so. */
const MOST_DROPPED = 10_000;

/**
 * The files dropped: those on their own as they came, and each folder's, walked (at most 10,000 of them).
 * @since kuraa.page.files 1.0
 */
export async function droppedFiles(items: readonly DroppedItem[]): Promise<DroppedFile[]> {
  return (await droppedTree(items)).files;
}

/**
 * What was dropped, folders and all: the files, as `droppedFiles` gives them, and the dropped folders with nothing in
 * them (nothing but hidden files), each by its path from the folder dropped (`Notes`, `Notes/2026`), so that a folder
 * dropped empty, or an empty folder in one, is kept as a folder. A folder whose only contents are empty folders is
 * not among them: its empty folders say it.
 * @since kuraa.page.files 1.1
 */
export async function droppedTree(items: readonly DroppedItem[]): Promise<{ files: DroppedFile[]; emptyFolders: string[] }> {
  const files: DroppedFile[] = [];
  const emptyFolders: string[] = [];
  const walk = async (dir: FileSystemDirectoryEntry, path: string): Promise<void> => {
    const entries = (await entriesOf(dir)).filter((e) => !e.name.startsWith('.') && (e.isDirectory || e.isFile));
    // A folder's own files asked for together (0853), not one after another: a folder of hundreds took seconds, and
    // the drop seemed to have done nothing meanwhile. In its order still, its folders' files after them.
    const own = entries.filter((e) => e.isFile).slice(0, Math.max(0, MOST_DROPPED + 1 - files.length));
    const got = await Promise.all(own.map((e) => fileOf(e as FileSystemFileEntry)));
    own.forEach((e, i) => files.push({ file: got[i]!, path: `${path}/${e.name}` }));
    let held = own.length > 0;
    for (const e of entries) {
      if (files.length > MOST_DROPPED) return;
      if (!e.isDirectory) continue;
      await walk(e as FileSystemDirectoryEntry, `${path}/${e.name}`);
      held = true;
    }
    if (!held) emptyFolders.push(path);
  };
  for (const { file, entry } of items) {
    if (entry?.isDirectory) await walk(entry as FileSystemDirectoryEntry, entry.name);
    else if (file) files.push({ file, path: '' });
  }
  return { files, emptyFolders };
}

/** A folder's entries, all of them (a browser gives them a hundred or so at a time), by name. */
async function entriesOf(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!some.length) return all.sort((a, b) => a.name.localeCompare(b.name));
    all.push(...some);
  }
}

const fileOf = (e: FileSystemFileEntry) => new Promise<File>((resolve, reject) => e.file(resolve, reject));
