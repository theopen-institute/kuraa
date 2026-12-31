<script setup lang="ts">
// The file tree (0087): the workspace's folders and files, documents by title.
// A navigation view: what is done to a file (making, renaming, deleting,
// moving, its menu) is the core's, asked through the context; this shows them,
// folds folders, and is a tree for the keyboard too: one row in the Tab order,
// arrows to move and open folders, a name's first letters to go to it (reka-ui's
// tree, 0512: its rows one list, TreeRow.vue), Enter to open, F2 to rename, Delete
// to delete, Shift+F10 for the menu (tree.ts, treeKey). Drag a file or folder onto
// a folder (or the space below the files) to move it there; onto a document,
// it is the components' that take it (`files.rows`, 0146); a row chosen with others takes them all (1118). A folder with text
// of its own (0147) is one row: its text's title, opening its text. Rows are
// chosen together (0150, 0192): ⇧⌘-click (Shift+Ctrl-click elsewhere) one at a
// time, Shift-click a range, Shift+↑/↓ from the keyboard; two or more are shown
// together in the main area (`showFiles`), as one text. A click opens a row in
// place of what is shown, ⌘-click in a tab of its own, ⌥-click beside (0192). Files and folders copied in the Finder
// and pasted on a row are added as dropped ones are (0481); ⌘C on a row, then ⌘V where it is to go, copies it within
// the workspace (1111). A title typed in an open document (its icon, its conflicts) draws its row alone (0834),
// the tree built again only where the file's place in its folder changes.
import { computed, h, nextTick, onBeforeUnmount, onMounted, onUpdated, provide, ref, shallowReactive, shallowRef, useTemplateRef, watch, type FunctionalComponent } from 'vue';
import { TreeRoot } from 'reka-ui';
import { droppedItems, droppedTree, openIn, type DragHitbox, type Dragged, type DroppedItem, type DropPlace, type FileMark, type NavigationFile, type OpenIn, type PageContext, type ViewNavigation } from '@kuraa-writer/page-kit';
import { buildTree, chooseRows, chosenIn, nudgeName, placeName, type ChooseMode } from '@kuraa-writer/feature-kit/workspace';
import { afterLastRow, afterSections, folderOf, lineOf, openFolders, placeKept, ROWS, rowsOf, sectionsAbove, TREE, treeKey, visibleItems, type DropAt, type Folder, type Row, type RowEvent } from './tree.js';
import { S } from './strings.js';
import { firstShown, folderSeen, foldsIn, foldsToKeep, readFolds, saveFolds } from './folds.js';
import TreeRow from './TreeRow.vue';

const props = defineProps<{ ctx: PageContext; navigation: ViewNavigation }>();
const ctx = props.ctx;
/** Navigation's own: the files as it shows them, and what is done to them there. */
const nav = props.navigation;

// What the core says, kept here to draw from, and asked again when it says it changed.
const files = shallowRef(nav.files());
const folders = shallowRef(nav.folders());
const selected = ref(nav.selected());
const shownFolder = ref(nav.shownFolder());
const workspaceName = ref(nav.workspaceName());
const workspaceId = ref(nav.workspaceId());
/** Its files on their way as the workspace opens (0911): said, where the list would be empty. A core before shell.views 1.3 does not say. */
const coming = ref(nav.filesComing?.() ?? false);
/** Told of a change: what is asked of the core as it is drawn (orders, marks) is asked again. */
const changes = ref(0);
/** The folders seen in this workspace's trees on this page (folds.ts: a fold let go of only once its folder has gone). */
let seenFolders = new Set<string>();
/**
 * The files told edited alone since the tree was built (0834: a title, an icon, conflicts as they are typed in an open
 * document), by path: a row draws its file from here (`rowNow`), so a title typed draws its own row and no other. Let go
 * of as the tree is built again.
 */
const edited = shallowReactive(new Map<string, NavigationFile>());
const fileNow = (f: NavigationFile) => edited.get(f.path) ?? f;
const stopChange = nav.onChange((file) => {
  if (file && editedInPlace(file)) return;
  if (edited.size) edited.clear();
  changes.value++;
  files.value = nav.files();
  coming.value = nav.filesComing?.() ?? false;
  folders.value = nav.folders();
  shownFolder.value = nav.shownFolder();
  workspaceName.value = nav.workspaceName();
  if (nav.workspaceId() !== workspaceId.value) {
    // Another workspace: what this one's folds were waiting to keep, kept first.
    saveNow();
    workspaceId.value = nav.workspaceId();
    seenFolders = new Set();
    collapsed.value = loaded = readFolds(ctx.you, workspaceId.value);
  }
  if (nav.selected() !== selected.value) {
    selected.value = nav.selected();
    // Opened, its folders open to show it; but not the document a workspace opens with (switched to, or the app opened
    // again), which comes before its files: its folders are left as they were kept (0128), not opened and kept so.
    if (files.value.length) revealFolderOf(selected.value);
  }
  // No longer shown together (a document opened, a folder shown): none chosen. Shown elsewhere (moved together, as
  // their tab follows them): chosen where they are now.
  const together = nav.shownFiles();
  if (chosen.value.size && !together) chosen.value = new Set();
  else if (chosen.value.size && together && (together.length !== chosen.value.size || together.some((p) => !chosen.value.has(p)))) chosen.value = new Set(together);
});

