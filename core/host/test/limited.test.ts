// Whether a file's move into a space is under way (limited.ts, 1000 A17), told from the two histories alone.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { LimitedMoves, limitedIn, limitedTrailer } from '../src/limited.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';

const lg = libgit();
const dir = mkdtempSync(join(tmpdir(), 'kuraa-limited-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const who = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@x' };
const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, ...who } }).trim();
/** A commit of one tree, its files by name, on these parents. */
const commit = (files: Record<string, string>, parents: string[], message: string) => {
  git('read-tree', '--empty');
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(dir, 'blob'), text);
    git('update-index', '--add', '--cacheinfo', `100644,${git('hash-object', '-w', 'blob')},${name}`);
  }
  return git('commit-tree', git('write-tree'), ...parents.flatMap((p) => ['-p', p]), '-m', message);
};

describe('a file’s move into a space', () => {
  it('its line is read back, whatever the name; one not as the host writes it is none', () => {
    const at = 'a'.repeat(40);
    const name = 'odd "name"\n\\ é.md';
    expect(limitedIn('c', `Move it\n\n${limitedTrailer(at, name, 'main')}\n`)).toEqual([{ commit: 'c', from: at, path: name, branch: 'main' }]);
    expect(limitedIn('c', 'Move it\n\nKuraa-Moved-From: HEAD notes.md main\n')).toEqual([]);
  });

  it.skipIf(!lg)('is under way until the workspace’s own history has a removal made on the commit it names', async () => {
    git('init', '-q', '-b', 'main');
    const repo = new LibgitRepository(lg!, dir, who, null);
    const first = commit({ 'a.md': 'one\n', 'b.md': 'b\n' }, [], 'First');
    const from = commit({ 'a.md': 'two\n', 'b.md': 'b\n' }, [first], 'Second');
    const space = commit({ 'a.md': 'two\n' }, [], `Move\n\n${limitedTrailer(from, 'a.md', 'main')}`);
    const removed = commit({ 'b.md': 'b\n' }, [from], 'Move out');
    const moves = new LimitedMoves(repo, async () => true);
    const under = async (own: string, path = 'a.md', branch = 'main') => (await moves.underWay(space, own, branch, path)) !== null;
    expect(await under(from)).toBe(true);
    expect(await under(first)).toBe(true); // The commit it names not in this history yet.
    expect(await under(from, 'b.md')).toBe(false);
    expect(await under(from, 'a.md', 'other')).toBe(false);
    expect(await under(removed)).toBe(false);
    // Given back, edited or not.
    expect(await under(commit({ 'a.md': 'two\n', 'b.md': 'b\n' }, [removed], 'Back'))).toBe(false);
    // Kept by a merge with a change made apart, on either side: the removal is in it.
    const apart = commit({ 'a.md': 'three\n', 'b.md': 'b\n' }, [from], 'Apart');
    expect(await under(apart)).toBe(true);
    for (const parents of [[apart, removed], [removed, apart]]) expect(await under(commit({ 'a.md': 'three\n', 'b.md': 'b\n' }, parents, 'Merge'))).toBe(false);
    // An older removal, given back before the move, is not this move's.
    const oldGone = commit({ 'b.md': 'b\n' }, [first], 'Gone');
    expect(await under(commit({ 'a.md': 'two\n', 'b.md': 'b\n' }, [from, oldGone], 'Merge older'))).toBe(true);
    // Said by someone who may not change the file for everyone: nothing.
    expect(await new LimitedMoves(repo, async () => false).underWay(space, from, 'main', 'a.md')).toBeNull();
  });
});
