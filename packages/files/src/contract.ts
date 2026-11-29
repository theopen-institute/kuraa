// The file tree's contract (docs/decisions/0143-components-own-extension-points.md):
// what other components may use of @kuraa/files. Plain data and pure functions,
// no framework and no state: the folders and files in the order the tree shows
// them (0093), for a corkboard, a set's list, a book. A component imports
// another only through its /contract.
import type { NavigationFile } from '@kuraa/feature-kit/client';

type TreeFile = NavigationFile;

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** What the sidebar shows for a file: a document's title, or its filename (a document without a title, or not a document). */
export const shownName = (f: { path: string; title?: string | null }): string => f.title || nameOf(f.path);

/** Files in the order people read them: by title (or filename), numbers in order, ignoring case; then by path. */
export const byShownName = (a: { path: string; title?: string | null }, b: { path: string; title?: string | null }): number =>
  shownName(a).localeCompare(shownName(b), undefined, { numeric: true, sensitivity: 'base' }) || a.path.localeCompare(b.path);

/**
 * What is in a folder in the order shown (0093): where it has an order (the
 * names its `.kuraa-order` lists), what that names first, as it names it; then
 * the rest as they come (by name: folders first, then files by title).
 */
export function inOrder<T extends { name: string }>(byName: readonly T[], order: readonly string[] | null | undefined): T[] {
  if (!order) return [...byName];
  const named = new Map(byName.map((c) => [c.name, c]));
  const first = order.flatMap((n) => named.get(n) ?? []);
  const placed = new Set(first);
  return [...first, ...byName.filter((c) => !placed.has(c))];
}

/** A row's content: a folder, or a file. */
export type Child = { name: string; folder: Folder; file?: undefined } | { name: string; file: TreeFile; folder?: undefined };

export interface Folder {
  name: string;
  path: string;
  folders: Map<string, Folder>;
  files: TreeFile[];
  /** What is in it, in the order shown (0093): as arranged, where it has an order; then by name, folders first. */
  children: Child[];
}

/** A folder's order, as people arranged it: the names of what is in it ('' the top level); null where it has none. */
export type Orders = (folder: string) => readonly string[] | null;

/**
 * Folders the app keeps for itself, not shown in the sidebar: .kuraa holds the
 * workspace's run settings and package manifest, which the app manages (the
 * Packages panel) and commits. They stay ordinary files, for git and other tools.
 */
const APP_FOLDERS = ['.kuraa'];
const shown = (path: string) => !APP_FOLDERS.some((d) => path === d || path.startsWith(`${d}/`));

/** git keeps no empty folders: a new folder holds this, which the sidebar does not show. */
const PLACEHOLDER = '.gitkeep';

/** The workspace's files as folders, each one's children in the order shown. */
export function buildTree(files: TreeFile[], orders: Orders = () => null): Folder {
  const root: Folder = { name: '', path: '', folders: new Map(), files: [], children: [] };
  for (const f of files.filter((x) => shown(x.path))) {
    const parts = f.path.split('/');
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      let next = dir.folders.get(part);
      if (!next) {
        next = { name: part, path: dir.path ? `${dir.path}/${part}` : part, folders: new Map(), files: [], children: [] };
        dir.folders.set(part, next);
      }
      dir = next;
    }
    if (parts[parts.length - 1] !== PLACEHOLDER) dir.files.push(f);
  }
  const sort = (dir: Folder) => {
    dir.files.sort(byShownName);
    const byName: Child[] = [
      ...[...dir.folders.values()].sort((a, b) => a.name.localeCompare(b.name)).map((folder) => ({ name: folder.name, folder })),
      ...dir.files.map((file) => ({ name: nameOf(file.path), file })),
    ];
    dir.children = inOrder(byName, orders(dir.path));
    for (const d of dir.folders.values()) sort(d);
  };
  sort(root);
  return root;
}

/** A folder's own path, of a file or folder's ('' the top). */
export const folderOf = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/**
 * A folder's names after one of them is put before another (`before`; null:
 * at the end), taken from where it was, if it was there.
 */
export function placeName(names: readonly string[], name: string, before: string | null): string[] {
  const rest = names.filter((n) => n !== name);
  const at = before === null ? -1 : rest.indexOf(before);
  return at < 0 ? [...rest, name] : [...rest.slice(0, at), name, ...rest.slice(at)];
}

/** A folder's names with one moved up (-1) or down (1) a place; null where it cannot go further. */
export function nudgeName(names: readonly string[], name: string, by: -1 | 1): string[] | null {
  const i = names.indexOf(name);
  const j = i + by;
  if (i < 0 || j < 0 || j >= names.length) return null;
  const out = [...names];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}
