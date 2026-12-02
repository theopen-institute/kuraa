// Edits made in Kuraa written into a reMarkable page (decision 0252, step 3), as
// edits of the page's CRDT, never a page rewritten, as the spike found the tablet
// takes them (spikes/remarkable/write.ts, three rounds on the owner's Paper Pro):
//
// - Kuraa writes as an author of its own: one UUID for all Kuraa, named in the
//   page's authors and the document's (`.content`'s `cPages.uuids`), by the number
//   the document gives it.
// - Every id Kuraa makes is above every id on the page, whoever's (a Lamport
//   clock): the tablet silently drops a stroke or highlight numbered below its left
//   neighbour (the spike's first round).
// - A stroke is added at the end of the page's first layer; deleted, it is kept in
//   its place with no value and a deleted length of one, as the tablet deletes (it
//   rewrites that as a tombstone of its own when it next saves the page).
// - A highlight (step 4) is added there too, as the tablet keeps one on a Paper Pro: a
//   glyph item with its words, colour code and a rectangle a line, its offset in the
//   page's text left out (the tablet does not check it: the spike's second round).
// - A page with no file yet (nothing on it) is given one: the skeleton the tablet
//   writes (copied from another page of the document where there is one).
import { crdtKey, rmBrushes, rmColors } from 'rmapi-js';
import type { PageEdit } from '@kuraa/run-kit';
import { COLOURS } from './ink.js';
import type { RmScene as Scene } from './folder.js';

/** Kuraa, as an author of reMarkable pages: one for every Kuraa, as `.content` writes a UUID. */
export const KURAA_AUTHOR = '4b757261-6100-4a5e-9c0d-3a7f1e2b5c61';

