// Memory short (0401): the index let go of, kept on the disk, and read back at the next search: the same answers, with
// what changed meanwhile, and only the files changed read again.
import { describe, expect, it } from 'vitest';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import { WorkspaceIndex } from '../src/workspace.js';

function workspace(files: Record<string, string>) {
  const store = new Map<string, unknown>();
  const reads: string[] = [];
  const ctx = {
    list: async () => Object.keys(files),
    belongsTo: () => null,
    live: async () => null,
    read: async (p: string) => {
      reads.push(p);
      return files[p] ?? null;
    },
    shownText: async () => null,
    fields: async () => ({}),
    typeOf: () => undefined,
    log: () => undefined,
    kept: (k: string) => ({
      json: async () => store.get(k) ?? null,
      setJson: async (v: unknown) => void store.set(k, v),
    }),
    // The part's queue, as the host keeps it: each once the one before has finished.
    serial: () => {
      let tail: Promise<unknown> = Promise.resolve();
      return <T>(fn: () => Promise<T>) => {
        const next = tail.then(fn, fn);
        tail = next.catch(() => undefined);
        return next;
      };
    },
  } as unknown as WorkspaceContext;
  return { ctx, store, reads };
}

const found = async (index: WorkspaceIndex, q: string) => (await index.search(q)).files.map((f) => f.path).sort();

describe('the index when memory is short (0401)', () => {
  it('is kept, let go of, and read back with what changed meanwhile', async () => {
    const files: Record<string, string> = { 'a.md': 'The lugworm casts on the sand.\n', 'b.md': 'A heron waits.\n' };
    const { ctx, store, reads } = workspace(files);
    const index = new WorkspaceIndex(ctx);
    expect(await found(index, 'lugworm')).toEqual(['a.md']);

    await index.letGo();
    // Kept on the disk as it was let go of.
    expect(store.size).toBe(1);

    // Changed while it was away: written here, and on the disk.
    files['b.md'] = 'A heron and a lugworm.\n';
    index.saved('b.md', files['b.md']);
    reads.length = 0;

    // Only the file that changed read again (a search reads only the files it finds, for their lines).
    expect(await found(index, 'heron')).toEqual(['b.md']);
    expect(reads.filter((p) => p === 'a.md')).toEqual([]);
    expect(await found(index, 'lugworm')).toEqual(['a.md', 'b.md']);
    await index.close();
  });

  it('is read again whole where what was kept cannot be read', async () => {
    const files: Record<string, string> = { 'a.md': 'The lugworm casts on the sand.\n' };
    const { ctx, store } = workspace(files);
    const index = new WorkspaceIndex(ctx);
    expect(await found(index, 'lugworm')).toEqual(['a.md']);
    await index.letGo();
    store.clear();
    expect(await found(index, 'lugworm')).toEqual(['a.md']);
    await index.close();
  });
});
