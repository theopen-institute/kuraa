// Every glyph a PDF's pages draw, where it is exactly (0251), for the host: a tablet's highlight drawn on the PDF as a
// reader draws one made in it, line by line from its glyphs. pdf.js's text content gives a run of text (often a whole
// line) as one item, whose characters `layout` (text.ts) can only spread over it; this follows the page's own drawing
// instead, keeping the text state as the PDF's text operators set it and advancing as pdf.js's canvas does. Each
// font's cap height is read from its descriptor with pdf-lib, which pdf.js reads but does not give out of its worker.
// Read in Node, given the bytes alone, as text.ts reads them; loaded only when asked (index.ts).
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PDFDict, PDFDocument, PDFName, PDFNumber } from 'pdf-lib';
import type { ShownGlyph, ShownGlyphPage } from '@kuraa-writer/format-kit';
import { eachPage } from './text.js';

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
/** `a` then `b`, as PDF's matrices compose (a point is a row: p · a · b). */
const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const apply = (m: Matrix, x: number, y: number): [number, number] => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];
const asMatrix = (v: unknown): Matrix | null => {
  const a = v && typeof v === 'object' && 'length' in v ? Array.from(v as ArrayLike<number>) : null;
  return a && a.length >= 6 && a.slice(0, 6).every((n) => Number.isFinite(n)) ? (a.slice(0, 6) as Matrix) : null;
};

/** A font as pdf.js gives it with its measures (`fontExtraProperties`). */
interface Font { name?: string; fontMatrix?: number[]; ascent?: number; descent?: number; vertical?: boolean }
/** A glyph of a run, as pdf.js's operator list gives it; a number is a TJ adjustment. */
type Run = (number | { unicode?: string; width?: number; isSpace?: boolean } | null)[];

interface TextState { tm: Matrix; tlm: Matrix; font: Font | null; size: number; direction: number; cs: number; ws: number; hs: number; rise: number; leading: number }
const fresh = (): TextState => ({ tm: IDENTITY, tlm: IDENTITY, font: null, size: 0, direction: 1, cs: 0, ws: 0, hs: 1, rise: 0, leading: 0 });

/**
 * Each font's cap height, in thousandths of its size, by its name (with its subset's prefix, as pdf.js names it),
 * where its descriptor says; nothing where pdf-lib cannot read the file (glyphs are then given without one).
 */
async function capHeights(bytes: Uint8Array): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false });
    for (const [, obj] of pdf.context.enumerateIndirectObjects()) {
      if (!(obj instanceof PDFDict) || obj.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) continue;
      const cap = obj.get(PDFName.of('CapHeight'));
      const name = obj.get(PDFName.of('FontName'));
      if (name instanceof PDFName && cap instanceof PDFNumber && cap.asNumber() > 0) out.set(name.decodeText(), cap.asNumber());
    }
  } catch {
    // A file pdf-lib cannot read (pdf.js may still): no cap heights.
  }
  return out;
}

