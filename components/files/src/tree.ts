// The file tree (0087): files grouped into folders, the rows the keyboard moves
// through, and what each row can do. The folders and their order are the
// workspace's (@kuraa-writer/feature-kit/workspace, 0426 H2), as every view of
// them has them; this module adds what only the tree's own view uses. The rows are
// drawn as one list by reka-ui's tree (0512), which moves the focus through them;
// what they do is the tree's own.
import type { ComputedRef, InjectionKey, Ref } from 'vue';
import type { FileIcon } from '@kuraa-writer/feature-kit';
import type { FileMark, NavigationFile, OpenIn } from '@kuraa-writer/page-kit';
import { byShownName, shownName, type Folder as WorkspaceFolder } from '@kuraa-writer/feature-kit/workspace';

export * from './contract.js';

type TreeFile = NavigationFile;

/** A folder of the tree, in the workspace's order, of the files the tree is given. */
export type Folder = WorkspaceFolder<TreeFile>;

/** A folder's own path, of a file or folder's ('' the top). */
export const folderOf = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/**
 * Whether a file told edited alone (0834: its title typed) stays where `root` draws it: its title the same, or still
 * between those beside it in its folder's order by title (an arranged folder, 0093, keeps to that order those it does not
 * name), and still with a title or still without (0270: those without one first, a new one at the top, 0273). A
 * folder's own text (0147) is drawn as its folder, kept by the folder's name. `now` gives a file as last told, for those
 * beside it.
 */
export function placeKept(root: Folder, was: TreeFile, file: TreeFile, now: (f: TreeFile) => TreeFile = (f) => f): boolean {
  if (was.title === file.title) return true;
  if (!was.title !== !file.title) return false;
  let dir: Folder | undefined = root;
  const folder = folderOf(file.path);
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  if (dir?.text?.path === file.path) return true;
  const at = dir ? dir.files.findIndex((f) => f.path === file.path) : -1;
  if (at < 0) return false;
  const before = dir!.files[at - 1];
  const after = dir!.files[at + 1];
  return (!before || byShownName(now(before), file) < 0) && (!after || byShownName(file, now(after)) < 0);
}

/** A row of the tree as the keyboard moves through it: a folder or a file, at its depth (1 at the top). */
export interface TreeItem {
  path: string;
  folder: boolean;
  level: number;
  /** A folder showing what is in it. */
  expanded: boolean;
  /** A folder's own text (0147), which Enter opens as a click on its row does. */
  text?: string;
  /** A folder that is one thing, never opened (0149: a document set): shown, not opened. */
  whole?: boolean;
}

/**
 * How rows are chosen (0150, 0192): a plain click chooses none (it opens the
 * row, and starts a range there; ⌘ and ⌥ open it in a tab or beside); ⇧⌘-click
 * (Shift+Ctrl-click elsewhere) adds a row or takes it away, starting from the row open (`seed`)
 * where none is chosen yet; Shift-click chooses every row from where the range
 * began to this one. Rows by key (a folder's ending in `/`), `order` every row
 * of the tree, top to bottom. What is chosen, in that order, and where a range
 * now begins.
 */
