// Files another device's work deletes, put away on this one, never removed outright (0822): to the Trash (here a stand-in
// that notes what it was given), in a folder named for the workspace, the files at their paths; many at once told to the
// person once; a file moved there, not deleted, never put away.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { startHost, type RunningHost } from './kuraa-host.js';

const FAST = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400, outsideCommitMs: 200 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
const dirs: string[] = [];
const running: RunningHost[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A folder's files, by their paths in it, with what each holds. */
function filesIn(top: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (at: string) => {
    for (const name of readdirSync(at)) {
      const p = join(at, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(top, p).split('\\').join('/')] = readFileSync(p, 'utf8');
    }
  };
  walk(top);
  return out;
}

async function setUp(files: number) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-incoming-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  mkdirSync(join(dir, 'chapters'));
  for (let i = 1; i <= files; i++) writeFileSync(join(dir, 'chapters', `${i}.md`), `# Chapter ${i}\n`);
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  // The Trash, standing in: what it was given, as it was then (the host lets go of its own copy after).
  const trashed: { name: string; files: Record<string, string> }[] = [];
  const h = await startHost({ dir, timings: FAST, trash: () => ({ put: async (p: string) => void trashed.push({ name: basename(p), files: filesIn(p) }) }) });
  running.push(h);
  /** Work from another device, Bo's: a clone changed there, and brought in here as a device's work is. */
  const fromBo = async (change: (clone: string) => void) => {
    const clone = mkdtempSync(join(tmpdir(), 'kuraa-incoming-bo-'));
    dirs.push(clone);
    git(clone, 'clone', '-q', dir, '.');
    git(clone, 'config', 'user.name', 'Bo');
    git(clone, 'config', 'user.email', 'bo@example.org');
    change(clone);
    git(clone, 'add', '-A');
    git(clone, 'commit', '-q', '-m', 'From Bo');
    git(dir, 'fetch', '-q', clone, '+HEAD:refs/remotes/bo/main');
    await h.host.serial((turn) => h.host.bringBranch(turn, 'main', 'refs/remotes/bo/main'));
  };
  return { dir, h, trashed, fromBo };
}

describe('files another device deletes (0822)', () => {
  it('a file git ignores here, at a name another device’s work adds, is put away, never written over (0832)', async () => {
    const { dir, trashed, fromBo } = await setUp(1);
    // Ignored here alone (this computer's own exclude), and holding what is this person's.
    writeFileSync(resolve(dir, git(dir, 'rev-parse', '--git-path', 'info/exclude')), 'secret.md\n');
    writeFileSync(join(dir, 'secret.md'), 'Mine, kept out of git.\n');
    await fromBo((clone) => writeFileSync(join(clone, 'secret.md'), 'Bo’s, committed.\n'));
    expect(readFileSync(join(dir, 'secret.md'), 'utf8')).toBe('Bo’s, committed.\n');
    expect(trashed).toHaveLength(1);
    expect(trashed[0]!.name).toMatch(/\(ignored here, in the way of a file of that name\)$/);
    expect(trashed[0]!.files).toEqual({ 'secret.md': 'Mine, kept out of git.\n' });
  });

  it('are put in the Trash here, at their paths in a folder named for the workspace, and many are told once', async () => {
    const { dir, h, trashed, fromBo } = await setUp(12);
    await fromBo((clone) => {
      for (let i = 1; i <= 11; i++) unlinkSync(join(clone, 'chapters', `${i}.md`));
    });
    expect(existsSync(join(dir, 'chapters', '1.md'))).toBe(false);
    expect(existsSync(join(dir, 'chapters', '12.md'))).toBe(true);
    expect(trashed).toHaveLength(1);
    expect(trashed[0]!.name).toMatch(/\(deleted on another device\)$/);
    expect(Object.keys(trashed[0]!.files)).toHaveLength(11);
    expect(trashed[0]!.files['chapters/3.md']).toBe('# Chapter 3\n');
    const told = h.host.deletedElsewhere.notices();
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ count: 11, by: ['Bo'], where: { trash: true } });
    h.host.deletedElsewhere.dismiss(told[0]!.id);
    expect(h.host.deletedElsewhere.notices()).toEqual([]);
  });

  it('are put back for everyone by whoever could have deleted them, as they were before (0824)', async () => {
    const { dir, h, fromBo } = await setUp(12);
    await fromBo((clone) => {
      for (let i = 1; i <= 11; i++) unlinkSync(join(clone, 'chapters', `${i}.md`));
    });
    const [told] = h.host.deletedElsewhere.notices();
    expect(await h.host.putBackDeletedElsewhere(told!.id)).toHaveLength(11);
    expect(readFileSync(join(dir, 'chapters', '7.md'), 'utf8')).toBe('# Chapter 7\n');
    // Committed, for every device: the history has them again, in a commit saying whose deletion it undid.
    expect(git(dir, 'ls-tree', '-r', '--name-only', 'HEAD')).toContain('chapters/7.md');
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Put back 11 files Bo deleted');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(h.host.deletedElsewhere.notices()).toEqual([]);
  });

  it('a few are put in the Trash without a word; a file moved there is moved here, not put away', async () => {
    const { dir, h, trashed, fromBo } = await setUp(6);
    await fromBo((clone) => {
      unlinkSync(join(clone, 'chapters', '1.md'));
      renameSync(join(clone, 'chapters', '2.md'), join(clone, 'chapters', 'two.md'));
    });
    expect(existsSync(join(dir, 'chapters', 'two.md'))).toBe(true);
    expect(trashed).toHaveLength(1);
    expect(Object.keys(trashed[0]!.files)).toEqual(['chapters/1.md']);
    expect(h.host.deletedElsewhere.notices()).toEqual([]);
    // Nothing left aside once put away.
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });
});
