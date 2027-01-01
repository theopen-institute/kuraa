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
// under Columns, as wide as their edges are dragged, and it is sorted by one by pressing its heading; sorted, its rows are
// not arranged by hand. Or the files and folders chosen together in the file tree (0150, 1117), wherever they are, in
// its order: no folder's to arrange. Cards and rows are chosen together as the file tree's rows are (1117): ⇧⌘-click
// (Shift+Ctrl-click elsewhere) one at a time, Shift-click a range, Escape none; dragged, moved by the keys, and by their
// menu, together.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type Directive } from 'vue';
import { KURAA_DOCUMENTS, droppedTree, openIn, type FolderTabFrame, type NavigationFile, type PageContext, type WindowMenuItem } from '@kuraa-writer/page-kit';
import { buildTree, chooseRows, chosenIn, nudgeName, placeName, shownName, type ChooseMode, type Folder } from '@kuraa-writer/feature-kit/workspace';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import { DEFAULT_STATUSES, DETAILS_FIELDS, labelColour } from '@kuraa-writer/details/contract';
import { asWritten, shown as shownValue, valueOf, type Property, type SetItem, type Value } from '@kuraa-writer/sets/contract';
import type { DocumentCard, FolderCard } from './index.js';
import { columnsOf, edgeMoved, headed, inOrder, keepOutline, readOutline, TARGET, toggled, tracksOf, WORDS, type Outline } from './outline.js';
import { S } from './strings.js';
import { CARDS, CHOSEN_CARDS } from './routes.js';

const props = defineProps<{ page: PageContext; tab: FolderTabFrame; mode: 'cards' | 'rows' }>();
const { page, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();
/** The files and folders chosen together in the file tree, where it shows those (0150); null for a folder. */
const selection = tab.selection();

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
const tracks = computed(() => tracksOf(columns.value, outline.value.widths));
/** The headings, the title's first: a column each. */
const headings = computed(() => [{ key: 'title', name: S.columns.title, type: 'text' as const }, ...columns.value]);
/** The edge after a heading moved (1131): dragged, or by ← and →; the columns on its two sides share their width differently. Pressed twice, every column is as wide as it was at first. */
function moveEdge(at: number, handle: HTMLElement): (by: number) => void {
  const px = [...handle.closest('[role="row"]')!.children].map((el) => el.getBoundingClientRect().width);
  const keys = headings.value.map((h) => h.key);
  return (by) => (outline.value = { ...outline.value, widths: { ...outline.value.widths, ...edgeMoved(keys, px, at, by) } });
}
function dragEdge(e: PointerEvent, at: number) {
  if (e.button !== 0) return;
  e.preventDefault();
  const handle = e.currentTarget as HTMLElement;
  const move = moveEdge(at, handle);
  const from = e.clientX;
  handle.setPointerCapture(e.pointerId);
  const moved = (m: PointerEvent) => move(m.clientX - from);
  handle.addEventListener('pointermove', moved);
  handle.addEventListener('lostpointercapture', () => {
    handle.removeEventListener('pointermove', moved);
    keepOutline(outline.value);
  }, { once: true });
}
function nudgeEdge(e: KeyboardEvent, at: number) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  moveEdge(at, e.currentTarget as HTMLElement)(e.key === 'ArrowLeft' ? -16 : 16);
  keepOutline(outline.value);
}
const usualWidths = () => putOutline({ ...outline.value, widths: {} });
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
    const keys = asksFor.value;
    const r = await (selection
      ? page.route(CHOSEN_CARDS, { body: { paths: selection, ...(keys ? { fields: keys.split(',') } : {}) } })
      : page.route(CARDS, { query: { folder, ...(keys ? { fields: keys } : {}) } }));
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

/** What is in the folder, or those chosen, in the file tree's order. */
const items = computed(() => {
  void changes.value;
  const tree = buildTree(files.value, (f) => nav.order(f), (f, names) => page.files.folderText(f, names));
  let dir: Folder<NavigationFile> | undefined = tree;
  for (const part of folder ? folder.split('/') : []) dir = dir?.folders.get(part);
  return (selection ? chosenIn(tree, selection) : dir?.children ?? []).map((c) => {
    // A folder with text of its own (0147): its text's title.
    if (c.folder) return { kind: 'folder' as const, path: c.folder.path, text: c.folder.text?.path, name: c.name, title: c.folder.text ? shownName(c.folder.text) : c.name, card: cards.value.folders[c.folder.path] ?? null, icon: FOLDER, own: c.folder.text ? c.folder.text.icon : page.files.folderIcon(c.folder.path), peek: peekOf(c.folder) };
    const isDoc = !!c.file.type && !!page.files.typeOf(c.file.path)?.prose;
    return { kind: isDoc ? ('document' as const) : ('file' as const), path: c.file.path, name: c.name, title: shownName(c.file), card: cards.value.documents[c.file.path] ?? null, type: c.file.type, icon: nav.icon(c.file) };
  });
});
type Item = (typeof items.value)[number];

