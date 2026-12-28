// A link for a fork of a workspace held here (docs/decisions: a fork is a workspace of its own): the hub asks whether the
// copy here joins it, and once told to, moves that copy over: the same folder on the list, in the fork.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHub, type RunningHub } from './kuraa-host.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 };

let testnet: Testnet;
const dirs: string[] = [];
const running: RunningHub[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of running.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function hub(person: Person): Promise<RunningHub> {
  const h = await startHub({ root: temp('kuraa-hub-fork-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
  running.push(h);
  return h;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

type Listed = { id: string; name: string; path: string };
const link = async (h: RunningHub, id: string) =>
  ((await (await call(h, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once: true }) })).json()) as { link: string }).link;
const join_ = (h: RunningHub, invitation: string, replaces?: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, ...(replaces ? { replaces } : {}) }) });
const listed = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: Listed[] }).workspaces;

const joinOn = (h: RunningHub, invitation: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation, goOn: true }) });
const idOf = async (h: RunningHub, id: string) => (await h.hub.hostOf(id)!.host.peers!.node.identity.workspace())!.id;

describe('a link for a fork of a workspace held here', () => {
  it('asks first, nothing moved; told to go on, the copy here joins the fork in its folder', async () => {
    const people = temp('kuraa-hub-fork-people-');
    const [ada, bo, cy] = await Promise.all(['Ada', 'Bo', 'Cy'].map((n) => createPerson(n, join(people, n, 'person.json')))) as [Person, Person, Person];
    const a = await hub(ada);
    const b = await hub(bo);
    const c = await hub(cy);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const joined = async (h: RunningHub) => {
      const res = await join_(h, await link(a, 'field'));
      expect(res.status, await res.clone().text()).toBe(201);
      return ((await res.json()) as { workspace: Listed }).workspace;
    };
    const bos = await joined(b);
    const cys = await joined(c);
    await until(async () => (await b.hub.hostOf(bos.id)!.host.peers!.node.policy()).policy.role(cy.id) === 'member', 20_000, 'Bo sees Cy in');
    const was = await idOf(c, cys.id);
    await b.hub.hostOf(bos.id)!.host.fork();
    const fork = await idOf(b, bos.id);
    expect(fork).not.toBe(was);

    const invitation = await link(b, bos.id);
    const asked = await join_(c, invitation);
    expect(asked.status).toBe(409);
    expect(((await asked.json()) as { error: string }).error).toContain('claim of ownership of Field');
    expect(await idOf(c, cys.id)).toBe(was);

    const moved = await joinOn(c, invitation);
    expect(moved.status, await moved.clone().text()).toBe(201);
    expect((await listed(c)).map((w) => [w.id, w.path])).toEqual([[cys.id, cys.path]]);
    expect(await idOf(c, cys.id)).toBe(fork);
    await until(async () => (await b.hub.hostOf(bos.id)!.host.peers!.node.policy()).policy.role(cy.id) === 'member', 20_000, 'Cy in the fork');
    await until(async () => (await a.hub.hostOf('field')!.host.peers!.node.policy()).policy.role(cy.id) === null, 20_000, 'Ada told that Cy left');
  }, 180_000);
});
