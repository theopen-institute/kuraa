// What a worker of libgit2's makes (a quarantine, a repository for merging) is known by a number of the worker's: a
// worker started again (the one before stopped) numbers on from the last, so that a handle from before names nothing
// there, never what another workspace has in flight (1000 B10).
import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Worker } from 'node:worker_threads';

// Each worker started, kept, so that the test can stop it as one that failed stops.
const { workers } = vi.hoisted(() => ({ workers: [] as Worker[] }));
vi.mock('node:worker_threads', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:worker_threads')>();
  class Kept extends real.Worker {
    constructor(...a: ConstructorParameters<typeof real.Worker>) {
      super(...a);
      workers.push(this);
    }
  }
  return { ...real, Worker: Kept, default: { ...real, Worker: Kept } };
});

const { ThreadedRepository } = await import('../src/repositoryThreaded.js');

const dir = mkdtempSync(join(tmpdir(), 'kuraa-worker-'));
afterAll(async () => {
  await Promise.all(workers.map((w) => w.terminate()));
  rmSync(dir, { recursive: true, force: true });
});

describe('a worker of libgit2’s started again', () => {
  it('numbers what it makes on from the last: a quarantine from before names none of the new one’s', async () => {
    const at = join(dir, 'a');
    const repo = ThreadedRepository.at(at, { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' }, null);
    await repo.init('main');
    const before = await repo.quarantine();
    expect(workers.length).toBeGreaterThan(0);

    // The worker stops (as one that failed does), and the next call starts another, its repository opened again.
    await Promise.all(workers.splice(0).map((w) => w.terminate()));
    const after = await repo.quarantine();
    expect(workers.length).toBeGreaterThan(0);

    // The quarantine from before, dropped as every one is: refused there, not the new one dropped in its place.
    await expect(before.drop()).rejects.toThrow(/No repository/);
    expect(await after.ids()).toEqual([]);
    await after.drop();
  });
});

describe('a pack’s stream that fails on the host’s side', () => {
  it('is told to the worker as a failure, its cause said, never as its end (a pack cut short taken)', async () => {
    const repo = ThreadedRepository.at(join(dir, 'b'), { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' }, null);
    await repo.init('main');
    const q = await repo.quarantine();
    // eslint-disable-next-line require-yield -- a stream that fails before its first piece
    const cut = async function* (): AsyncGenerator<Uint8Array> {
      throw new Error('the link closed');
    };
    await expect(q.repo.takePack(cut())).rejects.toThrow('the link closed');
    await q.drop();
  });
});
