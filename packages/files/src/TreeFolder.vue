<script setup lang="ts">
// One folder's contents in the file tree, in its order (0093: as arranged,
// where it has one; else folders, then files by name): each folder drawn by
// this same component; documents by title, other files by filename. Each row
// is a tree item (FilesView.vue has the keys); one of them is in the Tab order
// at a time, and the arrows move between them. Features' marks (a manuscript's
// folder, a document left out of it) are drawn beside the name; a folder that
// is one thing (0149: a document set) is drawn by its mark's icon, in place of
// a folder's, and never opened here. A document with an icon of its own (0413)
// is drawn by it, and a folder with text by its text's.
import { computed, inject, type Directive } from 'vue';
import type { FileMark, NavigationFile as TreeFile, OpenIn } from '@kuraa-writer/feature-kit/client';
import { shownName } from '@kuraa-writer/feature-kit/workspace';
import { TREE, type DropAt, type Folder } from './tree.js';
import { S } from './strings.js';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';

/** A document with documents in it (0147): a page over another. */
const PAGES = { paths: ['M5.5 14.5h8v-10l-2.5-2.5h-5.5z', 'M11 2v2.5h2.5', 'M3.5 12.5v-11h5'] };
/** A folder's icon, drawn as files' are (FileIcon): closed, or open while its contents show. */
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };
const FOLDER_OPEN = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h5.75v2', 'M1.5 12.5l2.25-5.5h11l-2.25 5.5z'] };
/** New file and New folder, beside a folder: a page and a folder, each with a plus. */

const props = defineProps<{ folder: Folder; depth: number }>();
const t = inject(TREE)!;
const { selected, collapsed, dragging, over, tabStop, beside, onto, chosen, naming } = t;

const indent = computed(() => ({ paddingLeft: `${8 + props.depth * 14}px` }));
/** Where a drop line starts: at the row's indent. */
const lineAt = computed(() => ({ '--drop-indent': `${8 + props.depth * 14}px` }));
/** A folder's own permissions, in words (0069), if it has any. */
const markOf = (path: string) => t.folderMarks.value.get(path) ?? {};
/** A document still without a title shows its filename, dimmed. */
const untitled = (f: TreeFile) => f.title === null;
const tip = (f: TreeFile, marks: FileMark[]) => {
  const said = [...marks.map((m) => m.label), ...(f.notSynced ? [f.notSynced] : [])].map((l) => `\n${l}`).join('');
  if (f.cannotOpen) return `${f.path}: ${f.cannotOpen}${said}`;
  if (!f.type) return S.noType(f.path) + said;
  if (untitled(f)) return S.untitled(f.path) + said;
  return (f.title ? `${f.title}\n${f.path}` : f.path) + said;
};
/** What a file row is called to a screen reader: its name, its marks, and its conflicts if it has any. */
const fileLabel = (f: TreeFile, marks: FileMark[]) => [shownName(f), ...marks.map((m) => m.label), ...(f.notSynced ? [S.notSynced] : []), ...(f.conflicts ? [S.conflicts(f.conflicts)] : [])].join(', ');
/**
 * Each row's marks, asked of the features once for the folder as it is drawn (0136: a row asked for its own for
 * each place it shows them, its name, its class, its tip, the marks themselves; four times a row at every render,
 * every feature's marks each time). Asked again when what they are read from changes, as the rows were.
 */
