<script setup lang="ts">
// An office document, open in LibreOffice in the host (decision 0219): its pages painted there in tiles and drawn
// here at the zoom it is shown at, painted again where LibreOffice says; the cursor and the selection drawn over
// them; keys (an input method's too) and the mouse sent to LibreOffice; what LibreOffice says long-polled. Where
// LibreOffice is not on the host's computer yet, it offers to download it.
//
// A spreadsheet has its row and column headers beside the grid, the cell's address and what is in it above it
// (typed there, entered in the cell), and its sheets as tabs below; LibreOffice is told what is in sight, and the
// sheet grows as it is scrolled. A presentation shows one slide at a time, fitted to the pane, beside a list of
// them drawn small.
//
// A text document offers its places (0693: ./officePlaces.ts), for read aloud: its text, the passage selected, the
// words being said marked over its pages, a click's place, all asked of the host's view of reading's own.
import { computed, h as make, onBeforeUnmount, onMounted, ref, shallowRef, type FunctionalComponent } from 'vue';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bold, Italic, Pencil, Plus, Redo2, Trash2, Underline, Undo2, ZoomIn, ZoomOut, type IconNode } from 'lucide';
import type { FileMenuItem, FormatViewContext } from '@kuraa-writer/format-kit';
import { KEY, LOK, TWIPS_PER_PX, keyInput, rectangle, rectangles, type Headers, type OfficeDocumentInfo, type OfficeEvent, type OfficeInput } from '../engine/protocol.js';
import { OfficePlaces } from './officePlaces.js';

/** What it says. */
const S = {
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  opening: 'Opening…',
  needs: 'Office documents need LibreOffice, which is not installed yet.',
  download: (mb: number) => `Download LibreOffice (about ${mb} MB)`,
  downloading: 'Downloading LibreOffice…',
  failed: (why: string) => `The document could not be opened: ${why}`,
  gone: (why: string) => `The document was closed: ${why}`,
  again: 'Open it again',
  undo: 'Undo',
  redo: 'Redo',
  bold: 'Bold',
  italic: 'Italic',
  underline: 'Underline',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  bar: 'Document',
  newSlide: 'New slide',
  deleteSlide: 'Delete slide',
  slideUp: 'Move slide up',
  slideDown: 'Move slide down',
  newSheet: 'New sheet',
  renameSheet: 'Rename sheet',
  deleteSheet: 'Delete sheet',
  sheetLeft: 'Move sheet left',
  sheetRight: 'Move sheet right',
  sheetName: (n: number) => `Sheet${n}`,
  sheets: 'Sheets',
  slides: 'Slides',
  slide: (n: number, name: string) => `Slide ${n}${name && name !== `Slide ${n}` ? `: ${name}` : ''}`,
  cell: 'Cell',
  contents: 'Contents of the cell',
  saving: 'Saving…',
  saved: 'Saved',
  edited: 'Edited',
  readOnly: 'You may only read this document',
  pastVersion: 'A past version',
  savedCopy: (copy: string) => `It changed elsewhere while open: your edits are saved as ${copy}`,
  problem: (why: string) => why,
};

/** Events the service says itself (service.ts's SAID). */
const SAID = { SAVED: -1, PROBLEM: -2, GONE: -3 };
/** ⌘ (Ctrl elsewhere) shortcuts LibreOffice takes; the others are the app's. */
const LIBREOFFICE_SHORTCUTS = new Set(['a', 'b', 'i', 'u', 'z', 'y', 'e', 'l', 'r', 'j', 'Enter']);
const TILES_AT_ONCE = 6;
/** A slide's thumbnail, in CSS pixels across. */
const THUMB_PX = 152;

const props = defineProps<{ ctx: FormatViewContext }>();

