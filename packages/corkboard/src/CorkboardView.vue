<script setup lang="ts">
// A folder in the main area (0096), as index cards (the corkboard) or as rows
// (the outline): what is in it, in the file tree's order (its .kuraa-order, then
// by name), each document with its synopsis, label, status and words; each
// folder with its documents and words. Drag a card or a row to arrange them,
// or Alt+↑/↓ on one (the folder's order, the file tree's too). A document's title opens it; a
// folder's, that folder here. A synopsis (on a card, and in the outline), a
// label, a status and a target are edited in place, into the document's
// header, open or not.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch, type Directive } from 'vue';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import { openIn, type FolderTabFrame, type NavigationFile, type PageContext } from '@kuraa-writer/feature-kit/client';
import { buildTree, nudgeName, shownName, type Folder } from '@kuraa-writer/feature-kit/workspace';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import { DEFAULT_STATUSES, labelColour } from '@kuraa-writer/details/contract';
import type { DocumentCard, FolderCard } from './index.js';
import { S } from './strings.js';
import { CARDS } from './routes.js';

const props = defineProps<{ page: PageContext; tab: FolderTabFrame; mode: 'cards' | 'rows' }>();
const { page, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();

/** A folder's icon, as the file tree draws it. */
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, the folders' orders), asked again when it says they changed.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const stopChange = nav.onChange(() => {
  files.value = nav.files();
  changes.value++;
  void loadCards();
});

/** What the host says of each card: details, words, targets. */
const cards = shallowRef<{ documents: Record<string, DocumentCard>; folders: Record<string, FolderCard> }>({ documents: {}, folders: {} });
let asked = 0;
async function loadCards() {
  const n = ++asked;
  try {
    const r = await page.route(CARDS, { query: { folder } });
    if (n === asked) cards.value = withWriting(r);
  } catch (e) {
    if (n === asked) page.notify(page.explain(e).text, 'warn');
  }
}
/**
 * The fields saved here that the host has not yet said it wrote, by path, then field. Cards answering meanwhile (asked
 * before the field was saved, or read by the host before it had it) are shown with them laid over, so they never put
 * back the value they replace (a status just changed, the old one again until the next answer).
 */
const writing = new Map<string, Map<string, { value: unknown; n: number }>>();
let written = 0;
function withWriting(r: typeof cards.value): typeof cards.value {
  if (!writing.size) return r;
  const documents = { ...r.documents };
  for (const [path, w] of writing) {
    const card = documents[path];
    if (card) documents[path] = { ...card, ...Object.fromEntries([...w].map(([field, { value }]) => [field, value])) };
  }
  return { ...r, documents };
}
const stopMessage = page.onMessage(() => void loadCards());
void loadCards();
onBeforeUnmount(() => {
  stopChange();
  stopMessage();
  asked++;
});

/** What is in the folder, in the file tree's order. */
const items = computed(() => {
  void changes.value;
  let dir: Folder<NavigationFile> | undefined = buildTree(files.value, (f) => nav.order(f), (f, names) => page.files.folderText(f, names));
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  return (dir?.children ?? []).map((c) => {
    // A folder with text of its own (0147): its text's title.
    if (c.folder) return { kind: 'folder' as const, path: c.folder.path, name: c.name, title: c.folder.text ? shownName(c.folder.text) : c.name, card: cards.value.folders[c.folder.path] ?? null, icon: FOLDER };
    const isDoc = !!c.file.type && !!page.files.typeOf(c.file.path)?.prose;
    return { kind: isDoc ? ('document' as const) : ('file' as const), path: c.file.path, name: c.name, title: shownName(c.file), card: cards.value.documents[c.file.path] ?? null, type: c.file.type, icon: nav.icon(c.file) };
  });
});
type Item = (typeof items.value)[number];

