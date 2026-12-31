<script setup lang="ts">
// One row of the file tree, a folder or a file, at its level: the rows are one list (0512), reka-ui's tree's, which
// gives each its place among the others for the keyboard and the screen reader (`TreeItem`); what a row shows and does
// is the tree's own (FilesView.vue has the keys and the drags). Folders' and files' rows in their folder's order (0093:
// as arranged, where it has one; else folders, then files by name); documents by title, other files by filename.
// Features' marks (a manuscript's folder, a document left out of it) are drawn beside the name; a folder that is one
// thing (0149: a document set) is drawn by its mark's icon, in place of a folder's, and never opened here. A document
// with an icon of its own (0413) is drawn by it, a folder too (1131), and one with text by its text's. A folder that is a section (0685:
// its mark's `section`) is drawn as a heading, a fold before its name, and what is in it at its indent, not one further.
import { computed, inject, type Directive } from 'vue';
import { TreeItem, type FlattenedItem } from 'reka-ui';
import type { FileMark, NavigationFile as TreeFile } from '@kuraa-writer/page-kit';
import { shownName } from '@kuraa-writer/feature-kit/workspace';
import { folderOf, TREE, type DropAt, type Folder, type Row } from './tree.js';
import { S } from './strings.js';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';

/** A document with documents in it (0147): a page over another. */
const PAGES = { paths: ['M5.5 14.5h8v-10l-2.5-2.5h-5.5z', 'M11 2v2.5h2.5', 'M3.5 12.5v-11h5'] };
/** A folder's icon, drawn as files' are (FileIcon): closed, or open while its contents show. */
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };
const FOLDER_OPEN = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h5.75v2', 'M1.5 12.5l2.25-5.5h11l-2.25 5.5z'] };
/** A section's fold (0685): pointing down while what is in it shows, right while it is folded. */
const OPEN = { paths: ['M4 6l4 4l4-4'] };
const SHUT = { paths: ['M6 4l4 4l-4 4'] };

const props = defineProps<{ item: FlattenedItem<Row> }>();
const t = inject(TREE)!;
const { selected, collapsed, dragging, over, tabStop, line, onto, chosen, naming } = t;

/** Its row, with its file as last told edited (0834: a title typed draws this row alone). */
const row = computed(() => t.rowNow(props.item.value));
/** Its depth, as drawn: 0 at the top, less by the sections it is in (0685), each listing what is in it at its own indent. */
const depth = computed(() => props.item.level - 1 - t.sectionsAbove(row.value.path));
// From where the rows start (`--files-tree-start`: further in on a touch screen, 0780), each level a step in.
const indent = computed(() => ({ paddingLeft: `calc(var(--files-tree-start) + ${depth.value * 14}px)` }));
/** The line a dragged row would land by (0093), drawn by this row: its side, and from the indent of the row it is beside. */
const lineHere = computed(() => (line.value?.path === row.value.path ? line.value : null));
const lineClass = computed(() => (lineHere.value ? `files-drop-${lineHere.value.side}` : ''));
const lineAt = computed(() => (lineHere.value ? { '--drop-indent': `calc(var(--files-tree-start) + ${(lineHere.value.level - 1) * 14}px)` } : undefined));
/** In a folder: a drop into it shows on what is in it too, and what is dragged fades with all that is in it. */
const inside = (folder: string | null) => !!folder && row.value.path.startsWith(`${folder}/`);
const around = computed(() => ({ 'files-drop-inside': inside(over.value), 'files-dragging': dragging.value.some((p) => p === row.value.path || inside(p)) }));

