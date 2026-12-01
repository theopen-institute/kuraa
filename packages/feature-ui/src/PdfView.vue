<script setup lang="ts">
// A PDF shown, by pdf.js, Mozilla's renderer: the same in every engine and in
// the desktop app, nothing of the browser's own viewer. Shared by components
// (@kuraa/feature-ui/PdfView.vue): a reference library item's file (0178, 0185),
// a document of a device's library (0181), a PDF of the workspace (0197: the PDF
// format's view module). Read in pdf.js's worker (which evaluates nothing; its
// forms off). Its pages drawn as they come into view, each with its text
// over it, to select and copy. Zoom: out, in, and to the width.
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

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

const props = defineProps<{ blob: Blob; title: string }>();

const box = useTemplateRef<HTMLElement>('box');
const pages = ref(0);
const zoom = ref<number | null>(null); // null: to the width
const failed = ref<string | null>(null);
let pdf: PDFDocumentProxy | null = null;
let task: PDFDocumentLoadingTask | null = null;
let observer: IntersectionObserver | null = null;
let drawn = new Set<number>();
let gone = false;

/** The scale a page is drawn at: the zoom chosen, else as wide as the view. */
async function scaleOf(n: number): Promise<number> {
  if (zoom.value) return zoom.value;
  const page = await pdf!.getPage(n);
  const width = (box.value?.clientWidth ?? 800) - 32;
  return Math.max(0.25, width / page.getViewport({ scale: 1 }).width);
}

/** The pages' places, each as tall as it will be, drawn once seen. */
async function lay() {
  if (!pdf || !box.value) return;
  drawn = new Set();
  observer?.disconnect();
  box.value.replaceChildren();
  observer = new IntersectionObserver((seen) => {
    for (const e of seen) if (e.isIntersecting) void draw(Number((e.target as HTMLElement).dataset.page));
  }, { root: box.value, rootMargin: '600px 0px' });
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
  }
}

async function draw(n: number) {
  if (!pdf || drawn.has(n) || !box.value) return;
  drawn.add(n);
  const slot = box.value.querySelector<HTMLElement>(`[data-page="${n}"]`);
  if (!slot) return;
  const page = await pdf.getPage(n);
  const scale = await scaleOf(n);
  const vp = page.getViewport({ scale });
  const ratio = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width * ratio);
  canvas.height = Math.floor(vp.height * ratio);
  canvas.style.width = `${Math.floor(vp.width)}px`;
  canvas.style.height = `${Math.floor(vp.height)}px`;
  const text = document.createElement('div');
  text.className = 'textLayer';
  text.style.setProperty('--total-scale-factor', String(scale));
  slot.replaceChildren(canvas, text);
  try {
    await page.render({ canvas, viewport: page.getViewport({ scale: scale * ratio }) }).promise;
    await new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: vp }).render();
  } catch (e) {
    if (!gone) console.error('[kuraa] a page of a PDF could not be drawn', e);
  }
}

onMounted(async () => {
  try {
    task = getDocument({ data: new Uint8Array(await props.blob.arrayBuffer()), enableXfa: false });
    pdf = await task.promise;
    if (gone) return void task.destroy();
    pages.value = pdf.numPages;
    await lay();
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});
watch(zoom, () => void lay());
onBeforeUnmount(() => {
  gone = true;
  observer?.disconnect();
  void task?.destroy();
});

const step = (by: number) => {
  const now = zoom.value ?? 1;
  zoom.value = Math.min(4, Math.max(0.25, Math.round((now + by) * 100) / 100));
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
    <div ref="box" class="pdf-pages" />
  </div>
</template>

<style>
.pdf-view { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--sunken, #e9e7e3); }
.pdf-bar { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-bottom: 1px solid var(--border); background: var(--bg); font-size: 12px; }
.pdf-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.pdf-bar button { font-size: 12px; padding: 2px 8px; }
.pdf-failed { margin: 0; padding: 8px 12px; color: var(--warn, #b45309); font-size: 12px; }
.pdf-pages { flex: 1; min-height: 0; overflow: auto; padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.pdf-page { position: relative; flex: none; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
.pdf-page canvas { display: block; }
/* pdf.js's text layer, as its own viewer has it: the text over each page, clear, to select and copy. */
.pdf-page .textLayer { color-scheme: only light; position: absolute; text-align: initial; inset: 0; overflow: clip; opacity: 1; line-height: 1; letter-spacing: normal; word-spacing: normal; text-size-adjust: none; forced-color-adjust: none; transform-origin: 0 0; caret-color: CanvasText; z-index: 0; --min-font-size: 1; --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size)); --min-font-size-inv: calc(1 / var(--min-font-size)); }
.pdf-page .textLayer :is(span, br) { color: transparent; position: absolute; white-space: pre; cursor: text; transform-origin: 0% 0%; user-select: text; }
.pdf-page .textLayer > :not(.markedContent), .pdf-page .textLayer .markedContent span:not(.markedContent) { z-index: 1; --font-height: 0; font-size: calc(var(--text-scale-factor) * var(--font-height)); --scale-x: 1; --rotate: 0deg; transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv)); }
.pdf-page .textLayer .markedContent { display: contents; }
.pdf-page .textLayer ::selection { background: rgb(0 100 255 / 0.25); }
</style>
