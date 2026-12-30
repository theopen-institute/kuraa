// Joining a workspace again from its own People (docs/decisions/0730-join-again-from-people.md): a copy removed from
// it, joined again by a new link with `replaces`, is taken off the list once the new copy is in; its folder stays.
// Only a link for that workspace is taken.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, type Person } from '../src/peers/person.js';
import type { ServerDeviceHubOptions } from '../src/hub-types.js';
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

async function hub(person: Person, keys: Pick<ServerDeviceHubOptions, 'deviceKeyFor' | 'forgetDeviceKey'> = {}): Promise<RunningHub> {
  const h = await startHub({ ...keys, root: temp('kuraa-rejoin-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } } as Parameters<typeof startHub>[0]);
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

describe('joining a workspace again from its People (0730)', () => {
  it('replaces a removed copy on the list, its folder kept; a link for another workspace refused', async () => {
    const people = temp('kuraa-rejoin-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const joined = await join_(b, await link(a, 'field'));
    expect(joined.status).toBe(201);
    const first = ((await joined.json()) as { workspace: Listed }).workspace;

    // Bo taken out by Ada: his copy is out, and says so.
    await a.hub.hostOf('field')!.host.peers!.removePerson(bo.id);
    await until(async () => !!(await b.hub.hostOf(first.id)!.host.peers?.status())?.removed, 20_000, 'Bo’s copy removed');

    // A link for another workspace: refused, naming the one it should be for; nothing joined.
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Other' }) })).status).toBe(201);
    const wrong = await join_(b, await link(a, 'other'), first.id);
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: string }).error).toContain('for another workspace. Ask for a link to Field');
    expect((await listed(b)).map((w) => w.id)).toEqual([first.id]);

    // A new link for it (one for him alone: 0702, M13): the copy joined takes the removed one's place; its folder stays.
    const again = await join_(b, await link(a, 'field'), first.id);
    expect(again.status).toBe(201);
    const second = ((await again.json()) as { workspace: Listed }).workspace;
    expect(second.id).not.toBe(first.id);
    expect((await listed(b)).map((w) => w.id)).toEqual([second.id]);
    expect(existsSync(first.path)).toBe(true);
    // In again: syncing, not out.
    await until(async () => (await b.hub.hostOf(second.id)!.host.peers?.status())?.removed === false, 20_000, 'Bo’s new copy in');
    expect((await a.hub.hostOf('field')!.host.peers!.people()).people.some((p) => p.id === bo.id)).toBe(true);
  }, 180_000);

  it('a removed copy joined again by a link for it founded again: into a new folder, not going on in place under its refused key', async () => {
    const people = temp('kuraa-rejoin-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo);
    const c = await hub(cy);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const bJoined = await join_(b, await link(a, 'field'));
    expect(bJoined.status).toBe(201);
    const bos = ((await bJoined.json()) as { workspace: Listed }).workspace;
    const cJoined = await join_(c, await link(a, 'field'));
    expect(cJoined.status).toBe(201);
    const first = ((await cJoined.json()) as { workspace: Listed }).workspace;

    // Cy taken out by Ada, as Bo's copy sees too; then Bo claims ownership (0688, 0753).
    await a.hub.hostOf('field')!.host.peers!.removePerson(cy.id);
    await until(async () => !!(await c.hub.hostOf(first.id)!.host.peers?.status())?.removed, 20_000, 'Cy’s copy removed');
    await until(async () => (await b.hub.hostOf(bos.id)!.host.peers!.node.policy()).policy.role(cy.id) === null, 20_000, 'Bo sees Cy out');
    await b.hub.hostOf(bos.id)!.host.fork();

    // Bo's link for it founded again, from Cy's People: not asked to go on in place (its device key refused there), but
    // joined into a new folder, which takes the removed copy's place on the list.
    const again = await join_(c, await link(b, bos.id), first.id);
    expect(again.status, await again.clone().text()).toBe(201);
    const second = ((await again.json()) as { workspace: Listed }).workspace;
    expect(second.id).not.toBe(first.id);
    expect((await listed(c)).map((w) => w.id)).toEqual([second.id]);
    expect(existsSync(first.path)).toBe(true);
    await until(async () => (await c.hub.hostOf(second.id)!.host.peers?.status())?.removed === false, 20_000, 'Cy’s new copy in');
  }, 180_000);

  it('given its key for each workspace, as a server device is: taken out, it lets go of that key and joins as a new device', async () => {
    const people = temp('kuraa-rejoin-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const kept = new Map<string, ReturnType<typeof crypto.keyPair>>();
    const keys = {
      deviceKeyFor: async (w: string) => kept.get(w) ?? kept.set(w, crypto.keyPair()).get(w)!,
      forgetDeviceKey: async (w: string) => void kept.delete(w),
    };
    const a = await hub(ada);
    const b = await hub(bo, keys);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    const joined = await join_(b, await link(a, 'field'));
    expect(joined.status, await joined.clone().text()).toBe(201);
    const first = ((await joined.json()) as { workspace: Listed }).workspace;
    const before = [...kept.values()][0]!.publicKey;
    await a.hub.hostOf('field')!.host.peers!.removePerson(bo.id);
    await until(async () => !!(await b.hub.hostOf(first.id)!.host.peers?.status())?.removed, 20_000, 'Bo’s copy removed');

    const again = await join_(b, await link(a, 'field'), first.id);
    expect(again.status, await again.clone().text()).toBe(201);
    const second = ((await again.json()) as { workspace: Listed }).workspace;
    expect([...kept.values()][0]!.publicKey.equals(before)).toBe(false);
    await until(async () => (await b.hub.hostOf(second.id)!.host.peers?.status())?.removed === false, 20_000, 'Bo’s new copy in');
  }, 180_000);
});
