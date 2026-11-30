// A document's comments drawn into the PDF sent to a device (decision 0181, step
// 4), so the conversation goes on there. The owner chose PDF annotations; their
// reMarkable draws an annotation's appearance but opens nothing when one is
// tapped (the spike: a sticky note's icon shown, its text never). So each comment
// is what can be seen without a tap:
//
// - a highlight on its passage (a Highlight annotation, its appearance drawn),
// - a text box beside it in the margin (a FreeText annotation, its appearance
//   the comment and its replies, written), stacked down the page so none covers
//   another;
// - where the margin is full, or the passage is not found in the PDF, or the
//   comment is on the document as a whole: a number in the margin (where it has
//   a place) and the comment on a page of comments added at the end.
//
// Each annotation also holds the comment as its text (`Contents`), so a reader
// that opens annotations (a desktop's) shows it as a comment too. The writing is
// in DejaVu Sans (Latin, Greek, Cyrillic, Armenian, Georgian and more), embedded
// only as far as used. What it cannot draw faithfully (a character it has no
// glyph for; writing from right to left, which a PDF drawn this way neither joins
// nor turns) is drawn as "[…]": the comment is whole in the annotation's text.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fontkit from '@pdf-lib/fontkit';
import search from 'approx-string-match';
import {
  PDFDocument, PDFHexString, PDFName, PDFString, rgb, type PDFArray, type PDFFont, type PDFOperator, type PDFPage, type PDFRef,
  beginText, endText, fill, moveText, popGraphicsState, pushGraphicsState, rectangle, setFillingRgbColor, setFontAndSize, setGraphicsState,
  setLineWidth, setStrokingRgbColor, showText, stroke,
} from 'pdf-lib';
import { readable } from './device-marks.js';
import { lineText, pdfText, type PdfPage } from './pdf-text.js';

/** A comment as sent: on a passage (as an annotation names it) or the document, by whom, and its replies. */
export interface SentComment {
  quote: { exact: string; prefix?: string; suffix?: string } | null;
  by: string;
  text: string;
  /** A highlight kept, with nothing written: only its passage highlighted, no box. */
  highlightOnly?: boolean;
  replies: { by: string; text: string }[];
}

/** The font comments are written in: beside the host's source, or beside its bundle (the desktop app's, the server's). */
function fontBytes(): Uint8Array {
  for (const rel of ['../assets/fonts/DejaVuSans.ttf', './assets/fonts/DejaVuSans.ttf']) {
    const path = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(path)) return new Uint8Array(readFileSync(path));
  }
  throw new Error('The font comments are written in is missing (assets/fonts/DejaVuSans.ttf).');
}

const SIZE = 6.5;
const LEADING = 8;
const PAD = 3;
const GAP = 4;
const HIGHLIGHT = [1, 0.88, 0.2] as const;

/** Text broken into lines no wider than `width` at the font's size: by words, a word too long by itself broken where it must. */
function wrap(font: PDFFont, text: string, width: number, size = SIZE): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    out.push(line);
  }
  return out;
}

/** What a comment's box says: its writer and text, then each reply. */
const said = (c: SentComment, n?: number) => [`${n !== undefined ? `[${n}] ` : ''}${c.by}: ${c.text}`, ...c.replies.map((r) => `↳ ${r.by}: ${r.text}`)].join('\n');

/** Writing from right to left (and joined), which drawing glyphs one after another gets wrong. */
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;

/** Text as it can be drawn: each run of what the font cannot draw faithfully, spaces within it, as "[…]". */
export function drawable(text: string, has: (codePoint: number) => boolean): string {
  const ok = (ch: string) => /\s/.test(ch) || (!RTL.test(ch) && has(ch.codePointAt(0)!));
  let out = '';
  let run = false;
  let pending = '';
  for (const ch of text) {
    if (ok(ch)) {
      if (run && /\s/.test(ch)) {
        pending += ch;
        continue;
      }
      if (run) {
        out += '[…]' + pending;
        run = false;
        pending = '';
      }
      out += ch;
    } else {
      if (!run) run = true;
      pending = '';
    }
  }
  if (run) out += '[…]' + pending;
  return out;
}

/** Where a passage is in the PDF: a page, and on it, a rectangle a line (from the page's top: x0, y0, x1, y1). */
interface Found { page: number; rects: { x0: number; y0: number; x1: number; y1: number }[] }