// Rows chosen together (0150), by key (a folder's ending in `/`); where a range begins.
const chosen = shallowRef(new Set<string>());
let anchor: string | null = null;
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const keyOf = (path: string, folder: boolean) => (folder ? `${path}/` : path);
/** Every row of the tree, by key, top to bottom, closed folders' too: the order things are chosen in. */
const allRows = () => visibleItems(tree.value, new Set(), isWhole).map((i) => keyOf(i.path, i.folder));
/** The row open now, by key: where choosing with ⌘ starts from. */
const openRow = () => (selected.value ? (tree.value && folderWithText(selected.value)) ?? selected.value : shownFolder.value ? `${shownFolder.value}/` : null);
/** The folder whose own text a file is (0147), as a row's key; null if it is none. */
function folderWithText(path: string): string | null {
  const dir = folderOf(path);
  return dir && folderAt(dir)?.text?.path === path ? `${dir}/` : null;
}
/** What is chosen now, shown: two or more together, in the main area; one, opened as a click opens it. */
function showChosen(open?: () => void) {
  const list = [...chosen.value];
  if (list.length >= 2) {
    if (!nav.showFiles(list)) chosen.value = new Set();
    return;
  }
  chosen.value = new Set();
  const only = list[0];
  if (!only) return;
  if (open) open();
  else if (only.endsWith('/')) {
    const f = folderAt(only.slice(0, -1));
    // As a click on its row: its text, where it has one and is not a whole (a set's list, 0149).
    if (f?.text?.type && !isWhole(f.path)) nav.open(f.text.path);
    else if (!nav.showFolder(only.slice(0, -1))) toggle(only.slice(0, -1));
  } else nav.open(only);
}
function chooseRow(key: string, mode: ChooseMode, open?: () => void) {
  const next = chooseRows(allRows(), [...chosen.value], anchor, key, mode, openRow());
  anchor = next.anchor;
  chosen.value = new Set(next.chosen);
  showChosen(open);
}
/** A row clicked: chosen with others with ⌘ (Ctrl elsewhere) or Shift; else opened, as ever, a range beginning there. */
function click(e: MouseEvent, path: string, folder: boolean, open: (how: OpenIn) => void) {
  const key = keyOf(path, folder);
  const mod = MAC ? e.metaKey : e.ctrlKey;
  const mode: ChooseMode = e.shiftKey ? (mod ? 'toggle' : 'range') : 'plain';
  if (mode === 'plain') {
    anchor = key;
    if (chosen.value.size) chosen.value = new Set();
    open(openIn(e));
    return;
  }
  // A Shift-click selects text in a list: not here.
  window.getSelection()?.removeAllRanges();
  chooseRow(key, mode, () => open('here'));
}

const tree = computed(() => {
  void changes.value;
  const built = buildTree(files.value, (folder) => nav.order(folder), (folder, names) => ctx.files.folderText(folder, names));
  folderSeen(seenFolders, built);
  return built;
});
/** A folder of the tree, by its path ('' the top). */
function folderAt(path: string): Folder | null {
  let dir: Folder | undefined = tree.value;
  for (const part of path ? path.split('/') : []) dir = dir?.folders.get(part);
  return dir ?? null;
}
/** The names in a folder, in the order shown. */
const namesIn = (folder: string) => folderAt(folder)?.children.map((c) => c.name) ?? [];

/**
 * A file told edited alone (0834): drawn in its row where its place in its folder stays (`edited`); else the tree built
 * again from the files as they are now, nothing asked of the core again (nothing else changed). Not one of the tree's:
 * false, the list asked again.
 */
function editedInPlace(file: NavigationFile): boolean {
  const i = files.value.findIndex((f) => f.path === file.path);
  if (i < 0) return false;
  if (placeKept(tree.value, fileNow(files.value[i]!), file, fileNow)) {
    edited.set(file.path, file);
    return true;
  }
  files.value = files.value.map((f, j) => (j === i ? file : fileNow(f)));
  edited.clear();
  return true;
}
/** A row as drawn: with its file (or its folder's text) as last told (`edited`); itself where none of its was. */
function rowNow(row: Row): Row {
  if (row.file) {
    const file = edited.get(row.file.path);
    return file ? { ...row, file } : row;
  }
  const text = row.folder?.text && edited.get(row.folder.text.path);
  return text ? { ...row, folder: { ...row.folder!, text } } : row;
}
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
// Folders closed, as they were left in this workspace on any device of yours (folds.ts): kept with your settings a
// moment after they change (a burst of folding one change), and changed here as they change on another device.
// What was just read is not written back, so a workspace's folds are not let go of against another workspace's tree
// while its files are on their way.
let loaded = readFolds(ctx.you, workspaceId.value);
const collapsed = shallowRef(loaded);
/** What is waiting to be kept: the workspace's id and its folds, let go of against its tree as it was then. */
let waiting: { id: string | undefined; kept: string[]; timer: ReturnType<typeof setTimeout> } | null = null;
const SAVE_AFTER = 800;
function saveNow() {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  const { id, kept } = waiting;
  waiting = null;
  saveFolds(ctx.you, id, kept);
}
watch(collapsed, (c) => {
  if (c === loaded) return;
  if (waiting) clearTimeout(waiting.timer);
  waiting = { id: workspaceId.value, kept: foldsToKeep(c, tree.value, seenFolders), timer: setTimeout(saveNow, SAVE_AFTER) };
});
// Changed on another device of yours (or your settings first come from the host): its folds here, unless a change made
// here is waiting to be kept, which is the later.
const stopYou = ctx.you.onChanged((settings) => {
  if (waiting) return;
  const now = foldsIn(settings, workspaceId.value) ?? (workspaceId.value === undefined ? null : new Set<string>());
  if (!now || (now.size === collapsed.value.size && [...now].every((p) => collapsed.value.has(p)))) return;
  collapsed.value = loaded = now;
});
const expand = (folder: string) => {
  if (!collapsed.value.has(folder)) return;
  const next = new Set(collapsed.value);
  next.delete(folder);
  collapsed.value = next;
};
const collapse = (folder: string) => {
  if (collapsed.value.has(folder)) return;
  collapsed.value = new Set([...collapsed.value, folder]);
};
const toggle = (folder: string) => {
  if (collapsed.value.has(folder)) expand(folder);
  else collapse(folder);
};
/** A folder that is one thing (0149: a document set): never opened here, what is in it shown in its own view. */
const isWhole = (folder: string) => {
  void changes.value;
  return nav.marks(`${folder}/`).some((m) => m.whole);
};
/** The outermost whole folder a path is in, if it is in one. */
function wholeFolderOf(path: string | null): string | null {
  if (!path) return null;
  const parts = path.replace(/\/+$/, '').split('/');
  for (let i = 1; i < parts.length; i++) {
    const folder = parts.slice(0, i).join('/');
    if (isWhole(folder)) return folder;
  }
  return null;
}
/** A folder closed, or never opened: what is in it is not drawn. */
const shut = (folder: string) => collapsed.value.has(folder) || isWhole(folder);
/** Every folder a path is in, opened (up to a whole one, which stays as it is). */
function revealFolderOf(path: string | null) {
  if (!path) return;
  const parts = path.replace(/\/+$/, '').split('/');
  for (let i = 1; i < parts.length; i++) {
    const folder = parts.slice(0, i).join('/');
    if (isWhole(folder)) return;
    expand(folder);
  }
}