/** A UUID as a page file holds it: its first three fields' bytes the other way round (as `.content` and the page differ). */
export function pageForm(uuid: string): string {
  const h = uuid.replace(/-/g, '');
  const rev = (s: string) => s.match(/../g)!.reverse().join('');
  const x = rev(h.slice(0, 8)) + rev(h.slice(8, 12)) + rev(h.slice(12, 16)) + h.slice(16);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

type Block = Scene['blocks'][number];
type Id = { authorId: number; counter: number };

/** The end of a CRDT sequence; and the largest counter that is an id (the text's end, an anchor, is 2^48 − 1). */
const END: Id = { authorId: 0, counter: 0 };
const BIGGEST = 2 ** 40;

/** The pens Kuraa draws with, by the names a page's strokes have (`DrawnPage`): the codes the tablet writes now. */
const PENS: Record<string, number> = {};
for (const [code, name] of Object.entries(rmBrushes) as [string, string][]) PENS[name] = Math.max(PENS[name] ?? 0, Number(code));

/** The colour code nearest a CSS colour, among the tablet's pen colours (a highlighter's too: yellow, green, pink). */
function colourCode(css: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const want = /^#[0-9a-f]{6}$/i.test(css) ? rgb(css) : [0, 0, 0];
  let best = 0;
  let bestD = Infinity;
  for (const [code, name] of Object.entries(rmColors) as [string, string][]) {
    const c = COLOURS[name];
    if (!c || Number(code) > 8 || name === 'grayOverlap') continue;
    const d = rgb(c).reduce((a, v, i) => a + (v - want[i]!) ** 2, 0);
    if (d < bestD) [best, bestD] = [Number(code), d];
  }
  return best;
}

/** The largest counter of any id on the page, of any author: every id Kuraa makes is above it. */
function largestCounter(blocks: readonly Block[]): number {
  let max = 0;
  const seen = new Set<object>();
  const walk = (v: unknown): void => {
    if (!v || typeof v !== 'object' || seen.has(v) || v instanceof Uint8Array) return;
    seen.add(v);
    const o = v as Record<string, unknown>;
    if (typeof o.authorId === 'number' && typeof o.counter === 'number' && o.counter < BIGGEST) max = Math.max(max, o.counter);
    // A text item's characters are ids too: its first's counter onwards.
    if (o.itemId && typeof o.value === 'string') max = Math.max(max, (o.itemId as Id).counter + Math.max(0, o.value.length - 1));
    // A stroke's points hold no ids.
    for (const [k, x] of Object.entries(o)) if (k !== 'points') walk(x);
    if (v instanceof Map) for (const x of v.values()) walk(x);
  };
  walk(blocks);
  return max;
}

const common = (minVersion: number, currentVersion: number) => ({ reserved: 0, minVersion, currentVersion, extraData: new Uint8Array() });

/** A page's first layer: the group its root holds first (`Layer 1`). */
function firstLayer(blocks: readonly Block[]): Id | null {
  for (const b of blocks) if (b.type === 'sceneGroupItem' && crdtKey(b.parentId) === '0:1' && b.item.value && !b.item.deletedLength) return b.item.value;
  return null;
}

/**
 * A stroke's points as the tablet keeps them: each as wide as the pen (in quarters of a unit: the tablet draws a stroke
 * as wide as its points say, and showed no difference for a stroke's `thicknessScale` alone, the owner trying Kuraa's
 * three widths), a steady pressure, the way it goes.
 */
function pointsOf(flat: number[], width: number) {
  const quarters = Math.max(1, Math.round(width * 4));
  const out: { x: number; y: number; speed: number; width: number; direction: number; pressure: number }[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const x = flat[i]!, y = flat[i + 1]!;
    const nx = flat[i + 2] ?? x, ny = flat[i + 3] ?? y;
    const turn = Math.atan2(ny - y, nx - x);
    out.push({ x, y, speed: 4, width: quarters, direction: Math.round((((turn + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)) * 255), pressure: 110 });
  }
  return out;
}

/**
 * A page for one with no file yet: the skeleton the tablet writes (authors, migration, page and scene information,
 * the root and `Layer 1`), copied from another page of the document where there is one (its scene information
 * carries more than is read); else made.
 */
export function blankScene(from: readonly Block[] | null): Block[] {
  const id = (authorId: number, counter: number) => ({ authorId, counter });
  const lww = <T>(value: T, ts = id(0, 0)) => ({ timestamp: ts, value });
  const keep = new Set(['authorIds', 'migrationInfo', 'pageInfo', 'sceneInfo']);
  const head = from ? (structuredClone(from.filter((b) => keep.has(b.type))) as Block[]) : [
    { type: 'authorIds', ...common(1, 1), authors: new Map<number, string>() },
    { type: 'migrationInfo', ...common(1, 1), migrationId: id(1, 1), isDevice: true },
    { type: 'pageInfo', ...common(0, 1), loadsCount: 0, mergesCount: 0, textCharsCount: 0, textLinesCount: 0 },
  ] as Block[];
  for (const b of head) if (b.type === 'pageInfo') Object.assign(b, { loadsCount: 0, mergesCount: 0, textCharsCount: 0, textLinesCount: 0 });
  return [
    ...head,
    { type: 'sceneTree', ...common(1, 1), treeId: id(0, 11), nodeId: id(0, 0), isUpdate: true, parentId: id(0, 1) },
    { type: 'treeNode', ...common(1, 2), nodeId: id(0, 1), label: lww(''), visible: lww(true) },
    { type: 'treeNode', ...common(1, 2), nodeId: id(0, 11), label: lww('Layer 1', id(0, 12)), visible: lww(true) },
    { type: 'sceneGroupItem', ...common(1, 1), parentId: id(0, 1), item: { itemId: id(0, 13), leftId: END, rightId: END, deletedLength: 0, value: id(0, 11) } },
  ] as Block[];
}

/**
 * A page's blocks with the edits made to it (those for it alone), as Kuraa writes them, `author` being Kuraa's number
 * in the document. The page given is not changed. The ids of the strokes and highlights added, in order; a mark to
 * delete that is not there (gone meanwhile) is let be.
 */
export function editedPage(blocks: readonly Block[], edits: PageEdit[], author: number): { blocks: Block[]; added: string[] } {
  const out = [...blocks];
  // Kuraa among the page's authors.
  const at = out.findIndex((b) => b.type === 'authorIds');
  const authors = at >= 0 && out[at]!.type === 'authorIds' ? new Map(out[at]!.authors) : new Map<number, string>();
  authors.set(author, pageForm(KURAA_AUTHOR));
  const named = { type: 'authorIds', ...common(1, 1), ...(at >= 0 ? out[at] : {}), authors } as Block;
  if (at >= 0) out[at] = named;
  else out.unshift(named);

  let counter = largestCounter(out);
  const mint = (): Id => ({ authorId: author, counter: ++counter });
  const layer = firstLayer(out);
  const added: string[] = [];
  for (const e of edits) {
    if (e.kind === 'delete') {
      const i = out.findIndex((b) => 'item' in b && crdtKey(b.item.itemId) === e.id);
      const b = out[i];
      if (!b || !('item' in b) || b.item.value === undefined || b.item.deletedLength) continue;
      out[i] = { ...b, item: { ...b.item, value: undefined, deletedLength: 1 } } as Block;
      continue;
    }
    if (!layer) throw new Error('This page has no layer to draw on.');
    let left = END;
    for (const b of out) if ('parentId' in b && 'item' in b && crdtKey(b.parentId) === crdtKey(layer)) left = b.item.itemId;
    const itemId = mint();
    if (e.kind === 'highlight') {
      out.push({
        type: 'sceneGlyphItem', ...common(1, 1), parentId: layer,
        item: { itemId, leftId: left, rightId: END, deletedLength: 0, value: { length: e.text.length, color: colourCode(e.colour) as never, text: e.text, rectangles: e.rects } },
      } as Block);
      added.push(crdtKey(itemId));
      continue;
    }
    out.push({
      type: 'sceneLineItem', ...common(2, 2), parentId: layer,
      item: {
        itemId, leftId: left, rightId: END, deletedLength: 0,
        value: {
          tool: (PENS[e.pen] ?? PENS.ballpoint!) as never, color: colourCode(e.colour) as never,
          thicknessScale: 1, startingLength: 0,
          points: pointsOf(e.points, e.width), timestampId: { authorId: 0, counter: 1 },
        },
      },
    } as Block);
    added.push(crdtKey(itemId));
  }
  return { blocks: out, added };
}
