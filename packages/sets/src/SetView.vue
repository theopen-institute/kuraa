<script setup lang="ts">
// A document set as a list (0142): a row for each of its documents, in the
// folder's order (or a sort's), those every filter holds for: its title, its
// properties in the set's order, the title among them where the set puts it
// (0144), all in one grid, each column lined up; its text below. Each value is
// the document's own field, else the set's default, its placeholder (taken, not
// written; 0278); a value set here is written into the document's header, open
// or not, and only then. A row's ↗ (or its text) opens the document; a new one is added at
// the foot by its title, given what the filters set (0278). Rows are dragged to arrange them, or moved by Alt+↑/↓
// (the folder's order, the file tree's too), while no sort is chosen; and dragged out, as the file tree's rows are
// (by a row's title, its grip until it is clicked to type in): onto the tree, out of the set. Those added here stay at
// the foot, above where they were typed, until the list is sorted, filtered or arranged again (0388).
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Directive } from 'vue';
import { draggable, dropTargetForElements, monitorForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/utils/combine';
import { attachClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/attach-closest-edge';
import { extractClosestEdge } from '@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge/extract-closest-edge';
import { FILE_DRAG, openIn, type FolderTabFrame, type NavigationFile, type PageContext } from '@kuraa-writer/feature-kit/client';
import { buildTree, placeName, type Folder } from '@kuraa-writer/feature-kit/workspace';
import { isInnate, type DocumentSet, type Filter, type Property } from './set.js';
import { filtered, isFinished, parseInput, shown, sorted, usedValues, valueOf, type SetItem } from './values.js';
import SetColumns from './SetColumns.vue';
import SetFilters from './SetFilters.vue';
import SetSort from './SetSort.vue';
import { ADD_ITEM, SAVE_SET, SET } from './routes.js';
import { setKnown } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: FolderTabFrame }>();
const ctx = props.ctx;
const tab = props.tab;
/** Navigation's own: the files as it shows them, and what is done to them there. */
const nav = tab.navigation;
const folder = tab.folder();
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, their titles, the folder's order), asked again when it says they changed.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const stopChange = nav.onChange(() => {
  files.value = nav.files();
  changes.value++;
  void load();
});

/** The set and its documents, as the host says (undefined: not yet said; null: the folder is not a set). */
const set = shallowRef<DocumentSet | null | undefined>(undefined);
const items = shallowRef<SetItem[]>([]);
let asked = 0;
let first = true;
async function load() {
  const n = ++asked;
  try {
    const r = await ctx.route(SET, { query: { folder } });
    if (n !== asked) return;
    // While the set's own changes are on their way, what is shown is what was asked for.
    if (!saving) set.value = r.set;
    items.value = withWriting(r.items);
    // A set with no columns yet (one just made): its columns, to choose them.
    if (first && r.set && !r.set.properties.length) showColumns.value = true;
    first = false;
  } catch (e) {
    if (n === asked) ctx.notify(ctx.explain(e).text, 'warn');
  }
}
const stopMessage = ctx.onMessage(() => void load());
void load();
onBeforeUnmount(() => {
  stopChange();
  stopMessage();
  asked++;
  clearTimeout(saveTimer);
});

// The set's own changes (its columns, filters, sort): shown at once, kept one at a time, a typed value a moment later.
let saving = 0;
let pending: Partial<{ properties: Property[]; list: Partial<DocumentSet['list']> }> = {};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve();
function change(patch: { properties?: Property[]; list?: Partial<DocumentSet['list']> }, now = true) {
  const s = set.value;
  if (!s) return;
  set.value = { ...s, ...(patch.properties ? { properties: patch.properties } : {}), list: { ...s.list, ...patch.list } };
  pending = { ...pending, ...(patch.properties ? { properties: patch.properties } : {}), list: { ...pending.list, ...patch.list } };
  clearTimeout(saveTimer);
  if (now) flush();
  else saveTimer = setTimeout(flush, 700);
}
function flush() {
  const body = pending;
  pending = {};
  if (!body.properties && !body.list) return;
  saving++;
  chain = chain.then(async () => {
    try {
      await ctx.route(SAVE_SET, { body: { folder, ...body } });
    } catch (e) {
      ctx.notify(S.saveFailed(ctx.explain(e).text), 'warn');
    } finally {
      saving--;
      if (!saving) void load();
    }
  });
}

/** The order of the folder's files and folders, as the file tree has it. */
const names = computed(() => {
  void changes.value;
  let dir: Folder<NavigationFile> | undefined = buildTree(files.value, (f) => nav.order(f));
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  return (dir?.children ?? []).map((c) => c.name);
});
const navTitle = computed(() => new Map(files.value.map((f) => [f.path, f.title ?? null])));
/** A document's title: its header's, else as navigation has it, else its file's name without its extension. */
const titleOf = (i: SetItem) => i.title ?? navTitle.value.get(i.path) ?? nameOf(i.path).replace(/\.[^.]+$/, '');

