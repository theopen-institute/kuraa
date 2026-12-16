// A device's marks on a PDF, drawn as Zotero's reader draws its own (0251): what a tablet's highlight or ink becomes
// when written into the annotations on the same PDF in a Zotero library. Zotero's since 0298 (step 5): the Devices
// feature gives the marks as the tablet has them (PdfMarkWrite), and how they are drawn is the library's.
//
// A highlight: the tablet's boxes say where to look, its text what was highlighted; the glyphs of that text there
// (ShownType.glyphs, read from the page's drawing) are drawn line by line, as Zotero draws one made in it (its
// reader's selection.js and its pdf.js's evaluator.js, 0251): a glyph's box from its font's descent to its ascent, the
// cap height instead where it is lower, an ascent of more than an em taken as 0.75 em and a descent of more than half
// an em as 0.25 em (and those where the font gives none); each line from its first glyph's left to its last's right,
// from the lowest bottom to the highest top of every glyph on that line, not only those highlighted. Its place in the
// page's reading order is counted as Zotero counts it: the glyphs before it that are not spaces, a ligature one; its
// top, from the page's height as Zotero takes it. Where its text is not found there (a page with no text, a scan), the
// tablet's boxes are written as they are. Ink: its strokes, moved into the file's own space.
//
// All in the file's own space (points, y upwards, from its box: ShownGlyphPage.box), as an annotation in it names
// its place. The tablet's are in points from the page's top middle (DeviceHighlight.rects, DeviceInk.strokes).
import type { DeviceHighlight, DeviceInk } from '@kuraa-writer/feature-kit';
import type { PdfMarkWrite, ShownGlyph, ShownGlyphPage } from '@kuraa-writer/references/contract';

/**
 * A mark as drawn, to write as an annotation (annotations.ts): its places in the file's own space (points, y upwards,
 * as the page's box names them).
 */
export interface DrawnMark {
  /** The mark it is made from (PdfMarkWrite.from), which the annotation's key is made from. */
  from: string;
  kind: 'highlight' | 'ink';
  /** Its page, from 0, and the page's label as the file gives it (its number from 1 where it gives none). */
  page: number;
  pageLabel: string;
  /** Its colour (hex); left out of a change, the colour in Zotero is left as it is. */
  colour?: string;
  /** A highlight's: the PDF's text of it, and each line's box ([left, bottom, right, top]). */
  text?: string;
  rects?: [number, number, number, number][];
  /** Ink's: each stroke's points ([x, y, x, y, …]), and its pen's width in points. */
  paths?: number[][];
  width?: number;
  /**
   * Where it is in its page's reading order, as Zotero's sort index has it: the glyphs before it on the page that are
   * not spaces (a ligature one), and its top in points from the page's top.
   */
  order: { offset: number; top: number };
}

type Rect = [number, number, number, number];
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Text as it is compared: what a ligature or a quotation mark is written as, and no spaces, soft hyphens or dashes, which the tablet and the PDF give differently. */
const squash = (s: string) => s.normalize('NFKC').replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/[\s­‐-―−-]+/g, '').toLowerCase();

/** A point from the page's top left (ShownGlyphPage's) into the file's space. */
const intoFile = (page: ShownGlyphPage, x: number, y: number): [number, number] => [page.box[0] + x, page.box[3] - y];

/** A glyph's box, top and bottom from the page's top, as Zotero draws a highlight on it (above). */
function boxOf(g: ShownGlyph): { top: number; bottom: number } {
  const size = g.size || 1;
  let ascent = g.ascent / size;
  let descent = -g.descent / size;
  if (ascent && descent) {
    if (ascent > 1) ascent = 0.75;
    if (descent < -0.5) descent = -0.25;
  } else {
    ascent = 0.75;
    descent = -0.25;
  }
  const cap = g.cap === null ? 0 : g.cap / size;
  if (cap > 0 && cap < ascent) ascent = cap;
  return { top: g.base - ascent * size, bottom: g.base - descent * size };
}
const topOf = (g: ShownGlyph) => boxOf(g).top;

