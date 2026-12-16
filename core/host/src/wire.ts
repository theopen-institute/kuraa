// What goes between the host and libgit2's thread (repositoryThreaded.ts, libgitWorker.ts), carried quicker under Bare
// (0370 step 1). Bare copies a message between threads in JavaScript (bare-structured-clone walks the value and encodes
// it again), where Node uses V8's serializer: a listing of 5,000 entries took 165 ms for 20 calls under Bare, 98 under
// Node. As JSON text (V8's own JSON, a string copied once) it took 40. So, under Bare, a large value made only of what
// JSON carries as it is (plain objects and arrays, strings, finite numbers, booleans, null) goes as JSON text; any other
// (bytes, a Date, a Map, a small value) as it is, cloned. Under Node every value goes as it is.

/** Values smaller than this (strings, numbers and the like counted one each) gain nothing from JSON (measured). */
const AT_LEAST = 256;

const underBare = (): boolean => typeof (globalThis as { Bare?: unknown }).Bare !== 'undefined';

/**
 * How many values `v` holds, or -1 where JSON would not give it back as it is. An object's property that is
 * undefined is left out by JSON, which comes to the same for a reader (`o.p` is undefined either way); in an array
 * it would come back null, so it is not taken.
 */
function plainSize(v: unknown): number {
  switch (typeof v) {
    case 'string':
    case 'boolean':
      return 1;
    case 'number':
      return Number.isFinite(v) ? 1 : -1;
    case 'object': {
      if (v === null) return 1;
      let n = 1;
      if (Array.isArray(v)) {
        for (const x of v) {
          const s = x === undefined ? -1 : plainSize(x);
          if (s < 0) return -1;
          n += s;
        }
        return n;
      }
      const proto = Object.getPrototypeOf(v) as unknown;
      if (proto !== Object.prototype && proto !== null) return -1;
      for (const k in v) {
        const x = (v as Record<string, unknown>)[k];
        if (x === undefined) continue;
        const s = plainSize(x);
        if (s < 0) return -1;
        n += s;
      }
      return n;
    }
    default:
      return -1;
  }
}

/** A value as it goes: `{ json }` where JSON carries it quicker (under Bare, large and plain), else `{ value }`. */
export function carried(value: unknown): { value: unknown } | { json: string } {
  if (underBare() && value !== null && typeof value === 'object' && plainSize(value) >= AT_LEAST) return { json: JSON.stringify(value) };
  return { value };
}

/** A value as it came (`carried`'s): parsed, and whether it was JSON (so it holds no bytes to make Buffers of). */
export function landed(m: { value?: unknown; json?: string }): { value: unknown; plain: boolean } {
  return m.json !== undefined ? { value: JSON.parse(m.json) as unknown, plain: true } : { value: m.value, plain: false };
}
