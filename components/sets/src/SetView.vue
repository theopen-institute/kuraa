<script setup lang="ts">
// A document set as a list (0142): a row for each of its documents, in the
// folder's order (or a sort's), those every filter holds for: its title, its
// properties in the set's order, the title among them where the set puts it
// (0144), all in one grid, each column lined up; its text below. Each value is
// the document's own field, else the set's default, its placeholder (taken, not
// written; 0278); a value set here is written into the document's header, open
// or not, and only then. A row's title (or its text) opens the document; a new one is added at
// the top by its title (0681), given what the filters set (0278). Rows are dragged to arrange them, or moved by Alt+↑/↓
// (the folder's order, the file tree's too), while no sort is chosen; and dragged out, as the file tree's rows are
// (by a row's title, its grip until it is clicked to type in): onto the tree, out of the set. Those added here stay at
// the top, under where they were typed, newest first, until the list is sorted, filtered or arranged again (0388, 0681); a row changed here
// while it is sorted stays where it was until you are done in the list (0540, 0650). Where its columns do not fit the width it has (a phone's, a
// narrow pane's), it is a list of documents, not a table (0546): each its title, its first checkbox before it, its
// values after it as they read, pressed for a sheet of its fields. A picture or a PDF in the folder has a row too
// (1108): its name, or the title it was given, which opens it, and the fields it was given (1115), changed in its settings.
// A set with a choice among its properties can be shown as a board instead (1116: SetBoard.vue), the same documents, order
// and fields in columns by that choice's values; one with a date, as a calendar (1117: SetCalendar.vue), on its days.
// The folders in its folder, which the file tree does not open a set to show (0149), are above them all (1118), each to
// go to: no documents of the set's, so without fields, and neither filtered nor sorted among them.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { KURAA_DOCUMENTS, openIn, type FolderTabFrame, type NavigationFile, type PageContext, type WindowMenuItem, type WindowTransient } from '@kuraa-writer/page-kit';
import { servicePoint } from '@kuraa-writer/feature-kit';
import { buildTree, placeName, shownName, type Folder } from '@kuraa-writer/feature-kit/workspace';
import { useForHost } from '@kuraa-writer/feature-ui';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import { openChoiceOf, openChoices } from './opens.js';
import { arranged, columnsOf, moved, useArranging } from './arrange.js';
import { boardColumns, boardOf, groupers } from './board.js';
import { calendarOf, datesOf } from './calendar.js';
import { chipsOf, innateText, type Chip } from './chips.js';
import { isInnate, type DocumentSet, type Filter, type Property, type Value } from './set.js';
import { filtered, isFinished, newFields, nextSort, parseInput, shown, sorted, sortedBy, sortWithin, usedValues, valueOf, asWritten, type FilterKind, type SetItem } from './values.js';
import SetColumns from './SetColumns.vue';
import SetFilters from './SetFilters.vue';
import SetFields from './SetFields.vue';
import SetBoard from './SetBoard.vue';
import SetCalendar from './SetCalendar.vue';
import SetChips from './SetChips.vue';
import SetNewField from './SetNewField.vue';
import { tableWidth } from './fit.js';
import { ADD_ITEM, PICTURE_TYPES, SAVE_SET, SET } from './routes.js';
import { lastShown, setKnown, takeJustMade, unmade } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: FolderTabFrame }>();
const ctx = props.ctx;
const tab = props.tab;
/** Navigation's own: the files as it shows them, and what is done to them there. */
const nav = tab.navigation;
const folder = tab.folder();
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, their titles, the folder's order), asked again when it says they changed. It says
// so for the open file too (another opened, this tab left): the set is asked again only where the files directly in
// its folder are not those it had, and its documents' own changes are the host's to say (ctx.onMessage). One file edited
// alone (0834: its title typed): that one taken as told, the files in the folder the same.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const prefix = folder ? `${folder}/` : '';
const inFolder = (list: NavigationFile[]) => list.filter((f) => f.path.startsWith(prefix) && !f.path.slice(prefix.length).includes('/')).map((f) => f.path).sort().join('\n');
let had = inFolder(files.value);
const stopChange = nav.onChange((file) => {
  if (file) {
    files.value = files.value.map((f) => (f.path === file.path ? file : f));
    return;
  }
  files.value = nav.files();
  changes.value++;
  const now = inFolder(files.value);
  if (now === had) return;
  had = now;
  void load();
});

/** The set and its documents, as the host says (undefined: not yet said; null: the folder is not a set). */
const set = shallowRef<DocumentSet | null | undefined>(undefined);
const items = shallowRef<SetItem[]>([]);
/** Said a moment after the list is asked for, if the host has not answered yet: a moment's wait shows nothing. */
const slow = ref(false);
const slowTimer = setTimeout(() => (slow.value = true), 150);
/** Why the list could not be had, while it has not been yet. */
const failed = ref<string | null>(null);
/**
 * The set asked for, through the page's cache of answers (feature-ui's useForHost, 0524): once for every view of the
 * folder, one asking at a time, those wanted meanwhile (a save, then another, as someone types elsewhere) one more after
 * it, so a list of many documents is not read again for each, each slowing the next. Its answers are taken below
 * (`took`), once what they are laid over is there.
 */
const asked = useForHost(['sets', 'set', folder], () => ctx.route(SET, { query: { folder } }), { placeholder: () => lastShown.get(folder) });
const load = asked.load;
const stopMessage = ctx.onMessage(() => void load());
onBeforeUnmount(() => {
  stopChange();
  stopMessage();
  clearTimeout(saveTimer);
  clearTimeout(slowTimer);
});

// The set's own changes (its columns, filters, sort): shown at once, kept one at a time, a typed value a moment later.
let saving = 0;
let pending: Partial<{ properties: Property[]; list: Partial<DocumentSet['list']>; board: string | null; calendar: string | null }> = {};
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<unknown> = Promise.resolve();
/**
 * A document of the set opened by a click (0192): ⌘ a tab of its own, ⌥ beside; a plain click where the set says (0490,
 * 0541: as a page, in place of the set, in a peek over it, in a new tab or in a new pane beside).
 */
function openRow(path: string, e: MouseEvent | KeyboardEvent) {
  openAs(path, openIn(e));
}
/** A document of the set opened: here where the set says, else as asked (a tab of its own, beside). */
function openAs(path: string, how: ReturnType<typeof openIn>) {
  const as = set.value?.list.open ?? 'page';
  nav.open(path, { in: how === 'here' && as !== 'page' ? as : how });
}

function change({ list, ...patch }: { properties?: Property[]; list?: Partial<DocumentSet['list']>; board?: string | null; calendar?: string | null }, now = true) {
  const s = set.value;
  if (!s) return;
  const as = (key: 'board' | 'calendar') => (patch[key] === undefined ? s[key] : patch[key]) ?? undefined;
  set.value = { ...s, ...patch, list: { ...s.list, ...list }, board: as('board'), calendar: as('calendar') };
  pending = { ...pending, ...patch, list: { ...pending.list, ...list } };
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

/** What is in the folder, in its order, as the file tree has it. */
const inside = computed(() => {
  void changes.value;
  let dir: Folder<NavigationFile> | undefined = buildTree(files.value, (f) => nav.order(f));
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  return dir?.children ?? [];
});
/** The names of its files and folders, in that order. */
const names = computed(() => inside.value.map((c) => c.name));
/** A folder's icon, as the file tree draws it. */
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };
/** The folders in it (1118), by name; one with text of its own (0147), by its text's title. Not those hidden, of other programs. */
const folders = computed(() => inside.value.flatMap((c) => {
  if (!c.folder || c.name.startsWith('.')) return [];
  const { path, files: own, folders: within } = c.folder;
  const text = ctx.files.folderText(path, [...within.keys(), ...own.map((f) => nameOf(f.path))]);
  const file = text === null ? undefined : own.find((f) => nameOf(f.path) === text);
  return [{ path, name: file ? shownName(file) : c.name }];
}));
const navTitle = computed(() => new Map(files.value.map((f) => [f.path, f.title ?? null])));
/** A document's title: its header's, else as navigation has it, else its file's name without its extension. */
/**
 * A title emptied in its document (its header's title there, but blank): untitled, said as such, never its file's name
 * (which reads as a name given to it).
 */
