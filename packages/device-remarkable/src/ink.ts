// Ink on a reMarkable page (decision 0181, step 3): strokes grouped into marks
// (those lying close together: a word, a circle, an underline, an arrow), each
// drawn as an SVG made here from the strokes' numbers alone, and placed on the
// page in fractions of its width.
//
// A stroke's points are in the page's own points at the tablet's resolution (229
// dots to the inch on a Paper Pro: 229/72 to a point), from the page's top
// centre, whatever the zoom it was written at or the screen it was shown on: the
// spike, against what the owner said they had marked (an underline under "who had
// been helped before spoke", a circle round "and some"), and two lines of theirs
// written unzoomed and zoomed, 456 and 444 units wide. A highlight's rectangles
// are in the same units. Another model may have another resolution (`dpi`).
// Strokes in a group anchored to typed text are relative to a character of it:
// drawn, but not placed (`box` null).
import { crdtKey, rmBrushes, rmColors } from 'rmapi-js';
import type { DeviceInk } from '@kuraa/run-kit';

/** A stroke's units to the inch, where nothing says otherwise: a Paper Pro's. */
export const DPI = 229;

/** How near strokes are to be one mark: their boxes this many units apart at most (about 4 mm on a Paper Pro). */
const NEAR = 36;

export interface Stroke {
  id: string;
  tool: number;
  color: number;
  thicknessScale: number;
  points: { x: number; y: number; width: number }[];
  /** In a group anchored to typed text: its points relative to the anchor, not the page. */
  anchored: boolean;
  /** The group it is in (its id), where it says. */
  group?: string;
}

/** The tablet's colours, as CSS has them. */
export const COLOURS: Record<string, string> = {
  black: '#000000', gray: '#7f7f7f', white: '#ffffff', yellow: '#f2d300', green: '#3faa4f', pink: '#e0408a',
  blue: '#2f6fd6', red: '#d63a2f', grayOverlap: '#7f7f7f', highlight: '#f2d300', cyan: '#3ab7c6', magenta: '#c43ab8',
};

/** A colour of the tablet's, as rmapi-js names it ('yellow', 'highlight'), as it is shown (hex); black where it is not known. */
export const hexOf = (name: string): string => COLOURS[name] ?? '#000000';
/** A stroke's colour as it is shown (hex). */
const strokeHex = (s: Stroke) => hexOf(rmColors[s.color as keyof typeof rmColors] ?? 'black');

const r1 = (n: number) => Math.round(n * 10) / 10;

interface Box { x0: number; y0: number; x1: number; y1: number }
const boxOf = (s: Stroke): Box => ({
  x0: Math.min(...s.points.map((p) => p.x)), y0: Math.min(...s.points.map((p) => p.y)),
  x1: Math.max(...s.points.map((p) => p.x)), y1: Math.max(...s.points.map((p) => p.y)),
});
const near = (a: Box, b: Box) => a.x0 - NEAR <= b.x1 && b.x0 - NEAR <= a.x1 && a.y0 - NEAR <= b.y1 && b.y0 - NEAR <= a.y1;

/** Whether a pen is an eraser's (its strokes are not drawn). */
export const isEraser = (tool: number) => /eraser|eraseArea/i.test(String(rmBrushes[tool as keyof typeof rmBrushes] ?? ''));

/** How wide a stroke is drawn, in the page's units: a point's width is in quarters of them (as rmscene and rmc read version-2 points). */
export const strokeWidth = (s: { thicknessScale: number; points: { width: number }[] }) =>
  r1(Math.max(1, (s.points.reduce((a, p) => a + p.width, 0) / Math.max(1, s.points.length) / 4) * (s.thicknessScale || 1)));

/**
 * The strokes drawn as an SVG: one path each, in its colour, as wide as its pen; nothing else in it. As wide as the
 * strokes, or, given `across`, as wide as that span too (a page's text, so where they were across it is kept).
 */
