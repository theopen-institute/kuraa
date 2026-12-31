// A set's file changed on two devices at once, merged by its settings (docs/decisions/1087-a-sets-file-merged-by-its-settings.md),
// never left with marks: what one side alone changed is taken, and of one setting changed on both, the later change's.
// A property is met by its key, a view by its type; a sort is one setting, a condition by its key and how it compares.
//
// The same bytes on every device from the same three versions and the same two sides: a change to what comes out of
// this for the same ones bumps the type's `version` (./index.ts).
import { isMap, parseDocument, type Document } from 'yaml';
import type { MergeResult, MergeSide } from '@kuraa-writer/feature-kit';
import { mergeLines } from '@kuraa-writer/feature-kit/workspace';
import { settled, viewType } from './set.js';

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v);
/** A value as text, its settings in order of their names: alike whatever order they were written in. */
const said = (v: unknown): string => JSON.stringify(v, (_, w: unknown) => (isObject(w) ? Object.fromEntries(Object.entries(w).sort(([p], [q]) => (p < q ? -1 : 1))) : w)) ?? '';
const same = (x: unknown, y: unknown) => said(x) === said(y);

/** Of two different choices, the one kept: the later side's; where neither is known to be, the first in the order of their text. */
type Later = (x: unknown, y: unknown) => 0 | 1;

/** One setting from three versions of it: undefined, not said. */
const pick = (o: unknown, x: unknown, y: unknown, later: Later): unknown => (same(x, y) || same(y, o) ? x : same(x, o) ? y : later(x, y) ? y : x);

/** A list's items by what each is met by, the second of a name apart from the first. */
function named(v: unknown, nameOf: (item: unknown) => string): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const item of Array.isArray(v) ? (v as unknown[]) : []) {
    const name = nameOf(item);
    let n = 0;
    while (out.has(`${n} ${name}`)) n++;
    out.set(`${n} ${name}`, item);
  }
  return out;
}

/**
 * A list merged by its items: each taken, changed or gone as `item` says, in the order of the side that changed the
 * order. One only a side has goes after what it has it after, and of two there, the later side's last.
 */
function mergeList(o: unknown, x: unknown, y: unknown, nameOf: (item: unknown) => string, item: Merge, later: Later): unknown {
  if (same(x, y) || same(y, o)) return x;
  if (same(x, o)) return y;
  const [from, a, b] = [named(o, nameOf), named(x, nameOf), named(y, nameOf)];
  const of = (m: Map<string, unknown>) => [...m.keys()].filter((k) => a.has(k) && b.has(k));
  const both = of(a);
  const order = [...(pick(of(from).length === both.length ? of(from) : undefined, both, of(b), later) as string[])];
  const last = later(x, y) ? [b, a] : [a, b];
  for (const side of last) {
    let after = -1;
    for (const k of side.keys()) {
      const at = order.indexOf(k);
      if (at >= 0) after = at;
      else order.splice(++after, 0, k);
    }
  }
  return order.map((k) => item(from.get(k), a.get(k), b.get(k), later)).filter((v) => v !== undefined);
}

type Merge = (o: unknown, x: unknown, y: unknown, later: Later) => unknown;

/** Settings merged one by one, each as `how` says of it, else whole; what is not settings on a side, whole. */
const mergeFields = (how: (field: string) => Merge | undefined): Merge => (o, x, y, later) => {
  if (!isObject(x) || !isObject(y)) return pick(o, x, y, later);
  const from = isObject(o) ? o : {};
  const out: Fields = {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    const v = (how(k) ?? pick)(from[k], x[k], y[k], later);
    if (v !== undefined) out[k] = v;
  }
  return out;
};

const field = (v: unknown, k: string): string => said(isObject(v) ? v[k] : v);
const options: Merge = (o, x, y, later) => (Array.isArray(x) && Array.isArray(y) ? mergeList(o, x, y, said, pick, later) : pick(o, x, y, later));
const conditions: Merge = (o, x, y, later) => (Array.isArray(x) && Array.isArray(y) ? mergeList(o, x, y, (f) => `${field(f, 'key')} ${field(f, 'op')}`, pick, later) : pick(o, x, y, later));
const property = mergeFields((k) => (k === 'options' ? options : undefined));
const view = mergeFields((k) => (k === 'filter' ? conditions : undefined));
const viewName = (v: unknown) => (isObject(v) && v.type !== undefined ? said(v.type) : said('list'));

/** What is shown in the list's place is one setting, said in the views: the kind shown, null the list. */
const shown = (views: unknown) => (Array.isArray(views) ? viewType(views.find((v) => viewType(v) !== null && isObject(v) && v.shown === true)) : null);

const views: Merge = (o, x, y, later) => {
  if (!Array.isArray(x) || !Array.isArray(y) || same(x, y) || same(x, o) || same(y, o)) return pick(o, x, y, later);
  const as = pick(shown(o), shown(x), shown(y), later);
  let one = false;
  return (mergeList(o, x, y, viewName, view, later) as unknown[]).map((v) => {
    if (viewType(v) === null || !isObject(v)) return v;
    const { shown: was, ...rest } = v;
    if (viewType(v) !== as || one) return was === true ? rest : v;
    one = true;
    return { ...rest, shown: true };
  });
};

const file = mergeFields((k) =>
  k === 'views' ? views : k === 'properties' ? (o, x, y, later) => (Array.isArray(x) && Array.isArray(y) ? mergeList(o, x, y, (p) => field(p, 'key'), property, later) : pick(o, x, y, later)) : undefined);

/** A set's file as YAML says it, a place with marks from before read as it is shown (1026); null where it is not one. */
function read(text: string): { doc: Document; says: Fields } | null {
  try {
    const doc = parseDocument(settled(text));
    if (doc.errors.length || !isMap(doc.contents)) return null;
    return { doc, says: doc.toJS() as Fields };
  } catch {
    return null;
  }
}

/** Two versions of a set's file made from `base`, merged by its settings; by its lines where a side is not one. */
export function mergeSet(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): MergeResult {
  try {
    return bySettings(base, a, b, sides) ?? mergeLines(base, a, b, sides);
  } catch {
    // YAML no set is written in (a name for a place, `&a`, that what refers to it was left without).
    return mergeLines(base, a, b, sides);
  }
}

function bySettings(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): MergeResult | null {
  const [x, y] = [read(a), read(b)];
  if (!x || !y) return null;
  const [at, bt] = [sides[0].changed, sides[1].changed];
  const later: Later = at !== undefined && bt !== undefined && at !== bt ? () => (bt > at ? 1 : 0) : (v, w) => (said(w) < said(v) ? 1 : 0);
  const merged = file(read(base)?.says, x.says, y.says, later) as Fields;
  // As lines where they come to the same, each side's comments with them; else the first side's file with what differs.
  const lines = mergeLines(base, a, b, sides);
  if (!lines.conflicts && same(read(lines.text)?.says, merged)) return lines;
  for (const k of new Set([...Object.keys(x.says), ...Object.keys(merged)])) {
    if (!(k in merged)) x.doc.delete(k);
    else if (!same(merged[k], x.says[k])) x.doc.set(k, x.doc.createNode(merged[k]));
  }
  return { text: x.doc.toString({ lineWidth: 0 }), conflicts: 0 };
}
