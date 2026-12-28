// Histories whose folder is gone (1066; leftHistories.ts): said with what they were of and what they hold; not one whose
// folder is there, that a workspace listed has, on a disk not connected, or open elsewhere; put away only as asked, and put
// back as a folder whole (1068), or not at all.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LeftHistories, onDiskAway, type PutBack } from '../src/leftHistories.js';
import { bootedAt } from '../src/processLock.js';
import { putAway } from '../src/putAway.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { Spaces } from '../src/spaces.js';

const top = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-left-')));
afterAll(() => rmSync(top, { recursive: true, force: true }));
const repositories = join(top, 'repositories');
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });

/** A workspace's folder, its history beside it recording `folder` (0700). */
function workspace(name: string, folder?: string): { dir: string; id: string; gitDir: string } {
  const dir = join(top, 'work', name);
  const id = `${name}-0a1b2c.git`;
  const gitDir = join(repositories, id);
  mkdirSync(dir, { recursive: true });
  mkdirSync(repositories, { recursive: true });
  git(top, 'init', '-q', `--separate-git-dir=${gitDir}`, dir);
  writeFileSync(join(dir, 'a.md'), name);
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'one', '--date=2026-12-01T12:00:00Z');
  git(dir, 'config', 'kuraa.folder', folder ?? dir);
  return { dir, id, gitDir };
}

const unused = { root: () => join(top, 'new'), open: async () => ({ own: false }) as PutBack, log: () => undefined };

