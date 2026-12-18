// Edits made in Kuraa written into a reMarkable page (decision 0252, step 3), as
// edits of the page's CRDT, never a page rewritten, as the spike found the tablet
// takes them (docs/spikes/remarkable/write.ts, three rounds on the owner's Paper Pro).
// Since 0277 on rmapi-js 15's blocks: still Kuraa's own writer, not the library's
// page editor (which numbers ids past the text's end, and has not been tried on a
// tablet).
//
// - Kuraa writes as an author of its own: one UUID for all Kuraa, named in the
//   page's authors and the document's (`.content`'s `cPages.uuids`), by the number
//   the document gives it.
// - Every id Kuraa makes is above every id on the page, whoever's (a Lamport
//   clock): the tablet silently drops a stroke or highlight numbered below its left
//   neighbour (the spike's first round). The text's end, as an anchor names it
//   (2^48 − 1), is no id, and is not counted.
// - A stroke is added at the end of the page's first layer; deleted, it is kept in
//   its place with no value and a deleted length of one, as the tablet deletes (it
//   rewrites that as a tombstone of its own when it next saves the page).
// - A highlight (step 4) is added there too, as the tablet keeps one on a Paper Pro: a
//   highlight item with its words, colour code and a rectangle a line, its offset in
//   the page's text left out (the tablet does not check it: the spike's second round).
// - A page with no file yet (nothing on it) is given one: the skeleton the tablet
//   writes (copied from another page of the document where there is one).
// - Typed text (step 5) is edited character by character, by the ids its characters
//   had when read: words inserted after a character (their right neighbour the one
//   after it then, as the tablet writes its own), a character deleted as the tablet
//   deletes one (its run split around it, it kept with no text and a deleted length of
//   one), a paragraph's style set as a value of its own, stamped later than any. The
//   runs are put in the text's order first (scene.ts), each split where another's
//   characters sit inside it, as the tablet writes a run read in parts. A page with no
//   typed text yet (0392: typed on in the Devices view) is given the text block the
//   tablet makes, where it puts it.
import { blocks as rm } from 'rmapi-js/lazy';
import type { PageEdit, PageTextEdit } from '@kuraa-writer/devices/contract';
import { COLOURS } from './ink.js';
import { COLOUR_CODES, END_ID, idOf, key, PEN_CODES, textUnits, type Block, type BlockOf, type CrdtId } from './scene.js';

/** Kuraa, as an author of reMarkable pages: one for every Kuraa, as `.content` writes a UUID. */
export const KURAA_AUTHOR = '4b757261-6100-4a5e-9c0d-3a7f1e2b5c61';

