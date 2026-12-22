// Files changed outside the app with no room open, committed (0373): copied in with the file browser, edited in another
// program, renamed or deleted there, or made while the app was not running; never what the computer makes for itself,
// and a file larger than 50 MB left, the file list saying why.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { OutsideFiles } from '../src/outside-files.js';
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

  it('holds many files deleted at once, until the person says: back, nothing changed; deleted for everyone; or put back (0821)', async () => {
    const dir = repo();
    for (let i = 1; i <= 5; i++) writeFileSync(join(dir, `chapter-${i}.md`), `# ${i}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Chapters');
    const h = await start(dir);
    const ask = async (init?: RequestInit) => (await (await fetch(`${h.url}/api/outside/held`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } })).json()) as { held?: string[]; done?: string[] };
    const held = async () => (await ask()).held ?? [];
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    const head = git(dir, 'rev-parse', 'HEAD');
    // Emptied, as a sync program clears a folder a moment: every file gone, the history still there. Held, not committed.
    const aside = mkdtempSync(join(tmpdir(), 'kuraa-outside-aside-'));
    dirs.push(aside);
    const names = readdirSync(dir).filter((n) => n !== '.git');
    for (const n of names) renameSync(join(dir, n), join(aside, n));
    await until(async () => (await held()).includes('chapter-3.md'), 15_000, 'the deletions held');
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    // Back: let go of, and nothing changed.
    for (const n of names) renameSync(join(aside, n), join(dir, n));
    await until(async () => !(await held()).length, 15_000, 'the deletions let go of once the files are back');
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    // A few deleted by hand are committed as before.
    unlinkSync(join(dir, 'chapter-1.md'));
    await until(() => !committed(dir).includes('chapter-1.md'), 15_000, 'one deletion by hand committed');
    // Most of the workspace deleted: held, then put back as last committed.
    for (const i of [2, 3, 4]) unlinkSync(join(dir, `chapter-${i}.md`));
    await until(async () => (await held()).length === 3, 15_000, 'three of five held');
    expect((await ask({ method: 'POST', body: JSON.stringify({ answer: 'restore' }) })).done).toEqual(['chapter-2.md', 'chapter-3.md', 'chapter-4.md']);
    expect(readFileSync(join(dir, 'chapter-3.md'), 'utf8')).toBe('# 3\n');
    expect(await held()).toEqual([]);
    expect(committed(dir)).toEqual(expect.arrayContaining(['chapter-2.md', 'chapter-3.md', 'chapter-4.md']));
    // Again at once, before the watcher has looked at them all put back (it tells nothing of one it had not), and
    // deleted for everyone.
    for (const i of [2, 3, 4]) unlinkSync(join(dir, `chapter-${i}.md`));
    await until(async () => (await held()).length === 3, 15_000, 'held again');
    await ask({ method: 'POST', body: JSON.stringify({ answer: 'delete' }) });
    await until(() => !committed(dir).some((p) => /^chapter-[234]/.test(p)), 15_000, 'the deletions committed once the person said so');
    expect(committed(dir)).toEqual(expect.arrayContaining(['notes.md', 'chapter-5.md']));
  });

  it.each([{ told: 10 }, { told: 0 }])('holds files put back and deleted again at once, all together, though the watcher tells of $told of 11 (0821)', async ({ told }) => {
    const dir = repo();
    mkdirSync(join(dir, 'chapters'));
    const names = Array.from({ length: 30 }, (_, i) => `chapters/${i + 1}.md`);
    for (const n of names) writeFileSync(join(dir, n), `# ${n}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Chapters');
    // No watcher: what it tells of is said here, to what commits outside changes, alone.
    const h = await startHost({ dir, timings: FAST, watchFiles: false });
    running.push(h);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    const outside = new OutsideFiles(h.host, { held: () => false, asks: true });
    try {
      const head = git(dir, 'rev-parse', 'HEAD');
      const gone = names.slice(0, 11);
      for (const n of gone) unlinkSync(join(dir, n));
      for (const n of gone) outside.soon(n);
      await until(() => outside.held().length === 11, 15_000, 'the deletions held');
      await h.host.serial((turn) => outside.answerHeld(turn, 'restore'));
      expect(gone.every((n) => existsSync(join(dir, n)))).toBe(true);
      for (const n of gone) unlinkSync(join(dir, n));
      for (const n of gone.slice(0, told)) outside.soon(n);
      // Ten of thirty-one alone are not many: judged without the eleventh, they would go for everyone unasked.
      await until(() => outside.held().length > 0 || git(dir, 'rev-parse', 'HEAD') !== head, 15_000, 'the deletions looked at again');
      expect(outside.held()).toEqual([...gone].sort());
      expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    } finally {
      outside.close();
    }
  });

  it('counts deletions made outside the app over minutes: a few at a time, many are held all the same (0832)', async () => {
    const dir = repo();
    for (let i = 1; i <= 5; i++) writeFileSync(join(dir, `chapter-${i}.md`), `# ${i}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Chapters');
    const h = await start(dir);
    const held = async () => ((await (await fetch(`${h.url}/api/outside/held`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { held?: string[] }).held ?? [];
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    // One at a time, each committed before the next goes: few, each alone.
    for (const i of [1, 2, 3]) {
      unlinkSync(join(dir, `chapter-${i}.md`));
      await until(() => !committed(dir).includes(`chapter-${i}.md`), 15_000, `deletion ${i} committed`);
    }
    // The fourth in minutes: four of seven, many; held, not deleted for everyone.
    unlinkSync(join(dir, 'chapter-4.md'));
    await until(async () => (await held()).includes('chapter-4.md'), 15_000, 'the fourth held');
    expect(committed(dir)).toContain('chapter-4.md');
  });

  it('never takes a file iCloud Drive keeps in the cloud alone, its placeholder in its place, for deleted (0832)', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'chapter.md'), '# Chapter\n');
    writeFileSync(join(dir, 'aside.md'), '# Aside\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'More');
    await start(dir);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    // Made room for: the file's placeholder in its place. And another deleted indeed, at once.
    writeFileSync(join(dir, '.chapter.md.icloud'), 'bplist00');
    unlinkSync(join(dir, 'chapter.md'));
    unlinkSync(join(dir, 'aside.md'));
    await until(() => !committed(dir).includes('aside.md'), 15_000, 'the deletion committed');
    expect(committed(dir)).toContain('chapter.md');
    expect(committed(dir)).not.toContain('.chapter.md.icloud');
  });

  it('commits nothing while the workspace folder is taken away, and goes on once it is back (0821; the other disk left in its place: workspace-folder.test.ts)', async () => {
    const dir = repo();
    await start(dir);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    const head = git(dir, 'rev-parse', 'HEAD');
    // Its folder gone, as a disk taken away leaves it.
    const away = `${dir}-away`;
    dirs.push(away);
    renameSync(dir, away);
    await new Promise((r) => setTimeout(r, 1500));
    expect(git(away, 'rev-parse', 'HEAD')).toBe(head);
    expect(existsSync(dir)).toBe(false);
    // Back: everything as it was.
    renameSync(away, dir);
    await new Promise((r) => setTimeout(r, 1000));
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    writeFileSync(join(dir, 'after.md'), '# After\n');
    await until(() => committed(dir).includes('after.md'), 15_000, 'what changed after committed as before');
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

  // 1000 A3: deleted in the file browser while its room was open, or kept warm, no commit taking it: before, nobody
  // committed the deletion, and the room went on as if the file were there.
  const ALICE = { name: 'Alice Ng', email: 'alice@example.org', color: '#d33' };
  const connect = async (h: RunningHost, path: string): Promise<HeadlessClient> => {
    const { room } = (await (await fetch(`${h.url}/api/rooms?path=${encodeURIComponent(path)}`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { room: string };
    const c = connectHeadless({ url: h.url.replace(/^http/, 'ws') + '/collab', room, token: h.token, user: ALICE, schema: pandocMarkdown.schema });
    await c.ready;
    return c;
  };

  it('closes a room whose file is deleted outside the app while it is open, telling its people, and commits the deletion (1000 A3)', async () => {
    const dir = repo();
    const h = await start(dir);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    const c = await connect(h, 'notes.md');
    try {
      unlinkSync(join(dir, 'notes.md'));
      await until(() => c.messages.some((m) => m.type === 'gone'), 15_000, 'the room told its file is gone');
      expect((c.messages.find((m) => m.type === 'gone') as { to: string | null }).to).toBeNull();
      await until(() => !committed(dir).includes('notes.md'), 15_000, 'the deletion committed');
      expect(lastMessage(dir)).toBe('Delete notes.md');
      // Not written again by the room.
      await new Promise((r) => setTimeout(r, FAST.flushMs + FAST.idleCommitMs + 200));
      expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    } finally {
      c.destroy();
    }
  });

  it('closes a room kept warm whose file is deleted outside the app, and commits the deletion (1000 A3)', async () => {
    const dir = repo();
    const h = await startHost({ dir, timings: { ...FAST, dropMs: 60_000 } });
    running.push(h);
    await until(() => committed(dir).includes('.kuraa/format.json'), 15_000, 'the workspace’s format committed');
    // Opened, and left: kept warm a minute.
    (await connect(h, 'notes.md')).destroy();
    await new Promise((r) => setTimeout(r, 300));
    unlinkSync(join(dir, 'notes.md'));
    await until(() => !committed(dir).includes('notes.md'), 15_000, 'the deletion committed');
    expect(lastMessage(dir)).toBe('Delete notes.md');
    // Asked for again: no room, as there is no file.
    expect((await fetch(`${h.url}/api/rooms?path=notes.md`, { headers: { authorization: `Bearer ${h.token}` } })).status).toBe(404);
  });
});
