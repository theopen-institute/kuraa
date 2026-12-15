// Past versions asked of a whole copy (0756, step 5): given only where a branch the asker may read reaches them.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duplexPair } from 'node:stream';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import type { Repository } from '../src/repository.js';
import { askVersions, serveVersions, type VersionAsked, type VersionsKind } from '../src/peers/pastVersions.js';
import { proofOf } from '../src/peers/letGo.js';
import { whenLetGo } from '../src/heldFiles.js';

const lg = libgit();
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const opened: Repository[] = [];

afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
});

const v1 = Buffer.concat([Buffer.from('%PDF-1.7 first\n'), Buffer.alloc(3000, 1)]);
const v2 = Buffer.concat([Buffer.from('%PDF-1.7 second\n'), Buffer.alloc(3000, 2)]);
const secret = Buffer.from('%PDF-1.7 only the space\n');
const word = 'ab'.repeat(32);

/** A whole copy: the workspace's branch with two versions of paper.pdf, a space's branch, and a commit no branch reaches. */
function wholeCopy() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-versions-'));
  dirs.push(dir);
  const run = (...args: string[]) => execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: '@1700000000 +0000', GIT_COMMITTER_DATE: '@1700000000 +0000' } });
  run('init', '-q', '-b', 'main');
  run('config', 'user.name', 'Ada');
  run('config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'paper.pdf'), v1);
  writeFileSync(join(dir, 'notes.md'), 'One.\n');
  run('add', '-A');
  run('commit', '-q', '-m', 'First');
  writeFileSync(join(dir, 'paper.pdf'), v2);
  run('commit', '-q', '-am', 'Second');
  const [c1, c2] = [git(dir, 'rev-parse', 'HEAD~1'), git(dir, 'rev-parse', 'HEAD')];
  const [p1, notes] = [git(dir, 'rev-parse', 'HEAD~1:paper.pdf'), git(dir, 'rev-parse', 'HEAD~1:notes.md')];
  // A space's own history, sharing no commit with the workspace's.
  const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: secret, encoding: 'utf8' }).trim();
  const tree = execFileSync('git', ['mktree'], { cwd: dir, input: `100644 blob ${blob}\tsecret.pdf\n`, encoding: 'utf8' }).trim();
  const s1 = git(dir, 'commit-tree', tree, '-m', 'The space');
  run('update-ref', 'refs/spaces/s1/heads/main', s1);
  // A commit no branch reaches, with paper.pdf's first version.
  const loose = git(dir, 'commit-tree', `${c1}^{tree}`, '-m', 'Reached by nothing');
  const repo = new LibgitRepository(lg!, dir);
  opened.push(repo);
  return { repo, c1, c2, p1, notes, s1, blob, loose };
}

async function ask(repo: Repository, kind: VersionsKind, items: VersionAsked[], o: { hidden?: string[]; maxBytes?: number } = {}) {
  const [asking, serving] = duplexPair();
  const served = serveVersions(repo, serving, { hidden: o.hidden ?? [] });
  try {
    return await askVersions(asking, kind, items, { maxBytes: o.maxBytes ?? 1 << 20 });
  } finally {
    // A link closes both ends together; a pair of streams does not.
    serving.destroy();
    await served;
  }
}

describe('versions asked of a whole copy', () => {
  it('gives a past version named by its space, a commit and its path', async () => {
    const w = wholeCopy();
    const got = await ask(w.repo, 'get', [{ space: '', commit: w.c1, path: 'paper.pdf', oid: w.p1 }]);
    expect(got.answers).toEqual([{ oid: w.p1, has: true, size: v1.length }]);
    expect(got.bytes.get(w.p1)!.equals(v1)).toBe(true);
  });

  it('says it has a version, or proves it, without sending it', async () => {
    const w = wholeCopy();
    const item = { space: '', commit: w.c1, path: 'paper.pdf', oid: w.p1 };
    const has = await ask(w.repo, 'have', [item]);
    expect(has.answers).toEqual([{ oid: w.p1, has: true }]);
    expect(has.bytes.size).toBe(0);
    const proved = await ask(w.repo, 'prove', [{ ...item, word }]);
    expect(proved.answers).toEqual([{ oid: w.p1, has: true, proof: proofOf(word, v1) }]);
  });

  it('gives a space\'s version only to someone who may read the space', async () => {
    const w = wholeCopy();
    const item = { space: 's1', commit: w.s1, path: 'secret.pdf', oid: w.blob };
    expect((await ask(w.repo, 'get', [item])).bytes.get(w.blob)!.equals(secret)).toBe(true);
    const hidden = await ask(w.repo, 'get', [item], { hidden: ['refs/spaces/s1/'] });
    expect(hidden.answers).toEqual([{ oid: w.blob, has: false }]);
    expect(hidden.bytes.size).toBe(0);
    // Nor through the workspace's history, which does not reach the space's commit.
    expect((await ask(w.repo, 'have', [{ ...item, space: '' }])).answers[0]!.has).toBe(false);
  });

  it('gives nothing by a bare id: not where no branch reaches the commit, nor where the path has another version', async () => {
    const w = wholeCopy();
    const got = await ask(w.repo, 'have', [
      { space: '', commit: w.loose, path: 'paper.pdf', oid: w.p1 },
      { space: '', commit: w.c1, path: 'notes.md', oid: w.p1 },
      { space: '', commit: w.c2, path: 'paper.pdf', oid: w.p1 },
      { space: '', commit: w.c1, path: '../paper.pdf', oid: w.p1 },
      { space: '', commit: w.c1, path: 'notes.md', oid: w.notes },
    ]);
    expect(got.answers.map((a) => a.has)).toEqual([false, false, false, false, true]);
  });

  it('refuses versions that come to more than there is room for', async () => {
    const w = wholeCopy();
    await expect(ask(w.repo, 'get', [{ space: '', commit: w.c1, path: 'paper.pdf', oid: w.p1 }], { maxBytes: 100 })).rejects.toThrow(/more than the 100/);
  });
});