/** A card as a set's list has a document, to be sorted as one, and its fields read as their kinds have them. */
function asRow(i: Item): SetItem {
  const row = { path: i.path, title: i.title, body: '' };
  // No document, so nothing by default (`file`): a folder has its words alone, another file what it was given.
  if (i.kind === 'folder') return { ...row, fields: { [WORDS]: folderCard(i)?.words ?? null }, file: true };
  const c = docCard(i);
  const fields = c ? { ...c.fields, label: c.label, status: c.status, keywords: c.keywords } : {};
  return i.kind === 'file' ? { ...row, fields, file: true } : { ...row, fields: { ...fields, [WORDS]: c?.words, [TARGET]: c?.target } };
}
/**
 * The rows changed here while the outline is sorted, each as it was before (as a set's, 0540, 0650): sorted by that, so
 * that none goes from under the pointer or the keys as its value changes; until you are done in the rows (settle).
 */
const held = shallowRef(new Map<string, SetItem>());
/** What is shown, as it is: the cards in the folder's order, the outline's rows in it or sorted. */
const rows = computed(() => {
  if (!sort.value || props.mode === 'cards') return items.value;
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
/** Whether what is shown may be arranged by hand: not while it is sorted, nor those chosen in the file tree, in no one folder. */
const arrangeable = computed(() => !selection && (props.mode === 'cards' || !sort.value));

const summary = computed(() => {
  const docs = items.value.filter((i) => i.kind === 'document');
  const subs = items.value.filter((i) => i.kind === 'folder');
  const count = docs.length + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.documents ?? 0), 0);
  const words = docs.reduce((n, d) => n + ((d.card as DocumentCard | null)?.words ?? 0), 0) + subs.reduce((n, f) => n + ((f.card as FolderCard | null)?.words ?? 0), 0);
  return S.summary(count, words, items.value.filter((i) => i.kind === 'file').length);
});
const title = computed(() => (selection ? S.chosenFiles(selection.length) : folder ? nameOf(folder) : nav.workspaceName() || S.top));
/** The folders above it, from the workspace down, each to show here instead (the whole workspace first). */
const above = computed(() => {
  const parts = folder ? folder.split('/') : [];
  return parts.length ? [{ path: '', name: nav.workspaceName() || S.top }, ...parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }))] : [];
});
const views = computed(() => tab.folderViews());

/** Opening: a document in the editor, a folder here; with ⌘ in a tab of its own, with ⌥ beside (0192). */
function openItem(i: Item, e?: MouseEvent) {
  choose(i, 'plain');
  const how = e ? openIn(e) : 'here';
  if (i.kind === 'folder') nav.showFolder(i.path, tab.viewKey(), { in: how });
  else if (i.type) nav.open(i.path, { in: how });
}

// Cards and rows chosen together (1117), by key (a folder's ending in `/`), as the file tree's rows are (0150, 0192);
// where a range begins.
const keyOf = (i: Item) => (i.kind === 'folder' ? `${i.path}/` : i.path);
const picked = shallowRef<readonly string[]>([]);
let anchor: string | null = null;
/** Those of them here now: one moved elsewhere, renamed or deleted is not. */
const chosen = computed(() => {
  const keys = new Set(picked.value);
  return new Set(rows.value.map(keyOf).filter((k) => keys.has(k)));
});
function choose(i: Item, mode: ChooseMode) {
  const next = chooseRows(rows.value.map(keyOf), [...chosen.value], anchor, keyOf(i), mode);
  anchor = next.anchor;
  picked.value = next.chosen;
}
/**
 * A click with Shift, before anything on the card or the row hears it: chosen, with ⌘ (Ctrl elsewhere) one at a time,
 * else a range. Not in its fields, where it selects text. The focus is its title's then, for the keys that move it.
 * Shift+Enter on its title as well, by its key: the click Firefox makes of it does not say Shift.
 */