const summary = computed(() => {
  const docs = items.value.filter((i) => i.kind === 'document');
  const subs = items.value.filter((i) => i.kind === 'folder');
  const count = docs.length + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.documents ?? 0), 0);
  const words = docs.reduce((n, d) => n + ((d.card as DocumentCard | null)?.words ?? 0), 0) + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.words ?? 0), 0);
  return S.summary(count, words);
});
const title = computed(() => (folder ? nameOf(folder) : nav.workspaceName() || S.top));
/** The folders above it, from the workspace down, each to show here instead (the whole workspace first). */
const above = computed(() => {
  const parts = folder ? folder.split('/') : [];
  return parts.length ? [{ path: '', name: nav.workspaceName() || S.top }, ...parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }))] : [];
});
const views = computed(() => tab.folderViews());

/** Opening: a document in the editor, a folder here; with ⌘ in a tab of its own, with ⌥ beside (0192). */
function openItem(i: Item, e?: MouseEvent) {
  const how = e ? openIn(e) : 'here';
  if (i.kind === 'folder') nav.showFolder(i.path, tab.viewKey(), { in: how });
  else if (i.type) nav.open(i.path, { in: how });
}

// Editing in place: into the document's header, open or not.
const editing = ref<{ path: string; field: string } | null>(null);
const draft = ref('');
/** The height of what was clicked: the field drawn in its place takes as much, so the card, and the row of cards, keep theirs. */
const editHeight = ref(0);
function startEdit(i: Item, field: string, value: string | number | null, from?: Event) {
  if (i.kind !== 'document') return;
  editHeight.value = (from?.currentTarget as HTMLElement | null)?.getBoundingClientRect().height ?? 0;
  editing.value = { path: i.path, field };
  draft.value = value === null ? '' : String(value);
}
/** What is typed in the outline's fields, by `path|field`, until it is saved: drawn in place of the card's, so a redraw never takes it away. */
const drafts = ref<Record<string, string>>({});
const draftKey = (i: Item, field: string) => `${i.path}|${field}`;
function fieldValue(i: Item, field: string): string {
  const key = draftKey(i, field);
  if (key in drafts.value) return drafts.value[key]!;
  const v = (docCard(i) as unknown as Record<string, unknown> | null)?.[field];
  return v === null || v === undefined ? '' : String(v);
}
function typed(i: Item, field: string, value: string) {
  drafts.value = { ...drafts.value, [draftKey(i, field)]: value };
}
async function save(i: Item, field: string, value: unknown) {
  if (editing.value?.path === i.path && editing.value.field === field) editing.value = null;
  const rest = { ...drafts.value };
  delete rest[draftKey(i, field)];
  drafts.value = rest;
  const card = i.card as DocumentCard | null;
  const key = field === 'target' ? 'target-words' : field;
  const was = card ? (card as unknown as Record<string, unknown>)[field] ?? null : null;
  const next = field === 'target' ? (Number(String(value).replace(/[,_ ]/g, '')) >= 1 ? Math.round(Number(String(value).replace(/[,_ ]/g, ''))) : null) : String(value ?? '').trim() || null;
  if (next === was) return;
  // Shown at once; the host's word follows.
  const n = ++written;
  writing.set(i.path, (writing.get(i.path) ?? new Map()).set(field, { value: next, n }));
  cards.value = withWriting(cards.value);
  try {
    await page.service('kuraa.documents').setHeader(i.path, { [key]: next });
  } catch (e) {
    page.notify(S.saveFailed(page.explain(e).text), 'warn');
  } finally {
    // Unless saved again since: the host's word from here on, written or not.
    const w = writing.get(i.path);
    if (w?.get(field)?.n === n) w.delete(field);
    if (w && !w.size) writing.delete(i.path);
  }
  void loadCards();
}
const statuses = computed(() => [...new Set([...DEFAULT_STATUSES, ...Object.values(cards.value.documents).map((c) => c.status).filter((s): s is string => !!s)])]);
const labels = computed(() => [...new Set(Object.values(cards.value.documents).map((c) => c.label).filter((s): s is string => !!s))]);

