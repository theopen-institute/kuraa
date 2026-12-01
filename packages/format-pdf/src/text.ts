// A PDF's text as places in it are counted (0202), read for the host (0212: search finds words in it): its pages'
// text items, as pdf.js gives them, joined by pdfTextOf, the same function its view counts places with, so that an
// offset found in this text is one the view brings into view. Read with pdf.js's build for Node, given the bytes
// alone: no fonts fetched, no scripts run, no forms, no WebAssembly. Loaded only once a PDF's text is asked for
// (index.ts), which the client never does.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// pdf.js's worker, loaded here rather than by pdf.js (which, in Node, imports it by a path beside its own file: gone
// once the host is bundled into one, as the desktop app's is). pdf.js uses a worker it finds already loaded.
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { pdfTextOf, type PdfTextItem } from '@kuraa/feature-ui';
import type { ShownText } from '@kuraa/kernel';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;

const stopped = (signal?: AbortSignal) => {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('Stopped');
};

/** A PDF's text, and where each page's starts. Rejects where pdf.js cannot read it, or once `signal` is aborted. */
export async function pdfFileText(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownText> {
  stopped(o?.signal);
  const task = getDocument({
    // A copy, and a plain Uint8Array (pdf.js refuses a Node Buffer), which pdf.js may take over.
    data: new Uint8Array(bytes),
    useSystemFonts: false,
    disableFontFace: true,
    enableXfa: false,
    useWasm: false,
    useWorkerFetch: false,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  // Aborted: pdf.js stops reading (the task destroyed, what it is doing ends at its next step).
  const abort = () => void task.destroy();
  o?.signal?.addEventListener('abort', abort, { once: true });
  try {
    const doc = await task.promise;
    const pages: { items: PdfTextItem[] }[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      stopped(o?.signal);
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push({ items: content.items as PdfTextItem[] });
      page.cleanup();
    }
    stopped(o?.signal);
    const t = pdfTextOf(pages);
    return { text: t.text, pages: t.pages.map((p) => p.start) };
  } finally {
    o?.signal?.removeEventListener('abort', abort);
    await task.destroy();
  }
}
