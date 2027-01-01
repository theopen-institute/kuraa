<script setup lang="ts">
// A document of a device's library, in a tab of its own (0181, the Devices
// view): read from the device as it is shown, never before and never into the
// workspace. A PDF drawn by the page's view of PDFs (the core's `shown.view`, as a
// library item's is, 0185); a notebook's
// pages, its typed text in its styles and its handwriting drawn, with Copy
// (a copy) and Link (kept in step, 0191) above them, each into a folder chosen
// (0569): the device is the source, the workspace gets a copy or a link from
// here (0233), and nowhere else (Import… no longer, 0569); an EPUB drawn by its
// format's view (0460) where that is on, and saved as a copy where asked. Its tab closed while it comes, the
// reading is stopped. A PDF linked to a library's says so above it (0251), how it
// stands; one that is the same file as a library's offers Link and Copy marks.
//
// Since 0252 (step 2), where the device can say how its pages are drawn: a
// notebook's pages drawn as the device draws them (PageInk.vue: its template, its
// typed text, every stroke where it is), and a PDF's pages with what is written and
// highlighted on them drawn over each, in the layer `shown.view` 1.1 puts over each
// page (0426 H9). Else as before: a notebook as blocks, a PDF without its marks.
//
// Since step 3, where the person allows their pages to be written (Settings): a pen
// and an eraser over them (InkBar.vue), each edit shown at once and written to the
// device a moment later (inkEdits.ts); Undo (⌘Z) takes back the last. On a PDF
// (step 4), the highlighter: the words selected on a page highlighted there. On a
// notebook (0392), the text tool: each page's typed text typed on where it is
// (PageText.vue), written a moment after typing stops and read back (textEdits.ts).
import { computed, createApp, h, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type PageContext, type PageTabFrame } from '@kuraa-writer/page-kit';
import { useForHost } from '@kuraa-writer/feature-ui';
import { inAppFolder } from '@kuraa-writer/feature-kit/workspace';
import { SHOWN_VIEW, type ShownPageLayer } from '@kuraa-writer/editor/contract';
import { ITEM_PAGES, PDF_LINKS_SERVICE, type PdfLinkMatch, type PdfLinkService, type PdfLinkView } from './contract.js';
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
/** The workspace what is copied or linked here goes into (0429): the open one, whose panes the tab is in. */
const workspace = props.tab.navigation.workspaceName();
const label = arg.label ?? 'device';

const devices: DeviceService | undefined = props.ctx.service(DEVICE_SERVICE) ?? undefined;

// Its own service (0298): the same for every view of links in the page, so each hears what another does.
const pdfLinks: PdfLinkService | undefined = props.ctx.service(PDF_LINKS_SERVICE) ?? undefined;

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
    // What the library said, as looked at last: not asked again until the next look.
    modified.set({ at: shownModified });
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
 * The looks go through the page's cache of answers (feature-ui's useForHost, 0524): one at a time, polled only while
 * the page is shown, and asked again as it is shown again.
 */