/** A Lucide icon, as the formatting bar draws its own (0396). */
const Icon: FunctionalComponent<{ node: IconNode }> = (p) => make('svg', { class: 'format-office-bar-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, p.node.map(([tag, attrs]) => make(tag, attrs)));
/** Where its bar is (0764): the pane's band, as a document's formatting bar is; else over its own top. */
const band = shallowRef<HTMLElement | null>(null);
onMounted(() => (band.value = props.ctx.top?.() ?? null));

type Phase = 'opening' | 'needs' | 'downloading' | 'open' | 'failed' | 'gone';
const phase = ref<Phase>('opening');
const problem = ref<string | null>(null);
const note = ref<string | null>(null);
const downloadMb = ref(60);
const info = shallowRef<OfficeDocumentInfo | null>(null);
const readOnly = ref(false);
const modified = ref(false);
const saving = ref(false);
const zoom = ref(1);
const states = ref<{ [command: string]: string }>({});
const pointer = ref('text');
const kind = computed(() => info.value?.kind ?? 'text');
/** The part shown (a sheet, a slide), and the last there is, from 0. */
const shownPart = computed(() => info.value?.part ?? 0);
const lastPart = computed(() => (info.value?.parts ?? 1) - 1);
/** A spreadsheet's cell (its address) and what is in it, as LibreOffice says; the latter as typed in its bar. */
const cell = ref('');
const formula = ref('');
const editingFormula = ref(false);
/** A spreadsheet's headers in sight: each row's and column's span in twips, and its label. */
type Span = { start: number; end: number; text: string };
const rowHeads = shallowRef<Span[]>([]);
const colHeads = shallowRef<Span[]>([]);
const scrollX = ref(0);
const scrollY = ref(0);
/** A presentation's slides drawn small, by part: an object URL, or null while it is drawn. */
const thumbs = ref<(string | null)[]>([]);

const scroller = ref<HTMLDivElement | null>(null);
const sizer = ref<HTMLDivElement | null>(null);
const tiles = ref<HTMLDivElement | null>(null);
const overlay = ref<HTMLDivElement | null>(null);
/** Where marks over the text are drawn (0693: the words read aloud), under the selection and the cursor. */
const marks = ref<HTMLDivElement | null>(null);
const input = ref<HTMLTextAreaElement | null>(null);
const formulaInput = ref<HTMLInputElement | null>(null);

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
let viewer: string | null = null;
/** A text document's places (0693), once offered: offered once, whatever opens again. */
let places: OfficePlaces | null = null;
let tilePx = 256;
let after = 0;
let alive = true;
let stop = new AbortController();

const dpr = () => Math.min(2, Math.max(1, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
/** CSS pixels per twip at the zoom shown. */
const k = () => zoom.value / TWIPS_PER_PX;
/** Twips a tile covers at the zoom shown (TILE_PX device pixels). */
const tileTwips = () => Math.max(60, Math.round((tilePx * TWIPS_PER_PX) / (zoom.value * dpr())));

const request = (method: 'GET' | 'POST', path: string, o: { query?: Record<string, string | number>; body?: unknown; signal?: AbortSignal } = {}) =>
  props.ctx.request(method, path, { signal: stop.signal, ...o });

async function answer<T>(r: Response): Promise<T> {
  const j = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw Object.assign(new Error(j.error ?? r.statusText), { status: r.status, body: j });
  return j;
}

// ---- opening ----------------------------------------------------------------------------------------------------

/** A text document's places offered, once its text is had (0693). */
async function offerPlaces() {
  if (places || !props.ctx.offer) return;
  const p = (places = new OfficePlaces({
    request: (method, path, o) => request(method, path, o),
    viewer: () => viewer,
    k,
    layer: () => marks.value,
    scroller: () => scroller.value,
    sizer: () => sizer.value,
    menuItems,
  }));
  if (!(await p.load()) || !alive || places !== p) {
    if (places === p) places = null;
    return;
  }
  props.ctx.offer(p.places());
}

async function open() {
  phase.value = 'opening';
  problem.value = null;
  try {
    const r = await request('POST', 'open', { body: { path: props.ctx.path, ...(props.ctx.version ? { version: props.ctx.version } : {}) } });
    if (r.status === 409) {
      const j = (await r.json()) as { downloading: string | null; downloadBytes: number };
      downloadMb.value = Math.max(1, Math.round(j.downloadBytes / 1_000_000));
      phase.value = j.downloading ? 'downloading' : 'needs';
      note.value = j.downloading;
      if (j.downloading) void followDownload();
      return;
    }
    const j = await answer<{ viewer: string; info: OfficeDocumentInfo; tilePx: number; readOnly: boolean }>(r);
    viewer = j.viewer;
    tilePx = j.tilePx;
    info.value = j.info;
    readOnly.value = j.readOnly;
    modified.value = j.info.modified;
    after = 0;
    phase.value = 'open';
    requestAnimationFrame(() => {
      fitWidth();
      layout();
      input.value?.focus({ preventScroll: true });
    });
    void poll();
    if (j.info.kind === 'presentation') allThumbsStale();
    if (j.info.kind === 'text') void offerPlaces();
  } catch (e) {
    if (!alive) return;
    phase.value = 'failed';
    problem.value = (e as Error).message;
  }
}

async function download() {
  phase.value = 'downloading';
  note.value = S.downloading;
  await request('POST', 'download').catch(() => undefined);
  void followDownload();
}

async function followDownload() {
  while (alive && phase.value === 'downloading') {
    await new Promise((r) => setTimeout(r, 1000));
    const j = await request('GET', 'status').then((r) => r.json() as Promise<{ here: boolean; downloading: string | null }>).catch(() => null);
    if (!j) continue;
    if (j.here) return void open();
    if (!j.downloading) {
      phase.value = 'failed';
      problem.value = 'LibreOffice could not be downloaded.';
      return;
    }
    note.value = j.downloading;
  }
}

// ---- tiles ------------------------------------------------------------------------------------------------------

interface Tile { img: HTMLImageElement; url: string | null; stale: boolean; loading: boolean; tw: number }
const shown = new Map<string, Tile>();
const waiting: { key: string; part: number; col: number; row: number; tw: number }[] = [];
let fetching = 0;

function fitWidth() {
  const box = scroller.value;
  const i = info.value;
  if (!box || !i || i.width <= 0) return;
  const across = (box.clientWidth - 32) / (i.width / TWIPS_PER_PX);
  // A page fits its width in the pane, never above 100%; a slide fits whole; a spreadsheet's grid has no page width.
  if (i.kind === 'spreadsheet') zoom.value = 1;
  else if (i.kind === 'presentation') zoom.value = Math.max(0.1, Math.min(2, across, (box.clientHeight - 32) / (i.height / TWIPS_PER_PX)));
  else zoom.value = Math.max(0.25, Math.min(1, across));
}

function clearTiles() {
  for (const t of shown.values()) {
    if (t.url) URL.revokeObjectURL(t.url);
    t.img.remove();
  }
  shown.clear();
  waiting.length = 0;
}

/** The tiles in sight drawn (fetched where missing or stale), those out of sight let go. */
function layout() {
  const box = scroller.value, sz = sizer.value, layer = tiles.value, i = info.value;
  if (!box || !sz || !layer || !i) return;
  const kk = k(), tw = tileTwips();
  sz.style.width = `${Math.ceil(i.width * kk)}px`;
  sz.style.height = `${Math.ceil(i.height * kk)}px`;
  const left = Math.max(0, box.scrollLeft - sz.offsetLeft), top = Math.max(0, box.scrollTop - sz.offsetTop);
  const cols = [Math.floor(left / (tw * kk)), Math.min(Math.ceil(i.width / tw) - 1, Math.floor((left + box.clientWidth) / (tw * kk)))];
  const rows = [Math.floor(top / (tw * kk)), Math.min(Math.ceil(i.height / tw) - 1, Math.floor((top + box.clientHeight) / (tw * kk)))];
  const wanted = new Set<string>();
  waiting.length = 0;
  for (let row = rows[0]!; row <= rows[1]!; row++) {
    for (let col = cols[0]!; col <= cols[1]!; col++) {
      const key = `${i.part}:${tw}:${col}:${row}`;
      wanted.add(key);
      let t = shown.get(key);
      if (!t) {
        const img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.className = 'format-office-tile';
        img.style.left = `${col * tw * kk}px`;
        img.style.top = `${row * tw * kk}px`;
        img.style.width = img.style.height = `${tw * kk}px`;
        layer.appendChild(img);
        t = { img, url: null, stale: true, loading: false, tw };
        shown.set(key, t);
      }
      if (t.stale && !t.loading) waiting.push({ key, part: i.part, col, row, tw });
    }
  }
  // Let go of those far out of sight (a tile at another zoom, another part).
  for (const [key, t] of shown) {
    if (wanted.has(key)) continue;
    if (t.url) URL.revokeObjectURL(t.url);
    t.img.remove();
    shown.delete(key);
  }
  drawOverlay();
  places?.paint();
  pump();
  scrollX.value = box.scrollLeft;
  scrollY.value = box.scrollTop;
  if (i.kind === 'spreadsheet') sheetMoved();
}

// ---- a spreadsheet's area in sight and its headers ------------------------------------------------------------------

let sheetTimer: ReturnType<typeof setTimeout> | null = null;
let headersAt = 0;
/** What is in sight, in twips: told to LibreOffice (the sheet grows as it is scrolled), and its headers asked for. */
function sheetMoved() {
  if (sheetTimer) return;
  sheetTimer = setTimeout(() => {
    sheetTimer = null;
    const box = scroller.value;
    if (!box || !viewer || kind.value !== 'spreadsheet') return;
    const kk = k();
    const area = { x: box.scrollLeft / kk, y: box.scrollTop / kk, w: box.clientWidth / kk, h: box.clientHeight / kk };
    send({ kind: 'area', ...area });
    void fetchHeaders(area);
  }, 120);
}

async function fetchHeaders(a: { x: number; y: number; w: number; h: number }) {
  const mine = ++headersAt;
  // A margin about it, so that a little scrolling has them already.
  const q = { viewer: viewer!, x: Math.max(0, Math.round(a.x - a.w / 2)), y: Math.max(0, Math.round(a.y - a.h / 2)), w: Math.round(a.w * 2), h: Math.round(a.h * 2) };
  const r = await request('GET', 'headers', { query: q }).catch(() => null);
  if (!r?.ok || mine !== headersAt) return;
  const h = (await r.json()) as Headers;
  const spans = (list: Headers['rows']) => list.slice(1).map((e, n) => ({ start: list[n]!.size, end: e.size, text: e.text })).filter((e) => e.end > e.start);
  rowHeads.value = spans(h.rows ?? []);
  colHeads.value = spans(h.columns ?? []);
}

/** Headers drawn again, the sheet's rows or columns having changed. */
function headersStale() {
  const box = scroller.value;
  if (!box || kind.value !== 'spreadsheet') return;
  const kk = k();
  void fetchHeaders({ x: box.scrollLeft / kk, y: box.scrollTop / kk, w: box.clientWidth / kk, h: box.clientHeight / kk });
}

// ---- parts: a spreadsheet's sheets, a presentation's slides -----------------------------------------------------

/** Another part shown: at once here, and LibreOffice told. */
function showPart(part: number) {
  const i = info.value;
  if (!i || part === i.part || part < 0 || part >= i.parts) return;
  send({ kind: 'part', part });
  partShown(part);
  input.value?.focus({ preventScroll: true });
}

/** What is done with the sheet shown (1160), its arguments as LibreOffice types them; its sheets are asked for again once it has (UNO_COMMAND_RESULT). */
function sheet(what: 'Insert' | 'Name' | 'Move' | 'Remove', args: Record<string, string | number | boolean>) {
  const typed = Object.entries(args).map(([k, value]) => [k, { type: typeof value === 'number' ? 'long' : typeof value, value }] as const);
  send({ kind: 'command', command: `.uno:${what}`, args: Object.fromEntries(typed) });
}
/** A new sheet after the one shown, by the first name free. */
function newSheet() {
  const names = info.value?.partNames ?? [];
  let n = names.length + 1;
  while (names.includes(S.sheetName(n))) n++;
  sheet('Insert', { Name: S.sheetName(n), Index: shownPart.value + 2 });
}
/** The sheet shown moved one to the left or the right: its place, counted from 1. */
const moveSheet = (by: -1 | 1) => sheet('Move', { Copy: false, UseCurrentDocument: true, Index: shownPart.value + 1 + by });
/** The sheet shown named in its tab; a name LibreOffice does not take (another's, one with a slash) is left as it was. */
const naming = ref(false);
function named(e: Event) {
  if (!naming.value) return;
  naming.value = false;
  const name = (e.target as HTMLInputElement).value.trim();
  if (name && name !== info.value?.partNames[shownPart.value]) sheet('Name', { Name: name, Index: shownPart.value + 1 });
  input.value?.focus({ preventScroll: true });
}
const vNaming = {
  mounted(el: HTMLInputElement) {
    el.focus();
    el.select();
  },
};
/** A slide moved, by LibreOffice's own command: each slide drawn small again. */
const moveSlide = (by: -1 | 1) => command(by < 0 ? '.uno:MovePageUp' : '.uno:MovePageDown');
/** The commands that change which parts there are, their names or their order. */
const PARTS = new Set(['Insert', 'Name', 'Move', 'Remove', 'MovePageUp', 'MovePageDown'].map((c) => `.uno:${c}`));

function partShown(part: number) {
  const i = info.value;
  if (!i || part === i.part) return;
  info.value = { ...i, part };
  cursor = null;
  cellCursor = null;
  selection = [];
  graphic = null;
  clearTiles();
  scroller.value?.scrollTo({ left: 0, top: 0 });
  scheduleLayout();
  scheduleInfo();
}

let infoTimer: ReturnType<typeof setTimeout> | null = null;
/** How it stands asked again (its parts, their names, the size of the one shown), a moment after it changed. */
function scheduleInfo() {
  if (infoTimer) clearTimeout(infoTimer);
  infoTimer = setTimeout(() => {
    infoTimer = null;
    void refreshInfo();
  }, 250);
}

async function refreshInfo() {
  if (!viewer) return;
  const r = await request('GET', 'info', { query: { viewer } }).catch(() => null);
  if (!r?.ok) return;
  const j = (await r.json()) as { info: OfficeDocumentInfo };
  const before = info.value;
  info.value = j.info;
  if (before && before.part !== j.info.part) clearTiles();
  if (j.info.kind === 'presentation' && before?.partNames.join('\n') !== j.info.partNames.join('\n')) allThumbsStale();
  scheduleLayout();
}

// ---- a presentation's slides drawn small ------------------------------------------------------------------------

const staleThumbs = new Set<number>();
let thumbTimer: ReturnType<typeof setTimeout> | null = null;
let thumbing = false;

function allThumbsStale() {
  const n = info.value?.parts ?? 0;
  for (const u of thumbs.value.slice(n)) if (u) URL.revokeObjectURL(u);
  thumbs.value = Array.from({ length: n }, (_, p) => thumbs.value[p] ?? null);
  for (let p = 0; p < n; p++) staleThumbs.add(p);
  scheduleThumbs(0);
}

/** A slide's thumbnail drawn again a moment after it changed (typing in it changes it often). */
function thumbStale(part: number | null) {
  if (kind.value !== 'presentation') return;
  if (part === null) for (let p = 0; p < thumbs.value.length; p++) staleThumbs.add(p);
  else staleThumbs.add(part);
  scheduleThumbs(800);
}

function scheduleThumbs(wait: number) {
  if (thumbTimer) clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => void drawThumbs(), wait);
}

async function drawThumbs() {
  thumbTimer = null;
  if (thumbing) return;
  thumbing = true;
  try {
    while (staleThumbs.size && viewer && alive) {
      const part = Math.min(...staleThumbs);
      staleThumbs.delete(part);
      if (part >= (info.value?.parts ?? 0)) continue;
      const r = await request('GET', 'thumbnail', { query: { viewer, part, width: Math.round(THUMB_PX * dpr()) } }).catch(() => null);
      if (!r?.ok) continue;
      const url = URL.createObjectURL(await r.blob());
      const list = [...thumbs.value];
      const old = list[part];
      list[part] = url;
      thumbs.value = list;
      if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
    }
  } finally {
    thumbing = false;
  }
}

function pump() {
  while (fetching < TILES_AT_ONCE && waiting.length && viewer) {
    const w = waiting.shift()!;
    const t = shown.get(w.key);
    if (!t || t.loading) continue;
    t.loading = true;
    t.stale = false;
    fetching++;
    void request('GET', 'tile', { query: { viewer, part: w.part, col: w.col, row: w.row, tw: w.tw } })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const url = URL.createObjectURL(await r.blob());
        if (shown.get(w.key) !== t) return URL.revokeObjectURL(url);
        const old = t.url;
        t.url = url;
        t.img.src = url;
        if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
      })
      .catch(() => {
        t.stale = true;
      })
      .finally(() => {
        t.loading = false;
        fetching--;
        // Painted again while it was being fetched: fetched again.
        if (t.stale && shown.get(w.key) === t) layout();
        else pump();
      });
  }
}

// LibreOffice says nothing here of what to paint again in a text document (0683: no INVALIDATE_TILES from Writer in
// this build), so what was typed stayed unseen until a save drew the page again. After an edit it says nothing of
// within a moment, the tiles from the cursor's line down are painted again (where typing moves the text), as often as
// that while the typing goes on; once it stops, all in sight, and the document's size asked for (a page added).
const PAINT_AFTER_EDIT_MS = 150;
const SETTLED_MS = 700;
let editAt = 0;
let toldAt = 0;
let afterEdit: ReturnType<typeof setTimeout> | null = null;
let settled: ReturnType<typeof setTimeout> | null = null;
function edited() {
  places?.edited();
  editAt = Date.now();
  afterEdit ??= setTimeout(() => {
    afterEdit = null;
    const i = info.value;
    if (toldAt >= editAt || !i) return;
    const y = cursor ? Math.max(0, cursor.y - tileTwips()) : 0;
    invalidate({ x: 0, y, w: i.width + 1, h: i.height + 1 }, i.part);
  }, PAINT_AFTER_EDIT_MS);
  if (settled) clearTimeout(settled);
  settled = setTimeout(() => {
    settled = null;
    if (toldAt >= editAt) return;
    invalidate(null, null);
    scheduleInfo();
  }, SETTLED_MS);
}

/** Where LibreOffice says to paint again (twips of a part; null: everything). */
function invalidate(r: { x: number; y: number; w: number; h: number } | null, part: number | null) {
  for (const [key, t] of shown) {
    const [p, tw, col, row] = key.split(':').map(Number) as [number, number, number, number];
    if (part !== null && p !== part) continue;
    if (r && (col * tw > r.x + r.w || (col + 1) * tw < r.x || row * tw > r.y + r.h || (row + 1) * tw < r.y)) continue;
    t.stale = true;
  }
  scheduleLayout();
  thumbStale(part);
}

let layoutQueued = false;
function scheduleLayout() {
  if (layoutQueued) return;
  layoutQueued = true;
  requestAnimationFrame(() => {
    layoutQueued = false;
    layout();
  });
}

// ---- the cursor and the selection --------------------------------------------------------------------------------

type Rect = { x: number; y: number; w: number; h: number };
let cursor: Rect | null = null;
let cellCursor: Rect | null = null;
let cursorShown = true;
let selection: Rect[] = [];
let graphic: Rect | null = null;
let lastKeyAt = 0;

function drawOverlay() {
  const o = overlay.value;
  if (!o) return;
  const kk = k();
  const box = (r: Rect, cls: string) => {
    const d = document.createElement('div');
    d.className = cls;
    d.style.left = `${r.x * kk}px`;
    d.style.top = `${r.y * kk}px`;
    d.style.width = `${Math.max(1, r.w * kk)}px`;
    d.style.height = `${Math.max(1, r.h * kk)}px`;
    return d;
  };
  o.replaceChildren(
    ...selection.map((r) => box(r, 'format-office-selection')),
    ...(graphic ? [box(graphic, 'format-office-graphic')] : []),
    ...(cellCursor ? [box(cellCursor, 'format-office-cell-cursor')] : []),
    ...(cursor && cursorShown && !readOnly.value ? [box({ ...cursor, w: Math.max(cursor.w, 2 / kk) }, 'format-office-cursor')] : []),
  );
}

/** The cursor (a spreadsheet's cell) kept in sight while typing or moving with the keys. */
function cursorIntoView(r: Rect | null = cursor) {
  const box = scroller.value, sz = sizer.value;
  if (!box || !sz || !r || Date.now() - lastKeyAt > 1000) return;
  const kk = k();
  const top = sz.offsetTop + r.y * kk, bottom = top + r.h * kk;
  if (top < box.scrollTop) box.scrollTop = top - 24;
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 24;
  const left = sz.offsetLeft + r.x * kk, right = left + r.w * kk;
  if (left < box.scrollLeft) box.scrollLeft = left - 24;
  else if (right > box.scrollLeft + box.clientWidth) box.scrollLeft = right - box.clientWidth + 24;
}

// ---- what LibreOffice says --------------------------------------------------------------------------------------

/** A payload that may be JSON (newer callbacks) or LibreOffice's plain words. */
function field(payload: string, name: string): string {
  if (!payload.startsWith('{')) return payload;
  try {
    const v = (JSON.parse(payload) as Record<string, unknown>)[name];
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
}

function handle(e: OfficeEvent) {
  switch (e.type) {
    case LOK.INVALIDATE_TILES: {
      toldAt = Date.now();
      const parts = e.payload.split(',').map((s) => s.trim());
      if (parts[0] === 'EMPTY') invalidate(null, parts[1] !== undefined && parts[1] !== '' ? Number(parts[1]) : null);
      else invalidate(rectangle(e.payload), parts[4] !== undefined ? Number(parts[4]) : null);
      // Painted again: the text may have moved (someone else's edit too).
      places?.edited();
      break;
    }
    case LOK.INVALIDATE_VISIBLE_CURSOR:
      cursor = rectangle(field(e.payload, 'rectangle'));
      drawOverlay();
      cursorIntoView();
      break;
    case LOK.CURSOR_VISIBLE:
      cursorShown = e.payload === 'true';
      drawOverlay();
      break;
    case LOK.TEXT_SELECTION:
      selection = rectangles(e.payload);
      drawOverlay();
      places?.selectionMoved(selection);
      break;
    case LOK.GRAPHIC_SELECTION:
      graphic = e.payload.startsWith('EMPTY') ? null : rectangle(e.payload);
      drawOverlay();
      break;
    case LOK.CELL_CURSOR:
      cellCursor = e.payload.startsWith('EMPTY') ? null : rectangle(e.payload);
      drawOverlay();
      cursorIntoView(cellCursor);
      break;
    case LOK.CELL_ADDRESS:
      cell.value = e.payload;
      break;
    case LOK.CELL_FORMULA:
      if (!editingFormula.value) formula.value = e.payload;
      break;
    case LOK.INVALIDATE_HEADER:
    case LOK.INVALIDATE_SHEET_GEOMETRY:
      headersStale();
      break;
    case LOK.SET_PART: {
      const part = Number(field(e.payload, 'part') || e.payload);
      if (Number.isInteger(part)) partShown(part);
      break;
    }
    case LOK.DOCUMENT_SIZE_CHANGED: {
      const [w, h] = e.payload.split(',').map((s) => Number(s.trim()));
      if (info.value && Number.isFinite(w) && Number.isFinite(h)) {
        info.value = { ...info.value, width: w!, height: h! };
        scheduleLayout();
      }
      // Its parts may have changed with it (a slide or a sheet added, removed, renamed).
      if (kind.value !== 'text') scheduleInfo();
      break;
    }
    case LOK.STATE_CHANGED: {
      let command = '', state = '';
      if (e.payload.startsWith('{')) {
        try {
          const j = JSON.parse(e.payload) as { commandName?: string; state?: unknown };
          command = j.commandName ?? '';
          state = typeof j.state === 'string' ? j.state : String(j.state);
        } catch { /* not one we read */ }
      } else {
        const at = e.payload.indexOf('=');
        command = e.payload.slice(0, at);
        state = e.payload.slice(at + 1);
      }
      if (command === '.uno:ModifiedStatus') modified.value = state === 'true';
      else if (command) states.value = { ...states.value, [command]: state };
      break;
    }
    // A command carried out, as it is some time after it is asked for.
    case LOK.UNO_COMMAND_RESULT:
      if (PARTS.has((JSON.parse(e.payload) as { commandName?: string }).commandName ?? '')) scheduleInfo();
      break;
    case LOK.MOUSE_POINTER:
      pointer.value = e.payload || 'text';
      break;
    case LOK.HYPERLINK_CLICKED: {
      const url = field(e.payload, 'url');
      if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer');
      break;
    }
    case SAID.SAVED: {
      saving.value = false;
      const j = JSON.parse(e.payload) as { copy: string | null };
      note.value = j.copy ? S.savedCopy(j.copy) : null;
      break;
    }
    case SAID.PROBLEM:
      saving.value = false;
      note.value = S.problem((JSON.parse(e.payload) as { message: string }).message);
      break;
    case SAID.GONE:
      phase.value = 'gone';
      problem.value = (JSON.parse(e.payload) as { message: string }).message;
      viewer = null;
      break;
  }
}

async function poll() {
  const mine = viewer;
  while (alive && viewer && viewer === mine) {
    try {
      const r = await request('GET', 'events', { query: { viewer, after } });
      if (r.status === 410) {
        phase.value = 'gone';
        problem.value = ((await r.json().catch(() => ({}))) as { error?: string }).error ?? '';
        viewer = null;
        return;
      }
      if (!r.ok) {
        await new Promise((res) => setTimeout(res, 2000));
        continue;
      }
      const j = (await r.json()) as { events: OfficeEvent[]; next: number; reset: boolean; modified: boolean };
      after = j.next;
      modified.value = j.modified;
      if (j.reset) invalidate(null, null);
      for (const e of j.events) handle(e);
    } catch {
      if (!alive) return;
      await new Promise((res) => setTimeout(res, 2000));
    }
  }
}

// ---- input ------------------------------------------------------------------------------------------------------

const queue: OfficeInput[] = [];
let sending = false;

function send(i: OfficeInput) {
  if (!viewer) return;
  const last = queue[queue.length - 1];
  // A drag's moves, one at a time: only where it is now.
  if (i.kind === 'mouse' && i.type === 'move' && last?.kind === 'mouse' && last.type === 'move') queue[queue.length - 1] = i;
  else queue.push(i);
  // What may change the text: painted again after, where LibreOffice does not say to.
  if (!readOnly.value && (i.kind === 'text' || i.kind === 'command' || (i.kind === 'key' && i.type === 'down'))) edited();
  void flush();
}

async function flush() {
  if (sending || !queue.length || !viewer) return;
  sending = true;
  const list = queue.splice(0);
  try {
    await request('POST', 'input', { body: { viewer, input: list } });
  } catch { /* the next poll says if it is gone */ } finally {
    sending = false;
    if (queue.length) void flush();
  }
}

const command = (name: string) => {
  send({ kind: 'command', command: name });
  input.value?.focus({ preventScroll: true });
};

function modifiersOf(e: MouseEvent | KeyboardEvent): number {
  let m = 0;
  if (e.shiftKey) m |= KEY.SHIFT;
  if (mac ? e.metaKey : e.ctrlKey) m |= KEY.MOD1;
  if (e.altKey) m |= KEY.MOD2;
  return m;
}

function onKeyDown(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return;
  const mod = mac ? e.metaKey : e.ctrlKey;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mod && key === 's') {
    e.preventDefault();
    void save();
    return;
  }
  if (mod && (key === 'c' || key === 'x')) {
    e.preventDefault();
    void copy(key === 'x');
    return;
  }
  // Pasting comes as a paste; the app's own shortcuts (⌘P, ⌘W…) are the app's.
  if (mod && !LIBREOFFICE_SHORTCUTS.has(key)) return;
  const k = keyInput(e, 'down', mac);
  if (!k) return;
  if (readOnly.value && !((k.keyCode & 0x0fff) >= KEY.DOWN && (k.keyCode & 0x0fff) <= KEY.PAGEDOWN)) return;
  e.preventDefault();
  lastKeyAt = Date.now();
  send(k);
}

function onKeyUp(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return;
  const mod = mac ? e.metaKey : e.ctrlKey;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mod && !LIBREOFFICE_SHORTCUTS.has(key)) return;
  const k = keyInput(e, 'up', mac);
  if (k && !readOnly.value) send(k);
}

