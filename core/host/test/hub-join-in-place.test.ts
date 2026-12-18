// A device in a workspace already, given an invite link for it (docs/decisions/0883-a-device-in-already-let-in-by-a-link.md):
// its copy is let in by the link where it is, not a second copy made, and its join by the link counts, a device that
// may let someone in by it having said so in the policy first. Every link for someone who may change is one into the
// changers' group (0729), so this is how someone who only reads comes to change the workspace by a link.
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
  const h = await startHub({ root: temp('kuraa-in-place-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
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
const link = async (h: RunningHub, id: string, changes: boolean) =>
  ((await (await call(h, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once: true, changes }) })).json()) as { link: string }).link;
const join_ = (h: RunningHub, invitation: string) =>
  call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation }) });
const listed = async (h: RunningHub) => ((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: Listed[] }).workspaces;
const policyOf = async (h: RunningHub, id: string) => (await h.hub.hostOf(id)!.host.peers!.node.policy()).policy;

describe('a device in already, let in by a link (0883)', () => {
  it('its copy goes on in place, and its join by the link counts: someone who only read may change', async () => {
    const people = temp('kuraa-in-place-people-');
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const a = await hub(ada);
    const b = await hub(bo);
    expect((await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Field' }) })).status).toBe(201);
    // Bo, let in to read only: in the workspace, not among those who may change it.
    const joined = await join_(b, await link(a, 'field', false));
    expect(joined.status).toBe(201);
    const first = ((await joined.json()) as { workspace: Listed }).workspace;
    await until(async () => (await policyOf(a, 'field')).role(bo.id) === 'member', 20_000, 'Bo in, on Ada’s');
    expect((await policyOf(a, 'field')).role(bo.id, 'can-change')).toBeNull();

    // A link for someone who may change, used on Bo's device, in the workspace already: his copy is let in by it where
    // it is (no second copy), and his join counts, Ada's device having let him in by the link in the policy.
    const again = await join_(b, await link(a, 'field', true));
    expect(again.status).toBe(201);
    expect(((await again.json()) as { workspace: Listed }).workspace.id).toBe(first.id);
    expect((await listed(b)).map((w) => w.id)).toEqual([first.id]);
    await until(async () => (await policyOf(a, 'field')).role(bo.id, 'can-change') === 'member', 20_000, 'Bo among those who may change, on Ada’s');
    await until(async () => (await policyOf(b, first.id)).role(bo.id, 'can-change') === 'member', 20_000, 'Bo among those who may change, on his own');
    // Nothing refused: the join fell after the admit.
    expect((await policyOf(a, 'field')).clashes).toEqual([]);
    // Syncing on, in, as before.
    await until(async () => (await b.hub.hostOf(first.id)!.host.peers?.status())?.removed === false, 20_000, 'Bo’s copy syncing');
  }, 180_000);
});