// Made or moved somewhere: its folder opens. A folder renamed: open or closed as it was, under its new name.
const stopReveal = nav.onReveal((path, from) => {
  if (from) {
    const was = from.replace(/\/+$/, '');
    const to = path.replace(/\/+$/, '');
    const rekey = (p: string) => (p === was || p.startsWith(`${was}/`) ? to + p.slice(was.length) : p);
    collapsed.value = new Set([...collapsed.value].map(rekey));
    if (lastFocused.value) lastFocused.value = rekey(lastFocused.value);
    revealFolderOf(to);
    return;
  }
  revealFolderOf(path);
  // A new folder shows open.
  if (path.endsWith('/')) expand(path.replace(/\/+$/, ''));
});
// The page going (reloaded, closed): what is waiting kept now, as the tree is not unmounted then.
window.addEventListener('pagehide', saveNow);
onBeforeUnmount(() => {
  saveNow();
  window.removeEventListener('pagehide', saveNow);
  stopYou();
  stopChange();
  stopReveal();
  stopOpening();
});

// Moving and arranging (0093): drag a file or folder between two rows to put
// it there (in that folder, moved if it was elsewhere), onto a folder to put
// it in at the end, or onto the space below the files for the top level.
// A move is a rename; a place, the folder's order (both saved, as everything is).
// A row chosen with others is dragged with them all (1118), a file in a folder
// among them with its folder; they land together, in the order they have here.
// The drag itself is the page's (`ctx.drag`, 0426 H4): each row an item carrying
// its file's drag (so the panes, the editor's ⌥-drop and every file target take
// it too) and a target whose tree-item hitbox says where a row would land; the
// rows are attached as they are drawn (TreeRow's `v-drag`).
const dragging = shallowRef<readonly string[]>([]);
const bare = (key: string) => key.replace(/\/$/, '');
/** What a drag carries: the file or folder dragged, or all those chosen with it; none where it is no file's. */
const carried = (d: Dragged): readonly string[] => (d.together ?? (d.file === null ? [] : [d.file])).map(bare);
/** Those chosen that go with a row, by key, in the tree's order (chosenIn): none where it is not one of them. */
function goingWith(key: string): string[] | undefined {
  return chosen.value.has(key) ? chosenIn(tree.value, [...chosen.value]).map((c) => (c.folder ? `${c.folder.path}/` : c.file.path)) : undefined;
}
const over = ref<string | null>(null);
const beside = ref<{ path: string; side: 'before' | 'after' } | null>(null);
/** A document's row it would be dropped onto, for a component to take (0146). */
const onto = ref<string | null>(null);
/** What components do with a drop onto a document (`files.rows`): those in use, as they are now. */
const rowExtensions = () => ctx.contributions(ROWS).map((c) => c.value);
let opening: { folder: string; timer: ReturnType<typeof setTimeout> } | null = null;
/** How long a closed folder is held over before a drag opens it: long enough that one passed over on the way stays shut (0905). */
const OPEN_AFTER = 1000;
/**
 * The folders a drag opened, held over: shut again once it ends, but for those what it dropped went into (`droppedIn`,
 * '' the top level), as a writer who only passed through one did nothing with it (0905).
 */
const openedByDrag = new Set<string>();
let droppedIn: string | null = null;
let shutting = false;
function shutOpenedByDrag() {
  shutting = false;
  const kept = droppedIn;
  droppedIn = null;
  for (const folder of openedByDrag) if (kept === null || (kept !== folder && !kept.startsWith(`${folder}/`))) collapse(folder);
  openedByDrag.clear();
}
/**
 * Whether what is dragged may go into a folder: none of it into itself, nor (unless `here`) all of it in that folder
 * already; and not a folder into a whole one (0149: a set), which is of documents.
 */
const canDrop = (from: readonly string[], folder: string, here = false) =>
  from.length > 0
  && !from.some((f) => f === folder || folder.startsWith(`${f}/`) || (isWhole(folder) && folderAt(f)))
  && (here || from.some((f) => folderOf(f) !== folder));
/** A row's indent, per level (TreeRow's): where a line starts, and how far left a row is dragged to come out of its folder. */
const INDENT = 14;
/** Whether a row is the last in its folder. */
const lastIn = (path: string) => folderAt(folderOf(path))?.children.at(-1)?.name === nameOf(path);

/** Where a drop would land: in a folder, beside a row (or at the folder's end), onto a document for a component to take, or nowhere. */
type Landing = { folder: string; beside: { path: string; side: 'before' | 'after' } | null; onto?: string };
/**
 * Where a drop would land on a row, or the space below the rows: on what is dragged itself, or a row in it, nowhere
 * (it stays where it is). Another row that would not take it passes it to the folders it is in, the innermost that
 * would take it, at its end: as each open folder's rows were drawn inside it, a target of its own, before the rows
 * were one list (0512).
 */