function typed(text: string) {
  if (!text || readOnly.value) return;
  lastKeyAt = Date.now();
  // Lines as paragraphs: Enter between them.
  text.replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    if (i > 0) {
      send({ kind: 'key', type: 'down', charCode: 13, keyCode: KEY.RETURN });
      send({ kind: 'key', type: 'up', charCode: 13, keyCode: KEY.RETURN });
    }
    if (line) send({ kind: 'text', text: line });
  });
}

function onCompositionEnd(e: CompositionEvent) {
  typed(e.data);
  if (input.value) input.value.value = '';
}

function onInput(e: Event) {
  const ie = e as InputEvent;
  if (ie.isComposing) return;
  // What arrives without a key we took (dictation, the character viewer).
  if (ie.inputType === 'insertText' && ie.data) typed(ie.data);
  if (input.value) input.value.value = '';
}

function onPaste(e: ClipboardEvent) {
  e.preventDefault();
  typed(e.clipboardData?.getData('text/plain') ?? '');
}

/**
 * Its own in its right-click menu (0794): Cut and Copy of what LibreOffice has selected, as ⌘X and ⌘C do here; Paste,
 * the system's own where it draws the menu (a paste, as ⌘V's, into what is typed in), else read from the clipboard
 * where the browser lets the page. Cut and Paste only where it may be changed.
 */
