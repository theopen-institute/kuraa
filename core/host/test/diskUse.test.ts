// What the workspaces here take on the disk (docs/decisions/0742-disk-use-in-settings-host.md): each workspace's folder,
// its history beside it without Kuraa's records, and those records, each counted; a folder gone, its history still.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DiskUseReader, taken, workspaceDiskUse } from '../src/diskUse.js';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function temp(): string {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-disk-')));
  dirs.push(d);
  return d;
}
const git = (dir: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });

/** A workspace as Kuraa makes one (0700): its git folder beside it, two versions, and three records in Kuraa's folder. */
function workspace(): { dir: string; gitDir: string } {
  const top = temp();
  const dir = join(top, 'w');
  const gitDir = join(top, 'w.git');
  mkdirSync(dir);
  git(top, 'init', '-q', `--separate-git-dir=${gitDir}`, dir);
  writeFileSync(join(dir, 'a.md'), 'x'.repeat(5000));
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'one');
  mkdirSync(join(dir, 'notes'));
  writeFileSync(join(dir, 'notes', 'b.md'), 'y'.repeat(3000));
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'two');
  mkdirSync(join(gitDir, 'kuraa', 'base'), { recursive: true });
  mkdirSync(join(gitDir, 'kuraa', 'shared'));
  writeFileSync(join(gitDir, 'kuraa', 'shared', 'records.json'), JSON.stringify([{ kind: 'a' }, { kind: 'b' }, { kind: 'c' }]));
  writeFileSync(join(gitDir, 'kuraa', 'base', 'log'), 'z'.repeat(20000));
  return { dir, gitDir };
}

describe('disk use', () => {
  it('says what the folder, its history and its records take, each counted', async () => {
    const { dir, gitDir } = workspace();
    const u = await workspaceDiskUse({ id: 'w', name: 'W', dir });
    // The folder: its two files (and the folder they are in), not the pointer to its history.
    expect(u.folder).toMatchObject({ files: 2 });
    expect(u.folder!.bytes).toBeGreaterThanOrEqual(8000);
    expect(u.history).toMatchObject({ versions: 2 });
    // Kuraa's folder is the records', not the history's.
    expect(u.records).toMatchObject({ records: 3 });
    expect(u.records!.bytes).toBeGreaterThanOrEqual(20000);
    // Between them, the whole git folder, but for the entry of Kuraa's folder itself.
    const whole = (await taken(gitDir))!.bytes;
    expect(whole - u.history!.bytes - u.records!.bytes).toBeGreaterThanOrEqual(0);
    expect(whole - u.history!.bytes - u.records!.bytes).toBeLessThanOrEqual(8192);
  });

  it('counts the sealed copy of the history with the history, not the records (0895)', async () => {
    const { dir, gitDir } = workspace();
    const before = await workspaceDiskUse({ id: 'w', name: 'W', dir });
    mkdirSync(join(gitDir, 'kuraa', 'history', 'pack-logs'), { recursive: true });
    writeFileSync(join(gitDir, 'kuraa', 'history', 'pack-logs', 'a.pack'), 'p'.repeat(40000));
    mkdirSync(join(gitDir, 'kuraa', 'history', 'sealed.git', 'objects'), { recursive: true });
    writeFileSync(join(gitDir, 'kuraa', 'history', 'sealed.git', 'objects', 'b'), 's'.repeat(40000));
    const u = await workspaceDiskUse({ id: 'w', name: 'W', dir });
    expect(u.records!.bytes).toBe(before.records!.bytes);
    expect(u.history!.bytes - before.history!.bytes).toBeGreaterThanOrEqual(80000);
    expect(u.history!.files).toBe(before.history!.files + 2);
  });

  it('says a folder gone is not there, and its history still, where the list had it', async () => {
    const { dir, gitDir } = workspace();
    rmSync(dir, { recursive: true });
    const u = await workspaceDiskUse({ id: 'w', name: 'W', dir, repository: gitDir });
    expect(u.folder).toBeNull();
    expect(u.history).toMatchObject({ versions: null });
    expect(u.records).toMatchObject({ records: 3 });
  });

  it('reads them all once while asked twice, a workspace taken out left off, and says what the disk has free', async () => {
    const a = workspace();
    const b = workspace();
    const reader = new DiskUseReader({
      root: () => a.dir,
      entries: () => [
        { id: 'a', name: 'A', dir: a.dir },
        { id: 'b', name: 'B', dir: b.dir },
      ],
      removed: (id) => id === 'b',
    });
    const first = reader.read();
    expect(reader.read()).toBe(first);
    const u = await first;
    expect(u.workspaces.map((w) => w.id)).toEqual(['a']);
    expect(u.disk!.free).toBeGreaterThan(0);
    expect(u.disk!.size).toBeGreaterThanOrEqual(u.disk!.free);
    expect(u.kept).toBeNull();
  });

  it('counts what is kept of workspaces deleted or taken off (0900), none where that folder is empty or not there', async () => {
    const a = workspace();
    const kept = join(temp(), 'Deleted workspaces');
    const reader = new DiskUseReader({ root: () => a.dir, entries: () => [{ id: 'a', name: 'A', dir: a.dir }], kept: () => kept });
    expect((await reader.read()).kept).toBeNull();
    mkdirSync(join(kept, 'B (deleted 2026-12-18)'), { recursive: true });
    expect((await reader.read()).kept).toBeNull();
    writeFileSync(join(kept, 'B (deleted 2026-12-18)', 'b.md'), 'x'.repeat(5000));
    const u = await reader.read();
    expect(u.kept!.files).toBe(1);
    expect(u.kept!.bytes).toBeGreaterThanOrEqual(5000);
  });

  it('counts the packages, tools and caches beside the workspaces together, none where no folder of theirs is there', async () => {
    const a = workspace();
    const top = temp();
    const reader = new DiskUseReader({ root: () => a.dir, entries: () => [], tools: () => [join(top, 'engines'), join(top, 'cache')] });
    expect((await reader.read()).tools).toBeNull();
    for (const f of ['engines', 'cache']) {
      mkdirSync(join(top, f));
      writeFileSync(join(top, f, 'x'), 'x'.repeat(5000));
    }
    const { tools } = await reader.read();
    expect(tools!.files).toBe(2);
    expect(tools!.bytes).toBeGreaterThanOrEqual(10_000);
  });
});