function landing(from: readonly string[], at: DropAt, where: DropPlace, pointerY: number, el: Element): Landing | null {
  const on = landingOn(from, at, where, pointerY, el);
  const row = at.row;
  if (on || !row || from.some((f) => row.path === f || row.path.startsWith(`${f}/`))) return on;
  for (let folder = folderOf(row.path); ; folder = folderOf(folder)) {
    if (canDrop(from, folder)) return { folder, beside: null };
    if (!folder) return null;
  }
}
function landingOn(from: readonly string[], at: DropAt, where: DropPlace, pointerY: number, el: Element): Landing | null {
  const { folder, row } = at;
  if (!row) {
    // The space below the rows (0780): after the last of them (afterLastRow), not at the top as a folder's row takes it.
    const after = afterLastRow(namesIn(folder), folder, from, !!nav.order(folder));
    if (after && canDrop(from, folder, true)) return { folder, beside: { path: after, side: 'after' } };
    return canDrop(from, folder) ? { folder, beside: null } : null;
  }
  // Nowhere in what is dragged.
  if (from.some((f) => row.path.startsWith(`${f}/`))) return null;
  // The tree-item hitbox (`hitboxOf`): a quarter at the top above the row, a quarter at the bottom below it, the middle
  // into it; an open folder's below it into it too (its first row is below it); the last row in a folder, dragged left
  // of its indent in its lower half, out of the folder, after it (or after the folder that holds it, further left).
  const hit = where.instruction;
  let side: 'before' | 'after';
  switch (hit?.type) {
    case 'reorder-above': side = 'before'; break;
    case 'reparent': {
      // Out as far left as dragged, through folders it is last in: after the folder at that level.
      const parts = row.path.split('/');
      let level = row.depth;
      while (level > hit.desiredLevel && lastIn(parts.slice(0, level + 1).join('/'))) level--;
      if (level === row.depth) {
        side = 'after';
        break;
      }
      const after = parts.slice(0, level + 1).join('/');
      const into = folderOf(after);
      return !from.includes(after) && canDrop(from, into, true) ? { folder: into, beside: { path: after, side: 'after' } } : null;
    }
    case 'make-child':
      if (row.folder) return canDrop(from, row.path) ? { folder: row.path, beside: null } : null;
      // A document's middle: onto it, where a component takes such a drop (0146), of one alone; else above or below it, by halves.
      if (from.length === 1 && row.path !== from[0] && rowExtensions().some((x) => x.canDrop?.(from[0]!, row.path) === true)) return { folder: folderOf(row.path), beside: null, onto: row.path };
      {
        const box = el.getBoundingClientRect();
        side = pointerY < box.top + box.height / 2 ? 'before' : 'after';
      }
      break;
    case 'reorder-below':
    default:
      side = 'after';
  }
  if (from.includes(row.path)) return null;
  const into = folderOf(row.path);
  return canDrop(from, into, true) ? { folder: into, beside: { path: row.path, side } } : null;
}

/** How a row lies, for its tree-item hitbox: an open folder's, the last in its folder's, or any other. */
function hitboxOf(at: DropAt): DragHitbox {
  const row = at.row!;
  const mode = row.folder && !shut(row.path) ? 'expanded' : row.depth > 0 && lastIn(row.path) ? 'last-in-group' : 'standard';
  return { tree: { indent: INDENT, level: row.depth, mode } };
}
/** The folder files from the computer go into, dropped on a row or a folder's space: a folder's own, a file's folder. */
const outsideFolder = (at: DropAt) => (at.row ? (at.row.folder ? at.row.path : folderOf(at.row.path)) : at.folder);
/**
 * The row (or folder's space) the drag is over now, the innermost of the tree's taking it, as `ctx.drag` said: where on
 * it, so that where it would land is worked out again as the pointer moves within it (a document's halves, which its
 * hitbox does not tell apart).
 */
let current: { el: HTMLElement; get: () => DropAt; where: DropPlace } | null = null;

/**
 * A row (or a folder's space) as the drag sees it: dragged (`drag`), where a drop on it would land, and the computer's
 * files taken into its folder (0209).
 */
function attachRow(el: HTMLElement, get: () => DropAt): () => void {
  const at = (d: Dragged, where: DropPlace) => landing(carried(d), get(), where, d.y, el);
  const stops = [
    ctx.drag.target(el, {
      ...(get().row ? { hitbox: () => hitboxOf(get()) } : {}),
      // What does something with files (a keyword, 1131) is given the row's own, or all those chosen with it: a folder's, its text.
      files: () => {
        const { row } = get();
        if (!row) return [];
        const key = keyOf(row.path, row.folder);
        return chosenIn(tree.value, chosen.value.has(key) ? [...chosen.value] : [key]).flatMap((c) => (c.folder ? c.folder.text?.path ?? [] : c.file.path));
      },
      outside: true,
      // A row takes any file, and one that may not go there lands nowhere (1118): refused, the list below would take it, to the top level's end.
      accepts: (d, where) => d.outside || (get().row ? carried(d).length > 0 : !!at(d, where)),
      over: (where, d) => {
        if (where && d) {
          current = { el, get, where };
          if (d.outside) {
            onto.value = null;
            beside.value = null;
            over.value = outsideFolder(get());
          } else shown(at(d, where));
        } else if (current?.el === el) {
          current = null;
          shown(null);
        }
      },
      drop: (d, where) => {
        current = null;
        if (d.outside) {
          droppedIn = outsideFolder(get());
          droppedOutside(droppedIn, d.items);
          return;
        }
        const landed = at(d, where);
        droppedIn = landed?.folder ?? null;
        dragEnd();
        if (landed) dropped(carried(d), landed);
      },
    }),
  ];
  if (get().drag) stops.push(ctx.drag.item(el, { file: () => get().drag ?? null, together: () => goingWith(keyOf(get().drag!, !!get().row?.folder)) }));
  return () => stops.forEach((stop) => stop());
}

function stopOpening() {
  if (opening) clearTimeout(opening.timer);
  opening = null;
}

function dragEnd() {
  dragging.value = [];
  over.value = null;
  beside.value = null;
  onto.value = null;
  stopOpening();
  // After the drop, whichever of the two (the drop, the drag's end) is told first.
  if (!openedByDrag.size) droppedIn = null;
  else if (!shutting) {
    shutting = true;
    setTimeout(shutOpenedByDrag);
  }
}

