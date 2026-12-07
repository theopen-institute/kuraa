// Your workspaces on all your computers (0376): listed in your settings' store, sealed with a key made from your
// identity; each computer saying what it holds, offering what it does not, and copying one when asked, with no invite.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { changeWorkspaces, mergeYouFile, readWorkspaces } from '../src/you.js';
import { copySource, noting, offered, workspacesKey, type HeldHere } from '../src/yourWorkspaces.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHub, type RunningHub } from '../src/index.js';
import type { YouKeeper } from '../src/youStore.js';
import type { Host } from '../src/host.js';
import { execFileSync } from 'node:child_process';
import syncGit from '@kuraa-writer/sync-git';
import syncGitPackage from '@kuraa-writer/sync-git/package.json' with { type: 'json' };

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

const ID = 'a1'.repeat(16);
const LAPTOP = '1'.repeat(64);
const PHONE = '2'.repeat(64);
const held = (o: Partial<HeldHere> = {}): HeldHere => ({
  workspace: { id: ID, secret: 'b2'.repeat(32), forkedFrom: null, genesis: 'c3'.repeat(32), branch: 'main', records: [{ kind: 'genesis' }] },
  name: 'Thesis', key: LAPTOP, device: 'Laptop', inside: true, ...o,
});
/** The file after a change as `noting` gives it, at `at`. */
const apply = (text: string, change: ReturnType<typeof noting>, at: number) => (change ? changeWorkspaces(text, change, at) : text);

describe('the entries (0376)', () => {
  const key = workspacesKey({ secretKey: Buffer.alloc(64, 7) });
  const other = workspacesKey({ secretKey: Buffer.alloc(64, 8) });

  it('are written for what a computer holds, sealed, and offered elsewhere with whom to copy from', () => {
    const text = apply('', noting(key, readWorkspaces(''), [held()]), 1000);
    // Sealed: neither the secret nor the name is in the file.
    expect(text).not.toContain('b2b2b2');
    expect(text).not.toContain('Thesis');
    const stored = readWorkspaces(text);
    expect(offered(key, stored, new Set())).toEqual([{ id: ID, name: 'Thesis', on: ['Laptop'] }]);
    // Held here: not offered. With another identity's key: nothing opens.
    expect(offered(key, stored, new Set([ID]))).toEqual([]);
    expect(offered(other, stored, new Set())).toEqual([]);
    const copy = copySource(key, stored, ID)!;
    expect(copy.src).toMatchObject({ name: 'Thesis', from: { key: LAPTOP, name: 'Laptop' }, workspace: { secret: 'b2'.repeat(32), records: [{ kind: 'genesis' }] } });
    expect(copy.also).toEqual([]);
    // Said already: nothing more to write.
    expect(noting(key, stored, [held()])).toBeNull();
  });

  it('keep both of two computers that add themselves at once, the latest first; a new secret or name written again', () => {
    const laptop = apply('', noting(key, readWorkspaces(''), [held()]), 1000);
    const phone = apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })]), 2000);
    const merged = mergeYouFile('', laptop, phone).text;
    expect(offered(key, readWorkspaces(merged), new Set())[0]!.on).toEqual(['Phone', 'Laptop']);
    expect(copySource(key, readWorkspaces(merged), ID)!.also).toEqual([{ key: LAPTOP, name: 'Laptop' }]);
    const renewed = noting(key, readWorkspaces(merged), [held({ name: 'My thesis', workspace: { ...held().workspace, secret: 'd4'.repeat(32) } })]);
    expect(Object.keys(renewed!.workspaces!)).toEqual([ID]);
    expect(copySource(key, readWorkspaces(apply(merged, renewed, 3000)), ID)!.src.workspace.secret).toBe('d4'.repeat(32));
  });

  it('take a computer off where it was removed, and mark the workspace out where you are out of it; sealed again under a new key', () => {
    const two = mergeYouFile('', apply('', noting(key, readWorkspaces(''), [held()]), 1000), apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })]), 1001)).text;
    const offLaptop = changeWorkspaces(two, { holders: [{ id: ID, key: LAPTOP, sealed: null }] }, 2000);
    expect(offered(key, readWorkspaces(offLaptop), new Set())[0]!.on).toEqual(['Phone']);
    // None of your computers holds it: nothing to copy from, so not offered.
    const offBoth = changeWorkspaces(offLaptop, { holders: [{ id: ID, key: PHONE, sealed: null }] }, 2001);
    expect(offered(key, readWorkspaces(offBoth), new Set())).toEqual([]);
    // You left: marked out, and this computer off it.
    const out = apply(two, noting(key, readWorkspaces(two), [held({ inside: false })]), 3000);
    expect(readWorkspaces(out)[ID]!.sealed).toBeNull();
    expect(offered(key, readWorkspaces(out), new Set())).toEqual([]);
    // Your identity's key replaced: what no longer opens is sealed again by a computer that holds it.
    expect(Object.keys(noting(other, readWorkspaces(two), [held()])!.workspaces!)).toEqual([ID]);
  });
});

