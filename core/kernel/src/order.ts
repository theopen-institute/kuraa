// The workspace's order (0093, 0270, 0273, 0306): the folders and files in the order people read them, as the file
// tree, a corkboard, a set's list, a book and one text all show them. A fundamental (0418 §1): two components that
// ordered a folder otherwise would show one workspace two ways. So it is the core's, given to components through
// feature-kit's /workspace (0426, H2); until then it was the file tree's contract's.
//
// Pure functions over data: what a folder's `.kuraa-order` says is read by whoever calls them (feature-kit's
// `parseOrder`), and passed in as `orders`.
import { createdAt, untitledName } from './filenames.js';
import { inAppFolder, KEEP_FILE } from './app-files.js';

/**
 * A file as the order reads it: its path, and a document's title (null: it has none yet; absent for other files); and
 * when it last changed, where the workspace lists its newest first (1108), else absent.
 * @since feature-kit 5.0 (`modified`: 7.1, `called`: 7.2)
 */
export interface OrderedFile {
  path: string;
  title?: string | null;
  /** A file that is no document: the title given it in its fields (0766), where one was. */
  called?: string;
  modified?: number;
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** A document with no title yet (not a file that is not a document, which has none to give). */
const untitled = (f: { title?: string | null }) => f.title === null || f.title === '';

/**
 * What the sidebar shows for a file: a document's title; for one without a title yet, when it was made, where its
 * name says so (0270: one New file made), else its filename; and a file that is not a document, the title given it
 * (1112), else its filename.
 * @since feature-kit 5.0
 */
export const shownName = (f: OrderedFile): string => f.title || f.called || (untitled(f) && untitledName(f.path)) || nameOf(f.path);

/** Names compared as people read them, numbers in order, ignoring case: one made for all (`localeCompare` with options makes one at each comparison, ten times as slow). */
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/**
 * Files in the order people read them: documents without a title first (0270), the newest made first; then, where the
 * workspace lists its newest first (1108: each file says when it changed), the last changed; then by title (or
 * filename), numbers in order, ignoring case; then by path.
 * @since feature-kit 5.0
 */
export const byShownName = (a: OrderedFile, b: OrderedFile): number => {
  const ua = untitled(a);
  if (ua !== untitled(b)) return ua ? -1 : 1;
  if (ua) {
    const ta = createdAt(a.path)?.getTime() ?? -Infinity;
    const tb = createdAt(b.path)?.getTime() ?? -Infinity;
    if (ta !== tb) return tb > ta ? 1 : -1;
  }
  if (a.modified !== undefined && b.modified !== undefined && a.modified !== b.modified) return b.modified - a.modified;
  return byName.compare(shownName(a), shownName(b)) || a.path.localeCompare(b.path);
};

/**
 * What is in a folder in the order shown (0093, 0306): where it has an order
 * (the names its `.kuraa-order` lists), what that does not name first, as it
 * comes (by name: folders first, then files by title): new there, made
 * elsewhere or not yet named; then what it names, as it names it.
 * @since feature-kit 5.0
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
 * @since feature-kit 5.0
 */
export function arranged<T extends { name: string }>(folders: readonly T[], files: readonly T[], drafts: ReadonlySet<string>, order: readonly string[] | null | undefined): T[] {
  const named = new Set(order ?? []);
  const first = files.filter((f) => drafts.has(f.name) && !named.has(f.name));
  return [...first, ...inOrder([...folders, ...files.filter((f) => !first.includes(f))], order)];
}

/**
 * The names of drafts among `files` (0273): documents without a title whose name says when New file made them. Not
 * any untitled document: one a book runs on, untitled, between its chapters keeps its place.
 * @since feature-kit 5.0
 */
export const draftNames = (files: readonly OrderedFile[]): Set<string> =>
  new Set(files.filter((f) => untitled(f) && createdAt(f.path) !== null).map((f) => nameOf(f.path)));

/** A row's content: a folder, or a file. @since feature-kit 5.0 */
export type Child<F extends OrderedFile = OrderedFile> = { name: string; folder: Folder<F>; file?: undefined } | { name: string; file: F; folder?: undefined };

/**
 * A folder of the workspace, with what is in it, of the files given to `buildTree` (theirs, as they were given).
 * @since feature-kit 5.0
 */
export interface Folder<F extends OrderedFile = OrderedFile> {
  name: string;
  path: string;
  folders: Map<string, Folder<F>>;
  files: F[];
  /** Its own text (0147: a document with documents in it), kept apart from what is in it; absent for none. */
  text?: F;
  /** What is in it, in the order shown (0093): as arranged, where it has an order; then by name, folders first. */
  children: Child<F>[];
}

/**
 * A folder's order, as people arranged it: the names of what is in it ('' the top level); null where it has none.
 * @since feature-kit 5.0
 */
export type Orders = (folder: string) => readonly string[] | null;

/**
 * The name of a folder's own text among the names in it (0147), as the core says (`folderText`); null for none.
 * @since feature-kit 5.0
 */
export type FolderTexts = (folder: string, names: readonly string[]) => string | null;

/**
 * The workspace's files as folders, each one's children in the order shown; a
 * folder's own text (0147), where `texts` names one, kept as its `text`, not
 * among its children. The top level has none. Not the workspace's own folder, nor
 * git's placeholder in a folder (app-files.ts).
 * @since feature-kit 5.0
 */
export function buildTree<F extends OrderedFile>(files: readonly F[], orders: Orders = () => null, texts: FolderTexts = () => null): Folder<F> {
  const root: Folder<F> = { name: '', path: '', folders: new Map(), files: [], children: [] };
  for (const f of files.filter((x) => !inAppFolder(x.path))) {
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
    if (parts[parts.length - 1] !== KEEP_FILE) dir.files.push(f);
  }
  const sort = (dir: Folder<F>) => {
    if (dir.path) {
      const name = texts(dir.path, [...dir.folders.keys(), ...dir.files.map((f) => nameOf(f.path))]);
      const text = name === null ? undefined : dir.files.find((f) => nameOf(f.path) === name);
      if (text) {
        dir.text = text;
        dir.files = dir.files.filter((f) => f !== text);
      }
    }
    dir.files.sort(byShownName);
    dir.children = arranged<Child<F>>(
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

/**
 * The files and folders chosen together (0150), by key (a folder's path ending in `/`), in the order shown, wherever
 * they are: each file chosen (a folder's own text too, where it is chosen itself), and each folder chosen, whole: what is
 * in it is not given again on its own.
 * @since feature-kit 7.2
 */
export function chosenIn<F extends OrderedFile>(root: Folder<F>, chosen: readonly string[]): Child<F>[] {
  const set = new Set(chosen);
  const pick = (dir: Folder<F>): Child<F>[] => [
    ...(dir.text && set.has(dir.text.path) ? [{ name: nameOf(dir.text.path), file: dir.text }] : []),
    ...dir.children.flatMap((c) => {
      if (c.folder) return set.has(`${c.folder.path}/`) ? [c] : pick(c.folder);
      return set.has(c.file.path) ? [c] : [];
    }),
  ];
  return pick(root);
}

/** How a row is chosen (`chooseRows`): a click, one more or one less, or a range. @since feature-kit 7.2 */
export type ChooseMode = 'plain' | 'toggle' | 'range';

/**
 * How rows, or cards, are chosen (0150, 0192): a plain click chooses none (it opens the
 * row, and starts a range there; ⌘ and ⌥ open it in a tab or beside); ⇧⌘-click
 * (Shift+Ctrl-click elsewhere) adds a row or takes it away, starting from the row open (`seed`)
 * where none is chosen yet; Shift-click chooses every row from where the range
 * began to this one. Rows by key (a folder's ending in `/`), `order` every row
 * there is, first to last. What is chosen, in that order, and where a range
 * now begins.
 * @since feature-kit 7.2
 */
export function chooseRows(order: readonly string[], chosen: readonly string[], anchor: string | null, key: string, mode: ChooseMode, seed: string | null = null): { chosen: string[]; anchor: string } {
  const inPlace = (keys: ReadonlySet<string>) => order.filter((k) => keys.has(k));
  if (mode === 'plain') return { chosen: [], anchor: key };
  if (mode === 'toggle') {
    const base = new Set(chosen.length ? chosen : seed ? [seed] : []);
    if (base.has(key)) base.delete(key);
    else base.add(key);
    return { chosen: inPlace(base), anchor: key };
  }
  const from = anchor ?? seed ?? key;
  const [a, b] = [order.indexOf(from), order.indexOf(key)];
  if (a < 0 || b < 0) return { chosen: inPlace(new Set([key])), anchor: key };
  return { chosen: order.slice(Math.min(a, b), Math.max(a, b) + 1), anchor: from };
}

/** One name or several, as a set. */
const several = (names: string | readonly string[]) => new Set(typeof names === 'string' ? [names] : names);

/**
 * A folder's names after one of them, or several together (1117), in the order they had, are put before another
 * (`before`; null: at the end), taken from where they were, if they were there.
 * @since feature-kit 5.0
 */
export function placeName(names: readonly string[], name: string | readonly string[], before: string | null): string[] {
  const moved = several(name);
  const rest = names.filter((n) => !moved.has(n));
  const going = [...names.filter((n) => moved.has(n)), ...[...moved].filter((n) => !names.includes(n))];
  const at = before === null ? -1 : rest.indexOf(before);
  return at < 0 ? [...rest, ...going] : [...rest.slice(0, at), ...going, ...rest.slice(at)];
}

/**
 * A folder's names with one, or several together (1117), moved up (-1) or down (1) a place, those already at that end
 * staying; null where none can go further.
 * @since feature-kit 5.0
 */
export function nudgeName(names: readonly string[], name: string | readonly string[], by: -1 | 1): string[] | null {
  const moved = several(name);
  const out = [...names];
  let any = false;
  // The foremost first, so that each finds the place before it already left.
  for (let n = 0; n < out.length; n++) {
    const i = by < 0 ? n : out.length - 1 - n;
    const j = i + by;
    if (j < 0 || j >= out.length || !moved.has(out[i]!) || moved.has(out[j]!)) continue;
    [out[i], out[j]] = [out[j]!, out[i]!];
    any = true;
  }
  return any ? out : null;
}