/** Its documents in the folder's order (those it does not name, after). */
const ordered = computed(() => {
  const at = new Map(names.value.map((n, i) => [n, i]));
  return [...items.value].sort((a, b) => (at.get(nameOf(a.path)) ?? 1e9) - (at.get(nameOf(b.path)) ?? 1e9) || a.path.localeCompare(b.path));
});
/** Those every filter holds for, in order, finished or not. */
const kept = computed(() => {
  const s = set.value;
  if (!s) return [];
  return sorted(filtered(ordered.value, s.list.filters, s.properties, titleOf), s.list.sort, s.properties, titleOf);
});
/** Whether a document is finished (0165): a checkbox that says so checked. */
const finished = (i: SetItem) => isFinished(i, set.value?.properties ?? []);
/** How many of those kept are finished: said at the list's foot, to show or hide them. */
const finishedCount = computed(() => kept.value.filter(finished).length);
const hideFinished = computed(() => set.value?.list.hideFinished === true);
/**
 * The documents added here by their titles (0388), in the order they were: shown at the foot, above the field they
 * were typed in, wherever the list's order would put them, so each is seen as it is added and its fields filled in
 * from there; until the list is sorted, filtered or arranged again, or left.
 */
const fresh = ref<string[]>([]);
const conditions = computed(() => JSON.stringify([set.value?.list.sort ?? null, set.value?.list.filters ?? []]));
watch(conditions, () => {
  if (fresh.value.length) fresh.value = [];
});
const isFresh = (i: SetItem) => fresh.value.includes(i.path);
/** The rows shown: those kept, the finished ones too unless the list hides them; those added here last. */
const rows = computed(() => {
  const shown = hideFinished.value ? kept.value.filter((i) => !finished(i)) : kept.value;
  if (!fresh.value.length) return shown;
  const at = new Map(fresh.value.map((p, n) => [p, n]));
  const added = shown.filter((i) => at.has(i.path)).sort((a, b) => at.get(a.path)! - at.get(b.path)!);
  return [...shown.filter((i) => !at.has(i.path)), ...added];
});
const properties = computed(() => set.value?.properties ?? []);
/** How many columns come before the title (more than there are: it comes last). */
const titleAt = computed(() => Math.min(set.value?.list.titleAt ?? 0, properties.value.length));
/** The columns in the list's order: each property, and the title (null) where the set puts it. */
const columns = computed<(Property | null)[]>(() => [...properties.value.slice(0, titleAt.value), null, ...properties.value.slice(titleAt.value)]);
/**
 * One grid for the whole list, its rows sharing its columns (subgrid), so each column lines up from the heading down:
 * each property's as wide as its heading or its widest value (0278; a long text's no wider than 20em), the title
 * taking what is left, then ↗.
 */
const width = (p: Property | null) => (!p ? 'minmax(12em, 1fr)' : p.type === 'checkbox' || isInnate(p.key) ? 'max-content' : 'fit-content(20em)');
const grid = computed(() => ({ gridTemplateColumns: [...columns.value.map(width), '26px'].join(' ') }));
/** The title's column, as the grid counts (from 1): where a document's text starts below it, and a new one's title is typed. */
const titleColumn = computed(() => titleAt.value + 1);

const title = computed(() => (folder ? nameOf(folder) : nav.workspaceName() || S.top));
/** The folders above it, each to show here instead; not the whole workspace (0167): navigation is the way to that. */
const above = computed(() => {
  const parts = folder ? folder.split('/') : [];
  return parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }));
});
const views = computed(() => tab.folderViews());
const summary = computed(() => S.summary(items.value.length, rows.value.length));

// The toolbar's parts, open or not.
const showFilters = ref(false);
const showColumns = ref(false);
const showSort = ref(false);
function updateFilters(filters: Filter[], now: boolean) {
  change({ list: { filters } }, now);
}
/**
 * The columns changed: a column taken away takes its filters and its sort with it (they could do nothing, and its
 * heading, to undo them from, is gone); the documents' fields stay as they are.
 */
function updateColumns(p: { properties?: Property[]; titleAt?: number; body?: boolean }) {
  const s = set.value;
  if (!s) return;
  const list: Partial<DocumentSet['list']> = p.body !== undefined ? { body: p.body } : {};
  if (p.titleAt !== undefined) list.titleAt = p.titleAt;
  if (p.properties) {
    const keys = new Set(['title', 'body', ...p.properties.map((x) => x.key)]);
    if (s.list.filters.some((f) => !keys.has(f.key))) list.filters = s.list.filters.filter((f) => keys.has(f.key));
    if (s.list.sort && !keys.has(s.list.sort.key)) list.sort = null;
  }
  change({ ...(p.properties ? { properties: p.properties } : {}), list });
}
const sortName = computed(() => {
  const s = set.value?.list.sort;
  if (!s) return null;
  return s.key === 'title' ? S.title : properties.value.find((p) => p.key === s.key)?.name ?? s.key;
});
/** A column's heading clicked: sorted by it, the other way, then the folder's order again. */
function sortBy(key: string) {
  const s = set.value?.list.sort;
  change({ list: { sort: s?.key !== key ? { key, descending: false } : !s.descending ? { key, descending: true } : null } });
}
const sortMark = (key: string) => (set.value?.list.sort?.key === key ? (set.value.list.sort.descending ? ' ▼' : ' ▲') : '');
const ariaSort = (key: string) => (set.value?.list.sort?.key === key ? (set.value.list.sort.descending ? 'descending' : 'ascending') : undefined);