const untitled = (i: SetItem) => !i.title && typeof i.fields.title === 'string';
/** As it is shown, where it is edited: nothing where it was emptied, the field saying Untitled. */
const shownTitle = (i: SetItem) => (untitled(i) ? '' : (i.title ?? navTitle.value.get(i.path) ?? nameOf(i.path).replace(/\.[^.]+$/, '')));
const titleOf = (i: SetItem) => shownTitle(i) || S.untitled;

/**
 * The folder's files that are not documents and are shown as they are (0198: a picture, a PDF), each a row of its name
 * and the fields it was given (1108, 1115): dropped on a set, they were in its folder and seen nowhere.
 */
const fileItems = computed(() => files.value
  .filter((f) => f.type && f.path.startsWith(prefix) && !f.path.slice(prefix.length).includes('/') && !ctx.files.typeOf(f.path))
  .map((f): SetItem => ({ path: f.path, title: f.called ?? nameOf(f.path), fields: asked.value.value?.files?.[f.path] ?? {}, body: '', file: true })));
const all = computed(() => [...items.value, ...fileItems.value]);
/** Its documents and those files in the folder's order (those it does not name, after). */
const ordered = computed(() => {
  const at = new Map(names.value.map((n, i) => [n, i]));
  return [...all.value].sort((a, b) => (at.get(nameOf(a.path)) ?? 1e9) - (at.get(nameOf(b.path)) ?? 1e9) || a.path.localeCompare(b.path));
});
/**
 * The rows changed here while the list is sorted (0540), each as it was before its first change: sorted by that, so that
 * a row never moves from under the pointer as its values change, or a moment later as its change is committed (its
 * Modified); until you are done in the list (settle, 0650), or it is sorted or filtered again, or left. Whether it is shown is its values' now: one
 * finished, hidden as ever.
 */
const held = shallowRef(new Map<string, SetItem>());
/** Those every filter holds for, in order, finished or not. */
const kept = computed(() => {
  const s = set.value;
  if (!s) return [];
  const shown = filtered(ordered.value, s.list.filters, s.properties, titleOf);
  if (!s.list.sort || !held.value.size) return sorted(shown, s.list.sort, s.properties, titleOf);
  const now = new Map(shown.map((i) => [i.path, i]));
  return sorted(shown.map((i) => held.value.get(i.path) ?? i), s.list.sort, s.properties, titleOf).map((i) => now.get(i.path)!);
});
/** Whether a document is finished (0165): a checkbox that says so checked. */
const finished = (i: SetItem) => isFinished(i, set.value?.properties ?? []);
/** How many of those kept are finished: said at the list's foot, to show or hide them. */
const finishedCount = computed(() => kept.value.filter(finished).length);
const hideFinished = computed(() => set.value?.list.hideFinished === true);
/**
 * The documents added here by their titles (0388), in the order they were: shown at the top, under the field they
 * were typed in, newest first (0681), wherever the list's order would put them, so each is seen as it is added and its
 * fields filled in from there; until the list is sorted, filtered or arranged again, or left.
 */
const fresh = ref<string[]>([]);
const conditions = computed(() => JSON.stringify([set.value?.list.sort ?? null, set.value?.list.filters ?? []]));
watch(conditions, () => {
  if (fresh.value.length) fresh.value = [];
  if (held.value.size) held.value = new Map();
});
/**
 * The rows held (0540) take their places once you are done in the list (0650): the mouse gone from it, focus gone from
 * it by the keyboard; by touch, which leaves no pointer over it, a moment after the last change there. Never while a
 * field in it is typed in (as it is left, then). Each row in sight glides to its place from where it was (0117).
 */
const rowsEl = ref<HTMLElement>();
const SETTLE_AFTER = 2000;
const GLIDE: KeyframeAnimationOptions = { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
let pointerIn = false;
let byTouch = false;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(settleTimer));
function pointerAt(e: PointerEvent, inside: boolean) {
  if (e.type === 'pointerdown') byTouch = e.pointerType === 'touch';
  if (e.pointerType === 'touch') return;
  pointerIn = inside;
  if (!inside) settle();
}
function focusLeft(e: FocusEvent) {
  if (!rowsEl.value?.contains(e.relatedTarget as Node | null)) settle();
}
/**
 * After a change: by touch, its rows settled a moment later, unless changed again meanwhile; made from neither the
 * mouse nor the focus in the list (a row's sheet of fields), at once.
 */
function settleSoon() {
  clearTimeout(settleTimer);
  if (byTouch) settleTimer = setTimeout(settle, SETTLE_AFTER);
  else if (!rowsEl.value?.contains(document.activeElement)) settle();
}
/** What the list's element, the board's or the calendar's, tells of the pointer and the focus. */
const watched = {
  pointerdown: (e: PointerEvent) => pointerAt(e, true),
  pointermove: (e: PointerEvent) => pointerAt(e, true),
  pointerleave: (e: PointerEvent) => pointerAt(e, false),
  focusout: focusLeft,
};
const typedIn = (el: Element | null) => !!el && el.matches('input:not([type="checkbox"]), select, textarea');
function settle() {
  clearTimeout(settleTimer);
  const list = rowsEl.value;
  const focused = document.activeElement;
  if (!held.value.size || pointerIn || (list?.contains(focused) && typedIn(focused))) return;
  const before = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : rowsInSight();
  held.value = new Map();
  void nextTick(() => {
    // A box focused when its row was moved keeps the focus.
    if (focused instanceof HTMLElement && focused !== document.activeElement && focused.isConnected && list?.contains(focused)) focused.focus({ preventScroll: true });
    if (!before) return;
    for (const [p, { el, top }] of rowsInSight()) {
      const was = before.get(p)?.top;
      if (was !== undefined && Math.abs(was - top) >= 1) el.animate([{ transform: `translateY(${was - top}px)` }, { transform: 'none' }], GLIDE);
    }
  });
}
/** The rows (or the board's cards, the calendar's entries) in sight, by path: each its element and where it is. */
function rowsInSight(): Map<string, { el: HTMLElement; top: number }> {
  const at = new Map<string, { el: HTMLElement; top: number }>();
  for (const el of rowsEl.value?.querySelectorAll<HTMLElement>('[data-path]') ?? []) {
    const box = el.getBoundingClientRect();
    if (box.bottom >= 0 && box.top <= innerHeight) at.set(el.dataset.path!, { el, top: box.top });
  }
  return at;
}
const isFresh = (i: SetItem) => fresh.value.includes(i.path);
/** The rows shown: those kept, the finished ones too unless the list hides them; those added here first, newest first. */
const rows = computed(() => {
  const shown = hideFinished.value ? kept.value.filter((i) => !finished(i)) : kept.value;
  if (!fresh.value.length) return shown;
  const at = new Map(fresh.value.map((p, n) => [p, n]));
  const added = shown.filter((i) => at.has(i.path)).sort((a, b) => at.get(b.path)! - at.get(a.path)!);
  return [...added, ...shown.filter((i) => !at.has(i.path))];
});
const properties = computed(() => set.value?.properties ?? []);
/** The columns in the list's order: each property not hidden (0437), and the title (null) where the set puts it. */
const columns = computed(() => (set.value ? columnsOf(set.value) : [null]).filter((p) => !p?.hidden));
/**
 * One grid for the whole list, its rows sharing its columns (subgrid), so each column lines up from the heading down:
 * each property's as wide as its heading or its widest value (0278; a long text's no wider than 20em), the title
 * taking what is left.
 */