function menuItems(): FileMenuItem[] {
  const selected = !!places?.places().selection();
  const paste = async () => {
    const text = await navigator.clipboard?.readText().catch(() => null);
    if (text) typed(text);
    input.value?.focus({ preventScroll: true });
  };
  return [
    ...(readOnly.value ? [] : [{ label: S.cut, keys: 'Mod-x', disabled: !selected, testid: 'office-menu-cut', run: () => void copy(true) }]),
    { label: S.copy, keys: 'Mod-c', disabled: !selected, testid: 'office-menu-copy', run: () => void copy(false) },
    ...(readOnly.value ? [] : [{ label: S.paste, keys: 'Mod-v', edit: 'paste' as const, testid: 'office-menu-paste', run: () => void paste() }]),
  ];
}

/** A right-click on the pages: the file's menu (0794), LibreOffice not told of it, so what it has selected stays. */
function onContextMenu(e: MouseEvent) {
  e.preventDefault();
  if ('pointerType' in e && (e as PointerEvent).pointerType === 'touch') return;
  void places?.menu({ x: e.clientX, y: e.clientY });
}

async function copy(cut: boolean) {
  if (!viewer) return;
  const r = await request('GET', 'selection', { query: { viewer } }).catch(() => null);
  const text = r?.ok ? ((await r.json()) as { text: string }).text : '';
  if (text) await navigator.clipboard?.writeText(text).catch(() => undefined);
  if (cut && text && !readOnly.value) {
    send({ kind: 'key', type: 'down', charCode: 0, keyCode: KEY.DELETE });
    send({ kind: 'key', type: 'up', charCode: 0, keyCode: KEY.DELETE });
  }
}

