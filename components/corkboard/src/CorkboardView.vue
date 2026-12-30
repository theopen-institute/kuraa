<script setup lang="ts">
// A folder in the main area (0096), as index cards (the corkboard) or as rows
// (the outline): what is in it, in the file tree's order (its .kuraa-order, then
// by name), each document with its synopsis, label, status, keywords and words; each
// folder with its documents and words. Drag a card or a row to arrange them,
// or Alt+↑/↓ on one (the folder's order, the file tree's too). A document's title opens it, as its card does
// wherever nothing is edited; a folder's, that folder here. A synopsis (on a card, and in the outline), a
// label, a status and a target are edited in place, into the document's
// header, open or not. Labels and keywords are in the workspace's colours, its fields
// by what it calls them (Document details', 1118). The outline's columns are chosen
// under Columns, and it is sorted by one by pressing its heading; sorted, its rows are
// not arranged by hand.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch, type Directive } from 'vue';
import { KURAA_DOCUMENTS, droppedTree, openIn, type FolderTabFrame, type NavigationFile, type PageContext, type WindowMenuItem } from '@kuraa-writer/page-kit';
import { buildTree, nudgeName, shownName, type Folder } from '@kuraa-writer/feature-kit/workspace';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import { DEFAULT_STATUSES, DETAILS_FIELDS, labelColour } from '@kuraa-writer/details/contract';
import { valueOf, type Property, type SetItem, type Value } from '@kuraa-writer/sets/contract';
import type { DocumentCard, FolderCard } from './index.js';
import { columnsOf, headed, inOrder, keepOutline, readOutline, TARGET, toggled, WORDS, type Outline } from './outline.js';
import { S } from './strings.js';
import { CARDS } from './routes.js';

const props = defineProps<{ page: PageContext; tab: FolderTabFrame; mode: 'cards' | 'rows' }>();
const { page, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();

/** A folder's icon, as the file tree draws it. */
const FOLDER = { paths: ['M1.5 12.5v-9h4.25l1.5 1.5h7.25v7.5z'] };
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, the folders' orders), asked again when it says they changed; one file edited alone
// (0834: its title typed), that one taken as told, its card's details not asked of the host again.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const stopChange = nav.onChange((file) => {
  if (file) {
    files.value = files.value.map((f) => (f.path === file.path ? file : f));
    return;
  }
  files.value = nav.files();
  changes.value++;
  void loadCards();
});

// What Document details says of the workspace's fields (1118): their names, their colours; its own ways where it is not in use.
const details = computed(() => page.service(DETAILS_FIELDS));
const colourOfLabel = (label: string) => details.value?.labelColour(label) ?? labelColour(label);
const colourOfKeyword = (keyword: string) => details.value?.keywordColour(keyword) ?? labelColour(keyword);

// The outline's columns, those shown, and its sort (outline.ts).
const outline = ref<Outline>(readOutline());
const allColumns = computed(() => columnsOf(details.value?.names() ?? {}, details.value?.own() ?? []));
const columns = computed(() => allColumns.value.filter((c) => outline.value.columns.includes(c.key)));
/** What it is sorted by: a column here (another workspace's field is none), or the title. */
const sort = computed(() => {
  const s = outline.value.sort;
  return s && (s.key === 'title' || columns.value.some((c) => c.key === s.key)) ? s : null;
});
function putOutline(next: Outline) {
  outline.value = next;
  held.value = new Map();
  keepOutline(next);
}
const columnsButton = useTemplateRef<HTMLButtonElement>('columnsButton');
function chooseColumns() {
  const items: WindowMenuItem[] = allColumns.value.map((c) => ({
    label: c.name,
    checked: outline.value.columns.includes(c.key),
    testid: `cork-column:${c.key}`,
    run: () => putOutline(toggled(outline.value, c.key)),
  }));
  void page.window.menu(columnsButton.value!, items);
}
const sortMark = (key: string) => (sort.value?.key === key ? (sort.value.descending ? ' ▼' : ' ▲') : '');
const ariaSort = (key: string) => (sort.value?.key === key ? (sort.value.descending ? 'descending' : 'ascending') : undefined);
/** The columns' widths: the title's and the words', shares of the row; the numbers', their own. */
const tracks = computed(() => ['minmax(8em, 3fr)', ...columns.value.map((c) => (c.key === TARGET ? '7em' : c.type === 'number' || c.type === 'checkbox' ? '6em' : 'minmax(0, 2fr)'))].join(' '));
/** The workspace's own fields shown, asked of the host with the cards. */
const asksFor = computed(() => (props.mode === 'rows' ? columns.value.filter((c) => details.value?.own().some((p) => p.key === c.key)).map((c) => c.key).join(',') : ''));
watch(asksFor, () => void loadCards());

