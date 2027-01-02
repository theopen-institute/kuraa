<script setup lang="ts">
// A PDF of the workspace, shown: fetched from the host, then drawn. Its fetch
// stopped if it is closed first; a failure said, with Try again. Once its text
// is read, the places in it offered (0202: FilePlaces), for features to mark.
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue';
import { COPIED_LINK } from '@kuraa-writer/format-kit';
import type { FileMenuItem, FilePlaces, FileSelection, FormatViewContext, PassageMark } from '@kuraa-writer/format-kit';
import { pageAt, type PdfMark, type PdfSelection, type PdfText } from '../pdfText.js';
import PdfView from './PdfView.vue';

/** What it says. */
const S = {
  loading: 'Loading…',
  failed: (why: string) => `The PDF could not be had from the host: ${why}`,
  again: 'Try again',
  copy: 'Copy',
  copyLink: 'Copy link to this page',
  /** What a link to a page shows, as it is pasted. */
  page: (name: string, page: string) => `${name}, page ${page}`,
};

/** RFC 3778, PDF's fragment identifiers: what a W3C FragmentSelector naming a page conforms to. */
const PDF_FRAGMENTS = 'http://tools.ietf.org/rfc/rfc3778';

const props = defineProps<{ ctx: FormatViewContext }>();

const view = useTemplateRef<InstanceType<typeof PdfView>>('view');
const blob = shallowRef<Blob | null>(null);
const failed = shallowRef<string | null>(null);
let stop: AbortController | null = null;

async function load() {
  stop?.abort();
  const mine = (stop = new AbortController());
  failed.value = null;
  blob.value = null;
  try {
    const b = await props.ctx.file({ signal: mine.signal });
    if (!mine.signal.aborted) blob.value = b;
  } catch (e) {
    if (!mine.signal.aborted) failed.value = e instanceof Error ? e.message : String(e);
  }
}

// What features mark, layer by layer (in the order first marked), and who listens.
const layers = shallowRef(new Map<string, PassageMark[]>());
/** A mark's id as drawn: its layer's, then its own (a layer, a feature's id, has no colon). */
const drawnId = (layer: string, id: string) => `${layer}:${id}`;
const marks = computed<PdfMark[]>(() => [...layers.value].flatMap(([layer, ms]) => ms.map((m) => ({ ...m, id: drawnId(layer, m.id) }))));
const selectionListeners = new Set<(s: FileSelection | null) => void>();
const clickListeners = new Set<(layer: string, id: string, rect: DOMRect) => void>();
const pointListeners = new Set<(offset: number) => void>();
const menuListeners = new Set<(at: { x: number; y: number }) => void>();
let selection: FileSelection | null = null;
let offered = false;

function ready(text: PdfText) {
  if (offered) return;
  offered = true;
  const places: FilePlaces = {
    text: text.text,
    fragment: (offset) => ({ conformsTo: PDF_FRAGMENTS, value: `page=${pageAt(text, offset)}` }),
    selection: () => selection,
    onSelection(fn) {
      selectionListeners.add(fn);
      return () => selectionListeners.delete(fn);
    },
    clearSelection: () => view.value?.clearSelection(),
    mark(layer, ms) {
      const next = new Map(layers.value);
      next.set(layer, ms);
      layers.value = next;
    },
    onMarkClick(fn) {
      clickListeners.add(fn);
      return () => clickListeners.delete(fn);
    },
    reveal: (offset) => view.value?.reveal(offset),
    revealFragment(value) {
      const page = Number(/(?:^|&)page=(\d+)/.exec(value)?.[1]);
      if (page > 0) return view.value?.goToPage(page);
    },
    markRect: (layer, id) => view.value?.markRect(drawnId(layer, id)) ?? null,
    pageLabel: (offset) => view.value?.pageLabel(offset) ?? null,
    // What of it is read aloud (0254), and a click on its text.
    speech: () => view.value?.speech() ?? Promise.reject(new Error('The PDF is not read yet.')),
    onPoint(fn) {
      pointListeners.add(fn);
      return () => pointListeners.delete(fn);
    },
    // Its right-click menu (0794): Copy, the system's own where it draws the menu, the page's otherwise.
    onMenu(fn) {
      menuListeners.add(fn);
      return () => menuListeners.delete(fn);
    },
    menuItems: (): FileMenuItem[] => [
      { label: S.copy, edit: 'copy', keys: 'Mod-c', disabled: !selection, testid: 'pdf-menu-copy', run: () => void document.execCommand('copy') },
      // Of a file of the workspace's, in its own tab, as it is now.
      ...(props.ctx.top && !props.ctx.version && menuPage ? [{ label: S.copyLink, testid: 'pdf-menu-copy-link', run: () => void copyLink(menuPage) }] : []),
    ],
  };
  props.ctx.offer(places);
}

function selected(s: PdfSelection | null) {
  selection = s;
  for (const fn of selectionListeners) fn(s);
}

/** The page last right-clicked; 0 for none. */
let menuPage = 0;
/** A link to a page on the clipboard (1167), for a document to be given: where it goes as the workspace has it (`COPIED_LINK`). */
async function copyLink(page: number) {
  const a = document.createElement('a');
  a.setAttribute(COPIED_LINK, `${encodeURI(props.ctx.path)}#page=${page}`);
  a.href = `#page=${page}`;
  a.textContent = S.page(props.ctx.name, view.value?.pageName(page) ?? String(page));
  const as = (type: string, text: string) => ({ [type]: new Blob([text], { type }) });
  await navigator.clipboard.write([new ClipboardItem({ ...as('text/html', a.outerHTML), ...as('text/plain', a.textContent) })]).catch(() => undefined);
}

/** A right-click on its pages, its selection said: the file's menu, where one listens (the browser's own otherwise). */
function menu(e: MouseEvent) {
  if (!menuListeners.size) return;
  e.preventDefault();
  menuPage = Number((e.target as Element | null)?.closest<HTMLElement>('.format-pdf-page')?.dataset.page) || 0;
  for (const fn of menuListeners) fn({ x: e.clientX, y: e.clientY });
}

function clicked(id: string, rect: DOMRect) {
  const at = id.indexOf(':');
  if (at < 0) return;
  for (const fn of clickListeners) fn(id.slice(0, at), id.slice(at + 1), rect);
}

onMounted(load);
onBeforeUnmount(() => {
  stop?.abort();
  selectionListeners.clear();
  clickListeners.clear();
  pointListeners.clear();
  menuListeners.clear();
});
</script>

<template>
  <div class="format-pdf-file" data-testid="pdf-file">
    <PdfView v-if="blob" ref="view" :blob="blob" :title="ctx.name" :places="!!ctx.offer" :marks="marks" :place="ctx.place" :layer="ctx.layer" :top="ctx.top" @ready="ready" @selection="selected" @mark="clicked" @point="(o) => pointListeners.forEach((fn) => fn(o))" @menu="menu" @place="(p) => ctx.keep?.(p)" />
    <div v-else-if="failed" class="format-pdf-file-failed" role="alert">
      <p>{{ S.failed(failed) }}</p>
      <button type="button" data-testid="pdf-file-again" @click="load">{{ S.again }}</button>
    </div>
    <p v-else class="muted format-pdf-file-loading">{{ S.loading }}</p>
  </div>
</template>