function chooseBy(i: Item, e: MouseEvent | KeyboardEvent) {
  if (!e.shiftKey || (e.target as Element).closest('input, textarea, select')) return;
  e.preventDefault();
  e.stopPropagation();
  window.getSelection()?.removeAllRanges();
  choose(i, openIn(e) === 'tab' ? 'toggle' : 'range');
  (e.currentTarget as HTMLElement).querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
}
/** What goes with a card or a row dragged, or moved by the keys: those chosen, where it is one of them; else it alone. */
const goingWith = (i: Item) => (chosen.value.has(keyOf(i)) ? items.value.filter((x) => chosen.value.has(keyOf(x))) : [i]);
/** The view clicked where no card is, or Escape: none chosen. Escape in a field, or elsewhere on the page, is not the board's. */
function chooseNone() {
  picked.value = [];
}
function clickedAround(e: MouseEvent) {
  if (!(e.target as Element).closest('[data-path], button')) chooseNone();
}
function escaped(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || !chosen.value.size) return;
  const at = document.activeElement;
  if (at && at !== document.body && (!root.value?.contains(at) || at.closest('input, textarea, select'))) return;
  e.preventDefault();
  chooseNone();
}
onMounted(() => document.addEventListener('keydown', escaped));
onBeforeUnmount(() => document.removeEventListener('keydown', escaped));

/**
 * A card's or a row's menu (1115), as the file list's is: a peek over the page among it; for all those chosen, on one of
 * them (1117). Where text is typed, the text's own.
 */