const width = (p: Property | null) => (!p ? 'minmax(12em, 1fr)' : p.type === 'checkbox' || isInnate(p.key) ? 'max-content' : 'fit-content(20em)');
const grid = computed(() => ({ gridTemplateColumns: columns.value.map(width).join(' ') }));
/** The title's column, as the grid counts (from 1): where a document's text starts below it, and a new one's title is typed. */
const titleColumn = computed(() => columns.value.indexOf(null) + 1);

// The list's two forms (0546): a table where its columns fit, else a list of documents. Whether they fit is worked out
// from the values (./fit), against the width the view has, whatever its window or pane; the same in either form, so
// it never goes back and forth.
const view = ref<HTMLElement>();
/** The width the table would have, in em; null until the view is measured. */
const room = ref<number | null>(null);
let resized: ResizeObserver | undefined;
onMounted(() => {
  const el = view.value;
  if (!el) return;
  resized = new ResizeObserver(() => {
    const em = parseFloat(getComputedStyle(el).fontSize) || 13;
    // Less the table's own padding at either side (.sets-view's), which the list's is not.
    room.value = (el.clientWidth - 40) / em;
  });
  resized.observe(el);
});
onBeforeUnmount(() => resized?.disconnect());
const valueText = (i: SetItem, p: Property) => (isInnate(p.key) ? innateText(i, p) : shown(cell(i, p).value));
// The board (1116) or the calendar (1117): shown where the set says and has the choice, or the date, it is by.
const board = computed(() => (set.value ? boardOf(set.value) : null));
const calendar = computed(() => (set.value ? calendarOf(set.value) : null));
const by = computed(() => board.value ?? calendar.value);
const cardsIn = computed(() => (board.value ? boardColumns(board.value, all.value, rows.value) : []));
/** The width, in em, below which a month's days are too narrow for their documents' titles. */
const MONTH = 44;
/** Whether the person may change the folder's documents (0508), asked of the host as the set is: until it says, yes. */
const mayChange = ref(true);
watch(asked.answeredAt, async () => (mayChange.value = await ctx.files.mayMakeIn(folder)), { immediate: true });
/** The view chosen from a menu: the list, a board by each of the set's choices, or a calendar by each of its dates. */
const viewButton = ref<HTMLButtonElement>();
const choosingView = ref(false);
async function viewMenu() {
  const s = set.value;
  const button = viewButton.value;
  if (!s || !button) return;
  const shownBy = by.value?.key ?? null;
  const items: WindowMenuItem[] = [
    { label: S.list, checked: shownBy === null, testid: 'set-view-as:list', run: () => shownBy !== null && change({ board: null, calendar: null }) },
    ...groupers(s).map((p) => ({ label: S.boardBy(p.name), checked: shownBy === p.key, testid: `set-view-as:board:${p.key}`, run: () => shownBy !== p.key && change({ board: p.key, calendar: null }) })),
    ...datesOf(s).map((p) => ({ label: S.calendarBy(p.name), checked: shownBy === p.key, testid: `set-view-as:calendar:${p.key}`, run: () => shownBy !== p.key && change({ board: null, calendar: p.key }) })),
  ];
  choosingView.value = true;
  await ctx.window.menu(button, items);
  choosingView.value = false;
}
const narrow = computed(() => !by.value && room.value !== null && room.value < tableWidth(columns.value, items.value, valueText));
/** Drawn as a list: its first checkbox, before each title (inferred from its place, not its meaning). */
const lead = computed(() => (narrow.value ? (columns.value.find((p): p is Property => p?.type === 'checkbox') ?? null) : null));
/** Drawn as a list, a board or a calendar: the columns whose values follow each title, in the set's order. */
const cardColumns = computed(() => columns.value.filter((p): p is Property => !!p && p !== lead.value && p !== by.value));
const chips = computed(() => (narrow.value || by.value ? new Map(rows.value.map((i) => [i.path, chipsOf(i, cardColumns.value)])) : new Map<string, Chip[]>()));
const chipsFor = (i: SetItem) => chips.value.get(i.path) ?? [];
/** Drawn as a list, the document whose title is typed in (✎): its field in place of its title's text until it is left. */
const renaming = ref<string | null>(null);
async function renameCard(i: SetItem) {
  renaming.value = i.path;
  await nextTick();
  const input = view.value?.querySelector<HTMLInputElement>(`[data-testid="set-item-title:${CSS.escape(i.path)}"]`);
  input?.focus();
  input?.select();
}

const title = computed(() => (folder ? nameOf(folder) : nav.workspaceName() || S.top));
/** The folders above it, each to show here instead; not the whole workspace (0167): navigation is the way to that. */
const above = computed(() => {
  const parts = folder ? folder.split('/') : [];
  return parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }));
});
const views = computed(() => tab.folderViews());
const summary = computed(() => S.summary(all.value.length, rows.value.length, fileItems.value.length > 0));

// The toolbar's parts (0535): Filter and Columns each drop down from its button, a popover of the window's (closed by
// Escape, a press outside, the button again, or another opened); Sort is a menu of the fields and which way.
type Part = 'filters' | 'columns' | 'fields';
const filterButton = ref<HTMLButtonElement>();
const columnsButton = ref<HTMLButtonElement>();
const sortButton = ref<HTMLButtonElement>();
const openButton = ref<HTMLButtonElement>();
/** The part dropped down, and the popover's element it is drawn into while it is. */
const dropped = ref<Part | null>(null);
const dropTarget = shallowRef<HTMLElement | null>(null);
const sorting = ref(false);
const choosingOpen = ref(false);
let drop: WindowTransient | null = null;
function toggle(part: Part) {
  const was = drop?.open() ? dropped.value : null;
  drop?.close();
  if (was !== part) void dropDown(part);
}
async function dropDown(part: Part, from?: HTMLElement, label?: string) {
  const button = from ?? (part === 'filters' ? filterButton.value : columnsButton.value);
  if (!button) return;
  dropped.value = part;
  // By its button while it is there (a row's may go as its values change: left where it is then).
  const at = () => (button.isConnected ? button : null);
  const shown = ctx.window.popover(at, (el) => {
    dropTarget.value = el;
    return () => (dropTarget.value = null);
  }, {
    label: label ?? (part === 'filters' ? S.filter : S.columns),
    testid: `set-${part}-drop`,
    className: part === 'fields' ? 'sets-drop sets-fields-drop' : 'sets-drop',
    owner: () => button,
    // A document's fields: a field typed in and not yet left as a press outside closes them, left first (while it is on
    // the page still), so what was typed is kept.
    ...(part === 'fields' ? { focus: false, holding: () => leaveField(shown.element) } : {}),
  });
  drop = shown;
  void shown.closed.then(() => {
    if (drop !== shown) return;
    drop = null;
    dropped.value = null;
  });
  // Placed again once its part is drawn in it, at the size it then has.
  await nextTick();
  shown.move();
}
onBeforeUnmount(() => drop?.close());
/** The field with focus in `within`, left (its change kept); never holding the popover open. */
function leaveField(within: HTMLElement): false {
  const active = document.activeElement;
  if (active instanceof HTMLElement && within.contains(active)) active.blur();
  return false;
}
/** Drawn as a list, a document's values pressed (on a board or a calendar, ✎): its fields in a sheet, the one pressed brought into sight. */
const fieldsOf = ref<{ path: string; focus: string | null } | null>(null);
const fieldsItem = computed(() => (fieldsOf.value ? items.value.find((x) => x.path === fieldsOf.value!.path) ?? null : null));
const sheetColumns = computed(() => {
  const list = columns.value.filter((p): p is Property => !!p);
  // The board's own choice, or the calendar's date, too, though it is hidden from the list.
  return by.value && !list.includes(by.value) ? [by.value, ...list] : list;
});
function showFields(i: SetItem, e: MouseEvent) {
  const button = e.currentTarget as HTMLElement;
  const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key ?? null;
  const again = drop?.open() && dropped.value === 'fields' && fieldsOf.value?.path === i.path;
  drop?.close();
  if (again) return;
  fieldsOf.value = { path: i.path, focus: key };
  void dropDown('fields', button, S.fieldsOf(titleOf(i)));
}
function openFromFields(e: MouseEvent) {
  const path = fieldsOf.value?.path;
  drop?.close();
  if (path) openRow(path, e);
}
const suggest = (p: Property) => usedValues(items.value, p.key, p.type, p.options);
/** What a set may be sorted by; and a sort's own field the set has no column for (its file written by hand), kept as it was written. */
function sortFields(s: DocumentSet, used: string | undefined): { key: string; name: string; kind: FilterKind }[] {
  const fields = [
    { key: 'title', name: S.title, kind: 'title' as FilterKind },
    ...s.properties.map((p) => ({ key: p.key, name: p.name, kind: p.type as FilterKind })),
  ];
  if (used !== undefined && !fields.some((f) => f.key === used)) fields.push({ key: used, name: used, kind: 'text' });
  return fields;
}
/** Which way a sort goes, two items said as its kind of value reads (0175). */
const orderItems = (kind: FilterKind, descending: boolean, testid: string, put: (descending: boolean) => void): WindowMenuItem[] =>
  S.orderWords(kind).map((label, i) => ({
    label,
    checked: descending === (i === 1),
    divided: i === 0,
    testid: `${testid}:${i ? 'descending' : 'ascending'}`,
    run: () => descending !== (i === 1) && put(i === 1),
  }));
