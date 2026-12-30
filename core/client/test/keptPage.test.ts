// The page kept for the next one as what it would start from changes, not only as it is left (1103).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import { forgetLast, lastOr, lastText } from '../src/lastAnswers.js';
import { useKeptPage, type ShownDocument } from '../src/keptPage.js';

const browser = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => browser.get(k) ?? null, setItem: (k: string, v: string) => void browser.set(k, v), removeItem: (k: string) => void browser.delete(k) });
vi.stubGlobal('document', new EventTarget());
vi.stubGlobal('window', new EventTarget());

const HERE = 'http://127.0.0.1:47213/w/notes';
const TREE = `${HERE}/api/tree?shown=1`;
const never = () => new Promise<unknown>(() => {});

/** A page showing `docs`: what the next one would start from, and its end. */
function page(docs: ShownDocument[]) {
  const shown = shallowRef(docs);
  const at = ref<string | null>(HERE);
  const scope = effectScope();
  scope.run(() => useKeptPage({ baseUrl: () => at.value, shown: () => shown.value }));
  return { shown, at, end: () => scope.stop() };
}
const doc = (o: Partial<ShownDocument> & { is?: string | null }): ShownDocument => ({ path: 'a.md', open: true, may: true, written: null, text: () => o.is ?? null, ...o });
/** What a next page finds, the one before having ended without a word. */
const next = () => {
  forgetLast();
  return lastText(HERE, 'a.md');
};

describe('the page kept as it changes (1103)', () => {
  beforeEach(() => {
    browser.clear();
    forgetLast();
  });

  it('keeps a document as it opens, and again as the host has written it, with no word of being left', async () => {
    const p = page([doc({ open: false })]);
    p.shown.value = [doc({ is: 'one' })];
    await nextTick();
    p.shown.value = [doc({ is: 'two', written: '2026-12-29T00:00:01Z' })];
    await nextTick();
    p.end();
    expect(next()).toBe('two');
  });

  it('leaves what was kept as it is while a document shown is still opening, told it is left too', async () => {
    const before = page([]);
    before.shown.value = [doc({ is: 'as it was' })];
    await nextTick();
    before.end();
    forgetLast();
    const p = page([doc({ open: false })]);
    await lastOr(TREE, async () => ({ files: ['a.md'] }));
    await nextTick();
    window.dispatchEvent(new Event('pagehide'));
    p.end();
    expect(next()).toBe('as it was');
  });

  it('keeps what the host answers as it answers, and nothing while there is no workspace to keep', async () => {
    const p = page([]);
    p.at.value = null;
    await lastOr(TREE, async () => ({ files: ['a.md'] }));
    await nextTick();
    expect(browser.size).toBe(0);
    p.at.value = HERE;
    await nextTick();
    p.end();
    forgetLast();
    expect(await lastOr(TREE, never)).toEqual({ files: ['a.md'] });
  });

  it('is asked nothing more once the page is gone', () => {
    const text = vi.fn(() => 'x');
    const p = page([doc({ text })]);
    p.end();
    window.dispatchEvent(new Event('pagehide'));
    expect(text).not.toHaveBeenCalled();
  });
});
