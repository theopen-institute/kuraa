// A copied folder is not the device it was copied from (docs/decisions/0696-a-copied-folder-is-not-that-device.md):
// Open a folder… finds a copy of another device's workspace, says which kind, and opens it only as this computer's own:
// a device of this person's anew where they are in the workspace, else a workspace of their own that syncs with no one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { FIRST, startHub, type RunningHub } from './kuraa-host.js';
import { createPerson, severalPeople } from '../src/peers/person.js';
import type { PeopleOnHub } from '../src/deviceHub.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const GRACE = '0123456789abcdef';
let testnet: Testnet;
const dirs: string[] = [];
const running: RunningHub[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
  severalPeople();
});

afterAll(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  await testnet.destroy();
  severalPeople(false);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-copied-'));
  dirs.push(d);
  return d;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

const open = (h: RunningHub, path: string, as?: string) => call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path, ...(as ? { as } : {}) }) });

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const setting = (dir: string, key: string): string | null => {
  try {
    return execFileSync('git', ['config', '--get', key], { cwd: dir, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
};
/** The folder's git folder, as git says: beside it where its history is kept there (0700). */
const gitDirOf = (dir: string): string => execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: dir, encoding: 'utf8' }).trim();
const deviceKey = (dir: string): string | null => {
  const f = join(gitDirOf(dir), 'kuraa', 'device.json');
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { publicKey: string }).publicKey : null;
};

type Peers = { node: { myKey: string }; setRole(person: string, role: string): Promise<void>; status(): Promise<{ devices: { key: string; online: boolean }[] }> };
const peersOf = (h: RunningHub, id: string) => (h.hub as unknown as { hosts: Map<string, { host: { peers: Peers } }> }).hosts.get(id)!.host.peers;

describe('a copied folder opened (0696)', () => {
  it('is never opened as the device it came from: a device of yours anew, or a workspace of your own', async () => {
    const base = temp();
    const adaFile = join(base, 'kuraa', 'person.json');
    const graceFile = join(base, 'kuraa', 'people', GRACE, 'person.json');
    await createPerson('Ada', adaFile);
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

    // Ada's workspace, syncing, with something in it.
    const made = (await (await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Shared' }) })).json()) as { workspace: { id: string; path: string } };
    const id = made.workspace.id;
    const adaDir = made.workspace.path;
    await call(a, `/w/${id}/api/files`, { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n' }) });
    expect((await call(a, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 24 }) })).status).toBeLessThan(300);
    await until(() => deviceKey(adaDir) !== null && setting(adaDir, 'kuraa.secret') !== null, 15_000, 'Ada’s workspace syncing');
    const adaDevice = peersOf(a, id).node.myKey;
    expect(deviceKey(adaDir)).toBe(adaDevice);
    const copy = (name: string) => {
      const to = join(temp(), name);
      // A copy with its history in it, as a workspace's folder was before 0700 kept it beside (and as one with its own
      // .git is): what the guard is for.
      cpSync(adaDir, to, { recursive: true, filter: (from) => from !== join(adaDir, '.git') });
      cpSync(gitDirOf(adaDir), join(to, '.git'), { recursive: true });
      execFileSync('git', ['config', '--unset', 'kuraa.folder'], { cwd: to });
      rmSync(join(to, '.git', 'kuraa', 'host.lock'), { force: true });
      return to;
    };

    // Ada's own folder opened again: as it is, no question.
    expect((await open(a, adaDir)).status).toBe(201);

    // A duplicate of it, on the hub that holds it: the same workspace twice. Not opened as it is; as a workspace of her own.
    const dup = copy('Shared copy');
    const asked = await open(a, dup);
    expect(asked.status).toBe(409);
    expect(((await asked.json()) as { copied: unknown }).copied).toMatchObject({ kind: 'listed', name: 'Shared', listedId: id, path: dup });
    expect((await open(a, dup, 'device')).status).toBe(409);
    const own = await open(a, dup, 'own');
    expect(own.status).toBe(201);
    expect(setting(dup, 'kuraa.workspace')).toBeNull();
    expect(setting(dup, 'kuraa.secret')).toBeNull();
    expect(deviceKey(dup)).not.toBe(adaDevice);
    expect(readFileSync(join(dup, 'plan.md'), 'utf8')).toBe('# Plan\n');

    // Sent to Grace, who is not in it: hers, never Ada's device, and not a device of the workspace either.
    const sent = copy('From Ada');
    const theirs = await open(g, sent);
    expect(theirs.status).toBe(409);
    expect(((await theirs.json()) as { copied: unknown }).copied).toMatchObject({ kind: 'theirs', name: 'Shared', whose: 'Ada' });
    expect((await open(g, sent, 'device')).status).toBe(409);
    expect(deviceKey(sent)).toBe(adaDevice);
    expect((await open(g, sent, 'own')).status).toBe(201);
    expect(setting(sent, 'kuraa.workspace')).toBeNull();
    expect(execFileSync('git', ['remote', '-v'], { cwd: sent, encoding: 'utf8' })).not.toMatch(/kuraa:\/\//);
    expect(deviceKey(sent)).not.toBe(adaDevice);

    // Given a place, a copy Grace opens is hers as a device of hers anew: Ada's device goes on as it was, and the two meet.
    await peersOf(a, id).setRole(grace.id, 'member');
    const placed = copy('Shared at Grace’s');
    const yours = await open(g, placed);
    expect(yours.status).toBe(409);
    expect(((await yours.json()) as { copied: unknown }).copied).toMatchObject({ kind: 'yours', name: 'Shared' });
    const opened = await open(g, placed, 'device');
    expect(opened.status).toBe(201);
    const gid = ((await opened.json()) as { workspace: { id: string } }).workspace.id;
    expect(setting(placed, 'kuraa.workspace')).toBe(setting(adaDir, 'kuraa.workspace'));
    const graceDevice = peersOf(g, gid).node.myKey;
    expect(graceDevice).not.toBe(adaDevice);
    expect(deviceKey(placed)).toBe(graceDevice);
    // Each sees the other's work, as two people's devices would.
    writeFileSync(join(placed, 'grace.md'), '# From Grace\n');
    await until(() => existsSync(join(adaDir, 'grace.md')), 40_000, 'Grace’s file at Ada’s');
    expect((await peersOf(a, id).status()).devices.some((d) => d.key === graceDevice)).toBe(true);
  }, 120_000);
});
