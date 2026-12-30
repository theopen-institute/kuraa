// Annotations on a PDF kept at Zotero (0251), as Zotero's web API has them: an item of type `annotation` under the
// attachment, its place a JSON string (`annotationPosition`: the page from 0 and, for a highlight, its lines'
// rectangles, for ink its paths and width, in the PDF's own space), its order on the page a string
// (`annotationSortIndex`: page | offset | top). Zotero takes a key the client gives with version 0 and refuses it where
// it exists, so each annotation's key is made from the mark it is made from: written twice, from anywhere, it is made
// once. 0251's spike tried each of these against Zotero itself.
import { createHash } from 'node:crypto';
import type { PdfAnnotation } from '@kuraa-writer/references/contract';
import type { DrawnMark } from './pdf-marks.js';

/** The characters Zotero makes keys of: no 0, 1 or O. */
const KEY_CHARS = '23456789ABCDEFGHIJKLMNPQRSTUVWXYZ';

/** The key of the annotation made from a mark (its `from`): eight of Zotero's characters from a hash of it, the same each time. */
export function keyFor(from: string): string {
  const h = createHash('sha256').update(from).digest();
  let key = '';
  for (let i = 0; i < 8; i++) key += KEY_CHARS[h[i]! % KEY_CHARS.length];
  return key;
}

/** Zotero's eight annotation colours, as its reader offers them. */
export const ZOTERO_COLOURS = ['#ffd400', '#ff6666', '#5fb236', '#2ea8e5', '#a28ae5', '#e56eee', '#f19837', '#aaaaaa'] as const;

const rgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : null;
};

/** The one of Zotero's eight colours nearest a colour (hex), as a highlight there is one of them; yellow where it is no colour. */
export function nearestColour(hex: string): string {
  const c = rgb(hex);
  if (!c) return ZOTERO_COLOURS[0];
  let best: string = ZOTERO_COLOURS[0];
  let far = Infinity;
  for (const z of ZOTERO_COLOURS) {
    const [r, g, b] = rgb(z)!;
    // Weighted as the eye weighs them (a "redmean" distance): closer to how alike two colours look than plain RGB.
    const rm = (c[0] + r) / 2;
    const d = (2 + rm / 256) * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + (2 + (255 - rm) / 256) * (c[2] - b) ** 2;
    if (d < far) {
      far = d;
      best = z;
    }
  }
  return best;
}

const pad = (n: number, width: number) => String(Math.max(0, Math.floor(n))).padStart(width, '0');

/** Its place in the page's order, as Zotero writes it: page (5) | offset (6) | top (5). */
export const sortIndex = (a: DrawnMark) => `${pad(a.page, 5)}|${pad(a.order.offset, 6)}|${pad(a.order.top, 5)}`;

/**
 * What of an annotation Kuraa writes (on making it, and each time its mark changes): its kind, place, order, page
 * label, text, and its colour where given (a highlight's the nearest of Zotero's eight; ink's as drawn). Never its
 * comment or tags, which are Zotero's.
 */
export function written(a: DrawnMark): Record<string, unknown> {
  const position = a.kind === 'highlight'
    ? { pageIndex: a.page, rects: a.rects ?? [] }
    : { pageIndex: a.page, width: a.width ?? 1, paths: a.paths ?? [] };
  return {
    annotationType: a.kind,
    annotationPosition: JSON.stringify(position),
    annotationSortIndex: sortIndex(a),
    annotationPageLabel: a.pageLabel,
    ...(a.kind === 'highlight' ? { annotationText: a.text ?? '' } : {}),
    ...(a.colour ? { annotationColor: a.kind === 'highlight' ? nearestColour(a.colour) : a.colour.toLowerCase() } : {}),
  };
}

/** A new annotation on an attachment, made from a mark: its key, version 0, its parent, an empty comment and no tags. */
export function made(file: string, a: DrawnMark): Record<string, unknown> {
  return { key: keyFor(a.from), version: 0, itemType: 'annotation', parentItem: file, annotationComment: '', tags: [], annotationColor: nearestColour(a.colour ?? ''), ...written(a) };
}

/** An item Zotero gave, as an annotation Kuraa reads; null where it is not one. */
export function annotationOf(it: { key?: unknown; version?: unknown; data?: Record<string, unknown> }): PdfAnnotation | null {
  const d = it.data ?? {};
  if (d.itemType !== 'annotation' || typeof it.key !== 'string' || typeof it.version !== 'number') return null;
  let page = 0;
  const lies: Pick<PdfAnnotation, 'rects' | 'paths' | 'width'> = {};
  try {
    const p = JSON.parse(String(d.annotationPosition ?? '{}')) as { pageIndex?: unknown; rects?: unknown; paths?: unknown; width?: unknown };
    if (typeof p.pageIndex === 'number') page = p.pageIndex;
    const numbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n));
    if (Array.isArray(p.rects)) lies.rects = p.rects.filter((r): r is [number, number, number, number] => numbers(r) && r.length === 4);
    if (Array.isArray(p.paths)) lies.paths = p.paths.filter(numbers);
    if (typeof p.width === 'number') lies.width = p.width;
  } catch {
    // A place Zotero wrote that is not JSON: its page left at the first.
  }
  const kinds = ['highlight', 'underline', 'ink', 'note', 'text', 'image'] as const;
  const kind = kinds.find((k) => k === d.annotationType) ?? 'other';
  return {
    id: it.key, version: it.version, kind, page,
    colour: typeof d.annotationColor === 'string' ? d.annotationColor : '',
    comment: typeof d.annotationComment === 'string' ? d.annotationComment : '',
    ...(typeof d.annotationText === 'string' ? { text: d.annotationText } : {}),
    ...lies,
  };
}
