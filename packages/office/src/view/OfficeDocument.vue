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
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { FormatViewContext } from '@kuraa/editor-kit';
import { KEY, LOK, TWIPS_PER_PX, keyInput, rectangle, rectangles, type Headers, type OfficeDocumentInfo, type OfficeEvent, type OfficeInput } from '../engine/protocol.js';

/** What it says. */
const S = {
  opening: 'Opening…',
  needs: 'Office documents are opened and edited here by LibreOffice, which is not on this computer yet.',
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
  newSlide: 'New slide',
  deleteSlide: 'Delete slide',
  sheets: 'Sheets',
  slides: 'Slides',
  slide: (n: number, name: string) => `Slide ${n}${name && name !== `Slide ${n}` ? `: ${name}` : ''}`,
  cell: 'Cell',
  contents: 'Contents of the cell',
  saving: 'Saving…',
  saved: 'Saved',
  edited: 'Edited',
  readOnly: 'You may only read this document',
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
const input = ref<HTMLTextAreaElement | null>(null);
const formulaInput = ref<HTMLInputElement | null>(null);

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
let viewer: string | null = null;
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

async function open() {
  phase.value = 'opening';
  problem.value = null;
  try {
    const r = await request('POST', 'open', { body: { path: props.ctx.path } });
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
      problem.value = 'LibreOffice could not be downloaded (Settings › Components › Tools says why).';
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
        img.className = 'office-tile';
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
  if (j.info.kind === 'presentation' && (!before || before.parts !== j.info.parts)) allThumbsStale();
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
    ...selection.map((r) => box(r, 'office-selection')),
    ...(graphic ? [box(graphic, 'office-graphic')] : []),
    ...(cellCursor ? [box(cellCursor, 'office-cell-cursor')] : []),
    ...(cursor && cursorShown && !readOnly.value ? [box({ ...cursor, w: Math.max(cursor.w, 2 / kk) }, 'office-cursor')] : []),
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
      const parts = e.payload.split(',').map((s) => s.trim());
      if (parts[0] === 'EMPTY') invalidate(null, parts[1] !== undefined && parts[1] !== '' ? Number(parts[1]) : null);
      else invalidate(rectangle(e.payload), parts[4] !== undefined ? Number(parts[4]) : null);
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
  dragging = true;
  send({ kind: 'mouse', type: 'down', ...twipsAt(e), count: Math.max(1, e.detail), buttons: buttonOf(e.button), modifier: modifiersOf(e) });
  const move = (m: MouseEvent) => {
    if (dragging) send({ kind: 'mouse', type: 'move', ...twipsAt(m), count: 1, buttons: buttonOf(e.button), modifier: modifiersOf(m) });
  };
  const up = (u: MouseEvent) => {
    dragging = false;
    window.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', up);
    send({ kind: 'mouse', type: 'up', ...twipsAt(u), count: Math.max(1, e.detail), buttons: buttonOf(e.button), modifier: modifiersOf(u) });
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
const status = computed(() => (readOnly.value ? S.readOnly : saving.value ? S.saving : modified.value ? S.edited : S.saved));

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
  resize?.disconnect();
  const v = viewer;
  viewer = null;
  stop.abort();
  clearTiles();
  for (const u of thumbs.value) if (u) URL.revokeObjectURL(u);
  for (const t of [sheetTimer, infoTimer, thumbTimer]) if (t) clearTimeout(t);
  // Its view let go of (and the document saved, if no one else has it open).
  if (v) void props.ctx.request('POST', 'close', { body: { viewer: v } }).catch(() => undefined);
  stop = new AbortController();
});
</script>

<template>
  <div class="office-document" data-testid="office-document">
    <template v-if="phase === 'open'">
    <div class="office-bar">
      <button type="button" :title="S.undo" :aria-label="S.undo" :disabled="readOnly || !enabled('.uno:Undo')" data-testid="office-undo" @click="command('.uno:Undo')">↶</button>
      <button type="button" :title="S.redo" :aria-label="S.redo" :disabled="readOnly || !enabled('.uno:Redo')" @click="command('.uno:Redo')">↷</button>
      <span class="office-gap" />
      <button type="button" :title="S.bold" :aria-label="S.bold" :aria-pressed="on('.uno:Bold')" :disabled="readOnly" data-testid="office-bold" @click="command('.uno:Bold')"><b>B</b></button>
      <button type="button" :title="S.italic" :aria-label="S.italic" :aria-pressed="on('.uno:Italic')" :disabled="readOnly" @click="command('.uno:Italic')"><i>I</i></button>
      <button type="button" :title="S.underline" :aria-label="S.underline" :aria-pressed="on('.uno:Underline')" :disabled="readOnly" @click="command('.uno:Underline')"><u>U</u></button>
      <template v-if="kind === 'presentation'">
        <span class="office-gap" />
        <button type="button" :disabled="readOnly" data-testid="office-new-slide" @click="command('.uno:InsertPage')">{{ S.newSlide }}</button>
        <button type="button" :disabled="readOnly || (info?.parts ?? 0) < 2" @click="command('.uno:DeletePage')">{{ S.deleteSlide }}</button>
      </template>
      <span class="office-gap" />
      <button type="button" :aria-label="S.zoomOut" @click="zoomBy(-0.1)">−</button>
      <span class="muted office-zoom">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" :aria-label="S.zoomIn" @click="zoomBy(0.1)">+</button>
      <span class="office-status muted" data-testid="office-status">{{ note ?? status }}</span>
    </div>
    <div v-if="kind === 'spreadsheet'" class="office-formula">
      <span class="office-cell muted" :aria-label="S.cell" data-testid="office-cell">{{ cell }}</span>
      <input
        ref="formulaInput"
        v-model="formula"
        class="office-formula-input"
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
    <div class="office-body">
      <nav v-if="kind === 'presentation'" class="office-slides" :aria-label="S.slides" data-testid="office-slides">
        <button
          v-for="(name, p) in info?.partNames ?? []"
          :key="p"
          type="button"
          class="office-slide"
          :class="{ current: p === info?.part }"
          :aria-current="p === info?.part ? 'true' : undefined"
          :title="S.slide(p + 1, name)"
          :data-testid="`office-slide-${p}`"
          @click="showPart(p)"
        >
          <span class="office-slide-n muted">{{ p + 1 }}</span>
          <img v-if="thumbs[p]" :src="thumbs[p]!" alt="" draggable="false" />
          <span v-else class="office-slide-blank" :style="{ aspectRatio: `${info?.width ?? 16} / ${info?.height ?? 9}` }" />
        </button>
      </nav>
      <div class="office-main" :class="{ sheet: kind === 'spreadsheet' }">
        <template v-if="kind === 'spreadsheet'">
          <div class="office-corner" />
          <div class="office-cols" aria-hidden="true">
            <span v-for="c in colHeads" :key="c.start" class="office-head" :style="headStyle(c, true)">{{ c.text }}</span>
          </div>
          <div class="office-rows" aria-hidden="true">
            <span v-for="r in rowHeads" :key="r.start" class="office-head" :style="headStyle(r, false)">{{ r.text }}</span>
          </div>
        </template>
        <div ref="scroller" class="office-pages" :class="kind" tabindex="-1" @scroll="scheduleLayout">
          <div ref="sizer" class="office-sizer" :style="{ cursor: pointer === 'text' ? 'text' : pointer }" @mousedown="onMouseDown" @contextmenu.prevent>
            <div ref="tiles" class="office-tiles" />
            <div ref="overlay" class="office-overlay" />
          </div>
      <textarea
        ref="input"
        class="office-input"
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
    <nav v-if="kind === 'spreadsheet' && (info?.parts ?? 0) > 0" class="office-tabs" :aria-label="S.sheets" data-testid="office-sheets">
      <button
        v-for="(name, p) in info?.partNames ?? []"
        :key="p"
        type="button"
        class="office-tab"
        :class="{ current: p === info?.part }"
        :aria-current="p === info?.part ? 'true' : undefined"
        :data-testid="`office-sheet-${p}`"
        @click="showPart(p)"
      >{{ name }}</button>
    </nav>
    </template>
    <div v-else-if="phase === 'needs'" class="office-message">
      <p>{{ S.needs }}</p>
      <button type="button" data-testid="office-download" @click="download">{{ S.download(downloadMb) }}</button>
    </div>
    <p v-else-if="phase === 'downloading'" class="office-message muted" data-testid="office-downloading">{{ note ?? S.downloading }}</p>
    <div v-else-if="phase === 'failed' || phase === 'gone'" class="office-message" role="alert">
      <p class="office-problem">{{ phase === 'failed' ? S.failed(problem ?? '') : S.gone(problem ?? '') }}</p>
      <button type="button" data-testid="office-again" @click="open">{{ S.again }}</button>
    </div>
    <p v-else class="office-message muted">{{ S.opening }}</p>
  </div>
</template>

<style>
.office-document { height: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--sunken, #e9e7e3); }
.office-bar { display: flex; align-items: center; gap: var(--sp-4); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.office-bar button { font-size: var(--fs-12); min-width: 26px; padding: var(--sp-2) var(--sp-6); }
.office-bar button[aria-pressed='true'] { background: var(--selected, rgb(0 0 0 / 0.08)); }
.office-gap { width: 8px; }
.office-zoom { min-width: 36px; text-align: center; }
.office-status { flex: 1; min-width: 0; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.office-body { flex: 1; min-height: 0; display: flex; }
.office-main { position: relative; flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.office-main.sheet { display: grid; grid-template-columns: 44px 1fr; grid-template-rows: 20px 1fr; }
.office-pages { position: relative; flex: 1; min-height: 0; overflow: auto; padding: var(--sp-16); outline: none; }
.office-main.sheet .office-pages { grid-column: 2; grid-row: 2; padding: 0; background: #fff; }
.office-pages.spreadsheet .office-sizer { margin: 0; box-shadow: none; }
.office-corner { grid-column: 1; grid-row: 1; background: var(--bg); border-right: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.office-cols, .office-rows { position: relative; overflow: hidden; background: var(--bg); font-size: var(--fs-11); color: var(--muted, #6b6b6b); }
.office-cols { grid-column: 2; grid-row: 1; border-bottom: 1px solid var(--border); }
.office-rows { grid-column: 1; grid-row: 2; border-right: 1px solid var(--border); }
.office-head { position: absolute; display: flex; align-items: center; justify-content: center; box-sizing: border-box; overflow: hidden; white-space: nowrap; }
.office-cols .office-head { top: 0; bottom: 0; border-right: 1px solid var(--border); }
.office-rows .office-head { left: 0; right: 0; border-bottom: 1px solid var(--border); }
.office-formula { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-4) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.office-cell { min-width: 56px; font-variant-numeric: tabular-nums; }
.office-formula-input { flex: 1; min-width: 0; font: inherit; padding: var(--sp-2) var(--sp-6); border: 1px solid var(--border); border-radius: var(--r-4); background: var(--bg); color: inherit; }
.office-tabs { display: flex; gap: var(--sp-2); padding: 0 var(--sp-12); border-top: 1px solid var(--border); background: var(--bg); overflow-x: auto; font-size: var(--fs-12); }
.office-tab { border: 0; border-radius: 0 0 var(--r-4) var(--r-4); padding: var(--sp-4) var(--sp-12); background: transparent; color: inherit; white-space: nowrap; }
.office-tab.current { background: var(--sunken, #e9e7e3); font-weight: 600; }
.office-slides { flex: none; width: 184px; overflow-y: auto; padding: var(--sp-12) var(--sp-8); border-right: 1px solid var(--border); background: var(--bg); display: flex; flex-direction: column; gap: var(--sp-10); }
.office-slide { display: flex; align-items: flex-start; gap: var(--sp-6); padding: 0; border: 0; background: none; color: inherit; text-align: left; }
.office-slide img, .office-slide-blank { width: 152px; display: block; background: #fff; box-shadow: 0 0 0 1px var(--border); border-radius: var(--r-2); }
.office-slide.current img, .office-slide.current .office-slide-blank { box-shadow: 0 0 0 2px var(--accent, #1a73e8); }
.office-slide-n { width: 14px; font-size: var(--fs-11); text-align: right; }
.office-cell-cursor { position: absolute; border: 2px solid var(--accent, #1a73e8); box-sizing: border-box; margin: -1px 0 0 -1px; }
.office-sizer { position: relative; margin: 0 auto; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); user-select: none; }
.office-tiles, .office-overlay { position: absolute; inset: 0; overflow: hidden; }
.office-overlay { pointer-events: none; }
.office-tile { position: absolute; display: block; image-rendering: auto; }
.office-cursor { position: absolute; background: #000; animation: office-blink 1s steps(1) infinite; }
.office-selection { position: absolute; background: rgb(66 133 244 / 0.28); }
.office-graphic { position: absolute; border: 1px dashed #1a73e8; box-sizing: border-box; }
@keyframes office-blink { 50% { opacity: 0; } }
.office-input { position: absolute; left: -10000px; top: 0; width: 20px; height: 20px; opacity: 0; }
.office-message { padding: var(--sp-16); margin: 0; font-size: var(--fs-13); }
.office-message p { margin: 0 0 8px; }
.office-problem { color: var(--warn, #b45309); }
</style>
