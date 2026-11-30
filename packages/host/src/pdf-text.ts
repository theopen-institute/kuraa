// A PDF's text, line by line, each character where it is on its page (decision
// 0181, step 3: placing ink made on a device by the words under or beside it),
// read with pdf.js (6: it evaluates nothing of a PDF). Only the text's positions: nothing of the PDF is shown or run
// (no fonts fetched, no scripts evaluated).
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// pdf.js's worker, loaded here rather than by pdf.js (which, in Node, imports it by a path beside its own file: gone
// once the host is bundled into one, as the desktop app's is). pdf.js uses a worker it finds already loaded.
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker ??= pdfjsWorker;
import { Encodings, Font, FontNames } from '@pdf-lib/standard-fonts';

/** A character's width in Times Roman's metrics (thousandths of the size), or an average one's where it has none. */
const times = Font.load(FontNames.TimesRoman);
const winAnsi = new Set(Encodings.WinAnsi.supportedCodePoints);
const widthOf = (ch: string): number => {
  const code = ch.codePointAt(0) ?? 32;
  const metric = winAnsi.has(code) ? times.getWidthOfGlyph(Encodings.WinAnsi.encodeUnicodeCodePoint(code).name) : undefined;
  return typeof metric === 'number' && metric > 0 ? metric : 500;
};

/** A character, from its left to its right edge, in points from the page's left. */
export interface PdfChar { ch: string; x0: number; x1: number }
/** A line of text: its top and bottom, in points from the page's top, and its characters left to right. */
export interface PdfLine { y0: number; y1: number; chars: PdfChar[] }
export interface PdfPage { width: number; height: number; lines: PdfLine[] }

export const lineText = (l: PdfLine, from = 0, to = l.chars.length) => l.chars.slice(from, to).map((c) => c.ch).join('').replace(/\s+/g, ' ').trim();

/** Each page's text, as lines. Throws where the file is not a PDF pdf.js reads. */
export async function pdfText(bytes: Uint8Array): Promise<PdfPage[]> {
  const task = getDocument({ data: bytes.slice(), useSystemFonts: false, disableFontFace: true, enableXfa: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    const pages: PdfPage[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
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
      // evenly over its width.
      runs.sort((a, b) => a.base - b.base || a.x - b.x);
      const lines: (PdfLine & { base: number })[] = [];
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
      pages.push({ width, height, lines: lines.sort((a, b) => a.y0 - b.y0).map(({ y0, y1, chars }) => ({ y0, y1, chars })) });
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

export type InkPlace = { how: 'over' | 'beside'; text: string } | { how: 'near'; text: string | null };

/**
 * What text ink is about, from where it is (in points from the page's top left): the words it lies over (a circle,
 * an underline, a word struck through), else the line beside it (a note in the margin, an arrow), else only the
 * nearest line's opening words, to say where it was.
 */
export function placeInk(page: PdfPage, box: { x0: number; y0: number; x1: number; y1: number }): InkPlace {
  const lines = page.lines.filter((l) => l.chars.some((c) => c.ch.trim()));
  if (!lines.length) return { how: 'near', text: null };
  const height = (l: PdfLine) => l.y1 - l.y0;
  const thin = box.y1 - box.y0 < Math.min(...lines.map(height)) / 2;
  // Over text: the lines it covers half of (a thin mark: the one it touches, or the one just above it: an underline),
  // and of each, the characters within it from side to side.
  const covered = thin
    ? lines.filter((l) => l.y0 <= box.y1 && l.y1 >= box.y0 - height(l) * 0.4).slice(-1)
    : lines.filter((l) => Math.min(l.y1, box.y1) - Math.max(l.y0, box.y0) >= height(l) / 2);
  // Word by word: a word more than two fifths of whose width is covered is taken whole (an underline begun inside a
  // word, a circle cutting one off); one it only touches is not. Two fifths from the owner's own marks: their
  // underline of "who had been helped before spoke" covers 46% of "who" and 26% of the "of" after "spoke" (where a
  // character is, in a run of text, is only spread evenly across it: rough for a proportional font).
  const over = covered.map((l) => {
    const words: { from: number; to: number }[] = [];
    l.chars.forEach((c, i) => {
      if (!c.ch.trim()) return;
      const last = words[words.length - 1];
      if (last && last.to === i) last.to = i + 1;
      else words.push({ from: i, to: i + 1 });
    });
    const taken = words.filter((w) => {
      const x0 = l.chars[w.from]!.x0;
      const x1 = l.chars[w.to - 1]!.x1;
      return x1 > x0 && (Math.min(x1, box.x1) - Math.max(x0, box.x0)) / (x1 - x0) > 0.4;
    });
    return taken.length ? lineText(l, taken[0]!.from, taken[taken.length - 1]!.to) : '';
  }).filter(Boolean);
  if (over.join('').replace(/\s/g, '').length >= 2) return { how: 'over', text: over.join(' ') };
  // Beside it: the line nearest its middle, within three lines' height.
  const mid = (box.y0 + box.y1) / 2;
  const nearest = lines.reduce((a, b) => (Math.abs((b.y0 + b.y1) / 2 - mid) < Math.abs((a.y0 + a.y1) / 2 - mid) ? b : a));
  const off = Math.abs((nearest.y0 + nearest.y1) / 2 - mid);
  if (off <= height(nearest) * 3 && (box.x0 >= Math.max(...nearest.chars.map((c) => c.x1)) - 2 || box.x1 <= Math.min(...nearest.chars.map((c) => c.x0)) + 2 || off <= height(nearest))) {
    return { how: 'beside', text: lineText(nearest) };
  }
  return { how: 'near', text: lineText(nearest).split(' ').slice(0, 6).join(' ') };
}
