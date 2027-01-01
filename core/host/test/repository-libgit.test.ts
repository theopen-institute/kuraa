// The repository through libgit2 in the host's process (0221, step 3) answers as the git program does: the same
// questions asked of both over one history (a merge, a file become a folder, a link, a script, a submodule's
// entry), and what each writes the same objects, by the same ids. Skipped where libgit2 is not built here
// (node core/git-native/build/build-es-git.mjs).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { unzipSync } from 'fflate';
import type { Change, Entry, LogOptions, Repository, Signature } from '../src/repository.js';
import { credentialFor, heldFirst, LibgitRepository } from '../src/repositoryLibgit.js';
import { ProgramRepository } from './programRepository.js';
import { GitProgram } from '../src/gitProgram.js';
import { rm } from 'node:fs/promises';
import { whenLetGo } from '../src/heldFiles.js';

const lg = libgit();
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const opened: Repository[] = [];

afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  // On Windows a repository's files are held a while after it closes (heldFiles.ts): let go of, and tried again.
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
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
  // No maintenance started by a commit (detached, since git 2.5x): it changes .git/objects while twins copies it.
  run('config', 'maintenance.auto', 'false');
  run('config', 'gc.auto', '0');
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
  const native = new LibgitRepository(lg!, dir, {}, GitProgram.at(dir));
  opened.push(program, native);
  return [program, native];
}

const ada: Signature = { name: 'Ada', email: 'ada@example.org', time: 1700000000, zone: '+0100' };

/** Two copies of one repository, one kept by the git program and one by libgit2 alone (no program to hand to). */
function twins(dir: string): { p: Repository; n: Repository; pd: string; nd: string } {
  const nd = `${dir}-libgit`;
  cpSync(dir, nd, { recursive: true, verbatimSymlinks: true });
  dirs.push(nd);
  const p = ProgramRepository.at(dir);
  const n = new LibgitRepository(lg!, nd);
  opened.push(p, n);
  return { p, n, pd: dir, nd };
}

/** The same change made in each copy. */
const inBoth = (dirs: string[], change: (dir: string) => void) => dirs.forEach(change);

/** A working tree's files (not .git's), each with what it holds and whether it runs. */
function filesOf(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const name of readdirSync(join(dir, rel)).sort()) {
      if (!rel && name === '.git') continue;
      const path = rel ? `${rel}/${name}` : name;
      const st = lstatSync(join(dir, path));
      if (st.isDirectory()) walk(path);
      else out[path] = st.isSymbolicLink() ? `-> ${readlinkSync(join(dir, path))}` : `${st.mode & 0o111 ? 'x ' : ''}${readFileSync(join(dir, path), 'utf8')}`;
    }
  };
  walk('');
  return out;
}

/** What FETCH_HEAD holds ('' where there is none: libgit2 empties it on each fetch whatever it is asked). */
const fetchHead = (dir: string) => (existsSync(join(dir, '.git', 'FETCH_HEAD')) ? readFileSync(join(dir, '.git', 'FETCH_HEAD'), 'utf8') : '');

/** What `git status` says of a copy, by the git program, for both to be compared by. */
const gitStatus = (dir: string) => git(dir, '-c', 'diff.ignoreSubmodules=all', 'status', '--porcelain', '--untracked-files=all');

/**
 * A git site over http (git's http-backend) serving the bare repositories in `root`, whose answer to a fetch's asking
 * for a pack waits until it is let go (`release`): a fetch whose libgit2 call goes on after it is no longer waited for.
 */