/** Where the drag is now: shown (a line, a folder, a document), and a closed folder held over opened after a moment. */
function shown(at: Landing | null) {
  const same = (a: Landing['beside'], b: Landing['beside']) => a?.path === b?.path && a?.side === b?.side;
  onto.value = at?.onto ?? null;
  over.value = !at || at.beside || at.onto ? null : at.folder;
  if (!same(beside.value, at?.beside ?? null)) beside.value = at?.beside ?? null;
  if (!at || at.onto) return;
  const folder = at.folder;
  // Hovering a closed folder opens it after a moment.
  // Once it has opened, it may open again (closed and hovered in another drag).
  if (!at.beside && folder && collapsed.value.has(folder) && !isWhole(folder) && opening?.folder !== folder) {
    stopOpening();
    opening = {
      folder,
      timer: setTimeout(() => {
        opening = null;
        expand(folder);
        openedByDrag.add(folder);
      }, OPEN_AFTER),
    };
  }
}

/** A drop, where it landed: onto a document (a component's), else placed in its folder or moved there. */
function dropped(from: readonly string[], at: Landing) {
  // Set down in its place: a moment a person may feel (0369, step 4: haptics).
  ctx.moment('dropped');
  if (at.onto) {
    void dropOnto(from[0]!, at.onto);
    return;
  }
  const folder = at.folder;
  if (folder) expand(folder);
  // Into a folder some of them are in already, those stay where they are.
  const going = at.beside ? from : from.filter((f) => folderOf(f) !== folder);
  const names = going.map(nameOf);
  if (lastFocused.value && going.includes(lastFocused.value)) lastFocused.value = `${folder ? `${folder}/` : ''}${nameOf(lastFocused.value)}`;
  glideFrom(going, folder);
  const rest = namesIn(folder).filter((n) => !names.includes(n));
  if (at.beside) {
    // Before a row, or before the one after it (none: at the end).
    const by = nameOf(at.beside.path);
    const before = at.beside.side === 'before' ? by : rest[rest.indexOf(by) + 1] ?? null;
    void nav.place(going[0]!, folder, placeName(rest, names, before), going);
  } else if (nav.order(folder)) {
    // Onto an arranged folder: at its top, as anything new there is (0306).
    void nav.place(going[0]!, folder, placeName(rest, names, rest[0] ?? null), going);
  } else nav.move(going[0]!, folder, going);
}

const scroller = useTemplateRef<HTMLElement>('scroller');
let stopDrag = () => {};
onMounted(() => {
  const stops = [
    // A drag of a file: the row it is shown on faded; where it would land worked out again as the pointer moves.
    ctx.drag.onDrag(({ phase, dragged }) => {
      if (phase === 'start') dragging.value = carried(dragged);
      else if (phase === 'move') {
        if (current && !dragged.outside) shown(landing(carried(dragged), current.get(), current.where, dragged.y, current.el));
      } else {
        current = null;
        dragEnd();
      }
    }),
    // Dragged near the tree's top or bottom edge: it scrolls.
    ctx.drag.scroll(scroller.value!),
    // The space below the files: the top level.
    attachRow(scroller.value!, () => ({ folder: '' })),
  ];
  stopDrag = () => stops.forEach((stop) => stop());
});

/**
 * Files from the computer (0209), dropped into a folder (a folder's row, a file's folder; else the top): the images
 * among them asked about, the others added as they are, by the app (0297); a folder's files with it (0301), and its
 * empty folders, a folder dropped empty too.
 */
function droppedOutside(folder: string, items: readonly DroppedItem[]) {
  over.value = null;
  if (!items.length) return;
  ctx.moment('dropped');
  if (folder) expand(folder);
  void droppedTree(items).then(({ files: found, emptyFolders }) => {
    // Onto a whole folder (0149: a set), a dropped folder goes beside it, not into it, where nothing would show it.
    const whole = isWhole(folder);
    const loose = whole ? found.filter((f) => !f.path) : found;
    const folders = found.filter((f) => !loose.includes(f));
    const emptyHere = whole ? [] : emptyFolders;
    const emptyBeside = whole ? emptyFolders : [];
    if (loose.length || emptyHere.length) void nav.addFiles(folder, loose.map((f) => f.file), loose.map((f) => f.path), emptyHere);
    if (folders.length || emptyBeside.length) void nav.addFiles(folderOf(folder), folders.map((f) => f.file), folders.map((f) => f.path), emptyBeside);
  });
}
/**
 * Files and folders of the computer pasted on the tree (0481), copied in the Finder or File Explorer: taken as a drop
 * there is, into a folder's row; on a file's row, its folder; below the rows, the top. A paste of text is not the tree's.
 * Heard from the whole page, as a copy is (below): Firefox says a paste where no text is typed at the page, or where text was last chosen,
 * not at the row, which has the focus.
 */
function pasted(e: ClipboardEvent) {
  const on = (at: unknown): at is Element => at instanceof Element && !!scroller.value?.contains(at);
  const at = on(e.target) ? e.target : document.activeElement;
  if (e.defaultPrevented || !e.clipboardData || !on(at) || at.closest('input, textarea')) return;
  // Taken now: a pasted item says whether it is a folder only while the paste goes on, as a dropped one does.
  const items = droppedItems(e.clipboardData.items);
  const copied = e.clipboardData.getData(COPIED);
  if (!items.length && !copied) return;
  e.preventDefault();
  const row = rowOf(at);
  const path = row?.dataset.path;
  const folder = path === undefined ? '' : isDir(row!) ? path : folderOf(path);
  if (copied) pasteCopied(copied, folder);
  else droppedOutside(folder, items);
}

/** What a copy of rows is on the clipboard (1111): the workspace, and their paths, a folder's ending in `/`. */
const COPIED = 'application/x-kuraa-files';
const rowOf = (at: unknown) => (at instanceof Element ? at.closest<HTMLElement>('[role="treeitem"][data-path]') : null);
const isDir = (row: HTMLElement) => row.classList.contains('files-tree-dir');
/**
 * ⌘C on a row, not on text chosen in it or in its field: the row, or all those chosen with it (0150). Heard from the
 * whole page, as a browser says a copy of no text at the row, or at the page. `beforecopy`, asked first where nothing
 * is chosen (WebKit, Chrome): said yes to, or no copy is made.
 */
