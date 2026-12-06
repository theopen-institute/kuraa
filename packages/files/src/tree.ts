// The file tree (0087): files grouped into folders, the rows the keyboard moves
// through, and what each row can do. The folders and their order are the
// workspace's (@kuraa-writer/feature-kit/workspace, 0426 H2), as every view of
// them has them; this module adds what only the tree's own view uses.
import type { InjectionKey, Ref } from 'vue';
import type { FileIcon } from '@kuraa-writer/feature-kit';
import type { FileMark, NavigationFile, OpenIn } from '@kuraa-writer/feature-kit/client';
import type { Folder as WorkspaceFolder } from '@kuraa-writer/feature-kit/workspace';

export * from './contract.js';

type TreeFile = NavigationFile;

/** A folder of the tree, in the workspace's order, of the files the tree is given. */
export type Folder = WorkspaceFolder<TreeFile>;

/** A folder's own path, of a file or folder's ('' the top). */
export const folderOf = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** A row of the tree as the keyboard moves through it: a folder or a file, at its depth (1 at the top). */
export interface TreeItem {
  path: string;
  folder: boolean;
  level: number;
  /** A folder showing what is in it. */
  expanded: boolean;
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
    out.push({ path: c.folder.path, folder: true, level, expanded });
    if (expanded) out.push(...visibleItems(c.folder, collapsed, whole, level + 1));
  }
  return out;
}

/** What a key does on a row of the tree. */
export type TreeAction =
  | { kind: 'focus'; path: string }
  | { kind: 'expand' | 'collapse' | 'open' | 'show' | 'rename' | 'delete' | 'menu' | 'up' | 'down'; path: string };

/**
 * The tree's keys, as a tree view has them: ↑ ↓ Home End move; → opens a
 * folder, or goes into an open one; ← closes it, or goes up to the folder
 * around; Enter (or Space) opens a file or opens and closes a folder (shows a
 * whole one, 0149, which → does not open); F2
 * renames; Delete deletes; Shift+F10 (or the menu key) shows its menu; Alt+↑
 * and Alt+↓ move it up and down its folder (0093). Null if the key does nothing here.
 */
export function treeKey(items: readonly TreeItem[], current: string, key: string, shift = false, alt = false): TreeAction | null {
  const i = items.findIndex((x) => x.path === current);
  const item = items[i];
  if (!item) return items[0] ? { kind: 'focus', path: items[0].path } : null;
  if (alt) return key === 'ArrowUp' ? { kind: 'up', path: item.path } : key === 'ArrowDown' ? { kind: 'down', path: item.path } : null;
  const focus = (j: number) => {
    const to = items[Math.max(0, Math.min(items.length - 1, j))]!;
    return to.path === current ? null : { kind: 'focus' as const, path: to.path };
  };
  switch (key) {
    case 'ArrowDown': return focus(i + 1);
    case 'ArrowUp': return focus(i - 1);
    case 'Home': return focus(0);
    case 'End': return focus(items.length - 1);
    case 'ArrowRight':
      if (!item.folder || item.whole) return null;
      if (!item.expanded) return { kind: 'expand', path: item.path };
      return items[i + 1]?.level === item.level + 1 ? focus(i + 1) : null;
    case 'ArrowLeft': {
      if (item.folder && item.expanded) return { kind: 'collapse', path: item.path };
      for (let j = i - 1; j >= 0; j--) if (items[j]!.level < item.level) return focus(j);
      return null;
    }
    case 'Enter':
    case ' ':
      if (item.whole) return { kind: 'show', path: item.path };
      return item.folder ? { kind: item.expanded ? 'collapse' : 'expand', path: item.path } : { kind: 'open', path: item.path };
    case 'F2': return { kind: 'rename', path: item.path };
    case 'Delete': return { kind: 'delete', path: item.path };
    case 'F10': return shift ? { kind: 'menu', path: item.path } : null;
    case 'ContextMenu': return { kind: 'menu', path: item.path };
    default: return null;
  }
}

/** What the tree's rows share: the state and actions of the whole tree. */
export interface TreeContext {
  selected: Ref<string | null>;
  collapsed: Ref<Set<string>>;
  /** The row Tab lands on (the others are reached with the arrows). */
  tabStop: Ref<string | null>;
  /** A row took focus: Tab comes back to it. */
  focused(path: string): void;
  /** What is being dragged, and the folder it would land in ('' for the top level). */
  dragging: Ref<string | null>;
  over: Ref<string | null>;
  /** The row it would land beside (0093), and on which side: a line there. */
  beside: Ref<{ path: string; side: 'before' | 'after' } | null>;
  /** A document's row it would be dropped onto, for a component to take (0146). */
  onto: Ref<string | null>;
  /** Features' marks on a file or folder (its path ending in `/`). */
  marksOf(path: string): FileMark[];
  /** The whole folder (0149: a document set, never opened in the tree) a path is in, if it is in one. */
  wholeFolderOf(path: string | null): string | null;
  /** A file opened (0192): here, in a tab of its own, or beside. */
  select(path: string, how?: OpenIn): void;
  /** The rows chosen together (0150), by key (a folder's ending in `/`). */
  chosen: Ref<Set<string>>;
  /** A row clicked (0150, 0192): with Shift (and ⌘, one at a time), chosen with others; else `open`, where its keys say. */
  click(e: MouseEvent, path: string, folder: boolean, open: (how: OpenIn) => void): void;
  /** Open a file at its first conflict. */
  showConflicts(path: string): void;
  /** The pointer rests on a file (null: it left): its room is asked for ahead, so it opens sooner. */
  prefetch(path: string | null, now?: boolean): void;
  toggle(folder: string): void;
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
 * An element of the tree as the drag sees it: a folder's space (`folder` alone: onto it, at its end), or a row
 * (`row`: beside it, or into it if it is a folder; `depth` its level), dragged as `drag` if it is dragged.
 */
export interface DropAt {
  folder: string;
  row?: { path: string; folder: boolean; depth: number };
  drag?: string;
}

export const TREE: InjectionKey<TreeContext> = Symbol('tree');
