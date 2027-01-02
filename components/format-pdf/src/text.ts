// A PDF's text as places in it are counted (0202), read for the host (0213: search finds words in it): its pages'
// text items, as pdf.js gives them, joined by pdfTextOf, the same function its view counts places with, so that an
// offset found in this text is one the view brings into view. Read with pdf.js's build for Node, given the bytes
// alone: no fonts fetched, no scripts run, no forms, no WebAssembly. Loaded only once a PDF's text is asked for
// (index.ts), which the client never does.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// pdf.js's worker, loaded here rather than by pdf.js (which, in Node, imports it by a path beside its own file: gone
// once the host is bundled into one, as the desktop app's is). pdf.js uses a worker it finds already loaded.
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { pdfTextOf, type PdfTextItem } from './pdfText.js';
import type { ShownPage, ShownText } from '@kuraa-writer/format-kit';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { Encodings, Font, FontNames } from '@pdf-lib/standard-fonts';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;

const stopped = (signal?: AbortSignal) => {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('Stopped');
};

/**
 * Each page of a PDF read with pdf.js, as `each` reads it, in order. Rejects where pdf.js cannot read it, or once
 * `signal` is aborted. `fonts`: pdf.js's fonts given with their measures (ascent, descent, name), for glyphs.ts.
 * `withDoc`: told the document before its pages are read (its page labels).
 */
export async function eachPage<T>(
  bytes: Uint8Array,
  o: { signal?: AbortSignal } | undefined,
  each: (page: PDFPageProxy, n: number) => Promise<T>,
  more: { fonts?: boolean; withDoc?: (doc: PDFDocumentProxy) => Promise<void> } = {},
): Promise<T[]> {
  stopped(o?.signal);
  const task = getDocument({
    fontExtraProperties: !!more.fonts,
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
    await more.withDoc?.(doc);
    const out: T[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      stopped(o?.signal);
      const page = await doc.getPage(n);
      out.push(await each(page, n));
      page.cleanup();
      // The host goes on between pages: one not compressed is read without once waiting (1160).
      await new Promise((resolve) => setImmediate(resolve));
    }
    stopped(o?.signal);
    return out;
  } finally {
    o?.signal?.removeEventListener('abort', abort);
    await task.destroy();
  }
}

/** A PDF's text, and where each page's starts. Rejects where pdf.js cannot read it, or once `signal` is aborted. */
export async function pdfFileText(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownText> {
  const pages = await eachPage(bytes, o, async (page) => ({ items: (await page.getTextContent()).items as PdfTextItem[] }));
  const t = pdfTextOf(pages);
  return { text: t.text, pages: t.pages.map((p) => p.start) };
}

// ---------------------------------------------------------------------------
// Where the text lies (0242; the host's before, 0181 step 3): each page's lines, each character where it is, for
// placing ink made on a device by the words under it, and drawing comments beside their passages.

/** A character's width in Times Roman's metrics (thousandths of the size), or an average one's where it has none. */
const times = Font.load(FontNames.TimesRoman);
const winAnsi = new Set(Encodings.WinAnsi.supportedCodePoints);
const widthOf = (ch: string): number => {
  const code = ch.codePointAt(0) ?? 32;
  const metric = winAnsi.has(code) ? times.getWidthOfGlyph(Encodings.WinAnsi.encodeUnicodeCodePoint(code).name) : undefined;
  return typeof metric === 'number' && metric > 0 ? metric : 500;
};

type Line = ShownPage['lines'][number];

/** Each page's text as lines, top to bottom, each character where it lies. Rejects where pdf.js cannot read it, or once `signal` is aborted. */
export async function pdfLayout(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownPage[]> {
  return eachPage(bytes, o, async (page) => {
    const [x0v, y0v, x1v, y1v] = page.view as [number, number, number, number];
    const width = x1v - x0v;
    const height = y1v - y0v;
    const runs: { base: number; size: number; x: number; w: number; str: string }[] = [];
    for (const it of (await page.getTextContent()).items) {
      if (!('str' in it) || !it.str) continue;
      const [, , , d, e, f] = it.transform as number[];
      runs.push({ base: height - (f! - y0v), size: Math.abs(d!) || 10, x: e! - x0v, w: it.width, str: it.str });
    }
    // Runs on one baseline (within a fifth of their size) are one line, top to bottom; each run's characters spread
    // over its width.
    runs.sort((a, b) => a.base - b.base || a.x - b.x);
    const lines: (Line & { base: number })[] = [];
    for (const r of runs) {
      let line = lines.find((l) => Math.abs(l.base - r.base) <= r.size / 5);
      if (!line) lines.push((line = { base: r.base, y0: r.base - r.size * 0.8, y1: r.base + r.size * 0.2, chars: [] }));
      line.y0 = Math.min(line.y0, r.base - r.size * 0.8);
      line.y1 = Math.max(line.y1, r.base + r.size * 0.2);
      // Each character as wide, in the run, as it is in a serif font of the standard ones (a closer guess than all
      // alike, for a proportional font: an "i" narrower than an "m").
      const chars = [...r.str];
      const widths = chars.map(widthOf);
      const total = widths.reduce((a, b) => a + b, 0) || 1;
      if (line.chars.length) line.chars.push({ ch: ' ', x0: r.x, x1: r.x });
      let x = r.x;
      chars.forEach((ch, i) => {
        const w = (r.w * widths[i]!) / total;
        line!.chars.push({ ch, x0: x, x1: x + w });
        x += w;
      });
    }
    for (const l of lines) l.chars.sort((a, b) => a.x0 - b.x0);
    return { width, height, lines: lines.sort((a, b) => a.y0 - b.y0).map(({ y0, y1, chars }) => ({ y0, y1, chars })) };
  });
}
