// A reMarkable page as the tablet draws it (decision 0252, step 2): every stroke and
// highlight where it is, and its typed text, for the Devices view to draw the page
// whole, as a notebook's page or over a PDF's.
//
// - Strokes are in the page's units (229 to the inch on a Paper Pro; a PDF's point is
//   229/72 of them), from the page's top centre (0181). Those in a group anchored to
//   the typed text are relative to the anchor: `x` from the group's `originX`, `y`
//   from the line of the character it names (or the text's end), so they move with
//   the text as the tablet lays it out (0181's spike: typing on a page anchors its ink).
//   Which character is said by paragraph and offset, as the view lays the text out.
// - An eraser's strokes are not drawn; a highlighter's are see-through.
// - Highlights (glyph items) have their words and a rectangle per line.
// - Typed text: its paragraphs in their styles (`typedText`, which bringing a notebook
//   in reads too), and where its block is.
import type { DrawnPage, PageGroup, PageHighlight, PageParagraph, PageStroke } from '@kuraa-writer/devices/contract';
import { COLOURS, isEraser, strokeWidth } from './ink.js';
import { colourName, key, penName, pointsOf, type BlockOf, type Scene } from './scene.js';

/** The end of a text, as an anchor names it. */
export const END = '0:281474976710655';

/** A paragraph's style, by the number the tablet keeps (any other: plain). */
export const STYLE: Record<number, PageParagraph['style']> = {
  1: 'plain', 2: 'heading', 3: 'bold', 4: 'bullet', 5: 'bullet2', 6: 'check', 7: 'checked', 10: 'numbered',
};

/** Styles whose paragraphs are items of a list. */
export const LISTED = new Set(['bullet', 'bullet2', 'check', 'checked', 'numbered']);

/**
 * A page's typed text: its paragraphs in order, each in its style (a numbered item with its number, counted from one
 * in each list), and where each character is (its id: its paragraph, and its offset there; a paragraph's newline is
 * at its end). A paragraph's style is kept by the character just before it (the newline ending the paragraph before;
 * the first's, by the sequence's start, `0:0`). Deleted characters are not there.
 */
