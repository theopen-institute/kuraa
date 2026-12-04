<script setup lang="ts">
// A PDF shown, by pdf.js, Mozilla's renderer: the same in every engine and in
// the desktop app, nothing of the browser's own viewer. The PDF format's (0334),
// and shared with components (@kuraa/format-pdf/PdfView.vue, a module the page
// shares): a PDF of the workspace (0198: this format's view module), a reference
// library item's file (0178, 0185), a document of a device's library (0181). Read in pdf.js's worker (which evaluates nothing; its
// forms off). Its pages drawn as they come into view, each with its text
// over it, to select and copy. Zoom: out, in, and to the width; or two fingers on a touch screen (0345: the pages
// scaled as they move, drawn again at that zoom once they are lifted). A page's picture
// (its canvas, the memory it takes) is let go once it is far out of view, and
// drawn again as it comes back near; its text, marks and overlay stay (0330).
//
// With `places` (0202), places in it are named as offsets in its text
// (pdfText.ts): the passage selected is said (`selection`), passages are marked
// over its pages (`marks`: highlights, comments' passages), a mark clicked is
// said (`mark`), and a place is brought into view (`reveal`).
//
// With `overlay` (0252), something of the caller's is put over each page as it is
// drawn (a device's ink and highlights): given an element over the page, and the
// page's size in points; what it returns is called when the page is drawn again or
// the PDF closed. With `overlayActive`, that layer is above the page's text and takes
// the pointer (drawing on it), else under the text, clear of the pointer.
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { PinchGesture } from '@use-gesture/vanilla';
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { pageAt, pdfPlaceOf, pdfTextOf, type PdfMark, type PdfPlace, type PdfSelection, type PdfText } from '../pdfText.js';
import { pdfSpeechOf, type PdfSpeech, type SpeechPage } from './pdfSpeech.js';