const marks = computed(() => new Map(props.folder.children.map((c) => {
  const path = c.folder ? `${c.folder.path}/` : c.file.path;
  return [path, t.marksOf(path)] as const;
})));
const NO_MARKS: FileMark[] = [];
const marksFor = (path: string): FileMark[] => marks.value.get(path) ?? NO_MARKS;
/** A folder's mark that makes it one thing (0149), if it has one. */
const wholeMark = (f: Folder) => marksFor(`${f.path}/`).find((m) => m.whole);
/** The marks drawn after a folder's name: all but the one drawn as its icon. */
const marksAfter = (f: Folder) => marksFor(`${f.path}/`).filter((m) => !m.whole);
/** A folder's icon: a page over another for one with text (0147); else closed or open. */
const folderIcon = (f: Folder) => (f.text ? PAGES : collapsed.value.has(f.path) ? FOLDER : FOLDER_OPEN);
/** Marked as the open file is: its text open (0147), or (a whole folder, not opened here) a document in it. */
const holdsOpen = (f: Folder) => (wholeMark(f) ? t.wholeFolderOf(selected.value) === f.path : !!f.text && selected.value === f.text.path);
const dropSide = (path: string) => (beside.value?.path === path ? `files-drop-${beside.value.side}` : '');
/** What a folder's row is called: its text's title, where it has text of its own (0147); else its name. */
const folderName = (f: Folder) => (f.text ? shownName(f.text) : f.name);
/** A folder's name clicked: its text opened, where it has one (0147); else the folder shown (its corkboard, its outline; a set's list). */
const clickFolder = (f: Folder, how: OpenIn = 'here') => (f.text?.type && !wholeMark(f) ? t.select(f.text.path, how) : t.openFolder(f.path, how));

/**
 * An element attached to the drag as it is drawn (the page's drags, `ctx.drag`: 0426 H4), let go of as it goes: where a
 * drop on it lands, as it is now (a row's path, its depth), read when the drag asks.
 */
