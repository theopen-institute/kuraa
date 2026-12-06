<script setup lang="ts">
// The file tree (0087): the workspace's folders and files, documents by title.
// A navigation view: what is done to a file (making, renaming, deleting,
// moving, its menu) is the core's, asked through the context; this shows them,
// folds folders, and is a tree for the keyboard too: one row in the Tab order,
// arrows to move and open folders, Enter to open, F2 to rename, Delete to
// delete, Shift+F10 for the menu (tree.ts, treeKey). Drag a file or folder onto
// a folder (or the space below the files) to move it there; onto a document,
// it is the components' that take it (`files.rows`, 0146). A folder with text
// of its own (0147) is one row: its text's title, opening its text. Rows are
// chosen together (0150, 0192): ⇧⌘-click (Shift+Ctrl-click elsewhere) one at a
// time, Shift-click a range, Shift+↑/↓ from the keyboard; two or more are shown
// together in the main area (`showFiles`), as one text. A click opens a row in
// place of what is shown, ⌘-click in a tab of its own, ⌥-click beside (0192).
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, provide, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { dropTargetForExternal } from '@atlaskit/pragmatic-drag-and-drop/adapter/drop-target-for-external';
import { containsFiles } from '@atlaskit/pragmatic-drag-and-drop/utils/contains-files';
import type { Input } from '@atlaskit/pragmatic-drag-and-drop/types';
import { autoScrollForElements } from '@atlaskit/pragmatic-drag-and-drop-auto-scroll/element';
import { attachInstruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item/attach-instruction';
import { extractInstruction } from '@atlaskit/pragmatic-drag-and-drop-hitbox/tree-item/extract-instruction';
import { droppedFiles, droppedItems, openIn, type OpenIn, type PageContext, type ViewNavigation } from '@kuraa-writer/feature-kit/client';
import { buildTree, nudgeName, placeName } from '@kuraa-writer/feature-kit/workspace';
import { choose, DRAGGED, folderOf, ROWS, TREE, treeKey, visibleItems, type ChooseMode, type DropAt, type Folder } from './tree.js';
import { S } from './strings.js';
import { firstShown, foldsIn, foldsToKeep, readFolds, saveFolds } from './folds.js';
import TreeFolder from './TreeFolder.vue';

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
/** Told of a change: what is asked of the core as it is drawn (orders, marks) is asked again. */
const changes = ref(0);
const stopChange = nav.onChange(() => {
  changes.value++;
  files.value = nav.files();
  folders.value = nav.folders();
  shownFolder.value = nav.shownFolder();
  workspaceName.value = nav.workspaceName();
  if (nav.workspaceId() !== workspaceId.value) {
    // Another workspace: what this one's folds were waiting to keep, kept first.
    saveNow();
    workspaceId.value = nav.workspaceId();
    collapsed.value = loaded = readFolds(ctx.you, workspaceId.value, nav.workspaceName());
  }
  if (nav.selected() !== selected.value) {
    selected.value = nav.selected();
    revealFolderOf(selected.value);
  }
  // No longer shown together (a document opened, a folder shown): none chosen.
  if (chosen.value.size && !nav.shownFiles()) chosen.value = new Set();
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
  const next = choose(allRows(), [...chosen.value], anchor, key, mode, openRow());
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
  return buildTree(files.value, (folder) => nav.order(folder), (folder, names) => ctx.files.folderText(folder, names));
});
/** A folder of the tree, by its path ('' the top). */
function folderAt(path: string): Folder | null {
  let dir: Folder | undefined = tree.value;
  for (const part of path ? path.split('/') : []) dir = dir?.folders.get(part);
  return dir ?? null;
}
/** The names in a folder, in the order shown. */
const namesIn = (folder: string) => folderAt(folder)?.children.map((c) => c.name) ?? [];
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
// Folders closed, as they were left in this workspace on any device of yours (folds.ts): kept with your settings a
// moment after they change (a burst of folding one change), and changed here as they change on another device.
// What was just read is not written back, so a workspace's folds are not let go of against another workspace's tree
// while its files are on their way.
let loaded = readFolds(ctx.you, workspaceId.value, nav.workspaceName());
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
  waiting = { id: workspaceId.value, kept: foldsToKeep(c, tree.value), timer: setTimeout(saveNow, SAVE_AFTER) };
});
// Changed on another device of yours (or your settings first come from the host): its folds here, unless a change made
// here is waiting to be kept, which is the later.
const stopYou = ctx.you.onChanged((settings) => {
  if (waiting) return;
  const now = foldsIn(settings, workspaceId.value) ?? (workspaceId.value === undefined ? null : readFolds(ctx.you, workspaceId.value, nav.workspaceName()));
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
// The drag itself is Pragmatic drag and drop's (0161): what is dragged is kept in
// the page (`{ kind: DRAGGED, path }`), never in the drag's data, so a drag from
// another window is not one of ours; where a row would land is its tree-item
// hitbox's, and the rows are attached as they are drawn (TreeFolder's `v-drag`).
const dragging = ref<string | null>(null);
const over = ref<string | null>(null);
const beside = ref<{ path: string; side: 'before' | 'after' } | null>(null);
/** A document's row it would be dropped onto, for a component to take (0146). */
const onto = ref<string | null>(null);
/** What components do with a drop onto a document (`files.rows`): those in use, as they are now. */
const rowExtensions = () => ctx.contributions(ROWS).map((c) => c.value);
let opening: { folder: string; timer: ReturnType<typeof setTimeout> } | null = null;
/**
 * Whether what is dragged may go into a folder: not into itself, nor (unless `here`) the folder it is in; and not a
 * folder into a whole one (0149: a set), where nothing shows a folder (its list has documents only).
 */
const canDrop = (from: string | null, folder: string, here = false) =>
  !!from && from !== folder && !folder.startsWith(`${from}/`) && (here || folderOf(from) !== folder) && !(isWhole(folder) && folderAt(from));
/** The path a drag of the tree's carries, if it is one. */
const draggedPath = (data: Record<string | symbol, unknown>) => (data.kind === DRAGGED && typeof data.path === 'string' ? data.path : null);
/** A row's indent, per level (TreeFolder's): where a line starts, and how far left a row is dragged to come out of its folder. */
const INDENT = 14;
/** Whether a row is the last in its folder. */
const lastIn = (path: string) => folderAt(folderOf(path))?.children.at(-1)?.name === nameOf(path);

/** Where a drop would land: in a folder, beside a row (or at the folder's end), onto a document for a component to take, or nowhere. */
type Landing = { folder: string; beside: { path: string; side: 'before' | 'after' } | null; onto?: string };
function landing(from: string | null, at: DropAt, input: Input, el: Element): Landing | null {
  const { folder, row } = at;
  if (!row) return canDrop(from, folder) ? { folder, beside: null } : null;
  // Nowhere in what is dragged.
  if (from && row.path.startsWith(`${from}/`)) return null;
  // The tree-item hitbox: a quarter at the top above the row, a quarter at the bottom below it, the middle into it; an
  // open folder's below it into it too (its first row is below it); the last row in a folder, dragged left of its
  // indent in its lower half, out of the folder, after it (or after the folder that holds it, further left).
  const mode = row.folder && !shut(row.path) ? 'expanded' : row.depth > 0 && lastIn(row.path) ? 'last-in-group' : 'standard';
  const hit = extractInstruction(attachInstruction({}, { input, element: el, currentLevel: row.depth, indentPerLevel: INDENT, mode }));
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
      return after !== from && canDrop(from, into, true) ? { folder: into, beside: { path: after, side: 'after' } } : null;
    }
    case 'make-child':
      if (row.folder) return row.path !== from && canDrop(from, row.path) ? { folder: row.path, beside: null } : null;
      // A document's middle: onto it, where a component takes such a drop (0146); else above or below it, by halves.
      if (from && row.path !== from && rowExtensions().some((x) => x.canDrop?.(from, row.path) === true)) return { folder: folderOf(row.path), beside: null, onto: row.path };
      {
        const box = el.getBoundingClientRect();
        side = input.clientY < box.top + box.height / 2 ? 'before' : 'after';
      }
      break;
    case 'reorder-below':
    default:
      side = 'after';
  }
  if (row.path === from) return null;
  const into = folderOf(row.path);
  return canDrop(from, into, true) ? { folder: into, beside: { path: row.path, side } } : null;
}

