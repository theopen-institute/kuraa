// libgit2 in place, its long calls alone on a thread started for them (KURAA_GIT_THREAD=long, the notes host's, 0601):
// a pack made there, not here; and made here where the thread cannot be had.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repositoryAt } from '../src/repositoryAt.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { libgitLongOnly, libgitThreads } from '../src/repositoryThreaded.js';

const before = { thread: process.env.KURAA_GIT_THREAD, git: process.env.KURAA_GIT };
let dir = '';

beforeAll(() => {
  process.env.KURAA_GIT_THREAD = 'long';
  process.env.KURAA_GIT = 'libgit2-alone';
  dir = mkdtempSync(join(tmpdir(), 'kuraa-long-'));
});
afterAll(() => {
  for (const [k, v] of [['KURAA_GIT_THREAD', before.thread], ['KURAA_GIT', before.git]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(dir, { recursive: true, force: true });
});

async function workspace(name: string, made = repositoryAt) {
  const at = join(dir, name);
  const git = made(at, { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' });
  await git.init('main');
  writeFileSync(join(at, 'a.md'), 'one\n');
  await git.commitAll('one');
  return { at, git, head: (await git.head())! };
}

describe('the long calls alone on a thread', () => {
  it('makes a pack on the thread, the rest in place', async () => {
    expect(libgitLongOnly()).toBe(true);
    expect(libgitThreads()).toBe(false);
    const { at, git, head } = await workspace('a');
    expect(git).toBeInstanceOf(LibgitRepository);
    const here = vi.spyOn(LibgitRepository.prototype, 'writePack');
    try {
      const file = join(at, 'out.pack');
      expect(await git.writePack([head], [], file)).toBeGreaterThan(0);
      expect(statSync(file).size).toBeGreaterThan(0);
      expect(here).not.toHaveBeenCalled();
    } finally {
      here.mockRestore();
      git.close();
    }
  });

  it('makes it in place where the thread cannot be had', async () => {
    // Modules of their own, so that no thread of the test before is up.
    vi.resetModules();
    const fresh = await import('../src/repositoryThreaded.js');
    const at = await import('../src/repositoryAt.js');
    const lg = await import('../src/repositoryLibgit.js');
    fresh.setLibgitWorker(join(dir, 'no-such-worker.mjs'));
    const { git, head } = await workspace('b', at.repositoryAt);
    const here = vi.spyOn(lg.LibgitRepository.prototype, 'writePack');
    try {
      const file = join(dir, 'b', 'out.pack');
      expect(await git.writePack([head], [], file)).toBeGreaterThan(0);
      expect(existsSync(file)).toBe(true);
      expect(here).toHaveBeenCalledTimes(1);
    } finally {
      here.mockRestore();
      git.close();
    }
  });
});