async function save() {
  if (!viewer || readOnly.value) return;
  saving.value = true;
  try {
    await answer(await request('POST', 'save', { body: { viewer } }));
  } catch (e) {
    note.value = (e as Error).message;
  } finally {
    saving.value = false;
  }
}

let dragging = false;
function twipsAt(e: MouseEvent) {
  const r = sizer.value!.getBoundingClientRect();
  return { x: (e.clientX - r.left) / k(), y: (e.clientY - r.top) / k() };
}
const buttonOf = (b: number) => (b === 1 ? 2 : b === 2 ? 4 : 1);

function onMouseDown(e: MouseEvent) {
  if (!sizer.value || e.button > 2) return;
  e.preventDefault();
  input.value?.focus({ preventScroll: true });
  // A right-click is the file's menu's (0794), for what is selected: LibreOffice's cursor not moved by it.
  if (e.button === 2) return;
  // ⌥-click while the document is read aloud: the reading moved there, the cursor left where it is (0692), so
  // LibreOffice is not told of it.
  if (e.button === 0 && e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && places?.marking()) {
    const up = (u: MouseEvent) => {
      window.removeEventListener('mouseup', up);
      if (Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) >= 4) return;
      const at = twipsAt(u);
      void places?.pointed(at.x, at.y);
    };
    window.addEventListener('mouseup', up);
    return;
  }
  dragging = true;
  send({ kind: 'mouse', type: 'down', ...twipsAt(e), count: Math.max(1, e.detail), buttons: buttonOf(e.button), modifier: modifiersOf(e) });
  const move = (m: MouseEvent) => {
    if (dragging) send({ kind: 'mouse', type: 'move', ...twipsAt(m), count: 1, buttons: buttonOf(e.button), modifier: modifiersOf(m) });
  };
  const up = (u: MouseEvent) => {
    dragging = false;
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    const at = twipsAt(u);
    send({ kind: 'mouse', type: 'up', ...at, count: Math.max(1, e.detail), buttons: buttonOf(e.button), modifier: modifiersOf(u) });
    // A click, not a drag: a mark under it said (0693).
    if (e.button === 0 && e.detail === 1 && Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) < 4) places?.clicked(at.x, at.y);
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}