/** A row (or a folder's space) as the drag sees it: dragged (`drag`), and where a drop on it would land. */
function attachRow(el: HTMLElement, get: () => DropAt): () => void {
  const at = (from: string | null, input: Input) => landing(from, get(), input, el);
  const parts = [
    dropTargetForElements({
      element: el,
      canDrop: ({ source, input }) => !!at(draggedPath(source.data), input),
      getData: ({ source, input }) => ({ landing: at(draggedPath(source.data), input) }),
    }),
  ];
  if (get().drag) parts.push(draggable({ element: el, getInitialData: () => ({ kind: DRAGGED, path: get().drag }) }));
  return combine(...parts);
}

function stopOpening() {
  if (opening) clearTimeout(opening.timer);
  opening = null;
}

function dragEnd() {
  dragging.value = null;
  over.value = null;
  beside.value = null;
  onto.value = null;
  stopOpening();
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
      }, 600),
    };
  }
}

/** A drop, where it landed: onto a document (a component's), else placed in its folder or moved there. */
function dropped(from: string, at: Landing) {
  // Set down in its place: a moment a person may feel (0369, step 4: haptics).
  ctx.moment('dropped');
  if (at.onto) {
    void dropOnto(from, at.onto);
    return;
  }
  const folder = at.folder;
  if (folder) expand(folder);
  const name = nameOf(from);
  if (lastFocused.value === from) lastFocused.value = `${folder ? `${folder}/` : ''}${name}`;
  glideFrom(from, folder);
  if (at.beside) {
    // Before a row, or before the one after it (none: at the end).
    const rest = namesIn(folder).filter((n) => n !== name);
    const by = nameOf(at.beside.path);
    const before = at.beside.side === 'before' ? by : rest[rest.indexOf(by) + 1] ?? null;
    void nav.place(from, folder, placeName(rest, name, before));
  } else if (nav.order(folder)) {
    // Onto an arranged folder: at its top, as anything new there is (0306).
    const rest = namesIn(folder).filter((n) => n !== name);
    void nav.place(from, folder, placeName(rest, name, rest[0] ?? null));
  } else nav.move(from, folder);
}

