// A hub's list of workspaces on its disk (0099): saved one save after another, each as the list is when its turn
// comes, so that an older save never lands after a newer one. A save is held once its list is written down, before it
// takes the list's place (files.ts's writeAtomic, stood in for here: it renames inside files.ts, out of a mock's
// reach), as a slow disk would hold it. A workspace's host opens after the list's turn that listed it (0831 R10d): held
// as it starts (host-start.ts's startHost, stood in for here), as a folder a cloud storage service keeps would hold it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import createTestnet from 'hyperdht/testnet.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SettingsStore, startHub, type RunningHub } from './kuraa-host.js';
import type { WorkspaceTable } from '../src/hub-workspaces.js';

const held = vi.hoisted(() => ({ next: null as null | { reached: () => void; release: Promise<void> } }));
vi.mock('../src/base/files.js', async (importOriginal) => {
  const files = await importOriginal<typeof import('../src/base/files.js')>();
  return {
    ...files,
    writeAtomic: async (to: string, text: string | Buffer, o?: { executable?: boolean; mode?: number }) => {
      const hold = held.next;
      if (hold && to.endsWith('.kuraa-workspaces.json')) {
        held.next = null;
        hold.reached();
        await hold.release;
      }
      return files.writeAtomic(to, text, o);
    },
  };
});

// A copy from a device (copyFromDevice), held until the test lets it end (0613 M7): ending after its hub began to close.
const copying = vi.hoisted(() => ({ next: null as null | { reached: (signal: AbortSignal | undefined) => void; release: Promise<void>; closed: () => void } }));
vi.mock('../src/peers/join.js', async (importOriginal) => {
  const join = await importOriginal<typeof import('../src/peers/join.js')>();
  const { initWorkspace } = await import('../src/workspace.js');
  const { mkdirSync } = await import('node:fs');
  return {
    ...join,
    // As an older copy might: the hub's word to stop not heeded, the copy made whole, its node handed back.
    copyFromDevice: async (o: { dir: string; signal?: AbortSignal }) => {
      const hold = copying.next!;
      copying.next = null;
      hold.reached(o.signal);
      await hold.release;
      mkdirSync(o.dir, { recursive: true });
      await initWorkspace(o.dir, 'Copied');
      return { dir: o.dir, branch: 'main', inviter: 'x', node: { close: async () => hold.closed() } };
    },
  };
});

// A workspace's host held as it starts, where its folder's name is `name`, until the test lets it go on; each start counted.
const starting = vi.hoisted(() => ({ held: null as null | { name: string; reached: () => void; release: Promise<void> }, started: [] as string[], closed: [] as string[] }));
vi.mock('../src/host-start.js', async (importOriginal) => {
  const start = await importOriginal<typeof import('../src/host-start.js')>();
  const { basename } = await import('node:path');
  return {
    ...start,
    startHost: async (o: Parameters<typeof start.startHost>[0]) => {
      starting.started.push(basename(o.dir));
      const hold = starting.held;
      if (hold && basename(o.dir) === hold.name) {
        hold.reached();
        await hold.release;
      }
      const h = await start.startHost(o);
      return { ...h, close: async (c?: Parameters<typeof h.close>[0]) => {
        await h.close(c);
        starting.closed.push(basename(o.dir));
      } };
    },
  };
});

/** The next start of a host in a folder called `name` held: reached once it is, going on once released. */
function holdStart(name: string): { reached: Promise<void>; release: () => void } {
  let reached!: () => void;
  let release!: () => void;
  const at = new Promise<void>((r) => (reached = r));
  starting.held = { name, reached, release: new Promise<void>((r) => (release = r)) };
  return { reached: at, release: () => ((starting.held = null), release()) };
}

/** Whether `p` has settled within `ms`. */
async function within<T>(p: Promise<T>, ms = 2000): Promise<boolean> {
  return Promise.race([p.then(() => true, () => true), new Promise<boolean>((r) => setTimeout(() => r(false), ms))]);
}