/** Sort's menu: the folder's order or a field, then (sorted) which way, and what those alike by it are sorted by (1122). */
async function sortMenu() {
  const s = set.value;
  const button = sortButton.value;
  if (!s || !button) return;
  const sort = s.list.sort;
  const fields = sortFields(s, sort?.key);
  const put = (next: DocumentSet['list']['sort']) => change({ list: { sort: next } });
  const items: WindowMenuItem[] = [
    { label: S.folderOrder, checked: !sort, title: S.folderOrderHelp, testid: 'set-sort-key:', run: () => sort && put(null) },
    ...fields.map((f, i) => ({
      label: f.name,
      checked: sort?.key === f.key,
      divided: i === 0,
      title: S.sortHelp,
      testid: `set-sort-key:${f.key}`,
      run: () => sort?.key !== f.key && put(sortedBy(sort, f.key)),
    })),
    ...(sort
      ? [
          ...orderItems(fields.find((f) => f.key === sort.key)?.kind ?? 'text', sort.descending, 'set-sort-order', (descending) => put({ ...sort, descending })),
          { label: S.thenBy(sort.then ? nameOfKey(sort.then.key) : null), divided: true, testid: 'set-sort-then', run: () => void thenMenu() },
        ]
      : []),
  ];
  sorting.value = true;
  await ctx.window.menu(button, items);
  sorting.value = false;
}
/** What those alike by the sort are sorted by (1122): nothing (the folder's order) or another field, then which way. */
async function thenMenu() {
  const s = set.value;
  const button = sortButton.value;
  const sort = s?.list.sort;
  if (!s || !button || !sort) return;
  const { then } = sort;
  const fields = sortFields(s, then?.key).filter((f) => f.key !== sort.key);
  const put = (next: typeof then) => change({ list: { sort: { key: sort.key, descending: sort.descending, ...(next ? { then: next } : {}) } } });
  const items: WindowMenuItem[] = [
    { label: S.thenNone, checked: !then, title: S.folderOrderHelp, testid: 'set-then-key:', run: () => then && put(undefined) },
    ...fields.map((f, i) => ({
      label: f.name,
      checked: then?.key === f.key,
      divided: i === 0,
      title: S.sortHelp,
      testid: `set-then-key:${f.key}`,
      run: () => then?.key !== f.key && put({ key: f.key, descending: then?.descending ?? false }),
    })),
    ...(then ? orderItems(fields.find((f) => f.key === then.key)?.kind ?? 'text', then.descending, 'set-then-order', (descending) => put({ key: then.key, descending })) : []),
  ];
  sorting.value = true;
  await ctx.window.menu(button, items);
  sorting.value = false;
}
/**
 * Where a document can open in the window as it is now (0679), as the core lists the ways (1016): asked again as the
 * window's size changes them.
 */
const openWays = shallowRef(openChoices(ctx.window.waysToOpen()));
const measureWays = () => (openWays.value = openChoices(ctx.window.waysToOpen()));
onMounted(() => window.addEventListener('resize', measureWays));
onBeforeUnmount(() => window.removeEventListener('resize', measureWays));
/** Open in: a menu of where a document clicked opens, as Sort's is (a select, iOS drew in a style of its own). */
async function openMenu() {
  const s = set.value;
  const button = openButton.value;
  if (!s || !button) return;
  measureWays();
  const shownAs = openChoiceOf(openWays.value, s.list.open)?.as;
  const items: WindowMenuItem[] = openWays.value.map((c) => ({
    label: c.name,
    checked: c.as === shownAs,
    testid: `set-open-as:${c.as}`,
    // One standing for the set's choice here leaves it as it is (the workspace's, for wider windows too).
    run: () => c.as !== shownAs && change({ list: { open: c.as } }),
  }));
  // And whether one added by Return opens there at once (1002), else stays for the next with Return again to open it.
  const openAdded = s.list.openAdded === true;
  items.push({ label: S.openAdded, checked: openAdded, divided: true, testid: 'set-open-added', run: () => change({ list: { openAdded: !openAdded } }) });
  choosingOpen.value = true;
  await ctx.window.menu(button, items);
  choosingOpen.value = false;
}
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
    const kept = sortWithin(s.list.sort, (key) => keys.has(key));
    if (JSON.stringify(kept) !== JSON.stringify(s.list.sort)) list.sort = kept;
  }
  // And the board or the calendar, where it was by one taken away.
  const gone = (key: string | undefined) => !!p.properties && key !== undefined && !p.properties.some((x) => x.key === key);
  const as = { ...(gone(s.board) ? { board: null } : {}), ...(gone(s.calendar) ? { calendar: null } : {}) };
  change({ ...(p.properties ? { properties: p.properties } : {}), ...as, list });
}
/**
 * Document details' service (`details.fields`), as much of it as is asked here: by its name, as Document details is made
 * with a set's properties, so a set's cannot be made with it (the kits are built one after another).
 */
const DETAILS_FIELDS = servicePoint<{ names(): { [key: string]: string } }>('details.fields', 1);
/** What Document details calls a header's field here (1118), for a column made of one: `label` added as POV, where that is its name. */
const nameOfField = (key: string) => ctx.service(DETAILS_FIELDS)?.names()[key] ?? null;
const nameOfKey = (key: string) => (key === 'title' ? S.title : properties.value.find((p) => p.key === key)?.name ?? key);
const arrow = (s: { descending: boolean }) => (s.descending ? ' ▼' : ' ▲');
/** What it is sorted by, each with its way: “In progress ▼, Modified ▼” (1122). */
const sortName = computed(() => {
  const s = set.value?.list.sort;
  return s ? [s, ...(s.then ? [s.then] : [])].map((x) => nameOfKey(x.key) + arrow(x)).join(', ') : null;
});
/** A column's heading clicked: sorted by it, the other way, then the folder's order again. */
function sortBy(key: string) {
  change({ list: { sort: nextSort(set.value?.list.sort ?? null, key) } });
}
const sortMark = (key: string) => (set.value?.list.sort?.key === key ? arrow(set.value.list.sort) : '');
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
// Each answer as it comes, the same or not (the values being written laid over it); a failure said where the list would
// be while there is none yet (to ask again), else as a notice, the list as it was.
let first = true;
/**
 * The documents added here (0388) that no answer has had yet, by path, as the host made them: laid over each answer
 * until one has them, or one asked after they were made has come, so that none goes as an answer asked before it was
 * made comes, and comes back with the next.
 */
