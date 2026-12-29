// What a worker of libgit2's makes (a quarantine, a repository for merging) is known by a number of the worker's: a
// worker started again (the one before stopped) numbers on from the last, so that a handle from before names nothing
// there, never what another workspace has in flight (1000 B10).
import { afterAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { createReadStream, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Worker } from 'node:worker_threads';

// Each worker started, kept, so that the test can stop it as one that failed stops; and each call made of one, with it.
const { workers, calls } = vi.hoisted(() => ({ workers: [] as Worker[], calls: [] as { worker: Worker; method: string }[] }));
vi.mock('node:worker_threads', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:worker_threads')>();
  class Kept extends real.Worker {
    constructor(...a: ConstructorParameters<typeof real.Worker>) {
      super(...a);
      workers.push(this);
    }
    override postMessage(...a: Parameters<Worker['postMessage']>): void {
      const m = a[0] as { t: string; method?: string };
      if (m.t === 'call') calls.push({ worker: this, method: m.method! });
      super.postMessage(...a);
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

describe('what is said on libgit2’s threads', () => {
  it('is said by the host’s console, which the device’s log keeps (1093)', async () => {
    const at = join(dir, 'said');
    const repo = ThreadedRepository.at(at, { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' }, null);
    await repo.init('main');
    await repo.setSetting('gc.auto', '6700');
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) ids.push(await repo.writeBlob(randomBytes(1024 * 1024)));
    // One's file cut short: left out of the pack made in the background, and said there.
    const file = join(at, '.git', 'objects', ids[2]!.slice(0, 2), ids[2]!.slice(2));
    const whole = readFileSync(file);
    rmSync(file, { force: true });
    writeFileSync(file, whole.subarray(0, whole.length >> 1));
    const said = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await repo.tidy();
      await vi.waitFor(() => expect(said.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringContaining(ids[2]!)]), { timeout: 20_000 });
    } finally {
      said.mockRestore();
    }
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

const who = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' };

describe('a pack taken in', () => {
  it('is taken, checked and kept on the long calls’ worker, not the folder’s, which reads it once kept (1000 S5)', async () => {
    // Enough objects that it is kept as a pack (quarantine.ts, UNPACK_BELOW), which the folder's worker is to find.
    const from = ThreadedRepository.at(join(dir, 'from'), who, null);
    await from.init('main');
    for (let i = 0; i < 120; i++) writeFileSync(join(dir, 'from', `${i}.md`), `${i}\n`);
    await from.commitAll('many');
    const head = (await from.head())!;
    const file = join(dir, 'many.pack');
    await from.writePack([head], [], file);

    const to = ThreadedRepository.at(join(dir, 'to'), who, null);
    await to.init('main');
    // Looked for before it is here, so that the folder's worker has the history's packs as they were.
    expect(await to.missing([head])).toEqual([head]);
    calls.length = 0;
    const q = await to.quarantine();
    await q.repo.takePack(createReadStream(file));
    expect((await q.repo.commit(head))?.message).toBe('many\n');
    expect((await q.ids()).length).toBeGreaterThan(120);
    await q.keep();
    const taking = calls.splice(0);
    expect(taking.map((c) => c.method)).toEqual(['quarantine', 'takePack', 'commit', 'ids', 'keep']);

    expect(await to.missing([head])).toEqual([]);
    expect(await to.setRefs([{ name: 'refs/heads/theirs', oid: head }])).toBe(true);
    expect((await to.fileAt('refs/heads/theirs', '7.md'))?.toString()).toBe('7\n');
    expect(readdirSync(join(dir, 'to', '.git', 'objects', 'pack')).some((f) => f.endsWith('.pack'))).toBe(true);
    await to.writePack([head], [], join(dir, 'again.pack'));
    const long = calls.find((c) => c.method === 'writePack')!.worker;
    const folders = calls.find((c) => c.method === 'missing')!.worker;
    expect(folders).not.toBe(long);
    for (const c of taking) expect(c.worker === long, c.method).toBe(true);
  });

  it('is not closed with what a folder’s worker made under the same number', async () => {
    const to = ThreadedRepository.at(join(dir, 'c'), who, null);
    await to.init('main');
    const q = await to.quarantine();
    // Each worker numbers what it makes from the same first number: enough made on the folders' to pass the quarantine's.
    for (let i = 0; i < 60; i++) (await ThreadedRepository.at(join(dir, `m${i}`), who, null).forMerging()).close();
    expect(await q.ids()).toEqual([]);
    await q.drop();
  });
});