/** A page's glyphs, from its drawing. */
async function pageGlyphs(page: PDFPageProxy, caps: Map<string, number>): Promise<ShownGlyph[]> {
  const [, , , top] = page.view as [number, number, number, number];
  const [left] = page.view as [number, number, number, number];
  const { fnArray, argsArray } = await page.getOperatorList();
  const out: ShownGlyph[] = [];
  const saved: { ctm: Matrix; ts: TextState }[] = [];
  let ctm: Matrix = IDENTITY;
  let ts = fresh();
  const fontOf = (name: unknown): Font | null => {
    if (typeof name !== 'string' || !page.commonObjs.has(name)) return null;
    return page.commonObjs.get(name) as Font;
  };
  const move = (tx: number, ty: number) => {
    ts.tlm = times([1, 0, 0, 1, tx, ty], ts.tlm);
    ts.tm = ts.tlm;
  };
  const show = (run: Run) => {
    const font = ts.font;
    const m0 = font?.fontMatrix?.[0] || 0.001;
    const size = ts.size;
    const em = (v: number | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    // As the font gives them: 0 where it says nothing (a reader then takes its own).
    const ascent = Math.abs(em(font?.ascent, 0)) * size;
    const descent = Math.abs(em(font?.descent, 0)) * size;
    const capOf = font?.name ? caps.get(font.name) : undefined;
    const cap = capOf ? (capOf / 1000) * size : null;
    // Text space to the page: the size and horizontal scale, rise, the text matrix, then the page's.
    const trm = times(ts.tm, ctm);
    const hs = ts.hs * ts.direction;
    let x = 0;
    for (const g of run) {
      if (g === null) continue;
      if (typeof g === 'number') {
        x -= (g * size) / 1000;
        continue;
      }
      const w = em(g.width, 0) * size * m0;
      const [ax, ay] = apply(trm, x * hs, ts.rise);
      const [bx, by] = apply(trm, (x + w) * hs, ts.rise);
      // Page space (y upwards) to points from the page's top left.
      const x0 = Math.min(ax, bx) - left, x1 = Math.max(ax, bx) - left;
      const base = top - (ay + by) / 2;
      const scale = Math.abs(trm[3]);
      out.push({ text: g.unicode ?? '', x0, x1, base, size: size * scale, ascent: ascent * scale, descent: descent * scale, cap: cap === null ? null : cap * scale });
      x += w + ((g.isSpace ? ts.ws : 0) + ts.cs) * ts.direction;
    }
    ts.tm = times([1, 0, 0, 1, x * hs, 0], ts.tm);
  };
  for (let i = 0; i < fnArray.length; i++) {
    const args = (argsArray[i] ?? []) as unknown[];
    switch (fnArray[i]) {
      case OPS.save:
        saved.push({ ctm, ts: { ...ts } });
        break;
      case OPS.restore: {
        const s = saved.pop();
        if (s) ({ ctm, ts } = s);
        break;
      }
      case OPS.transform: {
        const m = asMatrix(args.length === 1 ? args[0] : args);
        if (m) ctm = times(m, ctm);
        break;
      }
      case OPS.paintFormXObjectBegin: {
        saved.push({ ctm, ts: { ...ts } });
        const m = asMatrix(args[0]);
        if (m) ctm = times(m, ctm);
        break;
      }
      case OPS.paintFormXObjectEnd: {
        const s = saved.pop();
        if (s) ({ ctm, ts } = s);
        break;
      }
      case OPS.beginText:
        ts.tm = IDENTITY;
        ts.tlm = IDENTITY;
        break;
      case OPS.setFont: {
        ts.font = fontOf(args[0]);
        const size = Number(args[1]) || 0;
        ts.size = Math.abs(size);
        ts.direction = size < 0 ? -1 : 1;
        break;
      }
      case OPS.setTextMatrix: {
        const m = asMatrix(args.length === 1 ? args[0] : args);
        if (m) {
          ts.tm = m;
          ts.tlm = m;
        }
        break;
      }
      case OPS.moveText:
        move(Number(args[0]), Number(args[1]));
        break;
      case OPS.setLeadingMoveText:
        ts.leading = -Number(args[1]);
        move(Number(args[0]), Number(args[1]));
        break;
      case OPS.nextLine:
        move(0, -ts.leading);
        break;
      case OPS.setLeading:
        ts.leading = Number(args[0]);
        break;
      case OPS.setCharSpacing:
        ts.cs = Number(args[0]);
        break;
      case OPS.setWordSpacing:
        ts.ws = Number(args[0]);
        break;
      case OPS.setHScale:
        ts.hs = Number(args[0]) / 100;
        break;
      case OPS.setTextRise:
        ts.rise = Number(args[0]);
        break;
      case OPS.showText:
      case OPS.showSpacedText:
        show(args[0] as Run);
        break;
      case OPS.nextLineShowText:
        move(0, -ts.leading);
        show(args[0] as Run);
        break;
      case OPS.nextLineSetSpacingShowText:
        ts.ws = Number(args[0]);
        ts.cs = Number(args[1]);
        move(0, -ts.leading);
        show(args[2] as Run);
        break;
    }
  }
  return out;
}

/** Each page's glyphs as drawn, with its box and label. Rejects where pdf.js cannot read the file, or once `signal` is aborted. */
export async function pdfGlyphs(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownGlyphPage[]> {
  const caps = await capHeights(new Uint8Array(bytes));
  let labels: string[] | null = null;
  return eachPage(
    bytes,
    o,
    async (page, n) => {
      const [x0, y0, x1, y1] = page.view as [number, number, number, number];
      return { width: x1 - x0, height: y1 - y0, box: [x0, y0, x1, y1], label: labels?.[n - 1] || null, glyphs: await pageGlyphs(page, caps) };
    },
    { fonts: true, withDoc: async (doc) => void (labels = await doc.getPageLabels().catch(() => null)) },
  );
}