/** A folder's own permissions, in words (0069), if it has any. */
const markOf = (path: string) => t.folderMarks.value.get(path) ?? {};
/** A document still without a title shows its filename, dimmed. */
const untitled = (f: TreeFile) => f.title === null;
const tip = (f: TreeFile, marks: FileMark[]) => {
  const said = [...marks.map((m) => m.label), ...(f.notSynced ? [f.notSynced] : []), ...(f.besideGone ? [S.besideGone(f.besideGone)] : [])].map((l) => `\n${l}`).join('');
  if (f.cannotOpen) return `${f.path}: ${f.cannotOpen}${said}`;
  if (!f.type) return S.noType(f.path) + said;
  if (untitled(f)) return S.untitled(f.path) + said;
  return (f.title || f.called ? `${f.title || f.called}\n${f.path}` : f.path) + said;
};
/** What a file row is called to a screen reader: its name, its marks, and its conflicts if it has any. */
const fileLabel = (f: TreeFile, marks: FileMark[]) => [shownName(f), ...marks.map((m) => m.label), ...(f.notSynced ? [S.notSynced] : []), ...(f.conflicts ? [S.conflicts(f.conflicts)] : [])].join(', ');
/** Its marks, asked of the features once for all the rows as they are drawn (0136), by its key. */
const marks = computed(() => t.marksOf(row.value.key));
/** A folder's mark that makes it one thing (0149), if it has one. */
const wholeMark = computed(() => marks.value.find((m) => m.whole));
/** A folder's mark that makes it a section (0685), drawn as a heading; a whole folder (0149) is drawn as one thing all the same. */
const sectionMark = computed(() => (wholeMark.value ? undefined : marks.value.find((m) => m.section)));
/** The marks drawn after a folder's name: all but the one drawn as its icon, or as its heading. */
const marksAfter = computed(() => marks.value.filter((m) => !m.whole && m !== sectionMark.value));
/** A folder's icon: a page over another for one with text (0147); else closed or open. */
const folderIcon = (f: Folder) => (f.text ? PAGES : collapsed.value.has(f.path) ? FOLDER : FOLDER_OPEN);
/** Marked as the open file is: its text open (0147), or (a whole folder, not opened here) a document in it. */
const holdsOpen = (f: Folder) => (wholeMark.value ? t.wholeFolderOf(selected.value) === f.path : !!f.text && selected.value === f.text.path);
/** Its folder shown in the main area; or, of a whole folder, one in it (1118), which has no row here. */
const shownHere = computed(() => t.shownFolder.value === row.value.path || (!!wholeMark.value && t.wholeFolderOf(t.shownFolder.value) === row.value.path));
/** What a folder's row is called: its text's title, where it has text of its own (0147); else its name. */
const folderName = (f: Folder) => (f.text ? shownName(f.text) : f.name);
/**
 * The document a folder was kept beside, where it is not there (0800): a companion's folder or a document's own files',
 * left (`report.md.annotations`, `report.md.files`). Said by the files in it, whose document the host names.
 */
function goneDocOf(f: Folder): string | null {
  const any = (d: Folder): TreeFile | undefined => d.files.find((x) => x.besideGone) ?? [...d.folders.values()].map(any).find((x) => x);
  const doc = any(f)?.besideGone;
  return doc && f.path.startsWith(`${doc}.`) && !f.path.slice(doc.length + 1).includes('/') ? doc : null;
}
const goneDoc = computed(() => (row.value.folder ? goneDocOf(row.value.folder) : null));
/** A folder's name clicked: its text opened, where it has one (0147); else the folder shown (its corkboard, its outline; a set's list). */
const clickFolder = (f: Folder, how: Parameters<typeof t.open>[1] = 'here') => (f.text?.type && !wholeMark.value ? t.open(f.text.path, how) : t.openFolder(f.path, how));
/** A section's heading clicked (0685): folded or unfolded, as a heading is; with ⌘ or ⌥, shown in a tab or beside, as a folder is. */
const clickSection = (f: Folder, how: Parameters<typeof t.open>[1] = 'here') => (how === 'here' ? t.fold(f.path) : t.openFolder(f.path, how));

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
 * not dragged while it is open, so a drag in it selects text. Its keys are its own: the tree's (reka-ui's type-ahead
 * among them) hear none of them.
 */
/**
 * A folder's row clicked twice (0858): opened, or closed, as its icon does; its first click has shown it. Not a whole
 * folder (0149), which never opens here; nor the icon, whose own two clicks have done so already.
 */
function foldIt(e: MouseEvent, path: string) {
  if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || wholeMark.value) return;
  if (e.target instanceof Element && e.target.closest('.files-tree-fold')) return;
  window.getSelection()?.removeAllRanges();
  t.fold(path);
}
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
const folderRow = (f: Folder): DropAt => ({ folder: f.path, row: { path: f.path, folder: true, depth: depth.value }, drag: f.path });
const fileRow = (f: TreeFile): DropAt => ({ folder: folderOf(f.path), row: { path: f.path, folder: false, depth: depth.value }, drag: f.path });
</script>