export function svgOf(strokes: Stroke[], across?: { x0: number; x1: number }): string {
  const ink = strokes.map(boxOf).reduce((a, x) => ({ x0: Math.min(a.x0, x.x0), y0: Math.min(a.y0, x.y0), x1: Math.max(a.x1, x.x1), y1: Math.max(a.y1, x.y1) }));
  const pad = 12;
  // Across a span, its edges are the drawing's (its pad outside them), unless ink goes past them.
  const b = across ? { ...ink, x0: Math.min(ink.x0, across.x0 + pad), x1: Math.max(ink.x1, across.x1 - pad) } : ink;
  const w = r1(b.x1 - b.x0 + 2 * pad);
  const h = r1(b.y1 - b.y0 + 2 * pad);
  const paths = strokes.map((s) => {
    const brush = rmBrushes[s.tool as keyof typeof rmBrushes];
    const highlighter = brush === 'highlighter' || brush === 'shader';
    const colour = strokeHex(s);
    const width = strokeWidth(s);
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${r1(p.x - b.x0 + pad)} ${r1(p.y - b.y0 + pad)}`).join('');
    return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${highlighter ? Math.max(width, 24) : width}" stroke-linecap="round" stroke-linejoin="round"${highlighter ? ' stroke-opacity="0.4"' : ''}/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${paths.join('')}</svg>`;
}

/**
 * Strokes as marks: those near one another (their boxes, or a chain of them) one mark, in the order they were first
 * drawn; an eraser's strokes left out. Anchored and unanchored strokes are never one mark.
 */
export function inkMarks(pageId: string, strokes: Stroke[], dpi = DPI): DeviceInk[] {
  const k = dpi / 72;
  const drawn = strokes.filter((s) => s.points.length && !isEraser(s.tool));
  const boxes = drawn.map(boxOf);
  const group = drawn.map((_, i) => i);
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i]!)));
  for (let i = 0; i < drawn.length; i++) {
    for (let j = i + 1; j < drawn.length; j++) {
      if (drawn[i]!.anchored === drawn[j]!.anchored && near(boxes[i]!, boxes[j]!)) group[find(i)] = find(j);
    }
  }
  const marks = new Map<number, number[]>();
  for (let i = 0; i < drawn.length; i++) marks.set(find(i), [...(marks.get(find(i)) ?? []), i]);
  return [...marks.values()].map((ids) => {
    const set = ids.map((i) => drawn[i]!);
    const b = ids.map((i) => boxes[i]!).reduce((a, x) => ({ x0: Math.min(a.x0, x.x0), y0: Math.min(a.y0, x.y0), x1: Math.max(a.x1, x.x1), y1: Math.max(a.y1, x.y1) }));
    const box = set[0]!.anchored ? null : { x: b.x0 / k, y: b.y0 / k, w: (b.x1 - b.x0) / k, h: (b.y1 - b.y0) / k };
    // Where each stroke lies, in points as `box` is (0251: written into a PDF reader's ink), where it is placed at all.
    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    const strokes = box
      ? set.map((s) => ({ points: s.points.map((p): [number, number] => [r3(p.x / k), r3(p.y / k)]), width: r3(strokeWidth(s) / k), colour: strokeHex(s) }))
      : undefined;
    return { kind: 'ink' as const, id: `${pageId}:${set[0]!.id}`, svg: svgOf(set), box, ...(strokes ? { strokes } : {}) };
  });
}

/** A page's strokes, as `inkMarks` takes them: from its scene's blocks, each knowing whether its group is anchored. */
export function strokesOf(blocks: readonly { type: string }[]): Stroke[] {
  const anchored = new Set<string>();
  for (const b of blocks) {
    const n = b as { type: string; nodeId?: Parameters<typeof crdtKey>[0]; anchor?: unknown };
    if (n.type === 'treeNode' && n.anchor && n.nodeId) anchored.add(crdtKey(n.nodeId));
  }
  const out: Stroke[] = [];
  for (const b of blocks) {
    const l = b as { type: string; parentId?: Parameters<typeof crdtKey>[0]; item?: { itemId: Parameters<typeof crdtKey>[0]; deletedLength: number; value?: { tool: number; color: number; thicknessScale: number; points: { x: number; y: number; width: number }[] } } };
    if (l.type !== 'sceneLineItem' || !l.item?.value || l.item.deletedLength) continue;
    const v = l.item.value;
    out.push({ id: crdtKey(l.item.itemId), tool: v.tool, color: v.color, thicknessScale: v.thicknessScale, points: v.points, anchored: !!l.parentId && anchored.has(crdtKey(l.parentId)), ...(l.parentId ? { group: crdtKey(l.parentId) } : {}) });
  }
  return out;
}