function copying(e: ClipboardEvent) {
  const row = rowOf(document.activeElement);
  if (e.defaultPrevented || !nav.copyInto || !row || row !== document.activeElement || !scroller.value?.contains(row)) return;
  if (!(getSelection()?.isCollapsed ?? true)) return;
  e.preventDefault();
  if (e.type !== 'copy' || !e.clipboardData) return;
  const key = keyOf(row.dataset.path!, isDir(row));
  const paths = chosen.value.has(key) ? [...chosen.value] : [key];
  e.clipboardData.setData(COPIED, JSON.stringify({ workspace: nav.workspaceId(), paths }));
  // In text, their names.
  const called = (f: NavigationFile | undefined, p: string) => f?.title || f?.called || p.replace(/\/$/, '').split('/').pop()!;
  e.clipboardData.setData('text/plain', paths.map((p) => called(files.value.find((f) => f.path === p), p)).join('\n'));
}
onMounted(() => {
  for (const type of ['beforecopy', 'copy']) document.addEventListener(type, copying as EventListener);
  document.addEventListener('paste', pasted);
});
onBeforeUnmount(() => {
  for (const type of ['beforecopy', 'copy']) document.removeEventListener(type, copying as EventListener);
  document.removeEventListener('paste', pasted);
});
/** Rows copied, pasted in a folder ('' the top); on the folder copied itself, or a whole folder (0149), beside it. */
function pasteCopied(data: string, folder: string) {
  let was: { workspace?: string; paths: string[] };
  try {
    was = JSON.parse(data) as typeof was;
  } catch {
    return;
  }
  if (was.workspace !== nav.workspaceId()) return ctx.notify(S.copiedElsewhere, 'warn');
  const beside = was.paths.includes(`${folder}/`) || (isWhole(folder) && was.paths.some((p) => p.endsWith('/')));
  void nav.copyInto?.(was.paths, beside ? folderOf(folder) : folder);
}
onBeforeUnmount(() => stopDrag());

/** A row dropped onto a document's: the first component that takes it (0146). */
async function dropOnto(from: string, target: string) {
  for (const x of rowExtensions()) {
    if (x.canDrop?.(from, target) !== true || !x.drop) continue;
    if ((await x.drop(from, target)) === true) return;
  }
}

/**
 * Alt+↑ or Alt+↓ on a row: up or down a place in its folder, which keeps that order from then on; those chosen with it
 * in that folder too (1118).
 */
function nudge(path: string, by: -1 | 1) {
  const folder = folderOf(path);
  const moving = (goingWith(path) ?? goingWith(`${path}/`) ?? [path]).map(bare).filter((p) => folderOf(p) === folder);
  const names = nudgeName(namesIn(folder), moving.map(nameOf), by);
  if (!names) return;
  glideFrom(moving, folder);
  void nav.place(path, folder, names).then(() => focusRow(path));
}

// Motion (0117): when you move a row (a drop, or Alt+↑/↓), the rows whose
// place changed glide there from where they were, the moved one too, across
// folders as well. Nothing moves otherwise, nor where motion is reduced. Only
// rows in sight are animated, and the tree is measured once before and once
// after the move.
const GLIDE: KeyframeAnimationOptions = { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
let glide: { tops: Map<string, number>; after: number; until: number } | null = null;
/** The rows in sight, by path: each its item, one line. */
function rowsInSight(): Map<string, { el: HTMLElement; top: number }> {
  const rows = new Map<string, { el: HTMLElement; top: number }>();
  const scroll = scroller.value;
  if (!scroll) return rows;
  const view = scroll.getBoundingClientRect();
  for (const li of scroll.querySelectorAll<HTMLElement>('li[data-path]')) {
    const box = li.getBoundingClientRect();
    if (box.bottom >= view.top && box.top <= view.bottom) rows.set(li.dataset.path!, { el: li, top: box.top });
  }
  return rows;
}
/** Before a move into a folder: where each row is, by the path it will have. */
function glideFrom(from: readonly string[], folder: string) {
  glide = null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const renamed = (p: string) => {
    const f = from.find((x) => p === x || p.startsWith(`${x}/`));
    return f === undefined ? p : `${folder ? `${folder}/` : ''}${nameOf(f)}${p.slice(f.length)}`;
  };
  const tops = new Map<string, number>();
  for (const [p, { top }] of rowsInSight()) tops.set(renamed(p), top);
  glide = { tops, after: changes.value, until: performance.now() + 1000 };
}
// Once the core has said the tree changed (the move is shown at once) and it is drawn: each row from where it was.
onUpdated(() => {
  if (!glide || changes.value === glide.after) return;
  const { tops, until } = glide;
  glide = null;
  if (performance.now() > until) return;
  for (const [p, { el, top }] of rowsInSight()) {
    const was = tops.get(p);
    if (was !== undefined && Math.abs(was - top) >= 1) el.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], GLIDE);
  }
});

// The right-click menu (also Shift+F10 or the menu key on a row): the core's,
// for a file, a folder (its path ending in /) or the top level ('').
const menuPath = (path: string, kind: 'file' | 'folder' | 'top') => (kind === 'folder' ? `${path}/` : kind === 'top' ? '' : path);

function contextMenu(e: MouseEvent, path: string, kind: 'file' | 'folder' | 'top') {
  e.preventDefault();
  e.stopPropagation();
  // From the keyboard (the menu key), there is no pointer: open it by the row.
  let { clientX: x, clientY: y } = e;
  if (!x && !y) {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    x = box.left + 24;
    y = box.bottom;
  }
  nav.fileMenu(menuPath(path, kind), { x, y });
}

/** The menu for a row, from the keyboard (Shift+F10): by the row. */
function menuFor(el: HTMLElement, path: string, kind: 'file' | 'folder' | 'top') {
  const row = (el.querySelector('.files-tree-row') as HTMLElement | null) ?? el;
  const box = row.getBoundingClientRect();
  nav.fileMenu(menuPath(path, kind), { x: box.left + 24, y: box.bottom });
}