export function typedText(scene: Scene): { paragraphs: PageParagraph[]; at: Map<string, { paragraph: number; offset: number }>; chars: string; ids: string[] } {
  const text = scene.text();
  const paragraphs: PageParagraph[] = [];
  const at = new Map<string, { paragraph: number; offset: number }>();
  let chars = '';
  const ids: string[] = [];
  if (!text) return { paragraphs, at, chars, ids };
  let current = '';
  let startedBy = '0:0';
  const end = () => paragraphs.push({ style: STYLE[text.styles.get(startedBy) ?? 1] ?? 'plain', text: current });
  // One id a UTF-16 unit, as the device counts them (a character outside the BMP is two, its first's id the one placed).
  for (const u of text.units) {
    if (u.char === null) continue;
    const low = u.char.charCodeAt(0) >= 0xdc00 && u.char.charCodeAt(0) <= 0xdfff && ids.length > 0;
    if (!low) at.set(u.id, { paragraph: paragraphs.length, offset: current.length });
    chars += u.char;
    ids.push(u.id);
    if (u.char === '\n') {
      end();
      current = '';
      startedBy = u.id;
    } else current += u.char;
  }
  if (current) end();
  let number = 0;
  for (const p of paragraphs) {
    const listed = LISTED.has(p.style) && p.text.trim() !== '';
    number = p.style === 'numbered' && listed ? number + 1 : 0;
    if (p.style === 'numbered' && listed) p.number = number;
  }
  return { paragraphs, at, chars, ids };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const hex = (rgba: number) => `#${(rgba & 0xffffff).toString(16).padStart(6, '0')}`;

/** A stroke as it is drawn: its pen, colour and width, and its points. */
function strokeOf(id: string, v: { pen: number; color: number; thicknessScale: number; colorRgba?: number; points: { x: number; y: number; width: number }[] }): PageStroke | null {
  if (!v.points.length || isEraser(v.pen)) return null;
  const pen = penName(v.pen);
  const highlighter = pen === 'highlighter' || pen === 'shader';
  const colour = v.colorRgba !== undefined ? hex(v.colorRgba) : COLOURS[colourName(v.color) ?? 'black'] ?? '#000000';
  const width = strokeWidth(v);
  return {
    id, pen, colour, width: highlighter ? Math.max(width, 24) : width,
    ...(highlighter ? { opacity: 0.4 } : {}),
    points: v.points.flatMap((p) => [r1(p.x), r1(p.y)]),
  };
}

/** A page's file read whole, as the tablet draws it: `info` what the document says of the page. */
export function drawnPage(scene: Scene, info: { id: string; pdfPage: number | null; template: string | null }): DrawnPage {
  const { paragraphs, at, chars, ids } = typedText(scene);
  const anchors = new Map<string, { id: string; originX: number }>();
  for (const b of scene.of('treeNode')) {
    const n = b.body.value;
    if (n.anchor) anchors.set(key(n.nodeId), { id: key(n.anchor.id.value), originX: n.anchor.originX.value });
  }
  const strokes: PageStroke[] = [];
  const groups = new Map<string, PageGroup>();
  const highlights: PageHighlight[] = [];
  for (const b of scene.blocks) {
    if (b.body.type === 'stroke') {
      const { parentId, item } = (b as BlockOf<'stroke'>).body.value;
      if (!item.value || item.deletedLength) continue;
      const s = strokeOf(key(item.itemId), { ...item.value, points: pointsOf(item.value) });
      if (!s) continue;
      const group = key(parentId);
      const anchor = anchors.get(group);
      if (!anchor) {
        strokes.push(s);
        continue;
      }
      let g = groups.get(group);
      if (!g) {
        // A character no longer there (deleted since) holds it at the text's end, as the tablet does with nothing to hang on.
        const where = anchor.id === END ? undefined : at.get(anchor.id);
        g = { id: group, anchor: where ?? 'end', originX: r1(anchor.originX), strokes: [] };
        groups.set(group, g);
      }
      g.strokes.push(s);
    } else if (b.body.type === 'highlight') {
      const { item } = (b as BlockOf<'highlight'>).body.value;
      if (!item.value || item.deletedLength) continue;
      const v = item.value;
      if (!v.rectangles.length) continue;
      // By its colour code: a Paper Pro writes a highlight's packed colour as opaque black, whatever its colour (the
      // owner's yellow and green highlights, codes 3 and 4, all `ff000000`). A packed colour that says one, kept.
      const named = COLOURS[colourName(v.color) ?? 'yellow'] ?? COLOURS.yellow!;
      const colour = v.colorRgba !== undefined && (v.colorRgba & 0xffffff) !== 0 ? hex(v.colorRgba) : named;
      highlights.push({ id: key(item.itemId), text: v.text.text, colour, rects: v.rectangles.map((r) => ({ x: r1(r.x), y: r1(r.y), w: r1(r.width), h: r1(r.height) })) });
    }
  }
  const t = scene.text();
  const size = scene.paperSize;
  return {
    id: info.id,
    pdfPage: info.pdfPage,
    size: info.pdfPage === null && size ? { width: size[0], height: size[1] } : null,
    template: info.pdfPage === null ? info.template : null,
    strokes,
    groups: [...groups.values()],
    highlights,
    // Its characters' ids only where Kuraa's order of them is the library's (scene.ts): else read, not edited.
    text: t && paragraphs.length ? { x: t.x, y: t.y, width: t.width, paragraphs, ...(t.editable ? { chars, ids } : {}) } : null,
  };
}

/** A page with no file of its own (nothing on it yet): blank. */
export function blankPage(info: { id: string; pdfPage: number | null; template: string | null }): DrawnPage {
  return { id: info.id, pdfPage: info.pdfPage, size: null, template: info.pdfPage === null ? info.template : null, strokes: [], groups: [], highlights: [], text: null };
}
