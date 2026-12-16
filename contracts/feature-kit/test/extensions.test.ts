// Components' own extension points (docs/decisions/0146-components-own-extension-points.md):
// the tokens, the checks, and how contributions are found and guarded.
import { describe, expect, it } from 'vitest';
import { FEATURE_ID, contribute, contributeOpened, contributionsTo, extendingProblem, contributionPoint, guarded, inUseWith, passedOver, pointKey, pointOwner, publisherOf, requiresLoop, type Extending } from '../src/index.js';

describe('extension points', () => {
  it('are named under their component, with a version from 1', () => {
    const p = contributionPoint<{ n: number }>('files.rows', 1);
    expect(pointKey(p)).toBe('files.rows@1');
    expect(Object.isFrozen(p)).toBe(true);
    expect(() => contributionPoint('rows', 1)).toThrow(/its component's id, a dot/);
    expect(() => contributionPoint('Files.rows', 1)).toThrow(/not a point's id/);
    expect(() => contributionPoint('files.rows', 0)).toThrow(/a whole number from 1/);
    expect(() => contributionPoint('files.rows', 1.5)).toThrow(/a whole number from 1/);
  });

  it('are named under a component from elsewhere too, its id with a publisher (0196)', () => {
    expect(FEATURE_ID.test('acme.wordcloud')).toBe(true);
    for (const id of ['acme.word.cloud', 'Acme.cloud', '.cloud', 'acme.', 'acme..cloud', 'acme.1cloud']) expect(FEATURE_ID.test(id), id).toBe(false);
    expect(publisherOf('acme.wordcloud')).toBe('acme');
    expect(publisherOf('annotations')).toBeNull();
    const shapes = contributionPoint('acme.wordcloud.shapes', 1);
    expect(pointOwner(shapes.id)).toBe('acme.wordcloud');
    expect(pointOwner('files.rows')).toBe('files');
    expect(extendingProblem({ id: 'acme.wordcloud', provides: [shapes] })).toBeNull();
    // Under another component of the same publisher, or the publisher alone: not its own.
    expect(extendingProblem({ id: 'acme.other', provides: [shapes] })).toMatch(/not under its own id/);
    expect(extendingProblem({ id: 'acme', provides: [shapes] })).toMatch(/not under its own id/);
    expect(() => contributionPoint('acme.word.cloud.shapes', 1)).toThrow(/not a point's id/);
  });

  it('are offered by a component only under its own id, once each', () => {
    const rows = contributionPoint('files.rows', 1);
    expect(extendingProblem({ id: 'files', provides: [rows, contributionPoint('files.rows', 2)] })).toBeNull();
    expect(extendingProblem({ id: 'nest', provides: [rows] })).toMatch(/not under its own id \(nest\.…\)/);
    expect(extendingProblem({ id: 'files', provides: [rows, contributionPoint('files.rows', 1)] })).toMatch(/files\.rows@1 twice/);
    expect(extendingProblem({ id: 'files', provides: [{ id: 'files.rows' } as never] })).toMatch(/not an extension point/);
    expect(extendingProblem({ id: 'nest', contributes: [{ point: 'files.rows', contribution: {} } as never] })).toMatch(/not an extension point/);
  });

  it('find a loop among what components require, and none where a required one is missing', () => {
    expect(requiresLoop([{ id: 'a', requires: ['b'] }, { id: 'b', requires: ['c'] }, { id: 'c' }])).toBeNull();
    expect(requiresLoop([{ id: 'a', requires: ['gone'] }])).toBeNull();
    expect(requiresLoop([{ id: 'a', requires: ['b'] }, { id: 'b', requires: ['c'] }, { id: 'c', requires: ['a'] }])).toEqual(['a', 'b', 'c', 'a']);
  });

  it('put a component in use only while every component it requires is, all the way down', () => {
    const requires: Record<string, string[]> = { c: ['b'], b: ['a'] };
    const on = new Set(['a', 'b', 'c']);
    const inUse = (id: string) => inUseWith(id, (x) => on.has(x), (x) => requires[x]);
    expect(['a', 'b', 'c'].filter(inUse)).toEqual(['a', 'b', 'c']);
    on.delete('a');
    expect(['a', 'b', 'c'].filter(inUse)).toEqual([]);
    // A required component that is not here is not on, so neither is what requires it.
    expect(inUseWith('x', (id) => id === 'x', () => ['missing'])).toBe(false);
  });
});

describe('contributions', () => {
  const ROWS = contributionPoint<{ badge(path: string): string | null; drop?(a: string): Promise<boolean> }>('files.rows', 1);

  it('are given in the order components are listed, only for the point and version asked', () => {
    const files: Extending = { id: 'files', provides: [ROWS] };
    const a: Extending = { id: 'a', contributes: [contribute(ROWS, { badge: () => 'A' })] };
    const b: Extending = { id: 'b', contributes: [contribute(contributionPoint<object>('files.rows', 2), {}), contribute(ROWS, { badge: () => 'B' })] };
    const got = contributionsTo(files, ROWS, [files, b, a], () => undefined);
    expect(got.map((c) => [c.from, c.value.badge('x')])).toEqual([['b', 'B'], ['a', 'A']]);
  });

  it('may be made from their component\'s own context, where it is open; passed over where none is given (0218)', () => {
    const files: Extending = { id: 'files', provides: [ROWS] };
    const made: string[] = [];
    const a: Extending = { id: 'a', contributes: [contributeOpened(ROWS, (ctx: { name: string }) => (made.push(ctx.name), { badge: () => ctx.name }))] };
    const b: Extending = { id: 'b', contributes: [contribute(ROWS, { badge: () => 'B' })] };
    // On the page: no context to make it from.
    expect(contributionsTo(files, ROWS, [a, b], () => undefined).map((c) => c.from)).toEqual(['b']);
    // Made from the context of the component it is from; not open: passed over.
    const opened = (from: string, make: (ctx: never) => unknown) => (from === 'a' ? make({ name: 'A here' } as never) : undefined);
    expect(contributionsTo(files, ROWS, [a, b], () => undefined, opened).map((c) => [c.from, c.value.badge('x')])).toEqual([['a', 'A here'], ['b', 'B']]);
    expect(made).toEqual(['A here']);
    expect(contributionsTo(files, ROWS, [a], () => undefined, () => undefined)).toEqual([]);
    // One that fails to be made: reported, passed over.
    const failed: string[] = [];
    const bad: Extending = { id: 'bad', contributes: [contributeOpened(ROWS, () => { throw new Error('no'); })] };
    expect(contributionsTo(files, ROWS, [bad], (from, e) => failed.push(`${from}: ${(e as Error).message}`), (_, make) => make(undefined as never))).toEqual([]);
    expect(failed).toEqual(['bad: no']);
  });

  it('are read only by the component that offers the point', () => {
    expect(() => contributionsTo({ id: 'nest' }, ROWS, [], () => undefined)).toThrow(/nest asks for the contributions to files\.rows@1, which it does not offer/);
  });

  it('cannot break their point: a function that throws or rejects says nothing, and is reported', async () => {
    const failed: string[] = [];
    const files: Extending = { id: 'files', provides: [ROWS] };
    const bad: Extending = {
      id: 'bad',
      contributes: [contribute(ROWS, { badge: () => { throw new Error('boom'); }, drop: async () => { throw new Error('later'); } })],
    };
    const [c] = contributionsTo(files, ROWS, [bad], (from, e) => failed.push(`${from}: ${(e as Error).message}`));
    expect(c!.value.badge('x')).toBeUndefined();
    expect(await c!.value.drop!('x')).toBeUndefined();
    expect(failed).toEqual(['bad: boom', 'bad: later']);
  });

  it('keep what is not a function, and a function contribution is guarded itself', () => {
    const self = { n: 2, twice(this: { n: number }) { return this.n * 2; } };
    const g = guarded(self, () => undefined);
    expect(g.n).toBe(2);
    expect(g.twice()).toBe(4);
    const failed: unknown[] = [];
    expect(guarded(() => { throw new Error('x'); }, (e) => failed.push(e))()).toBeUndefined();
    expect(failed).toHaveLength(1);
    expect(guarded('plain', () => undefined)).toBe('plain');
  });

  it('that no component here can use are said: a point offered by none, or not in its version', () => {
    const halves: Extending[] = [
      { id: 'files', provides: [contributionPoint('files.rows', 2)] },
      { id: 'old', contributes: [contribute(ROWS, { badge: () => null }), contribute(contributionPoint<object>('gone.x', 1), {})] },
    ];
    expect(passedOver(halves)).toEqual([
      { from: 'old', point: 'files.rows', version: 1, offered: [2] },
      { from: 'old', point: 'gone.x', version: 1, offered: [] },
    ]);
  });
});