// The keyboard: one row in the Tab order (the one last focused, else the open
// file, else the first); the arrows, Home and End, → and ← and type-ahead
// reka-ui's tree's (0512); the rest from treeKey.
const items = computed(() => visibleItems(tree.value, collapsed.value, isWhole));
/**
 * A whole folder is kept as one closed too (1122): what says it is whole (a component, asking its host) is known a moment
 * after the tree is drawn, and until then it was drawn as a folder that is open, all its documents in the sidebar.
 */
watch(() => items.value.filter((i) => i.whole && !collapsed.value.has(i.path)).map((i) => i.path), (open) => {
  if (open.length) collapsed.value = new Set([...collapsed.value, ...open]);
});
/** The rows as reka-ui's tree is given them, and the folders open, by key: it draws those shown, one list. */
const rows = computed(() => rowsOf(tree.value, isWhole));
const openKeys = computed(() => openFolders(tree.value, collapsed.value));
/**
 * The rows chosen (0150), told to reka-ui's tree by key alone (`getKey`), so that each says whether it is chosen
 * (`aria-selected`); it never chooses one itself, its selecting cancelled (`select`).
 */
const chosenRows = computed(() => [...chosen.value].map((key) => ({ key }) as Row));
const rowKey = (r: Row) => r.key;
/** Each row's marks, asked of the features once for all the rows drawn (0136), by key (a folder's ending in `/`). */
const NO_MARKS: FileMark[] = [];
const marks = computed(() => {
  void changes.value;
  return new Map(items.value.map((i) => [keyOf(i.path, i.folder), nav.marks(keyOf(i.path, i.folder))]));
});
/** A folder that is a section (0685: marked `section`): a heading, what is in it listed at its indent. Asked of a row's folders, drawn above it. */
const isSection = (folder: string) => !!marks.value.get(`${folder}/`)?.some((m) => m.section);
/** The rows just after a section ends, given room above them. */
const afterSection = computed(() => afterSections(items.value, isSection));

/**
 * The list reka-ui's tree draws its rows in (its root, `as-child`), with all reka-ui gives it but two things. Its
 * type-ahead hears only a letter, a digit or a sign typed alone, as a name is typed: it hears every key otherwise, and
 * a Shift (an uppercase letter's), an arrow or a ⌘-key just before made a search that found no row for a second. And
 * it is not in the Tab order itself: Tab lands on a row, the one `tabStop` says, as it did.
 */
const typed = (e: KeyboardEvent) => !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ' && [...e.key].length === 1;
type Heard = ((e: KeyboardEvent) => void) | Heard[] | undefined;
const TreeList: FunctionalComponent = (_, { attrs, slots }) => {
  const heard = attrs.onKeydown as Heard;
  const call = (fn: Heard, e: KeyboardEvent): void => (Array.isArray(fn) ? fn.forEach((f) => call(f, e)) : fn?.(e));
  return h('ul', { ...attrs, tabindex: undefined, onKeydown: (e: KeyboardEvent) => typed(e) && call(heard, e) }, slots.default?.());
};
TreeList.inheritAttrs = false;
const lastFocused = ref<string | null>(null);
const tabStop = computed<string | null>({
  get: () => {
    const shown = (p: string | null) => !!p && items.value.some((x) => x.path === p);
    if (shown(lastFocused.value)) return lastFocused.value;
    if (shown(selected.value)) return selected.value;
    // The open document in a whole folder: that folder's row.
    const whole = wholeFolderOf(selected.value);
    if (shown(whole)) return whole;
    return items.value[0]?.path ?? null;
  },
  set: (p) => {
    lastFocused.value = p;
  },
});
const rowEl = (path: string) => scroller.value?.querySelector<HTMLElement>(`[role="treeitem"][data-path="${CSS.escape(path)}"]`) ?? null;
async function focusRow(path: string) {
  tabStop.value = path;
  await nextTick();
  const el = rowEl(path);
  el?.focus();
  el?.scrollIntoView({ block: 'nearest' });
}

// The space below the rows takes the focus while there are none (a new document there): given the focus as the tree
// was still loading (⇧⌘E as the view is shown), it hands it to the row in the Tab order once there are rows.
const space = useTemplateRef<HTMLElement>('space');
watch(() => items.value.length > 0, (has) => {
  if (has && space.value && document.activeElement === space.value && tabStop.value) void focusRow(tabStop.value);
});

/** A key on a row: before reka-ui's tree hears it, which goes on to the arrows and the rest only where this took none. */
function onRowKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement;
  // Keys on a row itself, not on its buttons.
  if (el !== e.currentTarget || e.ctrlKey || (e.metaKey && e.key !== 'Backspace')) return;
  const key = e.key === 'Backspace' && e.metaKey ? 'Delete' : e.key;
  const path = el.dataset.path!;
  // Shift+↑ and Shift+↓: the range goes on to the row above or below (0150).
  if (e.shiftKey && !e.altKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
    const rows = items.value;
    const at = rows.findIndex((x) => x.path === path);
    const to = rows[at + (key === 'ArrowUp' ? -1 : 1)];
    e.preventDefault();
    e.stopPropagation();
    if (!to) return;
    if (!anchor) anchor = keyOf(path, rows[at]!.folder);
    chooseRow(keyOf(to.path, to.folder), 'range');
    void focusRow(to.path);
    return;
  }
  // A section's heading (0685) folds, as a click on it does, whatever text it has.
  const shown = isSection(path) ? items.value.map(({ text: _, ...x }) => x) : items.value;
  const action = treeKey(shown, path, key, e.shiftKey, e.altKey);
  if (!action) return;
  e.preventDefault();
  e.stopPropagation();
  const folder = items.value.find((x) => x.path === action.path)?.folder ?? false;
  switch (action.kind) {
    case 'expand': expand(action.path); break;
    case 'collapse': collapse(action.path); break;
    case 'show': nav.showFolder(action.path); break;
    case 'open': {
      const file = files.value.find((f) => f.path === action.path);
      // A kind Kuraa does not open too: its pane offers to open it in its own app (0301).
      if (file && !file.cannotOpen) nav.open(action.path);
      break;
    }
    case 'rename': nav.rename(folder ? `${action.path}/` : action.path); break;
    case 'delete': nav.remove(folder ? `${action.path}/` : action.path); break;
    case 'menu': menuFor(el, action.path, folder ? 'folder' : 'file'); break;
    case 'up': nudge(action.path, -1); break;
    case 'down': nudge(action.path, 1); break;
  }
}
/**
 * reka-ui's tree selecting a row: never. A click is the row's own (it opens, or chooses, `click`), as are Enter and
 * Space (`onRowKey`); its rows are chosen as file lists choose them (0150), which reka-ui's do not.
 */