/** Its top as Zotero writes it in an annotation's order: from the page's height (its box's), less the top in the file's space. */
const orderTop = (page: ShownGlyphPage, top: number) => Math.max(0, page.box[3] - page.box[1] - (page.box[3] - top));

/**
 * Its top as Zotero writes it in a highlight's order: that of the rectangle reaching furthest right (Zotero's reader
 * sorts its rectangles by their right edge for it, `getSortIndexRect`), from the page's height.
 */
const highlightTop = (page: ShownGlyphPage, rects: Rect[]) => {
  const [, , , top] = [...rects].sort((a, b) => b[2] - a[2])[0]!;
  return Math.max(0, page.box[3] - page.box[1] - top);
};

/**
 * How many glyphs before `i` are not spaces: where a mark starting there is in the page's reading order (a ligature
 * one), as Zotero counts its characters: every glyph drawn but a space, those with no text of their own too.
 */
const offsetAt = (glyphs: ShownGlyph[], i: number) => glyphs.slice(0, i).filter((g) => !/^\s+$/.test(g.text)).length;

/** On one line: baselines within a point of each other. */
const sameLine = (a: ShownGlyph, b: ShownGlyph) => Math.abs(a.base - b.base) < 1;

/**
 * Every glyph of the line the glyph at `i` is on: those on its baseline drawn just before and after it, as the page
 * draws its lines (one column's line, not the next column's on the same baseline, which is drawn apart from it).
 */
function lineAround(page: ShownGlyphPage, i: number): ShownGlyph[] {
  const g = page.glyphs;
  let a = i, b = i;
  while (a > 0 && sameLine(g[a - 1]!, g[i]!) && g[a - 1]!.x1 <= g[a]!.x0 + 1) a--;
  while (b < g.length - 1 && sameLine(g[b + 1]!, g[i]!) && g[b + 1]!.x0 >= g[b]!.x1 - 1) b++;
  return g.slice(a, b + 1);
}

/** The glyphs from `first` to `last`, line by line (a line: glyphs on one baseline, within a point), each drawn as a highlight's line is (above). */
function lines(page: ShownGlyphPage, first: number, last: number): { rects: Rect[]; text: string; top: number } {
  const groups: { at: number; glyphs: ShownGlyph[] }[] = [];
  for (let i = first; i <= last; i++) {
    const g = page.glyphs[i]!;
    const line = groups.find((l) => sameLine(l.glyphs[0]!, g));
    if (line) line.glyphs.push(g);
    else groups.push({ at: i, glyphs: [g] });
  }
  groups.sort((a, b) => a.glyphs[0]!.base - b.glyphs[0]!.base);
  const tops: number[] = [];
  const rects = groups.map((l): Rect => {
    const inked = l.glyphs.filter((g) => g.text.trim());
    const on = inked.length ? inked : l.glyphs;
    // Top and bottom over the whole line, spaces aside, as Zotero takes them.
    const whole = lineAround(page, l.at).filter((g) => g.text.trim());
    const across = whole.length ? whole : on;
    const top = Math.min(...across.map((g) => boxOf(g).top));
    const bottom = Math.max(...across.map((g) => boxOf(g).bottom));
    tops.push(top);
    const [left, low] = intoFile(page, Math.min(...on.map((g) => g.x0)), bottom);
    const [right, high] = intoFile(page, Math.max(...on.map((g) => g.x1)), top);
    return [r3(left), r3(low), r3(right), r3(high)];
  });
  const text = groups.map((l) => l.glyphs.map((g) => g.text).join('').trim()).join(' ').replace(/\s+/g, ' ');
  return { rects, text, top: tops[0]! };
}

/**
 * A highlight made on a device, drawn on the page as a PDF reader draws one made in it (above). `from`: the mark's
 * id that never changes; `index`: its page, from 0. Null where it says nowhere it lies (no boxes).
 */