<template>
  <!-- reka-ui's row (its role, level, place among the folder's, chosen or not, open or not; arrows, → and ←), drawn as
       the tree's own `li`: what it asks before selecting or opening is the tree's to answer (`select`, `toggle`). -->
  <TreeItem v-if="row.folder" v-bind="item.bind" as-child @select="t.select($event, row.path)" @toggle="t.toggle($event, row.path)">
    <li
      :aria-label="[wholeMark ? row.folder.name : folderName(row.folder), ...marks.map((m) => m.label), ...(goneDoc ? [S.besideGone(goneDoc)] : [])].join(', ')"
      :tabindex="tabStop === row.path ? 0 : -1"
      :data-path="row.path"
      :style="lineAt"
      :aria-current="holdsOpen(row.folder) ? 'page' : undefined"
      :class="['files-tree-dir', lineClass, around, { 'files-chosen': chosen.has(row.key), 'files-with-text': !!row.folder.text && !wholeMark, 'files-whole': !!wholeMark, 'files-section': !!sectionMark, 'files-after-section': t.afterSection(row.path), 'files-selected': holdsOpen(row.folder), 'files-untitled': !!row.folder.text && !wholeMark && untitled(row.folder.text), 'files-shown': shownHere, 'files-drop-target': over === row.path, 'files-beside-gone': !!goneDoc, muted: marks.some((m) => m.muted) }]"
      @focus.self="t.focused(row.path)"
      @keydown="t.key"
    >
      <div
        v-drag="folderRow(row.folder)"
        class="files-tree-dir-row"
        :data-testid="`folder:${row.path}`"
        @contextmenu="t.contextMenu($event, row.path, 'folder')"
        @click="t.click($event, row.path, true, (how) => (sectionMark ? clickSection : clickFolder)(row.folder!, how))"
        @dblclick="foldIt($event, row.path)"
      >
        <span class="files-tree-row files-tree-folder" :style="indent">
          <!-- The icon opens and closes the folder; the rest of the row shows it (0096: its corkboard, its outline).
               A whole folder's (0149) is its mark, and shows it as the rest of the row does. -->
          <template v-if="wholeMark"><span class="files-tree-fold" :title="wholeMark.label" :data-testid="wholeMark.testid"><FileIcon class="files-tree-icon" :icon="wholeMark.icon ?? FOLDER" /></span><span class="files-tree-name">{{ row.folder.name }}</span></template>
          <template v-else-if="sectionMark"><span class="files-tree-fold" :title="collapsed.has(row.path) ? S.unfold : S.fold" :data-testid="sectionMark.testid ?? `fold:${row.path}`"><FileIcon class="files-tree-icon" :icon="collapsed.has(row.path) ? SHUT : OPEN" /></span><span class="files-tree-name" :title="sectionMark.label">{{ folderName(row.folder) }}</span></template>
          <template v-else><span class="files-tree-fold" :title="collapsed.has(row.path) ? S.unfold : S.fold" :data-testid="`fold:${row.path}`" @click.stop="t.fold(row.path)"><DocIcon class="files-tree-icon" :icon="row.folder.text ? row.folder.text.icon : t.folderIconOf(row.path)" :fallback="folderIcon(row.folder)" /></span><span class="files-tree-name" :title="row.folder.text ? tip(row.folder.text, []) : goneDoc ? S.besideGone(goneDoc) : undefined" :data-testid="row.folder.text ? `folder-text:${row.path}` : goneDoc ? `beside-gone:${row.path}` : undefined">{{ folderName(row.folder) }}</span></template>
          <span v-for="m in marksAfter" :key="m.label" class="files-tree-mark" :title="m.label" :data-testid="m.testid"><FileIcon v-if="m.icon" :icon="m.icon" /><span v-else-if="m.color" class="files-tree-mark-dot" :style="{ backgroundColor: m.color }" /></span>
          <template v-if="t.folderMarks.value.has(row.path)">
            <svg v-if="markOf(row.path).readers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.readers(markOf(row.path).readers ?? '')" :data-testid="`readers:${row.key}`"><title>{{ S.readers(markOf(row.path).readers ?? '') }}</title><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor" /><path d="M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
            <svg v-if="markOf(row.path).writers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.writers(markOf(row.path).writers ?? '')" :data-testid="`writers:${row.key}`"><title>{{ S.writers(markOf(row.path).writers ?? '') }}</title><path d="M2 10l.6-2.4L8 2.2 9.8 4 4.4 9.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2 10.5h8" stroke="currentColor" stroke-width="1.1" /></svg>
          </template>
        </span>
      </div>
    </li>
  </TreeItem>
  <TreeItem v-else-if="row.file" v-bind="item.bind" as-child @select="t.select($event, row.path)" @toggle="t.toggle($event, row.path)">
    <li
      v-drag="fileRow(row.file)"
      :aria-label="fileLabel(row.file, marks)"
      :aria-current="selected === row.path ? 'page' : undefined"
      :tabindex="tabStop === row.path ? 0 : -1"
      :data-path="row.path"
      :style="lineAt"
      :class="['files-tree-file', lineClass, around, { 'files-beside-gone': !!row.file.besideGone, 'files-after-section': t.afterSection(row.path), 'files-chosen': chosen.has(row.key), 'files-selected': selected === row.path, 'files-untyped': !row.file.type, 'files-untitled': untitled(row.file), 'files-drop-onto': onto === row.path, muted: marks.some((m) => m.muted) }]"
      @focus.self="t.focused(row.path)"
      @keydown="t.key"
      @contextmenu="t.contextMenu($event, row.path, 'file')"
      @click="t.click($event, row.path, false, (how) => !row.file!.cannotOpen && t.open(row.path, how))"
      @dblclick="nameIt($event, row.path)"
      @mouseenter="row.file.type && t.prefetch(row.path)"
      @mouseleave="t.prefetch(null)"
      @mousedown="row.file.type && t.prefetch(row.path, true)"
    >
      <div class="files-tree-row" :style="indent" :title="tip(row.file, marks)" :data-testid="`file:${row.path}`">
        <DocIcon class="files-tree-icon" :icon="row.file.icon" :fallback="t.iconFor(row.file)" /><input
          v-if="naming === row.path"
          v-naming="row.file"
          class="files-tree-naming"
          :aria-label="row.file.title !== undefined ? S.titleOf(shownName(row.file)) : S.nameOf(shownName(row.file))"
          :placeholder="shownName(row.file)"
          spellcheck="false"
          data-testid="tree-naming"
          @click.stop
          @dblclick.stop
          @contextmenu.stop
          @keydown="namingKey($event, row.path)"
          @blur="namingLeft($event, row.path)"
        ><span v-else class="files-tree-name">{{ shownName(row.file) }}</span>
        <span v-for="m in marks" :key="m.label" class="files-tree-mark" :data-testid="m.testid"><FileIcon v-if="m.icon" :icon="m.icon" /><span v-else-if="m.color" class="files-tree-mark-dot" :style="{ backgroundColor: m.color }" /></span>
        <svg v-if="row.file.readers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.readers(row.file.readers)" :data-testid="`readers:${row.path}`"><title>{{ S.readers(row.file.readers) }}</title><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" fill="currentColor" /><path d="M3.8 5.5V4a2.2 2.2 0 0 1 4.4 0v1.5" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
        <svg v-if="row.file.writers" class="files-tree-readers" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="S.writers(row.file.writers)" :data-testid="`writers:${row.path}`"><title>{{ S.writers(row.file.writers) }}</title><path d="M2 10l.6-2.4L8 2.2 9.8 4 4.4 9.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2 10.5h8" stroke="currentColor" stroke-width="1.1" /></svg>
        <svg v-if="row.file.notSynced" class="files-tree-readers files-tree-not-synced" viewBox="0 0 12 12" width="11" height="11" role="img" :aria-label="row.file.notSynced" :data-testid="`not-synced:${row.path}`"><title>{{ row.file.notSynced }}</title><path d="M3.2 9.5h5.6a2 2 0 0 0 .3-4 3 3 0 0 0-5.8-.6A2.3 2.3 0 0 0 3.2 9.5z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" /><path d="M1.5 1.5l9 9" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" /></svg>
        <span
          v-if="row.file.conflicts"
          class="files-tree-conflict"
          :data-testid="`conflicts:${row.path}`"
          :title="S.conflictsTitle(row.file.conflicts)"
          @click.stop="t.showConflicts(row.path)"
        >{{ S.conflicts(row.file.conflicts) }}</span>
      </div>
    </li>
  </TreeItem>
</template>
