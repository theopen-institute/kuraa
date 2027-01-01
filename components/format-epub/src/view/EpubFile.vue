<script setup lang="ts">
// An EPUB of the workspace, read (0460): fetched from the host, opened by foliate-js and laid out a page at a time
// (in two columns where the pane is wide) or as one scrolled column, in the app's colour, in a size of type chosen.
// Above it: its title, its contents to go to a heading, ‹ › a page (the arrow keys, Page Up and Down; a swipe on a
// touch screen; heard anywhere in it, the book given the keys back after each of its controls), how far through it
// is, the type smaller or larger, its font (the book's, or one with serifs or without) and how long its lines are (1152), its colours (the app's, or sepia: 1153), and one button saying Pages or Scroll, clicked for the other. Where it was left, and how it was read, kept with its tab. Its fetch stopped if it is closed first; a
// failure said, with Try again; a book that is locked (DRM) or cannot be read said so. Nothing in it runs
// (./book.ts); a link to the web opens in the browser.
//
// Find: ⌘F with the focus in it, or its bar's Find, as in a PDF (0359): each match highlighted, the next and previous
// gone to (↩, ⇧↩, ⌘G), Esc to close it.
//
// Once its chapters are read (0693), the places in it are offered (FilePlaces, 0202: ./bookPlaces.ts): the passage
// selected, marks over it (highlights, comments, codes, the words read aloud), a click on its text, a place gone to.
import { computed, h as make, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type FunctionalComponent } from 'vue';
import { AArrowDown, AArrowUp, ChevronDown, ChevronLeft, ChevronRight, Search, type IconNode } from 'lucide';
import type { FormatViewContext } from '@kuraa-writer/format-kit';
import type { View } from 'foliate-js/view.js';
import { type Book, openBook, titleOf, Unreadable } from './book.js';
import { BookPlaces } from './bookPlaces.js';
import { folded, foundIn } from './find.js';
import { type BookText, bookText } from '../places.js';
import { bookStyles, COLOURS, type ContentsLine, contentsLines, type Flow, MAX_SIZE, MIN_SIZE, percentText, placeOf, stepSize, WIDTHS } from './where.js';

/** What it says. */
const S = {
  loading: 'Loading…',
  bar: 'Book',
  failed: (why: string) => `The book could not be had from the host: ${why}`,
  again: 'Try again',
  locked: 'This book is locked (DRM). Read it in the app it was bought for.',
  damaged: 'This book could not be read. Its file may be damaged.',
  contents: 'Contents',
  prev: 'Previous page (←)',
  next: 'Next page (→)',
  smaller: 'Smaller type',
  larger: 'Larger type',
  font: 'Font',
  fonts: { book: 'Book’s font', serif: 'Serif', sans: 'Sans serif' },
  width: 'Line width',
  widths: { narrow: 'Narrow', medium: 'Medium', wide: 'Wide' },
  colours: 'Colours',
  coloursOf: { app: 'App’s colours', sepia: 'Sepia' },
  pages: 'Pages',
  pagesTitle: 'Paged. Click to scroll instead',
  scroll: 'Scroll',
  scrollTitle: 'Scrolled. Click to turn pages instead',
  find: 'Find',
  findIn: 'Find in this book',
  of: (current: number, total: number) => `${current} of ${total.toLocaleString()}`,
  none: 'None',
  matchCase: 'Match case',
  previousMatch: 'Previous match',
  nextMatch: 'Next match',
  close: 'Close',
};
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
/** The keys its find buttons' titles name, as people read them here. */
const SAID = { find: mac ? '⌘F' : 'Ctrl+F', enter: mac ? '↩' : 'Enter', shiftEnter: mac ? '⇧↩' : 'Shift+Enter', escape: 'Esc' };

/** A heading's indent in the contents, a level at a time (spaces a list keeps). */
const INDENT = '   ';

const props = defineProps<{ ctx: FormatViewContext }>();