const now = new WeakMap<HTMLElement, DropAt>();
const stops = new WeakMap<HTMLElement, () => void>();
const vDrag: Directive<HTMLElement, DropAt> = {
  mounted(el, { value }) {
    now.set(el, value);
    stops.set(el, t.attachRow(el, () => now.get(el)!));
  },
  updated(el, { value }) {
    now.set(el, value);
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/**
 * Named in its row (0310): a document's row double-clicked (not with ⌘ or Shift, which choose rows) is its title,
 * typed there; any other file's, its name. The field starts with what it is called, all of it selected; its row is
 * not dragged while it is open, so a drag in it selects text.
 */
function nameIt(e: MouseEvent, path: string) {
  if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  window.getSelection()?.removeAllRanges();
  t.startNaming(path);
}
const vNaming: Directive<HTMLInputElement, TreeFile> = {
  mounted(el, { value: f }) {
    el.value = f.title === undefined ? nameOfPath(f.path) : f.title ?? '';
    el.closest('[draggable]')?.setAttribute('draggable', 'false');
    el.focus();
    el.select();
  },
  beforeUnmount(el) {
    el.closest('[draggable="false"]')?.setAttribute('draggable', 'true');
  },
};
const nameOfPath = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** Enter and Escape are the field's (nothing else hears them); the rest are typing. */
async function namingKey(e: KeyboardEvent, path: string) {
  e.stopPropagation();
  if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
  e.preventDefault();
  const el = e.target as HTMLInputElement;
  if (e.key === 'Escape') void t.endNaming(path, null, 'enter');
  else if (!(await t.endNaming(path, el.value, 'enter')) && el.isConnected) el.focus();
}
function namingLeft(e: FocusEvent, path: string) {
  void t.endNaming(path, (e.target as HTMLInputElement).value, 'leave');
}
const folderSpace = (f: Folder): DropAt => ({ folder: f.path });
const folderRow = (f: Folder): DropAt => ({ folder: f.path, row: { path: f.path, folder: true, depth: props.depth }, drag: f.path });
const fileRow = (f: TreeFile): DropAt => ({ folder: props.folder.path, row: { path: f.path, folder: false, depth: props.depth }, drag: f.path });
</script>

<template>
  <template v-for="c in folder.children" :key="c.folder ? `d:${c.folder.path}` : c.file.path">
    <li
      v-if="c.folder"
      role="treeitem"
      :aria-expanded="wholeMark(c.folder) ? undefined : !collapsed.has(c.folder.path)"
      :aria-level="depth + 1"
      :aria-label="[wholeMark(c.folder) ? c.folder.name : folderName(c.folder), ...marksFor(c.folder.path + '/').map((m) => m.label)].join(', ')"
      :tabindex="tabStop === c.folder.path ? 0 : -1"
      :data-path="c.folder.path"
      :style="lineAt"
      :aria-current="holdsOpen(c.folder) ? 'page' : undefined"
      :aria-selected="chosen.size ? chosen.has(c.folder.path + '/') : undefined"
      :class="['files-tree-dir', dropSide(c.folder.path), { 'files-chosen': chosen.has(c.folder.path + '/'), 'files-with-text': !!c.folder.text && !wholeMark(c.folder), 'files-whole': !!wholeMark(c.folder), 'files-selected': holdsOpen(c.folder), 'files-untitled': !!c.folder.text && !wholeMark(c.folder) && untitled(c.folder.text), 'files-shown': t.shownFolder.value === c.folder.path, 'files-drop-target': over === c.folder.path, 'files-dragging': dragging === c.folder.path, muted: marksFor(c.folder.path + '/').some((m) => m.muted) }]"
      @focus.self="t.focused(c.folder.path)"
    >
      <div
        v-drag="folderRow(c.folder)"
        class="files-tree-dir-row"
        :data-testid="`folder:${c.folder.path}`"
        @contextmenu="t.contextMenu($event, c.folder.path, 'folder')"
        @click="t.click($event, c.folder.path, true, (how) => clickFolder(c.folder, how))"
      >
        <span class="files-tree-row files-tree-folder" :style="indent">
          <!-- The icon opens and closes the folder; the rest of the row shows it (0096: its corkboard, its outline).
               A whole folder's (0149) is its mark, and shows it as the rest of the row does. -->
          <template v-if="wholeMark(c.folder)"><span class="files-tree-fold" :title="wholeMark(c.folder)!.label" :data-testid="wholeMark(c.folder)!.testid"><FileIcon class="files-tree-icon" :icon="wholeMark(c.folder)!.icon ?? FOLDER" /></span><span class="files-tree-name">{{ c.folder.name }}</span></template>
          <template v-else><span class="files-tree-fold" :title="collapsed.has(c.folder.path) ? S.unfold : S.fold" :data-testid="`fold:${c.folder.path}`" @click.stop="t.toggle(c.folder.path)"><DocIcon class="files-tree-icon" :icon="c.folder.text?.icon" :fallback="folderIcon(c.folder)" /></span><span class="files-tree-name" :title="c.folder.text ? tip(c.folder.text, []) : undefined" :data-testid="c.folder.text ? `folder-text:${c.folder.path}` : undefined">{{ folderName(c.folder) }}</span></template>
          <span v-for="m in marksAfter(c.folder)" :key="m.label" class="files-tree-mark" :title="m.label" :data-testid="m.testid"><FileIcon v-if="m.icon" :icon="m.icon" /><span v-else-if="m.color" class="files-tree-mark-dot" :style="{ background: m.color }" /></span>
          <template v-if="t.folderMarks.value.has(c.folder.path)">
            <svg v-if="markOf(c.folder.path).readers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.readers(markOf(c.folder.path).readers ?? '')" :data-testid="`readers:${c.folder.path + '/'}`"><title>{{ S.readers(markOf(c.folder.path).readers ?? '') }}</title><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor" /><path d="M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
            <svg v-if="markOf(c.folder.path).writers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.writers(markOf(c.folder.path).writers ?? '')" :data-testid="`writers:${c.folder.path + '/'}`"><title>{{ S.writers(markOf(c.folder.path).writers ?? '') }}</title><path d="M2 10l.6-2.4L8 2.2 9.8 4 4.4 9.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2 10.5h8" stroke="currentColor" stroke-width="1.1" /></svg>
          </template>
        </span>
      </div>
      <ul v-if="!collapsed.has(c.folder.path) && !wholeMark(c.folder)" v-drag="folderSpace(c.folder)" role="group"><TreeFolder :folder="c.folder" :depth="depth + 1" /></ul>
    </li>
    <li
      v-else
      role="treeitem"
      :aria-level="depth + 1"
      :aria-label="fileLabel(c.file, marksFor(c.file.path))"
      :aria-current="selected === c.file.path ? 'page' : undefined"
      :tabindex="tabStop === c.file.path ? 0 : -1"
      :data-path="c.file.path"
      :style="lineAt"
      :aria-selected="chosen.size ? chosen.has(c.file.path) : undefined"
      :class="['files-tree-file', dropSide(c.file.path), { 'files-chosen': chosen.has(c.file.path), 'files-selected': selected === c.file.path, 'files-untyped': !c.file.type, 'files-untitled': untitled(c.file), 'files-dragging': dragging === c.file.path, 'files-drop-onto': onto === c.file.path, muted: marksFor(c.file.path).some((m) => m.muted) }]"
      v-drag="fileRow(c.file)"
      @focus.self="t.focused(c.file.path)"
      @contextmenu="t.contextMenu($event, c.file.path, 'file')"
      @click="t.click($event, c.file.path, false, (how) => !c.file.cannotOpen && t.select(c.file.path, how))"
      @dblclick="nameIt($event, c.file.path)"
      @mouseenter="c.file.type && t.prefetch(c.file.path)"
      @mouseleave="t.prefetch(null)"
      @mousedown="c.file.type && t.prefetch(c.file.path, true)"
    >
      <div class="files-tree-row" :style="indent" :title="tip(c.file, marksFor(c.file.path))" :data-testid="`file:${c.file.path}`">
        <DocIcon class="files-tree-icon" :icon="c.file.icon" :fallback="t.iconFor(c.file)" /><input
          v-if="naming === c.file.path"
          v-naming="c.file"
          class="files-tree-naming"
          :aria-label="c.file.title !== undefined ? S.titleOf(shownName(c.file)) : S.nameOf(shownName(c.file))"
          :placeholder="shownName(c.file)"
          spellcheck="false"
          data-testid="tree-naming"
          @click.stop
          @dblclick.stop
          @contextmenu.stop
          @keydown="namingKey($event, c.file.path)"
          @blur="namingLeft($event, c.file.path)"
        ><span v-else class="files-tree-name">{{ shownName(c.file) }}</span>
        <span v-for="m in marksFor(c.file.path)" :key="m.label" class="files-tree-mark" :data-testid="m.testid"><FileIcon v-if="m.icon" :icon="m.icon" /><span v-else-if="m.color" class="files-tree-mark-dot" :style="{ background: m.color }" /></span>
        <svg v-if="c.file.readers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.readers(c.file.readers)" :data-testid="`readers:${c.file.path}`"><title>{{ S.readers(c.file.readers) }}</title><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor" /><path d="M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
        <svg v-if="c.file.writers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.writers(c.file.writers)" :data-testid="`writers:${c.file.path}`"><title>{{ S.writers(c.file.writers) }}</title><path d="M2 10l.6-2.4L8 2.2 9.8 4 4.4 9.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2 10.5h8" stroke="currentColor" stroke-width="1.1" /></svg>
        <svg v-if="c.file.notSynced" class="files-tree-readers files-tree-not-synced" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="c.file.notSynced" :data-testid="`not-synced:${c.file.path}`"><title>{{ c.file.notSynced }}</title><path d="M3.2 9.5h5.6a2 2 0 0 0 .3-4 3 3 0 0 0-5.8-.6A2.3 2.3 0 0 0 3.2 9.5z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" /><path d="M1.5 1.5l9 9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" /></svg>
        <span
          v-if="c.file.conflicts"
          class="files-tree-conflict"
          :data-testid="`conflicts:${c.file.path}`"
          :title="S.conflictsTitle(c.file.conflicts)"
          @click.stop="t.showConflicts(c.file.path)"
        >{{ S.conflicts(c.file.conflicts) }}</span>
      </div>
    </li>
  </template>
</template>