function fileMenu(i: Item, e: MouseEvent) {
  if ((e.target as Element).closest('textarea, input, select')) return;
  e.preventDefault();
  nav.fileMenu(keyOf(i), { x: e.clientX, y: e.clientY }, chosen.value.has(keyOf(i)) ? [...chosen.value] : []);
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
/** What a file that is no document was given, as it reads. */
function given(i: Item, c: Property): string {
  const { value } = cell(i, c);
  return typeof value === 'boolean' ? (value ? '✓' : '') : shownValue(value);
}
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
  const next = asKept(field, value);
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
// itself, for that). One of those chosen takes them all with it (1117), none of them a place to drop. Files chosen in the
// file tree are in no one folder: nothing of them is arranged.
const board = Symbol('board');
type Arranged = { board: symbol; paths: string[] };
const dragging = shallowRef(new Set<string>());
const dropAt = ref<{ path: string; side: 'before' | 'after' } | null>(null);
const ours = (data: unknown): data is Arranged => typeof data === 'object' && data !== null && (data as Arranged).board === board && Array.isArray((data as Arranged).paths);
const pathOf = new WeakMap<HTMLElement, string>();
const stops = new WeakMap<HTMLElement, () => void>();
/** The side of a card or a row a drop lands by. */
const sideOf = (edge: string | null): 'before' | 'after' | null => (edge === 'left' || edge === 'top' ? 'before' : edge === 'right' || edge === 'bottom' ? 'after' : null);
/** A card or a row, attached to the drag as it is drawn, let go of as it goes. */
const vArrange: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    pathOf.set(el, value);
    const stopItem = selection ? () => {} : page.drag.item(el, { data: () => ({ board, paths: items.value.filter((i) => i.path === pathOf.get(el)).flatMap(goingWith).map((i) => i.path) }) });
    const stopTarget = page.drag.target(el, {
      accepts: (d) => arrangeable.value && ours(d.data) && !d.data.paths.includes(pathOf.get(el)!),
      // A keyword dropped on a card is given to its document, and to those chosen with it (1131).
      files: () => items.value.filter((i) => i.path === pathOf.get(el)).flatMap(goingWith).flatMap((i) => (i.kind === 'folder' ? i.text ?? [] : i.path)),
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
        if (arrangeable.value && ours(d.data) && side) arrange(d.data.paths, { path: pathOf.get(el)!, side });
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
 * shown, as the file tree's row of that folder would (0209, 0301): nothing took them here, and they were refused. Not
 * where files chosen together are shown: no folder is.
 */
const filesOver = ref(false);
const vTakesFiles: Directive<HTMLElement> = {
  mounted(el) {
    if (selection) return;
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
  if (phase === 'start') dragging.value = new Set(dragged.data.paths);
  else if (phase === 'end') {
    dragging.value = new Set();
    dropAt.value = null;
  }
});
onBeforeUnmount(stopDrag);
/** Those dragged, in the order they had, before or after another: the folder's order made at once, so undone at once. */
function arrange(from: string[], at: { path: string; side: 'before' | 'after' }) {
  const names = items.value.map((i) => i.name);
  const moved = from.map(nameOf);
  const rest = names.filter((n) => !moved.includes(n));
  const by = nameOf(at.path);
  const before = at.side === 'before' ? by : rest[rest.indexOf(by) + 1] ?? null;
  void nav.place(from[0]!, folder, placeName(names, moved, before));
}

/** A key on a card or a row: Shift+Enter chooses it, Space on its title peeks at its document (1158), Alt+↑ and ↓ move it. */
function onItemKey(e: KeyboardEvent, i: Item) {
  if (e.key === 'Enter') chooseBy(i, e);
  else if (e.key === ' ' && opens(i) && i.kind !== 'folder' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && (e.target as HTMLElement).closest('.corkboard-card-title, .corkboard-row-title button')) {
    // The title is a button, which Space would press: as it goes down here, and as it comes up in Firefox.
    e.preventDefault();
    e.target!.addEventListener('keyup', (up) => up.preventDefault(), { once: true });
    if (!e.repeat) nav.open(i.path, { in: 'peek' });
  }
  else nudge(e, i);
}
/**
 * Alt+↑ or Alt+↓ on a card or a row (0136: as in the file tree, where arranging here was by dragging alone): a place
 * earlier or later in the folder's order, which the folder keeps from then on; those chosen with it too (1117). Not
 * while typing in one of its fields, where the keys are the field's. The focus stays with what was moved.
 */
const root = useTemplateRef<HTMLElement>('root');
function nudge(e: KeyboardEvent, i: Item) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  if (!arrangeable.value || (e.target as HTMLElement).closest('input, textarea, select')) return;
  e.preventDefault();
  const names = nudgeName(items.value.map((x) => x.name), goingWith(i).map((x) => x.name), e.key === 'ArrowUp' ? -1 : 1);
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
  <div ref="root" v-takes-files :class="['corkboard-view', `corkboard-mode-${mode}`, { 'corkboard-files-over': filesOver }]" data-testid="corkboard" @click="clickedAround">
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
          @click="selection ? nav.showFiles(selection, v.key) : nav.showFolder(folder, v.key)"
        >{{ v.label }}</button>
      </span>
    </header>
    <p v-if="!items.length" class="corkboard-empty">{{ selection ? S.gone : S.empty }}</p>

    <!-- The corkboard: a card for each, in the folder's order. -->
    <ul v-else-if="mode === 'cards'" v-board class="corkboard-cards" :title="selection ? undefined : S.dragHint">
      <li
        v-for="i in items"
        :key="i.path"
        v-arrange="i.path"
        :class="['corkboard-card', `corkboard-${i.kind}`, dropClass(i), { 'corkboard-dragging': dragging.has(i.path), 'corkboard-opens': opens(i), 'corkboard-chosen': chosen.has(keyOf(i)) }]"
        :style="docCard(i)?.label ? { '--label': colourOfLabel(docCard(i)!.label!) } : undefined"
        :data-testid="`card:${i.path}`"
        :data-path="i.path"
        @pointerdown.capture="pressed"
        @click.capture="chooseBy(i, $event)"
        @click="openAround(i, $event)"
        @contextmenu="fileMenu(i, $event)"
        @keydown="onItemKey($event, i)"
      >
        <button type="button" class="corkboard-card-title" :title="i.kind === 'folder' ? S.openFolder(i.title) : S.open(i.title)" :aria-description="chosen.has(keyOf(i)) ? S.chosen : undefined" :data-testid="`card-open:${i.path}`" @click="openItem(i, $event)"><DocIcon v-if="i.kind === 'folder'" class="corkboard-icon" :icon="i.own" :fallback="i.icon" /><FileIcon v-else class="corkboard-icon" :icon="i.icon" />{{ i.title }}</button>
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
        <template v-else>
          <p class="corkboard-muted">{{ docCard(i)?.synopsis ?? S.file }}</p>
          <div v-if="docCard(i)?.keywords.length" class="corkboard-keywords">
            <FieldInput plain kind="tags" :value="docCard(i)!.keywords" :label="S.columns.keywords" :colour-of="colourOfKeyword" :testid="`card-keywords:${i.path}`" />
          </div>
          <footer v-if="docCard(i)?.label || docCard(i)?.status" class="corkboard-card-foot">
            <span v-if="docCard(i)?.label" class="corkboard-label">{{ docCard(i)!.label }}</span>
            <span v-if="docCard(i)?.status" class="corkboard-status">{{ docCard(i)!.status }}</span>
          </footer>
        </template>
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
        <span v-for="(c, n) in headings" :key="c.key" role="columnheader" :class="[`corkboard-is-${c.type}`, { 'corkboard-num': c.type === 'number' }]" :aria-sort="ariaSort(c.key)">
          <button type="button" :title="S.sortHeader(c.name)" :data-testid="`cork-head:${c.key}`" @click="putOutline(headed(outline, sort, c.key))">{{ c.name }}{{ sortMark(c.key) }}</button>
          <span v-if="n < headings.length - 1" class="corkboard-edge" role="separator" aria-orientation="vertical" tabindex="0" :aria-label="S.edge(c.name)" :data-testid="`cork-edge:${c.key}`" @pointerdown="dragEdge($event, n)" @keydown="nudgeEdge($event, n)" @dblclick="usualWidths" />
        </span>
      </div>
      <div
        v-for="i in rows"
        :key="i.path"
        v-arrange="i.path"
        :class="['corkboard-row', `corkboard-${i.kind}`, dropClass(i), { 'corkboard-dragging': dragging.has(i.path), 'corkboard-opens': opens(i), 'corkboard-chosen': chosen.has(keyOf(i)) }]"
        role="row"
        :data-testid="`row:${i.path}`"
        :data-path="i.path"
        @pointerdown.capture="pressed"
        @focusin="editedRow = i.path"
        @click.capture="chooseBy(i, $event)"
        @click="openAround(i, $event)"
        @contextmenu="fileMenu(i, $event)"
        @keydown="onItemKey($event, i)"
      >
        <span class="corkboard-row-title" role="cell">
          <span v-if="docCard(i)?.label" class="corkboard-dot" :style="{ backgroundColor: colourOfLabel(docCard(i)!.label!) }" :title="docCard(i)!.label!" />
          <button type="button" :aria-description="chosen.has(keyOf(i)) ? S.chosen : undefined" :data-testid="`row-open:${i.path}`" @click="openItem(i, $event)"><DocIcon v-if="i.kind === 'folder'" class="corkboard-icon" :icon="i.own" :fallback="i.icon" /><FileIcon v-else class="corkboard-icon" :icon="i.icon" />{{ i.title }}</button>
        </span>
        <template v-for="c in columns" :key="c.key">
          <span v-if="c.key === WORDS" role="cell" class="corkboard-num corkboard-is-number" :data-testid="`row-words:${i.path}`">{{ loaded && i.kind !== 'file' ? ((i.kind === 'folder' ? folderCard(i) : docCard(i))?.words ?? 0).toLocaleString() : '' }}</span>
          <!-- A folder has none of these; another file what it was given (0766, 1115), changed in its settings. -->
          <span v-else-if="i.kind !== 'document'" role="cell" :class="[`corkboard-is-${c.type}`, 'corkboard-given']" :data-testid="i.kind === 'file' ? `row-${c.key}:${i.path}` : undefined">
            <FieldInput v-if="i.kind === 'file' && c.key === 'keywords'" plain kind="tags" :value="docCard(i)?.keywords ?? []" :label="c.name" :colour-of="colourOfKeyword" />
            <template v-else-if="i.kind === 'file'">{{ given(i, c) }}</template>
          </span>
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
              @set="(v: Value) => save(i, c.key, asWritten(fieldOf(docCard(i), c.key), c.type, v))"
            />
          </span>
        </template>
        <span v-if="i.kind === 'document'" role="cell" class="corkboard-row-synopsis"><input :value="fieldValue(i, 'synopsis')" :placeholder="S.synopsisPlaceholder" :aria-label="S.columns.synopsis" :data-testid="`row-synopsis:${i.path}`" @input="typed(i, 'synopsis', ($event.target as HTMLInputElement).value)" @change="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" @keydown.enter.prevent="save(i, 'synopsis', ($event.target as HTMLInputElement).value)" /></span>
        <span v-else role="cell" class="corkboard-row-synopsis corkboard-muted">{{ i.kind === 'file' ? (docCard(i)?.synopsis ?? S.file) : loaded ? S.folderCard(folderCard(i)?.documents ?? 0, folderCard(i)?.words ?? 0) : '' }}</span>
      </div>
    </div>
    <datalist id="cork-labels"><option v-for="l in labels" :key="l" :value="l" /></datalist>
    <datalist id="cork-statuses"><option v-for="s in statuses" :key="s" :value="s" /></datalist>
  </div>
</template>
