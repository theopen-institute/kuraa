// The repository through libgit2 in the host's process (0221, step 3) answers as the git program does: the same
// questions asked of both over one history (a merge, a file become a folder, a link, a script, a submodule's
// entry), and what each writes the same objects, by the same ids. Skipped where libgit2 is not built here
// (node packages/git-native/build/build-es-git.mjs).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa/git-native';
import type { Entry, Repository, Signature } from '../src/repository.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { ProgramRepository } from '../src/repositoryProgram.js';

const lg = libgit();
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const opened: Repository[] = [];

afterEach(() => {
  for (const r of opened.splice(0)) r.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A history with a little of everything: a merge of two branches, a file become a folder, a link, a script. */
function history(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-libgit-'));
  dirs.push(dir);
  // Each commit a minute after the one before, as the log's order goes by time.
  let minute = 0;
  const run = (...args: string[]) => {
    const at = `@${1700000000 + 60 * minute++} +0100`;
    return execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } });
  };
  run('init', '-q', '-b', 'main');
  run('config', 'user.name', 'Ada');
  run('config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n');
  mkdirSync(join(dir, 'chapter one'));
  writeFileSync(join(dir, 'chapter one', 'scene.md'), 'A scene.\n');
  writeFileSync(join(dir, 'plot'), 'a file, later a folder\n');
  writeFileSync(join(dir, 'run.sh'), '#!/bin/sh\necho hi\n');
  chmodSync(join(dir, 'run.sh'), 0o755);
  symlinkSync('notes.md', join(dir, 'link.md'));
  run('add', '-A');
  run('commit', '-q', '-m', 'First');
  run('checkout', '-q', '-b', 'side');
  writeFileSync(join(dir, 'chapter one', 'scene.md'), 'A scene, longer.\n');
  writeFileSync(join(dir, 'ünïcode.md'), 'Names in any script.\n');
  run('add', '-A');
  run('commit', '-q', '-m', 'Side');
  run('checkout', '-q', 'main');
  rmSync(join(dir, 'plot'));
  mkdirSync(join(dir, 'plot'));
  writeFileSync(join(dir, 'plot', 'outline.md'), 'Beginning, middle, end.\n');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was in.\n');
  run('add', '-A');
  run('commit', '-q', '-m', 'Main');
  run('merge', '-q', '--no-edit', 'side');
  // A submodule's entry (a commit in the tree), as a workspace from elsewhere may have.
  run('update-index', '--add', '--cacheinfo', `160000,${git(dir, 'rev-parse', 'HEAD~1')},vendor`);
  run('commit', '-q', '-m', 'Vendor');
  return dir;
}

function both(dir: string): [Repository, Repository] {
  const program = ProgramRepository.at(dir);
  const native = new LibgitRepository(lg!, dir, {}, ProgramRepository.at(dir));
  opened.push(program, native);
  return [program, native];
}

const ada: Signature = { name: 'Ada', email: 'ada@example.org', time: 1700000000, zone: '+0100' };