const made = new Map<string, SetItem>();
function took() {
  const r = asked.value.value;
  if (!r) return;
  // Kept for the next opening of it (1036), which shows it until the host has answered; one not a set is not.
  const answered = !asked.placeholder.value;
  if (answered && r.set) lastShown.set(folder, r);
  else if (answered) lastShown.delete(folder);
  // While the set's own changes are on their way, what is shown is what was asked for.
  if (!saving) set.value = r.set;
  // Those added here and not yet in an answer (one asked before each was made) kept, so none goes and comes back.
  for (const p of r.items) made.delete(p.path);
  items.value = withWriting(made.size ? [...r.items, ...made.values()] : r.items);
  // A set just made here, with no columns yet: its columns, to choose them. Only then: one left without columns
  // opens as its list, the columns behind their button.
  if (answered && first && takeJustMade(folder) && r.set && !r.set.properties.length) void nextTick(() => dropDown('columns'));
  if (answered) first = false;
  failed.value = null;
}
watch(asked.answeredAt, took, { immediate: true });
watch(asked.error, (e) => {
  if (!e) return;
  if (set.value === undefined) failed.value = ctx.explain(e).text;
  else ctx.notify(ctx.explain(e).text, 'warn');
});
async function setField(i: SetItem, key: string, to: Value) {
  // A date's day changed, its time of day kept (1117).
  const type = properties.value.find((p) => p.key === key)?.type;
  const value = type ? asWritten(i.fields[key], type, to) : to;
  // Sorted, the row kept where it is (0540): sorted as it was before this, its first change here.
  const was = items.value.find((x) => x.path === i.path);
  if (set.value?.list.sort && was && !held.value.has(i.path)) held.value = new Map(held.value).set(i.path, was);
  if (held.value.size) settleSoon();
  const n = ++written;
  writing.set(i.path, (writing.get(i.path) ?? new Map()).set(key, { value, n }));
  items.value = items.value.map((x) => (x.path === i.path ? withValue(x, key, value) : x));
  try {
    await ctx.service(KURAA_DOCUMENTS).setHeader(i.path, { [key]: value ?? null });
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
function saveField(i: SetItem, p: Property, text: string) {
  forgetDraft(i, p.key);
  const was = cell(i, p);
  const next = parseInput(text, p.type);
  // Unchanged, or the default left as it was (its field left empty): nothing written. The default itself, picked or
  // typed where it stood in only as a placeholder, is written: it is chosen now.
  if (was.imputed ? next === null : JSON.stringify(next) === JSON.stringify(was.value)) return;
  void setField(i, p.key, next);
}
function titleText(i: SetItem): string {
  const k = draftKey(i, 'title');
  return k in drafts.value ? drafts.value[k]! : shownTitle(i);
}
function saveTitle(i: SetItem, text: string) {
  forgetDraft(i, 'title');
  const next = text.trim().replace(/\s+/g, ' ');
  if (!next || next === shownTitle(i)) return;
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
/** Enter in a title: what is typed kept; with ⌘ or Ctrl, its document opened too, as a click on it opens it. */
function enterTitle(e: KeyboardEvent, i: SetItem) {
  (e.target as HTMLInputElement).blur();
  if (e.metaKey || e.ctrlKey) openAs(i.path, 'here');
}
function revert(e: Event, i: SetItem, key: string) {
  forgetDraft(i, key);
  (e.target as HTMLElement).blur();
}
/** Each choice's and tags' column's values to offer, worked out once for the list, not for each of its cells. */
const options = computed(() => new Map(properties.value.filter((p) => p.type === 'select' || p.type === 'tags').map((p) => [p.key, usedValues(items.value, p.key, p.type, p.options)])));
const optionsOf = (p: Property) => options.value.get(p.key) ?? [];

// A new document, by its title, at the top (0681), where it is in reach however long the list: shown at once as Enter
// is pressed, under the field, the field emptied for the next, kept for it (0388). Each is added in turn, as typed: shown meanwhile as being added (`adding`), then as the document it
// is, as the host made it, until the list says so too (`made`). Left for somewhere else on the page (a click away,
// Tab), what was typed is added all the same, the focus left where it went.
const newTitle = ref(unmade.get(folder) ?? '');
unmade.delete(folder);
const newField = ref<InstanceType<typeof SetNewField>>();
/** The column of the board it is typed in (null: the one without a value), or the day of the calendar; none, on neither. */
const addingTo = ref<string | null>();
/** Those typed and not yet made, in the order they were; one with a picture pasted (0679) made with it. */
interface Adding {
  key: number;
  title: string;
  picture?: File;
  column?: string | null;
}
const adding = ref<Adding[]>([]);
let addingKey = 0;
let adds: Promise<unknown> = Promise.resolve();
/**
 * The field left by the person: added, Tab or a click to another box (the focus going there), or a click or tap anywhere
 * else a moment before. Not where the window itself lost the focus (another app), nor where it was taken from the field
 * with nothing done (0786: the page laid out again as a workspace's files arrive, the phone's keyboard then let down):
 * the field then as it was, what was typed in it kept to go on with.
 */
let pressedAt = 0;
const pressed = () => (pressedAt = performance.now());
onMounted(() => document.addEventListener('pointerdown', pressed, true));
onBeforeUnmount(() => document.removeEventListener('pointerdown', pressed, true));
function addOnLeave(e: FocusEvent) {
  forgetJustAdded();
  if (!document.hasFocus()) return;
  if (e.relatedTarget || performance.now() - pressedAt < 1000) addItem();
  // On the board and the calendar its field goes as it is left, unless something typed is still in it.
  if (!newTitle.value.trim()) addingTo.value = undefined;
}
/** Escape in a column's or a day's field: what was typed let go of, and the field with it. */
function closeNew() {
  if (addingTo.value === undefined) return;
  newTitle.value = '';
  addingTo.value = undefined;
}
/** The field's box's events, at the set's top, in a column of its board and on a day of its calendar. */
const newEvents = {
  onKeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') toRowBelow(e);
    else if (e.key === 'Enter') openJustAdded(e);
    else if (e.key === 'Escape') closeNew();
  },
  onInput: () => forgetJustAdded(),
  onBlur: addOnLeave,
  onPaste: pastePicture,
};
/**
 * The document last added by Return in the field, nothing typed there since nor the field left (0902, the tester's
 * "Return to create it, Return again to open it"): a second Return, the field empty, opens it, as a click on its row
 * would (⌘ a tab of its own, ⌥ beside); one pressed while it is still being made, once it is. Nothing shows it: the
 * field keeps the focus, ready for the next title (0388).
 */
let justAdded: { key: number; title: string; making: Promise<string>; path?: string } | null = null;
let gone = false;
onBeforeUnmount(() => (gone = true));
const forgetJustAdded = () => (justAdded = null);
function openJustAdded(e: KeyboardEvent) {
  if (newTitle.value.trim() || e.isComposing || !justAdded) return;
  e.preventDefault();
  // Still being made: opened at once all the same (1016).
  if (!justAdded.path) {
    openMaking(justAdded.title, justAdded.making, openIn(e));
    return;
  }
  const { path } = justAdded;
  justAdded = null;
  openAs(path, openIn(e));
}
function addItem(byReturn = false) {
  const title = newTitle.value.trim().replace(/\s+/g, ' ');
  if (!title) return;
  const a = { key: ++addingKey, title, column: addingTo.value };
  adding.value = [...adding.value, a];
  newTitle.value = '';
  // The field where it is seen still, the row being added under it.
  void nextTick(() => {
    const input = newField.value?.input;
    if (input && document.activeElement === input) input.scrollIntoView({ block: 'nearest' });
  });
  const making = adds.then(() => add(a));
  adds = making.catch(() => undefined);
  // Return opens it at once where the set says so (1002, 1016); else Return again does (0902).
  justAdded = byReturn ? { key: a.key, title, making } : null;
  if (byReturn && set.value?.list.openAdded) openMaking(title, making, 'here');
}
/** A document being added opened at once, where the set says or as asked, its title there until it is made (1016). */
function openMaking(title: string, making: Promise<string>, how: ReturnType<typeof openIn>) {
  justAdded = null;
  const as = set.value?.list.open ?? 'page';
  ctx.files.openWhenMade(title, making, { in: how === 'here' && as !== 'page' ? as : how });
}
/**
 * A picture pasted where a new document's title is typed (0679: a phone offers one copied as it is typed in): a
 * document made with it, called what is typed, else Picture. Pasted with text (copied from a page), the text is pasted.
 */
function pastePicture(e: ClipboardEvent) {
  const data = e.clipboardData;
  const picture = data && !data.getData('text/plain') ? [...data.files].find((f) => f.type in PICTURE_TYPES) : undefined;
  if (!picture) return;
  e.preventDefault();
  const title = newTitle.value.trim().replace(/\s+/g, ' ') || S.pictureTitle;
  const a = { key: ++addingKey, title, picture, column: addingTo.value };
  adding.value = [...adding.value, a];
  newTitle.value = '';
  justAdded = null;
  adds = adds.then(() => add(a)).catch(() => undefined);
}
/** A file's bytes in base64, as a route takes them. */
async function base64(file: Blob): Promise<string> {
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('The picture could not be read'));
    r.readAsDataURL(file);
  });
  return url.slice(url.indexOf(',') + 1);
}
/** Made by the host: its path. Rejects where it was not, once that is said here. */
async function add(a: Adding): Promise<string> {
  // By its key: what the ref holds is its reactive copy, not `a`.
  const done = () => (adding.value = adding.value.filter((x) => x.key !== a.key));
  try {
    // The conditions as shown, a value typed into one a moment ago too: the host gives the new one what they set (0278).
    clearTimeout(saveTimer);
    flush();
    await chain;
    const picture = a.picture ? { type: a.picture.type as keyof typeof PICTURE_TYPES, data: await base64(a.picture) } : undefined;
    const field = by.value && a.column !== undefined ? { key: by.value.key, value: a.column } : undefined;
    const { path } = await ctx.route(ADD_ITEM, { body: { folder, title: a.title, ...(picture ? { picture } : {}), ...(field ? { field } : {}) } });
    // As the host made it: its title and what the list's conditions and the board's column, or the calendar's day, set; the rest of what it is, the host's word to come.
    const s = set.value;
    const item: SetItem = { path, title: a.title, fields: s ? newFields(s.list.filters, s.properties, a.title, field) : {}, body: '' };
    if (!items.value.some((x) => x.path === path)) {
      made.set(path, item);
      items.value = [...items.value, item];
    }
    fresh.value = [...fresh.value.filter((p) => p !== path), path];
    done();
    ctx.files.changed();
    // Return pressed again once it is made opens it (0902).
    if (justAdded?.key === a.key) justAdded.path = path;
    // The host's word from the first answer asked after it was made (one gone meanwhile, gone here too).
    void load().then(() => {
      if (!asked.error.value && made.delete(path)) took();
    });
    return path;
  } catch (e) {
    done();
    if (justAdded?.key === a.key) justAdded = null;
    ctx.notify(ctx.explain(e).text, 'warn');
    // What was typed, back where it was typed, unless something else is being typed there now.
    // The set no longer shown (the document opened in its place, 1016): there again as the set is.
    if (gone) unmade.set(folder, a.title);
    else if (!newTitle.value) {
      newTitle.value = a.title;
      addingTo.value = a.column;
    }
    throw e;
  }
}