/** The innermost place the drag is over that is the tree's, and where it lands there. */
const landingOf = (targets: { data: Record<string | symbol, unknown> }[]) => (targets[0]?.data.landing as Landing | null | undefined) ?? null;
const scroller = useTemplateRef<HTMLElement>('scroller');
let stopDrag = () => {};
onMounted(() => {
  stopDrag = combine(
    monitorForElements({
      canMonitor: ({ source }) => draggedPath(source.data) !== null,
      onDragStart: ({ source }) => {
        dragging.value = draggedPath(source.data);
      },
      onDrag: ({ location }) => shown(landingOf(location.current.dropTargets)),
      onDropTargetChange: ({ location }) => shown(landingOf(location.current.dropTargets)),
      onDrop: ({ source, location }) => {
        const from = draggedPath(source.data);
        const at = landingOf(location.current.dropTargets);
        dragEnd();
        if (from && at) dropped(from, at);
      },
    }),
    // Dragged near the tree's top or bottom edge: it scrolls.
    autoScrollForElements({ element: scroller.value!, canScroll: ({ source }) => draggedPath(source.data) !== null }),
    attachRow(scroller.value!, () => ({ folder: '' })),
    // Files from the computer (0209): into the folder they are over (a file's, the one it is in; else the top), the
    // images among them asked about, the others added as they are, by the app (0297); a folder's files with it (0301).
    dropTargetForExternal({
      element: scroller.value!,
      canDrop: containsFiles,
      onDragEnter: ({ location }) => (over.value = externalFolder(location.current.input)),
      onDrag: ({ location }) => {
        const folder = externalFolder(location.current.input);
        if (over.value !== folder) over.value = folder;
      },
      onDragLeave: () => (over.value = null),
      onDrop: ({ source, location }) => {
        const folder = externalFolder(location.current.input);
        over.value = null;
        // Taken now, while the drop goes on: whether each is a folder is known only meanwhile.
        const items = droppedItems(source.items);
        if (!items.length) return;
        ctx.moment('dropped');
        if (folder) expand(folder);
        void droppedFiles(items).then((found) => {
          // Onto a whole folder (0149: a set), a dropped folder goes beside it, not into it, where nothing would show it.
          const loose = isWhole(folder) ? found.filter((f) => !f.path) : found;
          const folders = found.filter((f) => !loose.includes(f));
          if (loose.length) void nav.addFiles(folder, loose.map((f) => f.file), loose.map((f) => f.path));
          if (folders.length) void nav.addFiles(folderOf(folder), folders.map((f) => f.file), folders.map((f) => f.path));
        });
      },
    }),
  );
});