/** A passage of the source found in the PDF's text: exactly, else approximately, as a device's highlight is found in the source. */
function findIn(pages: PdfPage[], exact: string): Found | null {
  const quote = readable(exact).text.trim();
  if (!quote) return null;
  let best: { page: number; s: number; e: number; errors: number } | null = null;
  for (const [n, page] of pages.entries()) {
    // The page's lines as one text, each character where it is.
    let joined = '';
    const where: { line: number; char: number }[] = [];
    page.lines.forEach((l, li) => {
      if (joined) {
        joined += ' ';
        where.push({ line: li, char: -1 });
      }
      l.chars.forEach((c, ci) => {
        joined += c.ch;
        for (let k = 0; k < c.ch.length; k++) where.push({ line: li, char: ci });
      });
    });
    const r = readable(joined, false);
    const at = (i: number) => where[r.at[i]!]!;
    let s = r.text.indexOf(quote);
    let e = s + quote.length;
    let errors = 0;
    if (s < 0) {
      if (quote.length < 12) continue;
      const m = search(r.text, quote, Math.floor(quote.length / 8));
      if (!m.length) continue;
      const b = m.reduce((a, x) => (x.errors < a.errors ? x : a));
      [s, e, errors] = [b.start, b.end, b.errors];
    }
    if (!best || errors < best.errors) {
      const from = at(s);
      const to = at(e - 1);
      best = { page: n, s: from.line * 1e6 + Math.max(0, from.char), e: to.line * 1e6 + Math.max(0, to.char), errors };
    }
    if (best.errors === 0) break;
  }
  if (!best) return null;
  const page = pages[best.page]!;
  const rects: Found['rects'] = [];
  const [l0, c0, l1, c1] = [Math.floor(best.s / 1e6), best.s % 1e6, Math.floor(best.e / 1e6), best.e % 1e6];
  for (let li = l0; li <= l1; li++) {
    const l = page.lines[li]!;
    const from = li === l0 ? c0 : 0;
    const to = li === l1 ? c1 : l.chars.length - 1;
    if (to < from || !l.chars[from] || !l.chars[to]) continue;
    rects.push({ x0: l.chars[from]!.x0, y0: l.y0, x1: l.chars[to]!.x1, y1: l.y1 });
  }
  return rects.length ? { page: best.page, rects } : null;
}

export interface Drawn { pdf: Uint8Array; inMargin: number; atEnd: number }

/**
 * The PDF with its comments drawn in: highlights on their passages, the comments in boxes in the margin beside them,
 * and those with no room or no place on a page of comments at the end.
 */