const running: RunningHub[] = [];
const dirs: string[] = [];
afterEach(async () => {
  for (const h of running.splice(0)) await h.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Entry = { id: string; name: string; dir: string; added: string };
const entry = (id: string): Entry => ({ id, name: id, dir: join(tmpdir(), id), added: new Date(0).toISOString() });

describe('a hub’s list of workspaces', () => {
  it('is saved one save after another: one asked for outside the list’s turn never lands last with what is older', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-list-'));
    dirs.push(root);
    const h = await startHub({ root });
    running.push(h);
    const { table } = h.hub as unknown as { table: WorkspaceTable };
    let reached!: () => void;
    let release!: () => void;
    const atRename = new Promise<void>((r) => (reached = r));
    held.next = { reached, release: new Promise<void>((r) => (release = r)) };
    // A workspace renamed (named(), outside the list's turn): its save written, slow to take the list's place.
    const first = table.setEntries([entry('thesis')]);
    await atRename;
    // Meanwhile one added, and saved.
    const second = table.setEntries([...table.entries(), entry('diary')]);
    setTimeout(release, 300);
    await Promise.all([first, second]);
    const saved = JSON.parse(readFileSync(join(root, '.kuraa-workspaces.json'), 'utf8')) as Entry[];
    expect(saved.map((e) => e.id)).toEqual(['thesis', 'diary']);
  });

  it('says an open workspace’s own id as its devices have it, its repository’s settings not read each time (0613 2H)', async () => {
    const testnet = await createTestnet(3);
    try {
      const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-list-'));
      dirs.push(root);
      const h = await startHub({ root, peers: { bootstrap: testnet.bootstrap as never } });
      running.push(h);
      const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      expect((await call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field notes' }) })).status).toBe(201);
      const dir = join(root, 'field-notes');
      const listed = async () => ((await (await call('/hub/api/workspaces')).json()) as { workspaces: { id: string; workspace?: string }[] }).workspaces.find((w) => w.id === 'field-notes')?.workspace;
      // Syncing, as an invitation made turns it on.
      expect((await call('/w/field-notes/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 1 }) })).status).toBe(201);
      const own = execFileSync('git', ['config', 'kuraa.workspace'], { cwd: dir, encoding: 'utf8' }).trim();
      expect(await listed()).toBe(own);
      // Its settings changed under it: the list goes on saying what its devices have, not reading them again.
      execFileSync('git', ['config', 'kuraa.workspace', 'ff'.repeat(16)], { cwd: dir });
      expect(await listed()).toBe(own);
    } finally {
      for (const h of running.splice(0)) await h.close();
      await testnet.destroy();
    }
  });
});

// 0831 R10d: a workspace's host opened in the hub's one queue, which settings, components and the device's name share:
// one slow to open (a folder a cloud storage service keeps) held every other change.
describe('a workspace opening', () => {
  async function hub() {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-opening-'));
    dirs.push(root);
    const settings = join(mkdtempSync(join(tmpdir(), 'kuraa-hub-opening-settings-')), 'settings.json');
    dirs.push(join(settings, '..'));
    const h = await startHub({ root, settings: new SettingsStore(settings) });
    running.push(h);
    const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    const list = async () => ((await (await call('/hub/api/workspaces')).json()) as { workspaces: { id: string; opening?: boolean; error?: string }[] }).workspaces;
    return { h, root, settings, call, list };
  }

  it('holds no change of the settings, nor another workspace added, while it opens after its turn', async () => {
    const { call, list, settings } = await hub();
    const slow = holdStart('slow');
    const made = call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Slow' }) });
    await slow.reached;
    // Listed, and saved on the list, as it opens.
    expect((await list()).find((w) => w.id === 'slow')).toMatchObject({ opening: true });
    // What the device saves, changed meanwhile: kept at once.
    const saving = call('/hub/api/saving', { method: 'PUT', body: JSON.stringify({ saveData: 'always' }) });
    expect(await within(saving)).toBe(true);
    expect((await saving).status).toBe(200);
    expect(JSON.parse(readFileSync(settings, 'utf8'))).toMatchObject({ saveData: 'always' });
    // Another workspace made meanwhile: made, and open, before the slow one.
    const quick = call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Quick' }) });
    expect(await within(quick)).toBe(true);
    expect((await quick).status).toBe(201);
    expect(await within(made, 100)).toBe(false);
    slow.release();
    const res = await made;
    expect(res.status).toBe(201);
    // Answered once it has opened, as before.
    expect(((await res.json()) as { workspace: { id: string; opening?: boolean } }).workspace).toMatchObject({ id: 'slow' });
    expect((await list()).find((w) => w.id === 'slow')?.opening).toBeUndefined();
  });

  it('is one opening where the same folder is added twice at once: one host, both answered once it is open', async () => {
    const { call, list } = await hub();
    const folder = mkdtempSync(join(tmpdir(), 'kuraa-hub-opening-twice-'));
    dirs.push(folder);
    const dir = join(folder, 'notes');
    mkdirSync(dir);
    const slow = holdStart('notes');
    const open = () => call('/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: dir, init: true }) });
    const first = open();
    await slow.reached;
    const second = open();
    // The second waits for the first's opening, not for a turn of its own behind it.
    expect(await within(second, 200)).toBe(false);
    slow.release();
    const [a, b] = await Promise.all([first, second]);
    expect([a.status, b.status]).toEqual([201, 201]);
    const ids = await Promise.all([a, b].map(async (r) => ((await r.json()) as { workspace: { id: string; opening?: boolean } }).workspace));
    expect(ids[0]).toEqual(ids[1]);
    expect(ids[0]!.opening).toBeUndefined();
    expect((await list()).filter((w) => w.id === ids[0]!.id)).toHaveLength(1);
    expect(starting.started.filter((n) => n === 'notes')).toHaveLength(1);
  });

  it('is waited for by its removal, outside the list’s turn: the workspace removed once it has opened, its host closed', async () => {
    const { h, call, list } = await hub();
    const hosts = (h.hub as unknown as { table: WorkspaceTable }).table;
    const slow = holdStart('slow');
    const made = call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Slow' }) });
    await slow.reached;
    const removed = call('/hub/api/workspaces/slow', { method: 'DELETE' });
    expect(await within(removed, 200)).toBe(false);
    // The list's turn free meanwhile.
    const saving = call('/hub/api/saving', { method: 'PUT', body: JSON.stringify({ saveBattery: 'always' }) });
    expect(await within(saving)).toBe(true);
    slow.release();
    await made;
    expect((await removed).status).toBe(200);
    expect((await list()).map((w) => w.id)).not.toContain('slow');
    expect(hosts.hostOf('slow')).toBeUndefined();
  });

  it('is let finish as its hub closes, and closed with the others', async () => {
    const { h, call } = await hub();
    const table = (h.hub as unknown as { table: WorkspaceTable }).table;
    starting.closed.length = 0;
    const slow = holdStart('slow');
    const made = call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Slow' }) });
    made.catch(() => undefined);
    await slow.reached;
    const closing = h.close();
    running.splice(running.indexOf(h), 1);
    expect(await within(closing, 200)).toBe(false);
    slow.release();
    await closing;
    expect(starting.closed).toContain('slow');
    expect(table.hosts.size).toBe(0);
  });
});

// 0613 M7: a copy (or a join) that ended after its hub had begun to close opened a host nobody closed, which went on
// syncing, and took the folder from the hub opened next.
describe('a hub closing', () => {
  it('stops the copies under way, waits for them, and opens none of them: the node a copy kept is let go of', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hub-closing-'));
    dirs.push(root);
    const h = await startHub({ root });
    const hub = h.hub as unknown as { hosts: Map<string, unknown>; table: WorkspaceTable };
    let reached!: (signal: AbortSignal | undefined) => void;
    let release!: () => void;
    let closed = 0;
    const atCopy = new Promise<AbortSignal | undefined>((r) => (reached = r));
    copying.next = { reached, release: new Promise<void>((r) => (release = r)), closed: () => void closed++ };
    const src = { workspace: { id: 'ws-1', secret: 's'.repeat(64), forkedFrom: null, genesis: null, branch: 'main', records: [] }, from: { key: 'a'.repeat(64), name: 'Ada’s laptop' }, name: 'Thesis' };
    const copy = h.hub.joining.copyFrom(src);
    copy.catch(() => undefined);
    const signal = await atCopy;
    expect(signal?.aborted).toBe(false);
    const closing = h.close();
    // Told to stop, and waited for: the hub is not closed while the copy is under way.
    await new Promise((r) => setTimeout(r, 50));
    expect(signal?.aborted).toBe(true);
    let done = false;
    void closing.then(() => (done = true));
    await new Promise((r) => setTimeout(r, 50));
    expect(done).toBe(false);
    release();
    await closing;
    await expect(copy).rejects.toThrow(/Kuraa is closing/);
    expect(hub.hosts.size).toBe(0);
    expect(hub.table.entries()).toEqual([]);
    expect(closed).toBe(1);
    // Nothing added while it closes, either.
    await expect(h.hub.joining.copyFrom(src)).rejects.toThrow(/Kuraa is closing/);
  });
});
