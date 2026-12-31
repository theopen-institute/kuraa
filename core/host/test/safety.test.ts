// The host keeps the files safe (docs/decisions/0037-host-safety.md): it never
// follows links, never writes over an edit made outside the app, never writes one
// branch's room onto another branch or into the middle of a git operation, never
// changes the characters of a file that is not UTF-8, and keeps trying when a save
// fails.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { initWorkspace, lastResort, startHost, startHub, type RunningHost, type HostTimings } from './kuraa-host.js';
import { isHiddenPath } from '../src/host.js';
import { backupsWith, giveWorkspaceId, withBackups, type memoryBackups } from './backupStore.js';
import { GitProgram } from '../src/gitProgram.js';
import type { Repository } from '../src/repository.js';

/** Git served to git (/git: a clone, a push over HTTP) is the git program's (0248): a host with none, as a phone (0260), serves none. */
const SERVES_GIT = process.env.KURAA_GIT !== 'libgit2-alone';

/**
 * The git program beside a host's repository (libgit2's, in place or on its thread: repositoryThreaded.ts), for what
 * it asks the program; null where there is none (KURAA_GIT=libgit2-alone, as on a phone: 0260), and so nothing of it to
 * watch.
 */
function programOf(repo: Repository): GitProgram | null {
  const program = (repo as { program?: unknown }).program;
  return program instanceof GitProgram ? program : null;
}

const NOTES = `---
title: Field notes
---

# Day one

The tide was already on the turn when we arrived.

## Day two

Light rain all morning.
`;

const ALICE = { name: 'Alice Ng', email: 'alice@example.org', color: '#d33' };
const FAST: Partial<HostTimings> = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400, gitPollMs: 100 };
const schema = pandocMarkdown.schema;

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
/** Git commands that talk to the in-process host must not block its event loop. */
const gitAsync = async (cwd: string, ...args: string[]) => (await promisify(execFile)('git', args, { cwd })).stdout.trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-safety-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'notes.md'), NOTES);
  writeFileSync(join(dir, 'other.md'), '# Other\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 15_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await sleep(25);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function insertAt(doc: PMNode, anchor: string, text: string): PMNode {
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isTextblock && node.textContent.includes(anchor)) pos = p + 1 + node.textContent.indexOf(anchor);
    return pos < 0;
  });
  if (pos < 0) throw new Error(`anchor not found: ${anchor}`);
  return new Transform(doc).insert(pos, schema.text(text)).doc;
}

