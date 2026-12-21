import { describe, expect, it, vi } from 'vitest';
import type { FileChange, Json, WorkspaceContext } from '@kuraa-writer/host-kit';
import { commitChanges } from '../src/index.js';

const id = (n: number) => n.toString(16).padStart(40, '0');

/** A workspace's context as commitChanges reads it: one at a time, a kept store on this device, a history counted. */
function contextOn(store: Map<string, string>, history: Record<string, FileChange[]>) {
  const asked: string[][] = [];
  let tail: Promise<unknown> = Promise.resolve();
  const ctx = {
    serial: () => <T>(fn: () => T | Promise<T>) => {
      const run = tail.then(fn);
      tail = run.catch(() => undefined);
      return run;
    },
    kept: (name: string) => ({
      json: async () => (store.has(name) ? (JSON.parse(store.get(name)!) as Json) : null),
      setJson: async (v: Json) => void store.set(name, JSON.stringify(v)),
    }),
    history: {
      changes: async (ids: readonly string[]) => {
        asked.push([...ids]);
        return Object.fromEntries(ids.map((i) => [i, history[i] ?? []]));
      },
    },
  } as unknown as WorkspaceContext;
  return { ctx, asked };
}

describe('what each commit changed, kept between starts (0991)', () => {
  const history: Record<string, FileChange[]> = {
    [id(1)]: [{ from: null, to: 'a.md' }],
    [id(2)]: [{ from: 'a.md', to: 'b.md' }],
    [id(3)]: [{ from: null, to: 'c.md', copiedFrom: 'b.md' }],
  };

  it('a second start reads no commit again, only those made since; those no longer in the history let go of', async () => {
    const store = new Map<string, string>();
    const first = contextOn(store, history);
    const of1 = commitChanges(first.ctx);
    const got1 = await of1([id(1), id(2)], { whole: true });
    expect(got1(id(2))).toEqual([{ from: 'a.md', to: 'b.md' }]);
    expect(first.asked).toEqual([[id(1), id(2)]]);
    of1.close();
    await vi.waitFor(() => expect(store.size).toBe(1));

    // The host started again: what was read is kept, only the new commit is read.
    const second = contextOn(store, history);
    const of2 = commitChanges(second.ctx);
    const got2 = await of2([id(1), id(2), id(3)], { whole: true });
    expect(second.asked).toEqual([[id(3)]]);
    expect(got2(id(1))).toEqual([{ from: null, to: 'a.md' }]);
    expect(got2(id(3))).toEqual([{ from: null, to: 'c.md', copiedFrom: 'b.md' }]);
    expect(of2.known([id(1), id(2), id(3)])).toBe(true);

    // The first commit no longer in the history (rewritten): let go of as what is kept is written.
    await of2([id(2), id(3)], { whole: true });
    of2.close();
    await vi.waitFor(() => expect(Object.keys((JSON.parse(store.get('changes')!) as { commits: object }).commits).sort()).toEqual([id(2), id(3)]));
    const third = contextOn(store, history);
    await commitChanges(third.ctx)([id(2), id(3)], { whole: true });
    expect(third.asked).toEqual([]);
  });

  it('what another version kept is read anew', async () => {
    const store = new Map([['changes', JSON.stringify({ version: 0, commits: { [id(1)]: [{ from: null, to: 'old.md' }] } })]]);
    const { ctx, asked } = contextOn(store, history);
    const got = await commitChanges(ctx)([id(1)]);
    expect(asked).toEqual([[id(1)]]);
    expect(got(id(1))).toEqual([{ from: null, to: 'a.md' }]);
  });
});
