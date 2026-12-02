// A device's marks on a PDF, drawn as a PDF reader draws its own (0251): what a tablet's highlight or ink becomes
// when written into a reference library's annotations on the same PDF.
//
// A highlight: the tablet's boxes say where to look, its text what was highlighted; the glyphs of that text there
// (ShownType.glyphs, read from the page's drawing) are drawn line by line, as Zotero draws one made in it: each line
// from its first glyph's left to its last's right, from the font's descent to its cap height (its ascent where the
// font gives none). Its place in the page's reading order is counted as Zotero counts it: the glyphs before it that
// are not spaces, a ligature one. Where its text is not found there (a page with no text, a scan), the tablet's boxes
// are written as they are. Ink: its strokes, moved into the file's own space.
//
// All in the file's own space (points, y upwards, from its box: ShownGlyphPage.box), as an annotation in it names
// its place. The tablet's are in points from the page's top middle (DeviceHighlight.rects, DeviceInk.strokes).
import type { ShownGlyph, ShownGlyphPage } from '@kuraa/kernel';
import type { DeviceHighlight, DeviceInk, PdfAnnotationWrite } from '@kuraa/run-kit';

type Rect = [number, number, number, number];
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Text as it is compared: what a ligature or a quotation mark is written as, and no spaces, soft hyphens or dashes, which the tablet and the PDF give differently. */
const squash = (s: string) => s.normalize('NFKC').replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/[\s­‐-―−-]+/g, '').toLowerCase();

/** A point from the page's top left (ShownGlyphPage's) into the file's space. */
const intoFile = (page: ShownGlyphPage, x: number, y: number): [number, number] => [page.box[0] + x, page.box[3] - y];

/** A glyph's top, as a highlight on it is drawn: its cap height, or its ascent where its font gives none. */
const topOf = (g: ShownGlyph) => g.base - (g.cap ?? g.ascent);

/** How many glyphs before `i` are not spaces: where a mark starting there is in the page's reading order (a ligature one). */
const offsetAt = (glyphs: ShownGlyph[], i: number) => glyphs.slice(0, i).filter((g) => g.text.trim()).length;

/** The glyphs from `first` to `last`, line by line (a line: glyphs on one baseline, within a point), each drawn as a highlight's line is. */
function lines(page: ShownGlyphPage, first: number, last: number): { rects: Rect[]; text: string; top: number } {
  const groups: ShownGlyph[][] = [];
  for (const g of page.glyphs.slice(first, last + 1)) {
    const line = groups.find((l) => Math.abs(l[0]!.base - g.base) < 1);
    if (line) line.push(g);
    else groups.push([g]);
  }
  groups.sort((a, b) => a[0]!.base - b[0]!.base);
  const rects = groups.map((l): Rect => {
    const inked = l.filter((g) => g.text.trim());
    const on = inked.length ? inked : l;
    const [left, bottom] = intoFile(page, Math.min(...on.map((g) => g.x0)), Math.max(...on.map((g) => g.base + g.descent)));
    const [right, top] = intoFile(page, Math.max(...on.map((g) => g.x1)), Math.min(...on.map(topOf)));
    return [r3(left), r3(bottom), r3(right), r3(top)];
  });
  const text = groups.map((l) => l.map((g) => g.text).join('').trim()).join(' ').replace(/\s+/g, ' ');
  return { rects, text, top: Math.min(...groups[0]!.map(topOf)) };
}

/**
 * A highlight made on a device, drawn on the page as a PDF reader draws one made in it (above). `from`: the mark's
 * id that never changes; `index`: its page, from 0. Null where it says nowhere it lies (no boxes).
 */
export function highlightAsDrawn(page: ShownGlyphPage, index: number, mark: DeviceHighlight, from: string): PdfAnnotationWrite | null {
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
    return { ...base, text: drawn.text, rects: drawn.rects, order: { offset: offsetAt(page.glyphs, best.first), top: r3(drawn.top) } };
  }
  // Its text is not there: the tablet's boxes as they are, in the file's space, top to bottom.
  const rects = hints.sort((a, b) => a.y0 - b.y0).map((h): Rect => {
    const [left, top] = intoFile(page, h.x0, h.y0);
    const [right, bottom] = intoFile(page, h.x1, h.y1);
    return [r3(left), r3(bottom), r3(right), r3(top)];
  });
  const top = hints[0]!.y0;
  const after = page.glyphs.findIndex((g) => topOf(g) >= top);
  return { ...base, text: mark.text.trim(), rects, order: { offset: offsetAt(page.glyphs, after < 0 ? page.glyphs.length : after), top: r3(top) } };
}

/** Ink made on a device, its strokes in the file's space, one annotation; null where it is not placed on the page. */
export function inkAsDrawn(page: ShownGlyphPage, index: number, mark: DeviceInk, from: string): PdfAnnotationWrite | null {
  if (!mark.box || !mark.strokes?.length) return null;
  const paths = mark.strokes.map((s) => s.points.flatMap(([x, y]) => intoFile(page, page.width / 2 + x, y).map(r3)));
  const width = Math.round((mark.strokes.reduce((a, s) => a + s.width, 0) / mark.strokes.length) * 10) / 10;
  const top = mark.box.y;
  const after = page.glyphs.findIndex((g) => topOf(g) >= top);
  return {
    from, kind: 'ink', page: index, pageLabel: page.label ?? String(index + 1), colour: mark.strokes[0]!.colour,
    paths, width, order: { offset: offsetAt(page.glyphs, after < 0 ? page.glyphs.length : after), top: r3(top) },
  };
}