describe('host safety', () => {
  let dir: string;
  let outside: string;
  let running: RunningHost;
  const clients: HeadlessClient[] = [];
  const dirs: string[] = [];

  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const connect = async (path: string) => {
    const res = await api(`/api/rooms?path=${encodeURIComponent(path)}`);
    if (res.status !== 200) throw new Error(`room ${path}: ${res.status}`);
    const { room } = (await res.json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ALICE, schema });
    clients.push(c);
    await c.ready;
    return c;
  };
  const file = (name = 'notes.md') => readFileSync(join(dir, name), 'utf8');
  /** The host's record of a room (private): to save it now, or to see that an edit reached it. */
  const record = (path = 'notes.md') => (running.host as unknown as { desk: { records: Map<string, Parameters<RunningHost['host']['commitRoom']>[0]> } }).desk.records.get(`main:${path}`)!;
  const ID = 'ab'.repeat(16);
  const start = async (timings: Partial<HostTimings> = FAST, backups?: ReturnType<typeof memoryBackups>) => {
    // With personal backups (0422), kept in the person's settings by the workspace's id, as a computer of theirs keeps them.
    giveWorkspaceId(dir, ID);
    running = await startHost({ dir, timings, ...withBackups(backups) });
  };

  beforeEach(async () => {
    dir = makeRepo();
    outside = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
    writeFileSync(join(outside, 'secret.md'), '# Secret\n');
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running?.close().catch(() => undefined);
    for (const d of [dir, outside, ...dirs.splice(0)]) rmSync(d, { recursive: true, force: true });
  });

  it('never follows a link to a file: not read, opened or written, listed as one, and deleted itself', async () => {
    symlinkSync(join(outside, 'secret.md'), join(dir, 'secret.md'));
    await start();
    expect((await api('/api/files?path=secret.md')).status).toBe(403);
    expect((await api('/api/rooms?path=secret.md')).status).toBe(403);
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'secret.md', to: 'secret.md', title: 'Mine' }) })).status).toBe(403);
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; type: string | null; cannotOpen?: string }[] };
    const entry = tree.files.find((f) => f.path === 'secret.md')!;
    expect(entry.type).toBeNull();
    expect(entry.cannotOpen).toMatch(/link/);
    // Deleting it takes the link away, not what it points to.
    expect((await api('/api/files?path=secret.md', { method: 'DELETE' })).status).toBe(200);
    expect(existsSync(join(dir, 'secret.md'))).toBe(false);
    expect(readFileSync(join(outside, 'secret.md'), 'utf8')).toBe('# Secret\n');
  });

  it('never follows a link to a folder', async () => {
    symlinkSync(outside, join(dir, 'elsewhere'));
    await start();
    expect((await api('/api/files?path=elsewhere/secret.md')).status).toBe(403);
    expect((await api('/api/rooms?path=elsewhere/secret.md')).status).toBe(403);
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'elsewhere/new.md', content: 'x' }) })).status).toBe(403);
    expect((await api('/api/folders', { method: 'POST', body: JSON.stringify({ path: 'elsewhere/sub' }) })).status).toBe(403);
    expect(readdirSync(outside)).toEqual(['secret.md']);
  });

  it.skipIf(!SERVES_GIT)('refuses a push that adds a link, and checks out a link come another way as a plain file', async () => {
    await start();
    expect(git(dir, 'config', 'core.symlinks')).toBe('false');
    const clone = mkdtempSync(join(tmpdir(), 'kuraa-clone-'));
    dirs.push(clone);
    const url = running.url.replace('http://', `http://kuraa:${running.token}@`) + '/git';
    await gitAsync(tmpdir(), 'clone', '-q', url, clone);
    git(clone, 'config', 'user.name', 'Pusher');
    git(clone, 'config', 'user.email', 'pusher@example.org');
    // The review's proof: .kuraa/workspace.json a link out of the workspace, for the host to write through.
    mkdirSync(join(clone, '.kuraa'), { recursive: true });
    symlinkSync(join(outside, 'secret.md'), join(clone, '.kuraa', 'workspace.json'));
    rmSync(join(clone, 'notes.md'));
    symlinkSync(join(outside, 'secret.md'), join(clone, 'notes.md'));
    git(clone, 'add', '-A');
    git(clone, 'commit', '-q', '-m', 'Links');
    const before = git(dir, 'rev-parse', 'HEAD');
    await expect(gitAsync(clone, 'push', '-q', 'origin', 'HEAD:main')).rejects.toThrow(/symbolic link/);
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(before);
    expect(existsSync(join(dir, '.kuraa', 'workspace.json'))).toBe(false);
    // Pushes without one still go in.
    git(clone, 'reset', '-q', '--hard', 'origin/main');
    writeFileSync(join(clone, 'other.md'), '# Other\n\nPushed.\n');
    git(clone, 'commit', '-qam', 'Plain');
    await gitAsync(clone, 'push', '-q', 'origin', 'HEAD:main');
    expect(file('other.md')).toBe('# Other\n\nPushed.\n');
    // A link that comes in another way (merged from elsewhere) is a file holding where it pointed.
    git(clone, 'checkout', '-q', 'HEAD@{2}');
    git(dir, 'fetch', '-q', clone, 'HEAD');
    git(dir, 'checkout', 'FETCH_HEAD', '--', 'notes.md');
    expect(lstatSync(join(dir, 'notes.md')).isSymbolicLink()).toBe(false);
    expect(file()).toBe(join(outside, 'secret.md'));
  });

  it('never follows a link put in place of a file open in a room', async () => {
    await start();
    const a = await connect('notes.md');
    rmSync(join(dir, 'notes.md'));
    symlinkSync(join(outside, 'secret.md'), join(dir, 'notes.md'));
    symlinkSync(join(outside, 'secret.md'), join(dir, 'evil.md'));
    expect((await api('/api/files?path=evil.md')).status).toBe(403);
    expect((await api('/api/rooms?path=evil.md')).status).toBe(403);
    // Edits to the open room are not written through the link.
    a.write(insertAt(a.read(), 'Light rain', 'Linked over: '));
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'failing'), 15_000, 'a save failure said');
    expect(readFileSync(join(outside, 'secret.md'), 'utf8')).toBe('# Secret\n');
  });

  it('reads a file for the API from what it opened, so a link put there after the check is not followed', async () => {
    symlinkSync(join(outside, 'secret.md'), join(dir, 'secret.md'));
    await start();
    // As if the link had come between the check and the read: the check passes it.
    const host = running.host as unknown as { resolvePath: (p: string) => string };
    host.resolvePath = (p: string) => join(dir, p);
    const res = await api('/api/files?path=secret.md');
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain('Secret');
    expect((await api('/api/files?path=other.md')).status).toBe(200);
  });

  it('saving a room with nothing changed since it was committed runs no git; anything changed is still committed', async () => {
    // Changed before the host started: not the committed version, so it is committed like any change.
    writeFileSync(join(dir, 'other.md'), '# Other\n\nChanged before.\n');
    await start({ ...FAST, idleCommitMs: 600_000, maxCommitMs: 600_000 });
    // Every git the program beside libgit2 runs, or starts to keep running (gitProgram.ts). With no program, none runs.
    const ran: string[] = [];
    const program = programOf(running.host.git)?.git as unknown as {
      run: (args: string[], o?: object) => Promise<unknown>;
      spawn: (args: string[], env: Record<string, string>) => unknown;
    } | undefined;
    if (program) {
      const run = program.run.bind(program);
      const keepRunning = program.spawn.bind(program);
      program.run = (args, o) => {
        ran.push(args[0]!);
        return run(args, o);
      };
      program.spawn = (args, env) => {
        ran.push(args[0]!);
        return keepRunning(args, env);
      };
    }
    const a = await connect('notes.md');
    await until(() => record().committedHash !== null, 15_000, 'the file known to be committed');
    ran.length = 0;
    expect(await running.host.commitRoom(record())).toBeNull();
    expect(ran).toEqual([]);

    // An outside change: committed.
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('The tide', 'Outside: The tide'));
    await until(() => a.read().textContent.includes('Outside: The tide'), 15_000, 'the outside change in the room');
    expect(await running.host.commitRoom(record())).not.toBeNull();
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Outside: The tide');
    ran.length = 0;
    expect(await running.host.commitRoom(record())).toBeNull();
    expect(ran).toEqual([]);

    // An edit: committed.
    a.write(insertAt(a.read(), 'Light rain', 'Live: '));
    await until(() => record().dirty, 15_000, 'the edit at the host');
    expect(await running.host.commitRoom(record())).not.toBeNull();
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Live: Light rain');

    await connect('other.md');
    expect(await running.host.commitRoom(record('other.md'))).not.toBeNull();
    expect(git(dir, 'show', 'HEAD:other.md')).toContain('Changed before.');
  });

  it('an edit made outside the app to a file open in it, nothing typed meanwhile, is committed after the usual wait', async () => {
    await start();
    const a = await connect('notes.md');
    await until(() => record().committedHash !== null, 15_000, 'the file known to be committed');
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('The tide', 'Outside: The tide'));
    await until(() => a.read().textContent.includes('Outside: The tide'), 15_000, 'the outside change in the room');
    await until(() => git(dir, 'show', 'HEAD:notes.md').includes('Outside: The tide'), 15_000, 'the outside change committed');
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('keeps rooms nobody is in warm for a while, at most so many, and closes one asked for ahead that nobody joined', async () => {
    for (let i = 0; i < 30; i++) writeFileSync(join(dir, `f${i}.md`), `# File ${i}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'More files');
    const records = () => (running.host as unknown as { desk: { records: Map<string, unknown> } }).desk.records;
    // Asked for ahead (the pointer rested on the file), never joined: closed after dropMs.
    await start({ ...FAST, dropMs: 300 });
    expect((await api('/api/rooms?path=f0.md')).status).toBe(200);
    expect(records().has('main:f0.md')).toBe(true);
    await until(() => !records().has('main:f0.md'), 15_000, 'the room asked for ahead closed');
    await running.close();
    // Kept warm long after (dropMs), but no more than 24 with nobody in them: the ones used longest ago close.
    await start({ ...FAST, dropMs: 600_000 });
    for (let i = 0; i < 30; i++) expect((await api(`/api/rooms?path=f${i}.md`)).status).toBe(200);
    await until(() => records().size === 24, 15_000, 'the idle rooms past 24 closed');
    expect(records().has('main:f29.md')).toBe(true);
    expect(records().has('main:f0.md')).toBe(false);
  });

  it('opens a room without waiting behind the host’s other work, unless an outside change must be merged into it', async () => {
    await start({ ...FAST, dropMs: 600_000 });
    const host = running.host as unknown as { serial<T>(f: () => Promise<T>): Promise<T> };
    const busy = (ms: number) => void host.serial(() => sleep(ms));
    const timed = async (path: string) => {
      const t = Date.now();
      const res = await api(`/api/rooms?path=${encodeURIComponent(path)}`);
      expect(res.status).toBe(200);
      return Date.now() - t;
    };
    // A new room, and one kept warm, while the queue is busy for 3s.
    busy(3000);
    expect(await timed('notes.md')).toBeLessThan(1500);
    expect(await timed('notes.md')).toBeLessThan(1500);
    // Errors are said as before.
    expect((await api('/api/rooms?path=missing.md')).status).toBe(404);
    // Its edits reach the file as ever.
    const a = await connect('notes.md');
    a.write(insertAt(a.read(), 'Light rain', 'Apart: '));
    await until(() => file().includes('Apart: Light rain'), 15_000, 'the edit written');

    // A room kept from before, whose file changed while the host was away: merged in the queue, then given.
    await connect('other.md');
    for (const c of clients.splice(0)) c.destroy();
    await running.close();
    writeFileSync(join(dir, 'other.md'), '# Other\n\nChanged while away.\n');
    await start({ ...FAST, dropMs: 600_000 });
    const b = await connect('other.md');
    expect(b.read().textContent).toContain('Changed while away.');
  });

  it('merges an outside save it was not told of before writing over it', async () => {
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('notes.md');
    // The watcher misses the outside save.
    (running.host as unknown as { watcher: { close(): void } }).watcher.close();
    a.write(insertAt(a.read(), 'Light rain', 'Live: '));
    await until(() => record().dirty, 15_000, 'the edit at the host');
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('The tide', 'Outside: The tide'));
    await running.host.commitRoom(record());
    expect(file()).toContain('Outside: The tide');
    expect(file()).toContain('Live: Light rain');
    await until(() => a.read().textContent.includes('Outside: The tide'), 15_000, 'the outside save in the room');
  });

  it('a room follows a branch switched outside the app; its edits are committed onto its own branch', async () => {
    git(dir, 'checkout', '-q', '-b', 'feature');
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('Day two', 'Day two on feature'));
    git(dir, 'commit', '-q', '-am', 'Feature');
    git(dir, 'checkout', '-q', 'main');
    // Nothing is written or committed by itself in this test: the edit waits in the room.
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('notes.md');
    a.write(insertAt(a.read(), 'Light rain', 'On main: '));
    await until(() => a.read().textContent.includes('On main: '));
    await gitAsync(dir, 'checkout', '-q', 'feature');
    await until(() => a.messages.some((m) => m.type === 'reseeded'), 15_000, 'the room moves');
    const moved = a.messages.find((m) => m.type === 'reseeded') as { why?: string };
    expect(moved.why).toMatch(/feature/);
    // The edit went onto main, by its ref; the working tree is feature's, untouched.
    expect(git(dir, 'show', 'main:notes.md')).toContain('On main: Light rain');
    expect(git(dir, 'log', '-1', '--format=%s', 'main')).toMatch(/^Edit Field notes/);
    expect(file()).toBe(NOTES.replace('Day two', 'Day two on feature'));
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // The room for feature has feature's text.
    const b = await connect('notes.md');
    expect(b.read().textContent).toContain('Day two on feature');
    expect(b.read().textContent).not.toContain('On main: ');
    // Edits still made in main's room go to main, never into feature's file.
    a.write(insertAt(a.read(), 'The tide', 'Late on main: '));
    await sleep(300);
    await running.host.serial((turn) => running.host.commitAll(turn));
    expect(file()).not.toContain('Late on main');
    expect(git(dir, 'show', 'main:notes.md')).toContain('Late on main: The tide');
  });

  it('a branch switched slowly outside the app: its file, written before HEAD moves, never taken into the old branch’s room', async () => {
    git(dir, 'checkout', '-q', '-b', 'feature');
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('Day two', 'Day two on feature'));
    git(dir, 'commit', '-q', '-am', 'Feature');
    git(dir, 'checkout', '-q', 'main');
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('notes.md');
    a.write(insertAt(a.read(), 'Light rain', 'On main: '));
    await until(() => a.read().textContent.includes('On main: '));
    // A checkout as git makes it, on a busy computer: the index locked, the files written, the index, then HEAD; here
    // with time between, long past the watcher's wait, as the v0.29.1 candidate's CI met it (the test above).
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    writeFileSync(join(dir, 'notes.md'), NOTES.replace('Day two', 'Day two on feature'));
    await sleep(400);
    rmSync(join(dir, '.git', 'index.lock'));
    await gitAsync(dir, 'read-tree', 'feature');
    await gitAsync(dir, 'symbolic-ref', 'HEAD', 'refs/heads/feature');
    await until(() => a.messages.some((m) => m.type === 'reseeded'), 15_000, 'the room moves');
    // Main has its room's edit, not feature's text; feature's file is feature's, without main's edit.
    expect(git(dir, 'show', 'main:notes.md')).toContain('On main: Light rain');
    expect(git(dir, 'show', 'main:notes.md')).not.toContain('Day two on feature');
    expect(file()).toBe(NOTES.replace('Day two', 'Day two on feature'));
  });

  it('a room left on a branch deleted outside the app holds up no sync; what it held that is not on it is kept beside the file', async () => {
    git(dir, 'checkout', '-q', '-b', 'feature');
    writeFileSync(join(dir, 'draft.md'), '# Draft\n\nOn feature.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Draft');
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('draft.md');
    a.write(insertAt(a.read(), 'On feature', 'Edited: '));
    const feature = () => (running.host as unknown as { desk: { records: Map<string, Parameters<RunningHost['host']['commitRoom']>[0]> } }).desk.records.get('feature:draft.md');
    await until(() => !!feature()?.dirty, 15_000, 'the edit at the host');
    await running.host.commitRoom(feature()!);
    // Switched to main, which has no draft.md: the room stays, on feature; then feature is deleted.
    await gitAsync(dir, 'checkout', '-q', 'main');
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'paused'), 15_000, 'the room told it is on feature');
    await gitAsync(dir, 'branch', '-D', 'feature');
    // A clean room on it: nothing to commit, and every sync goes on.
    await running.host.serial((turn) => running.host.commitAll(turn));
    expect((await running.host.syncNow()).message).toMatch(/no personal backup/);
    // Typed in it since: kept on main beside where the file was, the room closed and its people sent there.
    a.write(insertAt(a.read(), 'Edited', 'Late: '));
    await until(() => !!feature()?.dirty, 15_000, 'the late edit at the host');
    await running.host.serial((turn) => running.host.commitAll(turn));
    expect(file('draft.from-feature.md')).toContain('Late: Edited: On feature.');
    expect(feature()).toBeUndefined();
    await until(() => a.messages.some((m) => m.type === 'gone' && m.to === 'draft.from-feature.md'), 15_000, 'its people sent to it');
    // Nothing of it kept for the next start, where it would come back were a branch of that name made again.
    await sleep(300);
    const cache = (running.host as unknown as { cacheDir: string }).cacheDir;
    expect(readdirSync(cache).filter((f) => f.endsWith('.json'))).toEqual([]);
    expect(git(dir, 'branch', '--list', 'feature')).toBe('');
  });

  it('pauses saving while a rebase is under way outside the app, and saves when it is done', async () => {
    git(dir, 'checkout', '-q', '-b', 'other');
    writeFileSync(join(dir, 'other.md'), '# Other, theirs\n');
    git(dir, 'commit', '-q', '-am', 'Theirs');
    git(dir, 'checkout', '-q', 'main');
    writeFileSync(join(dir, 'other.md'), '# Other, ours\n');
    git(dir, 'commit', '-q', '-am', 'Ours');
    await start();
    const a = await connect('notes.md');
    const before = git(dir, 'rev-parse', 'main');
    // Stops on the conflict in other.md: HEAD detached, .git/rebase-merge there.
    await gitAsync(dir, 'rebase', 'other').catch(() => undefined);
    expect(existsSync(join(dir, '.git', 'rebase-merge'))).toBe(true);
    // No branch checked out, as the host says it everywhere (0243): no name made up for one, and none in a key.
    expect(await running.host.branchName()).toBeNull();
    expect(((await (await api('/api/workspace')).json()) as { branch: string }).branch).toBe('HEAD');
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'paused'), 15_000, 'paused');
    a.write(insertAt(a.read(), 'Light rain', 'Mid-rebase: '));
    await sleep(1500);
    expect(file()).not.toContain('Mid-rebase');
    expect(git(dir, 'rev-parse', 'main')).toBe(before);
    // Nothing new opens, and files are not changed from the app meanwhile.
    expect((await api('/api/rooms?path=other.md')).status).toBe(409);
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'new.md', content: 'x' }) })).status).toBe(409);
    await gitAsync(dir, 'rebase', '--abort');
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'ok'), 15_000, 'resumed');
    await until(() => git(dir, 'show', 'main:notes.md').includes('Mid-rebase: Light rain'), 15_000, 'saved after');
    expect(git(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
    expect(await running.host.branchName()).toBe('main');
  });

  /** Where a room's journal is kept (0809). */
  const journalOf = (key = 'main:notes.md') => (running.host as unknown as { desk: { roomCache: { journal: { file(key: string): string } } } }).desk.roomCache.journal.file(key);

  it('keeps each edit on the disk as it comes until the file holds it, then lets the journal go (0809)', async () => {
    await start();
    const a = await connect('notes.md');
    const journal = journalOf();
    a.write(insertAt(a.read(), 'Light rain', 'Journaled: '));
    await until(() => file().includes('Journaled: Light rain'), 15_000, 'written');
    await until(() => !existsSync(journal), 5_000, 'its journal gone once the file holds it');
  });

  it('a host stopped before it wrote an edit (killed, the power cut) loses none: the edit comes back from its journal (0809)', async () => {
    // Never written by the wait after the last edit: an hour, as continuous typing, or saving paused, would hold it.
    await start({ ...FAST, flushMs: 3_600_000, idleCommitMs: 3_600_000, maxCommitMs: 3_600_000 });
    const head = git(dir, 'rev-parse', 'HEAD');
    const before = file();
    const a = await connect('notes.md');
    const journal = journalOf();
    a.write(insertAt(a.read(), 'Light rain', 'Kept as typed: '));
    await until(() => existsSync(journal) && readFileSync(journal).includes('Kept as typed'), 5_000, 'on the disk as it came');
    expect(file()).not.toContain('Kept as typed');
    // What a host killed now leaves: the file and history without the edit, the journal with it.
    const kept = readFileSync(journal);
    a.destroy();
    await running.close();
    git(dir, 'reset', '-q', '--hard', head);
    expect(file()).toBe(before);
    mkdirSync(join(journal, '..'), { recursive: true });
    writeFileSync(journal, kept);
    // Started again: the edit is in the room, and written.
    await start();
    const b = await connect('notes.md');
    expect(b.read().textContent).toContain('Kept as typed: Light rain');
    // Written as edits kept always were: once the room is left (or edited); its journal kept until then.
    b.destroy();
    await until(() => file().includes('Kept as typed: Light rain'), 15_000, 'written from the journal');
    await until(() => !existsSync(journal), 5_000, 'its journal gone once written');
  });

  it('edits kept as the host stopped come back after an update of Kuraa changed the document type\'s version (0809)', async () => {
    await start();
    const cache = join(journalOf(), '..');
    const head = git(dir, 'rev-parse', 'HEAD');
    const text = file();
    await running.close();
    // As an older Kuraa kept them: its type's version one before this one's.
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, `${createHash('sha1').update('main:notes.md').digest('hex')}.json`), JSON.stringify({
      key: 'main:notes.md', path: 'notes.md', branch: 'main', typeId: pandocMarkdown.id, typeVersion: pandocMarkdown.version - 1,
      lastHash: git(dir, 'hash-object', 'notes.md'), text, pending: text.replace('Light rain', 'Kept across an update: Light rain'), baseCommit: head,
    }));
    await start();
    const b = await connect('notes.md');
    expect(b.read().textContent).toContain('Kept across an update: Light rain');
  });

  it('edits kept for a file deleted while no host ran are written beside where it was, never as the file (0823)', async () => {
    await start({ ...FAST, flushMs: 3_600_000, idleCommitMs: 3_600_000, maxCommitMs: 3_600_000 });
    const head = git(dir, 'rev-parse', 'HEAD');
    const a = await connect('notes.md');
    const journal = journalOf();
    a.write(insertAt(a.read(), 'Light rain', 'Kept for a file then deleted: '));
    await until(() => existsSync(journal) && readFileSync(journal).includes('Kept for a file then deleted'), 5_000, 'on the disk as it came');
    const kept = readFileSync(journal);
    a.destroy();
    await running.close();
    git(dir, 'reset', '-q', '--hard', head);
    mkdirSync(join(journal, '..'), { recursive: true });
    writeFileSync(journal, kept);
    // Deleted in another program while no host ran: no room for it opens again.
    rmSync(join(dir, 'notes.md'));
    await start();
    await until(() => existsSync(join(dir, 'notes.unsaved.md')), 15_000, 'the edits written beside');
    expect(file('notes.unsaved.md')).toContain('Kept for a file then deleted: Light rain');
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    expect(existsSync(journal)).toBe(false);
  });

  it('edits kept for a file a commit renamed before its room was opened again are taken up under its new name, and make no second document (1136)', async () => {
    await start();
    const cache = join(journalOf(), '..');
    const text = file();
    await running.close();
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, `${createHash('sha1').update('main:notes.md').digest('hex')}.json`), JSON.stringify({
      key: 'main:notes.md', path: 'notes.md', branch: 'main', typeId: pandocMarkdown.id, typeVersion: pandocMarkdown.version,
      lastHash: git(dir, 'hash-object', 'notes.md'), text, pending: text.replace('Light rain', 'Kept, then renamed: Light rain'), baseCommit: git(dir, 'rev-parse', 'HEAD'),
    }));
    // Renamed elsewhere, twice, and what it says changed since.
    git(dir, 'mv', 'notes.md', 'days.md');
    git(dir, 'commit', '-q', '-m', 'Rename notes.md to days.md');
    git(dir, 'mv', 'days.md', 'journal.md');
    writeFileSync(join(dir, 'journal.md'), `${text}\nWritten since.\n`);
    git(dir, 'commit', '-q', '-am', 'Rename days.md to journal.md');
    await start();
    const c = await connect('journal.md');
    await until(() => c.read().textContent.includes('Kept, then renamed: Light rain'), 15_000, 'the edits kept, in the document renamed');
    c.destroy();
    await until(() => file('journal.md').includes('Kept, then renamed: Light rain'), 15_000, 'written');
    expect(file('journal.md')).toContain('Written since.');
    expect(existsSync(join(dir, 'notes.unsaved.md'))).toBe(false);
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
  });

  it('a new document’s edits kept are its file, where no room opens it again; those of a file still there are left to its room (0823)', async () => {
    await start();
    const cache = join(journalOf(), '..');
    const text = file();
    await running.close();
    mkdirSync(cache, { recursive: true });
    const keep = (path: string, pending: string, draft: boolean, base: string, lastHash: string) => writeFileSync(join(cache, `${createHash('sha1').update(`main:${path}`).digest('hex')}.json`), JSON.stringify({
      key: `main:${path}`, path, branch: 'main', typeId: pandocMarkdown.id, typeVersion: pandocMarkdown.version,
      lastHash, text: base, pending, baseCommit: null, ...(draft ? { draft: true } : {}),
    }));
    // A new document has no file: its text as last seen is nothing (git's id of nothing).
    keep('drafts/idea.md', '# An idea\n\nWritten before the host stopped.\n', true, '', 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    keep('notes.md', text.replace('Light rain', 'Kept, its file still there: Light rain'), false, text, git(dir, 'hash-object', 'notes.md'));
    await start();
    await until(() => existsSync(join(dir, 'drafts', 'idea.md')), 15_000, 'the new document written as its file');
    expect(file('drafts/idea.md')).toContain('Written before the host stopped.');
    // A file still there: its edits wait for its room, as before.
    expect(existsSync(join(dir, 'notes.unsaved.md'))).toBe(false);
    const b = await connect('notes.md');
    expect(b.read().textContent).toContain('Kept, its file still there: Light rain');
  });

  it('a document open while its workspace folder is taken away stays open, saves nothing, and saves what was typed once it is back (0821)', async () => {
    await start();
    const a = await connect('notes.md');
    // Its disk taken away: the folder is not there.
    const away = `${dir}-away`;
    dirs.push(away);
    renameSync(dir, away);
    a.write(insertAt(a.read(), 'Light rain', 'Typed while away: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(existsSync(dir)).toBe(false);
    expect(a.messages.some((m) => m.type === 'gone')).toBe(false);
    // The saving bar says why (the empty folder a disk on Linux leaves is told apart in workspace-folder.test.ts).
    expect(a.messages.some((m) => m.type === 'save-status' && /folder is not there/.test(String((m as { message?: string }).message)))).toBe(true);
    // Back: what was typed is saved into it, the room open all along.
    renameSync(away, dir);
    await until(() => file().includes('Typed while away: Light rain'), 20_000, 'saved once the folder is back');
    expect(a.messages.some((m) => m.type === 'gone')).toBe(false);
  });

  it('a file not in UTF-8 is not opened, keeps its bytes, and merges as binary', async () => {
    const latin1 = Buffer.from('@book{caf\xe9,\n  title = {Caf\xe9 society},\n}\n', 'latin1');
    writeFileSync(join(dir, 'refs.bib'), latin1);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Refs');
    await start();
    const room = await api('/api/rooms?path=refs.bib');
    expect(room.status).toBe(415);
    expect(((await room.json()) as { error: string }).error).toMatch(/UTF-8/);
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; type: string | null; cannotOpen?: string }[] };
    expect(tree.files.find((f) => f.path === 'refs.bib')!.cannotOpen).toMatch(/UTF-8/);
    expect(readFileSync(join(dir, 'refs.bib'))).toEqual(latin1);
    // Changed on two sides: kept as bytes, the other side's beside it, never decoded and re-encoded.
    const base = git(dir, 'rev-parse', 'HEAD');
    writeFileSync(join(dir, 'refs.bib'), Buffer.from('@book{caf\xe9,\n  title = {Caf\xe9 soci\xe9t\xe9},\n}\n', 'latin1'));
    git(dir, 'commit', '-q', '-am', 'Ours');
    const ours = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', '-b', 'theirs', base);
    writeFileSync(join(dir, 'refs.bib'), Buffer.from('@book{caf\xe9,\n  title = {Le caf\xe9},\n}\n', 'latin1'));
    git(dir, 'commit', '-q', '-am', 'Theirs');
    const theirs = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', 'main');
    const outcome = await running.host.merge(ours, theirs);
    expect(outcome.copies).toHaveLength(1);
    const kept = execFileSync('git', ['cat-file', 'blob', `${outcome.commit}:refs.bib`], { cwd: dir });
    expect(kept.toString('latin1')).toContain('\xe9');
    expect(kept.includes(Buffer.from('\xc3\xa9', 'latin1'))).toBe(false);
  });

  it('merges files whose names hold a newline', async () => {
    const name = 'odd\nname.bin';
    const bytes = (s: string) => Buffer.concat([Buffer.from([0]), Buffer.from(s)]);
    writeFileSync(join(dir, name), bytes('base'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Odd');
    const base = git(dir, 'rev-parse', 'HEAD');
    writeFileSync(join(dir, name), bytes('ours'));
    git(dir, 'commit', '-q', '-am', 'Ours');
    const ours = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', '-b', 'theirs', base);
    writeFileSync(join(dir, name), bytes('theirs'));
    git(dir, 'commit', '-q', '-am', 'Theirs');
    const theirs = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', 'main');
    await start();
    // Both changed a binary file: one version kept, the other beside it, both under names with the newline.
    const outcome = await running.host.merge(ours, theirs);
    expect(outcome.kind).toBe('merge');
    expect(outcome.copies).toHaveLength(1);
    const files = git(dir, 'ls-tree', '-r', '-z', '--name-only', outcome.commit).split('\0').filter(Boolean);
    expect(files.sort()).toEqual(['notes.md', name, outcome.copies[0]!, 'other.md'].sort());
  });

  it('tries a commit again while another program holds git, and says so', async () => {
    await start();
    const a = await connect('notes.md');
    writeFileSync(join(dir, '.git', 'index.lock'), '');
    a.write(insertAt(a.read(), 'Light rain', 'Locked out: '));
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'failing'), 15_000, 'the failure said');
    const said = a.messages.find((m) => m.type === 'save-status' && m.state === 'failing') as { message: string };
    expect(said.message).toMatch(/another program is using git/);
    rmSync(join(dir, '.git', 'index.lock'));
    await until(() => git(dir, 'show', 'HEAD:notes.md').includes('Locked out: '), 15_000, 'committed after');
    await until(() => a.messages.some((m) => m.type === 'save-status' && m.state === 'ok'), 15_000, 'said ok');
  });

  it('saves every room it can when one cannot be saved', async () => {
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('notes.md');
    const b = await connect('other.md');
    a.write(insertAt(a.read(), 'Light rain', 'A: '));
    b.write(insertAt(b.read(), 'Other', 'B: '));
    await until(() => a.read().textContent.includes('A: ') && b.read().textContent.includes('B: '));
    await sleep(100);
    // notes.md becomes a link: it cannot be written; other.md still is.
    rmSync(join(dir, 'notes.md'));
    symlinkSync(join(outside, 'secret.md'), join(dir, 'notes.md'));
    await expect(running.host.serial((turn) => running.host.commitAll(turn))).rejects.toThrow(/link/);
    expect(git(dir, 'show', 'HEAD:other.md')).toContain('B: Other');
    expect(readFileSync(join(outside, 'secret.md'), 'utf8')).toBe('# Secret\n');
  });

  it('never deletes, moves or names the workspace’s own folder', async () => {
    await start();
    for (const path of ['.', '/', './', 'drafts/..']) {
      expect((await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' })).status).toBe(400);
      expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: path, to: 'elsewhere' }) })).status).toBe(400);
    }
    expect(existsSync(join(dir, '.git'))).toBe(true);
    expect(file()).toBe(NOTES);
  });

  it('never looks into a repository inside the workspace, nor stages it: what its settings name does not run', async () => {
    // A folder with a repository of its own, whose settings name a program git runs when it looks into it.
    const ran = join(outside, 'ran');
    const nested = (at: string) => {
      mkdirSync(join(at, 'received'), { recursive: true });
      git(join(at, 'received'), 'init', '-q', '-b', 'main');
      writeFileSync(join(at, 'received', 'a.md'), '# A\n');
      git(join(at, 'received'), 'add', '-A');
      git(join(at, 'received'), '-c', 'user.name=x', '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Theirs');
      git(join(at, 'received'), 'config', 'core.fsmonitor', `touch ${ran}; false`);
    };
    const links = (at: string) => git(at, 'ls-files', '-s').split('\n').filter((l) => l.startsWith('160000'));

    // A folder made a workspace: the repository inside it is not staged.
    const fresh = mkdtempSync(join(tmpdir(), 'kuraa-nested-'));
    dirs.push(fresh);
    writeFileSync(join(fresh, 'top.md'), '# Top\n');
    nested(fresh);
    await initWorkspace(fresh);
    expect(git(fresh, 'ls-files')).toBe('.kuraa/format.json\ntop.md');

    // In a workspace: moved by the app (which stages the folder), read through the API, and looked at before a run.
    nested(dir);
    await start();
    expect((await api('/api/files?path=received/.git/config')).status).toBe(400);
    expect((await api('/api/files', { method: 'POST', body: JSON.stringify({ path: 'new/.git/config', content: '[core]\n' }) })).status).toBe(400);
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'received', to: 'taken' }) })).status).toBe(200);
    expect(links(dir)).toEqual([]);
    // One staged another way (by hand, or come with someone's commit): still not looked into.
    git(dir, 'add', 'taken');
    expect(links(dir)).toHaveLength(1);
    // The program, where there is one, asked as the host asks it; and the repository, whichever git it is.
    await programOf(running.host.git)?.git.run(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames']);
    await programOf(running.host.git)?.git.run(['diff', 'HEAD', '--name-only']);
    await running.host.git.status();
    await running.host.git.stage(['.']);
    await running.host.git.stage(['taken']);
    expect(existsSync(ran)).toBe(false);
  });

  it('a file hidden from a document’s readers is hidden under every name the file system takes for it', () => {
    mkdirSync(join(dir, 'private'));
    writeFileSync(join(dir, 'private', 'pay.csv'), 'a,b\n');
    writeFileSync(join(dir, 'café.csv'.normalize('NFC')), 'a\n');
    const hidden = ['private/pay.csv', 'café.csv'.normalize('NFC'), 'drafts/'];
    expect(isHiddenPath(dir, 'private/pay.csv', hidden)).toBe(true);
    expect(isHiddenPath(dir, 'drafts/a.md', hidden)).toBe(true);
    expect(isHiddenPath(dir, 'notes.md', hidden)).toBe(false);
    expect(isHiddenPath(dir, 'private/pay.csv.bak', hidden)).toBe(false);
    // In another case, or another form of the accent: the same file where the file system says so (macOS, Windows), and only there.
    expect(isHiddenPath(dir, 'PRIVATE/Pay.CSV', hidden)).toBe(existsSync(join(dir, 'PRIVATE', 'Pay.CSV')));
    expect(isHiddenPath(dir, 'café.csv'.normalize('NFD'), hidden)).toBe(existsSync(join(dir, 'café.csv'.normalize('NFD'))));
  });

  it('a file asked for in another case, or another form of its accents, has the one room the disk takes it for, by the name it has (0158)', async () => {
    const cafe = 'Café.md'.normalize('NFC');
    writeFileSync(join(dir, cafe), '# Café\n\nOpen at nine.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Café');
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000, dropMs: 600_000 });
    const roomOf = async (path: string) => {
      const res = await api(`/api/rooms?path=${encodeURIComponent(path)}`);
      return res.status === 200 ? ((await res.json()) as { room: string; path: string }) : res.status;
    };
    const notes = await roomOf('notes.md');
    const cafeRoom = await roomOf(cafe);
    for (const [asked, as, room] of [['NOTES.md', 'notes.md', notes], ['café.MD'.normalize('NFD'), cafe, cafeRoom]] as const) {
      // Where the file system takes the name for the file (macOS, Windows): its room, by its own name; elsewhere, no such file.
      const same = existsSync(join(dir, asked));
      expect(await roomOf(asked)).toEqual(same ? { ...(room as object), path: as } : 404);
    }
    // One room for the file, whatever it is asked for as: an edit made in it is committed under the name git has.
    if (existsSync(join(dir, 'NOTES.md'))) {
      const a = await connect('NOTES.md');
      a.write(insertAt(a.read(), 'Light rain', 'Asked in capitals: '));
      await until(() => record().dirty, 15_000, 'the edit at the host');
      await running.host.commitRoom(record());
      expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Asked in capitals: Light rain');
      expect(running.host.openRooms().map((r) => r.path).sort()).toEqual([cafe, 'notes.md'].sort());
    }
  });

  it('deleting a folder closes the rooms of the files in it', async () => {
    mkdirSync(join(dir, 'drafts'));
    writeFileSync(join(dir, 'drafts', 'a.md'), '# A\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Drafts');
    await start();
    const a = await connect('drafts/a.md');
    a.write(insertAt(a.read(), 'A', 'Edited '));
    await until(() => a.read().textContent.includes('Edited '));
    expect((await api('/api/files?path=drafts', { method: 'DELETE' })).status).toBe(200);
    expect(running.host.openRooms().some((r) => r.path.startsWith('drafts/'))).toBe(false);
    a.write(insertAt(a.read(), 'Edited', 'Again '));
    await sleep(500);
    expect(existsSync(join(dir, 'drafts'))).toBe(false);
  });

  it('a room whose folder is renamed outside the app follows it, with its edits; one whose folder is deleted keeps them beside, never failing to save', async () => {
    mkdirSync(join(dir, 'drafts'));
    mkdirSync(join(dir, 'old'));
    writeFileSync(join(dir, 'drafts', 'a.md'), '# A\n');
    writeFileSync(join(dir, 'old', 'b.md'), '# B\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Drafts');
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('drafts/a.md');
    const b = await connect('old/b.md');
    const recA = record('drafts/a.md');
    const recB = record('old/b.md');
    a.write(insertAt(a.read(), 'A', 'Edited '));
    b.write(insertAt(b.read(), 'B', 'Edited '));
    await until(() => recA.dirty && recB.dirty, 15_000, 'the edits at the host');
    // Renamed in another program (the watcher, on macOS, says only the folder): where it went, with what the room held.
    renameSync(join(dir, 'drafts'), join(dir, 'renamed'));
    await running.host.commitRoom(recA).catch(() => undefined);
    await until(() => a.messages.some((m) => m.type === 'gone' && m.to === 'renamed/a.md'), 15_000, 'its people sent where it went');
    expect(file('renamed/a.md')).toBe('# Edited A\n');
    // Deleted: what the room held kept in the nearest folder still there.
    rmSync(join(dir, 'old'), { recursive: true });
    await running.host.commitRoom(recB).catch(() => undefined);
    await until(() => b.messages.some((m) => m.type === 'gone' && m.to === 'b.unsaved.md'), 15_000, 'its people sent to what it held');
    expect(file('b.unsaved.md')).toBe('# Edited B\n');
    // Neither room open, failing, or making its old folder again.
    expect(running.host.openRooms().map((r) => r.path)).toEqual([]);
    await sleep(300);
    for (const c of [a, b]) expect(c.messages.some((m) => m.type === 'save-status' && m.state === 'failing')).toBe(false);
    expect(existsSync(join(dir, 'drafts'))).toBe(false);
    expect(existsSync(join(dir, 'old'))).toBe(false);
  });

  // 1000 A3, settled 2026-12-21: a file deleted in the file browser, its folder still there, with edits in its room.
  it('a file deleted outside the app while its room holds edits not yet written is written again with them, and its people told', async () => {
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000 });
    const a = await connect('notes.md');
    const rec = record();
    a.write(insertAt(a.read(), 'Light rain', 'Not yet written: '));
    await until(() => rec.dirty, 15_000, 'the edit at the host');
    rmSync(join(dir, 'notes.md'));
    await until(() => a.messages.some((m) => m.type === 'outside-change' && m.restored === true), 15_000, 'the file said written again');
    expect(file()).toContain('Not yet written: Light rain');
    expect(a.messages.some((m) => m.type === 'gone')).toBe(false);
    await running.host.commitRoom(rec);
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Not yet written: Light rain');
  });

  it('a file deleted outside the app while its room’s edits are written but in no commit: they are kept beside, its people sent there, and the deletion committed', async () => {
    await start({ ...FAST, idleCommitMs: 600_000, maxCommitMs: 600_000, outsideCommitMs: 200 });
    const a = await connect('notes.md');
    a.write(insertAt(a.read(), 'Light rain', 'In no commit: '));
    await until(() => file().includes('In no commit: ') && !record().dirty, 15_000, 'the edit written');
    rmSync(join(dir, 'notes.md'));
    await until(() => a.messages.some((m) => m.type === 'gone' && m.to === 'notes.unsaved.md'), 15_000, 'its people sent to what it held');
    expect(file('notes.unsaved.md')).toContain('In no commit: Light rain');
    expect(running.host.openRooms().some((r) => r.path === 'notes.md')).toBe(false);
    const committed = () => git(dir, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n');
    await until(() => !committed().includes('notes.md') && committed().includes('notes.unsaved.md'), 15_000, 'both committed');
    expect(git(dir, 'show', 'HEAD:notes.unsaved.md')).toContain('In no commit: Light rain');
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
  });

  it('a commit due as its file is found deleted keeps the edits beside, never the deletion committed as an edit', async () => {
    await start({ ...FAST, idleCommitMs: 600_000, maxCommitMs: 600_000 });
    const a = await connect('notes.md');
    a.write(insertAt(a.read(), 'Light rain', 'In no commit: '));
    await until(() => file().includes('In no commit: ') && !record().dirty, 15_000, 'the edit written');
    const rec = record();
    // Before the watcher says so.
    rmSync(join(dir, 'notes.md'));
    expect(await running.host.commitRoom(rec)).toBeNull();
    expect(rec.gone).toBe(true);
    expect(file('notes.unsaved.md')).toContain('In no commit: Light rain');
    expect(git(dir, 'show', 'HEAD:notes.md')).toBe(NOTES.trim());
  });

  it('a file deleted outside the app while its room’s edits came to nothing is deleted: the room closed, nothing kept', async () => {
    await start({ ...FAST, flushMs: 600_000, idleCommitMs: 600_000, outsideCommitMs: 200 });
    const a = await connect('notes.md');
    const rec = record();
    const before = a.read();
    a.write(insertAt(before, 'Light rain', 'Typed and taken away: '));
    await until(() => rec.dirty, 15_000, 'the edit at the host');
    a.write(before);
    await sleep(300);
    expect(rec.dirty).toBe(true);
    rmSync(join(dir, 'notes.md'));
    await until(() => a.messages.some((m) => m.type === 'gone' && m.to === null), 15_000, 'its people told it is gone');
    await until(() => !git(dir, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n').includes('notes.md'), 15_000, 'the deletion committed');
    expect(existsSync(join(dir, 'notes.md'))).toBe(false);
    expect(existsSync(join(dir, 'notes.unsaved.md'))).toBe(false);
  });

  it('sets nothing going once it is stopping: an edit coming as it stops writes and commits nothing after, nor keeps the process alive', async () => {
    await start({ ...FAST, flushMs: 50, idleCommitMs: 100, maxCommitMs: 200 });
    const a = await connect('notes.md');
    const rec = record();
    const head = git(dir, 'rev-parse', 'HEAD');
    // An edit said to the host once its rooms are saved, while its pages are still connected.
    const host = running.host as unknown as { onClientChange(room: string, user: typeof ALICE): void };
    await running.close({ saved: () => host.onClientChange(rec.room, ALICE) });
    expect(Object.values(rec.timers).filter(Boolean)).toEqual([]);
    await sleep(500);
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(file()).toBe(NOTES);
    a.destroy();
  });

  it('syncing talks to its remote outside the save queue: a slow remote holds up no saving', async () => {
    // A remote that answers nothing for three seconds, then hangs up (git's ext:: transport, which ran a command for
    // it, is never taken from a repository's settings: 0968).
    const held: Socket[] = [];
    const slow = createNetServer((socket) => {
      held.push(socket);
      setTimeout(() => socket.destroy(), 3000);
    });
    await new Promise<void>((done) => slow.listen(0, '127.0.0.1', done));
    const url = `http://127.0.0.1:${(slow.address() as AddressInfo).port}/notes.git`;
    try {
      git(dir, 'remote', 'add', 'origin', url);
      await start(FAST, await backupsWith(ID, 'origin', url));
      const a = await connect('notes.md');
      const syncing = api('/api/sync', { method: 'POST' });
      await sleep(300);
      a.write(insertAt(a.read(), 'Light rain', 'While syncing: '));
      await until(() => record().dirty, 15_000, 'the edit at the host');
      const t0 = Date.now();
      await running.host.commitRoom(record());
      expect(Date.now() - t0).toBeLessThan(2000);
      expect(git(dir, 'show', 'HEAD:notes.md')).toContain('While syncing: ');
      // Not synced: said, not thrown (the personal backup).
      expect((await syncing).status).toBe(409);
    } finally {
      for (const socket of held) socket.destroy();
      await new Promise((done) => slow.close(done));
    }
  });

  it('removes temporary files a stopped write left behind', async () => {
    writeFileSync(join(dir, '.notes.md.kuraa-tmp-0123abcd'), 'half');
    await start();
    expect(existsSync(join(dir, '.notes.md.kuraa-tmp-0123abcd'))).toBe(false);
  });

  it('lists no temporary file of a write under way: not a file of the workspace, nor searched', async () => {
    await start();
    writeFileSync(join(dir, '.notes.md.kuraa-tmp-0123abcd'), 'half');
    expect(await running.host.listFiles()).toContain('notes.md');
    expect(await running.host.listFiles()).not.toContain('.notes.md.kuraa-tmp-0123abcd');
  });

  it('lists no file the computer makes for itself (0895): .DS_Store, Thumbs.db', async () => {
    await start();
    writeFileSync(join(dir, '.DS_Store'), 'finder');
    writeFileSync(join(dir, 'Thumbs.db'), 'windows');
    const files = await running.host.listFiles();
    expect(files).toContain('notes.md');
    expect(files).not.toContain('.DS_Store');
    expect(files).not.toContain('Thumbs.db');
    expect(await running.host.isListed('Thumbs.db')).toBe(false);
  });
});

