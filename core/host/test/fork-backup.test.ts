// A fork and the workspace it came from, both yours, where that one is backed up (1077): each at an address of its own,
// as at one they took in each other's work as yours (1069 §6); its person asked for the fork's where none can be made.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from './kuraa-host.js';
import { askForBackup, backUpCopy, backupWanted } from '../src/copyBackups.js';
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

const synced = async (...each: RunningHost[]) => {
  for (let i = 0; i < 2; i++) for (const h of each) expect(await h.host.syncNow()).toMatchObject({ ok: true });
};
const files = (dir: string, ref: string) => git(dir, 'ls-tree', '--name-only', ref).split('\n').filter((f) => f.endsWith('.md'));
const empty = () => {
  const d = temp('kuraa-backup-own-');
  git(d, 'init', '-q', '--bare', '-b', 'main');
  return d;
};

describe('a fork and the workspace it came from, each backed up at its own address (1077)', () => {
  it('a repository made for the fork: neither takes in the other’s work', async () => {
    const { a, b, bare, store, branch } = await forked();
    const own = empty();
    sayWorkspace(b.host.dir, { workspace: FORK });
    const make = vi.fn(async (x: { kind: string }) => ({ kind: x.kind, url: own, made: { site: 'github.com', id: 'R_2' } }));
    const copy = { store, from: FROM, to: FORK, make, log: () => undefined };
    expect(await backUpCopy(copy)).toBeNull();
    // Another computer of theirs going on in it too: nothing more to make.
    expect(await backUpCopy(copy)).toBeNull();
    expect(make).toHaveBeenCalledTimes(1);
    b.host.backups!.youChanged();
    await write(a, 'theirs.md', 'Written where it was left.\n');
    await write(b, 'ours.md', 'Written in the fork.\n');
    await synced(a, b);
    expect(files(bare, branch)).toEqual(['shared.md', 'theirs.md']);
    expect(files(own, branch)).toEqual(['ours.md', 'shared.md']);
    expect(existsSync(join(a.host.dir, 'ours.md'))).toBe(false);
    expect(existsSync(join(b.host.dir, 'theirs.md'))).toBe(false);
    expect(git(b.host.dir, 'remote').split('\n')).toHaveLength(1);
  }, 60_000);

  it.each([['the site would not', async () => Promise.reject(new Error('GitHub refused your token.'))], ['none can be made here', null]] as const)('none made (%s): asked for, its work in no backup till one is given, which may not be the other’s', async (_, make) => {
    const { a, b, bare, store, branch } = await forked();
    sayWorkspace(b.host.dir, { workspace: FORK });
    const { backups } = b.host;
    // Even before its settings say so.
    await write(b, 'ours.md', 'Written in the fork.\n');
    expect(await backups!.syncAll()).toEqual({ ok: true, messages: [] });
    const wanted = await backUpCopy({ store, from: FROM, to: FORK, make, log: () => undefined });
    expect(wanted).toEqual({ have: 0, wanted: [{ kind: 'sync-git.git', url: bare }] });
    await askForBackup(b.host.git, wanted);
    expect(await backups!.wanted()).toEqual({ kind: 'sync-git.git', url: bare });
    expect(await a.host.backups!.wanted()).toBeNull();
    expect(files(bare, branch)).toEqual(['shared.md']);
    await expect(backups!.add('sync-git.git', `${bare}/`)).rejects.toThrow('Another workspace of yours is backed up at');
    const own = empty();
    const name = await backups!.add('sync-git.git', own);
    await synced(b);
    expect(files(own, branch)).toEqual(['ours.md', 'shared.md']);
    // Asked for no more, though it be removed.
    expect(await backups!.wanted()).toBeNull();
    await backups!.remove(name);
    expect(await backups!.wanted()).toBeNull();
  }, 60_000);

  it('one of two made: the other asked for, until it is given too', async () => {
    const { b, bare, store } = await forked();
    const second = empty();
    await store.changeBackups([{ workspace: FROM, name: 'second', backup: { kind: 'sync-git.git', url: second } }]);
    expect((await store.backups())!.filter((x) => x.workspace === FROM)).toHaveLength(2);
    sayWorkspace(b.host.dir, { workspace: FORK });
    const make = async (x: { kind: string }) => ({ kind: x.kind, url: empty(), made: { site: 'github.com', id: 'R_2' } });
    const wanted = await backUpCopy({ store, from: FROM, to: FORK, make, log: () => undefined });
    expect(wanted).toEqual({ have: 1, wanted: [{ kind: 'sync-git.git', url: second }] });
    await askForBackup(b.host.git, wanted);
    const { backups } = b.host;
    backups!.youChanged();
    await expect.poll(async () => (await backups!.names()).length).toBe(1);
    expect(await backups!.wanted()).toEqual({ kind: 'sync-git.git', url: second, another: true });
    const name = await backups!.add('sync-git.git', empty());
    expect(await backups!.wanted()).toBeNull();
    await backups!.remove(name);
    expect(await backups!.wanted()).toBeNull();
    expect(bare).not.toBe(second);
  }, 60_000);

  it('asks for what 0.39.0 noted, and each of several in turn', async () => {
    const dir = empty();
    const at = { gitDir: async () => dir };
    const [one, two] = [{ kind: 'sync-git.git', url: 'https://a.example/1.git' }, { kind: 'sync-git.git', url: 'https://a.example/2.git' }];
    await askForBackup(at, one as never);
    expect([await backupWanted(at, 0), await backupWanted(at, 1)]).toEqual([one, null]);
    await askForBackup(at, { have: 0, wanted: [one, two] });
    expect([await backupWanted(at, 0), await backupWanted(at, 1), await backupWanted(at, 2)]).toEqual([one, { ...two, another: true }, null]);
  });

  it('a workspace with no backup asks for none in its copy', async () => {
    expect(await backUpCopy({ store: memoryBackups(), from: FROM, to: FORK, make: null, log: () => undefined })).toBeNull();
  });
});