const LOOK_EVERY_MS = 60_000;
/** It changes on the device: a notebook, or what is drawn on a PDF's pages (a PDF's file itself does not). */
const changing = computed(() => doc.value?.format === 'notebook' || (!!drawn.value && doc.value?.format === 'pdf'));
const modified = useForHost<{ at: string | null | undefined }>(['devices', 'modified', arg.device ?? null, arg.id ?? null], async () => ({ at: await modifiedNow() }), {
  enabled: () => !!devices?.open && !!devices.library && !!arg.device && !!arg.id && changing.value,
  pollMs: LOOK_EVERY_MS,
  freshMs: LOOK_EVERY_MS,
  whenShown: true,
});
watch(modified.answeredAt, () => {
  const m = modified.value.value;
  if (m && !modified.placeholder.value) void lookAgain(m.at);
});
let looking = false;
async function lookAgain(now: string | null | undefined) {
  // Not while edits made here are on their way: what is shown is ahead of the device.
  if (looking || stop?.signal.aborted || !devices?.open || !changing.value || ink.busy() || text.busy()) return;
  // Where the library gives no time (or could not be read), it cannot say whether it changed: read again.
  if (now != null && now === shownModified) return;
  looking = true;
  try {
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
const stops = [devices?.onMarks(() => void modified.load()), devices?.onChange(() => void modified.load())];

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

/**
 * Every PDF link, through the page's cache (one answer for the pages showing them, an item's too), looked at again every
 * half minute while this one is linked and in view; said nothing where it fails (the PDF shown as it was).
 */
const linksAsked = useForHost<PdfLinkView[]>(['devices', 'pdf-links'], () => pdfLinks!.list(), {
  enabled: !!pdfLinks && !!arg.device && !!arg.id,
  pollMs: (all) => (all?.some((l) => l.device.id === arg.device && l.document === arg.id) ? 30_000 : false),
});
const pdfLink = computed<PdfLinkView | null>(() => linksAsked.value.value?.find((l) => l.device.id === arg.device && l.document === arg.id) ?? null);
/** Not linked: whether it is a library's file (read once: the PDF on a device does not change). */
const matchAsked = useForHost<PdfLinkMatch | null>(['devices', 'pdf-match', arg.device ?? null, arg.id ?? null], () => pdfLinks!.match(arg.device!, arg.id!), {
  enabled: () => linksAsked.value.value !== undefined && !pdfLink.value,
  freshMs: Infinity,
});
const match = computed(() => matchAsked.value.value ?? null);
const loadLink = () => linksAsked.load();
const linkAct = ref<'link' | 'copy' | 'unlink' | null>(null);
const linkSaid = ref<string | null>(null);
const linkFailed = ref<string | null>(null);
async function act(what: 'link' | 'copy' | 'unlink') {
  if (!pdfLinks || !arg.device || !arg.id || linkAct.value) return;
  linkAct.value = what;
  linkSaid.value = null;
  linkFailed.value = null;
  try {
    if (what === 'unlink' && pdfLink.value) {
      await pdfLinks.unlink(pdfLink.value.id);
    } else if (match.value) {
      const m = match.value;
      const target = { device: arg.device, document: arg.id, source: m.source, library: m.library, item: m.item, file: m.file };
      if (what === 'link') await pdfLinks.link(target);
      else linkSaid.value = S.pdfLink.copied((await pdfLinks.copy(target)).written, sourceLabel());
    }
    await loadLink();
  } catch (e) {
    linkFailed.value = e instanceof Error ? e.message : String(e);
  } finally {
    linkAct.value = null;
  }
}
/** The page of the library's item it is a file of (1152), where the Library is in use to show it. */
const itemPages = () => props.ctx.contributions(ITEM_PAGES)[0]?.value;
function showItem(e: MouseEvent) {
  const item = pdfLink.value ? { id: pdfLink.value.item } : match.value && { id: match.value.item, title: match.value.title };
  if (item) itemPages()?.show(item, openIn(e));
}
const sourceLabel = () => pdfLink.value?.source.label ?? match.value?.sourceLabel ?? '';
// Looked at again when links change here, and a moment after a device says it synced (what it wrote has reached the
// library by then).
let marksTimer: ReturnType<typeof setTimeout> | undefined;
const stopLink = [
  pdfLinks?.onChange(() => void loadLink()),
  devices?.onMarks(() => {
    clearTimeout(marksTimer);
    marksTimer = setTimeout(() => void loadLink(), 5_000);
  }),
];
onBeforeUnmount(() => {
  clearTimeout(marksTimer);
  for (const s of stopLink) s?.();
});

onBeforeUnmount(() => {
  stop?.abort();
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

/** A notebook brought in (a copy) or linked, in a folder of the workspace chosen: what was made, or why it could not be. */
const bringing = ref<'take' | 'link' | null>(null);
const brought = ref<string | null>(null);
const bringFailed = ref<string | null>(null);
const linked = computed(() => (drawn.value ? drawn.value.linked : doc.value?.format === 'notebook' ? doc.value.linked ?? null : null));

/** The workspace's folders, by path, as Move to… has them (its files' folders, not Kuraa's own `.kuraa`). */
function folders(): string[] {
  const all = new Set<string>();
  const up = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  for (const f of props.tab.navigation.files()) for (let p = up(f.path); p && !all.has(p); p = up(p)) all.add(p);
  for (const f of props.tab.navigation.folders()) all.add(f.path);
  return [...all].filter((p) => p && !inAppFolder(p)).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }));
}

/**
 * Where it goes (0569): a folder chosen from a menu by the button, the top level (the workspace's name) first, as
 * Import… once took it into the folder it was opened on. A workspace with no folders asks nothing. Null: none chosen.
 */
async function where(at: HTMLElement): Promise<string | null> {
  const all = folders();
  if (!all.length) return '';
  return props.ctx.window.choose([{ label: workspace, value: '', testid: 'device-into:' }, ...all.map((f, i) => ({ label: f, value: f, testid: `device-into:${f}`, divided: i === 0 }))], { at });
}

async function bringIn(link: boolean, e: Event) {
  if (!devices || !arg.device || !arg.id || bringing.value) return;
  const folder = await where(e.currentTarget as HTMLElement);
  if (folder === null) return;
  bringing.value = link ? 'link' : 'take';
  bringFailed.value = null;
  try {
    const { path } = link ? await devices.link(arg.device, arg.id, folder) : await devices.take(arg.device, arg.id, folder);
    brought.value = path;
    if (link && doc.value?.format === 'notebook') doc.value = { ...doc.value, linked: path };
    if (link && drawn.value) drawn.value = { ...drawn.value, linked: path };
  } catch (e) {
    bringFailed.value = e instanceof Error ? e.message : String(e);
  } finally {
    bringing.value = null;
  }
}

/** The layer over each PDF page drawn now (0426 H9), by its number from 1. */
const layers = new Map<number, ShownPageLayer>();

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
    const k = d.dpi / 72;
    for (const [n, layer] of layers) {
      const page = d.pages.find((x) => x.pdfPage === n - 1);
      // This page's part of the selection, in points from its top left, as its view reads it.
      const mine = page ? layer.selection() : null;
      if (!page || !mine) continue;
      // In the tablet's units: `x` from the page's middle.
      const rects = byLine(mine.rects.map((r) => ({ x: (r.x - layer.size.width / 2) * k, y: r.y * k, w: r.w * k, h: r.h * k })));
      if (rects.length) ink.highlight(page.id, mine.text, rects, ink.tool.marker);
    }
    sel.removeAllRanges();
  });
}

