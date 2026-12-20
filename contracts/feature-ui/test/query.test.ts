// What a component's part reads of the host (0524): through the page's one cache, under the host the page shows,
// never asked twice at once, once more after where asked again meanwhile; a list a page at a time.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import { onlineManager } from '@tanstack/vue-query';
import { useForHost, useForHostPages } from '../src/query.js';
import { pageQueryClient, showHost } from '../src/page-queries.js';

/** A promise and how to settle it. */
function later<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const scopes: ReturnType<typeof effectScope>[] = [];
function inScope<T>(fn: () => T): T {
  const s = effectScope();
  scopes.push(s);
  return s.run(fn)!;
}
afterEach(() => {
  for (const s of scopes.splice(0)) s.stop();
  pageQueryClient().clear();
});

describe('the page’s cache', () => {
  it('asks whatever the browser says of its network: a host on the device answers in airplane mode too (0985)', async () => {
    onlineManager.setOnline(false);
    try {
      const answer = await Promise.race([
        pageQueryClient().fetchQuery({ queryKey: ['offline-all-the-same'], queryFn: async () => 'answered' }),
        new Promise((r) => setTimeout(() => r('held back'), 300)),
      ]);
      expect(answer).toBe('answered');
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe('useForHost', () => {
  it('keeps each answer under the host the page shows: one asked of another never lands on this one', async () => {
    const a = {};
    const b = {};
    const host = shallowRef<object>(a);
    const stop = showHost(() => host.value);
    try {
      const asks: ReturnType<typeof later<string>>[] = [];
      const r = inScope(() => useForHost(['acme', 'thing'], () => {
        const l = later<string>();
        asks.push(l);
        return l.promise;
      }));
      await vi.waitFor(() => expect(asks).toHaveLength(1));
      host.value = b;
      await vi.waitFor(() => expect(asks).toHaveLength(2));
      // A's answer comes after B is shown: kept as A's, not shown.
      asks[0]!.resolve('from a');
      await nextTick();
      await new Promise((r) => setTimeout(r, 0));
      expect(r.value.value).toBeUndefined();
      asks[1]!.resolve('from b');
      await vi.waitFor(() => expect(r.value.value).toBe('from b'));
    } finally {
      stop();
    }
  });

  it('asks once for every part showing it, never twice at once, and once more after where asked again meanwhile', async () => {
    let running = 0;
    let most = 0;
    let n = 0;
    const gates: ReturnType<typeof later<void>>[] = [];
    const ask = async () => {
      running++;
      most = Math.max(most, running);
      const g = later<void>();
      gates.push(g);
      await g.promise;
      running--;
      return ++n;
    };
    const [one, two] = inScope(() => [useForHost(['acme', 'count'], ask), useForHost(['acme', 'count'], ask)]);
    await vi.waitFor(() => expect(gates).toHaveLength(1));
    // Asked again three times while it is being asked: one more, after it.
    const loads = [one.load(), two.load(), one.load()];
    gates[0]!.resolve();
    await vi.waitFor(() => expect(gates).toHaveLength(2));
    gates[1]!.resolve();
    await Promise.all(loads);
    expect(gates).toHaveLength(2);
    expect(most).toBe(1);
    expect(one.value.value).toBe(2);
    expect(two.value.value).toBe(2);
  });

  it('puts an answer in place for every part showing it', async () => {
    const [one, two] = inScope(() => [useForHost(['acme', 'set'], async () => 'asked'), useForHost(['acme', 'set'], async () => 'asked')]);
    await vi.waitFor(() => expect(one.value.value).toBe('asked'));
    one.set('changed here');
    await vi.waitFor(() => expect(two.value.value).toBe('changed here'));
  });

  it('asks nothing while not enabled, and shows a placeholder until the first answer', async () => {
    const on = shallowRef(false);
    const ask = vi.fn(async () => 'answer');
    const r = inScope(() => useForHost(['acme', 'later'], ask, { enabled: on, placeholder: () => 'shown before' }));
    await new Promise((res) => setTimeout(res, 10));
    expect(ask).not.toHaveBeenCalled();
    expect(r.value.value).toBe('shown before');
    expect(r.placeholder.value).toBe(true);
    on.value = true;
    await vi.waitFor(() => expect(r.value.value).toBe('answer'));
    expect(r.placeholder.value).toBe(false);
  });
});

describe('useForHostPages', () => {
  it('reads a page at a time, and asks every page so far again as one answer', async () => {
    const items = Array.from({ length: 7 }, (_, i) => i);
    const ask = vi.fn(async (start: number) => ({ items: items.slice(start, start + 3), total: items.length }));
    const r = inScope(() => useForHostPages(['acme', 'list'], ask, {
      first: 0,
      next: (_last, all) => {
        const had = all.reduce((n, p) => n + p.items.length, 0);
        return had < all[0]!.total ? had : undefined;
      },
    }));
    await vi.waitFor(() => expect(r.pages.value?.flatMap((p) => p.items)).toEqual([0, 1, 2]));
    await r.more();
    await r.more();
    expect(r.pages.value?.flatMap((p) => p.items)).toEqual(items);
    expect(r.hasMore.value).toBe(false);
    ask.mockClear();
    await r.load();
    expect(ask.mock.calls.map((c) => c[0])).toEqual([0, 3, 6]);
  });
});