describe('the last resort', () => {
  it('logs an error nothing caught, saves, and stops only when errors come too fast', async () => {
    const on = new EventEmitter();
    const logs: string[] = [];
    let saves = 0;
    let stops = 0;
    const off = lastResort({ log: (m) => logs.push(m), save: async () => void saves++, stop: () => void stops++, limit: 3, on: on as never });
    on.emit('unhandledRejection', new Error('one workspace failed'));
    await sleep(10);
    expect(logs[0]).toMatch(/one workspace failed/);
    expect(saves).toBe(1);
    expect(stops).toBe(0);
    for (let i = 0; i < 3; i++) on.emit('uncaughtException', new Error('again'));
    expect(stops).toBe(1);
    off();
    expect(on.listenerCount('uncaughtException')).toBe(0);
  });
});

describe('the hub list', () => {
  it('is never taken for empty when it cannot be read: set aside, not written over', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-'));
    try {
      writeFileSync(join(root, '.kuraa-workspaces.json'), '[{"id": "notes", "name": "Notes", "dir": ');
      const hub = await startHub({ root });
      try {
        expect(hub.hub.list()).toEqual([]);
        const aside = readdirSync(root).filter((f) => f.startsWith('.kuraa-workspaces.json.unreadable-'));
        expect(aside).toHaveLength(1);
        expect(readFileSync(join(root, aside[0]!), 'utf8')).toContain('"Notes"');
      } finally {
        await hub.close();
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
