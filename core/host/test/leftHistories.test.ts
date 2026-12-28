// Histories whose folder is gone (1066; leftHistories.ts): said with what they were of and what they hold; not one whose
// folder is there, that a workspace listed has, on a disk not connected, or open elsewhere; put away only as asked.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LeftHistories, onDiskAway } from '../src/leftHistories.js';
import { bootedAt } from '../src/processLock.js';
import { putAway } from '../src/putAway.js';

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

  it('a folder on a disk not connected is away, not gone', async () => {
    expect(await onDiskAway('/Volumes/A disk not here/Novel')).toBe(true);
    expect(await onDiskAway(join(top, 'gone'))).toBe(false);
  });
});
