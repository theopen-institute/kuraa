// The core's two files about features (.kuraa/features.json, .kuraa/companions.json, 0189):
// how they are written, the same bytes on every device, and how two versions of one
// are merged, as JSON rather than line by line. Merged as lines, two devices turning
// on different features at once made a conflict, its markers left the file no longer
// JSON, and every feature went back to its default until someone mended it by hand.
import { COMPANION_SUFFIX, COMPANIONS_FILE, FEATURE_ID, FEATURES_FILE, SLOTS_KEY } from '@kuraa-writer/feature-kit/host';
import type { MergeResult } from '@kuraa-writer/kernel';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** JSON with its keys in order, two spaces: every device writes the same bytes. */
export function stable(v: unknown): string {
  const sort = (x: unknown): unknown => (Array.isArray(x) ? x.map(sort) : isObject(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort(x[k])])) : x);
  return `${JSON.stringify(sort(v), null, 2)}\n`;
}

/** A file's text as JSON, or undefined where it is not JSON (an empty or missing file is `{}`). */
function parse(text: string): unknown {
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

const same = (a: unknown, b: unknown) => stable(a ?? null) === stable(b ?? null);

/**
 * One value from three: what either side changed, or the first side's where both
 * changed it differently (the sides are in the same order on every device, so
 * every device takes the same one). Undefined: there is none.
 */
function pick(base: unknown, a: unknown, b: unknown): unknown {
  if (same(a, b)) return a;
  if (same(a, base)) return b;
  return a;
}

/**
 * .kuraa/features.json merged by feature and by setting: each feature's `on` and
 * each of its settings taken from the side that changed it. An entry missing is
 * the feature as it is by default, and an entry left empty is dropped, as the
 * host writes them. The workspace's slots (`$slots`, 0417 §7) are merged so too,
 * by slot. Null where a side is not JSON: merged as lines, as before.
 */
export function mergeFeaturesFile(base: string, a: string, b: string): MergeResult | null {
  const [o, x, y] = [parse(base), parse(a), parse(b)];
  if (!isObject(x) || !isObject(y)) return null;
  const from = isObject(o) ? o : {};
  const entry = (file: Record<string, unknown>, id: string) => (isObject(file[id]) ? file[id] : {});
  const out: Record<string, Record<string, unknown>> = {};
  const ids = new Set([...Object.keys(from), ...Object.keys(x), ...Object.keys(y)]);
  for (const id of ids) {
    // Whatever is not a feature's entry or the slots (a key of another kind) as either side has it.
    if (!(FEATURE_ID.test(id) || id === SLOTS_KEY) || (!isObject(x[id]) && x[id] !== undefined) || (!isObject(y[id]) && y[id] !== undefined)) {
      const v = pick(from[id], x[id], y[id]);
      if (v !== undefined) (out as Record<string, unknown>)[id] = v;
      continue;
    }
    const [eo, ex, ey] = [entry(from, id), entry(x, id), entry(y, id)];
    const merged: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(eo), ...Object.keys(ex), ...Object.keys(ey)])) {
      const v = pick(eo[key], ex[key], ey[key]);
      if (v !== undefined) merged[key] = v;
    }
    if (Object.keys(merged).length) out[id] = merged;
  }
  return { text: stable(out), conflicts: 0 };
}

/**
 * .kuraa/companions.json merged: every suffix either side records (a suffix is
 * only ever added, so that every host keeps companions with their documents).
 * Null where a side is not JSON: merged as lines, as before.
 */
export function mergeCompanionsFile(_base: string, a: string, b: string): MergeResult | null {
  const [x, y] = [parse(a), parse(b)];
  if (!isObject(x) || !isObject(y)) return null;
  const suffixes = (v: Record<string, unknown>) => (Array.isArray(v.suffixes) ? v.suffixes.filter((s): s is string => typeof s === 'string' && COMPANION_SUFFIX.test(s)) : []);
  return { text: stable({ ...x, ...y, suffixes: [...new Set([...suffixes(x), ...suffixes(y)])].sort() }), conflicts: 0 };
}

/** The core's own merge of a file about features, where `path` is one; null otherwise (or where it cannot: merged as lines). */
export function mergeFeatureFile(path: string, base: string, a: string, b: string): MergeResult | null {
  if (path === FEATURES_FILE) return mergeFeaturesFile(base, a, b);
  if (path === COMPANIONS_FILE) return mergeCompanionsFile(base, a, b);
  return null;
}
