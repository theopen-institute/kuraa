<script setup lang="ts">
// An office document, open in LibreOffice in the host (decision 0200): its pages painted there in tiles and drawn
// here at the zoom it is shown at, painted again where LibreOffice says; the cursor and the selection drawn over
// them; keys (an input method's too) and the mouse sent to LibreOffice; what LibreOffice says long-polled. Where
// LibreOffice is not on the host's computer yet, it offers to download it.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { FormatViewContext } from '@kuraa/editor-kit';
import { KEY, LOK, TWIPS_PER_PX, keyInput, rectangle, rectangles, type OfficeDocumentInfo, type OfficeEvent, type OfficeInput } from '../engine/protocol.js';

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

const scroller = ref<HTMLDivElement | null>(null);
const sizer = ref<HTMLDivElement | null>(null);
const tiles = ref<HTMLDivElement | null>(null);
const overlay = ref<HTMLDivElement | null>(null);
const input = ref<HTMLTextAreaElement | null>(null);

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
  // A page fits its width in the pane, never above 100%; a spreadsheet's grid has no page width.
  zoom.value = i.kind === 'spreadsheet' ? 1 : Math.max(0.25, Math.min(1, (box.clientWidth - 32) / (i.width / TWIPS_PER_PX)));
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
    ...(cursor && cursorShown && !readOnly.value ? [box({ ...cursor, w: Math.max(cursor.w, 2 / kk) }, 'office-cursor')] : []),
  );
}

/** The cursor kept in sight while typing. */
function cursorIntoView() {
  const box = scroller.value, sz = sizer.value;
  if (!box || !sz || !cursor || Date.now() - lastKeyAt > 1000) return;
  const kk = k();
  const top = sz.offsetTop + cursor.y * kk, bottom = top + cursor.h * kk;
  if (top < box.scrollTop) box.scrollTop = top - 24;
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 24;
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
    case LOK.DOCUMENT_SIZE_CHANGED: {
      const [w, h] = e.payload.split(',').map((s) => Number(s.trim()));
      if (info.value && Number.isFinite(w) && Number.isFinite(h)) {
        info.value = { ...info.value, width: w!, height: h! };
        scheduleLayout();
      }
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
  // Its view let go of (and the document saved, if no one else has it open).
  if (v) void props.ctx.request('POST', 'close', { body: { viewer: v } }).catch(() => undefined);
  stop = new AbortController();
});
</script>

<template>
  <div class="office-document" data-testid="office-document">
    <div v-if="phase === 'open'" class="office-bar">
      <button type="button" :title="S.undo" :aria-label="S.undo" :disabled="readOnly || !enabled('.uno:Undo')" data-testid="office-undo" @click="command('.uno:Undo')">↶</button>
      <button type="button" :title="S.redo" :aria-label="S.redo" :disabled="readOnly || !enabled('.uno:Redo')" @click="command('.uno:Redo')">↷</button>
      <span class="office-gap" />
      <button type="button" :title="S.bold" :aria-label="S.bold" :aria-pressed="on('.uno:Bold')" :disabled="readOnly" data-testid="office-bold" @click="command('.uno:Bold')"><b>B</b></button>
      <button type="button" :title="S.italic" :aria-label="S.italic" :aria-pressed="on('.uno:Italic')" :disabled="readOnly" @click="command('.uno:Italic')"><i>I</i></button>
      <button type="button" :title="S.underline" :aria-label="S.underline" :aria-pressed="on('.uno:Underline')" :disabled="readOnly" @click="command('.uno:Underline')"><u>U</u></button>
      <span class="office-gap" />
      <button type="button" :aria-label="S.zoomOut" @click="zoomBy(-0.1)">−</button>
      <span class="muted office-zoom">{{ Math.round(zoom * 100) }}%</span>
      <button type="button" :aria-label="S.zoomIn" @click="zoomBy(0.1)">+</button>
      <span class="office-status muted" data-testid="office-status">{{ note ?? status }}</span>
    </div>
    <div v-if="phase === 'open'" ref="scroller" class="office-pages" tabindex="-1" @scroll="scheduleLayout">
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
.office-bar { display: flex; align-items: center; gap: 4px; padding: 6px 12px; border-bottom: 1px solid var(--border); background: var(--bg); font-size: 12px; }
.office-bar button { font-size: 12px; min-width: 26px; padding: 2px 6px; }
.office-bar button[aria-pressed='true'] { background: var(--selected, rgb(0 0 0 / 0.08)); }
.office-gap { width: 8px; }
.office-zoom { min-width: 36px; text-align: center; }
.office-status { flex: 1; min-width: 0; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.office-pages { position: relative; flex: 1; min-height: 0; overflow: auto; padding: 16px; outline: none; }
.office-sizer { position: relative; margin: 0 auto; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); user-select: none; }
.office-tiles, .office-overlay { position: absolute; inset: 0; overflow: hidden; }
.office-overlay { pointer-events: none; }
.office-tile { position: absolute; display: block; image-rendering: auto; }
.office-cursor { position: absolute; background: #000; animation: office-blink 1s steps(1) infinite; }
.office-selection { position: absolute; background: rgb(66 133 244 / 0.28); }
.office-graphic { position: absolute; border: 1px dashed #1a73e8; box-sizing: border-box; }
@keyframes office-blink { 50% { opacity: 0; } }
.office-input { position: absolute; left: -10000px; top: 0; width: 20px; height: 20px; opacity: 0; }
.office-message { padding: 16px; margin: 0; font-size: 13px; }
.office-message p { margin: 0 0 8px; }
.office-problem { color: var(--warn, #b45309); }
</style>
