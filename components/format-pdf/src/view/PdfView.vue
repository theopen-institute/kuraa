<script setup lang="ts">
// A PDF shown, by pdf.js, Mozilla's renderer, and its own viewer (0357: pdfjs-dist's PDFViewer, as Firefox's): the
// same in every engine and in the desktop app, nothing of the browser's own viewer. The PDF format's (0334): a PDF of
// the workspace (0198: this format's view module), and one from elsewhere that a component shows through the core's
// `shown.view` (a reference library item's file, 0178, 0185; a document of a device's library, 0181).
// Read in pdf.js's worker (which evaluates nothing; its forms and scripts off). The viewer lays its pages out, draws
// those in view and near it, lets the others' pictures and text go (a long PDF's canvases would grow without bound:
// 0330), puts its text over each page to select and copy, its links to follow (within it, or out, as every outside
// link opens), and its structure for a screen reader. Find (0359): ⌘F with the focus in it, or its bar's Find, each
// match highlighted, the next and previous gone to (↩, ⇧↩, ⌘G). Its contents, where it has bookmarks, a list to go by. Zoom: out, in, and to the width; or two fingers on a touch
// screen (0345: the pages scaled as they move, drawn again at that zoom once they are lifted).
//
// With `places` (0202), places in it are named as offsets in its text (pdfText.ts): the passage selected is said
// (`selection`), passages are marked over its pages (`marks`: highlights, comments' passages), a mark clicked is said
// (`mark`), and a place is brought into view (`reveal`).
//
// With `layer` (0252; `shown.view` 1.1, 0426 H9), a layer of whoever showed it is put over each page as it is drawn
// (a device's ink and highlights): given an element over the page, above its text and its links but taking no pointer
// itself (what is drawn in it takes the pointer where it says so: drawing on it), the page's size in points, its scale
// now, and its share of the selection; what it returns is called when the page is drawn again, let go, or the PDF
// closed.
import { h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type FunctionalComponent } from 'vue';
import { PinchGesture } from '@use-gesture/vanilla';
import { ChevronDown, MoveHorizontal, Search, ZoomIn, ZoomOut, type IconNode } from 'lucide';
import { pdfjsLib } from './pdfjs.js';
// The viewer's module touches the page as it loads: loaded as a PDF is shown, so a module importing this one loads
// without a page (a test under Node), and the viewer comes in its own chunk.
import type { EventBus, PDFLinkService, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PageLayer } from '@kuraa-writer/format-kit';
import { pageAt, pdfPlaceOf, pdfTextOf, type PdfMark, type PdfPlace, type PdfSelection, type PdfText } from '../pdfText.js';
import { contentsLines, type ContentsLine } from './contents.js';
import { pdfSpeechOf, type PdfSpeech, type SpeechPage } from './pdfSpeech.js';

const { AnnotationMode, getDocument, normalizeUnicode } = pdfjsLib;

/** What it says. */
const S = {
  pdfPages: (n: number) => `${n} ${n === 1 ? 'page' : 'pages'}`,
  loading: 'Loading…',
  contents: 'Contents',
  zoomOut: 'Smaller',
  zoomIn: 'Larger',
  fitWidth: 'Fit width',
  bar: 'PDF',
  pdfFailed: (why: string) => `The PDF could not be shown: ${why}`,
  find: 'Find',
  findIn: 'Find in this PDF',
  of: (current: number | string, total: number) => `${current} of ${total.toLocaleString()}`,
  none: 'None',
  matchCase: 'Match case',
  previous: 'Previous match',
  next: 'Next match',
  close: 'Close',
};
/** A heading's indent in the contents, a level at a time (spaces a list keeps). */
const INDENT = '\u2003';
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
/** The keys its buttons' titles name, as people read them here. */
const SAID = { find: mac ? '⌘F' : 'Ctrl+F', enter: mac ? '↩' : 'Enter', shiftEnter: mac ? '⇧↩' : 'Shift+Enter', escape: 'Esc' };

const props = defineProps<{
  blob: Blob;
  title: string;
  places?: boolean;
  marks?: PdfMark[];
  place?: unknown;
  /** Put over each page as it is drawn (FormatViewContext.layer): the page, an element over it, its size in points, its scale and its share of the selection; returns how to take it away. */
  layer?: (page: PageLayer) => (() => void) | void;
  /**
   * The pane's top band (FormatViewContext.top, 0764), where its bar goes, as a document's formatting bar does; without
   * one (a file shown in a component's page), its bar over its own top, with its name.
   */
  top?: () => HTMLElement | null;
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
  /** A right-click on its pages (with `places`; 0794), the passage selected said first, as the right-click left it. */
  menu: [event: MouseEvent];
}>();