export function highlightAsDrawn(page: ShownGlyphPage, index: number, mark: DeviceHighlight, from: string): DrawnMark | null {
  if (!mark.rects?.length) return null;
  // The tablet's boxes, from the page's top left.
  const hints = mark.rects.map((r) => ({ x0: page.width / 2 + r.x, y0: r.y, x1: page.width / 2 + r.x + r.w, y1: r.y + r.h }));
  const near = (g: ShownGlyph) => {
    const x = (g.x0 + g.x1) / 2;
    const y = g.base - (g.cap ?? g.ascent) / 2;
    return hints.some((h) => x >= h.x0 - 1 && x <= h.x1 + 1 && y >= h.y0 - 3 && y <= h.y1 + 3);
  };
  // The page's text, squashed as the highlight's is, each character's glyph remembered.
  const at: number[] = [];
  let hay = '';
  page.glyphs.forEach((g, i) => {
    const s = squash(g.text);
    hay += s;
    for (let n = 0; n < s.length; n++) at.push(i);
  });
  const want = squash(mark.text);
  // Of the places its text is on the page, the one most of whose glyphs lie in the tablet's boxes.
  let best: { first: number; last: number; score: number } | null = null;
  if (want) {
    for (let p = hay.indexOf(want); p >= 0; p = hay.indexOf(want, p + 1)) {
      const first = at[p]!, last = at[p + want.length - 1]!;
      let score = 0;
      for (let i = first; i <= last; i++) if (page.glyphs[i]!.text.trim() && near(page.glyphs[i]!)) score++;
      if (!best || score > best.score) best = { first, last, score };
    }
  }
  const base = { from, kind: 'highlight' as const, page: index, pageLabel: page.label ?? String(index + 1), ...(mark.hex ? { colour: mark.hex } : {}) };
  if (best && best.score > 0) {
    const drawn = lines(page, best.first, best.last);
    return { ...base, text: drawn.text, rects: drawn.rects, order: { offset: offsetAt(page.glyphs, best.first), top: r3(highlightTop(page, drawn.rects)) } };
  }
  // Its text is not there: the tablet's boxes as they are, in the file's space, top to bottom.
  const rects = hints.sort((a, b) => a.y0 - b.y0).map((h): Rect => {
    const [left, top] = intoFile(page, h.x0, h.y0);
    const [right, bottom] = intoFile(page, h.x1, h.y1);
    return [r3(left), r3(bottom), r3(right), r3(top)];
  });
  const top = hints[0]!.y0;
  const after = page.glyphs.findIndex((g) => topOf(g) >= top);
  return { ...base, text: mark.text.trim(), rects, order: { offset: offsetAt(page.glyphs, after < 0 ? page.glyphs.length : after), top: r3(highlightTop(page, rects)) } };
}

/** Ink made on a device, its strokes in the file's space, one annotation; null where it is not placed on the page. */
export function inkAsDrawn(page: ShownGlyphPage, index: number, mark: DeviceInk, from: string): DrawnMark | null {
  if (!mark.box || !mark.strokes?.length) return null;
  const paths = mark.strokes.map((s) => s.points.flatMap(([x, y]) => intoFile(page, page.width / 2 + x, y).map(r3)));
  const width = Math.round((mark.strokes.reduce((a, s) => a + s.width, 0) / mark.strokes.length) * 10) / 10;
  const top = mark.box.y;
  const after = page.glyphs.findIndex((g) => topOf(g) >= top);
  return {
    from, kind: 'ink', page: index, pageLabel: page.label ?? String(index + 1), colour: mark.strokes[0]!.colour,
    paths, width, order: { offset: offsetAt(page.glyphs, after < 0 ? page.glyphs.length : after), top: r3(orderTop(page, top)) },
  };
}

/** A device's mark, as given to the library (PdfMarkWrite), drawn; its colour left out where it is to be kept as Zotero has it. Null where it says nowhere it lies. */
export function drawMark(w: PdfMarkWrite): DrawnMark | null {
  const drawn = w.mark.kind === 'highlight' ? highlightAsDrawn(w.glyphs, w.page, w.mark, w.from) : inkAsDrawn(w.glyphs, w.page, w.mark, w.from);
  if (!drawn || !w.keepColour) return drawn;
  const { colour: _kept, ...rest } = drawn;
  return rest;
}
