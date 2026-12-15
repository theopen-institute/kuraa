// Files changed outside the app with no room open, committed (0373): copied in with the file browser, edited in another
// program, renamed or deleted there, or made while the app was not running; never what the computer makes for itself,
// and a file larger than 50 MB left, the file list saying why.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from './kuraa-host.js';

const FAST = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400, outsideCommitMs: 200 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHost[] = [];

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-outside-files-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nFirst.\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function start(dir: string): Promise<RunningHost> {
  const h = await startHost({ dir, timings: FAST });
  running.push(h);
  return h;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

/** The files of the commit checked out. */
const committed = (dir: string) => git(dir, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n').filter(Boolean);
const lastMessage = (dir: string) => git(dir, 'log', '-1', '--format=%s');

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('files changed outside the app (0373)', () => {
  it('commits a file copied in, never what the computer makes for itself', async () => {
    const dir = repo();
    await start(dir);
    mkdirSync(join(dir, 'sources'));
    writeFileSync(join(dir, 'sources', 'smith-2020.pdf'), '%PDF-1.4 smith');
    writeFileSync(join(dir, 'sources', '.DS_Store'), 'finder');
    writeFileSync(join(dir, '~$report.docx'), 'word is holding report.docx');
    await until(() => committed(dir).includes('sources/smith-2020.pdf'), 15_000, 'the copied file committed');
    expect(lastMessage(dir)).toBe('Create smith-2020.pdf');
    // A moment more: nothing else comes.
    await new Promise((r) => setTimeout(r, 600));
    expect(committed(dir).filter((p) => !p.startsWith('.kuraa/'))).toEqual(['notes.md', 'sources/smith-2020.pdf']);
  });

  it('commits an edit, a rename and a deletion made in another program to files no one has open', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'old.txt'), 'kept as it is\n');
    writeFileSync(join(dir, 'gone.txt'), 'to be deleted\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'More');
    await start(dir);
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nFirst.\n\nSecond, in another editor.\n');
    await until(() => git(dir, 'show', 'HEAD:notes.md').includes('Second'), 15_000, 'the edit committed');
    expect(lastMessage(dir)).toBe('Edit notes.md: Notes');
    renameSync(join(dir, 'old.txt'), join(dir, 'new.txt'));
    await until(() => committed(dir).includes('new.txt') && !committed(dir).includes('old.txt'), 15_000, 'the rename committed');
    expect(lastMessage(dir)).toBe('Rename old.txt to new.txt');
    unlinkSync(join(dir, 'gone.txt'));
    await until(() => !committed(dir).includes('gone.txt'), 15_000, 'the deletion committed');
    expect(lastMessage(dir)).toBe('Delete gone.txt');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('commits no deletion where the folder was emptied by no one’s choice, and loses nothing when its files come back (0816)', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'chapter.md'), '# One\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Chapter');
    await start(dir);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    const head = git(dir, 'rev-parse', 'HEAD');
    // Emptied as a disk taken away leaves a Linux mount point, or a sync program clears a folder a moment: every file
    // gone, the history still there.
    const aside = mkdtempSync(join(tmpdir(), 'kuraa-outside-aside-'));
    dirs.push(aside);
    const names = readdirSync(dir).filter((n) => n !== '.git');
    for (const n of names) renameSync(join(dir, n), join(aside, n));
    await new Promise((r) => setTimeout(r, 2000));
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    for (const n of names) renameSync(join(aside, n), join(dir, n));
    await new Promise((r) => setTimeout(r, 1000));
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(committed(dir)).toEqual(expect.arrayContaining(['notes.md', 'chapter.md', '.kuraa/format.json']));
    // A file deleted by hand is committed as before.
    unlinkSync(join(dir, 'chapter.md'));
    await until(() => !committed(dir).includes('chapter.md'), 15_000, 'the deletion by hand committed');
    expect(committed(dir)).toContain('notes.md');
  });

  it('commits what changed while the app was not running, as it starts', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'while-away.md'), '# While away\n');
    await start(dir);
    await until(() => committed(dir).includes('while-away.md'), 15_000, 'the file made while away committed');
    expect(lastMessage(dir)).toBe('Create while-away.md');
  });

  it('leaves a file larger than 50 MB, the file list saying why, and commits it once it is smaller', async () => {
    const dir = repo();
    const h = await start(dir);
    const big = join(dir, 'recording.wav');
    writeFileSync(big, '');
    truncateSync(big, 51 * 1024 * 1024);
    const tree = async () => ((await (await fetch(`${h.url}/api/tree`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { files: { path: string; notSynced?: string }[] }).files;
    await until(async () => !!(await tree()).find((f) => f.path === 'recording.wav')?.notSynced, 15_000, 'the large file said not synced');
    expect((await tree()).find((f) => f.path === 'recording.wav')!.notSynced).toMatch(/50 MB/);
    expect(committed(dir)).not.toContain('recording.wav');
    truncateSync(big, 1024);
    await until(() => committed(dir).includes('recording.wav'), 15_000, 'the smaller file committed');
    expect((await tree()).find((f) => f.path === 'recording.wav')!.notSynced).toBeUndefined();
  });

  it('leaves a room’s file to its room', async () => {
    const dir = repo();
    const h = await start(dir);
    const res = await fetch(`${h.url}/api/rooms?path=notes.md`, { headers: { authorization: `Bearer ${h.token}` } });
    expect(res.ok).toBe(true);
    const before = git(dir, 'rev-parse', 'HEAD');
    writeFileSync(join(dir, 'beside.txt'), 'made outside\n');
    await until(() => committed(dir).includes('beside.txt'), 15_000, 'the other file committed');
    // Only the file made outside: notes.md, whose room is open, is its room's to commit.
    expect(git(dir, 'diff', '--name-only', before, 'HEAD')).toBe('beside.txt');
  });
});