const marked = (x: DevicePages['pages'][number]) => !!(x.strokes.length || x.groups.length || x.highlights.length || x.text);
/**
 * A PDF's page, from 1, in the layer the view puts over it (`shown.view` 1.1): what the device draws on it, its
 * strokes, highlights and typed text, drawn on where it may be. Drawn as the pages read from the device change (drawn,
 * erased, read again): only where it has marks, or may be drawn on.
 */
function layerOf(layer: ShownPageLayer) {
  layers.set(layer.page, layer);
  const pageOf = () => drawn.value?.pages.find((x) => x.pdfPage === layer.page - 1);
  const app = createApp({
    render: () => {
      const page = pageOf();
      const p = drawn.value;
      if (!page || !p || p.format !== 'pdf' || (!p.editable && !marked(page))) return null;
      const k = p.dpi / 72;
      return h(PageInk, {
        page, width: layer.size.width * k, height: layer.size.height * k, over: true,
        tool: editable.value ? ink.tool : null,
        onDraw: (pts: number[]) => ink.draw(page.id, pts),
        onErase: (id: string, pts: number[]) => ink.erase(page.id, id, pts),
      });
    },
  });
  app.mount(layer.element);
  return () => {
    if (layers.get(layer.page) === layer) layers.delete(layer.page);
    app.unmount();
  };
}