// A document's values: shown at once as set, the host's word following.
/**
 * The values set here that the host has not yet said it wrote, by path, then key. A list answering meanwhile (asked
 * before the value was set, or read by the host before it had it) is shown with them laid over it, so it never puts
 * back the value they replace (a box just checked, unchecked again until the next list).
 */
const writing = new Map<string, Map<string, { value: unknown; n: number }>>();
let written = 0;
/** An item with a value set: none (null, '', []) takes the field away. */
function withValue(x: SetItem, key: string, value: unknown): SetItem {
  const fields = { ...x.fields };
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) delete fields[key];
  else fields[key] = value;
  return { ...x, fields, ...(key === 'title' ? { title: typeof value === 'string' && value ? value : null } : {}) };
}
/** A list as the host said it, with the values still being written laid over it. */
function withWriting(list: SetItem[]): SetItem[] {
  if (!writing.size) return list;
  return list.map((x) => [...(writing.get(x.path) ?? [])].reduce((y, [key, w]) => withValue(y, key, w.value), x));
}
async function setField(i: SetItem, key: string, value: unknown) {
  const n = ++written;
  writing.set(i.path, (writing.get(i.path) ?? new Map()).set(key, { value, n }));
  items.value = items.value.map((x) => (x.path === i.path ? withValue(x, key, value) : x));
  try {
    await ctx.service('kuraa.documents').setHeader(i.path, { [key]: value ?? null });
  } catch (e) {
    ctx.notify(S.saveFailed(ctx.explain(e).text), 'warn');
  } finally {
    // Unless set again since: the host's word from here on, written or not.
    const w = writing.get(i.path);
    if (w?.get(key)?.n === n) w.delete(key);
    if (w && !w.size) writing.delete(i.path);
  }
  void load();
}

/** What is typed in a row's fields, by `path|key`, until it is saved: drawn in place of the document's, so a redraw never takes it away. */
const drafts = ref<Record<string, string>>({});
const draftKey = (i: SetItem, key: string) => `${i.path}|${key}`;
function typed(i: SetItem, key: string, text: string) {
  drafts.value = { ...drafts.value, [draftKey(i, key)]: text };
}
function forgetDraft(i: SetItem, key: string) {
  const next = { ...drafts.value };
  delete next[draftKey(i, key)];
  drafts.value = next;
}
const cell = (i: SetItem, p: Property) => valueOf(i, p);
/**
 * A default stands in its field as a placeholder (0278), not as its text: the field is empty to type in. A date's
 * field shows no placeholder, so a date's default is its text, faint.
 */
const asPlaceholder = (i: SetItem, p: Property) => cell(i, p).imputed && p.type !== 'date';
function fieldText(i: SetItem, p: Property): string {
  const k = draftKey(i, p.key);
  return k in drafts.value ? drafts.value[k]! : asPlaceholder(i, p) ? '' : shown(cell(i, p).value);
}
/** An innate column's value as it reads (0166): a moment here, as this place writes one, or who; '' for none. */
function innateText(i: SetItem, p: Property): string {
  const v = cell(i, p).value;
  if (typeof v !== 'string' || !v) return '';
  return p.type === 'date' ? new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : v;
}
function saveField(i: SetItem, p: Property, text: string) {
  forgetDraft(i, p.key);
  const was = cell(i, p);
  const next = parseInput(text, p.type);
  // Unchanged, or the default left as it was (its field left empty): nothing written.
  if (JSON.stringify(next) === JSON.stringify(was.value) || (was.imputed && next === null)) return;
  void setField(i, p.key, next);
}
function titleText(i: SetItem): string {
  const k = draftKey(i, 'title');
  return k in drafts.value ? drafts.value[k]! : titleOf(i);
}
function saveTitle(i: SetItem, text: string) {
  forgetDraft(i, 'title');
  const next = text.trim().replace(/\s+/g, ' ');
  if (!next || next === titleOf(i)) return;
  void setField(i, 'title', next);
}
/**
 * Enter: what is typed kept (the field left). In a field with choices offered (a choice's, tags'), Enter first takes
 * the one the arrows went to, as the browser does: left a moment after, with it (0278).
 */
