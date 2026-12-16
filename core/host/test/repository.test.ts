// The repository through the git program alone, the measure libgit2 is checked against (programRepository.ts; 0221,
// step 2, 0346); and no git command line anywhere else in the host.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isoTime } from '../src/repository.js';
import { ProgramRepository } from './programRepository.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const repos: ProgramRepository[] = [];

afterEach(() => {
  for (const r of repos.splice(0)) r.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function repo(): { dir: string; repo: ProgramRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-repo-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'First\n\nCo-authored-by: Bo <bo@example.org>');
  const r = ProgramRepository.at(dir);
  repos.push(r);
  return { dir, repo: r };
}

describe('a time as git writes it (%aI)', () => {
  it('says no offset as Z, and any other as ±hh:mm, whatever zone the computer is in', () => {
    const at = { name: 'A', email: 'a@example.org', time: 1764642314 };
    expect(isoTime({ ...at, zone: '+0000' })).toBe('2025-12-02T02:25:14Z');
    expect(isoTime({ ...at, zone: '+0545' })).toBe('2025-12-02T08:10:14+05:45');
    expect(isoTime({ ...at, zone: '-0500' })).toBe('2025-12-01T21:25:14-05:00');
  });
});

describe('the repository through the git program', () => {
  it('reads objects by id through one git kept running, and sees objects written after it started', async () => {
    const { dir, repo: r } = repo();
    const first = git(dir, 'rev-parse', 'HEAD:notes.md');
    expect((await r.read(first)).toString()).toBe('# Notes\n\nThe tide was out.\n');
    const later = await r.writeBlob('Written later.\n');
    const missing = 'f'.repeat(40);
    const got = await r.readMany([later, first, missing]);
    expect(got.get(later)?.data.toString()).toBe('Written later.\n');
    expect(got.get(first)?.type).toBe('blob');
    expect(got.get(missing)).toBeNull();
    // Named by a ref and a path: read then, as the ref is now.
    expect((await r.readMany(['HEAD:notes.md'])).get('HEAD:notes.md')?.data.toString()).toContain('tide');
  });

  it('reads a commit: its tree, parents, people and whole message', async () => {
    const { dir, repo: r } = repo();
    const c = (await r.commit('HEAD'))!;
    expect(c.oid).toBe(git(dir, 'rev-parse', 'HEAD'));
    expect(c.tree).toBe(git(dir, 'rev-parse', 'HEAD^{tree}'));
    expect(c.parents).toEqual([]);
    expect(c.author).toMatchObject({ name: 'Ada', email: 'ada@example.org' });
    expect(isoTime(c.author)).toBe(git(dir, 'log', '-1', '--format=%aI'));
    expect(c.message).toBe('First\n\nCo-authored-by: Bo <bo@example.org>\n');
    const [logged] = await r.log({ from: ['HEAD'] });
    expect(logged).toEqual(c);
  });

  it('follows a file back through a rename, saying where it was', async () => {
    const { dir, repo: r } = repo();
    git(dir, 'mv', 'notes.md', 'field.md');
    git(dir, 'commit', '-q', '-m', 'Rename');
    const history = await r.fileLog('HEAD', 'field.md');
    expect(history.map((c) => [c.message.trim().split('\n')[0], c.path])).toEqual([['Rename', 'field.md'], ['First', 'notes.md']]);
    const [renamed] = await r.changes(git(dir, 'rev-parse', 'HEAD^'), 'HEAD', { renames: true });
    expect(renamed).toMatchObject({ path: 'field.md', from: 'notes.md' });
    expect(await r.changes(git(dir, 'rev-parse', 'HEAD^'), 'HEAD')).toHaveLength(2);
  });

  it('moves a ref only from where it is expected to be', async () => {
    const { dir, repo: r } = repo();
    const head = (await r.head())!;
    const tree = (await r.treeAt(head))!;
    const next = await r.writeCommit({ tree, parents: [head], message: 'Again\n' });
    expect(await r.setRef('refs/heads/side', next, { expect: null })).toBe(true);
    expect(await r.setRef('refs/heads/side', head, { expect: null, mayFail: true })).toBe(false);
    await expect(r.setRef('refs/heads/side', head, { expect: head })).rejects.toThrow();
    expect(await r.setRef('refs/heads/side', head, { expect: next })).toBe(true);
    expect(await r.refs('refs/heads/')).toEqual([{ name: 'refs/heads/main', oid: head }, { name: 'refs/heads/side', oid: head }]);
    expect(git(dir, 'rev-parse', 'side')).toBe(head);
  });

  it('writes a tree with files set and taken out, a file becoming a folder', async () => {
    const { dir, repo: r } = repo();
    const blob = await r.writeBlob('In a folder.\n');
    const tree = await r.writeTree((await r.treeAt('HEAD'))!, new Map([['notes.md', null], ['notes.md/one.md', { mode: '100644', oid: blob }]]), join(dir, '.git', 'tmp'));
    expect((await r.list(tree, { recursive: true })).map((e) => e.path)).toEqual(['notes.md/one.md']);
    await expect(r.list('no-such-commit')).rejects.toThrow();
    expect(await r.list('no-such-commit', { mayFail: true })).toEqual([]);
  });

  it('commits files from the working tree without touching the index', async () => {
    const { dir, repo: r } = repo();
    mkdirSync(join(dir, 'drafts'));
    writeFileSync(join(dir, 'drafts', 'a[1].md'), 'A draft.\n');
    writeFileSync(join(dir, 'drafts', 'a1.md'), 'Not this one.\n');
    const made = await r.commitFiles({ base: await r.head(), changes: [{ path: 'drafts/a[1].md' }], message: 'A draft\n', tmpDir: join(dir, '.git', 'tmp') });
    expect((await r.list(made!.tree, { recursive: true })).map((e) => e.path)).toEqual(['drafts/a[1].md', 'notes.md']);
    expect(git(dir, 'status', '--porcelain')).toBe('?? drafts/');
  });
});

describe('no git command line outside the repository (0221, step 2)', () => {
  it('asks git only through the Repository: none of the host’s, the server’s or the sync’s sources runs it', () => {
    const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');
    // The git program's own place, and the sync contract's run for syncs written before 1.5.
    const allowed = new Set(['core/host/src/git.ts', 'core/host/src/gitProgram.ts', 'core/host/src/syncGit.ts']);
    const found: string[] = [];
    const walk = (d: string): void => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts') && !allowed.has(relative(root, p).replace(/\\/g, '/'))) {
          const text = readFileSync(p, 'utf8');
          for (const m of text.matchAll(/\.(run|out|spawn|start)\(\s*\[\s*(?:\.\.\.[\w.]+,\s*)*'[a-z-]+'/g)) found.push(`${relative(root, p)}: ${m[0]}`);
          if (/\bnew Git\(|\bspawnGit\(/.test(text)) found.push(`${relative(root, p)}: makes a git of its own`);
        }
      }
    };
    for (const pkg of ['core/host/src', 'core/server/src', 'components/sync-git/src']) walk(join(root, pkg));
    expect(found).toEqual([]);
  });
});