/** A Lucide icon, as the formatting bar draws its own (0396). */
const Icon: FunctionalComponent<{ node: IconNode }> = (p) => h('svg', { class: 'format-pdf-bar-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, p.node.map(([tag, attrs]) => h(tag, attrs)));
/** Where its bar is: the pane's band (0764), once it is mounted; else over its own top. */
const band = shallowRef<HTMLElement | null>(null);
onMounted(() => (band.value = props.top?.() ?? null));

type TextContent = Awaited<ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['getTextContent']>>;
/** What of a page's view (pdf.js's PDFPageView) is read here. */
interface PageView {
  id: number;
  div: HTMLElement;
  /** The text layer's spans, one for each of the page's text items, in their order (pdf.js's highlighter keeps them). */
  _textHighlighter?: { textDivs: HTMLElement[] | null };
}

const box = useTemplateRef<HTMLDivElement>('box');
const inner = useTemplateRef<HTMLDivElement>('inner');
/** Its contents, where it has them. */
const lines = shallowRef<ContentsLine[]>([]);
const pages = ref(0);
/** Where it was left (0214), to open there: its zoom from the start, its page once laid out. */
const start = pdfPlaceOf(props.place);
const zoom = ref<number | null>(start?.zoom ?? null); // null: to the width
const failed = ref<string | null>(null);
let pdf: PDFDocumentProxy | null = null;
let task: PDFDocumentLoadingTask | null = null;
let viewer: PDFViewer | null = null;
let links: PDFLinkService | null = null;
/** The viewer's events: what is found is asked for, and said, through them. */
let bus: EventBus | null = null;
const closing = new AbortController();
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
/** The scale its pages are drawn at now: where a pinch begins. */
const shownScale = () => viewer?.currentScale ?? 1;

/** While pages are laid out, where it is is not said (it would be the top, before it is scrolled to where it was). */
let laying = false;
/** Where a page's top is in the scrolled box. */
const topOf = (slot: HTMLElement) => slot.getBoundingClientRect().top - box.value!.getBoundingClientRect().top + box.value!.scrollTop;

/** Where it is being read: the page at the top of the view, and how far down it. */
function placeNow(): PdfPlace | null {
  if (!box.value || !pdf) return null;
  const top = box.value.scrollTop;
  const slots = [...box.value.querySelectorAll<HTMLElement>('.format-pdf-page')];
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

const slotOf = (n: number) => box.value?.querySelector<HTMLElement>(`.format-pdf-page[data-page="${n}"]`) ?? null;

/** The zoom asked for, as the viewer takes it: a scale, or to the width. */
const scaleValue = (z: number | null) => (z ? String(z) : 'page-width');

// ── What is ours on each page, put back each time the viewer draws its text (it takes away what it did not make). ──

/** A page's layers of ours: its marks, under its text; the caller's layer, over it. */
function layersOf(n: number): { marks: HTMLElement; over: HTMLElement } | null {
  const slot = slotOf(n);
  const text = slot?.querySelector<HTMLElement>(':scope > .textLayer');
  if (!slot || !text) return null;
  let marks = slot.querySelector<HTMLElement>(':scope > .format-pdf-marks');
  let over = slot.querySelector<HTMLElement>(':scope > .format-pdf-overlay');
  if (!marks) {
    marks = document.createElement('div');
    marks.className = 'format-pdf-marks';
    slot.insertBefore(marks, text);
  }
  if (!over) {
    over = document.createElement('div');
    over.className = 'format-pdf-overlay';
    slot.insertBefore(over, text);
  }
  return { marks, over };
}

/** What was put over each page drawn (`layer`), by number: its element, and how to take it away. */
const overlaid = new Map<number, { el: HTMLElement; undo: () => void }>();
function unlay(n: number) {
  overlaid.get(n)?.undo();
  overlaid.delete(n);
}
/** Pages the viewer let go (it says not): what was put over them taken away. */
function unlayGone() {
  for (const [n, o] of [...overlaid]) if (!o.el.isConnected) unlay(n);
}
/**
 * Page `n`'s share of what is selected now (PageLayer.selection): the words of its text selected, and a rectangle for
 * each piece of them, in points from the page's top left; null where nothing on it is.
 */
function selectionOn(n: number, size: { width: number; height: number }): ReturnType<PageLayer['selection']> {
  const slot = slotOf(n);
  const text = slot?.querySelector<HTMLElement>(':scope > .textLayer');
  const sel = slot?.ownerDocument.defaultView?.getSelection();
  if (!slot || !text || !sel || !sel.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!range.intersectsNode(text)) return null;
  const mine = range.cloneRange();
  if (!text.contains(mine.startContainer)) mine.setStart(text, 0);
  if (!text.contains(mine.endContainer)) mine.setEnd(text, text.childNodes.length);
  const words = mine.toString().replace(/\s+/g, ' ').trim();
  if (!words) return null;
  const box = slot.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const kx = size.width / box.width, ky = size.height / box.height;
  const rects = [...mine.getClientRects()].filter((c) => c.width > 0.5 && c.height > 0.5)
    .map((c) => ({ x: (c.left - box.left) * kx, y: (c.top - box.top) * ky, w: c.width * kx, h: c.height * ky }));
  return rects.length ? { text: words, rects } : null;
}

/** The caller's layer put over a page drawn. */
async function overlayOn(n: number) {
  unlay(n);
  const el = layersOf(n)?.over;
  if (!el || !props.layer || !pdf) return;
  el.replaceChildren();
  const vp = (await pdf.getPage(n)).getViewport({ scale: 1 });
  if (gone || !el.isConnected) return;
  const size = { width: vp.width, height: vp.height };
  const undo = props.layer({
    page: n,
    element: el,
    size,
    scale: () => (slotOf(n)?.getBoundingClientRect().width ?? size.width) / size.width,
    selection: () => selectionOn(n, size),
    place: (x, y) => vp.convertToViewportPoint(x, y) as [number, number],
  });
  if (undo) overlaid.set(n, { el, undo });
}

/** Pages whose text is drawn, waited on by number (`reveal`). */
const waiting = new Map<number, (() => void)[]>();
/** Page `n`'s text drawn: now, or once it is. */
function textDrawn(n: number): Promise<void> {
  if (slotOf(n)?.querySelector('.textLayer span[data-o]') || !model) return Promise.resolve();
  return new Promise((resolve) => {
    waiting.set(n, [...(waiting.get(n) ?? []), resolve]);
    // A page with no text says nothing more: not waited on long.
    setTimeout(resolve, 5000);
  });
}

/** A page's text drawn by the viewer: its spans given their places in the text, its marks and overlay put on it. */
function onText({ source }: { source: PageView }) {
  const n = source.id;
  const at = model?.pages[n - 1]?.items;
  const spans = source._textHighlighter?.textDivs;
  if (at && spans) spans.forEach((span, i) => {
    if (at[i] !== undefined) span.dataset.o = String(at[i]);
  });
  drawMarks(n);
  void overlayOn(n);
  for (const resolve of waiting.get(n) ?? []) resolve();
  waiting.delete(n);
}

/** Its pages, once the viewer has made them: each named as ours are (its number, a test's name for it). */
function onPages() {
  if (!viewer || !pdf) return;
  for (let i = 0; i < pdf.numPages; i++) {
    const div = (viewer.getPageView(i) as PageView | undefined)?.div;
    if (!div) continue;
    div.classList.add('format-pdf-page');
    div.dataset.page = String(i + 1);
    div.dataset.testid = `pdf-page:${i + 1}`;
  }
  laying = true;
  viewer.currentScaleValue = scaleValue(zoom.value);
  if (start) goTo(start);
  laying = false;
  laidOut();
}

// ── Offsets in a span: its text is pdf.js's as drawn (a ligature one character), the text counted is normalized. A
// span is one text item; while what is found is highlighted, its text is in several pieces (pdf.js's highlighter puts
// each match in a span of its own), so a place in it is read from the span's start, whatever it is in. ──

/** For each place in a span's text, where it is in the text as counted (pdf.js's normalizeUnicode, one character at a time). */
const countedOf = new WeakMap<HTMLElement, number[]>();
function counted(span: HTMLElement): number[] {
  let at = countedOf.get(span);
  if (at) return at;
  at = [0];
  let n = 0;
  for (const ch of span.textContent ?? '') {
    for (let k = 1; k < ch.length; k++) at.push(n);
    n += normalizeUnicode(ch).length;
    at.push(n);
  }
  countedOf.set(span, at);
  return at;
}
/** Where a place in a span (a node in it, and an offset there, as a selection names one) is in its text as drawn. */
function drawnAt(span: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange();
  r.setStart(span, 0);
  r.setEnd(node, offset);
  return r.toString().length;
}
/** A place in a span, as counted. */
const toCounted = (span: HTMLElement, node: Node, offset: number) => {
  const at = counted(span);
  return at[Math.min(drawnAt(span, node, offset), at.length - 1)]!;
};
/** A place counted, in a span's text as drawn: a character taken apart in the count (a ligature) taken whole, from its start or to its end. */
function fromCounted(span: HTMLElement, c: number, end: boolean): number {
  const at = counted(span);
  if (end) {
    const i = at.findIndex((x) => x >= c);
    return i < 0 ? at.length - 1 : i;
  }
  let i = 0;
  while (i + 1 < at.length && at[i + 1]! <= c) i++;
  return i;
}
/** A place in a span's text as drawn, as a node of it and an offset there (the start of a piece, or at an end the end of one). */
function pointIn(span: HTMLElement, k: number, end: boolean): [Text, number] | null {
  const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  let last: Text | null = null;
  let n = 0;
  for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
    if (k < n + t.data.length || (end && k === n + t.data.length)) return [t, k - n];
    n += t.data.length;
    last = t;
  }
  return last ? [last, last.data.length] : null;
}

/** The spans of the text drawn over pages, each with where it starts in the text. */
const spansOf = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.textLayer span[data-o]')];
/** A span's text, as counted. */
const countedLength = (span: HTMLElement) => counted(span).at(-1)!;

/** A page's marks drawn again: each passage's lines, as boxes in its maker's colour. */
function drawMarks(n: number) {
  const slot = slotOf(n);
  const layer = layersOf(n)?.marks;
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
      const a = Math.max(m.from, o);
      const b = Math.min(m.to, o + countedLength(span));
      if (a >= b) continue;
      const s = pointIn(span, fromCounted(span, a - o, false), false);
      const e = pointIn(span, fromCounted(span, b - o, true), true);
      if (!s || !e) continue;
      range.setStart(...s);
      range.setEnd(...e);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        const el = document.createElement('div');
        el.className = `format-pdf-mark${m.kind === 'comment' ? ' format-pdf-mark-comment' : m.kind === 'coding' ? ' format-pdf-mark-coding' : ''}`;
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

/** The pages whose text is drawn now. */
const shownPages = () => [...(box.value?.querySelectorAll<HTMLElement>('.format-pdf-page') ?? [])].filter((s) => s.querySelector('.textLayer span')).map((s) => Number(s.dataset.page));
watch(() => props.marks, () => {
  for (const n of shownPages()) drawMarks(n);
});
watch(() => props.layer, () => {
  for (const n of shownPages()) void overlayOn(n);
});

/** Where a selection's ends are in the text: from the spans it covers. Null where it covers none. */
function placesOf(r: Range): { from: number; to: number } | null {
  if (!box.value) return null;
  const spans = spansOf(box.value).filter((s) => r.intersectsNode(s));
  if (!spans.length) return null;
  const at = (span: HTMLElement, node: Node, offset: number, end: boolean) => {
    const o = Number(span.dataset.o);
    if (span.contains(node)) return o + toCounted(span, node, offset);
    return end ? o + countedLength(span) : o;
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

/** The passage selected in the pages now, said: true where there is one. */
function sayNow(): boolean {
  const sel = window.getSelection();
  const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  if (!r || r.collapsed || !box.value?.contains(r.commonAncestorContainer)) return false;
  const at = placesOf(r);
  const end = r.endContainer instanceof Element ? r.endContainer : r.endContainer.parentElement;
  const page = end?.closest<HTMLElement>('.format-pdf-page')?.getBoundingClientRect();
  say(at ? { ...at, rect: r.getBoundingClientRect(), ...(page ? { page } : {}) } : null);
  return true;
}

/**
 * A right-click on the pages (0794), not a finger's (a touch screen's long press is the system's) nor with ⇧ (the
 * browser's own menu): the passage selected said at once, as the right-click left it (a word selected on a Mac), then
 * the right-click, for the file's menu.
 */
function menu(e: MouseEvent) {
  if (!props.places || !box.value || e.shiftKey) return;
  if ('pointerType' in e && (e as PointerEvent).pointerType === 'touch') return;
  if (!sayNow()) say(null);
  emit('menu', e);
}

/** A selection made (the pointer let go, a key): said, by its places; a click with none, on a mark: that mark said. */
function selected(e: Event) {
  if (!props.places || !box.value) return;
  // A right-click's is said as it opens its menu.
  if (e instanceof MouseEvent && e.button === 2) return;
  const point = e instanceof PointerEvent || e instanceof MouseEvent ? { x: e.clientX, y: e.clientY } : null;
  // Once the click has settled the selection.
  setTimeout(() => {
    if (sayNow()) return;
    say(null);
    if (!point || !box.value) return;
    const o = offsetAt(point.x, point.y);
    if (o !== null) emit('point', o);
    const hit = [...box.value.querySelectorAll<HTMLElement>('.format-pdf-mark')].find((el) => {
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
  return Number(span.dataset.o) + (node ? toCounted(span, node, at) : 0);
}

/** A link of the PDF's to outside it: opened as every outside link is (the system's browser, in the desktop app). */
function clicked(e: MouseEvent) {
  const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('.annotationLayer a[href]');
  if (!a || !/^(https?|mailto):/i.test(a.href)) return;
  e.preventDefault();
  if (e.button === 0) window.open(a.href, '_blank', 'noopener');
}

/** A heading of its contents chosen: gone to, the keys left with the pages. The list says Contents again. */
function toHeading(e: Event) {
  const list = e.target as HTMLSelectElement;
  const line = lines.value[Number(list.value)];
  list.value = '';
  if (line) void links?.goToDestination(line.dest);
  box.value?.focus({ preventScroll: true });
}

// ── Find (0359): pdf.js's find controller, asked through the viewer's events; its matches highlighted in the text. ──

const finding = ref(false);
const query = ref('');
const caseSensitive = ref(false);
/** The match gone to (from 1; 0 for none) and how many there are, as the controller says; pending while it looks. */
const found = ref({ current: 0, total: 0, pending: false });
const findInput = useTemplateRef<HTMLInputElement>('findInput');

/** Looked for: afresh as what is typed changes (`''`), or the next or previous match (`again`). */
function look(type: '' | 'again', previous = false) {
  bus?.dispatch('find', { source: null, type, query: query.value, caseSensitive: caseSensitive.value, entireWord: false, highlightAll: true, findPrevious: previous, matchDiacritics: false });
}
watch([query, caseSensitive], () => {
  if (finding.value) look('');
});

/** The bar opened, or its field selected again: what is selected in the PDF looked for, if anything is (as in a document). */
function openFind() {
  const sel = window.getSelection();
  const words = sel && sel.rangeCount && box.value?.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.toString().trim() : '';
  if (words && !words.includes('\n')) query.value = words;
  if (!finding.value) {
    finding.value = true;
    if (query.value) look('');
  }
  void nextTick(() => findInput.value?.select());
}
function closeFind() {
  finding.value = false;
  bus?.dispatch('findbarclose', { source: null });
  box.value?.focus({ preventScroll: true });
}
function go(dir: 1 | -1) {
  if (query.value) look('again', dir < 0);
}

/** Its keys, with the focus in it: ⌘F finds in this PDF (not in a document beside it, nor the browser's own find). */
function viewKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey;
  const key = e.key.toLowerCase();
  if (mod && !e.shiftKey && !e.altKey && key === 'f') {
    e.preventDefault();
    e.stopPropagation();
    openFind();
  } else if (mod && !e.altKey && key === 'g' && finding.value) {
    e.preventDefault();
    e.stopPropagation();
    go(e.shiftKey ? -1 : 1);
  } else if (finding.value && e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeFind();
  } else if (e.key === 'Enter' && e.target === findInput.value) {
    e.preventDefault();
    go(e.shiftKey ? -1 : 1);
  }
}
/** The bar's buttons leave the focus in its field, so Enter goes on finding. */
function keepFocus(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault();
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

/** Bring a place in the text into view: its page, then its line once the page's text is drawn. */
async function reveal(from: number) {
  if (!model) return;
  await laid;
  if (gone || !viewer) return;
  const n = pageAt(model, from);
  const slot = slotOf(n);
  if (!slot) return;
  slot.scrollIntoView({ block: 'start' });
  await textDrawn(n);
  const span = spansOf(slot).filter((s) => Number(s.dataset.o) <= from).pop();
  span?.scrollIntoView({ block: 'center' });
}

/** A page brought to the top (1160: a link to it). */
async function goToPage(page: number) {
  await laid;
  if (!gone) goTo({ page, at: 0, zoom: zoom.value });
}

/** How a page is numbered in the PDF where it says, else its place in it. */
const pageName = (page: number) => labels?.[page - 1] || String(page);

function clearSelection() {
  window.getSelection()?.removeAllRanges();
  say(null);
}

/** Where a mark is on the screen (its first line), while it is drawn; else null. */
function markRect(id: string): DOMRect | null {
  const el = [...(box.value?.querySelectorAll<HTMLElement>('.format-pdf-mark') ?? [])].find((m) => m.dataset.mark === id);
  return el ? el.getBoundingClientRect() : null;
}

/** How the page a place is on is numbered in the PDF (its page labels: 'xii', '12'), where it says; else null (0215). */
function pageLabel(offset: number): string | null {
  if (!model || !labels) return null;
  return labels[pageAt(model, offset) - 1]?.trim() || null;
}

defineExpose({ reveal, goToPage, pageName, clearSelection, markRect, pageLabel, speech });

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
    if (!box.value || !inner.value) return;
    const { EventBus, FindState, LinkTarget, PDFFindController, PDFLinkService, PDFViewer } = await import('pdfjs-dist/legacy/web/pdf_viewer.mjs');
    if (gone || !box.value || !inner.value) return;
    // pdf.js's own class for the box its pages go in, which its stylesheet (pdf-viewer.css, the format's) styles: its
    // name, not the view's, so put there as the viewer is made rather than drawn with the view's classes.
    inner.value.classList.add('pdfViewer');
    const eventBus = new EventBus();
    bus = eventBus;
    links = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK, externalLinkRel: 'noopener noreferrer nofollow' });
    // What is found (0359): looked for in its text by pdf.js (case and diacritics aside, unless asked), each match
    // highlighted, the one gone to brought into view.
    const findController = new PDFFindController({ linkService: links, eventBus });
    const count = ({ matchesCount: m }: { matchesCount: { current: number; total: number } }) => {
      found.value = { ...found.value, current: m.current, total: m.total };
    };
    eventBus.on('updatefindmatchescount', count);
    eventBus.on('updatefindcontrolstate', (e: { state: number; matchesCount: { current: number; total: number } }) => {
      count(e);
      found.value = { ...found.value, pending: e.state === FindState.PENDING };
    });
    // `abortSignal`: what it listens to let go on closing (pdf.js takes it; its types do not say so).
    const options: ConstructorParameters<typeof PDFViewer>[0] & { abortSignal: AbortSignal } = {
      container: box.value,
      viewer: inner.value,
      eventBus,
      linkService: links,
      findController,
      // Its links, and nothing of its forms.
      annotationMode: AnnotationMode.ENABLE,
      removePageBorders: true,
      abortSignal: closing.signal,
    };
    viewer = new PDFViewer(options);
    links.setViewer(viewer);
    eventBus.on('pagesinit', onPages);
    eventBus.on('textlayerrendered', onText);
    eventBus.on('updateviewarea', unlayGone);
    viewer.setDocument(pdf);
    links.setDocument(pdf);
    lines.value = contentsLines(await pdf.getOutline().catch(() => null));
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});
// Zoomed: at the same place on the same page, and that said.
watch(zoom, () => {
  if (!viewer) return;
  const was = placeNow();
  laying = true;
  viewer.currentScaleValue = scaleValue(zoom.value);
  if (was) goTo({ ...was, zoom: zoom.value });
  laying = false;
  const p = placeNow();
  if (p && !gone) emit('place', p);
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
    if (Math.abs(ratio - 1) > 0.02) zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(shownScale() * ratio * 100) / 100));
  }, {
    from: () => [1, 0],
    scaleBounds: () => ({ min: MIN_ZOOM / shownScale(), max: MAX_ZOOM / shownScale() }),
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
  for (const n of [...overlaid.keys()]) unlay(n);
  for (const resolves of waiting.values()) for (const resolve of resolves) resolve();
  closing.abort();
  viewer?.cleanup();
  void task?.destroy();
});

const step = (by: number) => {
  const now = zoom.value ?? shownScale();
  zoom.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((now + by) * 100) / 100));
};
</script>

<template>
  <div class="format-pdf-view" data-testid="pdf-view" @keydown="viewKey">
    <!-- Its bar (0764): in the pane's band where it has one, as a document's formatting bar is (0396), and drawn as that
         is: Lucide's icons, quiet until pointed at, each named in its tooltip; else over its own top, with its name. -->
    <Teleport :to="band ?? 'body'" :disabled="!band">
      <div :class="['format-pdf-bar', { 'format-pdf-bar-top': band }]" role="toolbar" :aria-label="S.bar" data-testid="pdf-bar">
        <span v-if="!band" class="format-pdf-title" :title="title">{{ title }}</span>
        <span class="format-pdf-bar-note" data-testid="pdf-pages">{{ pages ? S.pdfPages(pages) : S.loading }}</span>
        <span v-if="lines.length" class="format-pdf-choice"><select class="format-pdf-contents" :aria-label="S.contents" :title="S.contents" data-testid="pdf-contents" @change="toHeading">
          <option value="" disabled selected>{{ S.contents }}</option>
          <option v-for="(l, i) in lines" :key="i" :value="i">{{ INDENT.repeat(l.depth) + l.label }}</option>
        </select><Icon :node="ChevronDown" /></span>
        <span class="format-pdf-bar-divider" aria-hidden="true" />
        <button type="button" class="format-pdf-bar-button" :aria-label="S.zoomOut" :title="S.zoomOut" @click="step(-0.25)"><Icon :node="ZoomOut" /></button>
        <button type="button" class="format-pdf-bar-button" :aria-label="S.zoomIn" :title="S.zoomIn" @click="step(0.25)"><Icon :node="ZoomIn" /></button>
        <button type="button" :class="['format-pdf-bar-button', { 'format-pdf-bar-on': zoom === null }]" :aria-label="S.fitWidth" :title="S.fitWidth" :aria-pressed="zoom === null" @click="zoom = null"><Icon :node="MoveHorizontal" /></button>
        <span class="format-pdf-bar-divider" aria-hidden="true" />
        <button type="button" :class="['format-pdf-bar-button', { 'format-pdf-bar-on': finding }]" :aria-label="S.find" :aria-expanded="finding" :title="`${S.findIn} (${SAID.find})`" data-testid="pdf-find" :disabled="!pages" @click="openFind"><Icon :node="Search" /></button>
      </div>
    </Teleport>
    <div v-if="finding" class="format-pdf-bar format-pdf-find" role="search" :aria-label="S.findIn" data-testid="pdf-find-bar" @mousedown="keepFocus">
      <input ref="findInput" v-model="query" data-testid="pdf-find-input" :placeholder="S.findIn" :aria-label="S.findIn" spellcheck="false">
      <span class="format-pdf-find-count" data-testid="pdf-find-count" aria-live="polite">{{ !query ? '' : found.total ? S.of(found.current || '–', found.total) : found.pending ? '…' : S.none }}</span>
      <button type="button" :class="{ 'format-pdf-active': caseSensitive }" :aria-pressed="caseSensitive" :title="S.matchCase" data-testid="pdf-find-case" @click="caseSensitive = !caseSensitive">Aa</button>
      <button type="button" :title="`${S.previous} (${SAID.shiftEnter})`" :aria-label="S.previous" data-testid="pdf-find-previous" :disabled="!found.total" @click="go(-1)">↑</button>
      <button type="button" :title="`${S.next} (${SAID.enter})`" :aria-label="S.next" data-testid="pdf-find-next" :disabled="!found.total" @click="go(1)">↓</button>
      <button type="button" :title="`${S.close} (${SAID.escape})`" :aria-label="S.close" data-testid="pdf-find-close" @click="closeFind">✕</button>
    </div>
    <p v-if="failed" class="format-pdf-failed" role="alert">{{ S.pdfFailed(failed) }}</p>
    <!-- pdf.js's viewer scrolls a box placed absolutely (as it asks), in one that takes the room there is. -->
    <div class="format-pdf-scroll">
      <div
        ref="box"
        class="format-pdf-pages"
        tabindex="0"
        @pointerup="selected"
        @keyup="selected"
        @scroll.passive="scrolled"
        @click="clicked"
        @auxclick="clicked"
        @contextmenu="menu"
      >
        <div ref="inner" />
      </div>
    </div>
  </div>
</template>