// ---- a spreadsheet's bar: what is in the cell ------------------------------------------------------------------

function enterFormula() {
  if (readOnly.value) return;
  send({ kind: 'command', command: '.uno:EnterString', args: { StringName: { type: 'string', value: formula.value } } });
  editingFormula.value = false;
  input.value?.focus({ preventScroll: true });
}

function cancelFormula() {
  editingFormula.value = false;
  input.value?.focus({ preventScroll: true });
}

function headStyle(s: Span, across: boolean) {
  const kk = k();
  return across
    ? { left: `${s.start * kk - scrollX.value}px`, width: `${(s.end - s.start) * kk}px` }
    : { top: `${s.start * kk - scrollY.value}px`, height: `${(s.end - s.start) * kk}px` };
}

// ---- the bar ----------------------------------------------------------------------------------------------------

const on = (c: string) => states.value[c] === 'true';
const enabled = (c: string) => states.value[c] !== 'disabled';
const status = computed(() => (props.ctx.version ? S.pastVersion : readOnly.value ? S.readOnly : saving.value ? S.saving : modified.value ? S.edited : S.saved));

function zoomBy(by: number) {
  const box = scroller.value;
  const before = zoom.value;
  zoom.value = Math.min(4, Math.max(0.25, Math.round((zoom.value + by) * 100) / 100));
  if (box && before !== zoom.value) {
    // Where the middle of the pane was stays in the middle.
    const f = zoom.value / before;
    const cx = box.scrollLeft + box.clientWidth / 2, cy = box.scrollTop + box.clientHeight / 2;
    clearTiles();
    layout();
    box.scrollLeft = cx * f - box.clientWidth / 2;
    box.scrollTop = cy * f - box.clientHeight / 2;
    headersStale();
  }
}

