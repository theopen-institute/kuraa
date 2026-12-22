// A repository libgit2 opened for a moment, let go of, is garbage collected soon (0864): what libgit2 keeps for it is
// freed only then. The one opened for each commit not on HEAD (a space's, one onto a branch not checked out) too (1000 B10).
import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../src/repositoryLibgit.js';

const { collected } = vi.hoisted(() => ({ collected: { soon: 0 } }));
vi.mock('../src/collect.js', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/collect.js')>()), collectSoon: () => void collected.soon++ }));

const lg = libgit();
const dir = mkdtempSync(join(tmpdir(), 'kuraa-collect-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('a repository opened for a commit not on HEAD', () => {
  it.skipIf(!lg)('is collected soon, as one let go of is', async () => {
    const repo = new LibgitRepository(lg!, dir, { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' }, null);
    await repo.init('main');
    writeFileSync(join(dir, 'a.md'), 'one\n');
    await repo.commitAll('one');
    const head = (await repo.head())!;
    collected.soon = 0;
    writeFileSync(join(dir, 'a.md'), 'two\n');
    // Not onto HEAD: staged in a repository opened for it alone.
    const made = await repo.commitFiles({ base: head, changes: [{ path: 'a.md' }], message: 'Two\n' });
    expect(made).not.toBeNull();
    expect(collected.soon).toBeGreaterThan(0);
  });
});
