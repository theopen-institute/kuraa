// A history whose folder is gone put back through the hub (1068): the workspace goes on as this device where its person is
// in it still, with nothing taken for deleted; and is a copy of their own where they are in it no longer. A workspace
// deleted, and kept by the hub, put back from there (1131).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { FIRST, startHub, type RunningHub } from './kuraa-host.js';
import { createPerson, severalPeople } from '../src/peers/person.js';
import type { PeopleOnHub } from '../src/deviceHub.js';
import { workspaceSaid } from './workspaceSaid.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const GRACE = '0123456789abcdef';
let testnet: Testnet;
const base = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-put-back-')));
const running: RunningHub[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
  severalPeople();
});

afterAll(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  await testnet.destroy();
  severalPeople(false);
  rmSync(base, { recursive: true, force: true });
});

async function call<T>(h: RunningHub, method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(h.url + path, { method, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const said = (await r.json()) as T;
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(said)}`);
  return said;
}

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
type Peers = { node: { myKey: string }; setRole(person: string, role: string): Promise<void>; removePerson(person: string): Promise<unknown>; setAudience(path: string, audience: string[] | null): Promise<void>; status(): Promise<{ devices: { key: string; online: boolean }[] }> };
const peersOf = (h: RunningHub, id: string) => (h.hub as unknown as { hosts: Map<string, { host: { peers: Peers } }> }).hosts.get(id)!.host.peers;
interface Made { workspace: { id: string; path: string; workspace?: string } }
interface Left { id: string; folder: string; versions: number }
const left = async (h: RunningHub) => (await call<{ left?: Left[] }>(h, 'GET', '/hub/api/disk')).left ?? [];

/** Taken off the list, and its folder deleted by hand: its history, as the hub says it is left. */
async function lose(h: RunningHub, w: Made['workspace']): Promise<Left> {
  await call(h, 'DELETE', `/hub/api/workspaces/${w.id}`);
  rmSync(w.path, { recursive: true });
  const l = (await left(h)).find((x) => x.folder === w.path);
  expect(l).toBeTruthy();
  return l!;
}

describe('a history whose folder is gone, put back (1068)', () => {
  it('goes on as this device, whole; and is a copy of your own where you are in the workspace no longer', async () => {
    const adaFile = join(base, 'kuraa', 'person.json');
    const graceFile = join(base, 'kuraa', 'people', GRACE, 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const grace = await createPerson('Grace', graceFile);
    const on = (folder: string): PeopleOnHub => ({ folder, list: async () => [], switchTo: async () => undefined, forget: async () => null });
    const start = async (file: string, folder: string) => {
      const h = await startHub({
        root: join(base, `workspaces ${folder || 'first'}`), registry: join(base, 'data', folder || 'first', 'workspaces.json'), token: 'tok',
        hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: file, people: on(folder),
      });
      running.push(h);
      return h;
    };
    const a = await start(adaFile, FIRST);
    const g = await start(graceFile, GRACE);

    const { workspace: w } = await call<Made>(a, 'POST', '/hub/api/workspaces', { kind: 'new', name: 'Shared' });
    for (const path of ['plan.md', 'pay.md']) await call(a, 'POST', `/w/${w.id}/api/files`, { path, content: `# ${path}\n` });
    const { link } = await call<{ link: string }>(a, 'POST', `/w/${w.id}/api/peers/links`, { hours: 24 });
    const { workspace: gw } = await call<Made>(g, 'POST', '/hub/api/workspaces', { kind: 'join', invitation: link });
    await until(() => existsSync(join(gw.path, 'plan.md')), 40_000, 'Ada’s file at Grace’s');
    // One file in a space, which only Ada reads: in no branch of git's.
    await peersOf(a, w.id).setAudience('pay.md', [ada.id]);
    await until(() => git(w.path, 'ls-files', 'pay.md') === '' && git(w.path, 'for-each-ref', 'refs/spaces/') !== '', 15_000, 'the file in a space');
    const device = peersOf(a, w.id).node.myKey;

    const lost = await lose(a, w);
    const gitDir = join(base, 'kuraa', 'repositories', lost.id);
    const files = () => [git(gitDir, 'ls-tree', '-r', 'HEAD'), git(gitDir, 'for-each-ref', '--format=%(refname) %(tree)', 'refs/spaces/')];
    const was = files();
    const back = await call<Made & { own: boolean }>(a, 'POST', '/hub/api/disk/put-back-history', { id: lost.id });
    expect(back.own).toBe(false);
    expect(back.workspace.path).toBe(w.path);
    expect(readFileSync(join(w.path, 'plan.md'), 'utf8')).toBe('# plan.md\n');
    expect(readFileSync(join(w.path, 'pay.md'), 'utf8')).toBe('# pay.md\n');
    expect(peersOf(a, back.workspace.id).node.myKey).toBe(device);
    expect(await left(a)).toEqual([]);
    // Another's work comes, and this device's goes: after which nothing here was taken for deleted.
    writeFileSync(join(gw.path, 'grace.md'), '# From Grace\n');
    await until(() => existsSync(join(w.path, 'grace.md')), 40_000, 'Grace’s file at Ada’s');
    writeFileSync(join(w.path, 'ada.md'), '# From Ada\n');
    await until(() => existsSync(join(gw.path, 'ada.md')), 40_000, 'Ada’s file at Grace’s');
    expect(existsSync(join(gw.path, 'plan.md'))).toBe(true);
    const [now, spaces] = files();
    for (const line of was[0]!.split('\n')) expect(now).toContain(line);
    expect(spaces).toBe(was[1]);

    // Grace, taken out by Ada, and her folder gone: put back where she says, a copy of her own.
    await peersOf(a, back.workspace.id).removePerson(grace.id);
    const node = peersOf(g, gw.id).node as unknown as { identity: { removed(): Promise<string[]> }; myKey: string };
    await until(async () => (await node.identity.removed()).includes(node.myKey), 40_000, 'Grace told she is out');
    const hers = await lose(g, gw);
    const into = join(base, 'chosen');
    mkdirSync(into);
    const own = await call<Made & { own: boolean }>(g, 'POST', '/hub/api/disk/put-back-history', { id: hers.id, into });
    expect(own.own).toBe(true);
    expect(own.workspace.path).toBe(join(into, gw.path.split('/').at(-1)!));
    expect(readFileSync(join(own.workspace.path, 'ada.md'), 'utf8')).toBe('# From Ada\n');
    expect(workspaceSaid(own.workspace.path, 'secret')).toBeNull();
    expect(git(own.workspace.path, 'remote', '-v')).not.toMatch(/kuraa:\/\//);
  }, 180_000 * SLOW);
});

