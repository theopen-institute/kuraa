// What goes to and from libgit2's thread (wire.ts, 0370 step 1): under Bare a large plain value as JSON, given back as
// it was; anything JSON would change, and everything under Node, as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { carried, landed } from '../src/wire.js';

const asBare = () => Object.assign(globalThis, { Bare: {} });
afterEach(() => {
  delete (globalThis as { Bare?: unknown }).Bare;
});

const listing = Array.from({ length: 500 }, (_, i) => ({ path: `notes/n${i}.md`, oid: 'a'.repeat(40), mode: 0o100644, size: i, ok: true, gone: null }));
const through = (v: unknown) => landed(structuredClone(carried(v)));

describe('a value carried to and from libgit2’s thread (0370)', () => {
  it('goes as JSON under Bare where it is large and plain, and comes back the same', () => {
    asBare();
    expect('json' in carried(listing)).toBe(true);
    expect(through(listing)).toEqual({ value: listing, plain: true });
    // An object's property left undefined is left out, as a reader finds it either way.
    const withUnset = Array.from({ length: 300 }, (_, i) => ({ path: `p${i}`, note: undefined }));
    expect((through(withUnset).value as { note?: string }[])[0]!.note).toBeUndefined();
  });

  it('goes as it is where JSON would change it, or gains nothing', () => {
    asBare();
    const big = (extra: unknown) => [...listing, extra];
    for (const v of [big(new Uint8Array([1, 2])), big(new Date(0)), big(new Map()), big(Number.NaN), big(Infinity), big(undefined), big(() => 1), big(new (class Thing {})()), big(10n)]) {
      expect('value' in carried(v)).toBe(true);
    }
    expect('value' in carried(listing.slice(0, 5))).toBe(true);
    expect('value' in carried('a long string'.repeat(1000))).toBe(true);
    expect(through(new Uint8Array([1, 2]))).toEqual({ value: new Uint8Array([1, 2]), plain: false });
  });

  it('goes as it is under Node', () => {
    expect(carried(listing)).toEqual({ value: listing });
  });
});
