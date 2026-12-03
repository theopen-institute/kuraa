// A reMarkable page's file (`.rm` version 6, the CRDT scene) as the component reads
// it (decision 0277): its blocks as rmapi-js 15 reads them, written back byte for
// byte, and what the readers (ink.ts, pages.ts, notebook.ts) and the writer (edit.ts)
// need of them that the library does not give.
//
// - Ids are said as they always were in Kuraa, `author:counter`, by the number the
//   page's author table gives its author (0277: kept in workspaces, as marks kept,
//   0251's links and 0252's linked text), not as the library's lasting ids.
// - The typed text's characters in order, each with its id: the library gives the
//   text, not its ids. Its runs are taken apart into one item an id (a run of n
//   characters holds n ids in a row; an erased run, its deleted length; an inline
//   format code, one), and sorted as the CRDT's sequences are: each after its left
//   neighbour and before its right, ties to the higher author, then the lower
//   counter (rmscene's reading of the tablet, as rmapi-js keeps it). The order is
//   checked against the library's own reading of the text (`Page.text()`) on every
//   read: where they differ, the text is read as the library reads it and cannot be
//   edited (`editable` false).
import { blocks as rm, Page, penTool } from 'rmapi-js/lazy';

export type Block = rm.Block;
export type Body = rm.BlockBody;
export type CrdtId = rm.CrdtId;
/** A block of one type, by its body's type. */
export type BlockOf<T extends Body['type']> = Block & { body: Extract<Body, { type: T }> };

/** An id as Kuraa says it: `author:counter`. */
export const key = (id: CrdtId): string => `${id.author}:${id.counter}`;
/** An id said as Kuraa says it, as the page holds it. */
export function idOf(s: string): CrdtId {
  const [a, c] = s.split(':');
  return { author: Number(a) || 0, counter: /^\d+$/.test(c ?? '') ? BigInt(c!) : 0n };
}

/** The end of a sequence, as an item's neighbour (`0:0`). */
export const END_ID: CrdtId = { author: 0, counter: 0n };

/** The tablet's colours by code, by the names Kuraa has always given them (rmapi-js 14's): two codes may name one. */
const COLOUR_NAMES: Record<number, string> = {
  0: 'black', 1: 'gray', 2: 'white', 3: 'yellow', 4: 'green', 5: 'pink', 6: 'blue', 7: 'red', 8: 'grayOverlap',
  9: 'highlight', 10: 'green', 11: 'cyan', 12: 'magenta', 13: 'yellow',
};
/** A colour code's name ('yellow'), where it has one. */
export const colourName = (code: number): string | undefined => COLOUR_NAMES[code];
/** Every colour code with a name. */
export const COLOUR_CODES: [number, string][] = Object.entries(COLOUR_NAMES).map(([c, n]) => [Number(c), n]);

/** A pen code's name ('ballpoint', 'highlighter'), as the library names it; 'pen' where it does not know it. */
export const penName = (code: number): string => penTool(code) ?? 'pen';
/** The pen codes the tablet writes now, by name: the larger of the two codes most pens have. */
export const PEN_CODES: Record<string, number> = (() => {
  const out: Record<string, number> = {};
  for (let code = 0; code < 32; code++) {
    const name = penTool(code);
    if (name) out[name] = Math.max(out[name] ?? 0, code);
  }
  return out;
})();

/** A stroke's points, whichever way the file keeps them: each its place, and its width (in quarters of a unit). */
export const pointsOf = (s: rm.Stroke): { x: number; y: number; width: number }[] => s.points.value;

/** A character of typed text, in order, with its id; a format code or an erased character has no text. */
export interface TextUnit { id: string; char: string | null }

/** A page's typed text, read: its box, its characters in order, the paragraph styles by the character before each. */
export interface TypedText {
  x: number;
  y: number;
  width: number;
  /** Every id of the text in order, erased characters and format codes too (with no text). */
  units: TextUnit[];
  /** Each paragraph's style code, by the id of the character before it (its newline; the first's, `0:0`). */
  styles: Map<string, number>;
  /** Whether Kuraa's order agrees with the library's reading of the text, so the text may be edited by its ids. */
  editable: boolean;
}

/** A page read: its blocks, its typed text in order, its size; where its file is not version 6, nothing. */
export class Scene {
  readonly blocks: Block[];
  #text: TypedText | null | undefined;

  constructor(readonly page: rm.BlocksPage) {
    this.blocks = page.blocks;
  }

  /** A page's file read; null where it is not version 6 (an older page: not read). */
  static read(bytes: Uint8Array): Scene | null {
    try {
      return new Scene(rm.BlocksPage.read(bytes));
    } catch (e) {
      if ((e as Error).name === 'ReadError' || /version 6|header/i.test((e as Error).message)) return null;
      throw e;
    }
  }