describe('a workspace deleted and kept by the hub, put back (1131)', () => {
  it('opens as it was, under its own name, or beside one that has it now; and what cannot be opened stays kept', async () => {
    const file = join(base, 'mira', 'person.json');
    await createPerson('Mira', file);
    const registry = join(base, 'data', 'mira', 'workspaces.json');
    const h = await startHub({ root: join(base, 'workspaces mira'), registry, token: 'tok', hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: file });
    running.push(h);
    const deleted = async () => (await call<{ deleted?: { id: string; name: string; bytes: number }[] }>(h, 'GET', '/hub/api/disk')).deleted ?? [];

    const { workspace: w } = await call<Made>(h, 'POST', '/hub/api/workspaces', { kind: 'new', name: 'Novel' });
    await call(h, 'POST', `/w/${w.id}/api/files`, { path: 'plan.md', content: '# Plan\n' });
    const was = workspaceSaid(w.path, 'workspace');
    await call(h, 'DELETE', `/hub/api/workspaces/${w.id}?folder=away`);
    expect(existsSync(w.path)).toBe(false);
    const [kept, ...others] = await deleted();
    expect(others).toEqual([]);
    expect(kept!.name).toBe(basename(w.path));
    expect(kept!.bytes).toBeGreaterThan(0);

    // Another made meanwhile has its name: put back beside it.
    await call<Made>(h, 'POST', '/hub/api/workspaces', { kind: 'new', name: 'Novel' });
    const back = await call<Made & { own: boolean }>(h, 'POST', '/hub/api/disk/put-back-deleted', { id: kept!.id });
    expect(back.own).toBe(false);
    expect(back.workspace.path).not.toBe(w.path);
    expect(readFileSync(join(back.workspace.path, 'plan.md'), 'utf8')).toBe('# Plan\n');
    expect(workspaceSaid(back.workspace.path, 'workspace')).toBe(was);
    expect(await deleted()).toEqual([]);
    await expect(call(h, 'POST', '/hub/api/disk/put-back-deleted', { id: kept!.id })).rejects.toThrow('409');
    await expect(call(h, 'POST', '/hub/api/disk/put-back-deleted', { id: `../${kept!.id}` })).rejects.toThrow('409');
  }, 60_000 * SLOW);
});