export async function withComments(bytes: Uint8Array, comments: SentComment[]): Promise<Drawn> {
  if (!comments.length) return { pdf: bytes, inMargin: 0, atEnd: 0 };
  const pages = await pdfText(bytes);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  doc.registerFontkit(fontkit);
  const fontData = fontBytes();
  const font = await doc.embedFont(fontData, { subset: true });
  const glyphs = fontkit.create(fontData);
  const has = (cp: number) => glyphs.hasGlyphForCodePoint(cp);
  /** What a box says, as it can be drawn. */
  const box = (c: SentComment, n?: number) => drawable(said(c, n), has);
  const ctx = doc.context;
  const gs = ctx.obj({ ca: 0.35, CA: 0.35, BM: 'Multiply' });
  const appearance = (w: number, h: number, ops: PDFOperator[]): PDFRef =>
    ctx.register(ctx.formXObject(ops, { BBox: [0, 0, w, h], Resources: { ExtGState: { GS0: gs }, Font: { F1: font.ref } } }));
  const annotsOf = new Map<PDFPage, PDFRef[]>();
  const add = (page: PDFPage, dict: Record<string, unknown>) => {
    const list = annotsOf.get(page) ?? [];
    list.push(ctx.register(ctx.obj({ Type: 'Annot', F: 4, M: PDFString.of(pdfDate(new Date())), ...dict })));
    annotsOf.set(page, list);
  };
  const textOps = (lines: string[], x: number, top: number, size = SIZE, leading = LEADING): PDFOperator[] => [
    beginText(), setFontAndSize('F1', size), moveText(x, top - size), ...lines.flatMap((l, i) => [...(i ? [moveText(0, -leading)] : []), showText(font.encodeText(l))]), endText(),
  ];

  const atEnd: { n: number; c: SentComment; where: string }[] = [];
  let inMargin = 0;
  /** Where the next box on each page may begin (from the page's top). */
  const nextTop = new Map<number, number>();
  let n = 0;
  for (const c of comments) {
    const found = c.quote ? findIn(pages, c.quote.exact) : null;
    if (!found) {
      if (!c.highlightOnly) atEnd.push({ n: ++n, c, where: c.quote ? `On “${c.quote.exact}” (not found in this version)` : 'On the document' });
      continue;
    }
    const page = doc.getPage(found.page);
    const { width: W, height: H } = page.getSize();
    const text = pages[found.page]!;
    const flip = (y: number) => H - y;
    // The highlight: one rectangle a line, drawn see-through.
    const bx0 = Math.min(...found.rects.map((r) => r.x0));
    const bx1 = Math.max(...found.rects.map((r) => r.x1));
    const by0 = Math.min(...found.rects.map((r) => r.y0));
    const by1 = Math.max(...found.rects.map((r) => r.y1));
    add(page, {
      Subtype: 'Highlight', Rect: [bx0, flip(by1), bx1, flip(by0)], C: [...HIGHLIGHT],
      QuadPoints: found.rects.flatMap((r) => [r.x0, flip(r.y0), r.x1, flip(r.y0), r.x0, flip(r.y1), r.x1, flip(r.y1)]),
      T: PDFHexString.fromText(c.by), Contents: PDFHexString.fromText(said(c)),
      AP: { N: appearance(bx1 - bx0, by1 - by0, [pushGraphicsState(), setGraphicsState('GS0'), setFillingRgbColor(...HIGHLIGHT), ...found.rects.flatMap((r) => [rectangle(r.x0 - bx0, by1 - r.y1, r.x1 - r.x0, r.y1 - r.y0)]), fill(), popGraphicsState()]) },
    });
    if (c.highlightOnly) continue;
    // The box: in the wider margin beside the text, as near its passage's top as the boxes above it let it be.
    const textLeft = Math.min(...text.lines.map((l) => l.chars[0]?.x0 ?? W));
    const textRight = Math.max(...text.lines.map((l) => l.chars[l.chars.length - 1]?.x1 ?? 0));
    // The right margin, unless the left is clearly wider.
    const right = W - textRight;
    const onRight = right >= textLeft - 12;
    const [x0, x1] = onRight ? [textRight + 6, W - 8] : [8, textLeft - 6];
    const width = x1 - x0;
    const top = Math.max(by0, nextTop.get(found.page) ?? 0);
    const lines = width >= 40 ? wrap(font, box(c), width - 2 * PAD) : [];
    const height = lines.length * LEADING + 2 * PAD;
    if (lines.length && top + height <= H - 24) {
      inMargin++;
      nextTop.set(found.page, top + height + GAP);
      add(page, {
        Subtype: 'FreeText', Rect: [x0, flip(top + height), x1, flip(top)], DA: PDFString.of(`/F1 ${SIZE} Tf 0 0 0 rg`),
        T: PDFHexString.fromText(c.by), Contents: PDFHexString.fromText(said(c)),
        AP: { N: appearance(width, height, [setFillingRgbColor(1, 1, 1), rectangle(0, 0, width, height), fill(), setStrokingRgbColor(0.75, 0.6, 0.1), setLineWidth(0.6), rectangle(0.3, 0.3, width - 0.6, height - 0.6), stroke(), setFillingRgbColor(0, 0, 0), ...textOps(lines, PAD, height - PAD)]) },
      });
      continue;
    }
    // No room beside it: a number beside it, the comment at the end.
    const mark = `[${++n}]`;
    const mw = font.widthOfTextAtSize(mark, SIZE) + 2 * PAD;
    const mx = onRight ? Math.min(textRight + 6, W - 8 - mw) : Math.max(8, textLeft - 6 - mw);
    add(page, {
      Subtype: 'FreeText', Rect: [mx, flip(by0 + LEADING + 2 * PAD), mx + mw, flip(by0)], DA: PDFString.of(`/F1 ${SIZE} Tf 0 0 0 rg`),
      T: PDFHexString.fromText(c.by), Contents: PDFHexString.fromText(said(c)),
      AP: { N: appearance(mw, LEADING + 2 * PAD, [setFillingRgbColor(0.55, 0.4, 0), ...textOps([mark], PAD, LEADING + PAD)]) },
    });
    atEnd.push({ n, c, where: `On “${lineText(text.lines[text.lines.findIndex((l) => l.y0 >= by0 - 0.5)] ?? text.lines[0]!).slice(0, 60)}…”, page ${found.page + 1}` });
  }
  for (const [page, refs] of annotsOf) {
    const had = page.node.Annots();
    if (had) for (const r of refs) had.push(r);
    else page.node.set(PDFName.of('Annots'), ctx.obj(refs) as PDFArray);
  }

  // The page of comments at the end: those with no room or no place, numbered, each with where it was.
  if (atEnd.length) {
    const [W, H] = (() => {
      const s = doc.getPage(0).getSize();
      return [s.width, s.height];
    })();
    let page = doc.addPage([W, H]);
    let y = H - 72;
    page.drawText('Comments', { x: 72, y, size: 14, font });
    y -= 26;
    for (const e of atEnd) {
      const head = wrap(font, drawable(`[${e.n}] ${e.where}`, has), W - 144, 8);
      const lines = [...head, ...wrap(font, box(e.c), W - 156, 9)];
      if (y - lines.length * 12 < 72) {
        page = doc.addPage([W, H]);
        y = H - 72;
      }
      lines.forEach((l, i) => {
        const where = i < head.length;
        page.drawText(l, { x: where ? 72 : 84, y, size: where ? 8 : 9, font, color: where ? rgb(0.4, 0.4, 0.4) : rgb(0, 0, 0) });
        y -= 12;
      });
      y -= 8;
    }
  }
  return { pdf: await doc.save(), inMargin, atEnd: atEnd.length };
}

/** A date as a PDF writes it: D:YYYYMMDDHHmmSSZ. */
const pdfDate = (d: Date) => `D:${d.toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;
