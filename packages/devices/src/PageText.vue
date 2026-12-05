<script setup lang="ts">
// A notebook page's typed text, typed on in the Devices view (decision 0392): where
// the tablet keeps it (its text block's place and width, in the page's units), a
// paragraph a line of its own in its style, at the tablet's sizes (typedLayout.ts).
// Only plain text: a paragraph's words and its style are all a notebook holds, so
// nothing else is let in (formats asked by keys refused, a paste taken as its words,
// Enter making a paragraph as the tablet does).
//
// What is typed is said (`type`) as the paragraphs it makes; where the caret is, its
// paragraph's style (`caret`). The paragraphs shown are set when it opens, and again
// only when told (`reset`: merged with what came from the device), the caret kept.
// A style asked for (`restyle`) is given to the paragraphs the selection is in.
import { nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';

import type { Paragraph, Style } from './notebookText.js';
import { INDENT, sizeOf, weightOf } from './typedLayout.js';

const props = defineProps<{
  /** The paragraphs it opens with. */
  paragraphs: Paragraph[];
  /** Its text block's place and width, in the page's units (`x` from the page's left). */
  left: number;
  top: number;
  width: number;
  family: string;
  /** Paragraphs to show again, counted. */
  reset?: { paragraphs: Paragraph[]; n: number } | null;
  /** A style to give the paragraphs selected (or last selected), counted. */
  restyle?: { style: Style; n: number } | null;
}>();
const emit = defineEmits<{
  type: [paragraphs: Paragraph[]];
  /** The style of the paragraph the caret is in (or was last); null once it is closed. */
  caret: [style: Style | null];
}>();

const root = useTemplateRef<HTMLElement>('root');

/** Baseline to baseline, as the tablet sets a line of each style (typedLayout.ts). */
const PITCH: Partial<Record<Style, number>> = { heading: 70.5 };

/** A paragraph as a block of its own, in its style. */
function block(p: Paragraph): HTMLElement {
  const el = document.createElement('div');
  el.dataset.style = p.style;
  el.className = 'page-text-p';
  styleBlock(el, p.style);
  if (p.text) el.textContent = p.text;
  else el.appendChild(document.createElement('br'));
  return el;
}
function styleBlock(el: HTMLElement, s: Style) {
  el.dataset.style = s;
  el.style.fontSize = `${sizeOf(s)}px`;
  el.style.fontWeight = String(weightOf(s));
  el.style.lineHeight = `${PITCH[s] ?? 69.6}px`;
  el.style.paddingLeft = `${INDENT[s] ?? 0}px`;
  el.style.setProperty('--indent', `${INDENT[s] ?? 0}px`);
}

const blocks = () => [...(root.value?.children ?? [])] as HTMLElement[];
/** A paragraph's words: a no-break space (as a browser keeps a space typed at a line's end) a space. */
const textOf = (el: Node) => (el.textContent ?? '').replace(/\xa0/g, ' ').replace(/[\r\n]/g, '');
/** The paragraphs it shows. */
const read = (): Paragraph[] => blocks().map((el) => ({ style: (el.dataset.style as Style) || 'plain', text: textOf(el) }));

/** Where a point of the text is: its paragraph, and how far into it. */
function pointOf(node: Node, offset: number): { p: number; at: number } | null {
  const r = root.value;
  if (!r || !r.contains(node)) return null;
  if (node === r) return { p: Math.min(offset, r.children.length - 1), at: offset >= r.children.length ? textOf(r.lastElementChild ?? r).length : 0 };
  let el: Node | null = node;
  while (el && el.parentNode !== r) el = el.parentNode;
  if (!el) return null;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.setEnd(node, offset);
  return { p: blocks().indexOf(el as HTMLElement), at: range.toString().replace(/[\r\n]/g, '').length };
}
function caretOf(): { p: number; at: number } | null {
  const sel = window.getSelection();
  return sel?.rangeCount ? pointOf(sel.focusNode!, sel.focusOffset) : null;
}
/** The caret put in a paragraph, so far into it. */
function place(p: number, at: number) {
  const el = blocks()[Math.max(0, Math.min(p, blocks().length - 1))];
  const sel = window.getSelection();
  if (!el || !sel) return;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let left = at;
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const len = n.textContent!.length;
    if (left <= len) {
      sel.collapse(n, left);
      return;
    }
    left -= len;
  }
  sel.collapse(el, el.childNodes.length && el.lastChild?.nodeName === 'BR' ? 0 : el.childNodes.length);
}