/** A Lucide icon, as the formatting bar draws its own (0396). */
const Icon: FunctionalComponent<{ node: IconNode }> = (p) => make('svg', { class: 'format-epub-bar-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, p.node.map(([tag, attrs]) => make(tag, attrs)));
/** Where its bar is (0764): the pane's band, as a document's formatting bar is; else over its own top, with its title. */
const band = shallowRef<HTMLElement | null>(null);
onMounted(() => (band.value = props.ctx.top?.() ?? null));

const kept = placeOf(props.ctx.place);
const flow = ref<Flow>(kept.flow);
const size = ref(kept.size);
const font = ref(kept.font);
const width = ref(kept.width);
const colours = ref(kept.colours);
let cfi = kept.cfi;

const failed = shallowRef<string | null>(null);
const unreadable = ref<'locked' | 'damaged' | null>(null);
const ready = ref(false);
const title = ref<string | undefined>();
const lines = shallowRef<ContentsLine[]>([]);
/** The heading of the contents being read, by its address; '' where none is. */
const here = ref('');
const fraction = ref<number | undefined>();
/** A book laid out by its maker page by page (fixed layout): its pages as they are, no size of type nor scrolling. */
const fixed = ref(false);

const root = useTemplateRef<HTMLElement>('root');
const holder = useTemplateRef<HTMLElement>('holder');
let view: View | null = null;
let book: Book | null = null;
let stop: AbortController | null = null;
let places: BookPlaces | null = null;
/** The marks drawn now (`layer:id`), said on the view for tests: foliate-js draws them where nothing outside it sees. */
const marked = ref('');
/** The page's scheme: marks blend into a light page, and light up a dark one. */
const scheme = ref<'light' | 'dark'>('light');

const where = computed(() => percentText(fraction.value));

function close() {
  moving = Promise.resolve();
  finding.value = false;
  text.value = null;
  reading = null;
  places?.close();
  places = null;
  view?.close();
  view?.remove();
  view = null;
  book?.destroy?.();
  book = null;
  ready.value = false;
}

async function load() {
  stop?.abort();
  const mine = (stop = new AbortController());
  failed.value = null;
  unreadable.value = null;
  close();
  let opened: Book;
  try {
    const file = await props.ctx.file({ signal: mine.signal });
    if (mine.signal.aborted) return;
    opened = await openBook(file);
  } catch (e) {
    if (mine.signal.aborted) return;
    if (e instanceof Unreadable) unreadable.value = e.why;
    else failed.value = e instanceof Error ? e.message : String(e);
    return;
  }
  if (mine.signal.aborted) return opened.destroy?.();
  await import('foliate-js/view.js');
  if (mine.signal.aborted || !holder.value) return opened.destroy?.();
  book = opened;
  title.value = titleOf(opened);
  lines.value = contentsLines(opened.toc);
  const v = (view = document.createElement('foliate-view') as View);
  v.className = 'format-epub-view';
  v.addEventListener('relocate', relocated);
  v.addEventListener('load', loaded);
  v.addEventListener('external-link', outside);
  v.addEventListener('create-overlay', overlaid);
  holder.value.append(v);
  try {
    await v.open(opened);
    if (view !== v) return;
    fixed.value = v.isFixedLayout;
    look();
    // Where it was left; else where its text starts (past a cover and front matter, where the book says so).
    await v.init({ lastLocation: cfi, showTextStart: !cfi });
    ready.value = view === v;
    // The keys the book's, where nothing else has them (a row of the binder clicked to open it keeps them).
    if (ready.value && (!document.activeElement || document.activeElement === document.body)) toBook();
    if (ready.value && !fixed.value) void offer(v, opened, mine.signal);
  } catch {
    if (view === v) {
      close();
      unreadable.value = 'damaged';
    }
  }
}

/**
 * The places in the book offered (0693), once all its chapters are read: its text is theirs, one after another. A book
 * laid out page by page by its maker (fixed layout) offers none, and has no Find: its pages are pictures as often as text.
 */
async function offer(v: View, opened: Book, signal: AbortSignal) {
  const chapters = opened.sections.map((s) => ({
    load: () => s.createDocument?.() ?? Promise.reject(new Error('no document')),
    linear: s.linear !== 'no',
  }));
  let read: BookText;
  try {
    read = await bookText(chapters, signal);
  } catch {
    return;
  }
  if (signal.aborted || view !== v) return;
  const p = (places = new BookPlaces(v, read, opened.sections.map((s) => s.cfi), (keys) => (marked.value = keys.join(' '))));
  // The chapter drawn already.
  for (const c of (v.renderer as unknown as { getContents?(): { index: number; doc: Document }[] }).getContents?.() ?? []) {
    p.loaded(c.doc, c.index);
    p.overlay(c.index);
  }
  props.ctx.offer?.(p.places());
  text.value = read.text;
}

function overlaid(e: Event) {
  places?.overlay((e as CustomEvent<{ index: number }>).detail.index);
}

/** The pages laid out as chosen, in the app's colour: again as the flow or the size changes. */
function look() {
  const r = view?.renderer;
  if (!r || fixed.value) return;
  r.setAttribute('flow', flow.value);
  r.setAttribute('margin', '32px');
  r.setAttribute('gap', '6%');
  r.setAttribute('max-inline-size', `${WIDTHS[width.value]}px`);
  const color = COLOURS[colours.value]?.text ?? (root.value ? getComputedStyle(root.value).color : 'CanvasText');
  scheme.value = isLight(color) ? 'dark' : 'light';
  r.setStyles?.(bookStyles({ size: size.value, color, scheme: scheme.value, font: font.value }));
}

/** Whether a colour is light (text drawn light is on a dark page). */
function isLight(color: string): boolean {
  const hex = /^#(..)(..)(..)$/.exec(color)?.slice(1).map((part) => parseInt(part, 16));
  const [r = 0, g = 0, b = 0] = hex ?? (color.match(/[\d.]+/g) ?? []).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
}

function keep() {
  props.ctx.keep?.({ cfi, flow: flow.value, size: size.value, font: font.value, width: width.value, colours: colours.value });
}

function relocated(e: Event) {
  const d = (e as CustomEvent<{ fraction?: number; cfi?: string; range?: Range; tocItem?: { href?: string } | null }>).detail;
  fraction.value = d.fraction;
  here.value = d.tocItem?.href && lines.value.some((l) => l.href === d.tocItem!.href) ? d.tocItem.href : '';
  if (d.cfi) cfi = d.cfi;
  reading = d.range ?? null;
  keep();
}

/** Each chapter as it is drawn: the keys pressed in it turn the pages, as in the pane around it. */
function loaded(e: Event) {
  const { doc, index } = (e as CustomEvent<{ doc: Document; index: number }>).detail;
  doc.addEventListener('keydown', key);
  places?.loaded(doc, index);
}

/** A link to the web, clicked: opened in the browser (as a PDF's are), never in the book's frame; any other kind not at all. */
function outside(e: Event) {
  e.preventDefault();
  const href = (e as CustomEvent<{ href_: string }>).detail.href_;
  if (/^(https?|mailto):/i.test(href)) window.open(href, '_blank', 'noopener');
}

/**
 * Moves through the book, one after another. foliate-js passes over a move asked for while a page is still turning
 * (for a tenth of a second after each): a heading chosen just after an arrow key would be lost. Each waits for the last.
 */
let moving: Promise<unknown> = Promise.resolve();
function move(how: (v: View) => Promise<unknown>) {
  const v = view;
  if (!v) return;
  moving = moving.then(() => (view === v ? how(v) : undefined)).catch(() => undefined);
}

/**
 * The keys given to the book, so the arrows turn its pages after one of its controls is used: a button keeps the
 * focus where it was clicked (or, in WebKit, leaves it wherever it was, outside the book), and the contents its own
 * arrows choose a heading with.
 */
function toBook() {
  holder.value?.focus({ preventScroll: true });
}

/** A page turned by its button, the keys left with the book. */
function turn(how: (v: View) => Promise<unknown>) {
  move(how);
  toBook();
}

function goTo(href: string) {
  if (href) move((v) => v.goTo(href));
  toBook();
}

/** Pages to Scroll, or back. */
function toggleFlow() {
  flow.value = flow.value === 'paginated' ? 'scrolled' : 'paginated';
  look();
  keep();
  toBook();
}

function resize(by: 1 | -1) {
  size.value = stepSize(size.value, by);
  look();
  keep();
  toBook();
}

/** Its font, its lines' length or its colours chosen: laid out so, where it was. */
function chosen() {
  look();
  keep();
  toBook();
}

// ── Find, as in a PDF (0359): in the book's text (find.ts), each match marked over the chapter it is in as that is drawn. ──

/** The book's text, once read: what is looked in. */
const text = shallowRef<string | null>(null);
/** What is shown of the book now, as foliate-js says it. */
let reading: Range | null = null;
const finding = ref(false);
const query = ref('');
const caseSensitive = ref(false);
const foldedText = computed(() => (finding.value && text.value !== null ? folded(text.value, caseSensitive.value) : null));
const matches = computed(() => (foldedText.value ? foundIn(foldedText.value, query.value, caseSensitive.value) : []));
/** The match gone to; -1 for none. */
const current = ref(-1);
/** Where it is looked from as what is typed changes: what is being read as Find is opened, then the match gone to. */
let lookedFrom = 0;
const findInput = useTemplateRef<HTMLInputElement>('findInput');
/** Which match and of how many, as its bar says it. */
const count = computed(() => {
  if (!query.value.trim()) return '';
  if (matches.value.length) return S.of(current.value + 1, matches.value.length);
  return text.value === null ? '…' : S.none;
});

// What is found changed: the first from where the reader is (else the book's first) gone to.
watch(matches, (found) => {
  const next = found.findIndex((m) => m.to > lookedFrom);
  goToMatch(next < 0 && found.length ? 0 : next);
});
function goToMatch(i: number) {
  current.value = i;
  places?.found(matches.value, i);
  const m = matches.value[i];
  if (!m) return;
  // Only the last asked for, once the book has moved to those before it.
  move(async () => {
    if (matches.value[current.value] === m) await places?.reveal(m.from);
  });
}
/** The next match (1) or the one before (-1), round from the book's end to its start. */
function step(by: 1 | -1) {
  const n = matches.value.length;
  if (!n) return;
  goToMatch((current.value + by + n) % n);
  lookedFrom = matches.value[current.value]!.from;
}

/** The bar opened, or its field selected again: what is selected in the book looked for, if anything is (as in a document). */
function openFind() {
  const selected = places?.selection;
  const words = selected ? (text.value ?? '').slice(selected.from, selected.to).trim() : '';
  lookedFrom = selected?.from ?? (reading && places?.offsetOf(reading)) ?? 0;
  if (words && !words.includes('\n')) query.value = words;
  finding.value = true;
  void nextTick(() => {
    findInput.value?.focus();
    findInput.value?.select();
  });
}
function closeFind() {
  finding.value = false;
  toBook();
}

/** A key of Find's, with the focus anywhere in the reader: ⌘F finds in this book (not in a document beside it, nor the browser's own find). True where it was one. */
function findKey(e: KeyboardEvent): boolean {
  if (!ready.value || fixed.value) return false;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod && !e.shiftKey && !e.altKey && k === 'f') openFind();
  else if (mod && !e.altKey && k === 'g' && finding.value) step(e.shiftKey ? -1 : 1);
  else if (finding.value && e.key === 'Escape') closeFind();
  else if (e.key === 'Enter' && e.target === findInput.value) step(e.shiftKey ? -1 : 1);
  else return false;
  return true;
}
/** The bar's buttons leave the focus in its field, so Enter goes on finding. */
function keepFocus(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault();
}

/** A key pressed anywhere in the reader, its bar too (a button does nothing with an arrow), or in the book's pages. */
function key(e: KeyboardEvent) {
  if (findKey(e)) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  if (!view || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  // The contents choose a heading with the arrows; a field moves its caret.
  if (t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) return;
  if (e.key === 'ArrowLeft') move((v) => v.goLeft());
  else if (e.key === 'ArrowRight') move((v) => v.goRight());
  else if (e.key === 'PageUp' && flow.value === 'paginated') move((v) => v.prev());
  else if (e.key === 'PageDown' && flow.value === 'paginated') move((v) => v.next());
  else return;
  e.preventDefault();
}

// The app's colours changed while the book is open (its theme on the page's root or body, or the system's light and
// dark): the book in them too.
const themed = new MutationObserver(look);
const dark = matchMedia('(prefers-color-scheme: dark)');
onMounted(() => {
  void load();
  for (const el of [document.documentElement, document.body]) themed.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
  dark.addEventListener('change', look);
});
onBeforeUnmount(() => {
  themed.disconnect();
  dark.removeEventListener('change', look);
  stop?.abort();
  close();
});
</script>

<template>
  <div ref="root" class="format-epub-file" data-testid="epub-file" :data-scheme="scheme" :data-marked="marked" @keydown="key">
    <!-- Its bar (0764): in the pane's band where it has one, as a document's formatting bar is (0396), and drawn as that
         is; else over its own top, with the book's title. -->
    <Teleport :to="band ?? 'body'" :disabled="!band">
    <div :class="['format-epub-bar', { 'format-epub-bar-top': band }]" role="toolbar" :aria-label="S.bar" data-testid="epub-file-bar">
      <span v-if="!band" class="format-epub-title" :title="ctx.name" data-testid="epub-file-title">{{ title ?? ctx.name }}</span>
      <template v-if="ready">
        <span v-if="lines.length" class="format-epub-choice"><select
          class="format-epub-contents"
          :aria-label="S.contents"
          :title="S.contents"
          :value="here"
          data-testid="epub-file-contents"
          @change="goTo(($event.target as HTMLSelectElement).value)"
        >
          <option value="" disabled>{{ S.contents }}</option>
          <option v-for="(l, i) in lines" :key="i" :value="l.href">{{ INDENT.repeat(l.depth) + l.label }}</option>
        </select><Icon :node="ChevronDown" /></span>
        <span class="format-epub-bar-divider" aria-hidden="true" />
        <button type="button" class="format-epub-bar-button" :title="S.prev" :aria-label="S.prev" data-testid="epub-file-prev" @click="turn((v) => v.goLeft())"><Icon :node="ChevronLeft" /></button>
        <span class="format-epub-bar-note format-epub-where" data-testid="epub-file-where">{{ where }}</span>
        <button type="button" class="format-epub-bar-button" :title="S.next" :aria-label="S.next" data-testid="epub-file-next" @click="turn((v) => v.goRight())"><Icon :node="ChevronRight" /></button>
        <template v-if="!fixed">
          <span class="format-epub-bar-divider" aria-hidden="true" />
          <button type="button" class="format-epub-bar-button" :aria-label="S.smaller" :title="S.smaller" :disabled="size <= MIN_SIZE" data-testid="epub-file-smaller" @click="resize(-1)"><Icon :node="AArrowDown" /></button>
          <button type="button" class="format-epub-bar-button" :aria-label="S.larger" :title="S.larger" :disabled="size >= MAX_SIZE" data-testid="epub-file-larger" @click="resize(1)"><Icon :node="AArrowUp" /></button>
          <span class="format-epub-choice">
            <select v-model="font" class="format-epub-contents" :aria-label="S.font" :title="S.font" data-testid="epub-file-font" @change="chosen">
              <option v-for="(said, id) in S.fonts" :key="id" :value="id">{{ said }}</option>
            </select>
            <Icon :node="ChevronDown" />
          </span>
          <span class="format-epub-choice">
            <select v-model="width" class="format-epub-contents" :aria-label="S.width" :title="S.width" data-testid="epub-file-width" @change="chosen">
              <option v-for="(said, id) in S.widths" :key="id" :value="id">{{ said }}</option>
            </select>
            <Icon :node="ChevronDown" />
          </span>
          <span class="format-epub-choice">
            <select v-model="colours" class="format-epub-contents" :aria-label="S.colours" :title="S.colours" data-testid="epub-file-colours" @change="chosen">
              <option v-for="(said, id) in S.coloursOf" :key="id" :value="id">{{ said }}</option>
            </select>
            <Icon :node="ChevronDown" />
          </span>
          <button type="button" class="format-epub-bar-button format-epub-bar-text" :title="flow === 'paginated' ? S.pagesTitle : S.scrollTitle" :data-flow="flow" data-testid="epub-file-flow" @click="toggleFlow">
            {{ flow === 'paginated' ? S.pages : S.scroll }}
          </button>
          <span class="format-epub-bar-divider" aria-hidden="true" />
          <button type="button" :class="['format-epub-bar-button', { 'format-epub-bar-on': finding }]" :aria-label="S.find" :aria-expanded="finding" :title="`${S.findIn} (${SAID.find})`" data-testid="epub-find" @click="openFind"><Icon :node="Search" /></button>
        </template>
      </template>
      <span v-else-if="!failed && !unreadable" class="format-epub-bar-note">{{ S.loading }}</span>
    </div>
    </Teleport>
    <div v-if="finding" class="format-epub-find" role="search" :aria-label="S.findIn" data-testid="epub-find-bar" @mousedown="keepFocus">
      <input ref="findInput" v-model="query" data-testid="epub-find-input" :placeholder="S.findIn" :aria-label="S.findIn" spellcheck="false">
      <span class="format-epub-find-count" data-testid="epub-find-count" aria-live="polite">{{ count }}</span>
      <button type="button" :class="{ 'format-epub-active': caseSensitive }" :aria-pressed="caseSensitive" :title="S.matchCase" data-testid="epub-find-case" @click="caseSensitive = !caseSensitive">Aa</button>
      <button type="button" :title="`${S.previousMatch} (${SAID.shiftEnter})`" :aria-label="S.previousMatch" data-testid="epub-find-previous" :disabled="!matches.length" @click="step(-1)">↑</button>
      <button type="button" :title="`${S.nextMatch} (${SAID.enter})`" :aria-label="S.nextMatch" data-testid="epub-find-next" :disabled="!matches.length" @click="step(1)">↓</button>
      <button type="button" :title="`${S.close} (${SAID.escape})`" :aria-label="S.close" data-testid="epub-find-close" @click="closeFind">✕</button>
    </div>
    <div v-if="failed" class="format-epub-failed" role="alert">
      <p>{{ S.failed(failed) }}</p>
      <button type="button" data-testid="epub-file-again" @click="load">{{ S.again }}</button>
    </div>
    <p v-else-if="unreadable" class="format-epub-failed" role="alert" data-testid="epub-file-unreadable">{{ unreadable === 'locked' ? S.locked : S.damaged }}</p>
    <!-- The book's own element (foliate-js's <foliate-view>) is put in here once it is open. -->
    <div v-show="!failed && !unreadable" ref="holder" class="format-epub-pane" :style="{ backgroundColor: COLOURS[colours]?.page }" tabindex="0" :aria-label="title ?? ctx.name" data-testid="epub-file-book" />
  </div>
</template>
