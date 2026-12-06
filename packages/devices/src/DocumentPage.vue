<script setup lang="ts">
// A document of a device's library, in a tab of its own (0181, the Devices
// view): read from the device as it is shown, never before and never into the
// workspace. A PDF drawn by pdf.js (as a library item's is, 0185); a notebook's
// pages, its typed text in its styles and its handwriting drawn, with Copy
// (a copy) and Link (kept in step, 0191) above them: the device is the source,
// the workspace gets a copy or a link from here (0233); an EPUB, which Kuraa
// does not show, saved as a copy where asked. Its tab closed while it comes, the
// reading is stopped. A PDF linked to a library's says so above it (0251), how it
// stands; one that is the same file as a library's offers Link and Copy marks.
//
// Since 0252 (step 2), where the device can say how its pages are drawn: a
// notebook's pages drawn as the device draws them (PageInk.vue: its template, its
// typed text, every stroke where it is), and a PDF's pages with what is written and
// highlighted on them drawn over each. Else as before: a notebook as blocks, a PDF
// without its marks.
//
// Since step 3, where the person allows their pages to be written (Settings): a pen
// and an eraser over them (InkBar.vue), each edit shown at once and written to the
// device a moment later (inkEdits.ts); Undo (⌘Z) takes back the last. On a PDF
// (step 4), the highlighter: the words selected on a page highlighted there. On a
// notebook (0392), the text tool: each page's typed text typed on where it is
// (PageText.vue), written a moment after typing stops and read back (textEdits.ts).
import { computed, createApp, h, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/feature-kit/client';
import { PDF_LINKS_SERVICE, type PdfLinkMatch, type PdfLinkService, type PdfLinkView } from './contract.js';
import PdfView from '@kuraa-writer/format-pdf/PdfView.vue';
import InkBar from './InkBar.vue';
import PageInk from './PageInk.vue';
import PdfLinkMenu from './PdfLinkMenu.vue';
import { inkEdits } from './inkEdits.js';
import type { Paragraph, Style } from './notebookText.js';
import { textEdits, typable } from './textEdits.js';
import { S } from './strings.js';
import type { DeviceDocument, DevicePages, DeviceService } from './contract.js';
import { DEVICE_SERVICE } from './contract.js';

// Its feature's context, and its tab (what it shows, navigation's own).
const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

/** What the view gave it: the device, the document, and what they are called. */
interface Arg { device?: string; label?: string; id?: string; name?: string }
const arg = (props.tab.arg() ?? {}) as Arg;
const label = arg.label ?? 'device';

const devices: DeviceService | undefined = props.ctx.service<DeviceService>(DEVICE_SERVICE) ?? undefined;

// Its own service (0298): the same for every view of links in the page, so each hears what another does.
const pdfLinks: PdfLinkService | undefined = props.ctx.service<PdfLinkService>(PDF_LINKS_SERVICE) ?? undefined;

const doc = shallowRef<DeviceDocument | null>(null);
/** Its pages as the device draws them (0252), where it can say. */
const drawn = shallowRef<DevicePages | null>(null);
const failed = ref<string | null>(null);
let stop: AbortController | null = null;
const root = useTemplateRef<HTMLElement>('root');

/** Drawing and erasing on its pages (0252, step 3), where they may be written. */
const ink = inkEdits({
  drawn,
  write: (edits) => devices!.edit(arg.device!, arg.id!, edits),
  reread: async () => {
    const p = await devices!.pages(arg.device!, arg.id!);
    if (p) drawn.value = p;
  },
});
const editable = computed(() => !!drawn.value?.editable);

/** A notebook's typed text typed on (0392), where its pages may be written. */
const text = textEdits({
  drawn,
  write: (edits) => devices!.edit(arg.device!, arg.id!, edits),
  read: () => devices!.pages(arg.device!, arg.id!),
});
/** Where the caret is, and its paragraph's style; a style asked for in the bar, for that page. */
const caret = ref<{ page: string; style: Style } | null>(null);
const restyle = ref<{ page: string; style: Style; n: number } | null>(null);
function askStyle(style: Style) {
  if (caret.value) restyle.value = { page: caret.value.page, style, n: (restyle.value?.n ?? 0) + 1 };
}
const typing = computed(() => editable.value && ink.tool.mode === 'text');
/** A page's typed text, as its editor is given it, where it may be typed on now. */
const typingOf = (page: DevicePages['pages'][number]) => (typing.value && typable(page) ? {
  open: () => text.open(page.id),
  reset: text.resets[page.id] ?? null,
  restyle: restyle.value?.page === page.id ? restyle.value : null,
} : null);
// The text tool put down: what is typed written now.
watch(() => ink.tool.mode, (now, was) => {
  if (was === 'text' && now !== 'text') {
    text.stop();
    caret.value = null;
  }
});

/** When the library says the document last changed, as it said before the copy shown was read. */
let shownModified: string | null | undefined;
/** When the library says it last changed now; undefined where the library could not be read, null where it gives no time. */
async function modifiedNow(): Promise<string | null | undefined> {
  try {
    return (await devices!.library(arg.device!)).entries.find((e) => e.id === arg.id)?.modified;
  } catch {
    return undefined;
  }
}

async function read() {
  if (!devices?.open || !arg.device || !arg.id) return void (failed.value = S.none);
  failed.value = null;
  stop = new AbortController();
  const signal = stop.signal;
  try {
    shownModified = await modifiedNow();
    // Its pages as drawn, where the device can say; a notebook needs nothing more, a PDF its file too.
    const p = await devices.pages(arg.device, arg.id, { signal }).catch(() => null);
    if (signal.aborted) return;
    const d = p?.format === 'notebook' ? null : await devices.open(arg.device, arg.id, { signal });
    if (signal.aborted) return;
    drawn.value = p;
    doc.value = d ?? { name: p!.name, format: 'notebook', pages: [], linked: p!.linked };
  } catch (e) {
    if (!signal.aborted) failed.value = e instanceof Error ? e.message : String(e);
  }
}

/**
 * A notebook as it is now, as it changes on the device: looked at once the device has synced (the host says so), every
 * minute while it is in view (that news is not sure to come), and on coming back to it. Read again only where the
 * library says it changed (else looking costs the list, never the pages); the copy shown stays until the new one comes.
 */
let looking = false;
async function lookAgain() {
  // A notebook, or what is drawn on a PDF's pages, changes on the device; a PDF's file itself does not.
  // Not while edits made here are on their way: what is shown is ahead of the device.
  if (looking || stop?.signal.aborted || !devices?.open || !devices.library || ink.busy() || text.busy()) return;
  if (doc.value?.format !== 'notebook' && !(drawn.value && doc.value?.format === 'pdf')) return;
  looking = true;
  try {
    const now = await modifiedNow();
    // Where the library gives no time, it cannot say whether it changed: read again.
    if (now != null && now === shownModified) return;
    const signal = stop!.signal;
    if (drawn.value) {
      // A read begun before words typed here were written is behind them: not taken.
      const epoch = text.epoch();
      const p = await devices.pages(arg.device!, arg.id!, { signal });
      if (signal.aborted || !p || ink.busy() || text.busy() || epoch !== text.epoch()) return;
      shownModified = now;
      text.adopt(p);
      drawn.value = p;
      return;
    }
    const d = await devices.open(arg.device!, arg.id!, { signal });
    if (signal.aborted) return;
    shownModified = now;
    doc.value = d;
  } catch {
    // The copy shown stays; the next look tries again.
  } finally {
    looking = false;
  }
}
const LOOK_EVERY_MS = 60_000;
const inView = () => document.visibilityState === 'visible';
const timer = setInterval(() => {
  if (inView()) void lookAgain();
}, LOOK_EVERY_MS);
const onVisible = () => {
  if (inView()) void lookAgain();
};
const stops = [devices?.onMarks(() => void lookAgain()), devices?.onChange(() => void lookAgain())];
document.addEventListener('visibilitychange', onVisible);

/** ⌘Z (Ctrl+Z): the last edit taken back, while this document is the one in view and nothing typed is focused. */
function onKey(e: KeyboardEvent) {
  if (!editable.value || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
  const t = e.target as HTMLElement | null;
  if (t?.closest('input, textarea, select, [contenteditable="true"]') || !root.value?.offsetParent) return;
  e.preventDefault();
  ink.undo();
}
window.addEventListener('keydown', onKey);

onMounted(read);

// ── A PDF linked to a library's (0251), or the same file as one

const pdfLink = shallowRef<PdfLinkView | null>(null);
const match = shallowRef<PdfLinkMatch | null>(null);
const linkAct = ref<'link' | 'copy' | 'unlink' | null>(null);
const linkSaid = ref<string | null>(null);
const linkFailed = ref<string | null>(null);
async function loadLink() {
  if (!pdfLinks || !arg.device || !arg.id) return;
  try {
    pdfLink.value = (await pdfLinks.list()).find((l) => l.device.id === arg.device && l.document === arg.id) ?? null;
    // Not linked: whether it is a library's file (read once: the PDF on a device does not change).
    if (!pdfLink.value && !match.value) match.value = await pdfLinks.match(arg.device, arg.id);
  } catch {
    // Said nothing: the PDF is shown as it was.
  }
}
async function act(what: 'link' | 'copy' | 'unlink') {
  if (!pdfLinks || !arg.device || !arg.id || linkAct.value) return;
  linkAct.value = what;
  linkSaid.value = null;
  linkFailed.value = null;
  try {
    if (what === 'unlink' && pdfLink.value) {
      await pdfLinks.unlink(pdfLink.value.id);
      pdfLink.value = null;
    } else if (match.value) {
      const m = match.value;
      const target = { device: arg.device, document: arg.id, source: m.source, library: m.library, item: m.item, file: m.file };
      if (what === 'link') pdfLink.value = await pdfLinks.link(target);
      else linkSaid.value = S.pdfLink.copied((await pdfLinks.copy(target)).written, sourceLabel());
    }
    await loadLink();
  } catch (e) {
    linkFailed.value = e instanceof Error ? e.message : String(e);
  } finally {
    linkAct.value = null;
  }
}
const sourceLabel = () => pdfLink.value?.source.label ?? match.value?.sourceLabel ?? '';
const stopLink = [pdfLinks?.onChange(() => void loadLink()), devices?.onMarks(() => void setTimeout(() => void loadLink(), 5_000))];
const linkTimer = setInterval(() => {
  if (inView() && pdfLink.value) void loadLink();
}, 30_000);
onMounted(loadLink);
onBeforeUnmount(() => {
  clearInterval(linkTimer);
  for (const s of stopLink) s?.();
});

onBeforeUnmount(() => {
  stop?.abort();
  clearInterval(timer);
  document.removeEventListener('visibilitychange', onVisible);
  window.removeEventListener('keydown', onKey);
  // Edits still waiting are written as it closes.
  ink.stop();
  text.stop();
  for (const s of stops) s?.();
});

const pdf = computed(() => (doc.value?.format === 'pdf' ? doc.value.blob : null));

function saveCopy() {
  const d = doc.value;
  if (!d || d.format === 'notebook') return;
  // Saved where the person says (0369).
  void props.ctx.platform('save')?.save({ name: `${d.name}.${d.format}`, data: d.blob });
}

/** A notebook brought in (a copy) or linked, at the workspace's top level: what was made, or why it could not be. */
const bringing = ref<'take' | 'link' | null>(null);
const brought = ref<string | null>(null);
const bringFailed = ref<string | null>(null);
const linked = computed(() => (drawn.value ? drawn.value.linked : doc.value?.format === 'notebook' ? doc.value.linked ?? null : null));
async function bringIn(link: boolean) {
  if (!devices || !arg.device || !arg.id || bringing.value) return;
  bringing.value = link ? 'link' : 'take';
  bringFailed.value = null;
  try {
    const { path } = link ? await devices.link(arg.device, arg.id, '') : await devices.take(arg.device, arg.id, '');
    brought.value = path;
    if (link && doc.value?.format === 'notebook') doc.value = { ...doc.value, linked: path };
    if (link && drawn.value) drawn.value = { ...drawn.value, linked: path };
  } catch (e) {
    bringFailed.value = e instanceof Error ? e.message : String(e);
  } finally {
    bringing.value = null;
  }
}

/** Each PDF page's size in points, from 1, as its layer was put over it. */
const pdfSizes = new Map<number, { width: number; height: number }>();

type Rect = { x: number; y: number; w: number; h: number };
/** Rectangles on one line made one, as the tablet keeps a highlight: a rectangle a line. */
function byLine(rects: Rect[]): Rect[] {
  const out: Rect[] = [];
  for (const r of [...rects].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = out.find((o) => Math.abs(o.y + o.h / 2 - (r.y + r.h / 2)) < Math.min(o.h, r.h) / 2);
    if (!line) {
      out.push({ ...r });
      continue;
    }
    const right = Math.max(line.x + line.w, r.x + r.w), bottom = Math.max(line.y + line.h, r.y + r.h);
    line.x = Math.min(line.x, r.x);
    line.y = Math.min(line.y, r.y);
    line.w = right - line.x;
    line.h = bottom - line.y;
  }
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return out.map((r) => ({ x: r1(r.x), y: r1(r.y), w: r1(r.w), h: r1(r.h) }));
}

/** The highlighter let go: the words selected on each PDF page highlighted there, in its colour; the selection gone. */
function highlightSelection() {
  // Once the selection has settled (as the PDF view reads it).
  setTimeout(() => {
    const d = drawn.value;
    if (ink.tool.mode !== 'highlighter' || !editable.value || d?.format !== 'pdf' || !root.value) return;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const k = d.dpi / 72;
    for (const slot of root.value.querySelectorAll<HTMLElement>('.format-pdf-page')) {
      const text = slot.querySelector<HTMLElement>('.textLayer');
      const n = Number(slot.dataset.page);
      const size = pdfSizes.get(n);
      const page = d.pages.find((x) => x.pdfPage === n - 1);
      if (!text || !size || !page || !range.intersectsNode(text)) continue;
      // This page's part of the selection.
      const mine = range.cloneRange();
      if (!text.contains(mine.startContainer)) mine.setStart(text, 0);
      if (!text.contains(mine.endContainer)) mine.setEnd(text, text.childNodes.length);
      const words = mine.toString().replace(/\s+/g, ' ').trim();
      if (!words) continue;
      const box = slot.getBoundingClientRect();
      const W = size.width * k, H = size.height * k;
      const rects = byLine([...mine.getClientRects()].filter((c) => c.width > 0.5 && c.height > 0.5).map((c) => ({
        x: ((c.left - box.left) / box.width - 0.5) * W, y: ((c.top - box.top) / box.height) * H,
        w: (c.width / box.width) * W, h: (c.height / box.height) * H,
      })));
      if (rects.length) ink.highlight(page.id, words, rects, ink.tool.marker);
    }
    sel.removeAllRanges();
  });
}

const marked = (x: DevicePages['pages'][number]) => !!(x.strokes.length || x.groups.length || x.highlights.length || x.text);
/**
 * What is put over a PDF's pages: made again only when what decides it changes (pages that may be drawn on: every
 * page; else those with marks); each page's layer follows its page as it changes (drawn, erased, read again).
 */
const overlayKey = computed(() => {
  const p = drawn.value;
  if (!p || p.format !== 'pdf') return null;
  return `${p.dpi}:${p.editable ? 'all' : p.pages.filter(marked).map((x) => x.id).join(',')}`;
});
/** A PDF's page, from 1, as the device draws what is on it: its strokes, highlights and typed text; drawn on, where it may be. */
const overlay = computed(() => {
  if (!overlayKey.value) return undefined;
  return (n: number, el: HTMLElement, size: { width: number; height: number }) => {
    const pageOf = () => drawn.value?.pages.find((x) => x.pdfPage === n - 1);
    const first = pageOf();
    if (!first || (!drawn.value!.editable && !marked(first))) return;
    const k = drawn.value!.dpi / 72;
    pdfSizes.set(n, size);
    const app = createApp({
      render: () => {
        const page = pageOf();
        return page ? h(PageInk, {
          page, width: size.width * k, height: size.height * k, over: true,
          tool: editable.value ? ink.tool : null,
          onDraw: (pts: number[]) => ink.draw(page.id, pts),
          onErase: (id: string, pts: number[]) => ink.erase(page.id, id, pts),
        }) : null;
      },
    });
    app.mount(el);
    return () => app.unmount();
  };
});
/** A PDF's pages added on the device, which the PDF has not got. */
const added = computed(() => (drawn.value?.format === 'pdf' ? drawn.value.pages.filter((x) => x.pdfPage === null).length : 0));
/** A notebook's page's size, in its units: its own, else a reMarkable's. */
const sizeOf = (p: DevicePages['pages'][number]) => p.size ?? { width: 1404, height: 1872 };

/** A drawing, as an image of its own (an SVG of the component's making, shown as an image: nothing in it runs). */
const imageOf = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
</script>

<template>
  <div ref="root" class="device-doc" data-testid="device-document" @pointerup="highlightSelection">
    <!-- The tools, and at their end how it stands with a library's PDF it is the same file as (0251), in a ⋯ menu. -->
    <InkBar v-if="pdf && editable" :win="ctx.window" highlights :tool="ink.tool" :undoable="ink.undoable.value" :writing="ink.writing.value" :failed="ink.failed.value" :label="label" @undo="ink.undo()" @set="(c) => Object.assign(ink.tool, c)">
      <PdfLinkMenu v-if="pdfLink || match" :win="ctx.window" :link="pdfLink" :match="match" :label="label" :busy="linkAct" @act="act" />
    </InkBar>
    <div v-else-if="pdf && (drawn || pdfLink || match)" class="ink-bar device-pdf-bar">
      <span v-if="drawn" class="muted" data-testid="ink-off">{{ S.ink.off(label) }}</span>
      <PdfLinkMenu v-if="pdfLink || match" :win="ctx.window" :link="pdfLink" :match="match" :label="label" :busy="linkAct" @act="act" />
    </div>
    <p v-if="pdf && (linkSaid || linkFailed)" class="device-pdf-link-said" :class="{ 'device-doc-warn': !!linkFailed }" :role="linkFailed ? 'alert' : undefined" data-testid="device-pdf-link-said">{{ linkFailed ?? linkSaid }}</p>
    <p v-if="pdf && added" class="device-doc-added muted" data-testid="device-added-pages">{{ S.addedPages(added, label) }}</p>
    <PdfView v-if="pdf" :blob="pdf" :title="doc!.name" :overlay="overlay" :overlay-active="editable && (ink.tool.mode === 'pen' || ink.tool.mode === 'eraser')" />
    <div v-else-if="doc?.format === 'epub'" class="device-doc-coming">
      <p class="device-doc-title">{{ doc.name }}</p>
      <p class="muted" data-testid="device-epub">{{ S.epub }}</p>
      <button type="button" data-testid="device-save-copy" @click="saveCopy">{{ S.saveCopy }}</button>
    </div>
    <div v-else-if="doc?.format === 'notebook'" class="device-notebook" data-testid="device-notebook">
      <div class="device-notebook-top">
      <header class="device-notebook-head">
        <span class="device-doc-title">{{ doc.name }}</span>
        <span class="muted device-notebook-where">{{ S.notInWorkspace(label) }}</span>
        <span class="device-notebook-actions">
          <button type="button" :disabled="!!bringing" :title="S.bringInTitle" data-testid="device-bring-in" @click="bringIn(false)">{{ bringing === 'take' ? S.bringing : S.bringIn }}</button>
          <button v-if="linked" type="button" class="device-linked" :title="S.linkedTitle(linked)" data-testid="device-linked" @click="tab.navigation.open(linked)">{{ S.linked }}</button>
          <button v-else type="button" :disabled="!!bringing" :title="S.linkTitle(label)" data-testid="device-link" @click="bringIn(true)">{{ bringing === 'link' ? S.linking : S.link }}</button>
        </span>
      </header>
      <InkBar
        v-if="drawn && editable"
        :win="ctx.window"
        typing
        :paragraph="caret?.style ?? null"
        :tool="ink.tool"
        :undoable="ink.undoable.value"
        :writing="ink.writing.value || text.writing.value"
        :failed="ink.failed.value ?? text.failed.value"
        :label="label"
        @undo="ink.undo()"
        @set="(c) => Object.assign(ink.tool, c)"
        @restyle="askStyle"
      />
      </div>
      <p v-if="brought" class="device-notebook-said" data-testid="device-brought">
        {{ S.broughtIn(brought) }}
        <button type="button" class="device-open-brought" data-testid="device-open-brought" @click="tab.navigation.open(brought)">{{ S.open }}</button>
      </p>
      <p v-if="bringFailed" class="device-notebook-said device-doc-warn" role="alert">{{ bringFailed }}</p>
      <p v-if="drawn && !editable" class="device-notebook-said muted" data-testid="ink-off">{{ S.ink.off(label) }}</p>
      <template v-if="drawn">
        <section v-for="(p, i) in drawn.pages" :key="p.id" class="device-drawn-page" :data-testid="`device-notebook-page:${i + 1}`">
          <p class="device-notebook-n muted">{{ S.page(i + 1) }}</p>
          <p v-if="typing && !typable(p)" class="device-notebook-said muted" data-testid="device-text-fixed">{{ S.ink.textFixed(label) }}</p>
          <PageInk
            :page="p"
            :width="sizeOf(p).width"
            :height="sizeOf(p).height"
            :tool="editable ? ink.tool : null"
            :typing="typingOf(p)"
            @draw="(pts: number[]) => ink.draw(p.id, pts)"
            @erase="(id: string, pts: number[]) => ink.erase(p.id, id, pts)"
            @type="(ps: Paragraph[]) => text.type(p.id, ps)"
            @caret="(st: Style | null) => { if (st) caret = { page: p.id, style: st }; else if (caret?.page === p.id) caret = null; }"
          />
        </section>
      </template>
      <section v-for="(blocks, i) in drawn ? [] : doc.pages" :key="i" class="device-notebook-page" :data-testid="`device-notebook-page:${i + 1}`">
        <p class="device-notebook-n muted">{{ S.page(i + 1) }}</p>
        <p v-if="!blocks.some((b) => b.kind === 'drawing' || b.text.trim())" class="muted">{{ S.blankPage }}</p>
        <template v-for="(b, j) in blocks" :key="j">
          <img v-if="b.kind === 'drawing'" class="device-notebook-drawing" :src="imageOf(b.svg)" :alt="S.handwriting" :title="S.handwriting" :style="{ width: `${b.share}%` }">
          <h2 v-else-if="b.style === 'heading' && b.text.trim()" class="device-notebook-heading">{{ b.text }}</h2>
          <p v-else-if="b.text.trim()" class="device-notebook-text" :class="`style-${b.style}`" :data-number="b.number">
            <strong v-if="b.style === 'bold'">{{ b.text }}</strong>
            <template v-else>{{ b.text }}</template>
          </p>
        </template>
      </section>
    </div>
    <div v-else class="device-doc-coming">
      <p class="device-doc-title">{{ arg.name }}</p>
      <template v-if="failed">
        <p class="device-doc-warn" role="alert">{{ S.readFailed(failed) }}</p>
        <button type="button" data-testid="device-retry" @click="read">{{ S.tryAgain }}</button>
      </template>
      <p v-else class="muted" data-testid="device-reading">{{ S.reading(label) }}</p>
    </div>
  </div>
</template>

<style>
.device-doc { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.device-pdf-link-said { margin: 0; padding: var(--sp-4) var(--sp-16); font-size: var(--fs-12); }
.device-doc > .format-pdf-view { flex: 1; }
.device-doc-coming { margin: auto; width: min(420px, 100% - 32px); text-align: center; }
.device-doc-coming p { margin: 0 0 8px; overflow-wrap: anywhere; }
.device-doc-title { font-weight: 600; }
.device-doc-warn { color: var(--warn, #b45309); }
.device-notebook { flex: 1; min-height: 0; overflow: auto; background: var(--panel); padding: 0 var(--sp-16) var(--sp-24); }
/* The header and the ink bar stick together, above the pages (PageInk is positioned, so it would
   otherwise paint over them), at whatever height the page's scale gives them. */
.device-notebook-top { position: sticky; top: 0; z-index: 2; margin: 0 calc(-1 * var(--sp-16)) var(--sp-16); background: var(--bg); }
.device-notebook-head { display: flex; gap: var(--sp-12); align-items: baseline; padding: var(--sp-6) var(--sp-16); border-bottom: 1px solid var(--border); font-size: var(--fs-12); }
.device-notebook-where { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.device-notebook-actions { display: flex; gap: var(--sp-6); flex: none; }
.device-notebook-actions button { font-size: var(--fs-12); }
.device-linked { color: var(--accent); }
.device-notebook-said { max-width: 680px; margin: 0 auto 12px; font-size: var(--fs-12); }
.device-open-brought { border: 0; background: none; padding: 0; margin-left: 4px; color: var(--accent); font: inherit; cursor: pointer; }
.device-notebook-page { max-width: 680px; margin: 0 auto 16px; padding: var(--sp-24) var(--sp-32) var(--sp-32); background: #fff; color: #1a1a1a; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.device-notebook-n { margin: 0 0 12px; font-size: var(--fs-11); }
.device-notebook-heading { font-size: var(--fs-20); margin: 0 0 10px; }
.device-notebook-text { margin: 0 0 6px; line-height: 1.5; }
.device-notebook-text.style-bullet, .device-notebook-text.style-bullet2, .device-notebook-text.style-check, .device-notebook-text.style-checked, .device-notebook-text.style-numbered { margin: 0 0 2px; padding-left: var(--sp-22); position: relative; }
.device-notebook-text.style-bullet2 { margin-left: 22px; }
.device-notebook-text.style-bullet::before, .device-notebook-text.style-bullet2::before { content: '•'; position: absolute; left: 6px; }
.device-notebook-text.style-check::before { content: '☐'; position: absolute; left: 2px; }
.device-notebook-text.style-checked::before { content: '☑'; position: absolute; left: 2px; }
.device-notebook-text.style-numbered::before { content: attr(data-number) '.'; position: absolute; left: 0; }
.device-drawn-page { max-width: 680px; margin: 0 auto 16px; }
.device-drawn-page .page-ink { box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.device-doc-added { margin: 0; padding: var(--sp-6) var(--sp-12); font-size: var(--fs-12); border-bottom: 1px solid var(--border); background: var(--bg); }
.device-notebook-drawing { display: block; max-width: 100%; height: auto; margin: 6px 0 10px; }
</style>
