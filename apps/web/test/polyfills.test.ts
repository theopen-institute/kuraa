// What the page fills in for Safari before 17.4 (0845): with the platform's own taken away, each polyfill answers as the
// platform's does, and none replaces one the platform has.
import { afterEach, describe, expect, it, vi } from 'vitest';

type Holder = Record<string, unknown>;
const NATIVE: [Holder, string][] = [
  [Promise as unknown as Holder, 'withResolvers'],
  [AbortSignal as unknown as Holder, 'any'],
  [Object as unknown as Holder, 'groupBy'],
  [Map as unknown as Holder, 'groupBy'],
];
const kept = NATIVE.map(([on, name]) => [on, name, Object.getOwnPropertyDescriptor(on, name)] as const);

/** The polyfills loaded afresh, the platform's own taken away first. */
async function filledIn(): Promise<void> {
  for (const [on, name] of NATIVE) delete on[name];
  vi.resetModules();
  await import('../src/polyfills.js');
}

afterEach(() => {
  for (const [on, name, d] of kept) if (d) Object.defineProperty(on, name, d);
});

describe('the page’s polyfills', () => {
  it('leaves the platform’s own in place', async () => {
    const own = Promise.withResolvers;
    vi.resetModules();
    await import('../src/polyfills.js');
    expect(Promise.withResolvers).toBe(own);
  });

  it('Promise.withResolvers gives a promise and what settles it', async () => {
    await filledIn();
    expect(Promise.withResolvers).not.toBe(kept[0]![2]!.value);
    const ok = Promise.withResolvers<number>();
    ok.resolve(3);
    await expect(ok.promise).resolves.toBe(3);
    const no = Promise.withResolvers<number>();
    no.reject(new Error('no'));
    await expect(no.promise).rejects.toThrow('no');
  });

  it('AbortSignal.any aborts with the first to abort, and at once for one aborted already', async () => {
    await filledIn();
    const a = new AbortController();
    const b = new AbortController();
    const either = AbortSignal.any([a.signal, b.signal]);
    expect(either.aborted).toBe(false);
    b.abort('b went');
    expect(either.aborted).toBe(true);
    expect(either.reason).toBe('b went');
    a.abort('a went');
    expect(either.reason).toBe('b went');
    const already = AbortSignal.any([new AbortController().signal, AbortSignal.abort('gone')]);
    expect(already.aborted).toBe(true);
    expect(already.reason).toBe('gone');
  });

  it('Object.groupBy and Map.groupBy group as the platform’s do', async () => {
    const items = [{ n: 1, k: 'odd' }, { n: 2, k: 'even' }, { n: 3, k: 'odd' }];
    const own = { object: Object.groupBy(items, (i) => i.k), map: Map.groupBy(items, (i) => i.n % 2) };
    await filledIn();
    const object = Object.groupBy(items, (i) => i.k);
    expect(Object.getPrototypeOf(object)).toBeNull();
    expect({ ...object }).toEqual({ ...own.object });
    expect([...Map.groupBy(items, (i) => i.n % 2)]).toEqual([...own.map]);
    expect(Object.groupBy(['a', 'b'], (_v, i) => i)).toEqual(Object.assign(Object.create(null), { 0: ['a'], 1: ['b'] }));
  });
});