/** The page's views of files (`shown.view`): the PDF drawn into its box, the layer over each page, as it comes; or the EPUB (0460), while its format is on. */
const viewer = props.ctx.service(SHOWN_VIEW);
const EPUB = 'application/epub+zip';
const epub = computed(() => (doc.value?.format === 'epub' && viewer?.shows(doc.value.name, EPUB) ? doc.value.blob : null));
const viewBox = useTemplateRef<HTMLElement>('viewBox');
let unmountView: (() => void) | null = null;
watch([() => pdf.value ?? epub.value, viewBox], ([blob, box]) => {
  unmountView?.();
  unmountView = null;
  if (!blob || !box || !viewer) return;
  try {
    unmountView = pdf.value
      ? viewer.mount(box, { bytes: blob, name: doc.value?.name ?? 'document.pdf', mediaType: 'application/pdf' }, { layer: layerOf })
      : viewer.mount(box, { bytes: blob, name: doc.value!.name, mediaType: EPUB });
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}, { flush: 'post' });
onBeforeUnmount(() => unmountView?.());
/** A PDF's pages added on the device, which the PDF has not got. */
const added = computed(() => (drawn.value?.format === 'pdf' ? drawn.value.pages.filter((x) => x.pdfPage === null).length : 0));
/** A notebook's page's size, in its units: its own, else a reMarkable's. */
const sizeOf = (p: DevicePages['pages'][number]) => p.size ?? { width: 1404, height: 1872 };

/** A drawing, as an image of its own (an SVG of the component's making, shown as an image: nothing in it runs). */
const imageOf = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
</script>

<template>
  <div ref="root" class="devices-document" data-testid="device-document" @pointerup="highlightSelection">
    <!-- The tools, and at their end how it stands with a library's PDF it is the same file as (0251), in a ⋯ menu. -->
    <InkBar v-if="pdf && editable" :win="ctx.window" highlights :tool="ink.tool" :undoable="ink.undoable.value" :writing="ink.writing.value" :failed="ink.failed.value" :label="label" @undo="ink.undo()" @set="(c) => Object.assign(ink.tool, c)">
      <PdfLinkMenu v-if="pdfLink || match" :win="ctx.window" :link="pdfLink" :match="match" :label="label" :busy="linkAct" :page="!!itemPages()" @act="act" @item="showItem" />
    </InkBar>
    <div v-else-if="pdf && (drawn || pdfLink || match)" class="devices-ink-bar devices-pdf-bar">
      <span v-if="drawn" class="muted" data-testid="ink-off">{{ S.ink.off(label) }}</span>
      <PdfLinkMenu v-if="pdfLink || match" :win="ctx.window" :link="pdfLink" :match="match" :label="label" :busy="linkAct" :page="!!itemPages()" @act="act" @item="showItem" />
    </div>
    <p v-if="pdf && (linkSaid || linkFailed)" class="devices-document-link-said" :class="{ 'devices-document-warn': !!linkFailed }" :role="linkFailed ? 'alert' : undefined" data-testid="device-pdf-link-said">{{ linkFailed ?? linkSaid }}</p>
    <p v-if="pdf && added" class="devices-document-added muted" data-testid="device-added-pages">{{ S.addedPages(added, label) }}</p>
    <div v-if="epub" class="devices-epub-bar">
      <button type="button" data-testid="device-save-copy" @click="saveCopy">{{ S.saveCopy }}</button>
    </div>
    <div v-if="pdf || epub" ref="viewBox" class="devices-pdf" :data-testid="pdf ? 'device-pdf' : 'device-epub-shown'" />
    <div v-else-if="doc?.format === 'epub'" class="devices-document-coming">
      <p class="devices-document-title">{{ doc.name }}</p>
      <p class="muted" data-testid="device-epub">{{ S.epub }}</p>
      <button type="button" data-testid="device-save-copy" @click="saveCopy">{{ S.saveCopy }}</button>
    </div>
    <div v-else-if="doc?.format === 'notebook'" class="devices-notebook" data-testid="device-notebook">
      <div class="devices-notebook-top">
      <header class="devices-notebook-head">
        <span class="devices-document-title">{{ doc.name }}</span>
        <span class="muted devices-notebook-where">{{ S.notInWorkspace(label, workspace) }}</span>
        <span class="devices-notebook-actions">
          <button type="button" :disabled="!!bringing" :title="S.bringInTitle(workspace)" data-testid="device-bring-in" @click="bringIn(false, $event)">{{ bringing === 'take' ? S.bringing : S.bringIn(workspace) }}</button>
          <button v-if="linked" type="button" class="devices-linked" :title="S.linkedTitle(linked)" data-testid="device-linked" @click="tab.navigation.open(linked)">{{ S.linked }}</button>
          <button v-else type="button" :disabled="!!bringing" :title="S.linkTitle(label, workspace)" data-testid="device-link" @click="bringIn(true, $event)">{{ bringing === 'link' ? S.linking : S.link(workspace) }}</button>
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
      <p v-if="brought" class="devices-notebook-said" data-testid="device-brought">
        {{ S.broughtIn(brought) }}
        <button type="button" class="devices-open-brought" data-testid="device-open-brought" @click="tab.navigation.open(brought)">{{ S.open }}</button>
      </p>
      <p v-if="bringFailed" class="devices-notebook-said devices-document-warn" role="alert">{{ bringFailed }}</p>
      <p v-if="drawn && !editable" class="devices-notebook-said muted" data-testid="ink-off">{{ S.ink.off(label) }}</p>
      <template v-if="drawn">
        <section v-for="(p, i) in drawn.pages" :key="p.id" class="devices-drawn-page" :data-testid="`device-notebook-page:${i + 1}`">
          <p class="devices-notebook-n muted">{{ S.page(i + 1) }}</p>
          <p v-if="typing && !typable(p)" class="devices-notebook-said muted" data-testid="device-text-fixed">{{ S.ink.textFixed(label) }}</p>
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
      <section v-for="(blocks, i) in drawn ? [] : doc.pages" :key="i" class="devices-notebook-page" :data-testid="`device-notebook-page:${i + 1}`">
        <p class="devices-notebook-n muted">{{ S.page(i + 1) }}</p>
        <p v-if="!blocks.some((b) => b.kind === 'drawing' || b.text.trim())" class="muted">{{ S.blankPage }}</p>
        <template v-for="(b, j) in blocks" :key="j">
          <img v-if="b.kind === 'drawing'" class="devices-notebook-drawing" :src="imageOf(b.svg)" :alt="S.handwriting" :title="S.handwriting" :style="{ width: `${b.share}%` }">
          <h2 v-else-if="b.style === 'heading' && b.text.trim()" class="devices-notebook-heading">{{ b.text }}</h2>
          <p v-else-if="b.text.trim()" class="devices-notebook-text" :class="`devices-style-${b.style}`" :data-number="b.number">
            <strong v-if="b.style === 'bold'">{{ b.text }}</strong>
            <template v-else>{{ b.text }}</template>
          </p>
        </template>
      </section>
    </div>
    <div v-else class="devices-document-coming">
      <p class="devices-document-title">{{ arg.name }}</p>
      <template v-if="failed">
        <p class="devices-document-warn" role="alert">{{ S.readFailed(failed) }}</p>
        <button type="button" data-testid="device-retry" @click="read">{{ S.tryAgain }}</button>
      </template>
      <p v-else class="muted" data-testid="device-reading">{{ S.reading(label) }}</p>
    </div>
  </div>
</template>
