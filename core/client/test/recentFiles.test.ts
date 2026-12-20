// The files opened lately (0953): noted as shown, by workspace, most recent first and once, at most twenty; listed but
// for the one shown now and those the workspace no longer has; a store that refuses keeps nothing and breaks nothing.
import { describe, expect, it } from 'vitest';
import { RECENT_KEPT, RecentFiles } from '../src/recentFiles.js';

const memory = () => {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k) };
};

describe('files opened lately (0953)', () => {
  it('most recent first, once, by workspace; listed but for the one shown and those gone', () => {
    const store = memory();
    const r = new RecentFiles(() => store);
    for (const p of ['a.md', 'b.md', 'a.md', 'c.md']) r.shown('one', p);
    r.shown('two', 'z.md');
    expect(r.read('one')).toEqual(['c.md', 'a.md', 'b.md']);
    expect(r.read('two')).toEqual(['z.md']);
    expect(r.listed('one', 'c.md', (p) => p !== 'b.md')).toEqual(['a.md']);
  });

  it('keeps at most twenty, and nothing where the store refuses or holds something else', () => {
    const store = memory();
    const r = new RecentFiles(() => store);
    for (let i = 0; i < RECENT_KEPT + 5; i++) r.shown('w', `${i}.md`);
    expect(r.read('w')).toHaveLength(RECENT_KEPT);
    expect(r.read('w')[0]).toBe(`${RECENT_KEPT + 4}.md`);
    store.set('kuraa.recent:x', 'not json');
    expect(r.read('x')).toEqual([]);
    const refusing = new RecentFiles(() => ({ get: () => null, set: () => { throw new Error('full'); }, remove: () => undefined }));
    expect(() => refusing.shown('w', 'a.md')).not.toThrow();
  });
});
