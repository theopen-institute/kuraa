// A fork and the workspace it came from, both yours, backed up to one address (1069 §6, 1076): each in a place of its
// own there, so that neither takes in the other's work as yours, nor is either's repository deleted with the other's.
import { afterEach, describe, expect, it } from 'vitest';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from './kuraa-host.js';
import { copyFromBackup } from '../src/peers/join.js';
import { backupsForFork } from '../src/you.js';
import { memoryBackups, withBackups } from './backupStore.js';
import { sayWorkspace } from './workspaceSaid.js';

const TIMINGS = { flushMs: 100, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 300, onlineMs: 60_000 };
const [FROM, FORK] = ['aa'.repeat(16), 'bb'.repeat(16)] as [string, string];
const dirs: string[] = [];
const hosts: RunningHost[] = [];
const temp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), name));
  dirs.push(d);
  return d;
};
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();

afterEach(async () => {
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const write = async (h: RunningHost, file: string, text: string) => {
  writeFileSync(join(h.host.dir, file), text);
  await h.host.serial((turn) => h.host.commitPaths(turn, [file], `Write ${file}`));
};

/** One person's two computers in one workspace, backed up to one address; the second then goes on in a fork. */
async function forked() {
  const bare = temp('kuraa-backup-');
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  const store = memoryBackups();
  const each = { ...withBackups(store), timings: TIMINGS };
  const dirA = temp('kuraa-from-');
  const first = await startHost({ dir: dirA, init: true, ...each });
  sayWorkspace(dirA, { workspace: FROM });
  await write(first, 'shared.md', 'From before the fork.\n');
  await first.close();
  const dirB = temp('kuraa-fork-');
  cpSync(dirA, dirB, { recursive: true });
  const [a, b] = [await startHost({ dir: dirA, ...each }), await startHost({ dir: dirB, ...each })];
  hosts.push(a, b);
  await a.host.backups!.add('sync-git.git', bare, { site: 'github.com', id: 'R_1' });
  b.host.backups!.youChanged();
  await expect.poll(async () => (await a.host.syncNow()).ok && (await b.host.syncNow()).ok, { timeout: 20_000 }).toBe(true);
  // As this computer's git calls a new repository's first branch.
  return { a, b, bare, store, branch: git(dirA, 'branch', '--show-current') };
}

/** The second computer gone on in a fork; its settings told, where `told`. */
async function goOn(b: RunningHost, store: ReturnType<typeof memoryBackups>, told = true) {
  sayWorkspace(b.host.dir, { workspace: FORK });
  await store.changeBackups(backupsForFork((await store.backups())!, FROM, FORK));
  if (told) b.host.backups!.youChanged();
}
const synced = async (...each: RunningHost[]) => {
  for (let i = 0; i < 2; i++) for (const h of each) expect(await h.host.syncNow()).toMatchObject({ ok: true });
};
const files = (dir: string, ref: string) => git(dir, 'ls-tree', '--name-only', ref).split('\n').filter((f) => f.endsWith('.md'));

describe('a fork and the workspace it came from, backed up to one address (1076)', () => {
  it('neither takes in the other’s work; both are there, and each comes back from it as it is', async () => {
    const { a, b, bare, store, branch } = await forked();
    await goOn(b, store);
    await write(a, 'theirs.md', 'Written where it was left.\n');
    await write(b, 'ours.md', 'Written in the fork.\n');
    await synced(a, b);
    expect(existsSync(join(a.host.dir, 'ours.md'))).toBe(false);
    expect(existsSync(join(b.host.dir, 'theirs.md'))).toBe(false);
    expect(files(bare, branch)).toEqual(['shared.md', 'theirs.md']);
    expect(files(bare, `refs/kuraa/workspaces/${FORK}/heads/${branch}`)).toEqual(['ours.md', 'shared.md']);
    // Nothing left to push, as each knows; and the remote of the backup before let go of.
    for (const h of [a, b]) expect(await h.host.backups!.list()).toMatchObject([{ error: null, pending: 0 }]);
    expect(git(b.host.dir, 'remote').split('\n')).toHaveLength(1);

    for (const [id, theirs] of [[FROM, 'theirs.md'], [FORK, 'ours.md']] as const) {
      const dir = join(temp('kuraa-restored-'), 'notes');
      const backups = (await store.backups())!.filter((x) => x.workspace === id);
      await copyFromBackup({ dir, workspace: { id, secret: 'cc'.repeat(32), forkedFrom: null, genesis: null, branch, records: [] }, backups, personFile: join(temp('kuraa-person-'), 'person.json') });
      expect(files(dir, 'HEAD')).toEqual(['shared.md', theirs].sort());
    }
  }, 60_000);

  it('a fork’s work goes to no backup of the workspace it left, though its settings have not said so yet', async () => {
    const { b, bare, branch } = await forked();
    sayWorkspace(b.host.dir, { workspace: FORK });
    await write(b, 'ours.md', 'Written in the fork.\n');
    expect(await b.host.backups!.syncAll()).toEqual({ ok: true, messages: [] });
    expect(files(bare, branch)).toEqual(['shared.md']);
  }, 60_000);

  it('the repository Kuraa made is not deleted while the other is backed up there; once it is alone, it may be', async () => {
    const { a, b, bare, store, branch } = await forked();
    const may = (h: RunningHost) => {
      // As on a computer of the person's own, with a token.
      (h.host.backups as unknown as { o: { siteToken?: unknown } }).o.siteToken = async () => ({ username: 'ada', password: 't' });
    };
    [a, b].forEach(may);
    const [name] = await a.host.backups!.names();
    expect(await a.host.backups!.list()).toMatchObject([{ made: { site: 'github.com' } }]);
    await goOn(b, store);
    a.host.backups!.youChanged();
    for (const h of [a, b]) {
      expect((await h.host.backups!.list())[0]).not.toHaveProperty('made');
      await expect(h.host.backups!.remove(name!, { repository: true })).rejects.toThrow('Another workspace of yours is backed up');
    }
    expect(files(bare, branch)).toEqual(['shared.md']);
    await a.host.backups!.remove(name!);
    b.host.backups!.youChanged();
    expect(await b.host.backups!.list()).toMatchObject([{ made: { site: 'github.com' } }]);
  }, 60_000);

  it('two workspaces given one address by hand are kept apart there too', async () => {
    const { a, bare, store } = await forked();
    const dir = temp('kuraa-other-');
    const c = await startHost({ dir, init: true, ...withBackups(store), timings: TIMINGS });
    hosts.push(c);
    sayWorkspace(dir, { workspace: 'dd'.repeat(16) });
    await write(c, 'other.md', 'Another workspace.\n');
    await c.host.backups!.add('sync-git.git', `${bare}/`);
    await synced(a, c);
    expect(files(a.host.dir, 'HEAD')).toEqual(['shared.md']);
    expect(files(dir, 'HEAD')).toEqual(['other.md']);
  }, 60_000);
});