describe('histories whose folder is gone', () => {
  it('are listed, but for those something has; one is put away only as asked, and refused where its folder is back', async () => {
    const gone = workspace('Gone');
    const back = workspace('Back');
    const here = workspace('Here');
    const listed = workspace('Listed');
    const noted = workspace('Noted');
    const open = workspace('Open');
    const away = workspace('Away', '/Volumes/A disk not here/Away');
    for (const w of [gone, back, listed, noted, open, away]) rmSync(w.dir, { recursive: true });
    mkdirSync(join(open.gitDir, 'kuraa'));
    writeFileSync(join(open.gitDir, 'kuraa', 'host.lock'), `${process.ppid} ${bootedAt()}\n`);
    mkdirSync(join(repositories, 'not-a-history.git'));
    const kept = join(top, 'Deleted workspaces');
    const left = new LeftHistories({
      repositories: () => repositories,
      entries: () => [{ dir: listed.dir }, { dir: join(top, 'elsewhere'), repository: noted.gitDir }],
      putAway: (dir) => putAway(dir, { kept, log: () => undefined }),
      ...unused,
    });
    const said = await left.list();
    expect(said.map((h) => h.name).sort()).toEqual(['Back', 'Gone']);
    expect(said.find((h) => h.name === 'Gone')).toMatchObject({ id: gone.id, folder: gone.dir, versions: 1, last: expect.any(Number) as number });

    mkdirSync(back.dir);
    await expect(left.remove(back.id)).rejects.toThrow('in use');
    await expect(left.remove(here.id)).rejects.toThrow('in use');
    await expect(left.remove('../work')).rejects.toThrow('in use');
    expect(existsSync(back.gitDir)).toBe(true);
    expect(await left.remove(gone.id)).toEqual([]);
    expect(existsSync(gone.gitDir)).toBe(false);
    // Whole where it was put, to be had again.
    expect(git(join(kept, readdirSync(kept)[0]!), 'log', '--format=%s').trim()).toBe('one');
  });

  it('one is put back whole, the files of its spaces with it, under a free name; and where it cannot be, all is as it was', async () => {
    const w = workspace('Novel');
    mkdirSync(join(w.dir, 'parts', 'one'), { recursive: true });
    writeFileSync(join(w.dir, 'parts', 'one', 'ünï [1].md'), 'deep');
    writeFileSync(join(w.dir, 'run.sh'), '#!/bin/sh\n');
    chmodSync(join(w.dir, 'run.sh'), 0o755);
    git(w.dir, 'add', '.');
    git(w.dir, 'commit', '-qm', 'two');
    const space = '0123456789abcdef0123456789abcdef';
    const branch = git(w.dir, 'branch', '--show-current').trim();
    const spaces = new Spaces(repositoryAt(w.dir), w.dir);
    await spaces.refresh(branch);
    await spaces.commit(space, branch, [{ path: 'private/pay.csv', content: Buffer.from('secret') }], 'pay', async (raw) => raw);
    const refs = () => git(w.gitDir, 'for-each-ref');
    const was = refs();
    rmSync(w.dir, { recursive: true });
    const into = join(top, 'chosen');
    mkdirSync(join(into, 'Novel'), { recursive: true });
    const open = vi.fn<(dir: string) => Promise<PutBack>>();
    const left = new LeftHistories({ repositories: () => repositories, entries: () => [], putAway: async () => undefined, ...unused, open });

    // It would not open: no folder left, and the history listed as it was.
    open.mockRejectedValueOnce(new Error('no'));
    await expect(left.putBack(w.id, into)).rejects.toThrow('no');
    expect(readdirSync(into)).toEqual(['Novel']);
    expect((await left.list()).find((h) => h.id === w.id)?.folder).toBe(w.dir);
    await expect(left.putBack(w.id, 'chosen')).rejects.toThrow('Choose a folder');
    await expect(left.putBack(w.id, join(top, 'nowhere'))).rejects.toThrow('There is no folder');

    // Asked twice at once: once. Put away meanwhile: refused.
    open.mockImplementation(async (dir) => {
      git(dir, 'config', 'kuraa.folder', dir);
      return { own: false } as PutBack;
    });
    const twice = await Promise.allSettled([left.putBack(w.id, into), left.putBack(w.id, into), left.remove(w.id)]);
    expect(twice.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected', 'rejected']);
    const dir = join(into, 'Novel 2');
    expect(open).toHaveBeenLastCalledWith(dir);
    expect(readdirSync(into).sort()).toEqual(['Novel', 'Novel 2']);
    expect(readFileSync(join(dir, 'a.md'), 'utf8')).toBe('Novel');
    expect(readFileSync(join(dir, 'parts', 'one', 'ünï [1].md'), 'utf8')).toBe('deep');
    expect(readFileSync(join(dir, 'private', 'pay.csv'), 'utf8')).toBe('secret');
    expect(statSync(join(dir, 'run.sh')).mode & 0o111).not.toBe(0);
    // As git sees it, nothing is changed; and nothing was committed.
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(refs()).toBe(was);
    expect((await left.list()).some((h) => h.id === w.id)).toBe(false);
  });

  it('one with a file’s contents missing, or no version, is not put back', async () => {
    const broken = workspace('Broken');
    const blob = git(broken.dir, 'rev-parse', 'HEAD:a.md').trim();
    rmSync(join(broken.gitDir, 'objects', blob.slice(0, 2), blob.slice(2)), { force: true });
    rmSync(broken.dir, { recursive: true });
    const empty = workspace('Empty');
    git(empty.dir, 'update-ref', '-d', 'HEAD');
    rmSync(empty.dir, { recursive: true });
    const left = new LeftHistories({ repositories: () => repositories, entries: () => [], putAway: async () => undefined, ...unused });
    await expect(left.putBack(broken.id)).rejects.toThrow('not whole');
    await expect(left.putBack(empty.id)).rejects.toThrow('no version');
    expect(readdirSync(join(top, 'new'))).toEqual([]);
    expect((await left.list()).find((h) => h.id === empty.id)?.versions).toBe(0);
  });

  it('a folder on a disk not connected is away, not gone', async () => {
    expect(await onDiskAway('/Volumes/A disk not here/Novel')).toBe(true);
    expect(await onDiskAway(join(top, 'gone'))).toBe(false);
  });
});