let resize: ResizeObserver | null = null;
onMounted(() => {
  void open();
  resize = new ResizeObserver(() => scheduleLayout());
  if (scroller.value) resize.observe(scroller.value);
});
onBeforeUnmount(() => {
  alive = false;
  places?.close();
  resize?.disconnect();
  const v = viewer;
  viewer = null;
  stop.abort();
  clearTiles();
  for (const u of thumbs.value) if (u) URL.revokeObjectURL(u);
  for (const t of [sheetTimer, infoTimer, thumbTimer, afterEdit, settled]) if (t) clearTimeout(t);
  // Its view let go of (and the document saved, if no one else has it open).
  if (v) void props.ctx.request('POST', 'close', { body: { viewer: v } }).catch(() => undefined);
  stop = new AbortController();
});
</script>

<template>
  <div class="format-office-document" data-testid="office-document">
    <template v-if="phase === 'open'">
    <!-- Its bar (0764): in the pane's band where it has one, as a document's formatting bar is (0396), and drawn as that
         is (Lucide's icons, quiet until pointed at, each named in its tooltip); whether it is saved last, quietly. -->
    <Teleport :to="band ?? 'body'" :disabled="!band">
    <div :class="['format-office-bar', { 'format-office-bar-top': band }]" role="toolbar" :aria-label="S.bar" data-testid="office-bar">
      <button type="button" class="format-office-bar-button" :title="S.undo" :aria-label="S.undo" :disabled="readOnly || !enabled('.uno:Undo')" data-testid="office-undo" @mousedown.prevent @click="command('.uno:Undo')"><Icon :node="Undo2" /></button>
      <button type="button" class="format-office-bar-button" :title="S.redo" :aria-label="S.redo" :disabled="readOnly || !enabled('.uno:Redo')" @mousedown.prevent @click="command('.uno:Redo')"><Icon :node="Redo2" /></button>
      <span class="format-office-bar-divider" aria-hidden="true" />
      <button type="button" :class="['format-office-bar-button', { 'format-office-bar-on': on('.uno:Bold') }]" :title="S.bold" :aria-label="S.bold" :aria-pressed="on('.uno:Bold')" :disabled="readOnly" data-testid="office-bold" @mousedown.prevent @click="command('.uno:Bold')"><Icon :node="Bold" /></button>
      <button type="button" :class="['format-office-bar-button', { 'format-office-bar-on': on('.uno:Italic') }]" :title="S.italic" :aria-label="S.italic" :aria-pressed="on('.uno:Italic')" :disabled="readOnly" @mousedown.prevent @click="command('.uno:Italic')"><Icon :node="Italic" /></button>
      <button type="button" :class="['format-office-bar-button', { 'format-office-bar-on': on('.uno:Underline') }]" :title="S.underline" :aria-label="S.underline" :aria-pressed="on('.uno:Underline')" :disabled="readOnly" @mousedown.prevent @click="command('.uno:Underline')"><Icon :node="Underline" /></button>
      <template v-if="kind === 'presentation'">
        <span class="format-office-bar-divider" aria-hidden="true" />
        <button type="button" class="format-office-bar-button" :title="S.newSlide" :aria-label="S.newSlide" :disabled="readOnly" data-testid="office-new-slide" @mousedown.prevent @click="command('.uno:InsertPage')"><Icon :node="Plus" /></button>
        <button type="button" class="format-office-bar-button" :title="S.deleteSlide" :aria-label="S.deleteSlide" :disabled="readOnly || (info?.parts ?? 0) < 2" @mousedown.prevent @click="command('.uno:DeletePage')"><Icon :node="Trash2" /></button>
        <button type="button" class="format-office-bar-button" :title="S.slideUp" :aria-label="S.slideUp" :disabled="readOnly || shownPart === 0" data-testid="office-slide-up" @mousedown.prevent @click="moveSlide(-1)"><Icon :node="ArrowUp" /></button>
        <button type="button" class="format-office-bar-button" :title="S.slideDown" :aria-label="S.slideDown" :disabled="readOnly || shownPart >= lastPart" data-testid="office-slide-down" @mousedown.prevent @click="moveSlide(1)"><Icon :node="ArrowDown" /></button>
      </template>
      <template v-if="kind === 'spreadsheet'">
        <span class="format-office-bar-divider" aria-hidden="true" />
        <button type="button" class="format-office-bar-button" :title="S.newSheet" :aria-label="S.newSheet" :disabled="readOnly" data-testid="office-new-sheet" @mousedown.prevent @click="newSheet"><Icon :node="Plus" /></button>
        <button type="button" class="format-office-bar-button" :title="S.renameSheet" :aria-label="S.renameSheet" :disabled="readOnly" data-testid="office-rename-sheet" @mousedown.prevent @click="naming = true"><Icon :node="Pencil" /></button>
        <button type="button" class="format-office-bar-button" :title="S.sheetLeft" :aria-label="S.sheetLeft" :disabled="readOnly || shownPart === 0" data-testid="office-sheet-left" @mousedown.prevent @click="moveSheet(-1)"><Icon :node="ArrowLeft" /></button>
        <button type="button" class="format-office-bar-button" :title="S.sheetRight" :aria-label="S.sheetRight" :disabled="readOnly || shownPart >= lastPart" data-testid="office-sheet-right" @mousedown.prevent @click="moveSheet(1)"><Icon :node="ArrowRight" /></button>
        <button type="button" class="format-office-bar-button" :title="S.deleteSheet" :aria-label="S.deleteSheet" :disabled="readOnly || lastPart < 1" data-testid="office-delete-sheet" @mousedown.prevent @click="sheet('Remove', { Index: shownPart + 1 })"><Icon :node="Trash2" /></button>
      </template>
      <span class="format-office-bar-divider" aria-hidden="true" />
      <button type="button" class="format-office-bar-button" :title="S.zoomOut" :aria-label="S.zoomOut" @mousedown.prevent @click="zoomBy(-0.1)"><Icon :node="ZoomOut" /></button>
      <span class="format-office-bar-note format-office-zoom">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" class="format-office-bar-button" :title="S.zoomIn" :aria-label="S.zoomIn" @mousedown.prevent @click="zoomBy(0.1)"><Icon :node="ZoomIn" /></button>
      <span class="format-office-bar-divider" aria-hidden="true" />
      <span class="format-office-bar-note format-office-status" :title="note ?? status" data-testid="office-status">{{ note ?? status }}</span>
    </div>
    </Teleport>
    <div v-if="kind === 'spreadsheet'" class="format-office-formula">
      <span class="format-office-cell muted" :aria-label="S.cell" data-testid="office-cell">{{ cell }}</span>
      <input
        ref="formulaInput"
        v-model="formula"
        class="format-office-formula-input"
        :aria-label="S.contents"
        :disabled="readOnly"
        spellcheck="false"
        data-testid="office-formula"
        @focus="editingFormula = true"
        @blur="editingFormula = false"
        @keydown.enter.prevent="enterFormula"
        @keydown.escape.prevent="cancelFormula"
      />
    </div>
    <div class="format-office-body">
      <nav v-if="kind === 'presentation'" class="format-office-slides" :aria-label="S.slides" data-testid="office-slides">
        <button
          v-for="(name, p) in info?.partNames ?? []"
          :key="p"
          type="button"
          class="format-office-slide"
          :class="{ 'format-office-current': p === info?.part }"
          :aria-current="p === info?.part ? 'true' : undefined"
          :title="S.slide(p + 1, name)"
          :data-testid="`office-slide-${p}`"
          @click="showPart(p)"
        >
          <span class="format-office-slide-n muted">{{ p + 1 }}</span>
          <img v-if="thumbs[p]" :src="thumbs[p]!" alt="" draggable="false" />
          <span v-else class="format-office-slide-blank" :style="{ aspectRatio: `${info?.width ?? 16} / ${info?.height ?? 9}` }" />
        </button>
      </nav>
      <div class="format-office-main" :class="{ 'format-office-sheet': kind === 'spreadsheet' }">
        <template v-if="kind === 'spreadsheet'">
          <div class="format-office-corner" />
          <div class="format-office-cols" aria-hidden="true">
            <span v-for="c in colHeads" :key="c.start" class="format-office-head" :style="headStyle(c, true)">{{ c.text }}</span>
          </div>
          <div class="format-office-rows" aria-hidden="true">
            <span v-for="r in rowHeads" :key="r.start" class="format-office-head" :style="headStyle(r, false)">{{ r.text }}</span>
          </div>
        </template>
        <div ref="scroller" class="format-office-pages" :class="`format-office-${kind}`" tabindex="-1" @scroll="scheduleLayout">
          <div ref="sizer" class="format-office-sizer" :style="{ cursor: pointer === 'text' ? 'text' : pointer }" @mousedown="onMouseDown" @contextmenu="onContextMenu">
            <div ref="tiles" class="format-office-tiles" />
            <div ref="marks" class="format-office-marks" />
            <div ref="overlay" class="format-office-overlay" />
          </div>
      <textarea
        ref="input"
        class="format-office-input"
        aria-label="Document"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        data-testid="office-input"
        @keydown="onKeyDown"
        @keyup="onKeyUp"
        @compositionend="onCompositionEnd"
        @input="onInput"
        @paste="onPaste"
      />
        </div>
      </div>
    </div>
    <nav v-if="kind === 'spreadsheet' && (info?.parts ?? 0) > 0" class="format-office-tabs" :aria-label="S.sheets" data-testid="office-sheets">
      <template v-for="(name, p) in info?.partNames ?? []" :key="p">
      <input v-if="naming && p === info?.part" v-naming class="format-office-tab format-office-naming" :value="name" :aria-label="S.renameSheet" spellcheck="false" data-testid="office-sheet-name" @keydown.enter.prevent="named" @keydown.escape.prevent="naming = false" @blur="named" />
      <button
        v-else
        type="button"
        class="format-office-tab"
        :class="{ 'format-office-current': p === info?.part }"
        :aria-current="p === info?.part ? 'true' : undefined"
        :data-testid="`office-sheet-${p}`"
        @click="showPart(p)"
      >{{ name }}</button>
      </template>
    </nav>
    </template>
    <div v-else-if="phase === 'needs'" class="format-office-message">
      <p>{{ S.needs }}</p>
      <button type="button" data-testid="office-download" @click="download">{{ S.download(downloadMb) }}</button>
    </div>
    <p v-else-if="phase === 'downloading'" class="format-office-message muted" data-testid="office-downloading">{{ note ?? S.downloading }}</p>
    <div v-else-if="phase === 'failed' || phase === 'gone'" class="format-office-message" role="alert">
      <p class="format-office-problem">{{ phase === 'failed' ? S.failed(problem ?? '') : S.gone(problem ?? '') }}</p>
      <button type="button" data-testid="office-again" @click="open">{{ S.again }}</button>
    </div>
    <p v-else class="format-office-message muted">{{ S.opening }}</p>
  </div>
</template>
