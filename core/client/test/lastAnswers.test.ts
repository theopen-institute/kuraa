import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetLast, isLast, keepLast, lastOr, lastText, onAnswered, onOtherwise, saidSame, type LeftDocument } from '../src/lastAnswers.js';

const browser = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => browser.get(k) ?? null, setItem: (k: string, v: string) => void browser.set(k, v), removeItem: (k: string) => void browser.delete(k) });

const HERE = 'http://127.0.0.1:47213/w/notes';
const TREE = `${HERE}/api/tree?shown=1`;

/** A page that asked for its files and was answered, then left with a document shown. */
async function left(files: unknown, docs: LeftDocument[] = []) {
  await lastOr(TREE, async () => files);
  keepLast(HERE, docs);
  forgetLast();
}

describe('the page started from what it last had (1100)', () => {
  beforeEach(() => {
    browser.clear();
    forgetLast();
  });

  it('answers at once as the host last did, once, and tells nothing where the host says the same', async () => {
    await left({ files: ['a.md'] });
    const otherwise = vi.fn();
    onOtherwise(otherwise);
    let answer = (_: unknown) => {};
    const first = await lastOr<{ files: string[] }>(TREE, () => new Promise((r) => (answer = r as typeof answer)));
    expect(first).toEqual({ files: ['a.md'] });
    expect(isLast(first)).toBe(true);
    answer({ files: ['a.md'] });
    await new Promise((r) => setTimeout(r, 0));
    expect(otherwise).not.toHaveBeenCalled();
    expect(await saidSame(first)).toBe(true);
    // Asked again: the host's own.
    const second = await lastOr(TREE, async () => ({ files: ['b.md'] }));
    expect(second).toEqual({ files: ['b.md'] });
    expect(isLast(second)).toBe(false);
  });

  it('has what asked ask again where the host answers otherwise, or not at all', async () => {
    for (const ask of [async () => ({ files: ['b.md'] }), async () => Promise.reject(new Error('gone'))]) {
      await left({ files: ['a.md'] });
      const otherwise = vi.fn();
      onOtherwise(otherwise);
      const first = await lastOr<{ files: string[] }>(TREE, ask);
      expect(first).toEqual({ files: ['a.md'] });
      expect(await saidSame(first)).toBe(false);
      await vi.waitFor(() => expect(otherwise).toHaveBeenCalledWith(TREE));
      browser.clear();
      forgetLast();
    }
  });

  it('keeps the documents shown, each given once', async () => {
    await left({}, [{ path: 'a.md', text: '# A\n', may: true }]);
    expect(lastText(HERE, 'b.md')).toBeNull();
    expect(lastText(HERE, 'a.md')).toBe('# A\n');
    expect(lastText(HERE, 'a.md')).toBeNull();
  });

  it('keeps who may change a document only where it is shown and could be changed', async () => {
    const of = (p: string) => `${HERE}/api/access?${new URLSearchParams({ path: p })}`;
    for (const p of ['my runs/a.md', 'b.md', 'c.md']) await lastOr(of(p), async () => ({ canWrite: true }));
    await left({}, [{ path: 'my runs/a.md', text: 'a', may: true }, { path: 'b.md', text: 'b', may: false }]);
    const never = () => new Promise<unknown>(() => {});
    expect(await lastOr(of('my runs/a.md'), never)).toEqual({ canWrite: true });
    for (const p of ['b.md', 'c.md']) expect(await Promise.race([lastOr(of(p), never), Promise.resolve('waited')])).toBe('waited');
  });

  it('says there is something to keep only where the host answers otherwise than was kept, or before', async () => {
    await left({ files: ['a.md'] });
    const answered = vi.fn();
    onAnswered(answered);
    await saidSame(await lastOr<object>(TREE, async () => ({ files: ['a.md'] })));
    await lastOr(TREE, async () => ({ files: ['a.md'] }));
    expect(answered).not.toHaveBeenCalled();
    await lastOr(TREE, async () => ({ files: ['b.md'] }));
    expect(answered).toHaveBeenCalledTimes(1);
  });

  it('keeps an answer it began from until the host has answered it: a page kept meanwhile has it still', async () => {
    await left({ files: ['a.md'] });
    const never = () => new Promise<unknown>(() => {});
    await lastOr(TREE, never);
    keepLast(HERE, []);
    forgetLast();
    expect(await lastOr(TREE, never)).toEqual({ files: ['a.md'] });
  });

  it('keeps nothing of a host elsewhere, nor of another workspace, nor more than there is room for', async () => {
    const away = 'https://kuraa.example.org/w/notes';
    await lastOr(`${away}/api/tree`, async () => ({ files: ['a.md'] }));
    keepLast(away, [{ path: 'a.md', text: 'x', may: true }]);
    expect(browser.size).toBe(0);

    await lastOr('http://127.0.0.1:47213/w/other/api/tree', async () => ({ files: ['o.md'] }));
    await left({ files: ['a.md'] });
    expect(await lastOr('http://127.0.0.1:47213/w/other/api/tree', async () => ({ files: ['new.md'] }))).toEqual({ files: ['new.md'] });

    keepLast(HERE, [{ path: 'a.md', text: 'x'.repeat(2_000_001), may: true }]);
    forgetLast();
    expect(lastText(HERE, 'a.md')).toBeNull();
  });
});