/** What it says. */
const S = {
  pdfPages: (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`,
  loading: 'Loading…',
  zoomOut: 'Smaller',
  zoomIn: 'Larger',
  fitWidth: 'Fit width',
  pdfFailed: (why: string) => `The PDF could not be shown: ${why}`,
};

GlobalWorkerOptions.workerSrc = workerUrl;

const props = defineProps<{
  blob: Blob;
  title: string;
  places?: boolean;
  marks?: PdfMark[];
  place?: unknown;
  /** Put over each page as it is drawn: its number (from 1), an element over it, its size in points; returns how to take it away. */
  overlay?: (page: number, el: HTMLElement, size: { width: number; height: number }) => (() => void) | void;
  /** The layer put over each page above its text, taking the pointer (something is drawn on it). */
  overlayActive?: boolean;
}>();
const emit = defineEmits<{
  /** Its text, read (with `places`): what places in it are counted in. */
  ready: [text: PdfText];
  /** The passage selected in it, once a selection is made; null once there is none. */
  selection: [selection: PdfSelection | null];
  /** A mark clicked, and where it is on the screen. */
  mark: [id: string, rect: DOMRect];
  /** Where it is being read (0214): as it is scrolled or zoomed, a moment after. */
  place: [place: PdfPlace];
  /** A click on its text that selected nothing: where in the text (with `places`; 0254, a click moving the reading). */
  point: [offset: number];
}>();

type TextContent = Awaited<ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['getTextContent']>>;

const box = useTemplateRef<HTMLElement>('box');
const pages = ref(0);
/** Where it was left (0214), to open there: its zoom from the start, its page once laid out. */
const start = pdfPlaceOf(props.place);
const zoom = ref<number | null>(start?.zoom ?? null); // null: to the width
const failed = ref<string | null>(null);
let pdf: PDFDocumentProxy | null = null;
let task: PDFDocumentLoadingTask | null = null;
let observer: IntersectionObserver | null = null;
/** Told when a page goes far out of view: its picture let go (0330: a long PDF's canvases would grow without bound). */
let far: IntersectionObserver | null = null;
let drawn = new Set<number>();
/** The pages whose picture is drawn now (of those `drawn`): the others' canvases are empty until they come near again. */
let painted = new Set<number>();
/** Each page's picture being drawn, to cancel when it is let go meanwhile. */
const painting = new Map<number, { cancel(): void }>();
/** How far out of view (above or below) a page's picture is kept: a few screens. */
const KEEP_MARGIN = '3000px 0px';
let gone = false;
/** With `places`: each page's text items, read once, so that the text and what is drawn over each page agree. */
let contents: TextContent[] = [];
let model: PdfText | null = null;
/** Its pages' labels, where it has them (with `places`). */
let labels: string[] | null = null;
/** Its pages laid out the first time: a place is brought into view (`reveal`) once they are, asked before or after. */
let laidOut!: () => void;
const laid = new Promise<void>((resolve) => (laidOut = resolve));

/** The least and the most a page is zoomed. */
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
/** The scale a page was last drawn at: where a pinch begins. */
let shownScale = 1;

/** The scale a page is drawn at: the zoom chosen, else as wide as the view. */
async function scaleOf(n: number): Promise<number> {
  if (zoom.value) return zoom.value;
  const page = await pdf!.getPage(n);
  const width = (box.value?.clientWidth ?? 800) - 32;
  return Math.max(0.25, width / page.getViewport({ scale: 1 }).width);
}

/** The pages' places, each as tall as it will be, drawn once seen; then, given a place, scrolled to it. */
async function lay(to: PdfPlace | null = null) {
  if (!pdf || !box.value) return;
  laying = true;
  drawn = new Set();
  painted = new Set();
  for (const p of painting.values()) p.cancel();
  painting.clear();
  drawing.clear();
  for (const n of [...overlaid.keys()]) unlay(n);
  observer?.disconnect();
  far?.disconnect();
  box.value.replaceChildren();
  observer = new IntersectionObserver((seen) => {
    for (const e of seen) {
      if (!e.isIntersecting) continue;
      const n = Number((e.target as HTMLElement).dataset.page);
      // Drawn before, its picture let go since: only the picture drawn again.
      if (drawn.has(n) && !painted.has(n) && !painting.has(n)) void paint(n);
      else void draw(n);
    }
  }, { root: box.value, rootMargin: '600px 0px' });
  far = new IntersectionObserver((seen) => {
    for (const e of seen) if (!e.isIntersecting) unpaint(Number((e.target as HTMLElement).dataset.page));
  }, { root: box.value, rootMargin: KEEP_MARGIN });
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    if (gone) return;
    const vp = page.getViewport({ scale: await scaleOf(n) });
    const slot = document.createElement('div');
    slot.className = 'pdf-page';
    slot.dataset.page = String(n);
    slot.dataset.testid = `pdf-page:${n}`;
    slot.style.width = `${Math.floor(vp.width)}px`;
    slot.style.height = `${Math.floor(vp.height)}px`;
    box.value.append(slot);
    observer.observe(slot);
    far.observe(slot);
  }
  if (to) goTo(to);
  laying = false;
}

/** While pages are laid out, where it is is not said (it would be the top, before it is scrolled to where it was). */
let laying = false;
/** Where a page's top is in the scrolled box. */
const topOf = (slot: HTMLElement) => slot.getBoundingClientRect().top - box.value!.getBoundingClientRect().top + box.value!.scrollTop;

/** Where it is being read: the page at the top of the view, and how far down it. */
function placeNow(): PdfPlace | null {
  if (!box.value || !pdf) return null;
  const top = box.value.scrollTop;
  const slots = [...box.value.querySelectorAll<HTMLElement>('.pdf-page')];
  const slot = slots.filter((s) => topOf(s) <= top + 1).pop() ?? slots[0];
  if (!slot) return null;
  const at = Math.min(1, Math.max(0, (top - topOf(slot)) / Math.max(1, slot.offsetHeight)));
  return { page: Number(slot.dataset.page), at: Math.round(at * 1000) / 1000, zoom: zoom.value };
}

function goTo(p: PdfPlace) {
  const slot = slotOf(Math.min(p.page, pdf?.numPages ?? 1));
  if (!slot || !box.value) return;
  box.value.scrollTop = topOf(slot) + p.at * slot.offsetHeight;
}

let saying: ReturnType<typeof setTimeout> | undefined;
/** Scrolled: where it is said a moment after it stops. */
function scrolled() {
  if (laying) return;
  clearTimeout(saying);
  saying = setTimeout(sayPlace, 250);
}
function sayPlace() {
  clearTimeout(saying);
  saying = undefined;
  const p = placeNow();
  if (p && !gone) emit('place', p);
}
/** Left (closed, reloaded) while a place waits to be said: said at once, before whoever keeps it writes it down. */
const sayWaiting = () => {
  if (saying !== undefined) sayPlace();
};

const slotOf = (n: number) => box.value?.querySelector<HTMLElement>(`[data-page="${n}"]`) ?? null;

/** What was put over each page drawn (`overlay`), by number: how to take it away. */
const overlaid = new Map<number, () => void>();
function unlay(n: number) {
  overlaid.get(n)?.();
  overlaid.delete(n);
}
/** The caller's layer put over a page drawn. */
async function overlayOn(n: number) {
  unlay(n);
  const el = slotOf(n)?.querySelector<HTMLElement>('.pdf-overlay');
  if (!el || !props.overlay || !pdf) return;
  el.replaceChildren();
  const vp = (await pdf.getPage(n)).getViewport({ scale: 1 });
  if (gone) return;
  const undo = props.overlay(n, el, { width: vp.width, height: vp.height });
  if (undo) overlaid.set(n, undo);
}

/** Pages being drawn, by number: what waits for one (`reveal`) waits for this. */
const drawing = new Map<number, Promise<void>>();

function draw(n: number): Promise<void> {
  if (!pdf || drawn.has(n) || !box.value) return drawing.get(n) ?? Promise.resolve();
  drawn.add(n);
  const done = drawPage(n);
  drawing.set(n, done);
  return done;
}

async function drawPage(n: number) {
  const slot = slotOf(n);
  if (!slot || !pdf) return;
  const page = await pdf.getPage(n);
  const scale = await scaleOf(n);
  shownScale = scale;
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.style.width = `${Math.floor(vp.width)}px`;
  canvas.style.height = `${Math.floor(vp.height)}px`;
  const text = document.createElement('div');
  text.className = 'textLayer';
  text.style.setProperty('--total-scale-factor', String(scale));
  // Marks are under the text, so that it is still selected over them.
  const marks = document.createElement('div');
  marks.className = 'pdf-marks';
  // The caller's layer (`overlay`), over the page and its marks, under its text.
  const over = document.createElement('div');
  over.className = 'pdf-overlay';
  unlay(n);
  slot.replaceChildren(canvas, marks, over, text);
  try {
    // Its picture let go before it was drawn (scrolled far past): its text drawn all the same.
    await paintOn(n, canvas, page, scale).catch((e: unknown) => {
      if ((e as { name?: string }).name !== 'RenderingCancelledException') throw e;
    });
    const layer = new TextLayer({ textContentSource: contents[n - 1] ?? page.streamTextContent(), container: text, viewport: vp });
    await layer.render();
    // Each span where its item is in the text: what a selection is read by, and marks drawn at.
    const at = model?.pages[n - 1]?.items;
    if (at) layer.textDivs.forEach((span, i) => {
      if (at[i] !== undefined) span.dataset.o = String(at[i]);
    });
    drawMarks(n);
    await overlayOn(n);
  } catch (e) {
    if (!gone) console.error('[kuraa] a page of a PDF could not be drawn', e);
  }
}

type PdfPage = Awaited<ReturnType<PDFDocumentProxy['getPage']>>;

/** A page's picture drawn on its canvas, at its scale and the screen's pixels; cancelled if it is let go meanwhile. */
async function paintOn(n: number, canvas: HTMLCanvasElement, page: PdfPage, scale: number) {
  const ratio = window.devicePixelRatio || 1;
  const vp = page.getViewport({ scale: scale * ratio });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  const job = page.render({ canvas, viewport: vp });
  painting.set(n, job);
  try {
    await job.promise;
    painted.add(n);
  } finally {
    if (painting.get(n) === job) painting.delete(n);
  }
}

/** A page drawn before, its picture let go since (unpaint), drawn again as it comes near. */
async function paint(n: number) {
  const canvas = slotOf(n)?.querySelector('canvas');
  if (!canvas || !pdf) return;
  try {
    const page = await pdf.getPage(n);
    if (gone || !drawn.has(n)) return;
    await paintOn(n, canvas, page, await scaleOf(n));
  } catch (e) {
    // Let go again before it was drawn: nothing to say.
    if (!gone && (e as { name?: string }).name !== 'RenderingCancelledException') console.error('[kuraa] a page of a PDF could not be drawn', e);
  }
}

/**
 * A page far out of view: its picture let go (its canvas emptied, which frees what the engine keeps for it, on WebKit
 * too), its place, text, marks and overlay kept, so that what is selected, found or read aloud there stays.
 */
function unpaint(n: number) {
  painting.get(n)?.cancel();
  painting.delete(n);
  if (!painted.delete(n)) return;
  const canvas = slotOf(n)?.querySelector('canvas');
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** The spans of the text drawn over pages, each with where it starts in the text. */
const spansOf = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.textLayer span[data-o]')];

/** A page's marks drawn again: each passage's lines, as boxes in its maker's colour. */
function drawMarks(n: number) {
  const slot = slotOf(n);
  const layer = slot?.querySelector<HTMLElement>('.pdf-marks');
  const page = model?.pages[n - 1];
  if (!slot || !layer || !page) return;
  layer.replaceChildren();
  const marks = (props.marks ?? []).filter((m) => m.from < page.end && m.to > page.start && m.to > m.from);
  if (!marks.length) return;
  const origin = slot.getBoundingClientRect();
  const spans = spansOf(slot);
  const range = document.createRange();
  for (const m of marks) {
    for (const span of spans) {
      const o = Number(span.dataset.o);
      const node = span.firstChild;
      const len = node?.textContent?.length ?? 0;
      const a = Math.max(m.from, o);
      const b = Math.min(m.to, o + len);
      if (!node || a >= b) continue;
      range.setStart(node, a - o);
      range.setEnd(node, b - o);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        const el = document.createElement('div');
        el.className = `pdf-mark${m.kind === 'comment' ? ' pdf-mark-comment' : ''}`;
        el.dataset.mark = m.id;
        el.dataset.testid = `pdf-mark:${m.id}`;
        el.style.left = `${r.left - origin.left}px`;
        el.style.top = `${r.top - origin.top}px`;
        el.style.width = `${r.width}px`;
        el.style.height = `${r.height}px`;
        el.style.setProperty('--mark', m.color);
        if (m.title) el.title = m.title;
        layer.append(el);
      }
    }
  }
}

watch(() => props.marks, () => {
  for (const n of drawn) drawMarks(n);
});
watch(() => props.overlay, () => {
  for (const n of drawn) void overlayOn(n);
});

/** Where a selection's ends are in the text: from the spans it covers. Null where it covers none. */
function placesOf(r: Range): { from: number; to: number } | null {
  if (!box.value) return null;
  const spans = spansOf(box.value).filter((s) => r.intersectsNode(s));
  if (!spans.length) return null;
  const at = (span: HTMLElement, node: Node, offset: number, end: boolean) => {
    const o = Number(span.dataset.o);
    const len = span.textContent?.length ?? 0;
    if (node.nodeType === Node.TEXT_NODE && span.contains(node)) return o + offset;
    if (node === span) return o + (offset > 0 ? len : 0);
    return end ? o + len : o;
  };
  const from = at(spans[0]!, r.startContainer, r.startOffset, false);
  const to = at(spans[spans.length - 1]!, r.endContainer, r.endOffset, true);
  return to > from ? { from, to } : null;
}

let said: PdfSelection | null = null;
function say(s: PdfSelection | null) {
  if (!s && !said) return;
  said = s;
  emit('selection', s);
}

/** A selection made (the pointer let go, a key): said, by its places; a click with none, on a mark: that mark said. */
function selected(e: Event) {
  if (!props.places || !box.value) return;
  const point = e instanceof PointerEvent || e instanceof MouseEvent ? { x: e.clientX, y: e.clientY } : null;
  // Once the click has settled the selection.
  setTimeout(() => {
    const sel = window.getSelection();
    const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (r && !r.collapsed && box.value?.contains(r.commonAncestorContainer)) {
      const at = placesOf(r);
      say(at ? { ...at, rect: r.getBoundingClientRect() } : null);
      return;
    }
    say(null);
    if (!point || !box.value) return;
    const o = offsetAt(point.x, point.y);
    if (o !== null) emit('point', o);
    const hit = [...box.value.querySelectorAll<HTMLElement>('.pdf-mark')].find((el) => {
      const b = el.getBoundingClientRect();
      return point.x >= b.left && point.x <= b.right && point.y >= b.top && point.y <= b.bottom;
    });
    if (hit?.dataset.mark) emit('mark', hit.dataset.mark, hit.getBoundingClientRect());
  });
}

/** Where in the text a point on the screen is: the character of the text drawn over a page there, or null. */
function offsetAt(x: number, y: number): number | null {
  const d = document as Document & { caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null };
  let node: Node | null = null;
  let at = 0;
  const p = d.caretPositionFromPoint?.(x, y);
  if (p) {
    node = p.offsetNode;
    at = p.offset;
  } else {
    const r = document.caretRangeFromPoint?.(x, y);
    if (r) {
      node = r.startContainer;
      at = r.startOffset;
    }
  }
  const span = (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>('.textLayer span[data-o]');
  if (!span || !box.value?.contains(span)) return null;
  return Number(span.dataset.o) + (node?.nodeType === Node.TEXT_NODE ? at : 0);
}

/** What of it is read aloud (0254), worked out once from its pages' text as it is drawn; null before it is read. */
let speaking: Promise<PdfSpeech> | null = null;
function speech(): Promise<PdfSpeech> | null {
  if (!model || !pdf) return null;
  const doc = pdf;
  const text = model;
  speaking ??= (async () => {
    const pages: SpeechPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const [x0, y0, x1, y1] = (await doc.getPage(n)).view as number[];
      const at = text.pages[n - 1]?.items ?? [];
      const items = (contents[n - 1]?.items ?? []).flatMap((raw, k) => {
        const it = raw as { str?: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number };
        if (it.str === undefined || !it.transform || at[k] === undefined) return [];
        const [, b, c, dd, e, f] = it.transform as [number, number, number, number, number, number];
        return [{ str: it.str, hasEOL: !!it.hasEOL, x: e, y: f, w: it.width ?? 0, h: Math.hypot(c, dd) || (it.height ?? 0), rot: Math.abs(b) > 1e-3 || Math.abs(c) > 1e-3, offset: at[k]! }];
      });
      pages.push({ x0: x0!, y0: y0!, width: x1! - x0!, height: y1! - y0!, items });
    }
    return pdfSpeechOf(pages);
  })();
  return speaking;
}

/** The selection gone (clicked away, or emptied): said. */
function selectionChanged() {
  if (!said) return;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed) say(null);
}

/** Bring a place in the text into view: its page, then its line once the page is drawn. */
async function reveal(from: number) {
  if (!model) return;
  await laid;
  if (gone) return;
  const n = pageAt(model, from);
  const slot = slotOf(n);
  if (!slot) return;
  slot.scrollIntoView({ block: 'start' });
  await draw(n);
  const span = spansOf(slot).filter((s) => Number(s.dataset.o) <= from).pop();
  span?.scrollIntoView({ block: 'center' });
}

function clearSelection() {
  window.getSelection()?.removeAllRanges();
  say(null);
}

/** Where a mark is on the screen (its first line), while it is drawn; else null. */
function markRect(id: string): DOMRect | null {
  const el = [...(box.value?.querySelectorAll<HTMLElement>('.pdf-mark') ?? [])].find((m) => m.dataset.mark === id);
  return el ? el.getBoundingClientRect() : null;
}

/** How the page a place is on is numbered in the PDF (its page labels: 'xii', '12'), where it says; else null (0215). */
function pageLabel(offset: number): string | null {
  if (!model || !labels) return null;
  return labels[pageAt(model, offset) - 1]?.trim() || null;
}

defineExpose({ reveal, clearSelection, markRect, pageLabel, speech });

onMounted(async () => {
  document.addEventListener('selectionchange', selectionChanged);
  // Capturing, so before the page's own listeners on leaving.
  window.addEventListener('pagehide', sayWaiting, { capture: true });
  try {
    task = getDocument({ data: new Uint8Array(await props.blob.arrayBuffer()), enableXfa: false });
    pdf = await task.promise;
    if (gone) return void task.destroy();
    if (props.places) {
      const doc = pdf;
      contents = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => (await doc.getPage(i + 1)).getTextContent()));
      if (gone) return;
      model = pdfTextOf(contents.map((c) => ({ items: c.items as { str?: string; hasEOL?: boolean }[] })));
      // How its pages are numbered, where it says (0215: a quotation's locator): read before it is said to be ready.
      labels = await doc.getPageLabels().catch(() => null);
      if (gone) return;
      emit('ready', model);
    }
    pages.value = pdf.numPages;
    await lay(start);
    laidOut();
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});
// Zoomed: laid out again, at the same place on the same page, and that said.
watch(zoom, () => {
  const was = placeNow();
  void lay(was ? { ...was, zoom: zoom.value } : null).then(() => {
    const p = placeNow();
    if (p && !gone) emit('place', p);
  });
});
// Two fingers drawn apart or together (0345): the pages scaled about the point between them as they move (their
// pictures as they are, larger or smaller), then drawn again at that zoom, once the fingers are lifted.
let pinch: PinchGesture | null = null;
onMounted(() => {
  const el = box.value;
  if (!el) return;
  pinch = new PinchGesture(el, ({ first, last, offset: [ratio], origin: [x, y] }) => {
    if (first) {
      const r = el.getBoundingClientRect();
      el.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
    }
    if (!last) {
      el.style.transform = `scale(${ratio})`;
      return;
    }
    el.style.transform = '';
    el.style.transformOrigin = '';
    if (Math.abs(ratio - 1) > 0.02) zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(shownScale * ratio * 100) / 100));
  }, {
    from: () => [1, 0],
    scaleBounds: () => ({ min: MIN_ZOOM / shownScale, max: MAX_ZOOM / shownScale }),
    pinchOnWheel: false,
    pointer: { touch: true },
  });
});
onBeforeUnmount(() => {
  pinch?.destroy();
  sayWaiting();
  gone = true;
  clearTimeout(saying);
  window.removeEventListener('pagehide', sayWaiting, { capture: true });
  document.removeEventListener('selectionchange', selectionChanged);
  observer?.disconnect();
  far?.disconnect();
  for (const p of painting.values()) p.cancel();
  for (const n of [...overlaid.keys()]) unlay(n);
  void task?.destroy();
});

const step = (by: number) => {
  const now = zoom.value ?? 1;
  zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((now + by) * 100) / 100));
};
</script>

<template>
  <div class="pdf-view" data-testid="pdf-view">
    <div class="pdf-bar">
      <span class="pdf-title" :title="title">{{ title }}</span>
      <span class="muted" data-testid="pdf-pages">{{ pages ? S.pdfPages(pages) : S.loading }}</span>
      <button type="button" :aria-label="S.zoomOut" @click="step(-0.25)">−</button>
      <button type="button" :aria-label="S.zoomIn" @click="step(0.25)">+</button>
      <button type="button" :aria-pressed="zoom === null" @click="zoom = null">{{ S.fitWidth }}</button>
    </div>
    <p v-if="failed" class="pdf-failed" role="alert">{{ S.pdfFailed(failed) }}</p>
    <div ref="box" class="pdf-pages" :class="{ 'pdf-overlay-active': overlayActive }" @pointerup="selected" @keyup="selected" @scroll.passive="scrolled" />
  </div>
</template>

<style>
.pdf-view { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--sunken, #e9e7e3); }
.pdf-bar { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.pdf-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.pdf-bar button { font-size: var(--fs-12); padding: var(--sp-2) var(--sp-8); }
.pdf-failed { margin: 0; padding: var(--sp-8) var(--sp-12); color: var(--warn, #b45309); font-size: var(--fs-12); }
/* A pinch is the view's own (0345): the page is not zoomed by one here, only moved by a finger. */
.pdf-pages { flex: 1; min-height: 0; overflow: auto; padding: var(--sp-16); display: flex; flex-direction: column; align-items: center; gap: var(--sp-12); touch-action: pan-x pan-y; }
.pdf-page { position: relative; flex: none; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.pdf-page canvas { display: block; }
/* Marks over the page (0202): under its text, so the text is still selected over them; each line of a passage a box in its maker's colour. */
.pdf-page .pdf-marks { position: absolute; inset: 0; pointer-events: none; z-index: 0; }
.pdf-page .pdf-mark { position: absolute; border-radius: var(--r-2); background: color-mix(in srgb, var(--mark) 35%, transparent); mix-blend-mode: multiply; }
.pdf-page .pdf-mark-comment { box-shadow: inset 0 -2px 0 var(--mark); }
/* The caller's layer over each page (0252: a device's ink): over its marks, under its text, so the text is still selected. */
.pdf-page .pdf-overlay { position: absolute; inset: 0; pointer-events: none; z-index: 0; }
.pdf-overlay-active .pdf-page .pdf-overlay { z-index: 2; }
/* pdf.js's text layer, as its own viewer has it: the text over each page, clear, to select and copy. */
.pdf-page .textLayer { color-scheme: only light; position: absolute; text-align: initial; inset: 0; overflow: clip; opacity: 1; line-height: 1; letter-spacing: normal; word-spacing: normal; text-size-adjust: none; forced-color-adjust: none; transform-origin: 0 0; caret-color: CanvasText; z-index: 0; --min-font-size: 1; --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv: calc(1 / var(--min-font-size)); }
.pdf-page .textLayer :is(span, br) { color: transparent; position: absolute; white-space: pre; cursor: text; transform-origin: 0% 0%; user-select: text; }
.pdf-page .textLayer > :not(.markedContent), .pdf-page .textLayer .markedContent span:not(.markedContent) { z-index: 1; --font-height: 0; font-size: calc(var(--text-scale-factor) * var(--font-height)); --scale-x: 1; --rotate: 0deg; transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv)); }
.pdf-page .textLayer .markedContent { display: contents; }
.pdf-page .textLayer ::selection { background: rgb(0 100 255 / 0.25); }
</style>