/** The paragraphs shown, as given. */
function show(ps: Paragraph[]) {
  root.value?.replaceChildren(...(ps.length ? ps : [{ style: 'plain' as Style, text: '' }]).map(block));
}

/**
 * Kept a paragraph a block of plain words: what the browser made otherwise (words outside a block, a block in a
 * block, a format's markup, a merged paragraph's styles) made so again, the caret where it was.
 */
function tidy() {
  const r = root.value;
  if (!r) return;
  const messy = [...r.childNodes].some((n) => n.nodeName !== 'DIV' || !(n as HTMLElement).classList.contains('page-text-p')
    || !n.childNodes.length
    || [...n.childNodes].some((c) => c.nodeType !== Node.TEXT_NODE && c.nodeName !== 'BR')
    || (n.childNodes.length > 1 && [...n.childNodes].some((c) => c.nodeName === 'BR')));
  if (!messy) return;
  const caret = caretOf();
  const ps: Paragraph[] = [];
  for (const n of [...r.childNodes]) {
    const el = n as HTMLElement;
    const own = n.nodeName === 'DIV' && el.classList.contains('page-text-p');
    // A block within a block (as a browser splits one): a paragraph of its own.
    const parts = own ? [...el.querySelectorAll('div')] : [];
    if (!own && !textOf(n) && n.nodeName !== 'DIV') continue;
    const style = ((own ? el.dataset.style : ps.at(-1)?.style) || 'plain') as Style;
    if (parts.length) {
      for (const part of parts) part.remove();
      ps.push({ style, text: textOf(el) }, ...parts.map((x) => ({ style, text: textOf(x) })));
    } else ps.push({ style, text: textOf(n) });
  }
  show(ps);
  if (caret) place(caret.p, caret.at);
}

function onInput(e: Event) {
  // Words being composed (an input method): taken once they are.
  if ((e as InputEvent).isComposing) return;
  tidy();
  emit('type', read());
  said();
}

/** The paragraphs the selection is in, with what replaces it said; the selection's words gone. */
function cut(): { p: number; at: number } | null {
  const sel = window.getSelection();
  if (!sel?.rangeCount) return null;
  const a = pointOf(sel.anchorNode!, sel.anchorOffset);
  const f = pointOf(sel.focusNode!, sel.focusOffset);
  if (!a || !f) return null;
  if (a.p === f.p && a.at === f.at) return a;
  const [s, e] = a.p < f.p || (a.p === f.p && a.at <= f.at) ? [a, f] : [f, a];
  const ps = read();
  const first = ps[s.p]!, last = ps[e.p]!;
  ps.splice(s.p, e.p - s.p + 1, { style: first.style, text: first.text.slice(0, s.at) + last.text.slice(e.at) });
  show(ps);
  return s;
}

/** Words put where the caret is, a line a paragraph: the first and last joined to what is around them. */
function put(words: string) {
  const at = cut();
  if (!at) return;
  const lines = words.replace(/\r\n?/g, '\n').split('\n');
  const ps = read();
  const here = ps[at.p]!;
  const before = here.text.slice(0, at.at), after = here.text.slice(at.at);
  const made: Paragraph[] = lines.map((l, i) => ({ style: i === 0 ? here.style : next(here.style), text: l }));
  made[0]!.text = before + made[0]!.text;
  const end = made.at(-1)!;
  const caret = { p: at.p + made.length - 1, at: end.text.length };
  end.text += after;
  ps.splice(at.p, 1, ...made);
  show(ps);
  place(caret.p, caret.at);
  emit('type', read());
  said();
}

/** The style of the paragraph after one, as Enter makes it: a list's goes on (a box unticked), a heading's or bold's is plain. */
const next = (s: Style): Style => (s === 'heading' || s === 'bold' ? 'plain' : s === 'checked' ? 'check' : s);

function onKey(e: KeyboardEvent) {
  if (e.isComposing) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    const at = caretOf();
    const ps = read();
    // Enter in an empty item of a list: the list ends there, the paragraph plain.
    if (!e.shiftKey && at && !ps[at.p]?.text && ps[at.p]?.style !== 'plain') {
      setStyle('plain');
      return;
    }
    put('\n');
    return;
  }
  // No formats within a paragraph: a notebook's paragraph has none.
  if ((e.metaKey || e.ctrlKey) && !e.altKey && ['b', 'i', 'u'].includes(e.key.toLowerCase())) e.preventDefault();
}

