// The file tree's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of @kuraa-writer/files. Plain data and pure functions,
// no framework and no state: the folders and files in the order the tree shows
// them (0093), for a corkboard, a set's list, a book. A component imports
// another only through its /contract.
import { extensionPoint } from '@kuraa-writer/feature-kit';
import { createdAt, untitledName } from '@kuraa-writer/kernel';
import { FILE_DRAG, type NavigationFile } from '@kuraa-writer/feature-kit/client';

type TreeFile = NavigationFile;

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/**
 * What a drag of the tree carries (0161: Pragmatic drag and drop's, kept in the page, never in the drag's data):
 * `{ kind: DRAGGED, path }`, the contract's FILE_DRAG. The sidebar's header takes it too (to the top level), and the
 * main area's panes (0178).
 */
export const DRAGGED = FILE_DRAG;

/** A document with no title yet (not a file that is not a document, which has none to give). */
const untitled = (f: { title?: string | null }) => f.title === null || f.title === '';

/**
 * What the sidebar shows for a file: a document's title; for one without a title yet, when it was made, where its
 * name says so (0270: one New file made), else its filename; and a file that is not a document, its filename.
 */
export const shownName = (f: { path: string; title?: string | null }): string =>
  f.title || (untitled(f) && untitledName(f.path)) || nameOf(f.path);

/**
 * Files in the order people read them: documents without a title first (0270), the newest made first; then by title
 * (or filename), numbers in order, ignoring case; then by path.
 */
export const byShownName = (a: { path: string; title?: string | null }, b: { path: string; title?: string | null }): number => {
  const ua = untitled(a);
  if (ua !== untitled(b)) return ua ? -1 : 1;
  if (ua) {
    const ta = createdAt(a.path)?.getTime() ?? -Infinity;
    const tb = createdAt(b.path)?.getTime() ?? -Infinity;
    if (ta !== tb) return tb > ta ? 1 : -1;
  }
  return shownName(a).localeCompare(shownName(b), undefined, { numeric: true, sensitivity: 'base' }) || a.path.localeCompare(b.path);
};

/**
 * What is in a folder in the order shown (0093, 0306): where it has an order
 * (the names its `.kuraa-order` lists), what that does not name first, as it
 * comes (by name: folders first, then files by title): new there, made
 * elsewhere or not yet named; then what it names, as it names it.
 */
export function inOrder<T extends { name: string }>(byName: readonly T[], order: readonly string[] | null | undefined): T[] {
  if (!order) return [...byName];
  const named = new Map(byName.map((c) => [c.name, c]));
  const placed = order.flatMap((n) => named.get(n) ?? []);
  const set = new Set(placed);
  return [...byName.filter((c) => !set.has(c)), ...placed];
}

/**
 * A folder's children in the order shown (0093, 0270, 0273, 0306): drafts first (`drafts`: New file's, not yet
 * titled), the newest made first, above the folders too, so a new draft is at the top; then folders by name and the
 * other files (`files` sorted by `byShownName`). In an arranged folder, what its order does not name comes first so,
 * then what it names, as it names it; a draft its order names stays put.
 */
export function arranged<T extends { name: string }>(folders: readonly T[], files: readonly T[], drafts: ReadonlySet<string>, order: readonly string[] | null | undefined): T[] {
  const named = new Set(order ?? []);
  const first = files.filter((f) => drafts.has(f.name) && !named.has(f.name));
  return [...first, ...inOrder([...folders, ...files.filter((f) => !first.includes(f))], order)];
}

/**
 * The names of drafts among `files` (0273): documents without a title whose name says when New file made them. Not
 * any untitled document: one a book runs on, untitled, between its chapters keeps its place.
 */
export const draftNames = (files: readonly { path: string; title?: string | null }[]): Set<string> =>
  new Set(files.filter((f) => untitled(f) && createdAt(f.path) !== null).map((f) => nameOf(f.path)));

/**
 * What the tree does with a row dropped onto a document's row (0146, 0147):
 * the tree itself moves what is dropped onto a folder, and places what is
 * dropped between rows; onto a document, it does nothing of its own. A
 * contribution may take such drops (`files.rows`): the first whose `canDrop`
 * says yes shows the row as a place to drop, and the first whose `drop` takes
 * it has it.
 */
export interface RowExtension {
  /** Whether `dragged` (a file or folder) may be dropped onto `onto` (a document's path). */
  canDrop?(dragged: string, onto: string): boolean;
  /** `dragged` dropped onto `onto`: done (true), or not this contribution's to take (false). */
  drop?(dragged: string, onto: string): Promise<boolean>;
}

/** The tree's rows (0146): `contribute(ROWS, { canDrop, drop })`. */
export const ROWS = extensionPoint<RowExtension>('files.rows', 1);

/** A row's content: a folder, or a file. */
export type Child = { name: string; folder: Folder; file?: undefined } | { name: string; file: TreeFile; folder?: undefined };

export interface Folder {
  name: string;
  path: string;
  folders: Map<string, Folder>;
  files: TreeFile[];
  /** Its own text (0147: a document with documents in it), kept apart from what is in it; absent for none. */
  text?: TreeFile;
  /** What is in it, in the order shown (0093): as arranged, where it has an order; then by name, folders first. */
  children: Child[];
}

/** A folder's order, as people arranged it: the names of what is in it ('' the top level); null where it has none. */
export type Orders = (folder: string) => readonly string[] | null;

/** The name of a folder's own text among the names in it (0147), as the core says (`folderText`); null for none. */
export type FolderTexts = (folder: string, names: readonly string[]) => string | null;

/**
 * Folders the app keeps for itself, not shown in the sidebar: .kuraa holds the
 * workspace's run settings and package manifest, which the app manages (the
 * Packages panel) and commits. They stay ordinary files, for git and other tools.
 */
const APP_FOLDERS = ['.kuraa'];
const shown = (path: string) => !APP_FOLDERS.some((d) => path === d || path.startsWith(`${d}/`));

/** git keeps no empty folders: a new folder holds this, which the sidebar does not show. */
const PLACEHOLDER = '.gitkeep';

/**
 * The workspace's files as folders, each one's children in the order shown; a
 * folder's own text (0147), where `texts` names one, kept as its `text`, not
 * among its children. The top level has none.
 */
export function buildTree(files: TreeFile[], orders: Orders = () => null, texts: FolderTexts = () => null): Folder {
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
    if (dir.path) {
      const name = texts(dir.path, [...dir.folders.keys(), ...dir.files.map((f) => nameOf(f.path))]);
      const text = name === null ? undefined : dir.files.find((f) => nameOf(f.path) === name);
      if (text) {
        dir.text = text;
        dir.files = dir.files.filter((f) => f !== text);
      }
    }
    dir.files.sort(byShownName);
    dir.children = arranged<Child>(
      [...dir.folders.values()].sort((a, b) => a.name.localeCompare(b.name)).map((folder) => ({ name: folder.name, folder })),
      dir.files.map((file) => ({ name: nameOf(file.path), file })),
      draftNames(dir.files),
      orders(dir.path),
    );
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
