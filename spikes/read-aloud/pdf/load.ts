// Loading a PDF the way the app does (components/format-pdf/src/text.ts), keeping each item's geometry too, and the
// app's own pdfTextOf (contracts/feature-ui/src/pdfText.ts) for the offset space places in a PDF are counted in.
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { pdfTextOf, type PdfText } from '../../../contracts/feature-ui/src/pdfText.ts';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;

export const SCRATCH = '/private/tmp/claude-502/-Users-petergraif-kuraa/971befd6-1b2a-434f-9dcb-73cfc2ccb428/scratchpad/pdf';

/** A text item with its place: x,y of its baseline start in PDF user space (y up), its width, size and font. */
export interface Item {
  page: number; // 1-based
  index: number; // among the page's items with str: the text layer's span index
  str: string;
  hasEOL: boolean;
  x: number;
  y: number; // baseline, PDF user space (y grows upwards)
  w: number;
  h: number; // font size (|d| of the transform, or height)
  font: string;
  dir: string;
  /** Drawn rotated (its transform's b or c not 0). */
  rot: boolean;
  /** Where it starts in pdfTextOf's text. */
  offset: number;
}

export interface Page {
  n: number;
  width: number;
  height: number;
  x0: number;
  y0: number;
  items: Item[];
  /** Marked-content ids for each item (index aligned), when read with includeMarkedContent. */
  mcid: (string | null)[];
  structTree: unknown;
}

export interface Loaded {
  name: string;
  pages: Page[];
  text: PdfText;
  markInfo: unknown;
  fonts: Map<string, string>; // loaded name -> real font name
  labels: string[] | null;
}

export async function load(file: string, o: { struct?: boolean } = {}): Promise<Loaded> {
  const data = new Uint8Array(readFileSync(file));
  const task = getDocument({
    data,
    useSystemFonts: false,
    disableFontFace: true,
    enableXfa: false,
    useWasm: false,
    useWorkerFetch: false,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  const doc = await task.promise;
  const raw: { str?: string; hasEOL?: boolean }[][] = [];
  const pages: Page[] = [];
  const fonts = new Map<string, string>();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const [x0, y0, x1, y1] = page.view as number[];
    // As the app reads it (no marked content): the items pdfTextOf counts.
    const tc = await page.getTextContent();
    raw.push(tc.items as { str?: string; hasEOL?: boolean }[]);
    for (const [k, s] of Object.entries(tc.styles)) fonts.set(k, (s as { fontFamily: string }).fontFamily);
    const items: Item[] = [];
    for (const it of tc.items as any[]) {
      if (it.str === undefined) continue;
      const [a, b, c, d, e, f] = it.transform as number[];
      items.push({
        page: n,
        index: items.length,
        str: it.str,
        hasEOL: !!it.hasEOL,
        x: e!,
        y: f!,
        w: it.width,
        h: Math.hypot(c!, d!) || it.height,
        font: it.fontName,
        dir: it.dir,
        rot: Math.abs(b!) > 1e-3 || Math.abs(c!) > 1e-3,
        offset: -1,
      });
    }
    // With marked content: the ids of the marked content each str item is in (for a tagged PDF's structure tree).
    const mcid: (string | null)[] = [];
    let structTree: unknown = null;
    if (o.struct) {
      const tcm = await page.getTextContent({ includeMarkedContent: true });
      const stack: (string | null)[] = [];
      for (const it of tcm.items as any[]) {
        if (it.type === 'beginMarkedContentProps' || it.type === 'beginMarkedContent') stack.push(it.id ?? null);
        else if (it.type === 'endMarkedContent') stack.pop();
        else if (it.str !== undefined) mcid.push([...stack].reverse().find((s) => s) ?? null);
      }
      if (mcid.length !== items.length) console.warn(`page ${n}: ${mcid.length} items with marked content vs ${items.length} without`);
      structTree = await page.getStructTree().catch(() => null);
    }
    pages.push({ n, width: x1! - x0!, height: y1! - y0!, x0: x0!, y0: y0!, items, mcid, structTree });
    page.cleanup();
  }
  const text = pdfTextOf(raw.map((items) => ({ items })));
  pages.forEach((p, i) => p.items.forEach((it, k) => (it.offset = text.pages[i]!.items[k]!)));
  const markInfo = await doc.getMarkInfo().catch(() => null);
  const labels = await doc.getPageLabels().catch(() => null);
  await task.destroy();
  return { name: file.split('/').pop()!, pages, text, markInfo, fonts, labels };
}

export const SAMPLES = ['bert.pdf', 'attention.pdf', 'plos.pdf', 'rickert-fr.pdf', 'dickens-fr.pdf', 'scan-unity.pdf', 'frontiers.pdf', 'ltnews.pdf'];
export const path = (name: string) => `${SCRATCH}/${name}`;
