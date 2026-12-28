// A workspace forked beside itself (1070): the copy a workspace of its own, nobody gone from the one forked, its owner's
// too; and each told of the other by whoever is in both.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import type { ForksShown } from '@kuraa-writer/core-routes';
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

async function hub(name: string): Promise<{ h: RunningHub; person: Person }> {
  const person = await createPerson(name, join(temp('kuraa-hub-forks-person-'), 'person.json'));
  const h = await startHub({ root: temp('kuraa-hub-forks-'), hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never, lan: false, person, signing: crypto.keyPair() } });
  running.push(h);
  return { h, person };
}

async function call<T>(h: RunningHub, path: string, body?: object, status = body ? 201 : 200): Promise<T> {
  const res = await fetch(h.url + path, { ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
  expect(res.status, await res.clone().text()).toBe(status);
  return (await res.json()) as T;
}

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

type Made = { workspace: { id: string; name: string; path: string } };
const peersOf = (h: RunningHub, id: string) => h.hub.hostOf(id)!.host.peers!;
const policyOf = async (h: RunningHub, id: string) => (await peersOf(h, id).node.policy()).policy;
const idOf = async (h: RunningHub, id: string) => (await peersOf(h, id).node.identity.workspace())!.id;
const forksOf = (h: RunningHub, id: string) => call<ForksShown>(h, `/hub/api/workspaces/${id}/forks`);
const joinIn = async (from: RunningHub, id: string, to: RunningHub) => {
  const { link } = await call<{ link: string }>(from, `/w/${id}/api/peers/links`, { hours: 1, once: true });
  return (await call<Made>(to, '/hub/api/workspaces', { kind: 'join', invitation: link })).workspace;
};

describe.each([['unsealed', false], ['sealed', true]] as const)('a workspace forked beside itself (1070), %s', (_, sealed) => {
  it('by its owner: they are in both, and so is what was in it; the others are told, and join it beside', async () => {
    const [a, b] = [await hub('Ada'), await hub('Bo')];
    const { workspace: field } = await call<Made>(a.h, '/hub/api/workspaces', { kind: 'new', name: 'Field', ...(sealed ? { sealed } : {}) });
    const bos = await joinIn(a.h, field.id, b.h);
    writeFileSync(join(field.path, 'note.md'), 'Before the fork.\n');
    await until(() => {
      try {
        return readFileSync(join(bos.path, 'note.md'), 'utf8') === 'Before the fork.\n';
      } catch {
        return false;
      }
    }, 30_000, 'the note at Bo’s');
    const first = await idOf(a.h, field.id);

    const { workspace: fork } = await call<Made>(a.h, `/hub/api/workspaces/${field.id}/fork`, {});
    expect(fork.name).toBe('Field copy');
    expect(fork.path).not.toBe(field.path);
    expect(readFileSync(join(fork.path, 'note.md'), 'utf8')).toBe('Before the fork.\n');
    const second = await idOf(a.h, fork.id);
    expect(second).not.toBe(first);
    // The one forked is as it was, its owner in it.
    expect(await idOf(a.h, field.id)).toBe(first);
    const was = await policyOf(a.h, field.id);
    expect([was.owner, was.role(a.person.id), was.role(b.person.id), was.sealed]).toEqual([a.person.id, 'admin', 'member', sealed]);
    const now = await policyOf(a.h, fork.id);
    expect([now.owner, now.role(b.person.id), now.sealed, now.origin]).toEqual([a.person.id, null, sealed, first]);

    // Told of each other by Ada's device, and Bo by Ada: which exists, whose, and which are on each device.
    const shown = { id: second, from: first, by: { id: a.person.id, name: 'Ada' }, at: expect.any(Number) as number };
    await until(async () => (await forksOf(a.h, field.id)).forks.length === 1, 20_000, 'the first told of its fork');
    for (const id of [field.id, fork.id]) expect(await forksOf(a.h, id)).toEqual({ workspace: await idOf(a.h, id), origin: { id: first, here: { id: field.id, name: 'Field', people: [{ id: a.person.id, name: 'Ada' }, { id: b.person.id, name: 'Bo' }] } }, forks: [{ ...shown, here: { id: fork.id, name: 'Field copy', people: [{ id: a.person.id, name: 'Ada' }] } }] });
    await until(async () => (await forksOf(b.h, bos.id)).forks.length === 1, 30_000, 'Bo told of the fork');
    expect(await forksOf(b.h, bos.id)).toEqual({ workspace: first, origin: { id: first, here: { id: bos.id, name: 'Field', people: [{ id: a.person.id, name: 'Ada' }, { id: b.person.id, name: 'Bo' }] } }, forks: [{ ...shown, here: null }] });
    // No claim of ownership was made of it, for anyone to be asked about.
    expect((await peersOf(b.h, bos.id).people()).claims).toBeUndefined();

    // Work in the one is not the other's.
    writeFileSync(join(fork.path, 'apart.md'), 'In the fork.\n');
    await until(() => a.h.hub.hostOf(fork.id)!.host.git.log({ from: ['HEAD'], paths: ['apart.md'], max: 1 }).then((l) => l.length === 1, () => false), 20_000, 'the fork’s own work committed');
    expect(() => readFileSync(join(field.path, 'apart.md'))).toThrow();

    // Bo, asked in, has both.
    const bosFork = await joinIn(a.h, fork.id, b.h);
    expect(bosFork.path).not.toBe(bos.path);
    await until(() => {
      try {
        return readFileSync(join(bosFork.path, 'apart.md'), 'utf8') === 'In the fork.\n' && readFileSync(join(bosFork.path, 'note.md'), 'utf8') === 'Before the fork.\n';
      } catch {
        return false;
      }
    }, 30_000, 'the fork’s files at Bo’s');
    expect((await forksOf(b.h, bos.id)).forks[0]!.here?.id).toBe(bosFork.id);
    expect((await policyOf(b.h, bos.id)).role(b.person.id)).toBe('member');
  }, 180_000);
});
