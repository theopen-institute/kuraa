// A hub's list of workspaces on its disk (0099): saved one save after another, each as the list is when its turn
// comes, so that an older save never lands after a newer one. A save is held once its list is written down, before it
// takes the list's place (files.ts's writeAtomic, stood in for here: it renames inside files.ts, out of a mock's
// reach), as a slow disk would hold it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import createTestnet from 'hyperdht/testnet.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHub, type RunningHub } from './kuraa-host.js';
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