/** ↓ in the field for a new document, nothing typed in it: to the row under it, its title, to fill that row in (0681). */
function toRowBelow(e: KeyboardEvent) {
  if (newTitle.value || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const first = rows.value.find((i) => !i.file);
  const input = first && (e.currentTarget as HTMLElement).closest('.sets-rows')?.querySelector<HTMLInputElement>(`[data-testid="set-item-title:${CSS.escape(first.path)}"]`);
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

// The headings dragged one before or after another (0144), as the box of columns' rows are: the hidden ones keep their
// places among the rest.
const { vArrange: vHeading, vAll: vHeadings, dragging: headingDragged, dropClass: headingDrop } = useArranging(ctx.drag, 'horizontal', (key, by, side) => {
  const next = set.value && moved(columnsOf(set.value), key, by, side);
  if (next) updateColumns(arranged(next));
});
const headingClass = (key: string) => [headingDrop(key), { 'sets-dragging': headingDragged.value === key }];

// Arranging, while no sort is chosen: a row dragged above or below another, or moved by Alt+↑/↓ past the row shown
// above or below it (rows filtered out keep their places among the rest).
const arrangeable = computed(() => !set.value?.list.sort);
// A row carries a file's drag too, sorted or not, so what takes the file tree's takes it: the tree (out of the set, to
// where it is dropped), a pane, a document's text.
const { vArrange, vAll: vRows, dragging, dropClass } = useArranging(ctx.drag, 'vertical', arrangeRow, { files: true, takes: () => arrangeable.value });
function arrangeRow(path: string, other: string, side: 'before' | 'after') {
  fresh.value = [];
  void nav.place(path, folder, placeBeside(nameOf(path), nameOf(other), side));
}
/** Not from a row's field, where dragging selects its text (not its title's until it is typed in: clickTitle). */
function fromField(e: DragEvent) {
  if ((e.target as HTMLElement).closest('input, select, textarea')) e.preventDefault();
}
/** The folder's names, `name` put before or after another. */
function placeBeside(name: string, by: string, side: 'before' | 'after'): string[] {
  const others = names.value.filter((n) => n !== name);
  const before = side === 'before' ? by : others[others.indexOf(by) + 1] ?? null;
  return placeName(names.value, name, before);
}
/** Alt+↑/↓ on a row: past the one above or below it, among those shown (a card's, those of its column). */
function nudge(e: KeyboardEvent, i: SetItem, among: readonly SetItem[] = rows.value) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  if (!arrangeable.value) return;
  const at = among.findIndex((r) => r.path === i.path);
  const other = among[at + (e.key === 'ArrowUp' ? -1 : 1)];
  if (other) arrangeRow(i.path, other.path, e.key === 'ArrowUp' ? 'before' : 'after');
}
/**
 * A row's title, clicked: the document opened, where the set says (0493). It is also the row's grip, to
 * drag it (its field takes no pointer until it is typed in, so a drag from it is the row's, not a selection of its
 * text: 0372). Typed in once ✎ or Tab has put the caret there; a click in it then is the field's.
 */
function clickTitle(i: SetItem, e: MouseEvent) {
  const input = (e.currentTarget as HTMLElement).querySelector('input');
  if (input && document.activeElement === input) return;
  openRow(i.path, e);
}
/** ✎ beside a row's title: its field typed in, its text selected to type over. */
function renameTitle(e: MouseEvent) {
  const input = (e.currentTarget as HTMLElement).parentElement?.querySelector('input');
  if (!input) return;
  input.focus();
  input.select();
}
</script>

<template>
  <div ref="view" :class="['sets-view', { 'sets-narrow': narrow }]" data-testid="set-view">
    <header class="sets-head">
      <nav class="sets-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="sets-crumb" :data-testid="`set-crumb:${c.path}`" @click="nav.showFolder(c.path)">{{ c.name }}</button>
          <span class="sets-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="set-title">{{ title }}</h2>
      </nav>
      <span v-if="set" class="sets-summary" data-testid="set-summary">{{ summary }}</span>
      <span v-if="views.length > 1" class="sets-views">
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

    <p v-if="set === undefined && failed" class="sets-muted" role="alert" data-testid="set-failed">
      {{ failed }} <button type="button" data-testid="set-retry" @click="load">{{ S.tryAgain }}</button>
    </p>
    <p v-else-if="set === undefined && slow" class="sets-loading" role="status" data-testid="set-loading">
      <span class="sets-spinner" aria-hidden="true" />{{ S.loading }}
    </p>

    <p v-else-if="set === null" class="sets-muted">
      {{ S.notASet }} <button type="button" data-testid="set-make-again" @click="makeAgain">{{ S.makeAgain }}</button>
    </p>

    <template v-else-if="set">
      <div class="sets-tools">
        <!-- As its list, a board (1116) or a calendar (1117), once there is a choice or a date for one. -->
        <button v-if="groupers(set).length || datesOf(set).length" ref="viewButton" type="button" aria-haspopup="menu" :aria-expanded="choosingView" data-testid="set-view-as" @click="viewMenu">{{ S.view(board ? S.board : calendar ? S.calendar : S.list) }}</button>
        <button ref="filterButton" type="button" aria-haspopup="dialog" :aria-expanded="dropped === 'filters'" :class="{ 'sets-on': set.list.filters.length }" data-testid="set-filter-toggle" @click="toggle('filters')">{{ S.filters(set.list.filters.length) }}</button>
        <button ref="columnsButton" type="button" aria-haspopup="dialog" :aria-expanded="dropped === 'columns'" data-testid="set-columns-toggle" @click="toggle('columns')">{{ S.columns }}</button>
        <button ref="sortButton" type="button" aria-haspopup="menu" :aria-expanded="sorting" :class="{ 'sets-on': sortName }" data-testid="set-sort-toggle" @click="sortMenu">{{ S.sort(sortName) }}</button>
        <!-- Where a document clicked opens (0490, 0541): as a page, in a peek over it, as Notion's databases offer; a tab; a pane. -->
        <button ref="openButton" type="button" aria-haspopup="menu" :aria-expanded="choosingOpen" :title="S.openAsHelp" data-testid="set-open-as" @click="openMenu">{{ S.openAs(openChoiceOf(openWays, set.list.open)?.name ?? '') }}</button>
      </div>
      <nav v-if="folders.length" class="sets-folders" :aria-label="S.folders" data-testid="set-folders">
        <button
          v-for="f in folders"
          :key="f.path"
          type="button"
          :data-testid="`set-folder:${f.path}`"
          @click="nav.showFolder(f.path, undefined, { in: openIn($event) })"
          @contextmenu.prevent="nav.fileMenu(`${f.path}/`, { x: $event.clientX, y: $event.clientY })"
        ><FileIcon :icon="FOLDER" /><span>{{ f.name }}</span></button>
      </nav>
      <Teleport v-if="dropTarget" :to="dropTarget">
        <SetFilters v-if="dropped === 'filters'" :set="set" :items="items" @update="updateFilters" />
        <SetColumns v-else-if="dropped === 'columns'" :set="set" :items="items" :drag="ctx.drag" :name-of="nameOfField" @update="updateColumns" />
        <SetFields
          v-else-if="dropped === 'fields' && fieldsItem"
          :key="fieldsItem.path"
          :item="fieldsItem"
          :title="titleOf(fieldsItem)"
          :columns="sheetColumns"
          :focus="fieldsOf?.focus ?? null"
          :suggestions="suggest"
          :innate-text="innateText"
          @set="(key, v) => setField(fieldsItem!, key, v)"
          @open="openFromFields"
        />
      </Teleport>

      <div v-if="board" ref="rowsEl" v-on="watched">
        <SetBoard
          :key="board.key"
          :drag="ctx.drag"
          :by="board"
          :columns="cardsIn"
          :title="title"
          :title-of="titleOf"
          :chips-for="chipsFor"
          :finished="finished"
          :fresh="isFresh"
          :may-change="mayChange"
          :arrangeable="arrangeable"
          :adding="adding"
          :adding-to="addingTo"
          @move="(i, value) => setField(i, board!.key, value)"
          @arrange="arrangeRow"
          @nudge="nudge"
          @open="openRow"
          @fields="showFields"
          @menu="(path, e) => nav.fileMenu(path, { x: e.clientX, y: e.clientY })"
          @add="(value) => (addingTo = value)"
        >
          <template #new>
            <form class="sets-new" @submit.prevent="addItem(true)"><SetNewField ref="newField" v-model="newTitle" focused v-bind="newEvents" /></form>
          </template>
        </SetBoard>
      </div>
      <div v-else-if="calendar" ref="rowsEl" v-on="watched">
        <SetCalendar
          :key="calendar.key"
          :drag="ctx.drag"
          :folder="folder"
          :by="calendar"
          :items="rows"
          :sorted="!arrangeable"
          :narrow="room !== null && room < MONTH"
          :title="title"
          :title-of="titleOf"
          :chips-for="chipsFor"
          :finished="finished"
          :fresh="isFresh"
          :may-change="mayChange"
          :adding="adding"
          :adding-to="addingTo"
          @move="(i, day) => setField(i, calendar!.key, day)"
          @open="openRow"
          @fields="showFields"
          @menu="(path, e) => nav.fileMenu(path, { x: e.clientX, y: e.clientY })"
          @add="(day) => (addingTo = day)"
        >
          <template #new>
            <form class="sets-new" @submit.prevent="addItem(true)"><SetNewField ref="newField" v-model="newTitle" focused v-bind="newEvents" /></form>
          </template>
        </SetCalendar>
      </div>
      <div
        v-else
        ref="rowsEl"
        v-rows
        :class="['sets-rows', { 'sets-arrangeable': arrangeable }]"
        :role="narrow ? 'list' : 'table'"
        :style="narrow ? undefined : grid"
        :aria-label="title"
        :title="arrangeable ? S.dragHint : S.sortedHint"
        v-on="watched"
      >
        <div v-if="!narrow" v-headings class="sets-row sets-rows-head" role="row" data-testid="set-head">
          <template v-for="p in columns" :key="p?.key ?? ' title'">
            <span v-if="!p" v-heading="'title'" role="columnheader" :class="headingClass('title')" :aria-sort="ariaSort('title')">
              <button type="button" :title="S.sortHeader(S.title)" data-testid="set-head:title" @click="sortBy('title')">{{ S.title }}{{ sortMark('title') }}</button>
            </span>
            <span v-else v-heading="p.key" role="columnheader" :class="[headingClass(p.key), { 'sets-num': p.type === 'number', 'sets-check': p.type === 'checkbox' }]" :aria-sort="ariaSort(p.key)">
              <button type="button" :title="S.sortHeader(p.name)" :data-testid="`set-head:${p.key}`" @click="sortBy(p.key)">{{ p.name }}{{ sortMark(p.key) }}</button>
            </span>
          </template>
        </div>

        <form class="sets-row sets-new" @submit.prevent="addItem(true)">
          <SetNewField ref="newField" v-model="newTitle" :at="narrow ? undefined : titleColumn" v-bind="newEvents" />
        </form>

        <!-- Those typed and not yet made (0388): shown at once, as being added, where they will be: under the field, newest first (0681). -->
        <div
          v-for="a in [...adding].reverse()"
          :key="`adding:${a.key}`"
          class="sets-row sets-fresh sets-adding"
          :title="S.adding"
          :role="narrow ? 'listitem' : 'row'"
          aria-busy="true"
          :data-testid="`set-adding:${a.title}`"
        >
          <!-- In the places of the row it becomes (1023), its box there: nothing moves as it is made. -->
          <template v-if="narrow">
            <span v-if="lead" class="sets-card-check"><input type="checkbox" disabled tabindex="-1" :aria-label="lead.name" /></span>
            <span class="sets-item-title sets-card-title"><span class="sets-card-title-text">{{ a.title }}</span></span>
          </template>
          <span v-else role="cell" class="sets-cell" :style="{ gridColumn: `${titleColumn} / span 1` }"><input :value="a.title" readonly tabindex="-1" :aria-label="S.title" /></span>
        </div>

        <div
          v-for="i in rows"
          :key="i.path"
          v-arrange="i.path"
          :class="['sets-row', dropClass(i.path), { 'sets-dragging': dragging === i.path, 'sets-row-finished': finished(i), 'sets-fresh': isFresh(i) }]"
          :title="isFresh(i) ? S.fresh : undefined"
          :role="narrow ? 'listitem' : 'row'"
          :data-testid="`set-row:${i.path}`"
          :data-path="i.path"
          @keydown="nudge($event, i)"
          @dragstart="fromField"
          @contextmenu.prevent="nav.fileMenu(i.path, { x: $event.clientX, y: $event.clientY })"
        >
          <!-- As a list (0546): its first checkbox, its title (wrapping), its values as they read, its text. -->
          <template v-if="narrow">
            <span v-if="lead && !i.file" :class="['sets-card-check', { 'sets-imputed': cell(i, lead).imputed }]">
              <input
                type="checkbox"
                :checked="cell(i, lead).value === true"
                :aria-label="`${lead.name}: ${titleOf(i)}`"
                :title="lead.name"
                :data-testid="`set-check:${i.path}:${lead.key}`"
                @change="setField(i, lead.key, ($event.target as HTMLInputElement).checked)"
              />
            </span>
            <span class="sets-item-title sets-card-title" :title="S.open(titleOf(i))" @click="clickTitle(i, $event)">
              <input
                v-if="renaming === i.path"
                :value="titleText(i)"
                :placeholder="S.untitled"
                :aria-label="S.title"
                :data-testid="`set-item-title:${i.path}`"
                @input="typed(i, 'title', ($event.target as HTMLInputElement).value)"
                @change="saveTitle(i, ($event.target as HTMLInputElement).value)"
                @blur="renaming = null"
                @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
                @keydown.esc="revert($event, i, 'title')"
              />
              <span v-else :class="['sets-card-title-text', { 'sets-untitled': !titleText(i) }]" :data-testid="`set-card-title:${i.path}`">{{ titleText(i) || S.untitled }}</span>
              <button
                v-if="!i.file"
                type="button"
                class="sets-x sets-rename"
                :title="S.rename(titleOf(i))"
                :aria-label="S.rename(titleOf(i))"
                :data-testid="`set-rename:${i.path}`"
                @mousedown.prevent
                @click.stop="renameCard(i)"
              >✎</button>
            </span>
            <component
              :is="i.file ? 'div' : 'button'"
              v-if="cardColumns.length && (!i.file || chipsFor(i).length)"
              :type="i.file ? undefined : 'button'"
              :class="['sets-card-values', { 'sets-card-read': i.file }]"
              :aria-label="i.file ? undefined : S.fieldsOf(titleOf(i))"
              :data-testid="`set-card-values:${i.path}`"
              @click="i.file || showFields(i, $event)"
            >
              <SetChips :chips="chipsFor(i)" />
              <span v-if="!chipsFor(i).length" class="sets-card-none">{{ cardColumns.map((p) => p.name).join(' · ') }}</span>
            </component>
            <button
              v-if="set.list.body && (i.body || i.images)"
              type="button"
              class="sets-body"
              :title="S.bodyOpen"
              :data-testid="`set-body:${i.path}`"
              @click="openRow(i.path, $event)"
            ><span v-if="i.images" class="sets-images">{{ S.images(i.images) }}</span><span v-if="i.images && i.body" class="sets-images-sep" aria-hidden="true"> · </span><span v-if="i.body">{{ i.body }}</span><span v-else-if="!i.images" class="sets-muted">{{ S.noBody }}</span></button>
          </template>
          <template v-else>
          <template v-for="p in columns" :key="p?.key ?? ' title'">
            <span v-if="!p" role="cell" class="sets-cell sets-item-title" :title="S.open(titleOf(i))" @click="clickTitle(i, $event)">
              <!-- A file that is not a document (1108): its name, not typed in here (Rename… in its menu). -->
              <span v-if="i.file" class="sets-file" role="link" tabindex="0" :data-testid="`set-file:${i.path}`" @keydown.enter.prevent="openRow(i.path, $event)">{{ titleOf(i) }}</span>
              <input
                v-else
                :value="titleText(i)"
                :placeholder="S.untitled"
                :aria-label="S.title"
                :data-testid="`set-item-title:${i.path}`"
                @input="typed(i, 'title', ($event.target as HTMLInputElement).value)"
                @change="saveTitle(i, ($event.target as HTMLInputElement).value)"
                @keydown.enter.prevent="enterTitle($event, i)"
                @keydown.esc="revert($event, i, 'title')"
              />
              <button
                v-if="!i.file"
                type="button"
                class="sets-x sets-rename"
                :title="S.rename(titleOf(i))"
                :aria-label="S.rename(titleOf(i))"
                :data-testid="`set-rename:${i.path}`"
                @mousedown.prevent
                @click.stop="renameTitle($event)"
              >✎</button>
            </span>
            <!-- The fields such a file was given (1115), as they read: changed in its settings. -->
            <span v-else-if="i.file" role="cell" :class="['sets-cell', { 'sets-num': p.type === 'number' }]" :data-testid="`set-file-field:${i.path}:${p.key}`"><span class="sets-innate">{{ cell(i, p).value === true ? '✓' : cell(i, p).value === false ? '' : shown(cell(i, p).value) }}</span></span>
            <span v-else role="cell" :class="['sets-cell', { 'sets-num': p.type === 'number', 'sets-check': p.type === 'checkbox', 'sets-imputed': cell(i, p).imputed }]" :title="cell(i, p).imputed && cell(i, p).value !== null ? S.imputed(p.name) : undefined">
              <span
                v-if="isInnate(p.key)"
                class="sets-innate"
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
                class="sets-x sets-clear"
                :title="S.clear(p.name, shown(p.default))"
                :aria-label="S.clear(p.name, shown(p.default))"
                :data-testid="`set-clear:${i.path}:${p.key}`"
                @click="setField(i, p.key, null)"
              >×</button>
            </span>
          </template>
          <button
            v-if="set.list.body"
            type="button"
            class="sets-body"
            :style="{ gridColumn: `${titleColumn} / -1` }"
            :title="S.bodyOpen"
            :data-testid="`set-body:${i.path}`"
            @click="openRow(i.path, $event)"
          ><span v-if="i.images" class="sets-images" :data-testid="`set-images:${i.path}`">{{ S.images(i.images) }}</span><span v-if="i.images && i.body" class="sets-images-sep" aria-hidden="true"> · </span><span v-if="i.body">{{ i.body }}</span><span v-else-if="!i.images" class="sets-muted">{{ S.noBody }}</span></button>
          </template>
        </div>

      </div>
      <p v-if="!all.length && !adding.length" class="sets-muted sets-empty">{{ S.empty }}</p>
      <p v-else-if="!rows.length && !adding.length" class="sets-muted sets-empty" data-testid="set-none-shown">{{ finishedCount ? S.allFinished : S.noneShown }}</p>
      <p v-if="finishedCount" class="sets-finished" data-testid="set-finished">
        {{ S.finishedCount(finishedCount) }} ·
        <button type="button" class="sets-link" data-testid="set-finished-toggle" @click="change({ list: { hideFinished: !hideFinished } })">{{ hideFinished ? S.showFinished : S.hideFinished }}</button>
      </p>
      <datalist v-for="p in properties.filter((x) => optionsOf(x).length)" :id="`set-options-${p.key}`" :key="p.key"><option v-for="o in optionsOf(p)" :key="o" :value="o" /></datalist>
    </template>
  </div>
</template>