async function heldSite(root: string): Promise<{ url: string; release: () => void; asked: () => number; close: () => Promise<void> }> {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  let asked = 0;
  const server = createServer((req, res) => {
    const body: Buffer[] = [];
    req.on('data', (c: Buffer) => body.push(c));
    req.on('end', () => {
      void (async () => {
        const url = new URL(req.url!, 'http://site');
        if (req.method === 'POST') {
          asked++;
          await held;
        }
        const sent = Buffer.concat(body);
        const child = spawn('git', ['http-backend'], {
          env: {
            ...process.env, GIT_PROJECT_ROOT: root, GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: url.pathname, QUERY_STRING: url.search.slice(1), REQUEST_METHOD: req.method!,
            CONTENT_TYPE: req.headers['content-type'] ?? '', CONTENT_LENGTH: String(sent.length), HTTP_CONTENT_ENCODING: req.headers['content-encoding'] ?? '', HTTP_GIT_PROTOCOL: String(req.headers['git-protocol'] ?? ''),
          },
        });
        child.stdin.end(sent);
        const out: Buffer[] = [];
        child.stdout.on('data', (c: Buffer) => out.push(c));
        child.on('close', () => {
          // A CGI's answer: its headers (a Status among them), a blank line, then the body.
          const all = Buffer.concat(out);
          const at = all.indexOf('\r\n\r\n');
          const headers: Record<string, string> = {};
          let status = 200;
          for (const line of all.subarray(0, at).toString('latin1').split('\r\n')) {
            const colon = line.indexOf(':');
            const [k, v] = [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
            if (k.toLowerCase() === 'status') status = Number.parseInt(v, 10);
            else headers[k] = v;
          }
          res.writeHead(status, headers).end(all.subarray(at + 4));
        });
      })();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, release, asked: () => asked, close: () => new Promise((r) => server.close(() => r())) };
}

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

  it('says what changed between trees by libgit2’s diff as diff-tree does (0834)', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const tree = (rev: string) => git(dir, 'rev-parse', `${rev}^{tree}`);
    // A file made a link, a script made plain, a folder made a file, a folder gone whole, a name in case alone.
    writeFileSync(join(dir, 'link.md'), 'a file again\n');
    rmSync(join(dir, 'notes.md'));
    symlinkSync('link.md', join(dir, 'notes.md'));
    chmodSync(join(dir, 'run.sh'), 0o644);
    rmSync(join(dir, 'plot'), { recursive: true });
    writeFileSync(join(dir, 'plot'), 'a folder, now a file again\n');
    rmSync(join(dir, 'chapter one'), { recursive: true });
    mkdirSync(join(dir, 'deep', 'er', 'est'), { recursive: true });
    writeFileSync(join(dir, 'deep', 'er', 'est', 'Case.md'), 'deep\n');
    writeFileSync(join(dir, 'deep', 'a-b.md'), 'beside a folder named before it\n');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Kinds');
    git(dir, 'mv', 'deep/er/est/Case.md', 'deep/er/est/case.md');
    git(dir, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '-m', 'Case');
    const pairs: [string | null, string][] = [
      ['HEAD~1', 'HEAD'], ['HEAD~2', 'HEAD~1'], ['HEAD~2', 'HEAD'], ['HEAD', 'HEAD~2'], [null, 'HEAD'],
    ].map(([a, b]) => [a ? tree(a) : null, tree(b!)]);
    pairs.push([tree('HEAD'), git(dir, 'hash-object', '-t', 'tree', '-w', '/dev/null')]);
    for (const [a, b] of pairs) {
      expect(await n.changes(a, b), `${a}..${b}`).toEqual(await p.changes(a, b));
    }
    // Modes as their trees store them: one git no longer writes (100600) as it is (diff-tree says 100644: git's
    // canon_mode); one written with a zero before it as the number it is, as diff-tree has it.
    const blob = git(dir, 'rev-parse', 'HEAD:plot');
    const raw = (mode: string) => {
      const file = join(dir, `tree-${mode}`);
      writeFileSync(file, Buffer.concat([Buffer.from(`${mode} odd.md\0`), Buffer.from(blob, 'hex')]));
      return git(dir, 'hash-object', '-t', 'tree', '-w', '--literally', file);
    };
    const [odd, zero] = [raw('100600'), raw('0100644')];
    expect(await n.changes(null, odd)).toEqual([{ path: 'odd.md', old: null, new: { mode: '100600', oid: blob } }]);
    expect(await n.changes(null, zero)).toEqual([{ path: 'odd.md', old: null, new: { mode: '100644', oid: blob } }]);
    expect(await n.changes(null, zero)).toEqual(await p.changes(null, zero));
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

  it('keeps a name that is not UTF-8 as its bytes when it writes the folder it is in again (1000 A16)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    // A folder from elsewhere (a history copied from a git address, 0788) with names in an older encoding: Latin-1's
    // "café" and "cafè", which read as text are the same, and a name that is "caf�" in UTF-8 itself.
    const blob = git(dir, 'rev-parse', 'HEAD:notes.md');
    const names = [Buffer.from('café.md', 'latin1'), Buffer.from('cafè.md', 'latin1'), Buffer.from('caf\uFFFD.md', 'utf8')];
    const listing = Buffer.concat([
      Buffer.from(execFileSync('git', ['ls-tree', 'HEAD'], { cwd: dir })),
      ...names.map((name) => Buffer.concat([Buffer.from(`100644 blob ${blob}\t`), name, Buffer.from('\n')])),
    ]);
    const tree = execFileSync('git', ['mktree'], { cwd: dir, input: listing }).toString().trim();
    const bytesOf = (t: string) => execFileSync('git', ['ls-tree', '-z', '--name-only', t], { cwd: dir }).toString('latin1').split('\0').filter(Boolean).sort();
    // A sibling changed: the folder written again, its other names as they were, byte for byte.
    const changed = await n.writeTree(tree, new Map([['notes.md', { mode: '100644', oid: await n.writeBlob('Changed.\n') }]]));
    expect(bytesOf(changed)).toEqual(bytesOf(tree));
    expect(git(dir, 'cat-file', '-p', `${changed}:notes.md`)).toBe('Changed.');
    // As git itself would write it: sorted by the names' bytes, and so the same tree back where nothing changed.
    git(dir, 'fsck', '--strict', '--no-dangling');
    const back = await n.writeTree(changed, new Map([['notes.md', { mode: '100644', oid: blob }]]));
    expect(back).toBe(tree);
  });

  it('lists and commits the others where one file’s name is not UTF-8, leaving that one as it is (1000 B7)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    // In the index alone, as macOS makes no file of such a name: enough for libgit2 to name it in a status.
    const blob = git(dir, 'rev-parse', 'HEAD:notes.md');
    execFileSync('git', ['update-index', '-z', '--index-info'], { cwd: dir, input: Buffer.concat([Buffer.from(`100644 ${blob} 0\t`), Buffer.from('café.md', 'latin1'), Buffer.from([0])]) });
    writeFileSync(join(dir, 'new.md'), 'New.\n');
    const listed = (await n.status()).map((s) => s.path);
    expect(listed).toContain('new.md');
    expect(listed.filter((path) => path.startsWith('caf'))).toEqual([]);
    expect(await n.files({ others: true, tracked: false })).toContain('new.md');
  });

  it('writes the same blobs, trees, commits and snapshots, by the same ids', async () => {
    const dir = history();
    const [p, n] = both(dir);
    const text = 'Written by both.\n';
    const blob = await p.writeBlob(text);
    expect(await n.writeBlob(text)).toBe(blob);
    expect(await n.writeBlobs([text, Buffer.from([0, 1, 2])])).toEqual(await p.writeBlobs([text, Buffer.from([0, 1, 2])]));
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
    for (const e of edits) expect(await n.writeTree('HEAD', e), JSON.stringify([...e])).toBe(await p.writeTree((await p.treeAt('HEAD'))!, e));
    expect(await n.writeTree(null, new Map([['only.md', { mode: '100644', oid: blob }]]))).toBe(await p.writeTree(null, new Map([['only.md', { mode: '100644', oid: blob }]])));
    await expect(n.writeTree(null, new Map([['.git/config', { mode: '100644', oid: blob }]]))).rejects.toThrow();
    const tree = (await p.treeAt('HEAD'))!;
    const commit = { tree, parents: [(await p.head())!], message: 'Both\n\nThe same commit.\n', author: ada, committer: { ...ada, name: 'Bo', email: 'bo@example.org' } };
    expect(await n.writeCommit(commit)).toBe(await p.writeCommit(commit));
    // Signed: the object given back, stored as it is.
    const sign = (raw: Buffer) => Buffer.from(raw.toString().replace('\n\n', '\nkuraasig signed\n\n'));
    expect(await n.writeCommit({ ...commit, sign })).toBe(await p.writeCommit({ ...commit, sign }));
    // A commit of these files and nothing else, with no parent (device data's), its files given as bytes or objects.
    const who = { name: 'Kuraa', email: 'outputs@kuraa', time: 1700000000, zone: '+0000' };
    const snap = { base: null, parents: [], changes: [{ path: 'out/a.txt', content: Buffer.from('a\n') }, { path: 'out/b.txt', entry: { mode: '100644', oid: blob } }], message: 'Outputs\n', author: who, committer: who };
    const made = await n.commitFiles(snap);
    expect(made).toEqual(await p.commitFiles(snap));
    expect(git(dir, 'ls-tree', '-r', made!.commit)).toBe(`100644 blob ${git(dir, 'rev-parse', `${made!.commit}:out/a.txt`)}\tout/a.txt\n100644 blob ${blob}\tout/b.txt`);
  });

  it('bounds what building a pack holds in memory where nothing says otherwise, and the pack is whole (0401)', async () => {
    const dir = history();
    // A person's own setting is kept.
    git(dir, 'config', 'pack.windowMemory', '1g');
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const file = join(dir, 'out.pack');
    await n.writePack([git(dir, 'rev-parse', 'HEAD')], [], file);
    expect(git(dir, 'config', '--local', 'pack.windowMemory')).toBe('1g');
    expect(git(dir, 'config', '--local', 'pack.deltaCacheSize')).toBe('16m');
    expect(git(dir, 'config', '--local', 'core.bigFileThreshold')).toBe('16m');
    // git takes the pack built so, every object of it.
    git(dir, 'index-pack', file);
    expect(git(dir, 'verify-pack', '-v', file.replace(/\.pack$/, '.idx')).length).toBeGreaterThan(0);
  });

  it('puts what is in a folder in a pack that may leave versions out, its mode written with a zero before it or not (0136)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    // As old programs wrote a folder's entry: `040000`, where git writes `40000`.
    const within = git(dir, 'rev-parse', 'HEAD:chapter one');
    const tree = await n.writeObject('tree', Buffer.concat([Buffer.from('040000 chapter one\0'), Buffer.from(within, 'hex')]));
    const commit = await n.writeCommit({ tree, parents: [], message: 'From long ago\n' });
    const file = join(dir, 'out.pack');
    await n.writePackLeaving([commit], [], file);
    git(dir, 'index-pack', file);
    const packed = git(dir, 'verify-pack', '-v', file.replace(/\.pack$/, '.idx'));
    for (const oid of [commit, tree, within, git(dir, 'rev-parse', 'HEAD:chapter one/scene.md')]) expect(packed).toContain(oid);
  });

  it('waits a moment for another program writing the settings, to add a remote and to take one away', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const lock = join(dir, '.git', 'config.lock');
    const heldFor = (ms: number) => {
      writeFileSync(lock, '');
      setTimeout(() => rmSync(lock), ms);
    };
    heldFor(200);
    await n.addRemote('laptop', 'kuraa://laptop');
    expect(git(dir, 'config', '--get-all', 'remote.laptop.url')).toBe('kuraa://laptop');
    expect(git(dir, 'config', '--get-all', 'remote.laptop.fetch')).toBe('+refs/heads/*:refs/remotes/laptop/*');
    heldFor(200);
    await n.removeRemote('laptop');
    expect(git(dir, 'remote')).toBe('');
    await n.removeRemote('laptop');
    // One there already is said at once, and stays as it was.
    await n.addRemote('laptop', 'kuraa://laptop');
    await expect(n.addRemote('laptop', 'kuraa://other')).rejects.toThrow(/exists/);
    expect(git(dir, 'config', '--get-all', 'remote.laptop.url')).toBe('kuraa://laptop');
  });

  it('opens its repository again after so many calls, and answers the same across it (0446)', async () => {
    const dir = history();
    const p = ProgramRepository.at(dir);
    let opens = 0;
    const counted = { ...lg!, openRepository: (...a: Parameters<NonNullable<typeof lg>['openRepository']>) => (opens++, lg!.openRepository(...a)) };
    const n = new LibgitRepository(counted as NonNullable<typeof lg>, dir);
    opened.push(p, n);
    const before = LibgitRepository.reopenAfter;
    LibgitRepository.reopenAfter = 3;
    try {
      const names = ['HEAD:notes.md', 'HEAD', 'side'];
      for (let i = 0; i < 4; i++) {
        expect(await n.readMany(names)).toEqual(await p.readMany(names));
        expect(await n.treeAt('HEAD~1')).toBe(await p.treeAt('HEAD~1'));
        expect(await n.has('side')).toBe(true);
      }
      const blob = await n.writeBlob('written across a reopening\n');
      expect(git(dir, 'cat-file', '-p', blob)).toBe('written across a reopening');
      // Opened once at first, then again every 3 calls: never once for all of them.
      expect(opens).toBeGreaterThan(2);
    } finally {
      LibgitRepository.reopenAfter = before;
    }
  });

  it('commits as the repository\'s author where none is given, at the time it is told', async () => {
    const dir = history();
    const env = { GIT_AUTHOR_NAME: 'Cy', GIT_AUTHOR_EMAIL: 'cy@example.org', GIT_COMMITTER_NAME: 'Cy', GIT_COMMITTER_EMAIL: 'cy@example.org', GIT_AUTHOR_DATE: '@1700000100 +0200', GIT_COMMITTER_DATE: '@1700000100 +0200' };
    const p = ProgramRepository.at(dir, env);
    const n = new LibgitRepository(lg!, dir, env, GitProgram.at(dir, env));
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
    // Several: all, or none where one is not as expected.
    expect(await n.setRefs([{ name: 'refs/heads/a', oid: head, expect: null }, { name: 'refs/heads/new', oid: null, expect: parent }])).toBe(true);
    expect(git(dir, 'rev-parse', 'refs/heads/a')).toBe(head);
    expect(git(dir, 'for-each-ref', 'refs/heads/new')).toBe('');
    expect(await n.setRefs([{ name: 'refs/heads/b', oid: head }, { name: 'refs/heads/a', oid: parent, expect: parent }], { mayFail: true })).toBe(false);
    expect(git(dir, 'for-each-ref', 'refs/heads/b')).toBe('');
    expect(git(dir, 'rev-parse', 'refs/heads/a')).toBe(head);
    // Its locks let go: changed again at once.
    expect(await n.setRefs([{ name: 'refs/heads/a', oid: parent, expect: head }])).toBe(true);
    // Never to what is not in the history (0832): none of them moved.
    const nowhere = 'f'.repeat(head.length);
    expect(await n.setRefs([{ name: 'refs/heads/c', oid: head }, { name: 'refs/heads/a', oid: nowhere }], { mayFail: true })).toBe(false);
    await expect(n.setRefs([{ name: 'refs/heads/a', oid: nowhere }])).rejects.toThrow(/not in this history/);
    expect(await n.setRef('refs/heads/a', nowhere, { mayFail: true })).toBe(false);
    expect(git(dir, 'rev-parse', 'refs/heads/a')).toBe(parent);
    expect(git(dir, 'for-each-ref', 'refs/heads/c')).toBe('');
    expect(await n.deleteRef('refs/heads/a')).toBe(true);
    expect(await n.deleteRef('refs/heads/none')).toBe(true);
    expect(git(dir, 'for-each-ref', 'refs/heads/a')).toBe('');
  });

  it('sees the working tree as git status and ls-files do', async () => {
    const { p, n, pd, nd } = twins(history());
    inBoth([pd, nd], (d) => {
      writeFileSync(join(d, 'notes.md'), '# Notes\n\nThe tide turned.\n');
      writeFileSync(join(d, 'new [1].md'), 'A name git would take as a pattern.\n');
      writeFileSync(join(d, 'new1.md'), 'The name that pattern matches.\n');
      // Names libgit2 reads otherwise as pathspecs: # a comment (no path at all), ! a negation.
      writeFileSync(join(d, '#ideas.md'), 'A note named as a tag.\n');
      writeFileSync(join(d, '!loud.md'), 'A note named as a shout.\n');
      mkdirSync(join(d, '#tags'));
      writeFileSync(join(d, '#tags', 'one.md'), 'one\n');
      rmSync(join(d, 'run.sh'));
      mkdirSync(join(d, 'drafts', 'deeper'), { recursive: true });
      writeFileSync(join(d, 'drafts', 'a.md'), 'a\n');
      writeFileSync(join(d, 'drafts', 'deeper', 'b.md'), 'b\n');
      writeFileSync(join(d, '.gitignore'), 'build/\n');
      mkdirSync(join(d, 'build'));
      writeFileSync(join(d, 'build', 'out.txt'), 'ignored\n');
      writeFileSync(join(d, 'x.kuraa-tmp-1'), 'a file being written\n');
      // A repository of its own inside the workspace (0136): never looked into.
      git(d, 'init', '-q', 'inner');
      writeFileSync(join(d, 'inner', 'secret.md'), 'theirs\n');
    });
    const sorted = (s: { path: string; code: string }[]) => [...s].sort((a, b) => (a.path < b.path ? -1 : 1));
    expect(sorted(await n.status())).toEqual(sorted(await p.status()));
    expect(sorted(await n.status({ quiet: true }))).toEqual(sorted(await p.status({ quiet: true })));
    // Asked of some paths alone (0613 2H: the outside sweep's), each by its name, a folder's files under it.
    for (const paths of [['drafts'], ['drafts/deeper', 'notes.md', 'run.sh'], ['new [1].md'], ['new [1].md', 'drafts'], ['inner', 'build'], ['draft'], ['#ideas.md'], ['#ideas.md', 'notes.md'], ['!loud.md', 'drafts'], ['#tags'], []]) {
      expect(sorted(await n.status({ paths })), JSON.stringify(paths)).toEqual(sorted(await p.status({ paths })));
    }
    expect((await n.status({ paths: ['drafts'] })).map((s) => s.path).sort()).toEqual(['drafts/a.md', 'drafts/deeper/b.md']);
    for (const o of [undefined, { others: true }, { tracked: false, others: true }, { tracked: false, others: true, pattern: '*.kuraa-tmp-*' }, { paths: ['drafts', 'chapter one', 'new [1].md'], others: true }, { paths: [] }]) {
      expect((await n.files(o)).sort(), JSON.stringify(o)).toEqual((await p.files(o)).sort());
    }
  });

  it('stages and unstages as git add -A and rm --cached do, each path by its name alone', async () => {
    const { p, n, pd, nd } = twins(history());
    inBoth([pd, nd], (d) => {
      writeFileSync(join(d, 'notes.md'), '# Notes\n\nThe tide turned.\n');
      writeFileSync(join(d, 'new [1].md'), 'A name git would take as a pattern.\n');
      writeFileSync(join(d, 'new1.md'), 'The name that pattern matches.\n');
      // Names libgit2 reads otherwise as pathspecs: # a comment (no path at all), ! a negation.
      writeFileSync(join(d, '#ideas.md'), 'A note named as a tag.\n');
      writeFileSync(join(d, '!loud.md'), 'A note named as a shout.\n');
      mkdirSync(join(d, '#tags'));
      writeFileSync(join(d, '#tags', 'one.md'), 'one\n');
      rmSync(join(d, 'run.sh'));
      rmSync(join(d, 'chapter one', 'scene.md'));
      mkdirSync(join(d, 'drafts', 'deeper'), { recursive: true });
      writeFileSync(join(d, 'drafts', 'a.md'), 'a\n');
      writeFileSync(join(d, 'drafts', 'deeper', 'b.md'), 'b\n');
      writeFileSync(join(d, 'drafts', 'skip.log'), 'ignored\n');
      writeFileSync(join(d, '.gitignore'), '*.log\n');
      git(d, 'init', '-q', 'drafts/inner');
      writeFileSync(join(d, 'drafts', 'inner', 'secret.md'), 'theirs\n');
    });
    const steps: [string, string[]][] = [
      ['stage', ['notes.md', 'new [1].md', 'run.sh']],
      ['stage', ['#ideas.md', '!loud.md']],
      ['stage', ['#tags']],
      ['stage', ['drafts', 'chapter one', 'gone.md']],
      ['unstage', ['drafts/deeper']],
      ['unstage', ['nothing.md']],
      ['stage', ['.']],
    ];
    const take = async (steps: [string, string[]][]) => {
      for (const [what, paths] of steps) {
        await p[what as 'stage'](paths);
        await n[what as 'stage'](paths);
        const at = `${what} ${paths.join(', ')}`;
        expect(await n.indexTree(), at).toBe(await p.indexTree());
        expect(gitStatus(nd), at).toBe(gitStatus(pd));
      }
    };
    await take(steps);
    // A file named is taken by itself (0323): a folder become a file of its name, a file become a folder, and a file
    // kept though it is of a kind ignored, changed.
    inBoth([pd, nd], (d) => git(d, 'add', '-f', 'drafts/skip.log'));
    inBoth([pd, nd], (d) => {
      rmSync(join(d, 'drafts', 'deeper'), { recursive: true });
      writeFileSync(join(d, 'drafts', 'deeper'), 'Now a file.\n');
      rmSync(join(d, 'notes.md'));
      mkdirSync(join(d, 'notes.md'));
      writeFileSync(join(d, 'notes.md', 'part.md'), 'Now a folder.\n');
      writeFileSync(join(d, 'drafts', 'skip.log'), 'Kept, changed.\n');
    });
    await take([
      ['stage', ['drafts/deeper']],
      ['stage', ['notes.md/part.md']],
      ['stage', ['drafts/skip.log']],
      ['stage', ['notes.md']],
    ]);
    // The same back again, among many files new to the index: past the first few, what the index holds is read from
    // its entries at once (0370).
    inBoth([pd, nd], (d) => {
      rmSync(join(d, 'drafts', 'deeper'));
      mkdirSync(join(d, 'drafts', 'deeper'));
      writeFileSync(join(d, 'drafts', 'deeper', 'c.md'), 'A folder again.\n');
      rmSync(join(d, 'notes.md'), { recursive: true });
      writeFileSync(join(d, 'notes.md'), 'A file again.\n');
      mkdirSync(join(d, 'many'));
      for (let i = 0; i < 80; i++) writeFileSync(join(d, 'many', `m${i}.md`), `${i}\n`);
    });
    await take([['stage', [...Array.from({ length: 80 }, (_, i) => `many/m${i}.md`), 'drafts/deeper/c.md', 'notes.md']]]);
  });

  it('never stages a link, which every other device refuses, but takes one gone out (0613 M3)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const staged = () => git(dir, 'ls-files', '-s').split('\n');
    const names = () => staged().map((l) => l.split('\t')[1]);
    const linkEntry = staged().find((l) => l.endsWith('\tlink.md'))!;
    expect(linkEntry).toMatch(/^120000 /);
    // New links: named, in a folder named, and the whole workspace; one the history has, pointed elsewhere.
    symlinkSync('notes.md', join(dir, 'new-link.md'));
    mkdirSync(join(dir, 'linked'));
    writeFileSync(join(dir, 'linked', 'a.md'), 'A file beside a link.\n');
    symlinkSync('../notes.md', join(dir, 'linked', 'in.md'));
    symlinkSync('chapter one', join(dir, 'folder-link'));
    rmSync(join(dir, 'link.md'));
    symlinkSync('run.sh', join(dir, 'link.md'));
    await n.stage(['new-link.md', 'linked', 'link.md', 'folder-link']);
    const left = () => {
      expect(names()).toContain('linked/a.md');
      for (const p of ['new-link.md', 'linked/in.md', 'folder-link']) expect(names()).not.toContain(p);
      expect(staged()).toContain(linkEntry);
    };
    left();
    await n.stage(['.']);
    left();
    // As a commit of the working tree's files from an index of its own (a space's), and a first commit of a folder
    // holding one.
    const made = await n.commitFiles({ base: await n.head(), changes: ['new-link.md', 'linked', 'folder-link', 'link.md'].map((path) => ({ path })), message: 'Links\n' });
    const listed = git(dir, 'ls-tree', '-r', '--name-only', made!.tree).split('\n');
    expect(listed).toContain('linked/a.md');
    for (const p of ['new-link.md', 'linked/in.md', 'folder-link']) expect(listed).not.toContain(p);
    // One the history has stays as it has it there.
    expect(git(dir, 'ls-tree', made!.tree, 'link.md')).toBe(git(dir, 'ls-tree', 'HEAD', 'link.md'));
    const fresh = mkdtempSync(join(tmpdir(), 'kuraa-libgit-'));
    dirs.push(fresh);
    git(fresh, 'init', '-q', '-b', 'main');
    writeFileSync(join(fresh, 'one.md'), 'One.\n');
    symlinkSync('one.md', join(fresh, 'two.md'));
    const f = new LibgitRepository(lg!, fresh, { GIT_AUTHOR_NAME: 'Cy', GIT_AUTHOR_EMAIL: 'cy@example.org', GIT_COMMITTER_NAME: 'Cy', GIT_COMMITTER_EMAIL: 'cy@example.org' });
    opened.push(f);
    await f.commitAll('Initialise workspace');
    expect(git(fresh, 'ls-tree', '-r', '--name-only', 'HEAD')).toBe('one.md');
    // One gone: taken out, as any file gone is.
    rmSync(join(dir, 'link.md'));
    await n.stage(['link.md']);
    expect(names()).not.toContain('link.md');
  });

  it('commits the working tree\'s files from an index of its own without touching the repository\'s', async () => {
    const { p, n, pd, nd } = twins(history());
    inBoth([pd, nd], (d) => {
      writeFileSync(join(d, 'notes.md'), '# Notes\n\nThe tide turned.\n');
      rmSync(join(d, 'run.sh'));
      mkdirSync(join(d, 'drafts'));
      writeFileSync(join(d, 'drafts', 'a.md'), 'a\n');
      writeFileSync(join(d, 'new [1].md'), 'n\n');
      writeFileSync(join(d, 'new1.md'), 'm\n');
    });
    const head = (await p.head())!;
    const index = await p.indexTree();
    const tree = async (r: Repository, base: string | null, paths: readonly string[]) => (await r.commitFiles({ base, changes: paths.map((path) => ({ path })), message: 'Files\n', always: true }))!.tree;
    for (const [base, paths] of [[head, ['notes.md', 'run.sh', 'drafts', 'new [1].md']], [null, ['notes.md', 'drafts']], [head, []]] as const) {
      expect(await tree(n, base, paths), JSON.stringify(paths)).toBe(await tree(p, base, paths));
    }
    expect(await n.indexTree()).toBe(index);
    expect(gitStatus(nd)).toBe(gitStatus(pd));
  });

  it('commits files by one rule for modes, as git\'s core.fileMode says, from either index, and keeps a file\'s mode for bytes given (0613 2B)', async () => {
    for (const fileMode of ['true', 'false']) {
      const { p, n, pd, nd } = twins(history());
      inBoth([pd, nd], (d) => {
        git(d, 'config', 'core.fileMode', fileMode);
        // notes.md made a script, run.sh one no longer, and a new script.
        chmodSync(join(d, 'notes.md'), 0o755);
        chmodSync(join(d, 'run.sh'), 0o644);
        writeFileSync(join(d, 'new.sh'), '#!/bin/sh\n');
        chmodSync(join(d, 'new.sh'), 0o755);
      });
      const trusted = fileMode === 'true' && process.platform !== 'win32';
      const modes = (d: string, rev: string) => ['notes.md', 'run.sh', 'new.sh'].map((f) => `${git(d, 'ls-tree', rev, f).split(' ')[0] || '100644'} ${f}`).join('\n');
      // Not trusted, each keeps the base's mode (a new file 100644): the base's run.sh is 100755 only where git took the
      // bit it was given (not on Windows, whose git add records none).
      const want = trusted ? '100755 notes.md\n100644 run.sh\n100755 new.sh' : modes(pd, 'HEAD');
      const files = ['notes.md', 'run.sh', 'new.sh'].map((path) => ({ path }));
      const at = { ...ada, time: 1700000500 };
      for (const [r, d] of [[p, pd], [n, nd]] as const) {
        const head = (await r.head())!;
        // From an index of its own (a space's), and from the repository's (the branch checked out).
        const apart = await r.commitFiles({ base: head, changes: files, message: 'Modes\n', author: at, committer: at });
        expect(modes(d, apart!.tree), `${fileMode} apart`).toBe(want);
        const own = await r.commitFiles({ base: head, changes: files, message: 'Modes\n', author: at, committer: at, ref: 'HEAD', expect: head });
        expect(modes(d, own!.commit), `${fileMode} own`).toBe(want);
        expect(own!.tree).toBe(apart!.tree);
        // Bytes given: the mode the base has there.
        const bytes = await r.commitFiles({ base: own!.commit, changes: [{ path: 'run.sh', content: '#!/bin/sh\necho bye\n' }, { path: 'other.md', content: 'Other.\n' }], message: 'Bytes\n', author: at, committer: at });
        expect(git(d, 'ls-tree', bytes!.tree, 'run.sh').split(' ')[0]).toBe(git(d, 'ls-tree', own!.commit, 'run.sh').split(' ')[0]);
        expect(git(d, 'ls-tree', bytes!.tree, 'other.md').split(' ')[0]).toBe('100644');
      }
      expect(await n.head()).toBe(await p.head());
    }
  });

  it('checks out files, branches, and moves the branch forward, as git checkout and merge --ff-only do', async () => {
    const { p, n, pd, nd } = twins(history());
    // A branch ahead, and one beside: made by git, the same commits in each.
    inBoth([pd, nd], (d) => {
      const at = { ...process.env, GIT_AUTHOR_DATE: '@1700001000 +0000', GIT_COMMITTER_DATE: '@1700001000 +0000' };
      execFileSync('git', ['checkout', '-q', '-b', 'ahead'], { cwd: d });
      writeFileSync(join(d, 'notes.md'), '# Notes\n\nAhead.\n');
      mkdirSync(join(d, 'more'));
      writeFileSync(join(d, 'more', 'new.md'), 'new\n');
      rmSync(join(d, 'chapter one'), { recursive: true });
      execFileSync('git', ['add', '-A'], { cwd: d });
      execFileSync('git', ['commit', '-q', '-m', 'Ahead'], { cwd: d, env: at });
      execFileSync('git', ['checkout', '-q', 'main'], { cwd: d });
      // A change here the move forward does not touch.
      writeFileSync(join(d, 'plot', 'outline.md'), 'Changed here.\n');
    });
    const ahead = (await p.commitAt('ahead'))!;
    expect((await n.fastForward('side')).ok).toBe((await p.fastForward('side')).ok);
    expect(await n.head()).toBe(await p.head());
    // And one it would overwrite: refused, nothing changed.
    inBoth([pd, nd], (d) => writeFileSync(join(d, 'notes.md'), 'Changed here too.\n'));
    const refused = [await p.fastForward(ahead), await n.fastForward(ahead)];
    expect(refused.map((r) => r.ok)).toEqual([false, false]);
    expect(await n.head()).toBe(await p.head());
    expect(filesOf(nd)).toEqual(filesOf(pd));
    // One not in the commit: nothing done (the program refuses the whole command; libgit2 passes over it).
    await p.checkoutFiles('HEAD', ['none.md']);
    await n.checkoutFiles('HEAD', ['none.md']);
    expect(filesOf(nd)).toEqual(filesOf(pd));
    await p.checkoutFiles('HEAD', ['notes.md']);
    await n.checkoutFiles('HEAD', ['notes.md']);
    expect(filesOf(nd)).toEqual(filesOf(pd));
    expect(gitStatus(nd)).toBe(gitStatus(pd));
    const moved = [await p.fastForward(ahead), await n.fastForward(ahead)];
    expect(moved.map((r) => r.ok)).toEqual([true, true]);
    expect(await n.head()).toBe(ahead);
    expect(git(nd, 'symbolic-ref', 'HEAD')).toBe('refs/heads/main');
    expect(filesOf(nd)).toEqual(filesOf(pd));
    expect(gitStatus(nd)).toBe(gitStatus(pd));
    expect(git(nd, 'reflog', '-1', '--format=%gs', 'main')).toBe(`merge ${ahead}: Fast-forward`);
    // Already there: nothing to do.
    expect((await n.fastForward('HEAD~1')).ok).toBe(true);
    // A branch that would overwrite a change here: refused by both, nothing changed.
    await expect(p.checkoutBranch('elsewhere', 'side')).rejects.toThrow();
    await expect(n.checkoutBranch('elsewhere', 'side')).rejects.toThrow();
    expect(await n.branch()).toBe('main');
    expect(filesOf(nd)).toEqual(filesOf(pd));
    await p.checkoutFiles('HEAD', ['plot/outline.md']);
    await n.checkoutFiles('HEAD', ['plot/outline.md']);
    await p.checkoutBranch('elsewhere', 'side');
    await n.checkoutBranch('elsewhere', 'side');
    expect(await n.branch()).toBe('elsewhere');
    expect(await n.head()).toBe(await p.head());
    expect(filesOf(nd)).toEqual(filesOf(pd));
    expect(gitStatus(nd)).toBe(gitStatus(pd));
  });

  it('refuses to move forward to a commit with a version not on this device, and writes nothing (0756)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const was = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD');
    const at = { ...process.env, GIT_AUTHOR_DATE: '@1700001000 +0000', GIT_COMMITTER_DATE: '@1700001000 +0000' };
    execFileSync('git', ['checkout', '-q', '-b', 'ahead'], { cwd: dir });
    // libgit2 writes in the trees' order: the first file before it reaches the one it cannot read.
    writeFileSync(join(dir, 'aaa.md'), 'Written first, if anything is.\n');
    writeFileSync(join(dir, 'zzz.pdf'), 'Let go of on this device.\n');
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-q', '-m', 'Ahead'], { cwd: dir, env: at });
    execFileSync('git', ['checkout', '-q', was], { cwd: dir });
    const gone = git(dir, 'rev-parse', 'ahead:zzz.pdf');
    rmSync(join(dir, '.git', 'objects', gone.slice(0, 2), gone.slice(2)));
    const [files, status] = [filesOf(dir), gitStatus(dir)];
    const r = await n.fastForward('ahead');
    expect(r.ok).toBe(false);
    expect(r.said).toContain(gone);
    expect(filesOf(dir)).toEqual(files);
    expect(gitStatus(dir)).toBe(status);
    await expect(n.checkoutBranch('elsewhere', 'ahead')).rejects.toThrow(gone);
    expect(filesOf(dir)).toEqual(files);
    expect(await n.branch()).toBe(was);
  });

  it('pairs renames by likeness only among versions on this device, and by the same content where one is not (0756)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const text = Array.from({ length: 40 }, (_, i) => `Line ${i} of a long note.`).join('\n');
    writeFileSync(join(dir, 'old.md'), `${text}\n`);
    writeFileSync(join(dir, 'same.md'), 'Moved as it is.\n');
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-q', '-m', 'Before'], { cwd: dir });
    rmSync(join(dir, 'old.md'));
    rmSync(join(dir, 'same.md'));
    writeFileSync(join(dir, 'new.md'), `${text}\nOne line more.\n`);
    writeFileSync(join(dir, 'moved.md'), 'Moved as it is.\n');
    execFileSync('git', ['add', '-A'], { cwd: dir });
    execFileSync('git', ['commit', '-q', '-m', 'After'], { cwd: dir });
    const [from, to] = [(await n.commitAt('HEAD~1'))!, (await n.commitAt('HEAD'))!];
    const said = (cs: Change[]) => cs.map((c) => `${c.from ? `${c.from} → ` : ''}${c.path}${c.new ? '' : ' (gone)'}`).sort();
    expect(said(await n.changes(from, to, { renames: true }))).toEqual(['old.md → new.md', 'same.md → moved.md']);
    const gone = git(dir, 'rev-parse', 'HEAD~1:old.md');
    rmSync(join(dir, '.git', 'objects', gone.slice(0, 2), gone.slice(2)));
    const fresh = new LibgitRepository(lg!, dir);
    opened.push(fresh);
    expect(said(await fresh.changes(from, to, { renames: true }))).toEqual(['new.md', 'old.md (gone)', 'same.md → moved.md']);
  });

  it('makes a first commit of the working tree as git commit does, and keeps files as they are stored', async () => {
    const make = () => {
      const d = mkdtempSync(join(tmpdir(), 'kuraa-libgit-'));
      dirs.push(d);
      git(d, 'init', '-q', '-b', 'main');
      writeFileSync(join(d, 'one.md'), 'One.\r\nWith a Windows line ending.\r\n');
      mkdirSync(join(d, 'folder'));
      writeFileSync(join(d, 'folder', 'two.md'), 'Two.\n');
      return d;
    };
    const pd = make();
    const nd = make();
    // A person's own git asked for Windows line endings: files are as they are stored all the same.
    git(nd, 'config', 'core.autocrlf', 'true');
    const env = { GIT_AUTHOR_NAME: 'Cy', GIT_AUTHOR_EMAIL: 'cy@example.org', GIT_COMMITTER_NAME: 'Cy', GIT_COMMITTER_EMAIL: 'cy@example.org', GIT_AUTHOR_DATE: '@1700000100 +0200', GIT_COMMITTER_DATE: '@1700000100 +0200' };
    const p = ProgramRepository.at(pd, env);
    const n = new LibgitRepository(lg!, nd, env);
    opened.push(p, n);
    await p.commitAll('Initialise workspace');
    await n.commitAll('Initialise workspace');
    expect(await n.head()).toBe(await p.head());
    expect(git(nd, 'config', '--local', 'core.autocrlf')).toBe('false');
    expect(git(nd, 'reflog', '-1', '--format=%gs', 'main')).toBe('commit (initial): Initialise workspace');
    expect(await n.status()).toEqual([]);
    expect(existsSync(join(nd, '.git', 'index.lock'))).toBe(false);
  });

  it('reads the person’s settings where there is no repository, as git config does there (who they are, as a desktop app joins)', async () => {
    const d = mkdtempSync(join(tmpdir(), 'kuraa-libgit-'));
    dirs.push(d);
    const [p, n] = [ProgramRepository.at(d), new LibgitRepository(lg!, d)];
    opened.push(p, n);
    const reads = async (r: Repository) => ({ name: await r.setting('user.name'), email: await r.setting('user.email'), none: await r.setting('kuraa.none') });
    expect(await n.isRepoTop()).toBe(false);
    expect(await reads(n)).toEqual(await reads(p));
  });

  it('reads and writes settings as git config does', async () => {
    const { p, n, pd, nd } = twins(history());
    // Several values of one, one in a section of its own, one with no value, one the person's own git has too.
    inBoth([pd, nd], (d) => {
      git(d, 'config', '--add', 'kuraa.online', 'origin');
      git(d, 'config', '--add', 'kuraa.online', 'backup');
      git(d, 'config', 'remote.Origin.url', 'https://example.org/a.git');
      git(d, 'config', 'remote.backup.url', 'https://example.org/b.git');
      writeFileSync(join(d, '.git', 'config'), `${readFileSync(join(d, '.git', 'config'), 'utf8')}[kuraa]\n\tflag\n`);
    });
    const reads = async (r: Repository) => ({
      name: await r.setting('user.name'),
      last: await r.setting('kuraa.online'),
      all: await r.settings('kuraa.online'),
      flag: await r.setting('kuraa.flag'),
      none: await r.setting('kuraa.none'),
      bad: await r.setting('nosection'),
      noneAll: await r.settings('kuraa.none'),
      urls: await r.settingsMatching('^remote\\..*\\.url$'),
      own: byName((await r.ownSettings()).filter(([k]) => !k.startsWith('core.'))),
    });
    // Each setting's values, in their order: where in the file a new one goes (which section of a name that is there
    // twice) is libgit2's and git's own, and nothing reads settings by their place.
    const byName = (all: [string, string][]) => {
      const out: Record<string, string[]> = {};
      for (const [k, v] of all) (out[k] ??= []).push(v);
      return out;
    };
    const listed = (d: string) => byName(git(d, 'config', '--local', '--list').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    expect(await reads(n)).toEqual(await reads(p));
    const steps: [string, (r: Repository) => Promise<void>][] = [
      ['set', (r) => r.setSetting('kuraa.genesis', 'abc')],
      ['set again', (r) => r.setSetting('kuraa.genesis', 'def')],
      ['add', (r) => r.addSetting('kuraa.removed', 'k1')],
      ['add another', (r) => r.addSetting('kuraa.removed', 'k2')],
      ['unset one of several (nothing)', (r) => r.unsetSetting('kuraa.removed')],
      ['unset by value', (r) => r.unsetSetting('kuraa.online', { value: '^origin$' })],
      ['unset all', (r) => r.unsetSetting('kuraa.removed', { all: true })],
      ['unset one', (r) => r.unsetSetting('kuraa.genesis')],
      ['unset none', (r) => r.unsetSetting('kuraa.none', { all: true })],
    ];
    for (const [what, step] of steps) {
      await step(p);
      await step(n);
      expect(await reads(n), what).toEqual(await reads(p));
      expect(listed(nd), what).toEqual(listed(pd));
    }
    // What another program set since is taken away too.
    git(nd, 'config', 'kuraa.elsewhere', 'x');
    await n.unsetSetting('kuraa.elsewhere', { all: true });
    expect(listed(nd)).toEqual(listed(pd));
    // One value of several: neither sets it.
    await n.addSetting('kuraa.two', 'a');
    await n.addSetting('kuraa.two', 'b');
    await expect(n.setSetting('kuraa.two', 'c')).rejects.toThrow();
  });

  it('adds and removes remotes as git remote does, and makes repositories as git init does', async () => {
    const { p, n, pd, nd } = twins(history());
    for (const r of [p, n]) {
      await r.addRemote('origin', 'https://example.org/a.git');
      await r.addRemote('backup', '/somewhere/else');
    }
    expect(await n.remotes()).toEqual(await p.remotes());
    expect(git(nd, 'config', '--local', '--list')).toBe(git(pd, 'config', '--local', '--list'));
    await expect(n.addRemote('origin', 'https://example.org/c.git')).rejects.toThrow();
    inBoth([pd, nd], (d) => git(d, 'update-ref', 'refs/remotes/origin/main', 'HEAD'));
    for (const r of [p, n]) {
      await r.removeRemote('origin');
      await r.removeRemote('none');
    }
    expect(await n.remotes()).toEqual(['backup']);
    expect(await n.remotes()).toEqual(await p.remotes());
    expect(git(nd, 'for-each-ref', 'refs/remotes')).toBe('');
    expect(git(nd, 'config', '--local', '--list')).toBe(git(pd, 'config', '--local', '--list'));

    const made = (branch?: string) => {
      const [a, b] = [mkdtempSync(join(tmpdir(), 'kuraa-libgit-')), mkdtempSync(join(tmpdir(), 'kuraa-libgit-'))];
      dirs.push(a, b);
      return { a: ProgramRepository.at(a), b: new LibgitRepository(lg!, b), ad: a, bd: b, branch };
    };
    for (const m of [made('main'), made()]) {
      opened.push(m.a, m.b);
      await m.a.init(m.branch);
      await m.b.init(m.branch);
      expect(await m.b.isRepoTop()).toBe(true);
      expect(git(m.bd, 'symbolic-ref', 'HEAD')).toBe(git(m.ad, 'symbolic-ref', 'HEAD'));
      expect(await m.b.head()).toBeNull();
      // Its settings as git's own (what each computer's git probes for), none missing.
      const keys = (d: string) => git(d, 'config', '--local', '--list', '--name-only').split('\n').sort();
      expect(keys(m.bd)).toEqual(expect.arrayContaining(keys(m.ad).filter((k) => k !== 'core.logallrefupdates')));
      // And made again over itself, nothing lost.
      writeFileSync(join(m.bd, 'kept.md'), 'kept\n');
      await m.b.commitAll('First');
      const head = await m.b.head();
      await m.b.init(m.branch);
      expect(await m.b.head()).toBe(head);
    }
  });

  it('pushes to and fetches from a remote as git does, where there is no git program', async () => {
    const { p, n, pd, nd } = twins(history());
    // A remote each, as an online copy is: a bare repository, here on the disk.
    const bare = (d: string) => {
      const b = `${d}-remote.git`;
      dirs.push(b);
      execFileSync('git', ['init', '-q', '--bare', '-b', 'main', b]);
      return b;
    };
    const [pb, nb] = [bare(pd), bare(nd)];
    await p.addRemote('copy', pb);
    await n.addRemote('copy', nb);
    const branches = async (r: Repository) => (await r.refs('refs/heads/')).map((x) => `${x.oid}:${x.name}`);
    // Each branch at the commit it is at, as online copies push.
    const first = [await p.push('copy', await branches(p)), await n.push('copy', await branches(n))];
    expect(first.map((r) => r.ok), JSON.stringify(first)).toEqual([true, true]);
    expect(first[1]!.out.split('\n').filter((l) => l.startsWith('!'))).toEqual([]);
    expect(git(nb, 'for-each-ref')).toBe(git(pb, 'for-each-ref'));
    expect(fetchHead(nd)).toBe('');

    // Another device pushes first: this one's push is refused, said as online copies look for it.
    inBoth([pb, nb], (b) => {
      const other = `${b}-other`;
      dirs.push(other);
      execFileSync('git', ['clone', '-q', b, other]);
      execFileSync('git', ['-C', other, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '--allow-empty', '-m', 'Elsewhere'], { env: { ...process.env, GIT_AUTHOR_DATE: '@1700002000 +0000', GIT_COMMITTER_DATE: '@1700002000 +0000' } });
      execFileSync('git', ['-C', other, 'push', '-q', 'origin', 'main']);
      execFileSync('git', ['-C', other, 'push', '-q', 'origin', '--delete', 'side']);
    });
    const ours = (await n.head())!;
    const tree = (await n.treeAt('HEAD'))!;
    const mine = { tree, parents: [ours], message: 'Here\n', author: ada, committer: ada };
    const [pc, nc] = [await p.writeCommit(mine), await n.writeCommit(mine)];
    const refused = [await p.push('copy', [`${pc}:refs/heads/main`]), await n.push('copy', [`${nc}:refs/heads/main`])];
    expect(refused.map((r) => r.ok)).toEqual([false, false]);
    for (const r of refused) {
      const rejected = r.out.split('\n').filter((l) => l.startsWith('!'));
      expect(rejected.length, r.out).toBe(1);
      expect(rejected.every((l) => /\[rejected\]|non-fast-forward|fetch first/.test(l)), r.out).toBe(true);
    }

    // Fetched: what the remote has, under the remote's name; a branch it no longer has, taken away.
    const spec = ['+refs/heads/*:refs/remotes/copy/*'];
    const fetched = [await p.fetch('copy', spec), await n.fetch('copy', spec)];
    expect(fetched.map((r) => r.ok)).toEqual([true, true]);
    expect(git(nd, 'for-each-ref', 'refs/remotes')).toBe(git(pd, 'for-each-ref', 'refs/remotes'));
    expect((await n.fetch('copy', spec)).ok).toBe(true);
    expect(git(nd, 'for-each-ref', '--format=%(refname)', 'refs/remotes')).toBe('refs/remotes/copy/main');
    expect(fetchHead(nd)).toBe('');

    // A remote not there: said, not thrown.
    await n.addRemote('gone', join(nd, 'no-such-remote.git'));
    const none = await n.fetch('gone', spec, { timeoutMs: 30_000 });
    expect(none.ok).toBe(false);
    expect(none.said).not.toBe('');
    // What a fetch brings checked as a device's pack is (0804): a commit git itself would refuse (an author with no
    // email) refused, by either git, and the refs left where they were.
    inBoth([pb, nb], (b) => {
      const tree = execFileSync('git', ['-C', b, 'mktree'], { input: '', encoding: 'utf8' }).trim();
      const odd = execFileSync('git', ['-C', b, 'hash-object', '-t', 'commit', '--literally', '-w', '--stdin'], {
        input: `tree ${tree}\nauthor nobody 1700000000 +0000\ncommitter Bo <bo@example.org> 1700000000 +0000\n\nOdd\n`, encoding: 'utf8',
      }).trim();
      git(b, 'update-ref', 'refs/heads/odd', odd);
    });
    const was = [git(pd, 'for-each-ref', 'refs/remotes'), git(nd, 'for-each-ref', 'refs/remotes')];
    // Libgit2's repository, fetching by the git program where there is one, and by libgit2 where not.
    const withProgram = new LibgitRepository(lg!, pd, {}, GitProgram.at(pd));
    opened.push(withProgram);
    for (const r of [await withProgram.fetch('copy', spec), await n.fetch('copy', spec)]) {
      expect(r.ok).toBe(false);
      // Said by Kuraa's reading of the commit, or by libgit2's own, which may read it first (fetching, or walking it).
      expect(r.said).toMatch(/e-?mail/);
    }
    expect([git(pd, 'for-each-ref', 'refs/remotes'), git(nd, 'for-each-ref', 'refs/remotes')]).toEqual(was);
    // A host stopped between a fetch setting its refs and their check (0809): the refs it set, as plain git sets them,
    // and its note of where it began. The next fetch checks from there, and puts back what is not sound.
    const begun = (await n.refs('refs/remotes/copy/')).map((x) => ({ name: x.name, oid: x.oid }));
    git(nd, 'fetch', '-q', nb, '+refs/heads/*:refs/remotes/copy/*');
    expect(git(nd, 'for-each-ref', '--format=%(refname)', 'refs/remotes/copy/odd')).toBe('refs/remotes/copy/odd');
    const note = join(nd, '.git', 'kuraa', 'history', 'fetch-checking', `${createHash('sha1').update('copy\0refs/remotes/copy/').digest('hex').slice(0, 16)}.json`);
    mkdirSync(join(note, '..'), { recursive: true });
    writeFileSync(note, JSON.stringify(begun));
    const after = await n.fetch('copy', spec);
    expect(after.ok).toBe(false);
    expect(git(nd, 'for-each-ref', 'refs/remotes')).toBe(was[1]);
    expect(existsSync(note)).toBe(false);
    // Its refs not to be put back (one held by another's lock): its note kept, and they are put back by the next (0832).
    git(nd, 'fetch', '-q', nb, '+refs/heads/*:refs/remotes/copy/*');
    writeFileSync(note, JSON.stringify(begun));
    const lock = join(nd, '.git', 'refs', 'remotes', 'copy', 'odd.lock');
    writeFileSync(lock, '');
    const held = await n.fetch('copy', spec);
    expect(held.ok).toBe(false);
    expect(held.said).toMatch(/not yet put back/);
    expect(existsSync(note)).toBe(true);
    rmSync(lock);
    expect((await n.fetch('copy', spec)).ok).toBe(false);
    expect(git(nd, 'for-each-ref', 'refs/remotes')).toBe(was[1]);
    expect(existsSync(note)).toBe(false);
  });

  it('keeps a fetch no longer waited for checked once its libgit2 call ends, and starts no other from that remote meanwhile (1000 A10)', async () => {
    const dir = history();
    // The site has a commit this copy has not: the fetch asks for a pack, and its answer is held.
    const root = mkdtempSync(join(tmpdir(), 'kuraa-site-'));
    dirs.push(root);
    const bare = join(root, 'notes.git');
    execFileSync('git', ['clone', '-q', '--bare', dir, bare]);
    const tree = git(bare, 'rev-parse', 'main^{tree}');
    const newer = execFileSync('git', ['-C', bare, 'commit-tree', tree, '-p', 'main', '-m', 'Elsewhere'], { encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Bo', GIT_AUTHOR_EMAIL: 'bo@example.org', GIT_COMMITTER_NAME: 'Bo', GIT_COMMITTER_EMAIL: 'bo@example.org' } }).trim();
    git(bare, 'update-ref', 'refs/heads/main', newer);
    const site = await heldSite(root);
    try {
      const n = new LibgitRepository(lg!, dir);
      opened.push(n);
      await n.addRemote('site', `${site.url}/notes.git`);
      const spec = ['+refs/heads/*:refs/remotes/site/*'];
      const note = join(dir, '.git', 'kuraa', 'history', 'fetch-checking', `${createHash('sha1').update('site\0refs/remotes/site/').digest('hex').slice(0, 16)}.json`);
      // Its time up while the site holds its answer: said to have failed, and no longer waited for; libgit2's call goes on.
      const first = await n.fetch('site', spec, { timeoutMs: 1000 });
      expect(first.ok).toBe(false);
      expect(first.said).toMatch(/longer than/);
      await vi.waitFor(() => expect(site.asked()).toBe(1), { timeout: 10_000 });
      // What it began from still noted (it was taken away at once, and what the call set later went unchecked).
      expect(existsSync(note)).toBe(true);
      // No other fetch from that remote meanwhile.
      const again = await n.fetch('site', spec, { timeoutMs: 1000 });
      expect(again.ok).toBe(false);
      expect(again.said).toMatch(/still going/);
      expect(site.asked()).toBe(1);
      // The call ends: what it set checked, and the note taken away.
      site.release();
      await vi.waitFor(() => expect(existsSync(note)).toBe(false), { timeout: 30_000 });
      expect(git(dir, 'rev-parse', 'refs/remotes/site/main')).toBe(newer);
      // And the next fetch goes ahead.
      const next = await n.fetch('site', spec, { timeoutMs: 30_000 });
      expect(next.ok, next.said).toBe(true);
    } finally {
      site.release();
      await site.close();
    }
  });

  it('says a ref of several that could not be written, those before it changed, each whole, and the rest done when asked again (1000 S5)', async () => {
    const dir = history();
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const head = git(dir, 'rev-parse', 'HEAD');
    // Its lock is had, its write fails: something in the way of its reflog.
    const inTheWay = join(dir, '.git', 'logs', 'refs', 'heads', 'q');
    mkdirSync(inTheWay, { recursive: true });
    writeFileSync(join(inTheWay, 'kept'), '');
    const names = ['refs/heads/p', 'refs/heads/q', 'refs/heads/r'];
    const updates = names.map((name) => ({ name, oid: head }));
    await expect(n.setRefs(updates)).rejects.toThrow(/Could not change/);
    expect(await n.setRefs(updates, { mayFail: true })).toBe(false);
    const had = (await n.refs(...names)).map((r) => r.name);
    expect(had).not.toContain('refs/heads/q');
    // No lock left: what is left to change, changed.
    rmSync(inTheWay, { recursive: true });
    expect(await n.setRefs(updates.filter((u) => !had.includes(u.name)).map((u) => ({ ...u, expect: null })))).toBe(true);
    expect((await n.refs(...names)).map((r) => r.oid)).toEqual([head, head, head]);
  });

  it('stops the git program’s fetch past its time where its progress is asked for too (1000 S5)', async () => {
    const dir = history();
    const root = mkdtempSync(join(tmpdir(), 'kuraa-site-'));
    dirs.push(root);
    execFileSync('git', ['clone', '-q', '--bare', dir, join(root, 'notes.git')]);
    const site = await heldSite(root);
    // Not stopped: let go on in the end, so that the fetch succeeds and the test says so.
    const otherwise = setTimeout(() => site.release(), 15_000);
    try {
      git(dir, 'remote', 'add', 'site', `${site.url}/notes.git`);
      const r = await GitProgram.at(dir).fetch('site', ['+refs/heads/*:refs/remotes/site/*'], { timeoutMs: 1500, onProgress: () => undefined });
      expect(r.ok).toBe(false);
      expect(git(dir, 'for-each-ref', 'refs/remotes/site')).toBe('');
    } finally {
      clearTimeout(otherwise);
      site.release();
      await site.close();
    }
  }, 30_000);

  it('offers a remote over https the token the person gave Kuraa for its site, and only there (0285)', () => {
    const login = { username: 'oauth2', password: 'tok', protocol: 'https' as const, host: 'github.com' };
    expect(credentialFor('https://github.com/ada/notes.git', login)).toEqual({ type: 'Plain', username: 'oauth2', password: 'tok' });
    expect(credentialFor('https://GitHub.com:443/ada/notes.git', login)).toEqual({ type: 'Plain', username: 'oauth2', password: 'tok' });
    expect(credentialFor('/srv/git/notes.git', login)).toBeUndefined();
    // Security audit 2026-12-20, I-1 (0968): only where libgit2 connects to the site the token is for. An address
    // rewritten to another (insteadOf), one read two ways, or the same host over http: nothing.
    for (const elsewhere of ['https://evil.example/ada/notes.git', 'https://evil.example?@github.com/ada/notes.git', 'https://evil.example#@github.com/ada/notes.git', 'https://evil.example\\@github.com/ada/notes.git', 'http://github.com/ada/notes.git', 'https://github.com.evil.example/ada/notes.git']) {
      expect(credentialFor(elsewhere, login)).toBeUndefined();
    }
  });

  it('offers a remote over SSH the agent or the person\'s key, and nothing over https', () => {
    const agent = process.env.SSH_AUTH_SOCK;
    try {
      process.env.SSH_AUTH_SOCK = '/tmp/agent.sock';
      expect(credentialFor('git@github.com:ada/notes.git')).toEqual({ type: 'SSHKeyFromAgent', username: 'git' });
      expect(credentialFor('ssh://ada@example.org/notes.git')).toEqual({ type: 'SSHKeyFromAgent', username: 'ada' });
      expect(credentialFor('https://github.com/ada/notes.git')).toBeUndefined();
      expect(credentialFor('https://ada:token@github.com/ada/notes.git')).toBeUndefined();
      expect(credentialFor('/srv/git/notes.git')).toBeUndefined();
      expect(credentialFor('C:\\copies\\notes.git')).toBeUndefined();
    } finally {
      if (agent === undefined) delete process.env.SSH_AUTH_SOCK;
      else process.env.SSH_AUTH_SOCK = agent;
    }
  });

  it('finds the commits of some paths, by their messages, and a file through its renames, as git log does', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-libgit-'));
    dirs.push(dir);
    let minute = 0;
    const run = (...args: string[]) => {
      const at = `@${1700000000 + 60 * minute++} +0000`;
      execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } });
    };
    const write = (name: string, text: string) => writeFileSync(join(dir, name), text);
    const commit = (message: string) => {
      run('add', '-A');
      run('commit', '-q', '-m', message);
    };
    const long = (word: string) => Array.from({ length: 30 }, (_, i) => `${word} line ${i}`).join('\n') + '\n';
    run('init', '-q', '-b', 'main');
    run('config', 'user.name', 'Ada');
    run('config', 'user.email', 'ada@example.org');
    write('a.md', long('alpha'));
    write('b.md', long('beta'));
    commit('First\n\nKuraa-Note: one');
    write('a.md', `${long('alpha')}more\n`);
    commit('Alpha grows');
    run('checkout', '-q', '-b', 'side');
    rmSync(join(dir, 'b.md'));
    write('c.md', `${long('beta')}renamed\n`);
    commit('Side: beta becomes c');
    write('a.md', `${long('alpha')}more\nside\n`);
    commit('Side: alpha');
    run('checkout', '-q', 'main');
    write('other.md', 'other\n');
    commit('Main: other');
    run('merge', '-q', '--no-edit', 'side');
    rmSync(join(dir, 'c.md'));
    commit('Gone: c\n\nKuraa-Note: two');
    write('c.md', 'c again\n');
    rmSync(join(dir, 'a.md'));
    write('aa.md', `${long('alpha')}more\nside\nand moved\n`);
    commit('Back: c; alpha moved');
    const p = ProgramRepository.at(dir);
    const n = new LibgitRepository(lg!, dir);
    opened.push(p, n);
    const side = (await p.commitAt('side'))!;
    const first = (await p.commitAt('main~4'))!;
    const asks: LogOptions[] = [
      { from: ['HEAD'], paths: ['a.md'] },
      { from: ['HEAD'], paths: ['b.md'] },
      { from: ['HEAD'], paths: ['c.md'] },
      { from: ['HEAD'], paths: ['aa.md', 'other.md'] },
      { from: ['HEAD'], paths: ['a.md'], max: 1 },
      { from: ['HEAD'], paths: ['c.md'], max: 1, deleted: true },
      { from: ['HEAD'], paths: ['c.md'], max: 1, added: true },
      { from: ['HEAD'], paths: ['a.md'], added: true },
      { from: ['HEAD'], paths: ['a.md'], not: [side] },
      { from: ['HEAD'], paths: ['a.md'], merges: 'none' },
      { from: [side], paths: ['a.md'], not: [first] },
      { from: ['HEAD'], grep: '^Kuraa-Note: ' },
      { from: ['HEAD'], grep: '^Side', merges: 'none', max: 1 },
      { from: ['HEAD'], paths: ['none.md'] },
    ];
    const ids = (cs: { oid: string }[]) => cs.map((c) => c.oid);
    for (const o of asks) {
      expect(ids(await n.log(o)), JSON.stringify(o)).toEqual(ids(await p.log(o)));
      // Counted as logged: git rev-list leaves --diff-filter aside and counts none (a quirk nothing here asks).
      if (!o.added && !o.deleted) expect(await n.count(o), `count ${JSON.stringify(o)}`).toBe(await p.count(o));
      else expect(await n.count(o)).toBe((await n.log(o)).length);
    }
    for (const [rev, path] of [['HEAD', 'aa.md'], ['HEAD', 'c.md'], [side, 'c.md'], ['HEAD', 'other.md']] as const) {
      const said = (cs: { oid: string; path: string }[]) => cs.map((c) => `${c.oid.slice(0, 7)} ${c.path}`);
      expect(said(await n.fileLog(rev, path)), `${rev} ${path}`).toEqual(said(await p.fileLog(rev, path)));
      expect(said(await n.fileLog(rev, path, { max: 2 }))).toEqual(said(await p.fileLog(rev, path, { max: 2 })));
    }
    // Renames by likeness: the same pairs (git's measure and libgit2's agree where a file is mostly the same).
    const sorted = (cs: Change[]) => [...cs].sort((x, y) => (x.path < y.path ? -1 : 1));
    for (const [from, to] of [['HEAD~1', 'HEAD'], ['main~3', side], [null, 'HEAD']] as const) {
      expect(sorted(await n.changes(from, to, { renames: true })), `${from}..${to}`).toEqual(sorted(await p.changes(from, to, { renames: true })));
    }
    const all = ids(await p.log({ from: ['HEAD'] }));
    const [pc, nc] = [await p.changesOf(all, { renames: true }), await n.changesOf(all, { renames: true })];
    for (const id of all) expect(sorted(nc.get(id)!), id).toEqual(sorted(pc.get(id)!));
  });

  it('writes what arrives one by one with every commit after its parents and its files, whatever order it comes in (1125)', async () => {
    const dir = history();
    for (let i = 0; i < 12; i++) git(dir, 'commit', '-q', '--allow-empty', '-m', `more ${i}`);
    const n = new LibgitRepository(lg!, dir);
    opened.push(n);
    const ids = git(dir, 'rev-list', '--objects', '--all').split('\n').map((l) => l.split(' ')[0]!);
    for (const order of [[...ids].sort(), [...ids].sort().reverse(), ids]) {
      const out = heldFirst((await n.readMany(order)) as Map<string, { type: string; data: Buffer }>);
      expect([...out].sort()).toEqual([...new Set(ids)].sort());
      const at = new Map(out.map((id, i) => [id, i]));
      for (const line of git(dir, 'log', '--all', '--format=%H %T %P').split('\n')) {
        const [commit, ...before] = line.split(' ');
        for (const b of before.filter(Boolean)) expect(at.get(b)!, `${b} before ${commit}`).toBeLessThan(at.get(commit!)!);
      }
    }
  });

  it('makes a zip of a tree as git archive does, and says the repository\'s size as git count-objects does', async () => {
    const dir = history();
    const p = ProgramRepository.at(dir);
    const n = new LibgitRepository(lg!, dir);
    opened.push(p, n);
    const tree = (await p.treeAt('HEAD'))!;
    const files = (zip: Buffer) => Object.fromEntries(Object.entries(unzipSync(new Uint8Array(zip))).filter(([name]) => !name.endsWith('/')).map(([name, data]) => [name, Buffer.from(data).toString('utf8')]));
    expect(files(await n.zip(tree, 'notes'))).toEqual(files(await p.zip(tree, 'notes')));
    expect(await n.size()).toBe(await p.size());
    git(dir, 'repack', '-q', '-a', '-d');
    expect(await n.size()).toBe(await p.size());
  });

  it('hands what libgit2 is not asked here to the git program, and says so where there is none', async () => {
    const dir = history();
    const [, n] = both(dir);
    const alone = new LibgitRepository(lg!, dir);
    opened.push(alone);
    (await n.serveHttp({}, { hooks: dir })).stop();
    expect(() => alone.serveHttp({}, { hooks: dir })).toThrow('not something this device\'s git does');
    expect(await alone.head()).toBe(await n.head());
  });
});