// Arranging: dragged between cards (before or after one, by the side the pointer is on) or rows (above or below).
// The drag is Pragmatic drag and drop's (0161): what is dragged is kept in the page, by this board, so only this
// board's cards and rows are taken; the one last pointed at stays where it lands while the pointer is between two
// (sticky), as long as it is on the board (a drop target itself, for that).
const board = Symbol('board');
const dragging = ref<string | null>(null);
const dropAt = ref<{ path: string; side: 'before' | 'after' } | null>(null);
const ours = (data: Record<string | symbol, unknown>) => data.board === board && typeof data.path === 'string';
const pathOf = new WeakMap<HTMLElement, string>();
const stops = new WeakMap<HTMLElement, () => void>();
/** A card or a row, attached to the drag as it is drawn, let go of as it goes. */
const vArrange: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    pathOf.set(el, value);
    stops.set(el, combine(
      draggable({ element: el, getInitialData: () => ({ board, path: pathOf.get(el) }) }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => ours(source.data) && source.data.path !== pathOf.get(el),
        getIsSticky: () => true,
        getData: ({ input, element }) => attachClosestEdge({ path: pathOf.get(el) }, { input, element, allowedEdges: props.mode === 'cards' ? ['left', 'right'] : ['top', 'bottom'] }),
      }),
    ));
  },
  updated(el, { value }) {
    pathOf.set(el, value);
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/** The cards or the rows together: a drop between two lands by the one last pointed at; off them, nowhere. */
const vBoard: Directive<HTMLElement> = {
  mounted(el) {
    stops.set(el, dropTargetForElements({ element: el, canDrop: ({ source }) => ours(source.data) }));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/** Where the drag would land now: beside the card or row it is over (or was last). */
function landing(targets: { data: Record<string | symbol, unknown> }[]): { path: string; side: 'before' | 'after' } | null {
  const target = targets.find((t) => t.data.path !== undefined)?.data;
  const edge = target && extractClosestEdge(target);
  return target && edge ? { path: target.path as string, side: edge === 'left' || edge === 'top' ? 'before' : 'after' } : null;
}
function shown(at: { path: string; side: 'before' | 'after' } | null) {
  if (at?.path !== dropAt.value?.path || at?.side !== dropAt.value?.side) dropAt.value = at;
}
const stopDrag = monitorForElements({
  canMonitor: ({ source }) => ours(source.data),
  onDragStart: ({ source }) => {
    dragging.value = source.data.path as string;
  },
  onDrag: ({ location }) => shown(landing(location.current.dropTargets)),
  onDropTargetChange: ({ location }) => shown(landing(location.current.dropTargets)),
  onDrop: ({ source, location }) => {
    const at = landing(location.current.dropTargets);
    dragging.value = null;
    dropAt.value = null;
    if (at) arrange(source.data.path as string, at);
  },
});
onBeforeUnmount(stopDrag);
function arrange(from: string, at: { path: string; side: 'before' | 'after' }) {
  const name = nameOf(from);
  const rest = items.value.map((i) => i.name).filter((n) => n !== name);
  const by = nameOf(at.path);
  const before = at.side === 'before' ? by : rest[rest.indexOf(by) + 1] ?? null;
  const at2 = before === null ? rest.length : rest.indexOf(before);
  void nav.place(from, folder, [...rest.slice(0, at2), name, ...rest.slice(at2)]);
}

/**
 * Alt+↑ or Alt+↓ on a card or a row (0136: as in the file tree, where arranging here was by dragging alone): a place
 * earlier or later in the folder's order, which the folder keeps from then on. Not while typing in one of its
 * fields, where the keys are the field's. The focus stays with what was moved.
 */
const root = useTemplateRef<HTMLElement>('root');
function nudge(e: KeyboardEvent, i: Item) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
  e.preventDefault();
  const names = nudgeName(items.value.map((x) => x.name), i.name, e.key === 'ArrowUp' ? -1 : 1);
  if (!names) return;
  // (Moved in the page, what has the focus loses it: given back once the cards are in their new order, whenever
  // that is drawn, before or after the host has answered.)
  nudged = i.path;
  clearTimeout(nudgedFor);
  void nav.place(i.path, folder, names).then(async () => {
    await nextTick();
    refocus();
    nudgedFor = setTimeout(() => (nudged = null), 1000);
  });
}
let nudged: string | null = null;
let nudgedFor: ReturnType<typeof setTimeout> | undefined;
function refocus() {
  if (!nudged) return;
  const moved = [...(root.value?.querySelectorAll<HTMLElement>('[data-path]') ?? [])].find((el) => el.dataset.path === nudged);
  // Only where the focus is nowhere (lost in the move): never taken from where the person has since gone.
  if (moved && (!document.activeElement || document.activeElement === document.body)) moved.querySelector<HTMLElement>('button')?.focus();
}
watch(() => items.value.map((x) => x.path).join('\n'), refocus, { flush: 'post' });
onBeforeUnmount(() => clearTimeout(nudgedFor));
const dropClass = (i: Item) => (dropAt.value?.path === i.path ? `drop-${dropAt.value.side}` : '');

watch(() => props.mode, () => (editing.value = null));
const docCard = (i: Item) => i.card as DocumentCard | null;
const folderCard = (i: Item) => i.card as FolderCard | null;
</script>

<template>
  <div ref="root" :class="['cork', `cork-mode-${mode}`]" data-testid="corkboard">
    <header class="cork-head">
      <nav class="cork-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="cork-crumb" :data-testid="`cork-crumb:${c.path}`" @click="nav.showFolder(c.path, tab.viewKey())">{{ c.name }}</button>
          <span class="cork-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="cork-title">{{ title }}</h2>
      </nav>
      <span class="cork-summary" data-testid="cork-summary">{{ summary }}</span>
      <span v-if="views.length > 1" class="cork-views">
        <button
          v-for="v in views"
          :key="v.key"
          type="button"
          :aria-pressed="v.key === tab.viewKey()"
          :data-testid="`cork-view:${v.key}`"
          @click="nav.showFolder(folder, v.key)"
        >{{ v.label }}</button>
      </span>
    </header>
    <p v-if="!items.length" class="cork-empty">{{ S.empty }}</p>

    <!-- The corkboard: a card for each, in the folder's order. -->
    <ul v-else-if="mode === 'cards'" v-board class="cork-cards" :title="S.dragHint">
      <li
        v-for="i in items"
        :key="i.path"
        v-arrange="i.path"
        :class="['cork-card', `cork-${i.kind}`, dropClass(i), { dragging: dragging === i.path }]"
        :style="docCard(i)?.label ? { '--label': labelColour(docCard(i)!.label!) } : undefined"
        :data-testid="`card:${i.path}`"
        :data-path="i.path"
        @keydown="nudge($event, i)"
      >
        <button type="button" class="cork-card-title" :title="i.kind === 'folder' ? S.openFolder(i.title) : S.open(i.title)" :data-testid="`card-open:${i.path}`" @click="openItem(i, $event)"><FileIcon class="cork-icon" :icon="i.icon" />{{ i.title }}</button>
        <template v-if="i.kind === 'document'">
          <textarea
            v-if="editing?.path === i.path && editing.field === 'synopsis'"
            v-model="draft"
            class="cork-synopsis-edit"
            rows="1"
            :style="editHeight ? { minHeight: `${editHeight + 6}px` } : undefined"
            :placeholder="S.synopsisPlaceholder"
            :data-testid="`card-synopsis-edit:${i.path}`"
            @blur="save(i, 'synopsis', draft)"
            @keydown.enter.exact.prevent="($event.target as HTMLTextAreaElement).blur()"
            @keydown.esc="editing = null"
          />
          <button v-else type="button" class="cork-synopsis" :data-testid="`card-synopsis:${i.path}`" @click="startEdit(i, 'synopsis', docCard(i)?.synopsis ?? null, $event)">
            <span v-if="docCard(i)?.synopsis">{{ docCard(i)!.synopsis }}</span>
            <span v-else class="cork-muted">{{ S.noSynopsis }}</span>
          </button>
          <footer class="cork-card-foot">
            <span v-if="docCard(i)?.label" class="cork-label">{{ docCard(i)!.label }}</span>
            <span v-if="docCard(i)?.status" class="cork-status">{{ docCard(i)!.status }}</span>
            <span class="cork-words">{{ S.words(docCard(i)?.words ?? 0, docCard(i)?.target ?? null) }}</span>
          </footer>
        </template>
        <template v-else-if="i.kind === 'folder'">
          <!-- A folder with text of its own (0147): its text's synopsis too. -->
          <p v-if="folderCard(i)?.synopsis" class="cork-synopsis cork-folder-synopsis" :data-testid="`card-synopsis:${i.path}`">{{ folderCard(i)!.synopsis }}</p>
          <p class="cork-muted">{{ S.folderCard(folderCard(i)?.documents ?? 0, folderCard(i)?.words ?? 0) }}</p>
        </template>
        <p v-else class="cork-muted">{{ S.file }}</p>
      </li>
    </ul>

    <!-- The outline: two lines for each: its title and its details in columns; below, its synopsis, indented. Edited in place. -->
    <div v-else v-board class="cork-rows" role="table">
      <div class="cork-rows-head" role="row">
        <span role="columnheader">{{ S.columns.title }}</span><span role="columnheader">{{ S.columns.label }}</span><span role="columnheader">{{ S.columns.status }}</span><span role="columnheader" class="num">{{ S.columns.words }}</span><span role="columnheader" class="num">{{ S.columns.target }}</span>
      </div>
      <div
        v-for="i in items"
        :key="i.path"
        v-arrange="i.path"
        :class="['cork-row', `cork-${i.kind}`, dropClass(i), { dragging: dragging === i.path }]"
        role="row"
        :data-testid="`row:${i.path}`"
        :data-path="i.path"
        @keydown="nudge($event, i)"
      >
        <span class="cork-row-title" role="cell">
          <span v-if="docCard(i)?.label" class="cork-dot" :style="{ background: labelColour(docCard(i)!.label!) }" :title="docCard(i)!.label!" />
          <button type="button" :data-testid="`row-open:${i.path}`" @click="openItem(i, $event)"><FileIcon class="cork-icon" :icon="i.icon" />{{ i.title }}</button>
        </span>
        <template v-if="i.kind === 'document'">
          <span role="cell"><input :value="fieldValue(i, 'label')" list="cork-labels" :aria-label="S.columns.label" :data-testid="`row-label:${i.path}`" @input="typed(i, 'label', ($event.target as HTMLInputElement).value)" @change="save(i, 'label', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'label', ($event.target as HTMLInputElement).value)" /></span>
          <span role="cell"><input :value="fieldValue(i, 'status')" list="cork-statuses" :aria-label="S.columns.status" :data-testid="`row-status:${i.path}`" @input="typed(i, 'status', ($event.target as HTMLInputElement).value)" @change="save(i, 'status', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'status', ($event.target as HTMLInputElement).value)" /></span>
          <span role="cell" class="num" :data-testid="`row-words:${i.path}`">{{ (docCard(i)?.words ?? 0).toLocaleString() }}</span>
          <span role="cell" class="num"><input class="num" :value="fieldValue(i, 'target')" inputmode="numeric" :aria-label="S.columns.target" :data-testid="`row-target:${i.path}`" @input="typed(i, 'target', ($event.target as HTMLInputElement).value)" @change="save(i, 'target', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'target', ($event.target as HTMLInputElement).value)" /></span>
          <span role="cell" class="cork-row-synopsis"><input :value="fieldValue(i, 'synopsis')" :placeholder="S.synopsisPlaceholder" :aria-label="S.columns.synopsis" :data-testid="`row-synopsis:${i.path}`" @input="typed(i, 'synopsis', ($event.target as HTMLInputElement).value)" @change="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" /></span>
        </template>
        <template v-else-if="i.kind === 'folder'">
          <span role="cell" />
          <span role="cell" />
          <span role="cell" class="num">{{ (folderCard(i)?.words ?? 0).toLocaleString() }}</span>
          <span role="cell" />
          <span role="cell" class="cork-row-synopsis cork-muted">{{ S.folderCard(folderCard(i)?.documents ?? 0, folderCard(i)?.words ?? 0) }}</span>
        </template>
        <template v-else>
          <span role="cell" class="cork-row-synopsis cork-muted">{{ S.file }}</span>
        </template>
      </div>
    </div>
    <datalist id="cork-labels"><option v-for="l in labels" :key="l" :value="l" /></datalist>
    <datalist id="cork-statuses"><option v-for="s in statuses" :key="s" :value="s" /></datalist>
  </div>
</template>

<style>
.cork { padding: var(--sp-14) var(--sp-20) var(--sp-30); }
.cork-head { display: flex; align-items: baseline; gap: var(--sp-12); flex-wrap: wrap; margin-bottom: 14px; }
.cork-head h2 { margin: 0; font-size: var(--fs-18); }
/* The folders above, from the workspace down: each shown here when clicked. */
.cork-crumbs { display: flex; align-items: baseline; gap: var(--sp-6); flex-wrap: wrap; min-width: 0; }
.cork-crumb { border: 0; background: none; padding: 0; font: inherit; font-size: var(--fs-15); color: var(--muted); cursor: pointer; }
.cork-crumb:hover { color: var(--text); text-decoration: underline; }
.cork-crumb-sep { color: var(--muted); }
.cork-summary { color: var(--muted); font-size: var(--fs-12); font-variant-numeric: tabular-nums; }
.cork-views { margin-left: auto; display: inline-flex; gap: 0; }
.cork-views button { border-radius: 0; font-size: var(--fs-12); padding: var(--sp-3) var(--sp-10); }
.cork-views button:first-child { border-radius: var(--r-6) 0 0 var(--r-6); }
.cork-views button:last-child { border-radius: 0 var(--r-6) var(--r-6) 0; }
.cork-views button[aria-pressed='true'] { background: var(--selected); font-weight: 600; }
.cork-empty, .cork-muted { color: var(--muted); }
.cork-muted { font-size: var(--fs-12); margin: 0; }
.cork-cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: var(--sp-14); }
.cork-card {
  position: relative; display: flex; flex-direction: column; gap: var(--sp-6); min-height: 150px; padding: var(--sp-10) var(--sp-12);
  background: var(--panel); border: 1px solid var(--border); border-top: 4px solid var(--label, var(--border)); border-radius: var(--r-6);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--text) 8%, transparent); cursor: grab;
}
/* A folder: a stack of cards, of its own colour, its name beside a folder's icon. */
.cork-card.cork-folder {
  background: color-mix(in srgb, var(--accent) 7%, var(--panel)); border-color: color-mix(in srgb, var(--accent) 30%, var(--border)); border-top-color: color-mix(in srgb, var(--accent) 45%, var(--border));
  box-shadow: 4px 4px 0 -1px var(--panel), 4px 4px 0 0 color-mix(in srgb, var(--accent) 30%, var(--border)), 8px 8px 0 -1px var(--panel), 8px 8px 0 0 color-mix(in srgb, var(--accent) 20%, var(--border));
  margin: 0 8px 8px 0;
}
.cork-card.cork-folder .cork-card-title { color: color-mix(in srgb, var(--accent) 70%, var(--text)); }
.cork-card.cork-file { background: none; border-style: dashed; min-height: 80px; }
.cork-icon { width: 14px; height: 14px; margin-right: 6px; vertical-align: -2px; color: var(--muted); flex: none; }
.cork-card.cork-folder .cork-icon, .cork-row.cork-folder .cork-icon { color: color-mix(in srgb, var(--accent) 70%, var(--text)); }
.cork-card.dragging, .cork-row.dragging { opacity: 0.45; }
.cork-card.drop-before::before, .cork-card.drop-after::after { content: ''; position: absolute; top: 0; bottom: 0; width: 3px; border-radius: var(--r-2); background: var(--accent); }
.cork-card.drop-before::before { left: -9px; }
.cork-card.drop-after::after { right: -9px; }
.cork-card-title { border: 0; background: none; padding: 0; text-align: left; font: inherit; font-weight: 600; cursor: pointer; color: var(--text); }
.cork-card-title:hover { text-decoration: underline; }
.cork-synopsis { flex: 1; border: 0; background: none; padding: 0; text-align: left; font: inherit; font-size: var(--fs-13); line-height: 1.4; color: var(--text); cursor: text; white-space: pre-wrap; overflow: hidden; }
/* Its field: where the synopsis was, its text not moving (the field's padding and border taken back by its margin), the card no taller. */
.cork-synopsis-edit {
  flex: 1; box-sizing: border-box; min-height: 0; margin: -3px -5px; padding: var(--sp-2) var(--sp-4); border: 1px solid var(--border); border-radius: var(--r-4);
  background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-13); line-height: 1.4; resize: none;
}
.cork-card-foot { display: flex; gap: var(--sp-8); flex-wrap: wrap; align-items: baseline; font-size: var(--fs-11); color: var(--muted); }
.cork-label { color: var(--text); }
.cork-words { margin-left: auto; font-variant-numeric: tabular-nums; }
.cork-rows { font-size: var(--fs-13); }
.cork-rows-head, .cork-row { display: grid; grid-template-columns: minmax(12em, 3fr) minmax(8em, 2fr) minmax(8em, 2fr) 6em 7em; column-gap: var(--sp-10); align-items: center; }
.cork-rows-head { font-size: var(--fs-11); font-weight: 600; color: var(--muted); padding: var(--sp-4) var(--sp-6); border-bottom: 1px solid var(--border); }
.cork-row { padding: var(--sp-4) var(--sp-6) var(--sp-6); border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); cursor: grab; position: relative; }
/* A folder's row: tinted, its name in the folder's colour. */
.cork-row.cork-folder { background: color-mix(in srgb, var(--accent) 6%, transparent); }
.cork-row.cork-folder .cork-row-title button { color: color-mix(in srgb, var(--accent) 70%, var(--text)); }
.cork-rows .num { text-align: right; font-variant-numeric: tabular-nums; }
.cork-rows input { width: 100%; box-sizing: border-box; border: 1px solid transparent; background: none; font: inherit; padding: var(--sp-2) var(--sp-4); }
.cork-rows input:hover, .cork-rows input:focus { border-color: var(--border); background: var(--panel); }
.cork-rows input.num { text-align: right; }
/* The synopsis: a second line of its own, under the title, indented. */
.cork-row-synopsis { grid-column: 1 / -1; padding-left: var(--sp-22); }
.cork-row-synopsis input { color: var(--muted); font-size: var(--fs-12); }
.cork-row-synopsis input:focus { color: var(--text); }
.cork-row-synopsis.cork-muted { padding-top: var(--sp-2); }
.cork-row-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cork-row-title button { border: 0; background: none; padding: 0; font: inherit; font-weight: 600; cursor: pointer; color: var(--text); }
.cork-row-title button:hover { text-decoration: underline; }
.cork-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 6px; }
.cork-row.drop-before { box-shadow: inset 0 2px 0 var(--accent); }
.cork-row.drop-after { box-shadow: inset 0 -2px 0 var(--accent); }
/* A narrow pane (a phone's, 0348): two cards a row, as a board of index cards is, each no taller than it needs; one
   card a row was a screen of three, mostly empty. */
@container (max-width: 480px) {
  .cork-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-10); }
  .cork-card { min-height: 110px; padding: var(--sp-8) var(--sp-10); }
  .cork-card-title { overflow-wrap: anywhere; }
  /* The outline's five columns were 41em at least, wider than a phone: the title a line of its own, its details in
     four columns under it, the synopsis under those. */
  .cork-rows-head, .cork-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 4em 5em; row-gap: var(--sp-2); }
  .cork-rows-head > :first-child, .cork-row-title { grid-column: 1 / -1; }
  .cork-row-synopsis { padding-left: 0; }
}
/* A touch screen: no hover to show where the outline's fields are, so they are shown faintly. */
@media (hover: none) {
  .cork-rows input { border-color: color-mix(in srgb, var(--border) 70%, transparent); border-radius: var(--r-4); }
}
</style>