describe('your workspaces between two computers (0376)', () => {
  let testnet: Testnet;
  const hubs: RunningHub[] = [];
  beforeAll(async () => {
    testnet = await createTestnet(3);
  });
  afterAll(async () => {
    await testnet.destroy();
  });
  afterEach(async () => {
    for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
    const end = Date.now() + ms * SLOW;
    while (Date.now() < end) {
      if (await cond()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Timed out waiting for ${what}`);
  }

  /** A computer of Ada's: a hub of its own, keeping her settings, with its own signing key. */
  async function computer(ada: Person, name: string) {
    const home = temp(`kuraa-yours-${name}-`);
    const h = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name,
      // A copy waits this long for a computer of Ada's before it comes from a backup (0445).
      yoursReachMs: 3000 * SLOW,
      // Personal backup, as a person's feature (0422), pushing soon after a commit.
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 }, features: [syncGit], manifests: [syncGitPackage.kuraa] },
      peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, signing: crypto.keyPair(), computer: name },
      log: process.env.PEER_LOG ? (m) => console.log(`[${name}] ${m}`) : () => undefined,
    });
    hubs.push(h);
    /** The host of a workspace open on it, by its id in its list. */
    const host = (id: string) => (h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.get(id)?.host;
    const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
      const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as T };
    };
    const you = (h.hub as unknown as { you: YouKeeper }).you;
    await until(() => !!you.host, 20_000, `${name} to keep Ada's settings`);
    return { h, call, you, home, host };
  }

  it('lists a workspace made on one for the other, which copies it when asked, with no invite; removed there, off the list', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    // The desktop takes Ada's settings from the laptop, as her identity's line carries them (0205).
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string; peers: boolean } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    // Made where your settings are kept: it syncs from the start.
    expect(made.body.workspace.peers).toBe(true);

    let offered: { id: string; name: string; on: string[] }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    // Offered by name, held by the laptop's device in it (named as a workspace made there is: not a join's name).
    const there = (await laptop.h.hub.source(offered[0]!.id))!;
    expect(offered[0]).toMatchObject({ name: 'Grant', on: [there.from.name] });
    // With it, how far the desktop has heard from Ada's other computers (0461): her settings here, the laptop connected (by its device's name in them).
    const heard = await desktop.call<{ arriving: boolean; computers: { name: string; online: boolean; lastSeen: number | null }[] }>('/hub/api/yours');
    expect(heard.body.arriving).toBe(false);
    expect(heard.body.computers).toEqual([expect.objectContaining({ name: laptop.you.peers()!.node.name, online: true })]);
    // The laptop holds it: nothing offered there.
    expect((await laptop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
    // Sealed in the store: its secret is not in the file.
    expect(readFileSync(join(desktop.home, 'you', 'settings.json'), 'utf8')).not.toContain(there.workspace.secret);

    const copied = await desktop.call<{ workspace: { id: string; name: string; peers: boolean } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    expect(copied.body.workspace).toMatchObject({ name: 'Grant', peers: true });
    const list = await desktop.call<{ workspaces: { id: string }[] }>('/hub/api/workspaces');
    expect(list.body.workspaces.map((w) => w.id)).toEqual([copied.body.workspace.id]);
    // Here now: no longer offered; asked again, refused.
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
    expect((await desktop.call(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' })).status).toBe(404);

    // Both say they hold it; taken off the laptop, the desktop alone is left for a third computer to copy from.
    await until(async () => (await laptop.you.workspaces())?.[offered[0]!.id]?.holders.filter((x) => x.sealed).length === 2, 60_000, 'the laptop to hear the desktop holds it');
    expect((await laptop.call(`/hub/api/workspaces/${made.body.workspace.id}`, { method: 'DELETE' })).status).toBe(200);
    await until(async () => {
      const r = await laptop.call<{ workspaces: { name: string; on: string[] }[] }>('/hub/api/yours');
      return r.body.workspaces.length === 1 && r.body.workspaces[0]!.on.join() === 'Desktop';
    }, 30_000, 'the laptop to offer it back, from the desktop');
  });

  it('keeps a workspace’s backup on the computer that copies it from your list, with nothing to add there (0422, 0440)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    // A backup of it, added on the laptop: a folder, as a git server would be.
    const bare = temp('kuraa-yours-backup-');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: bare });
    const name = await laptop.host(made.body.workspace.id)!.backups!.add('sync-git.git', bare);
    const backedUp = () => execFileSync('git', ['for-each-ref', '--format=%(objectname)', 'refs/heads/'], { cwd: bare, encoding: 'utf8' }).trim();
    await until(() => backedUp() !== '', 30_000, 'the laptop to push to the backup');

    let id = '';
    await until(async () => {
      const r = await desktop.call<{ workspaces: { id: string }[] }>('/hub/api/yours');
      id = r.status === 200 ? (r.body.workspaces[0]?.id ?? '') : '';
      return !!id;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    const copied = await desktop.call<{ workspace: { id: string } }>(`/hub/api/yours/${id}`, { method: 'POST' });
    expect(copied.status).toBe(201);

    // The copy is the same workspace, by its id: the desktop keeps the same backup, from Ada's settings alone…
    const there = desktop.host(copied.body.workspace.id)!;
    await until(async () => (await there.backups!.names()).includes(name), 30_000, 'the desktop to keep the backup');
    // …and syncs with it: what the desktop commits reaches it.
    writeFileSync(join(there.dir, 'from-desktop.md'), 'Written on the desktop.\n');
    const branch = (await there.branchName())!;
    await until(() => {
      try {
        return execFileSync('git', ['show', `${branch}:from-desktop.md`], { cwd: bare, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('Written on the desktop.');
      } catch {
        return false;
      }
    }, 30_000, 'the desktop’s commit at the backup');
    expect((await there.backups!.list()).find((b) => b.name === name)).toMatchObject({ error: null });
  });

  it('copies a workspace from its backup where no computer of yours holding it answers (0445)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    const onLaptop = laptop.host(made.body.workspace.id)!;
    writeFileSync(join(onLaptop.dir, 'chapter.md'), 'Written on the laptop.\n');
    const bare = temp('kuraa-yours-backup-');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: bare });
    const name = await onLaptop.backups!.add('sync-git.git', bare);
    const branch = (await onLaptop.branchName())!;
    const atBackup = (path: string) => {
      try {
        return execFileSync('git', ['show', `${branch}:${path}`], { cwd: bare, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        return '';
      }
    };
    await until(() => atBackup('chapter.md').includes('Written on the laptop.'), 30_000, 'the laptop’s chapter at the backup');

    // Offered on the desktop, from the laptop, with its backup said.
    let offered: { id: string; on: string[]; backups?: string[] }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1 && !!offered[0]!.backups?.length;
    }, 60_000, 'the desktop to be offered the workspace, with its backup');
    expect(offered[0]).toMatchObject({ backups: [bare] });
    expect(offered[0]!.on).toHaveLength(1);

    // The laptop off: the desktop waits for it a while, then copies from the backup.
    await laptop.h.close();
    hubs.splice(hubs.indexOf(laptop.h), 1);
    const copied = await desktop.call<{ workspace: { id: string; name: string; peers: boolean }; backup?: string }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    expect(copied.body).toMatchObject({ workspace: { name: 'Grant', peers: true }, backup: bare });
    const there = desktop.host(copied.body.workspace.id)!;
    expect(readFileSync(join(there.dir, 'chapter.md'), 'utf8')).toContain('Written on the laptop.');
    // The same workspace, by its id and secret, and it keeps the backup, syncing with it.
    expect(execFileSync('git', ['config', 'kuraa.workspace'], { cwd: there.dir, encoding: 'utf8' }).trim()).toBe(offered[0]!.id);
    await until(async () => (await there.backups!.names()).includes(name), 30_000, 'the desktop to keep the backup');
    writeFileSync(join(there.dir, 'from-desktop.md'), 'Written on the desktop.\n');
    await until(() => atBackup('from-desktop.md').includes('Written on the desktop.'), 30_000, 'the desktop’s commit at the backup');
    // Held here now: not offered again.
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
  });
});
