// A person's devices said in every workspace a device of theirs holds (docs/decisions/1041-a-persons-key-and-three-acts.md,
// step 4): a device with no copy of a workspace is in it by its person's statement, carried there by another of their
// devices from a workspace both hold.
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
  const h = await startHub({ root: temp('kuraa-carried-'), deviceKeyFile: join(temp('kuraa-carried-device-'), 'device-key.json'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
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

const node = (h: RunningHub, id: string) => h.hub.hostOf(id)!.host.peers!.node;

describe('a person’s devices, said in every workspace a device of theirs holds (1041)', () => {
  it('a device with no copy of a workspace is in it, carried from one both hold', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-carried-people-'), 'ada', 'person.json'));
    const first = await hub(ada);
    const second = await hub(ada);
    for (const name of ['One', 'Two']) expect((await call(first, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) })).status).toBe(201);
    const linkFor = async (id: string) => ((await (await call(first, `/w/${id}/api/peers/links`, { method: 'POST', body: JSON.stringify({ hours: 1, once: true, changes: true }) })).json()) as { link: string }).link;
    // Both shared between devices (a link made); the second device is given the first's alone.
    await linkFor('two');
    const link = await linkFor('one');
    const joined = await call(second, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link }) });
    expect(joined.status).toBe(201);
    const id = ((await joined.json()) as { workspace: { id: string } }).workspace.id;
    const key = node(second, id).myKey;
    await until(async () => (await node(first, 'one').identity.devices()).in.has(key), 30_000, 'the second device in the workspace it joined');
    // The other workspace, which the second device never had: in it by Ada's statement, as the first device carried it.
    await until(async () => (await node(first, 'two').identity.devices()).in.has(key), 30_000, 'the second device in the workspace it has no copy of');
    expect(await node(first, 'two').identity.signingKeyOf(key)).toBe(await node(first, 'one').identity.signingKeyOf(key));
  }, 180_000);
});