/** The folder a drag from outside is over: a folder's row, the folder a file's row is in, or the top (''). */
function externalFolder(input: Input): string {
  const row = document.elementFromPoint(input.clientX, input.clientY)?.closest<HTMLElement>('li[data-path]');
  if (!row || !scroller.value?.contains(row)) return '';
  const p = row.dataset.path ?? '';
  return row.classList.contains('tree-dir') ? p : folderOf(p);
}
onBeforeUnmount(() => stopDrag());

/** A row dropped onto a document's: the first component that takes it (0146). */
async function dropOnto(from: string, target: string) {
  for (const x of rowExtensions()) {
    if (x.canDrop?.(from, target) !== true || !x.drop) continue;
    if ((await x.drop(from, target)) === true) return;
  }
}

/** Alt+↑ or Alt+↓ on a row: up or down a place in its folder, which keeps that order from then on. */
function nudge(path: string, by: -1 | 1) {
  const folder = folderOf(path);
  const names = nudgeName(namesIn(folder), nameOf(path), by);
  if (!names) return;
  glideFrom(path, folder);
  void nav.place(path, folder, names).then(() => focusRow(path));
}

// Motion (0117): when you move a row (a drop, or Alt+↑/↓), the rows whose
// place changed glide there from where they were, the moved one too, across
// folders as well. Nothing moves otherwise, nor where motion is reduced. Only
// rows in sight are animated, and the tree is measured once before and once
// after the move.
const GLIDE: KeyframeAnimationOptions = { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
let glide: { tops: Map<string, number>; after: number; until: number } | null = null;
/** The rows in sight, by path: a file's row is its item; a folder's, its own line (what is in it, rows of their own). */
function rowsInSight(): Map<string, { el: HTMLElement; top: number }> {
  const rows = new Map<string, { el: HTMLElement; top: number }>();
  const scroll = list.value?.parentElement;
  if (!scroll) return rows;
  const view = scroll.getBoundingClientRect();
  for (const li of scroll.querySelectorAll<HTMLElement>('li[data-path]')) {
    const el = li.classList.contains('tree-dir') ? (li.firstElementChild as HTMLElement) : li;
    const box = el.getBoundingClientRect();
    if (box.bottom >= view.top && box.top <= view.bottom) rows.set(li.dataset.path!, { el, top: box.top });
  }
  return rows;
}
/** Before a move into a folder: where each row is, by the path it will have. */
function glideFrom(from: string, folder: string) {
  glide = null;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const to = `${folder ? `${folder}/` : ''}${nameOf(from)}`;
  const renamed = (p: string) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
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
  const row = (el.querySelector('.tree-row') as HTMLElement | null) ?? el;
  const box = row.getBoundingClientRect();
  nav.fileMenu(menuPath(path, kind), { x: box.left + 24, y: box.bottom });
}

// The keyboard: one row in the Tab order (the one last focused, else the open
// file, else the first), the arrows and the rest from treeKey.
const list = useTemplateRef<HTMLUListElement>('list');
const items = computed(() => visibleItems(tree.value, collapsed.value, isWhole));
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
const rowEl = (path: string) => list.value?.querySelector<HTMLElement>(`[role="treeitem"][data-path="${CSS.escape(path)}"]`) ?? null;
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

function onTreeKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement;
  // Keys on a row itself, not on its buttons.
  if (el.getAttribute('role') !== 'treeitem' || e.ctrlKey || (e.metaKey && e.key !== 'Backspace')) return;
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
  const action = treeKey(items.value, path, key, e.shiftKey, e.altKey);
  if (!action) return;
  e.preventDefault();
  e.stopPropagation();
  const folder = items.value.find((x) => x.path === action.path)?.folder ?? false;
  switch (action.kind) {
    case 'focus': void focusRow(action.path); break;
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
    case 'delete': if (!folder) nav.remove(action.path); break;
    case 'menu': menuFor(el, action.path, folder ? 'folder' : 'file'); break;
    case 'up': nudge(action.path, -1); break;
    case 'down': nudge(action.path, 1); break;
  }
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
  dragging,
  over,
  beside,
  onto,
  marksOf: (path) => {
    void changes.value;
    return nav.marks(path);
  },
  wholeFolderOf,
  select: (path, how) => nav.open(path, { in: how }),
  chosen,
  click,
  showConflicts: (path) => nav.openConflicts(path),
  prefetch: (path, now) => nav.prefetch(path, now),
  toggle,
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
    :class="['tree-scroll', { 'drop-target': over === '' }]"
    @contextmenu="contextMenu($event, '', 'top')"
  >
    <ul ref="list" class="tree" role="tree" :aria-label="workspaceName" @keydown="onTreeKey">
      <TreeFolder :folder="tree" :depth="0" />
    </ul>
    <!-- Right-click here for a new file or folder at the top level. -->
    <div
      ref="space"
      class="tree-space"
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

<style>
.tree-scroll { flex: 1; overflow: auto; min-height: 0; display: flex; flex-direction: column; }
.tree-space { flex: 1 0 48px; }
.tree, .tree ul { list-style: none; margin: 0; padding: 0; }
.tree li { position: relative; }
.tree-row {
  display: flex; width: 100%; gap: var(--sp-6); text-align: left; border: 0; border-radius: 0;
  padding: var(--sp-3) var(--sp-8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer;
}
.tree [role='treeitem'] { outline: none; }
.tree [role='treeitem']:focus-visible > .tree-row, .tree [role='treeitem']:focus-visible > .tree-dir-row { outline: 2px solid var(--accent); outline-offset: -2px; }
.tree-file > .tree-row:hover, .tree-dir-row:hover { background: color-mix(in srgb, var(--selected) 60%, transparent); }
.tree-icon { width: 12px; color: var(--muted); flex: none; }
/* A document's own icon (0413): an emoji, as wide as an icon, in its own colours. */
.tree-icon.doc-icon-text { width: 14px; margin-left: -1px; align-self: center; font-size: var(--fs-12); line-height: 1; text-align: center; font-family: var(--emoji-font, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif); }
.tree-file.selected .file-icon { color: var(--text); }
.tree-folder { color: var(--muted); }
.tree-file.selected > .tree-row { background: var(--selected); font-weight: 600; }
/* A folder with text of its own (0147): its text open, marked as the open file is; untitled, as a file is. */
.tree-dir.with-text.selected > .tree-dir-row { background: var(--selected); }
.tree-dir.with-text.selected > .tree-dir-row .tree-folder { color: var(--text); font-weight: 600; }
.tree-dir.with-text > .tree-dir-row .tree-folder { color: var(--text); }
.tree-dir.with-text.untitled > .tree-dir-row .tree-name { color: var(--muted); font-style: italic; }
/* Rows chosen together (0150): marked as the open file is, without its weight. */
.tree-file.chosen > .tree-row, .tree-dir.chosen > .tree-dir-row { background: var(--selected); }
.tree-file.chosen > .tree-row .tree-name, .tree-dir.chosen > .tree-dir-row .tree-name { color: var(--text); }
/* A folder that is one thing (0149: a document set): drawn as a document is, by its mark's icon, never opened;
   marked as the open file is while one of its documents is open. */
.tree-dir.whole > .tree-dir-row .tree-folder { color: var(--text); }
.tree-dir.whole.selected > .tree-dir-row { background: var(--selected); }
.tree-dir.whole.selected > .tree-dir-row .tree-folder { font-weight: 600; }
.tree-dir.whole .tree-fold:hover { background: none; }
/* A document's row a component would take a drop onto (0146). */
.tree-file.drop-onto > .tree-row { background: var(--accent-soft); box-shadow: inset 2px 0 0 var(--accent); }
/* The folder shown in the main area (0096): marked as the open file is; its icon opens and closes it. */
.tree-dir.shown > .tree-dir-row { background: var(--selected); }
.tree-dir.shown > .tree-dir-row .tree-folder { color: var(--text); font-weight: 600; }
.tree-fold { display: inline-flex; align-items: center; border-radius: var(--r-3); }
.tree-fold:hover { background: color-mix(in srgb, var(--text) 10%, transparent); }
.tree-file.untyped > .tree-row { color: var(--muted); }
.tree-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
/* A name typed in its row (0310): where the name was, as tall as the row. */
.tree-naming {
  flex: 1; min-width: 0; margin: -2px 0; padding: var(--sp-1) var(--sp-4); font: inherit; font-weight: normal; color: var(--text);
  background: var(--bg); border: 1px solid var(--accent); border-radius: var(--r-2); outline: none; cursor: text;
}
.tree-file.untitled .tree-name { color: var(--muted); font-style: italic; }
.tree-dir-row { position: relative; }
.tree-dir.drop-target > .tree-dir-row { background: var(--accent-soft); box-shadow: inset 2px 0 0 var(--accent); }
.tree-dir.drop-target > ul { background: color-mix(in srgb, var(--accent-soft) 45%, transparent); }
.tree-scroll.drop-target { background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel)); }
.tree .dragging { opacity: 0.45; }
/* Where a dragged row would land (0093): a line at the row's edge, from its indent. */
.tree li.drop-before::before, .tree li.drop-after::after {
  content: ''; position: absolute; left: var(--drop-indent, 8px); right: 4px; height: 2px; border-radius: var(--r-1);
  background: var(--accent); pointer-events: none; z-index: 1;
}
.tree li.drop-before::before { top: -1px; }
.tree li.drop-after::after { bottom: -1px; }
/* Features' marks (0093): a small icon by the name; a file left out of something, faded. */
.tree-mark { flex: none; display: inline-flex; align-items: center; color: var(--muted); }
.tree-mark .file-icon { margin: 0; }
.tree-mark-dot { width: 7px; height: 7px; border-radius: 50%; margin: 0 2px; }
.tree-file.muted > .tree-row .tree-name, .tree-dir.muted > .tree-dir-row .tree-name { opacity: 0.5; text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--muted) 60%, transparent); }
.tree [draggable='true'] { cursor: grab; }
/* Only a folder's row has buttons; a file is renamed and deleted from its right-click menu, F2 and Delete (0119). */
.tree-conflict { margin-left: 4px; color: var(--warn); font-size: var(--fs-11); cursor: pointer; text-decoration: underline dotted; }
.tree-readers { flex: none; align-self: center; margin-left: 5px; color: var(--muted); }
/* A file changed here and not synced (0373: larger than 50 MB, say): its tip says why. */
.tree-not-synced { color: var(--warn); }/* A touch screen (0318): each row a finger's height, 44px; a folder's fold as wide as a finger, the row's height. */
@media (pointer: coarse) {
  .tree-row, .tree-dir-row { min-height: 44px; align-items: center; }
  .tree-fold { align-self: stretch; justify-content: center; min-width: 32px; }
}
</style>