const onSelect = (e: RowEvent) => e.preventDefault();
/**
 * reka-ui's tree opening or closing a folder: its → and ← do so in the tree's folds (with ⌘, Ctrl or Alt, nothing, as
 * before); a click on a folder's row shows it (`click`), and its icon opens and closes it.
 */
function onToggle(e: RowEvent, folder: string) {
  e.preventDefault();
  const by = e.detail.originalEvent;
  if (by instanceof KeyboardEvent && !by.metaKey && !by.ctrlKey && !by.altKey) toggle(folder);
}

// Named in its row (0310): a file's row double-clicked takes what is typed as its name (a document's title), Enter or
// leaving the field to keep it, Escape to let it go. Enter on a name that cannot be (none, one taken) keeps the field
// open, the core having said why; leaving it lets it go.
const naming = ref<string | null>(null);
function startNaming(path: string) {
  if (!files.value.some((f) => f.path === path)) return;
  chosen.value = new Set();
  focusWhenShown = null;
  naming.value = path;
}
/** A row to give the focus to once the tree draws it (a file just named, under its new path). */
let focusWhenShown: string | null = null;
/** A name being kept: the field left meanwhile (its row gone under its old path) keeps it once, not twice. */
let ending = false;
async function endNaming(path: string, typed: string | null, done: 'enter' | 'leave'): Promise<boolean> {
  if (naming.value !== path || ending) return true;
  ending = true;
  let now: string | null;
  try {
    now = typed === null ? path : await nav.renameInPlace(path, typed);
  } finally {
    ending = false;
  }
  if (now === null && done === 'enter') return false;
  if (naming.value !== path) return true;
  naming.value = null;
  // From the keyboard, the keys go on in the tree, on the row as it is named now.
  if (done === 'enter' || typed === null) {
    const to = now ?? path;
    if (lastFocused.value === path) lastFocused.value = to;
    if (rowEl(to)) void focusRow(to);
    else focusWhenShown = to;
  }
  return true;
}
watch(changes, async () => {
  const path = focusWhenShown;
  if (!path) return;
  await nextTick();
  if (rowEl(path)) {
    focusWhenShown = null;
    void focusRow(path);
  }
});

/** The space below the files: right-click (or, with no files, Shift+F10) for a new file or folder at the top level. */
function onSpaceKey(e: KeyboardEvent) {
  if ((e.key === 'F10' && e.shiftKey) || e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    menuFor(e.currentTarget as HTMLElement, '', 'top');
  }
}

provide(TREE, {
  selected,
  collapsed,
  tabStop,
  focused: (path) => {
    tabStop.value = path;
  },
  key: onRowKey,
  select: onSelect,
  toggle: onToggle,
  dragging,
  over,
  // From the indent the row it is beside is drawn at: less by the sections it is in (0685).
  line: computed(() => {
    const l = lineOf(items.value, beside.value);
    return l && beside.value ? { ...l, level: l.level - sectionsAbove(beside.value.path, isSection) } : l;
  }),
  onto,
  rowNow,
  marksOf: (key) => marks.value.get(key) ?? NO_MARKS,
  wholeFolderOf,
  sectionsAbove: (path) => sectionsAbove(path, isSection),
  folderIconOf: (path) => (void changes.value, ctx.files.folderIcon(path)),
  afterSection: (path) => afterSection.value.has(path),
  open: (path, how) => nav.open(path, { in: how }),
  chosen,
  click,
  showConflicts: (path) => nav.openConflicts(path),
  prefetch: (path, now) => nav.prefetch(path, now),
  fold: toggle,
  openFolder: (folder, how) => {
    if (!nav.showFolder(folder, undefined, { in: how })) toggle(folder);
  },
  shownFolder,
  iconFor: (f) => nav.icon(f),
  folderMarks: computed(() => new Map(folders.value.map((m) => [m.path.replace(/\/$/, ''), m]))),
  contextMenu,
  attachRow,
  naming,
  startNaming,
  endNaming,
});

// The open document's folders opened, but not the first time the tree is shown on the page: the app opened again keeps
// them as they were left (0128), the folds read just now.
if (!firstShown()) revealFolderOf(selected.value);
</script>

<template>
  <div
    ref="scroller"
    :class="['files-tree-scroll', { 'files-drop-target': over === '' }]"
    @contextmenu="contextMenu($event, '', 'top')"
  >
    <!-- reka-ui's tree (0512): the rows of the folders open, one list, each at its level; the folds and the rows chosen
         are the tree's own, told to it (`expanded`, `model-value`). -->
    <TreeRoot v-slot="{ flattenItems }" :items="rows" :get-key="rowKey" :expanded="openKeys" :model-value="chosenRows" multiple as-child>
      <TreeList class="files-tree" :aria-label="workspaceName">
        <TreeRow v-for="item in flattenItems" :key="item._id" :item="item" />
      </TreeList>
    </TreeRoot>
    <p v-if="coming && !files.length" class="files-coming" role="status" data-testid="files-coming">{{ S.coming }}</p>
    <!-- Right-click here for a new file or folder at the top level. -->
    <div
      ref="space"
      class="files-tree-space"
      data-testid="tree-space"
      :tabindex="items.length ? -1 : 0"
      :role="items.length ? undefined : 'button'"
      :aria-label="items.length ? undefined : S.space"
      @keydown="onSpaceKey"
      @click="nav.blank()"
      @contextmenu="contextMenu($event, '', 'top')"
    />
  </div>
</template>