/** What the host says of each card: details, words, targets. */
const cards = shallowRef<{ documents: Record<string, DocumentCard>; folders: Record<string, FolderCard> }>({ documents: {}, folders: {} });
/** Whether the host has said: until then no counts are shown, not 0 words for each (0895). */
const loaded = ref(false);
let asked = 0;
async function loadCards() {
  const n = ++asked;
  try {
    const r = await page.route(CARDS, { query: { folder, ...(asksFor.value ? { fields: asksFor.value } : {}) } });
    if (n === asked) {
      cards.value = withWriting(r);
      loaded.value = true;
    }
  } catch (e) {
    if (n === asked) page.notify(page.explain(e).text, 'warn');
  }
}
/**
 * The fields saved here that the host has not yet said it wrote, by path, then their key in the header. Cards answering meanwhile (asked
 * before the field was saved, or read by the host before it had it) are shown with them laid over, so they never put
 * back the value they replace (a status just changed, the old one again until the next answer).
 */
const writing = new Map<string, Map<string, { value: unknown; n: number }>>();
let written = 0;
/** Where a card has a field of the header, by its key: the details' and the target apart, the workspace's own among `fields`. */
const APART: { [key: string]: 'synopsis' | 'label' | 'status' | 'keywords' | 'target' | undefined } = { synopsis: 'synopsis', label: 'label', status: 'status', keywords: 'keywords', [TARGET]: 'target' };
const fieldOf = (card: DocumentCard | null, key: string): unknown => (card ? (APART[key] ? card[APART[key]] : card.fields[key]) ?? null : null);
function withField(card: DocumentCard, key: string, value: unknown): DocumentCard {
  const apart = APART[key];
  if (apart) return { ...card, [apart]: apart === 'keywords' ? (value ?? []) : value };
  return { ...card, fields: { ...card.fields, [key]: value as DocumentCard['fields'][string] } };
}
function withWriting(r: typeof cards.value): typeof cards.value {
  if (!writing.size) return r;
  const documents = { ...r.documents };
  for (const [path, w] of writing) {
    const card = documents[path];
    if (card) documents[path] = [...w].reduce((c, [key, { value }]) => withField(c, key, value), card);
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

/** How many of what is in a folder its card names (0908): with a synopsis above them, one fewer. */
const PEEK = 4;
/**
 * What a folder's card shows of what is in it (0908): its first few documents and folders by title, in the file tree's
 * order, as its board would show them, and how many more there are. Its own text (0147) is its synopsis, not among them.
 */
function peekOf(dir: Folder<NavigationFile>): { titles: { title: string; folder: boolean }[]; more: number } {
  const room = dir.text ? PEEK - 1 : PEEK;
  const titles = dir.children.slice(0, room).map((c) => (c.folder ? { title: c.folder.text ? shownName(c.folder.text) : c.name, folder: true } : { title: shownName(c.file), folder: false }));
  return { titles, more: dir.children.length - titles.length };
}

/** What is in the folder, in the file tree's order. */
const items = computed(() => {
  void changes.value;
  let dir: Folder<NavigationFile> | undefined = buildTree(files.value, (f) => nav.order(f), (f, names) => page.files.folderText(f, names));
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  return (dir?.children ?? []).map((c) => {
    // A folder with text of its own (0147): its text's title.
    if (c.folder) return { kind: 'folder' as const, path: c.folder.path, name: c.name, title: c.folder.text ? shownName(c.folder.text) : c.name, card: cards.value.folders[c.folder.path] ?? null, icon: FOLDER, peek: peekOf(c.folder) };
    const isDoc = !!c.file.type && !!page.files.typeOf(c.file.path)?.prose;
    return { kind: isDoc ? ('document' as const) : ('file' as const), path: c.file.path, name: c.name, title: shownName(c.file), card: cards.value.documents[c.file.path] ?? null, type: c.file.type, icon: nav.icon(c.file) };
  });
});
type Item = (typeof items.value)[number];

/** A card as a set's list has a document, to be sorted as one, and its fields read as their kinds have them. */
function asRow(i: Item): SetItem {
  const row = { path: i.path, title: i.title, body: '' };
  if (i.kind === 'document') {
    const c = docCard(i);
    return { ...row, fields: c ? { ...c.fields, label: c.label, status: c.status, keywords: c.keywords, [WORDS]: c.words, [TARGET]: c.target } : {} };
  }
  // No field of a document's, nor its default: a folder has its words alone.
  return sort.value?.key === WORDS && i.kind === 'folder' ? { ...row, fields: { [WORDS]: folderCard(i)?.words ?? null } } : { ...row, fields: {}, file: true };
}
/**
 * The rows changed here while the outline is sorted, each as it was before (as a set's, 0540, 0650): sorted by that, so
 * that none goes from under the pointer or the keys as its value changes; until you are done in the rows (settle).
 */
const held = shallowRef(new Map<string, SetItem>());
/** The outline's rows: in the folder's order, or sorted. */
const rows = computed(() => {
  if (!sort.value) return items.value;
  const by = new Map(items.value.map((i) => [i.path, i]));
  return inOrder(items.value.map((i) => held.value.get(i.path) ?? asRow(i)), sort.value, columns.value).map((r) => by.get(r.path)!);
});
/** Done in the rows, the pointer and the keys elsewhere: those held take their places. */
let pointerIn = false;
function pointerAt(e: PointerEvent, inside: boolean) {
  if (e.pointerType === 'touch') return;
  pointerIn = inside;
  if (!inside && !rowsEl.value?.contains(document.activeElement)) settle();
}
function focusLeft(e: FocusEvent) {
  if (!pointerIn && !rowsEl.value?.contains(e.relatedTarget as Node | null)) settle();
}
function settle() {
  if (held.value.size) held.value = new Map();
}
const rowsEl = useTemplateRef<HTMLElement>('rowsEl');
/** Whether what is shown may be arranged by hand: not while it is sorted. */
const arrangeable = computed(() => props.mode === 'cards' || !sort.value);

const summary = computed(() => {
  const docs = items.value.filter((i) => i.kind === 'document');
  const subs = items.value.filter((i) => i.kind === 'folder');
  const count = docs.length + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.documents ?? 0), 0);
  const words = docs.reduce((n, d) => n + ((d.card as DocumentCard | null)?.words ?? 0), 0) + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.words ?? 0), 0);
  return S.summary(count, words, items.value.filter((i) => i.kind === 'file').length);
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