/** A UUID as a page file holds it: its first three fields' bytes the other way round (as `.content` and the page differ). */
export function pageForm(uuid: string): string {
  const h = uuid.replace(/-/g, '');
  const rev = (s: string) => s.match(/../g)!.reverse().join('');
  const x = rev(h.slice(0, 8)) + rev(h.slice(8, 12)) + rev(h.slice(12, 16)) + h.slice(16);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** A page's authors, by number, each UUID as `.content` writes it. */
export function authorsOf(blocks: readonly Block[]): Map<number, string> {
  const out = new Map<number, string>();
  for (const b of blocks) if (b.body.type === 'authorIds') for (const row of b.body.value) out.set(row.author, pageForm(rm.authorInstall(row)));
  return out;
}

/** The largest counter that is an id (the text's end, an anchor, is 2^48 − 1). */
const BIGGEST = 2n ** 40n;

/** The colour code nearest a CSS colour, among the tablet's pen colours (a highlighter's too: yellow, green, pink). */
function colourCode(css: string): number {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const want = /^#[0-9a-f]{6}$/i.test(css) ? rgb(css) : [0, 0, 0];
  let best = 0;
  let bestD = Infinity;
  for (const [code, name] of COLOUR_CODES) {
    const c = COLOURS[name];
    if (!c || code > 8 || name === 'grayOverlap') continue;
    const d = rgb(c).reduce((a, v, i) => a + (v - want[i]!) ** 2, 0);
    if (d < bestD) [best, bestD] = [code, d];
  }
  return best;
}

type TextItem = rm.SequenceItem<rm.TextRun>;
const isId = (v: unknown): v is CrdtId => !!v && typeof v === 'object' && typeof (v as CrdtId).author === 'number' && typeof (v as CrdtId).counter === 'bigint';
/** How many ids an item holds: its characters, a deletion's length, or one (a format code). */
const span = (it: TextItem) => (it.deletedLength ? it.deletedLength : it.value?.text.text ? it.value.text.text.length : 1);
/** Whether an item is live text (not erased, not a format code). */
const live = (it: TextItem) => !it.deletedLength && !!it.value && it.value.format === undefined && it.value.text.text.length > 0;
const plus = (id: CrdtId, n: number): CrdtId => ({ author: id.author, counter: id.counter + BigInt(n) });
const wire = (text: string): rm.WireString => ({ text, isAscii: 1 });

/** The largest counter of any id on the page, of any author: every id Kuraa makes is above it. */
function largestCounter(blocks: readonly Block[]): bigint {
  let max = 0n;
  const seen = new Set<object>();
  const walk = (v: unknown): void => {
    if (!v || typeof v !== 'object' || seen.has(v) || v instanceof Uint8Array) return;
    seen.add(v);
    if (isId(v) && v.counter < BIGGEST && v.counter > max) max = v.counter;
    const o = v as Record<string, unknown>;
    // A text item's characters are ids too: its first's counter onwards.
    if (isId(o.itemId) && o.value && typeof o.value === 'object' && 'text' in o.value) {
      const last = o.itemId.counter + BigInt(Math.max(0, span(o as unknown as TextItem) - 1));
      if (last < BIGGEST && last > max) max = last;
    }
    // A stroke's points hold no ids.
    for (const [k, x] of Object.entries(o)) if (k !== 'points') walk(x);
  };
  walk(blocks);
  return max;
}

/** A paragraph's style, as the number the tablet keeps (pages.ts reads them back). */
const STYLE_CODE: Record<string, number> = { plain: 1, heading: 2, bold: 3, bullet: 4, bullet2: 5, check: 6, checked: 7, numbered: 10 };
/** The byte the tablet writes before a style. */
const STYLE_MARKER = 17;

/**
 * A text's runs in its order (scene.ts), each split where it is not whole there: a part's left neighbour the character
 * before it in its run, its right the run's own, as the tablet writes a run read in parts.
 */
export function orderedRuns(items: readonly TextItem[]): TextItem[] {
  const at = new Map(textUnits(items).map((u, i) => [u.id, i]));
  const parts: { pos: number; item: TextItem }[] = [];
  for (const it of items) {
    const n = span(it);
    let from = 0;
    for (let k = 1; k <= n; k++) {
      if (k < n && at.get(key(plus(it.itemId, k)))! === at.get(key(plus(it.itemId, k - 1)))! + 1) continue;
      const len = k - from;
      const text = live(it) ? it.value!.text.text.slice(from, k) : undefined;
      parts.push({
        pos: at.get(key(plus(it.itemId, from)))!,
        item: from === 0 && k === n ? it : {
          itemId: plus(it.itemId, from),
          leftId: from === 0 ? it.leftId : plus(it.itemId, from - 1),
          rightId: it.rightId,
          deletedLength: it.deletedLength ? len : 0,
          ...(it.deletedLength ? {} : { value: text !== undefined ? { ...it.value!, text: wire(text) } : it.value! }),
        },
      });
      from = k;
    }
  }
  return parts.sort((a, b) => a.pos - b.pos).map((p) => p.item);
}

/**
 * A page's text items with an edit made to them: deletions first, then inserts in order, then styles; `mint(n)` gives n
 * ids in a row, above any on the page. The items are taken in the text's order. Returns the items and styles to write.
 */
export function editedText(items: readonly TextItem[], styles: readonly rm.TextStyle[], e: PageTextEdit, mint: (n: number) => CrdtId): { items: TextItem[]; styles: rm.TextStyle[] } {
  const list: TextItem[] = orderedRuns(items).map((it) => ({ ...it }));
  /** Where an id is: its item, and how far into it. */
  const find = (want: string): [number, number] | null => {
    const id = idOf(want);
    for (let i = 0; i < list.length; i++) {
      const it = list[i]!;
      const off = Number(id.counter - it.itemId.counter);
      if (it.itemId.author === id.author && off >= 0 && off < span(it)) return [i, off];
    }
    return null;
  };
  /** An item of live text split before `at`: the second part is the next item, its left the first's last character. */
  const split = (i: number, at: number) => {
    const it = list[i]!;
    if (!live(it) || at <= 0 || at >= it.value!.text.text.length) return;
    const t = it.value!.text.text;
    const first = { ...it, value: { ...it.value!, text: wire(t.slice(0, at)) } };
    const second = { ...it, itemId: plus(it.itemId, at), leftId: plus(it.itemId, at - 1), value: { ...it.value!, text: wire(t.slice(at)) } };
    list.splice(i, 1, first, second);
  };

  for (const d of e.deletes) {
    let at = find(d);
    if (!at) continue;
    if (!live(list[at[0]]!)) continue;
    if (at[1] > 0) {
      split(at[0], at[1]);
      at = [at[0] + 1, 0];
    }
    split(at[0], 1);
    const { value: _v, ...gone } = list[at[0]]!;
    list[at[0]] = { ...gone, deletedLength: 1 };
  }

  /** The ids each insert made, for a later insert or a style to name (`new:<insert>:<character>`). */
  const made: string[][] = [];
  const resolve = (s: string): string => {
    const m = /^new:(\d+):(\d+)$/.exec(s);
    if (!m) return s;
    const id = made[Number(m[1])]?.[Number(m[2])];
    if (!id) throw new Error(`No such new character: ${s}.`);
    return id;
  };
  for (const ins of e.inserts) {
    if (!ins.text) {
      made.push([]);
      continue;
    }
    let pos = 0;
    let left: CrdtId = END_ID;
    if (ins.after !== null) {
      const after = resolve(ins.after);
      const at = find(after);
      if (!at) throw new Error('The text changed so that this cannot be placed: read it again.');
      split(at[0], at[1] + 1);
      pos = at[0] + 1;
      left = idOf(after);
    }
    const right = list[pos]?.itemId ?? END_ID;
    const first = mint(ins.text.length);
    list.splice(pos, 0, { itemId: first, leftId: left, rightId: right, deletedLength: 0, value: { text: wire(ins.text) } });
    made.push(Array.from({ length: ins.text.length }, (_, k) => key(plus(first, k))));
  }

  const out = styles.map((s) => ({ ...s }));
  for (const st of e.styles) {
    const code = STYLE_CODE[st.style];
    if (code === undefined) continue;
    const charId = idOf(resolve(st.paragraph));
    const style = { timestamp: mint(1), value: { marker: STYLE_MARKER, style: code } };
    const i = out.findIndex((s) => key(s.charId) === key(charId));
    if (i >= 0) out[i] = { ...out[i]!, style };
    else out.push({ charId, style });
  }
  return { items: list, styles: out };
}

/** A block of `body`, as the tablet writes one of its kind. */
const block = (minVersion: number, currentVersion: number, body: rm.BlockBody): Block => ({ reserved: 0, minVersion, currentVersion, body, tail: new Uint8Array() });

/** Where the tablet puts a page's typed text, and how wide: as every notebook page the owner's tablet wrote has it. */
const TEXT_BLOCK = { posX: -468, posY: 234, width: 936 };

/**
 * A text block put into a page that has none (a page typed on in the Devices view, 0392), as the tablet writes one: its
 * id the sequence's start, no characters yet, plain from its start (stamped by Kuraa), at the tablet's place and width,
 * after the scene's tree and before its nodes. Its place in `blocks`.
 */
function withTextBlock(blocks: Block[], mint: (n: number) => CrdtId): number {
  const text = block(1, 1, {
    type: 'rootText',
    value: {
      blockId: END_ID, items: [],
      styles: [{ charId: END_ID, style: { timestamp: mint(1), value: { marker: STYLE_MARKER, style: STYLE_CODE.plain! } } }],
      ...TEXT_BLOCK, stampedWidth: { timestamp: { author: 0, counter: 2n }, value: TEXT_BLOCK.width },
    },
  });
  const node = blocks.findIndex((b) => b.body.type === 'treeNode');
  let at = node;
  if (at < 0) {
    const tree = blocks.findLastIndex((b) => b.body.type === 'sceneTree');
    at = tree < 0 ? blocks.length : tree + 1;
  }
  blocks.splice(at, 0, text);
  return at;
}

/** A page's first layer: the group its root holds first (`Layer 1`). */
function firstLayer(blocks: readonly Block[]): CrdtId | null {
  for (const b of blocks) {
    if (b.body.type !== 'group') continue;
    const { parentId, item } = b.body.value;
    if (key(parentId) === key(rm.ROOT) && item.value && !item.deletedLength) return item.value;
  }
  return null;
}

/**
 * A stroke's points as the tablet keeps them: each as wide as the pen (in quarters of a unit: the tablet draws a stroke
 * as wide as its points say, and showed no difference for a stroke's `thicknessScale` alone, the owner trying Kuraa's
 * three widths), a steady pressure, the way it goes.
 */
function pointsOf(flat: number[], width: number): rm.PackedPoint[] {
  const quarters = Math.max(1, Math.round(width * 4));
  const out: rm.PackedPoint[] = [];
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
  const id = (author: number, counter: number): CrdtId => ({ author, counter: BigInt(counter) });
  const lww = <T>(value: T, ts = id(0, 0)) => ({ timestamp: ts, value });
  const keep = new Set(['authorIds', 'migrationInfo', 'pageInfo', 'sceneInfo']);
  const head: Block[] = from ? structuredClone(from.filter((b) => keep.has(b.body.type))) : [
    block(1, 1, { type: 'authorIds', value: [] }),
    block(1, 1, { type: 'migrationInfo', value: { migrationId: id(1, 1), isDevice: true } }),
    block(0, 1, { type: 'pageInfo', value: { loadsCount: 0, mergesCount: 0, textCharsCount: 0, textLinesCount: 0 } }),
  ];
  for (const b of head) if (b.body.type === 'pageInfo') Object.assign(b.body.value, { loadsCount: 0, mergesCount: 0, textCharsCount: 0, textLinesCount: 0 });
  return [
    ...head,
    block(1, 1, { type: 'sceneTree', value: { treeId: id(0, 11), nodeId: id(0, 0), isUpdate: true, parentId: id(0, 1) } }),
    block(1, 2, { type: 'treeNode', value: { nodeId: id(0, 1), label: lww(wire('')), visible: lww(true) } }),
    block(1, 2, { type: 'treeNode', value: { nodeId: id(0, 11), label: lww(wire('Layer 1'), id(0, 12)), visible: lww(true) } }),
    block(1, 1, { type: 'group', value: { parentId: id(0, 1), item: { itemId: id(0, 13), leftId: END_ID, rightId: END_ID, deletedLength: 0, value: id(0, 11) } } }),
  ];
}

/**
 * A page's blocks with the edits made to it (those for it alone), as Kuraa writes them, `author` being Kuraa's number
 * in the document. The page given is not changed. The ids of the strokes and highlights added, in order; a mark to
 * delete that is not there (gone meanwhile) is let be.
 */
export function editedPage(blocks: readonly Block[], edits: PageEdit[], author: number): { blocks: Block[]; added: string[] } {
  const out = [...blocks];
  // Kuraa among the page's authors.
  const at = out.findIndex((b) => b.body.type === 'authorIds');
  const was = at >= 0 ? (out[at] as BlockOf<'authorIds'>) : null;
  const mine = rm.authorId(pageForm(KURAA_AUTHOR), author);
  const rows = was?.body.value ?? [];
  const value = rows.some((r) => r.author === author) ? rows.map((r) => (r.author === author ? mine : r)) : [...rows, mine];
  const named = { ...(was ?? block(1, 1, { type: 'authorIds', value: [] })), body: { type: 'authorIds' as const, value } };
  if (at >= 0) out[at] = named;
  else out.unshift(named);

  let counter = largestCounter(out);
  /** `n` ids in a row, above every id on the page (the first given). */
  const mint = (n = 1): CrdtId => {
    const id = { author, counter: counter + 1n };
    counter += BigInt(n);
    return id;
  };
  const layer = firstLayer(out);
  const added: string[] = [];
  for (const e of edits) {
    if (e.kind === 'text') {
      let i = out.findIndex((b) => b.body.type === 'rootText');
      // A page with no typed text yet: given the text block the tablet makes, where it puts it.
      if (i < 0) i = withTextBlock(out, mint);
      const b = out[i] as BlockOf<'rootText'>;
      const t = editedText(b.body.value.items, b.body.value.styles, e, mint);
      out[i] = { ...b, body: { type: 'rootText', value: { ...b.body.value, items: t.items, styles: t.styles } } };
      // How many characters it has now, as the page says it.
      const info = out.findIndex((x) => x.body.type === 'pageInfo');
      const chars = t.items.reduce((n, it) => n + (live(it) ? it.value!.text.text.length : 0), 0);
      if (info >= 0) {
        const p = out[info] as BlockOf<'pageInfo'>;
        out[info] = { ...p, body: { type: 'pageInfo', value: { ...p.body.value, textCharsCount: chars } } };
      }
      continue;
    }
    if (e.kind === 'delete') {
      const i = out.findIndex((b) => (b.body.type === 'stroke' || b.body.type === 'highlight') && key(b.body.value.item.itemId) === e.id);
      const b = out[i] as BlockOf<'stroke'> | BlockOf<'highlight'> | undefined;
      if (!b || b.body.value.item.value === undefined || b.body.value.item.deletedLength) continue;
      const { value: _v, ...item } = b.body.value.item;
      out[i] = { ...b, body: { ...b.body, value: { ...b.body.value, item: { ...item, deletedLength: 1 } } } as rm.BlockBody };
      continue;
    }
    if (!layer) throw new Error('This page has no layer to draw on.');
    let left = END_ID;
    for (const b of out) {
      if ((b.body.type === 'stroke' || b.body.type === 'highlight' || b.body.type === 'group' || b.body.type === 'text') && key(b.body.value.parentId) === key(layer)) left = b.body.value.item.itemId;
    }
    const itemId = mint();
    if (e.kind === 'highlight') {
      out.push(block(1, 1, {
        type: 'highlight',
        value: {
          parentId: layer,
          item: { itemId, leftId: left, rightId: END_ID, deletedLength: 0, value: { length: e.text.length, color: colourCode(e.colour), text: wire(e.text), rectangles: e.rects.map((r) => ({ x: r.x, y: r.y, width: r.w, height: r.h })) } },
        },
      }));
      added.push(key(itemId));
      continue;
    }
    out.push(block(2, 2, {
      type: 'stroke',
      value: {
        parentId: layer,
        item: {
          itemId, leftId: left, rightId: END_ID, deletedLength: 0,
          value: {
            pen: PEN_CODES[e.pen] ?? PEN_CODES.ballpoint!, color: colourCode(e.colour),
            thicknessScale: 1, startingLength: 0,
            points: { type: 'packed', value: pointsOf(e.points, e.width) }, timestampId: { author: 0, counter: 1n },
          },
        },
      },
    }));
    added.push(key(itemId));
  }
  return { blocks: out, added };
}