function onPaste(e: ClipboardEvent) {
  e.preventDefault();
  const words = e.clipboardData?.getData('text/plain') ?? '';
  if (words) put(words);
}
function onDrop(e: DragEvent) {
  e.preventDefault();
}

/** Where the selection last was in it: a style chosen in the bar (which takes the focus) is given there. */
let kept: { a: { p: number; at: number }; f: { p: number; at: number } } | null = null;

/** A style given to the paragraphs the selection is in (or was last), the focus back in the text. */
function setStyle(style: Style) {
  const sel = window.getSelection();
  if (!root.value) return;
  const inside = !!sel?.rangeCount && root.value.contains(sel.focusNode);
  const a = inside ? pointOf(sel!.anchorNode!, sel!.anchorOffset) : kept?.a;
  const f = inside ? pointOf(sel!.focusNode!, sel!.focusOffset) : kept?.f;
  if (!a || !f) return;
  if (!inside) {
    root.value.focus();
    place(f.p, f.at);
  }
  for (let p = Math.min(a.p, f.p); p <= Math.max(a.p, f.p); p++) {
    const el = blocks()[p];
    if (el) styleBlock(el, style);
  }
  emit('type', read());
  said();
}

/** The caret's paragraph's style, said. */
function said() {
  const at = caretOf();
  emit('caret', at ? read()[at.p]?.style ?? null : null);
}
function onSelection() {
  const sel = window.getSelection();
  if (!sel?.focusNode || !root.value?.contains(sel.focusNode)) return;
  const a = pointOf(sel.anchorNode!, sel.anchorOffset);
  const f = pointOf(sel.focusNode, sel.focusOffset);
  if (a && f) kept = { a, f };
  said();
}

watch(() => props.reset?.n, () => {
  if (!props.reset) return;
  const caret = caretOf();
  show(props.reset.paragraphs);
  if (caret) place(caret.p, caret.at);
});
watch(() => props.restyle?.n, () => {
  if (props.restyle) setStyle(props.restyle.style);
});

onMounted(() => {
  show(props.paragraphs);
  document.addEventListener('selectionchange', onSelection);
});
onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', onSelection);
  emit('caret', null);
});

/** The caret put at the text's end (a click on the page below its text), focused. */
function focusEnd() {
  root.value?.focus();
  const ps = read();
  void nextTick(() => place(ps.length - 1, ps.at(-1)?.text.length ?? 0));
}
defineExpose({ focusEnd });
</script>

<template>
  <div
    ref="root"
    class="page-text"
    contenteditable="true"
    spellcheck="true"
    role="textbox"
    aria-multiline="true"
    data-testid="device-page-text"
    :style="{ left: `${left}px`, top: `${top}px`, width: `${width}px`, fontFamily: family }"
    @input="onInput"
    @keydown="onKey"
    @paste="onPaste"
    @drop="onDrop"
    @compositionend="onInput"
    @focus="said"
  />
</template>

<style>
/* The text block, typed on: the tablet's sizes; a caret, and a faint edge to say where its words go. */
.page-text { position: absolute; min-height: 69.6px; padding-top: var(--sp-14); color: #1a1a1a; outline: 2px dashed rgb(0 0 0 / 0.12); outline-offset: 8px; white-space: pre-wrap; overflow-wrap: anywhere; cursor: text; user-select: text; -webkit-user-select: text; caret-color: currentColor; }
.page-text:focus { outline-color: color-mix(in srgb, var(--accent, #2563eb) 45%, transparent); }
.page-text-p { position: relative; margin: 0; min-height: 1lh; }
/* A list's mark, before its words, as the page draws it. */
.page-text-p[data-style='bullet']::before, .page-text-p[data-style='bullet2']::before { content: '•'; }
.page-text-p[data-style='check']::before { content: '☐'; }
.page-text-p[data-style='checked']::before { content: '☑'; }
.page-text-p[data-style='numbered'] { counter-increment: page-text-n; }
.page-text-p:not([data-style='numbered']) { counter-reset: page-text-n; }
.page-text-p[data-style='numbered']::before { content: counter(page-text-n) '.'; }
.page-text-p::before { position: absolute; left: var(--indent, 0); transform: translateX(calc(-100% - 10px)); }
</style>