/** Whether something was being edited as the card was pressed: the press then only ends that, and opens nothing. */
let endsEdit = false;
function pressed() {
  endsEdit = !!editing.value || !!document.activeElement?.closest('.corkboard-view input:not([type="checkbox"])');
}
/** A card or a row clicked where nothing of its own is (its title, its synopsis, a field): opened, as by its title. */
function openAround(i: Item, e: MouseEvent) {
  if (endsEdit || (e.target as Element).closest('button, input, textarea, select, .corkboard-field')) return;
  openItem(i, e);
}
/** Whether it opens at all: a file Kuraa has no way to show does not. */
const opens = (i: Item) => i.kind === 'folder' || !!i.type;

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
  const v = fieldOf(docCard(i), field);
  return v === null ? '' : String(v);
}
/** A field as its kind has it, a workspace's own by its default where the document has none (said faintly, not written). */
const cell = (i: Item, c: Property) => valueOf(asRow(i), c);
/** The row being edited: the keywords in use are offered in its field alone, not listed again for every row. */
const editedRow = ref<string | null>(null);
function typed(i: Item, field: string, value: string) {
  drafts.value = { ...drafts.value, [draftKey(i, field)]: value };
}
/** What was typed, as the header has it: a target a whole number, the rest trimmed; nothing, no field at all. */
function asKept(field: string, value: unknown): unknown {
  if (field === TARGET) {
    const n = Number(String(value).replace(/[,_ ]/g, ''));
    return n >= 1 ? Math.round(n) : null;
  }
  if (typeof value === 'string') return value.trim() || null;
  return Array.isArray(value) && !value.length ? null : (value ?? null);
}
/** A field of the header (by its key there) saved: what is typed, or a value of its kind. */
async function save(i: Item, field: string, value: unknown) {
  if (editing.value?.path === i.path && editing.value.field === field) editing.value = null;
  const rest = { ...drafts.value };
  delete rest[draftKey(i, field)];
  drafts.value = rest;
  const card = i.card as DocumentCard | null;
  const was = asKept(field, fieldOf(card, field));
  const next = field === 'target' ? (Number(String(value).replace(/[,_ ]/g, '')) >= 1 ? Math.round(Number(String(value).replace(/[,_ ]/g, ''))) : null) : String(value ?? '').trim() || null;
  if (JSON.stringify(next) === JSON.stringify(was)) return;
  if (sort.value && props.mode === 'rows' && !held.value.has(i.path)) held.value = new Map(held.value).set(i.path, asRow(i));
  // Shown at once; the host's word follows.
  const n = ++written;
  writing.set(i.path, (writing.get(i.path) ?? new Map()).set(field, { value: next, n }));
  cards.value = withWriting(cards.value);
  try {
    await page.service(KURAA_DOCUMENTS).setHeader(i.path, { [field]: next });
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
const statuses = computed(() => [...new Set([...(details.value?.statuses() ?? DEFAULT_STATUSES), ...Object.values(cards.value.documents).map((c) => c.status).filter((s): s is string => !!s)])]);
const keywords = computed(() => [...new Set(Object.values(cards.value.documents).flatMap((c) => c.keywords))].sort((a, b) => a.localeCompare(b)));
const labels = computed(() => [...new Set(Object.values(cards.value.documents).map((c) => c.label).filter((s): s is string => !!s))]);

// Arranging: dragged between cards (before or after one, by the side the pointer is on) or rows (above or below).
// The drag is the page's (`ctx.drag`, 0426 H4): what is dragged is this board's own data, marked by the board, so only
// this board's cards and rows are taken (a drag from the other view of it, in another tab, is not); the one last
// pointed at stays where it lands while the pointer is between two (sticky), as long as it is on the board (a target
// itself, for that).
const board = Symbol('board');
type Arranged = { board: symbol; path: string };
const dragging = ref<string | null>(null);
const dropAt = ref<{ path: string; side: 'before' | 'after' } | null>(null);
const ours = (data: unknown): data is Arranged => typeof data === 'object' && data !== null && (data as Arranged).board === board && typeof (data as Arranged).path === 'string';
const pathOf = new WeakMap<HTMLElement, string>();
const stops = new WeakMap<HTMLElement, () => void>();
/** The side of a card or a row a drop lands by. */
const sideOf = (edge: string | null): 'before' | 'after' | null => (edge === 'left' || edge === 'top' ? 'before' : edge === 'right' || edge === 'bottom' ? 'after' : null);
/** A card or a row, attached to the drag as it is drawn, let go of as it goes. */
const vArrange: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    pathOf.set(el, value);
    const stopItem = page.drag.item(el, { data: () => ({ board, path: pathOf.get(el)! }) });
    const stopTarget = page.drag.target(el, {
      accepts: (d) => arrangeable.value && ours(d.data) && d.data.path !== pathOf.get(el),
      sticky: true,
      hitbox: () => (props.mode === 'cards' ? 'horizontal' : 'vertical'),
      // Shown while it is where the drag would land; let go of only by the card that showed it.
      over: (where) => {
        const path = pathOf.get(el)!;
        const side = where && sideOf(where.edge);
        if (side) shown({ path, side });
        else if (dropAt.value?.path === path) shown(null);
      },
      drop: (d, where) => {
        const side = sideOf(where.edge);
        if (arrangeable.value && ours(d.data) && side) arrange(d.data.path, { path: pathOf.get(el)!, side });
      },
    });
    stops.set(el, () => {
      stopItem();
      stopTarget();
    });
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
    stops.set(el, page.drag.target(el, { accepts: (d) => ours(d.data), drop: () => {} }));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/**
 * The whole view, its empty room too, takes files and folders dragged in from the computer (0853), into the folder
 * shown, as the file tree's row of that folder would (0209, 0301): nothing took them here, and they were refused.
 */
const filesOver = ref(false);
const vTakesFiles: Directive<HTMLElement> = {
  mounted(el) {
    stops.set(el, page.drag.target(el, {
      outside: true,
      accepts: (d) => d.outside,
      over: (where, d) => (filesOver.value = !!where && !!d?.outside),
      drop: (d) => {
        filesOver.value = false;
        if (!d.outside || !d.items.length) return;
        void droppedTree(d.items).then(({ files: found, emptyFolders }) => {
          if (found.length || emptyFolders.length) void nav.addFiles(folder, found.map((f) => f.file), found.map((f) => f.path), emptyFolders);
        });
      },
    }));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
function shown(at: { path: string; side: 'before' | 'after' } | null) {
  if (at?.path !== dropAt.value?.path || at?.side !== dropAt.value?.side) dropAt.value = at;
}
const stopDrag = page.drag.onDrag(({ phase, dragged }) => {
  if (!ours(dragged.data)) return;
  if (phase === 'start') dragging.value = dragged.data.path;
  else if (phase === 'end') {
    dragging.value = null;
    dropAt.value = null;
  }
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
  if (!arrangeable.value || (e.target as HTMLElement).closest('input, textarea, select')) return;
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
const dropClass = (i: Item) => (dropAt.value?.path === i.path ? `corkboard-drop-${dropAt.value.side}` : '');

watch(() => props.mode, () => (editing.value = null));
const docCard = (i: Item) => i.card as DocumentCard | null;
const folderCard = (i: Item) => i.card as FolderCard | null;
</script>

<template>
  <div ref="root" v-takes-files :class="['corkboard-view', `corkboard-mode-${mode}`, { 'corkboard-files-over': filesOver }]" data-testid="corkboard">
    <header class="corkboard-head">
      <nav class="corkboard-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="corkboard-crumb" :data-testid="`cork-crumb:${c.path}`" @click="nav.showFolder(c.path, tab.viewKey())">{{ c.name }}</button>
          <span class="corkboard-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="cork-title">{{ title }}</h2>
      </nav>
      <span v-if="loaded" class="corkboard-summary" data-testid="cork-summary">{{ summary }}</span>
      <button v-if="mode === 'rows'" ref="columnsButton" type="button" class="corkboard-columns" aria-haspopup="menu" data-testid="cork-columns" @click="chooseColumns">{{ S.chooseColumns }}</button>
      <span v-if="views.length > 1" class="corkboard-views">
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
    <p v-if="!items.length" class="corkboard-empty">{{ S.empty }}</p>

    <!-- The corkboard: a card for each, in the folder's order. -->
    <ul v-else-if="mode === 'cards'" v-board class="corkboard-cards" :title="S.dragHint">
      <li
        v-for="i in items"
        :key="i.path"
        v-arrange="i.path"
        :class="['corkboard-card', `corkboard-${i.kind}`, dropClass(i), { 'corkboard-dragging': dragging === i.path, 'corkboard-opens': opens(i) }]"
        :style="docCard(i)?.label ? { '--label': colourOfLabel(docCard(i)!.label!) } : undefined"
        :data-testid="`card:${i.path}`"
        :data-path="i.path"
        @pointerdown.capture="pressed"
        @click="openAround(i, $event)"
        @keydown="nudge($event, i)"
      >
        <button type="button" class="corkboard-card-title" :title="i.kind === 'folder' ? S.openFolder(i.title) : S.open(i.title)" :data-testid="`card-open:${i.path}`" @click="openItem(i, $event)"><FileIcon class="corkboard-icon" :icon="i.icon" />{{ i.title }}</button>
        <template v-if="i.kind === 'document'">
          <textarea
            v-if="editing?.path === i.path && editing.field === 'synopsis'"
            v-model="draft"
            class="corkboard-synopsis-edit"
            rows="1"
            :style="editHeight ? { minHeight: `${editHeight + 6}px` } : undefined"
            :placeholder="S.synopsisPlaceholder"
            :data-testid="`card-synopsis-edit:${i.path}`"
            @blur="save(i, 'synopsis', draft)"
            @keydown.enter.exact.prevent="($event.target as HTMLTextAreaElement).blur()"
            @keydown.esc="editing = null"
          />
          <button v-else type="button" class="corkboard-synopsis" :data-testid="`card-synopsis:${i.path}`" @click="startEdit(i, 'synopsis', docCard(i)?.synopsis ?? null, $event)">
            <span v-if="docCard(i)?.synopsis">{{ docCard(i)!.synopsis }}</span>
            <span v-else class="corkboard-muted">{{ S.noSynopsis }}</span>
          </button>
          <div v-if="docCard(i)?.keywords.length" class="corkboard-keywords">
            <FieldInput plain kind="tags" :value="docCard(i)!.keywords" :label="S.columns.keywords" :colour-of="colourOfKeyword" :testid="`card-keywords:${i.path}`" />
          </div>
          <footer class="corkboard-card-foot">
            <span v-if="docCard(i)?.label" class="corkboard-label">{{ docCard(i)!.label }}</span>
            <span v-if="docCard(i)?.status" class="corkboard-status">{{ docCard(i)!.status }}</span>
            <span v-if="loaded" class="corkboard-words">{{ S.words(docCard(i)?.words ?? 0, docCard(i)?.target ?? null) }}</span>
          </footer>
        </template>
        <template v-else-if="i.kind === 'folder'">
          <!-- A folder with text of its own (0147): its text's synopsis too. -->
          <p v-if="folderCard(i)?.synopsis" class="corkboard-synopsis corkboard-folder-synopsis" :data-testid="`card-synopsis:${i.path}`">{{ folderCard(i)!.synopsis }}</p>
          <!-- Its first few things by title (0908): what is in it, seen without going in. -->
          <ul v-if="i.peek.titles.length" class="corkboard-peek" :data-testid="`card-peek:${i.path}`">
            <li v-for="(t, n) in i.peek.titles" :key="n" :class="{ 'corkboard-peek-folder': t.folder }">{{ t.title }}</li>
            <li v-if="i.peek.more" class="corkboard-peek-more">{{ S.andMore(i.peek.more) }}</li>
          </ul>
          <footer class="corkboard-card-foot">
            <span v-if="loaded" class="corkboard-words">{{ S.folderCounts(folderCard(i)?.documents ?? 0, folderCard(i)?.words ?? 0) }}</span>
          </footer>
        </template>
        <p v-else class="corkboard-muted">{{ S.file }}</p>
      </li>
    </ul>

    <!-- The outline: two lines for each: its title and its details in columns; below, its synopsis, indented. Edited in place. -->
    <div
      v-else
      ref="rowsEl"
      v-board
      :class="['corkboard-rows', { 'corkboard-arrangeable': arrangeable }]"
      role="table"
      :aria-label="title"
      :style="{ '--corkboard-columns': tracks }"
      @pointermove="pointerAt($event, true)"
      @pointerleave="pointerAt($event, false)"
      @focusout="focusLeft"
    >
      <div class="corkboard-rows-head" role="row">
        <span v-for="c in [{ key: 'title', name: S.columns.title, type: 'text' as const }, ...columns]" :key="c.key" role="columnheader" :class="[`corkboard-is-${c.type}`, { 'corkboard-num': c.type === 'number' }]" :aria-sort="ariaSort(c.key)">
          <button type="button" :title="S.sortHeader(c.name)" :data-testid="`cork-head:${c.key}`" @click="putOutline(headed(outline, sort, c.key))">{{ c.name }}{{ sortMark(c.key) }}</button>
        </span>
      </div>
      <div
        v-for="i in rows"
        :key="i.path"
        v-arrange="i.path"
        :class="['corkboard-row', `corkboard-${i.kind}`, dropClass(i), { 'corkboard-dragging': dragging === i.path, 'corkboard-opens': opens(i) }]"
        role="row"
        :data-testid="`row:${i.path}`"
        :data-path="i.path"
        @pointerdown.capture="pressed"
        @focusin="editedRow = i.path"
        @click="openAround(i, $event)"
        @keydown="nudge($event, i)"
      >
        <span class="corkboard-row-title" role="cell">
          <span v-if="docCard(i)?.label" class="corkboard-dot" :style="{ backgroundColor: colourOfLabel(docCard(i)!.label!) }" :title="docCard(i)!.label!" />
          <button type="button" :data-testid="`row-open:${i.path}`" @click="openItem(i, $event)"><FileIcon class="corkboard-icon" :icon="i.icon" />{{ i.title }}</button>
        </span>
        <template v-for="c in columns" :key="c.key">
          <span v-if="c.key === WORDS" role="cell" class="corkboard-num corkboard-is-number" :data-testid="`row-words:${i.path}`">{{ loaded && i.kind !== 'file' ? ((i.kind === 'folder' ? folderCard(i) : docCard(i))?.words ?? 0).toLocaleString() : '' }}</span>
          <span v-else-if="i.kind !== 'document'" role="cell" :class="`corkboard-is-${c.type}`" />
          <span v-else-if="c.key === 'label'" role="cell" class="corkboard-is-text"><input :value="fieldValue(i, 'label')" list="cork-labels" :aria-label="c.name" :data-testid="`row-label:${i.path}`" @input="typed(i, 'label', ($event.target as HTMLInputElement).value)" @change="save(i, 'label', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'label', ($event.target as HTMLInputElement).value)" /></span>
          <span v-else-if="c.key === 'status'" role="cell" class="corkboard-is-text"><input :value="fieldValue(i, 'status')" list="cork-statuses" :aria-label="c.name" :data-testid="`row-status:${i.path}`" @input="typed(i, 'status', ($event.target as HTMLInputElement).value)" @change="save(i, 'status', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'status', ($event.target as HTMLInputElement).value)" /></span>
          <span v-else-if="c.key === TARGET" role="cell" class="corkboard-num corkboard-is-number"><input class="corkboard-num" :value="fieldValue(i, TARGET)" inputmode="numeric" :aria-label="c.name" :data-testid="`row-target:${i.path}`" @input="typed(i, TARGET, ($event.target as HTMLInputElement).value)" @change="save(i, TARGET, ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, TARGET, ($event.target as HTMLInputElement).value)" /></span>
          <!-- The keywords, and the workspace's own fields: each edited as the inspector edits it. -->
          <span v-else role="cell" :class="['corkboard-field', `corkboard-is-${c.type}`]">
            <FieldInput
              :kind="c.type"
              :value="cell(i, c).value"
              :imputed="cell(i, c).imputed && cell(i, c).value !== null"
              :options="c.options"
              :suggestions="c.key === 'keywords' && editedRow === i.path ? keywords : undefined"
              :label="c.name"
              :colour-of="c.key === 'keywords' ? colourOfKeyword : undefined"
              :testid="`row-field:${c.key}:${i.path}`"
              @set="(v: Value) => save(i, c.key, v)"
            />
          </span>
        </template>
        <span v-if="i.kind === 'document'" role="cell" class="corkboard-row-synopsis"><input :value="fieldValue(i, 'synopsis')" :placeholder="S.synopsisPlaceholder" :aria-label="S.columns.synopsis" :data-testid="`row-synopsis:${i.path}`" @input="typed(i, 'synopsis', ($event.target as HTMLInputElement).value)" @change="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" /></span>
        <span v-else role="cell" class="corkboard-row-synopsis corkboard-muted">{{ i.kind === 'file' ? S.file : loaded ? S.folderCard(folderCard(i)?.documents ?? 0, folderCard(i)?.words ?? 0) : '' }}</span>
      </div>
    </div>
    <datalist id="cork-labels"><option v-for="l in labels" :key="l" :value="l" /></datalist>
    <datalist id="cork-statuses"><option v-for="s in statuses" :key="s" :value="s" /></datalist>
  </div>
</template>