export type ChooseMode = 'plain' | 'toggle' | 'range';
export function choose(order: readonly string[], chosen: readonly string[], anchor: string | null, key: string, mode: ChooseMode, seed: string | null = null): { chosen: string[]; anchor: string } {
  const inOrder = (keys: Iterable<string>) => [...new Set(keys)].filter((k) => order.includes(k)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  if (mode === 'plain') return { chosen: [], anchor: key };
  if (mode === 'toggle') {
    const base = new Set(chosen.length ? chosen : seed ? [seed] : []);
    if (base.has(key)) base.delete(key);
    else base.add(key);
    return { chosen: inOrder(base), anchor: key };
  }
  const from = anchor ?? seed ?? key;
  const [a, b] = [order.indexOf(from), order.indexOf(key)];
  if (a < 0 || b < 0) return { chosen: inOrder([key]), anchor: key };
  return { chosen: order.slice(Math.min(a, b), Math.max(a, b) + 1), anchor: from };
}

/**
 * How many sections a file or folder is in (0685): the folders above it that are sections (`section`), each of which
 * lists what is in it at its own indent, as though it were beside it. Not the path itself.
 */
export function sectionsAbove(path: string, section: (folder: string) => boolean): number {
  const parts = path.replace(/\/+$/, '').split('/');
  let n = 0;
  for (let i = 1; i < parts.length; i++) if (section(parts.slice(0, i).join('/'))) n++;
  return n;
}

/**
 * The rows just after a section ends (0685), each given room above it, as a heading has: what is in a section is listed
 * at its heading's indent, so without it the row after its last would read as one more of it. Not a heading (which has
 * its room already).
 */
export function afterSections(items: readonly TreeItem[], section: (folder: string) => boolean): Set<string> {
  /** The sections a row is in, or is (a section folded is a section's end too). */
  const within = (path: string) => {
    const parts = path.split('/');
    return parts.map((_, i) => parts.slice(0, i + 1).join('/')).filter(section);
  };
  const out = new Set<string>();
  for (let i = 1; i < items.length; i++) {
    const path = items[i]!.path;
    if (items[i]!.folder && section(path)) continue;
    const now = new Set(within(path));
    if (within(items[i - 1]!.path).some((s) => !now.has(s))) out.add(path);
  }
  return out;
}

/** The rows the sidebar shows, top to bottom, each folder's in its order; nothing inside a closed folder, or one that is whole. */
export function visibleItems(root: Folder, collapsed: ReadonlySet<string>, whole: (folder: string) => boolean = () => false, level = 1): TreeItem[] {
  const out: TreeItem[] = [];
  for (const c of root.children) {
    if (c.file) {
      out.push({ path: c.file.path, folder: false, level, expanded: false });
      continue;
    }
    if (whole(c.folder.path)) {
      out.push({ path: c.folder.path, folder: true, level, expanded: false, whole: true });
      continue;
    }
    const expanded = !collapsed.has(c.folder.path);
    out.push({ path: c.folder.path, folder: true, level, expanded, ...(c.folder.text?.type ? { text: c.folder.text.path } : {}) });
    if (expanded) out.push(...visibleItems(c.folder, collapsed, whole, level + 1));
  }
  return out;
}

/**
 * A row as reka-ui's tree is given it (`TreeRoot`'s items): by its key (a folder's ending in `/`, as rows are chosen
 * by), its folder or file, the name type-ahead finds it by (`textValue`: a document's title, a folder with text by its
 * text's), and, for a folder that opens, what is in it: none for a file or a whole folder (0149), which never open.
 */
export interface Row {
  key: string;
  path: string;
  textValue: string;
  folder?: Folder;
  file?: TreeFile;
  children?: Row[];
}

/** The tree's rows, each folder's in its order, for reka-ui's tree, which shows those of the folders open (`openFolders`). */
export function rowsOf(root: Folder, whole: (folder: string) => boolean = () => false): Row[] {
  return root.children.map((c): Row => {
    if (c.file) return { key: c.file.path, path: c.file.path, textValue: shownName(c.file), file: c.file };
    const f = c.folder;
    if (whole(f.path)) return { key: `${f.path}/`, path: f.path, textValue: f.name, folder: f };
    return { key: `${f.path}/`, path: f.path, textValue: f.text ? shownName(f.text) : f.name, folder: f, children: rowsOf(f, whole) };
  });
}

/** The folders open, by key (`path/`, as `rowsOf` has them): all those in the tree but the ones closed. */
export function openFolders(root: Folder, collapsed: ReadonlySet<string>, out: string[] = []): string[] {
  for (const f of root.folders.values()) {
    if (!collapsed.has(f.path)) out.push(`${f.path}/`);
    openFolders(f, collapsed, out);
  }
  return out;
}

/**
 * Where the line a dragged row would land by is drawn (0093): by the row it is beside, from that row's indent (its
 * `level`); after an open folder, below the last row shown in it, the rows being one list, not each folder's drawn
 * inside its own.
 */
export function lineOf(items: readonly TreeItem[], beside: { path: string; side: 'before' | 'after' } | null): { path: string; side: 'before' | 'after'; level: number } | null {
  if (!beside) return null;
  const i = items.findIndex((x) => x.path === beside.path);
  const item = items[i];
  if (!item) return null;
  let at = i;
  if (beside.side === 'after') while (items[at + 1] && items[at + 1]!.level > item.level) at++;
  return { path: items[at]!.path, side: beside.side, level: item.level };
}

/** What a key does on a row of the tree. */
export type TreeAction = { kind: 'expand' | 'collapse' | 'open' | 'show' | 'rename' | 'delete' | 'menu' | 'up' | 'down'; path: string };

/**
 * The tree's own keys, those reka-ui's tree has not (it moves with ↑ ↓ Home End, goes into and out of folders with →
 * and ←, which open and close them, and goes to a row by its name's first letters, 0512): Enter (or Space) opens a
 * file or a folder's own text (0147), or opens and closes a folder without (shows a whole one, 0149); F2 renames; Delete deletes; Shift+F10 (or the menu
 * key) shows its menu; Alt+↑ and Alt+↓ move it up and down its folder (0093). Null if the key does nothing here.
 */
export function treeKey(items: readonly TreeItem[], current: string, key: string, shift = false, alt = false): TreeAction | null {
  const item = items.find((x) => x.path === current);
  if (!item) return null;
  if (alt) return key === 'ArrowUp' ? { kind: 'up', path: item.path } : key === 'ArrowDown' ? { kind: 'down', path: item.path } : null;
  switch (key) {
    case 'Enter':
    case ' ':
      if (item.whole) return { kind: 'show', path: item.path };
      if (item.text) return { kind: 'open', path: item.text };
      return item.folder ? { kind: item.expanded ? 'collapse' : 'expand', path: item.path } : { kind: 'open', path: item.path };
    case 'F2': return { kind: 'rename', path: item.path };
    case 'Delete': return { kind: 'delete', path: item.path };
    case 'F10': return shift ? { kind: 'menu', path: item.path } : null;
    case 'ContextMenu': return { kind: 'menu', path: item.path };
    default: return null;
  }
}

/**
 * What reka-ui's tree asks before it selects a row or opens or closes a folder (its `select` and `toggle`): a click,
 * Enter or Space, → or ←. Cancelled, the row's own is done instead.
 */
export type RowEvent = CustomEvent<{ originalEvent: Event }>;

/** What the tree's rows share: the state and actions of the whole tree. */
export interface TreeContext {
  selected: Ref<string | null>;
  collapsed: Ref<Set<string>>;
  /** The row Tab lands on (the others are reached with the arrows). */
  tabStop: Ref<string | null>;
  /** A row took focus: Tab comes back to it. */
  focused(path: string): void;
  /** A key on a row (the tree's own: `treeKey`, and Shift+↑/↓ choosing). */
  key(e: KeyboardEvent): void;
  /** reka-ui's tree selecting a row (a click, Enter, Space): cancelled, and Enter's and Space's done as the tree's own. */
  select(e: RowEvent, path: string): void;
  /** reka-ui's tree opening or closing a folder (a click, → or ←): cancelled, and → and ← done in the tree's folds. */
  toggle(e: RowEvent, folder: string): void;
  /** What is being dragged, and the folder it would land in ('' for the top level). */
  dragging: Ref<string | null>;
  over: Ref<string | null>;
  /** Where the line is drawn by the row it would land beside (0093): on which row, which side, from which level. */
  line: ComputedRef<{ path: string; side: 'before' | 'after'; level: number } | null>;
  /** A document's row it would be dropped onto, for a component to take (0146). */
  onto: Ref<string | null>;
  /** A row as drawn: its file, or its folder's text, as last told edited (0834: a title typed), where it was since the tree was built. */
  rowNow(row: Row): Row;
  /** Features' marks on a file or folder (its path ending in `/`). */
  marksOf(path: string): FileMark[];
  /** The whole folder (0149: a document set, never opened in the tree) a path is in, if it is in one. */
  wholeFolderOf(path: string | null): string | null;
  /** How many sections (0685: folders marked `section`) a path is in: its row drawn that many steps less indented. */
  sectionsAbove(path: string): number;
  /** Whether a row comes just after a section ends (0685), given room above it. */
  afterSection(path: string): boolean;
  /** A file opened (0192): here, in a tab of its own, or beside. */
  open(path: string, how?: OpenIn): void;
  /** The rows chosen together (0150), by key (a folder's ending in `/`). */
  chosen: Ref<Set<string>>;
  /** A row clicked (0150, 0192): with Shift (and ⌘, one at a time), chosen with others; else `open`, where its keys say. */
  click(e: MouseEvent, path: string, folder: boolean, open: (how: OpenIn) => void): void;
  /** Open a file at its first conflict. */
  showConflicts(path: string): void;
  /** The pointer rests on a file (null: it left): its room is asked for ahead, so it opens sooner. */
  prefetch(path: string | null, now?: boolean): void;
  /** A folder opened or closed (its icon clicked). */
  fold(folder: string): void;
  /** A folder's name clicked (0096): shown in the main area (its corkboard, its outline); where nothing shows folders, opened or closed. */
  openFolder(folder: string, how?: OpenIn): void;
  /** The folder shown in the main area, if one is. */
  shownFolder: Ref<string | null>;
  /** A file's icon, as its type defines it. */
  iconFor(file: TreeFile): FileIcon | undefined;
  /** Folders with permissions of their own (0069), by path (no trailing slash): who reads, who may change, in words. */
  folderMarks: Ref<Map<string, { readers?: string; writers?: string }>>;
  /** The right-click menu for a file, a folder, or the top level (''). */
  contextMenu(e: MouseEvent, path: string, kind: 'file' | 'folder' | 'top'): void;
  /** An element of a row attached to the drag (0161), as it is drawn: its cleanup, as it goes. */
  attachRow(el: HTMLElement, get: () => DropAt): () => void;
  /** The file being named in its row (0310: double-clicked), if one is. */
  naming: Ref<string | null>;
  /** A file's row double-clicked: its name (a document's title) typed there. */
  startNaming(path: string): void;
  /** Its name typed (Enter, or the field left: `done`), or let go of (Escape, `typed` null). Whether the field closes. */
  endNaming(path: string, typed: string | null, done: 'enter' | 'leave'): Promise<boolean>;
}

export { DRAGGED } from './contract.js';

/**
 * An element of the tree as the drag sees it: the space below the rows (`folder` alone: onto it, at its end), or a row
 * (`row`: beside it, or into it if it is a folder; `depth` its level, 0 at the top), dragged as `drag` if it is dragged.
 */
export interface DropAt {
  folder: string;
  row?: { path: string; folder: boolean; depth: number };
  drag?: string;
}

export const TREE: InjectionKey<TreeContext> = Symbol('tree');

/**
 * Where a row dropped on the space below a folder's rows goes (0780): after the last of them, where the folder is
 * arranged by hand or the row is one of its own (moved to its end, which arranges it); null where the folder's sort
 * places it (one from elsewhere into a sorted folder), or where it has no other row.
 */
export function afterLastRow(names: readonly string[], folder: string, from: string, arranged: boolean): string | null {
  const own = folderOf(from) === folder;
  if (!arranged && !own) return null;
  const last = names.filter((n) => !own || n !== from.slice(from.lastIndexOf('/') + 1)).at(-1);
  return last === undefined ? null : folder ? `${folder}/${last}` : last;
}