  /** Blocks of one type, in the file's order. */
  of<T extends Body['type']>(type: T): BlockOf<T>[] {
    return this.blocks.filter((b): b is BlockOf<T> => b.body.type === type);
  }

  /** The page's size in its units, where it says. */
  get paperSize(): [number, number] | undefined {
    const info = this.of('sceneInfo')[0]?.body.value;
    return info?.paperSize ?? info?.paperSizeF64 ?? info?.stampedPaperSize?.value;
  }

  /** The page's typed text, in order; null where it has none. */
  text(): TypedText | null {
    if (this.#text !== undefined) return this.#text;
    const root = this.of('rootText')[0]?.body.value;
    if (!root) return (this.#text = null);
    const units = textUnits(root.items);
    const styles = new Map<string, number>();
    const stamps = new Map<string, CrdtId>();
    for (const s of root.styles) {
      const k = key(s.charId);
      const was = stamps.get(k);
      // The latest write of a register wins: counter first, then author.
      if (!was || s.style.timestamp.counter > was.counter || (s.style.timestamp.counter === was.counter && s.style.timestamp.author > was.author)) {
        stamps.set(k, s.style.timestamp);
        styles.set(k, s.style.value.style);
      }
    }
    const ours = units.map((u) => u.char ?? '').join('');
    let theirs: string | undefined;
    try {
      theirs = Page.fromBlocks(this.page).text()?.text;
    } catch {
      theirs = undefined;
    }
    return (this.#text = { x: root.posX, y: root.posY, width: root.width, units, styles, editable: theirs === undefined || theirs === ours });
  }
}

interface Unit { id: CrdtId; left: CrdtId; right: CrdtId; char: string | null }

/** A text's runs taken apart, one item an id: each character after the one before it in its run. */
function expand(items: readonly rm.SequenceItem<rm.TextRun>[]): Unit[] {
  const out: Unit[] = [];
  for (const it of items) {
    const text = it.deletedLength || !it.value ? null : it.value.text.text;
    // One id a UTF-16 unit, as the tablet counts them; a format code (no text), one.
    const n = it.deletedLength || (text ? text.length : 1);
    for (let k = 0; k < n; k++) {
      const at = (j: number): CrdtId => ({ author: it.itemId.author, counter: it.itemId.counter + BigInt(j) });
      out.push({
        id: at(k),
        left: k === 0 ? it.leftId : at(k - 1),
        right: k === n - 1 ? it.rightId : at(k + 1),
        char: text ? text[k]! : null,
      });
    }
  }
  return out;
}

/** The units of a text in the sequence's order (a topological sort, ties to the higher author, then lower counter). */
export function textUnits(items: readonly rm.SequenceItem<rm.TextRun>[]): TextUnit[] {
  const units = expand(items);
  const START = '\0start';
  const END = '\0end';
  const byKey = new Map(units.map((u) => [key(u.id), u]));
  const succ = new Map<string, string[]>([[START, []], [END, []]]);
  const indeg = new Map<string, number>([[START, 0], [END, 0]]);
  for (const k of byKey.keys()) {
    succ.set(k, []);
    indeg.set(k, 0);
  }
  const node = (id: CrdtId, fallback: string) => {
    const k = key(id);
    return (id.author === 0 && id.counter === 0n) || !byKey.has(k) ? fallback : k;
  };
  const edge = (from: string, to: string) => {
    succ.get(from)!.push(to);
    indeg.set(to, indeg.get(to)! + 1);
  };
  for (const u of units) {
    edge(node(u.left, START), key(u.id));
    edge(key(u.id), node(u.right, END));
  }
  /** Which of two ready goes first: the higher author, then the lower counter; the ends first and last. */
  const before = (a: string, b: string) => {
    if (a === START || b === END) return true;
    if (b === START || a === END) return false;
    const x = byKey.get(a)!.id, y = byKey.get(b)!.id;
    return x.author !== y.author ? x.author > y.author : x.counter < y.counter;
  };
  const ready = new Set([...indeg].filter(([, d]) => d === 0).map(([k]) => k));
  const order: TextUnit[] = [];
  const placed = new Set<string>();
  while (ready.size) {
    let best: string | undefined;
    for (const k of ready) if (best === undefined || before(k, best)) best = k;
    ready.delete(best!);
    placed.add(best!);
    const u = byKey.get(best!);
    if (u) order.push({ id: best!, char: u.char });
    for (const next of succ.get(best!) ?? []) {
      indeg.set(next, indeg.get(next)! - 1);
      if (indeg.get(next) === 0) ready.add(next);
    }
  }
  // A cycle (a damaged page): the rest in the file's order, so nothing is lost; the check against the library's
  // reading then says the text cannot be edited.
  for (const u of units) if (!placed.has(key(u.id))) order.push({ id: key(u.id), char: u.char });
  return order;
}