function enter(e: KeyboardEvent) {
  const el = e.target as HTMLInputElement;
  if (el.list) {
    setTimeout(() => el.blur());
    return;
  }
  e.preventDefault();
  el.blur();
}
function revert(e: Event, i: SetItem, key: string) {
  forgetDraft(i, key);
  (e.target as HTMLElement).blur();
}
const optionsOf = (p: Property) => (p.type === 'select' || p.type === 'tags' ? usedValues(items.value, p.key, p.type, p.options) : []);

// A new document, by its title, at the foot: the field kept for the next.
const newTitle = ref('');
const newField = ref<HTMLInputElement | null>(null);
const adding = ref(false);
async function addItem() {
  const t = newTitle.value.trim();
  if (!t || adding.value) return;
  adding.value = true;
  try {
    // The conditions as shown, a value typed into one a moment ago too: the host gives the new one what they set (0278).
    clearTimeout(saveTimer);
    flush();
    await chain;
    const { path } = await ctx.route(ADD_ITEM, { body: { folder, title: t } });
    newTitle.value = '';
    fresh.value = [...fresh.value.filter((p) => p !== path), path];
    ctx.files.changed();
    await load();
    // The field again where it is seen, the row just added above it (enabled again first, so it takes the focus).
    adding.value = false;
    await nextTick();
    newField.value?.focus();
    newField.value?.scrollIntoView({ block: 'nearest' });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  } finally {
    adding.value = false;
  }
}