describe.skipIf(!lg)('the repository through libgit2, against the git program', () => {
  it('names the same commits, trees and objects, and the same refs', async () => {
    const dir = history();
    const [p, n] = both(dir);
    for (const rev of ['HEAD', 'main', 'side', 'HEAD~1', 'HEAD^2', 'HEAD:notes.md', 'HEAD:chapter one', 'nothing', 'HEAD:none']) {
      expect(await n.resolve(rev), rev).toBe(await p.resolve(rev));
      expect(await n.has(rev), rev).toBe(await p.has(rev));
      // (The git program asks rev^{tree}, which for rev:path is another path.)
      if (rev.includes(':')) continue;
      expect(await n.commitAt(rev), rev).toBe(await p.commitAt(rev));
      expect(await n.treeAt(rev), rev).toBe(await p.treeAt(rev));
    }
    expect(await n.treeAt('HEAD:chapter one')).toBe(await p.resolve('HEAD:chapter one'));
    expect(await n.commitAt('HEAD:notes.md')).toBeNull();
    expect(await n.objectAt('HEAD', 'plot/outline.md')).toBe(await p.objectAt('HEAD', 'plot/outline.md'));
    expect(await n.head()).toBe(await p.head());
    expect(await n.branch()).toBe('main');
    expect(await n.refs()).toEqual(await p.refs());
    expect(await n.refs('refs/heads')).toEqual(await p.refs('refs/heads'));
    expect(await n.refs('refs/heads/side')).toEqual(await p.refs('refs/heads/side'));
    expect(await n.gitDir()).toBe(await p.gitDir());
    expect(await n.topLevel()).toBe(await p.topLevel());
    expect(await n.isRepoTop()).toBe(true);
  });

  it('reads the same objects and commits', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const names = ['HEAD:notes.md', 'HEAD:link.md', 'HEAD:run.sh', 'HEAD:plot', 'HEAD', git(dir, 'rev-parse', 'HEAD:notes.md'), 'f'.repeat(40)];
    expect(await n.readMany(names)).toEqual(await p.readMany(names));
    expect(await n.typesOf(names)).toEqual(await p.typesOf(names));
    expect(await n.fileAt('HEAD~1', 'plot/outline.md')).toEqual(await p.fileAt('HEAD~1', 'plot/outline.md'));
    expect(await n.fileAt('HEAD', 'none')).toBeNull();
    for (const rev of ['HEAD', 'HEAD~1', 'HEAD~2', 'side']) {
      expect(await n.commit(rev)).toEqual(await p.commit(rev));
      expect(await n.rawCommit((await p.commitAt(rev))!)).toEqual(await p.rawCommit((await p.commitAt(rev))!));
    }
    expect(await n.commits(['HEAD', 'side', 'nothing'])).toEqual(await p.commits(['HEAD', 'side', 'nothing']));
  });

  it('lists trees as ls-tree does: whole, recursive, by paths, with sizes', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const asks: Parameters<Repository['list']>[1][] = [
      {}, { recursive: true }, { recursive: true, sizes: true },
      { paths: ['notes.md', 'plot'] }, { paths: ['plot'], recursive: true }, { paths: ['plot/'] },
      { paths: ['chapter one/scene.md', 'none', 'notes.md/x'] }, { paths: ['vendor', 'link.md', 'run.sh'], sizes: true },
    ];
    for (const o of asks) {
      for (const rev of ['HEAD', 'HEAD~2', 'HEAD:plot']) expect(await n.list(rev, o), `${rev} ${JSON.stringify(o)}`).toEqual(await p.list(rev, o));
    }
    expect(await n.list('nothing', { mayFail: true })).toEqual([]);
    await expect(n.list('nothing')).rejects.toThrow();
  });

  it('says what changed between trees, and what each commit changed, as diff-tree does', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const pairs: [string | null, string][] = [[null, 'HEAD'], ['HEAD~2', 'HEAD~1'], ['HEAD~1', 'HEAD~2'], ['side', 'HEAD'], ['HEAD', 'HEAD']];
    for (const [a, b] of pairs) expect(await n.changes(a, b), `${a}..${b}`).toEqual(await p.changes(a, b));
    const commits = git(dir, 'rev-list', '--all').split('\n');
    expect(await n.changesOf(commits)).toEqual(await p.changesOf(commits));
    await expect(n.changes('f'.repeat(40), 'HEAD')).rejects.toThrow();
  });

  it('walks history as git does: logs, counts, walks, roots, merge bases and ancestry', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const head = (await p.head())!;
    const base = git(dir, 'merge-base', 'main~1', 'side');
    const logs = [{ from: ['HEAD'] }, { from: ['HEAD'], max: 2 }, { from: ['HEAD'], merges: 'only' as const }, { from: ['HEAD'], merges: 'none' as const }, { from: ['HEAD'], not: ['side'] }, { from: ['nothing'] }];
    for (const o of logs) {
      expect(await n.log(o), JSON.stringify(o)).toEqual(await p.log(o));
      expect(await n.count(o), JSON.stringify(o)).toBe(await p.count(o));
    }
    // A log of some paths is the git program's, through it.
    expect(await n.log({ from: ['HEAD'], paths: ['notes.md'] })).toEqual(await p.log({ from: ['HEAD'], paths: ['notes.md'] }));
    const walked = await n.walk(['HEAD'], []);
    expect(new Set(walked.map((w) => w.oid))).toEqual(new Set((await p.walk(['HEAD'], [])).map((w) => w.oid)));
    // Each after its parents.
    const seen = new Set<string>();
    for (const w of walked) {
      for (const parent of w.parents) expect(seen.has(parent)).toBe(true);
      seen.add(w.oid);
    }
    expect(await n.walk(['HEAD'], ['side'])).toHaveLength((await p.walk(['HEAD'], ['side'])).length);
    expect(await n.roots()).toEqual(await p.roots());
    expect(await n.mergeBase('main~1', 'side')).toBe(base);
    expect(await n.mergeBases('main~1', ['side'])).toEqual(await p.mergeBases('main~1', ['side']));
    expect(await n.mergeBase('main', 'nothing')).toBeNull();
    for (const [a, b] of [[base, head], [head, base], [head, head], ['side', 'HEAD~1'], ['nothing', 'HEAD']]) {
      expect(await n.isAncestor(a!, b!), `${a} ${b}`).toBe(await p.isAncestor(a!, b!));
    }
  });

  it('writes the same blobs, trees, commits and snapshots, by the same ids', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const text = 'Written by both.\n';
    const blob = await p.writeBlob(text);
    expect(await n.writeBlob(text)).toBe(blob);
    expect(await n.writeBlobs([text, Buffer.from([0, 1, 2])], dir)).toEqual(await p.writeBlobs([text, Buffer.from([0, 1, 2])], join(dir, '.git')));
    expect(await n.emptyTree()).toBe(await p.emptyTree());
    expect(await n.hashFiles(['notes.md', 'run.sh', 'none.md'])).toEqual(await p.hashFiles(['notes.md', 'run.sh', 'none.md']));
    const edits: Map<string, Entry | null>[] = [
      new Map([['notes.md', { mode: '100644', oid: blob }]]),
      new Map([['new/deep/file.md', { mode: '100644', oid: blob }], ['run.sh', null]]),
      // A folder become a file, the folder's files taken out first; and a file become a folder.
      new Map([['plot/outline.md', null], ['plot', { mode: '100644', oid: blob }], ['notes.md', null], ['notes.md/inside.md', { mode: '100644', oid: blob }]]),
      new Map([['chapter one/scene.md', null]]),
      new Map([['script', { mode: '100755', oid: blob }], ['a-link', { mode: '120000', oid: blob }]]),
    ];
    const tmp = join(dir, '.git', 'kuraa-tmp');
    for (const e of edits) expect(await n.writeTree('HEAD', e, tmp), JSON.stringify([...e])).toBe(await p.writeTree((await p.treeAt('HEAD'))!, e, tmp));
    expect(await n.writeTree(null, new Map([['only.md', { mode: '100644', oid: blob }]]), tmp)).toBe(await p.writeTree(null, new Map([['only.md', { mode: '100644', oid: blob }]]), tmp));
    await expect(n.writeTree(null, new Map([['.git/config', { mode: '100644', oid: blob }]]), tmp)).rejects.toThrow();
    const tree = (await p.treeAt('HEAD'))!;
    const commit = { tree, parents: [(await p.head())!], message: 'Both\n\nThe same commit.\n', author: ada, committer: { ...ada, name: 'Bo', email: 'bo@example.org' } };
    expect(await n.writeCommit(commit)).toBe(await p.writeCommit(commit));
    // Signed: the object given back, stored as it is.
    const sign = (raw: Buffer) => Buffer.from(raw.toString().replace('\n\n', '\nkuraasig signed\n\n'));
    expect(await n.writeCommit({ ...commit, sign })).toBe(await p.writeCommit({ ...commit, sign }));
    const files = [{ path: 'out/a.txt', content: Buffer.from('a\n') }, { path: 'out/b.txt', oid: blob }];
    const snap = { message: 'Outputs\n', committer: 'Kuraa <outputs@kuraa>', time: 1700000000 };
    expect(await n.writeSnapshot(files, snap)).toBe(await p.writeSnapshot(files, snap));
  });

  it('commits as the repository\'s author where none is given, at the time it is told', async () => {
    const dir = history();
    const env = { GIT_AUTHOR_NAME: 'Cy', GIT_AUTHOR_EMAIL: 'cy@example.org', GIT_COMMITTER_NAME: 'Cy', GIT_COMMITTER_EMAIL: 'cy@example.org', GIT_AUTHOR_DATE: '@1700000100 +0200', GIT_COMMITTER_DATE: '@1700000100 +0200' };
    const p = ProgramRepository.at(dir, env);
    const n = new LibgitRepository(lg!, dir, env, ProgramRepository.at(dir, env));
    opened.push(p, n);
    const o = { tree: (await p.treeAt('HEAD'))!, parents: [], message: 'By whoever\n' };
    expect(await n.writeCommit(o)).toBe(await p.writeCommit(o));
    const c = (await n.commit(await n.writeCommit(o)))!;
    expect(c.author).toEqual({ name: 'Cy', email: 'cy@example.org', time: 1700000100, zone: '+0200' });
  });

  it('sets refs where they are as expected, HEAD through its branch, several at once or none', async () => {
    const dir = history();
    const [, n] = both(dir);
    const head = (await n.head())!;
    const parent = (await n.commitAt('HEAD~1'))!;
    expect(await n.setRef('refs/heads/new', parent, { expect: null })).toBe(true);
    expect(await n.setRef('refs/heads/new', head, { expect: null, mayFail: true })).toBe(false);
    expect(await n.setRef('refs/heads/new', head, { expect: head, mayFail: true })).toBe(false);
    await expect(n.setRef('refs/heads/new', head, { expect: head })).rejects.toThrow();
    expect(await n.setRef('refs/heads/new', head, { expect: parent, reason: 'moved' })).toBe(true);
    expect(await n.setRef('refs/heads/new', parent)).toBe(true);
    expect(git(dir, 'rev-parse', 'refs/heads/new')).toBe(parent);
    // HEAD moves its branch, and stays on it.
    expect(await n.setRef('HEAD', parent, { expect: head })).toBe(true);
    expect(git(dir, 'symbolic-ref', 'HEAD')).toBe('refs/heads/main');
    expect(git(dir, 'rev-parse', 'main')).toBe(parent);
    // Several at once: all, or none where one is not as expected.
    expect(await n.setRefs([{ name: 'refs/heads/a', oid: head, expect: null }, { name: 'refs/heads/new', oid: null, expect: parent }])).toBe(true);
    expect(git(dir, 'rev-parse', 'refs/heads/a')).toBe(head);
    expect(git(dir, 'for-each-ref', 'refs/heads/new')).toBe('');
    expect(await n.setRefs([{ name: 'refs/heads/b', oid: head }, { name: 'refs/heads/a', oid: parent, expect: parent }], { mayFail: true })).toBe(false);
    expect(git(dir, 'for-each-ref', 'refs/heads/b')).toBe('');
    expect(git(dir, 'rev-parse', 'refs/heads/a')).toBe(head);
    // Its locks let go: changed again at once.
    expect(await n.setRefs([{ name: 'refs/heads/a', oid: parent, expect: head }])).toBe(true);
    expect(await n.deleteRef('refs/heads/a')).toBe(true);
    expect(await n.deleteRef('refs/heads/none')).toBe(true);
    expect(git(dir, 'for-each-ref', 'refs/heads/a')).toBe('');
  });

  it('hands what libgit2 is not asked here to the git program, and says so where there is none', async () => {
    const dir = history();
    const [, n] = both(dir);
    expect(await n.setting('user.name')).toBe('Ada');
    expect(await n.files()).toEqual(await ProgramRepository.at(dir).files());
    const alone = new LibgitRepository(lg!, dir);
    opened.push(alone);
    await expect(alone.setting('user.name')).rejects.toThrow('not something this device\'s git does');
    expect(await alone.head()).toBe(await n.head());
  });
});