/** ↑ in the field for a new document, nothing typed in it: to the row above it, its title, to fill that row in. */
function toRowAbove(e: KeyboardEvent) {
  if (newTitle.value || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const last = rows.value.at(-1);
  const input = last && (e.currentTarget as HTMLElement).closest('.set-rows')?.querySelector<HTMLInputElement>(`[data-testid="set-item-title:${CSS.escape(last.path)}"]`);
  if (!input) return;
  e.preventDefault();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

async function makeAgain() {
  try {
    await ctx.route(SAVE_SET, { body: { folder } });
    setKnown(ctx, folder, true);
    await load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

// Arranging, while no sort is chosen: a row dragged above or below another, or moved by Alt+↑/↓ past the row shown
// above or below it (rows filtered out keep their places among the rest).
const arrangeable = computed(() => !set.value?.list.sort);
// The drag is Pragmatic drag and drop's (0161): what is dragged is kept in the page, by this list, so only its own
// rows are taken; the row last pointed at stays where it lands while the pointer is between two (sticky), as long as
// it is on the list (a drop target itself, for that). A row carries a file's drag too (FILE_DRAG), sorted or not, so
// what takes the file tree's takes it: the tree (out of the set, to where it is dropped), a pane, a document's text.
const list = Symbol('set');
const dragging = ref<string | null>(null);
const dropAt = ref<{ path: string; side: 'before' | 'after' } | null>(null);
const ours = (data: Record<string | symbol, unknown>) => data.set === list && typeof data.path === 'string';
const pathOf = new WeakMap<HTMLElement, string>();
const stops = new WeakMap<HTMLElement, () => void>();
/** A row, attached to the drag as it is drawn, let go of as it goes. */
const vArrange: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    pathOf.set(el, value);
    stops.set(el, combine(
      draggable({ element: el, getInitialData: () => ({ set: list, kind: FILE_DRAG, path: pathOf.get(el) }) }),
      dropTargetForElements({
        element: el,
        canDrop: ({ source }) => arrangeable.value && ours(source.data) && source.data.path !== pathOf.get(el),
        getIsSticky: () => true,
        getData: ({ input, element }) => attachClosestEdge({ path: pathOf.get(el) }, { input, element, allowedEdges: ['top', 'bottom'] }),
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
/** The rows together: a drop between two lands by the one last pointed at; off them, nowhere. */
const vRows: Directive<HTMLElement> = {
  mounted(el) {
    stops.set(el, dropTargetForElements({ element: el, canDrop: ({ source }) => ours(source.data) }));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/** Not from a row's field, where dragging selects its text (not its title's until it is clicked: editTitle). */
function fromField(e: DragEvent) {
  if ((e.target as HTMLElement).closest('input, select, textarea')) e.preventDefault();
}
/** Where the drag would land now: above or below the row it is over (or was last). */
function landing(targets: { data: Record<string | symbol, unknown> }[]): { path: string; side: 'before' | 'after' } | null {
  const target = targets.find((t) => t.data.path !== undefined)?.data;
  const edge = target && extractClosestEdge(target);
  return target && edge ? { path: target.path as string, side: edge === 'top' ? 'before' : 'after' } : null;
}
function showDrop(at: { path: string; side: 'before' | 'after' } | null) {
  if (at?.path !== dropAt.value?.path || at?.side !== dropAt.value?.side) dropAt.value = at;
}
const stopDrag = monitorForElements({
  canMonitor: ({ source }) => ours(source.data),
  onDragStart: ({ source }) => {
    dragging.value = source.data.path as string;
  },
  onDrag: ({ location }) => showDrop(landing(location.current.dropTargets)),
  onDropTargetChange: ({ location }) => showDrop(landing(location.current.dropTargets)),
  onDrop: ({ source, location }) => {
    const at = landing(location.current.dropTargets);
    dragging.value = null;
    dropAt.value = null;
    if (!at || !arrangeable.value) return;
    fresh.value = [];
    void nav.place(source.data.path as string, folder, placeBeside(nameOf(source.data.path as string), nameOf(at.path), at.side));
  },
});
onBeforeUnmount(stopDrag);
/** The folder's names, `name` put before or after another. */
function placeBeside(name: string, by: string, side: 'before' | 'after'): string[] {
  const others = names.value.filter((n) => n !== name);
  const before = side === 'before' ? by : others[others.indexOf(by) + 1] ?? null;
  return placeName(names.value, name, before);
}
function nudge(e: KeyboardEvent, i: SetItem) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  if (!arrangeable.value) return;
  const at = rows.value.findIndex((r) => r.path === i.path);
  const other = rows.value[at + (e.key === 'ArrowUp' ? -1 : 1)];
  if (!other) return;
  fresh.value = [];
  void nav.place(i.path, folder, placeBeside(nameOf(i.path), nameOf(other.path), e.key === 'ArrowUp' ? 'before' : 'after'));
}
/**
 * A row's title, clicked: typed in, the caret where it was clicked. Until then it is the row's grip, to drag it (its
 * field takes no pointer, so a drag from it is the row's, not a selection of its text), so nothing else on the screen
 * is needed to drag a document out of the set.
 */
function editTitle(e: MouseEvent) {
  const input = (e.currentTarget as HTMLElement).querySelector('input');
  if (!input || document.activeElement === input) return;
  input.focus();
  const at = caretAt(input, e.clientX);
  input.setSelectionRange(at, at);
}
let measure: CanvasRenderingContext2D | null = null;
/** Where in a field's text a point across it falls: the nearest place between two characters, by their widths. */
function caretAt(input: HTMLInputElement, clientX: number): number {
  const v = input.value;
  measure ??= document.createElement('canvas').getContext('2d');
  if (!measure) return v.length;
  const s = getComputedStyle(input);
  measure.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
  const x = clientX - input.getBoundingClientRect().left - parseFloat(s.borderLeftWidth) - parseFloat(s.paddingLeft) + input.scrollLeft;
  let best = 0;
  let off = Math.abs(x);
  let at = 0;
  for (const ch of v) {
    at += ch.length;
    const d = Math.abs(measure.measureText(v.slice(0, at)).width - x);
    if (d > off) break;
    best = at;
    off = d;
  }
  return best;
}
const dropClass = (i: SetItem) => (dropAt.value?.path === i.path ? `drop-${dropAt.value.side}` : '');
</script>

<template>
  <div class="set" data-testid="set-view">
    <header class="set-head">
      <nav class="set-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="set-crumb" :data-testid="`set-crumb:${c.path}`" @click="nav.showFolder(c.path)">{{ c.name }}</button>
          <span class="set-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="set-title">{{ title }}</h2>
      </nav>
      <span v-if="set" class="set-summary" data-testid="set-summary">{{ summary }}</span>
      <span v-if="views.length > 1" class="set-views">
        <button
          v-for="v in views"
          :key="v.key"
          type="button"
          :aria-pressed="v.key === tab.viewKey()"
          :data-testid="`set-view:${v.key}`"
          @click="nav.showFolder(folder, v.key)"
        >{{ v.label }}</button>
      </span>
    </header>

    <p v-if="set === null" class="set-muted">
      {{ S.notASet }} <button type="button" data-testid="set-make-again" @click="makeAgain">{{ S.makeAgain }}</button>
    </p>

    <template v-else-if="set">
      <div class="set-tools">
        <button type="button" :aria-expanded="showFilters" :class="{ on: set.list.filters.length }" data-testid="set-filter-toggle" @click="showFilters = !showFilters">{{ S.filters(set.list.filters.length) }}</button>
        <button type="button" :aria-expanded="showColumns" data-testid="set-columns-toggle" @click="showColumns = !showColumns">{{ S.columns }}</button>
        <button type="button" :aria-expanded="showSort" :class="{ on: sortName }" data-testid="set-sort-toggle" @click="showSort = !showSort">{{ S.sort(sortName) }}{{ sortMark(set.list.sort?.key ?? '') }}</button>
      </div>
      <SetFilters v-if="showFilters" :set="set" :items="items" @update="updateFilters" />
      <SetSort v-if="showSort" :set="set" @update="(sort) => change({ list: { sort } })" />
      <SetColumns v-if="showColumns" :set="set" :items="items" @update="updateColumns" />

      <div v-rows :class="['set-rows', { arrangeable }]" role="table" :style="grid" :aria-label="title" :title="arrangeable ? S.dragHint : S.sortedHint">
        <div class="set-row set-rows-head" role="row" data-testid="set-head">
          <template v-for="p in columns" :key="p?.key ?? ' title'">
            <span v-if="!p" role="columnheader" :aria-sort="ariaSort('title')">
              <button type="button" :title="S.sortHeader(S.title)" data-testid="set-head:title" @click="sortBy('title')">{{ S.title }}{{ sortMark('title') }}</button>
            </span>
            <span v-else role="columnheader" :class="{ num: p.type === 'number', check: p.type === 'checkbox' }" :aria-sort="ariaSort(p.key)">
              <button type="button" :title="S.sortHeader(p.name)" :data-testid="`set-head:${p.key}`" @click="sortBy(p.key)">{{ p.name }}{{ sortMark(p.key) }}</button>
            </span>
          </template>
          <span role="columnheader" />
        </div>

        <div
          v-for="i in rows"
          :key="i.path"
          v-arrange="i.path"
          :class="['set-row', dropClass(i), { dragging: dragging === i.path, finished: finished(i), fresh: isFresh(i) }]"
          :title="isFresh(i) ? S.fresh : undefined"
          role="row"
          :data-testid="`set-row:${i.path}`"
          :data-path="i.path"
          @keydown="nudge($event, i)"
          @dragstart="fromField"
          @contextmenu.prevent="nav.fileMenu(i.path, { x: $event.clientX, y: $event.clientY })"
        >
          <template v-for="p in columns" :key="p?.key ?? ' title'">
            <span v-if="!p" role="cell" class="set-cell set-item-title" @click="editTitle">
              <input
                :value="titleText(i)"
                :aria-label="S.title"
                :data-testid="`set-item-title:${i.path}`"
                @input="typed(i, 'title', ($event.target as HTMLInputElement).value)"
                @change="saveTitle(i, ($event.target as HTMLInputElement).value)"
                @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                @keydown.esc="revert($event, i, 'title')"
              />
            </span>
            <span v-else role="cell" :class="['set-cell', { num: p.type === 'number', 'set-check': p.type === 'checkbox', 'set-imputed': cell(i, p).imputed }]" :title="cell(i, p).imputed && cell(i, p).value !== null ? S.imputed(p.name) : undefined">
              <span
                v-if="isInnate(p.key)"
                class="set-innate"
                :title="innateText(i, p) ? undefined : S.notCommitted"
                :data-testid="`set-innate:${i.path}:${p.key}`"
              >{{ innateText(i, p) }}</span>
              <input
                v-else-if="p.type === 'checkbox'"
                type="checkbox"
                :checked="cell(i, p).value === true"
                :aria-label="`${p.name}: ${titleOf(i)}`"
                :data-testid="`set-check:${i.path}:${p.key}`"
                @change="setField(i, p.key, ($event.target as HTMLInputElement).checked)"
              />
              <input
                v-else
                :type="p.type === 'date' ? 'date' : 'text'"
                :value="fieldText(i, p)"
                :placeholder="asPlaceholder(i, p) ? shown(cell(i, p).value) : undefined"
                :inputmode="p.type === 'number' ? 'decimal' : undefined"
                :list="optionsOf(p).length ? `set-options-${p.key}` : undefined"
                :aria-label="`${p.name}: ${titleOf(i)}`"
                :data-testid="`set-field:${i.path}:${p.key}`"
                @input="typed(i, p.key, ($event.target as HTMLInputElement).value)"
                @change="saveField(i, p, ($event.target as HTMLInputElement).value)"
                @keydown.enter="enter"
                @keydown.esc="revert($event, i, p.key)"
              />
              <button
                v-if="!cell(i, p).imputed && p.type !== 'checkbox' && !isInnate(p.key)"
                type="button"
                class="set-x set-clear"
                :title="S.clear(p.name, shown(p.default))"
                :aria-label="S.clear(p.name, shown(p.default))"
                :data-testid="`set-clear:${i.path}:${p.key}`"
                @click="setField(i, p.key, null)"
              >×</button>
            </span>
          </template>
          <span role="cell" class="set-cell">
            <button type="button" class="set-open" :title="S.open(titleOf(i))" :aria-label="S.open(titleOf(i))" :data-testid="`set-open:${i.path}`" @click="nav.open(i.path, { in: openIn($event) })">↗</button>
          </span>
          <button
            v-if="set.list.body"
            type="button"
            class="set-body"
            :style="{ gridColumn: `${titleColumn} / -1` }"
            :title="S.bodyOpen"
            :data-testid="`set-body:${i.path}`"
            @click="nav.open(i.path, { in: openIn($event) })"
          ><span v-if="i.body">{{ i.body }}</span><span v-else class="set-muted">{{ S.noBody }}</span></button>
        </div>

        <p v-if="!items.length" class="set-muted set-empty">{{ S.empty }}</p>
        <p v-else-if="!rows.length" class="set-muted set-empty" data-testid="set-none-shown">{{ finishedCount ? S.allFinished : S.noneShown }}</p>

        <form class="set-row set-new" @submit.prevent="addItem">
          <input ref="newField" v-model="newTitle" :style="{ gridColumn: `${titleColumn} / span 1` }" :placeholder="S.newItem" :aria-label="S.newItemLabel" :disabled="adding" data-testid="set-new" @keydown.up="toRowAbove" />
        </form>
      </div>
      <p v-if="finishedCount" class="set-finished" data-testid="set-finished">
        {{ S.finishedCount(finishedCount) }} ·
        <button type="button" class="set-link" data-testid="set-finished-toggle" @click="change({ list: { hideFinished: !hideFinished } })">{{ hideFinished ? S.showFinished : S.hideFinished }}</button>
      </p>
      <datalist v-for="p in properties.filter((x) => optionsOf(x).length)" :id="`set-options-${p.key}`" :key="p.key"><option v-for="o in optionsOf(p)" :key="o" :value="o" /></datalist>
    </template>
  </div>
</template>

<style>
.set { padding: var(--sp-14) var(--sp-20) var(--sp-30); font-size: var(--fs-13); }
.set-head { display: flex; align-items: baseline; gap: var(--sp-12); flex-wrap: wrap; margin-bottom: 10px; }
.set-head h2 { margin: 0; font-size: var(--fs-18); }
.set-crumbs { display: flex; align-items: baseline; gap: var(--sp-6); flex-wrap: wrap; min-width: 0; }
.set-crumb { border: 0; background: none; padding: 0; font: inherit; font-size: var(--fs-15); color: var(--muted); cursor: pointer; }
.set-crumb:hover { color: var(--text); text-decoration: underline; }
.set-crumb-sep, .set-muted, .set-summary { color: var(--muted); }
.set-summary { font-size: var(--fs-12); font-variant-numeric: tabular-nums; }
.set-views { margin-left: auto; display: inline-flex; }
.set-views button { border-radius: 0; font-size: var(--fs-12); padding: var(--sp-3) var(--sp-10); }
.set-views button:first-child { border-radius: var(--r-6) 0 0 var(--r-6); }
.set-views button:last-child { border-radius: 0 var(--r-6) var(--r-6) 0; }
.set-views button[aria-pressed='true'] { background: var(--selected); font-weight: 600; }
.set-tools { display: flex; gap: var(--sp-8); align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
.set-tools > button { font-size: var(--fs-12); padding: var(--sp-3) var(--sp-10); }
.set-tools > button.on, .set-tools > button[aria-expanded='true'] { background: var(--selected); }
.set-chip { display: inline-flex; align-items: center; gap: var(--sp-4); font-size: var(--fs-12); padding: var(--sp-2) var(--sp-4) var(--sp-2) var(--sp-8); border: 1px solid var(--border); border-radius: var(--r-10); background: var(--panel); color: var(--text); cursor: default; }
button.set-chip { cursor: pointer; padding-right: var(--sp-8); }
.set-x { border: 0; background: none; padding: 0 var(--sp-4); font: inherit; line-height: 1; color: var(--muted); cursor: pointer; }
.set-x:hover:not(:disabled) { color: var(--text); }
.set-x:disabled { opacity: 0.35; cursor: default; }
.set-link { border: 0; background: none; padding: var(--sp-2) 0; font: inherit; font-size: var(--fs-12); color: var(--accent); cursor: pointer; justify-self: start; }
.set-filters, .set-sort, .set-columns { display: grid; gap: var(--sp-6); margin: 0 0 10px; padding: var(--sp-10) var(--sp-12); border: 1px solid var(--border); border-radius: var(--r-6); background: var(--panel); }
.set-filter, .set-column { display: flex; gap: var(--sp-6); align-items: center; flex-wrap: wrap; }
.set-filter-word { width: 3.5em; color: var(--muted); font-size: var(--fs-12); }
.set-filters select, .set-filters input, .set-sort select, .set-columns select, .set-columns input:not([type='checkbox']) { font: inherit; font-size: var(--fs-12); padding: var(--sp-2) var(--sp-4); }
.set-help { margin: 0 0 4px; font-size: var(--fs-12); color: var(--muted); }
.set-column-name { width: 12em; }
.set-column-default { display: inline-flex; gap: var(--sp-4); align-items: center; font-size: var(--fs-12); color: var(--muted); }
.set-column-default input { width: 9em; }
.set-column-options { flex: 1; min-width: 10em; }
.set-column-tools { margin-left: auto; display: inline-flex; }
.set-column-title > .set-column-name { font-weight: 600; padding: var(--sp-2) var(--sp-4); }
.set-column-title > .set-help { margin: 0; }
.set-x-space { visibility: hidden; }
.set-column-new { padding-top: var(--sp-6); border-top: 1px solid color-mix(in srgb, var(--border) 60%, transparent); }
.set-column-new button { font-size: var(--fs-12); padding: var(--sp-2) var(--sp-10); }
.set-problem { color: var(--warn); font-size: var(--fs-12); }
.set-found { display: flex; gap: var(--sp-6); flex-wrap: wrap; align-items: center; }
.set-found-head { font-size: var(--fs-12); color: var(--muted); margin-right: 4px; }
.set-body-toggle, .set-column-finishes { display: inline-flex; gap: var(--sp-6); align-items: center; font-size: var(--fs-12); }

.set-rows { display: grid; column-gap: var(--sp-8); }
.set-rows > .set-row, .set-rows > .set-empty { grid-column: 1 / -1; }
.set-row { display: grid; grid-template-columns: subgrid; align-items: center; padding: var(--sp-3) var(--sp-6); border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); position: relative; }
.set-rows-head { font-size: var(--fs-11); font-weight: 600; color: var(--muted); border-bottom-color: var(--border); }
/* A heading's words where its values' start: past their fields' border and padding. */
.set-rows-head button { border: 0; background: none; padding: var(--sp-2) var(--sp-5); font: inherit; color: inherit; cursor: pointer; white-space: nowrap; }
.set-rows-head button:hover { color: var(--text); }
.set-rows-head .num { text-align: right; }
.set-rows-head .check { text-align: center; }
.set-rows-head .check button { padding: var(--sp-2) 0; }
.set-rows > .set-row[data-path] { cursor: grab; }
/* A row's title, until clicked: its grip (editTitle), the pointer passing through its field to the row. */
.set-item-title { cursor: text; }
.set-item-title input:not(:focus) { pointer-events: none; }
.set-row.dragging { opacity: 0.45; }
.set-row.drop-before { box-shadow: inset 0 2px 0 var(--accent); }
.set-row.drop-after { box-shadow: inset 0 -2px 0 var(--accent); }
.set-cell { position: relative; min-width: 0; display: flex; align-items: center; }
.set-check { justify-content: center; }
.set-check input { width: 15px; height: 15px; margin: 0; cursor: pointer; }
/* As wide as what it holds (its placeholder too), its column as wide as its widest; filling the column. */
.set-cell input:not([type='checkbox']) { width: 100%; min-width: 0; box-sizing: border-box; field-sizing: content; border: 1px solid transparent; background: none; font: inherit; padding: var(--sp-2) var(--sp-4); color: var(--text); }
.set-cell input:not([type='checkbox']):hover, .set-cell input:not([type='checkbox']):focus, .set-item-title:hover input { border-color: var(--border); background: var(--surface, var(--panel)); }
.set-innate { padding: var(--sp-2) var(--sp-5); color: var(--muted); font-size: var(--fs-12); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.set-cell.num input { text-align: right; font-variant-numeric: tabular-nums; }
/* A default, taken and not written: faint, until set. */
.set-imputed input[type='date'], .set-cell input::placeholder { color: var(--muted); font-style: italic; opacity: 1; }
.set-imputed input[type='checkbox'] { opacity: 0.55; }
.set-clear { position: absolute; right: 2px; visibility: hidden; background: var(--panel); }
.set-cell:hover .set-clear, .set-cell:focus-within .set-clear { visibility: visible; }
.set-open { border: 0; background: none; padding: 0 var(--sp-4); font: inherit; color: var(--muted); cursor: pointer; }
.set-open:hover { color: var(--accent); }
.set-body { grid-row: 2; border: 0; background: none; padding: 0 var(--sp-4) var(--sp-3); margin: 0; text-align: left; font: inherit; font-size: var(--fs-12); line-height: 1.4; color: var(--muted); cursor: pointer; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.set-body:hover { color: var(--text); }
.set-empty { padding: var(--sp-10) var(--sp-6); margin: 0; }
.set-new { border-bottom: 0; }
/* Added here a moment ago (0388): kept at the foot, out of the list's order, so marked. */
.set-row.fresh { background: color-mix(in srgb, var(--accent) 7%, transparent); }
.set-row.fresh:not(.fresh + .fresh) { border-top: 1px dashed color-mix(in srgb, var(--accent) 45%, transparent); }
/* Finished (0165): faint, its title struck through; its box as clear as any, to uncheck it. */
.set-row.finished > .set-cell:not(.set-check), .set-row.finished > .set-body { opacity: 0.5; }
.set-row.finished .set-item-title input { text-decoration: line-through; }
.set-finished { margin: 8px 6px 0; font-size: var(--fs-12); color: var(--muted); }
.set-new > input { border: 1px dashed var(--border); border-radius: var(--r-4); background: none; font: inherit; padding: var(--sp-3) var(--sp-6); }
</style>
