// Several people's hubs in one process (docs/decisions/0479-several-people-signed-in-at-once.md, step 1): each hub is
// given whose it is (HubOptions.personFile), and nothing of one person's is read from a default, which would be the
// first person's. Two people on one device, side by side: their identities, signing keys, settings keys and
// credentials each their own, their identities' keys in the key store by their folders, a workspace synced between
// them as between two devices.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import type { KeyStoreService, Platform } from '@kuraa-writer/platform-kit';
import { FIRST, startHub, type RunningHub } from './kuraa-host.js';
import { createPerson, identityUnderApp, personFile, severalPeople, signingFile, signingKey } from '../src/peers/person.js';
import { useKeyStore } from '../src/credentials.js';
import { plainAt } from '../src/credentialed.js';
import { boxKeys, ensureSealKey, sealKeyFile } from '../src/sealing.js';
import type { PeopleOnHub } from '../src/deviceHub.js';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';

/** Whether `secret` (hex, as the store keeps it) is the secret half of `key`: the host holds no secret of a key the signer holds (0743). */
const secretOf = (key: { publicKey: Buffer }, secret: unknown): boolean => {
  if (typeof secret !== 'string') return false;
  const k = Buffer.from(secret, 'hex');
  if (k.length === 64) return crypto.keyPair(k.subarray(0, 32)).publicKey.equals(key.publicKey);
  const pub = Buffer.alloc(32);
  sodium.crypto_scalarmult_base(pub, k);
  return pub.equals(key.publicKey);
};

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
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
  identityUnderApp(false);
  useKeyStore(null);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(): string {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-people-at-once-'));
  dirs.push(d);
  return d;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

interface Shown {
  signing: string;
  identity: { name: string; id: string; keyHere: string | null } | null;
}

describe('several people’s hubs in one process (0479)', () => {
  it('keeps each hub to its own person, and syncs a workspace between them as between two devices', async () => {
    const base = temp();
    const root = join(base, 'kuraa');
    const adaFile = join(root, 'person.json');
    const graceFile = join(root, 'people', GRACE, 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const grace = await createPerson('Grace', graceFile);
    // No default person from now on: each hub is given its own.
    expect(() => personFile()).toThrow(/several people/);

    // The device's key store, one for everyone on it.
    const kept = new Map<string, string>();
    const keyStore: KeyStoreService = { get: async (n) => kept.get(n) ?? null, set: async (n, v) => void kept.set(n, v), remove: async (n) => void kept.delete(n) };
    const services: { [name: string]: unknown } = { keyStore };
    const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services), serves: () => false } as unknown as Platform;
    const on = (folder: string): PeopleOnHub => ({ folder, list: async () => [], switchTo: async () => undefined, forget: async () => null });
    const start = async (file: string, folder: string) => {
      const h = await startHub({
        root: join(base, `workspaces ${folder || 'first'}`), registry: join(base, 'data', folder || 'first', 'workspaces.json'), token: 'tok', platform,
        hosts: { timings: FAST }, peers: { bootstrap: testnet.bootstrap as never }, personFile: file, people: on(folder),
      });
      running.push(h);
      return h;
    };
    const a = await start(adaFile, FIRST);
    const g = await start(graceFile, GRACE);
    // Under an app, as the desktop's and the phone's are (the tests' KURAA_PERSON says development otherwise).
    identityUnderApp(true, false);

    // Each hub says it is its own person, signing with its own key, kept beside their identity.
    const shown = async (h: RunningHub) => ((await (await call(h, '/api/person')).json()) as { person: Shown }).person;
    const [sa, sg] = [await shown(a), await shown(g)];
    expect(sa.identity).toMatchObject({ name: 'Ada', id: ada.id });
    expect(sg.identity).toMatchObject({ name: 'Grace', id: grace.id });
    expect(sa.signing).toBe((await signingKey(signingFile(adaFile))).publicKey.toString('hex'));
    expect(sg.signing).toBe((await signingKey(signingFile(graceFile))).publicKey.toString('hex'));
    expect(sa.signing).not.toBe(sg.signing);

    // Their identities' keys moved into the key store as they were read, each named by its person's folder (0402, 0454),
    // and out of their files.
    expect(sa.identity?.keyHere).toBe('store');
    expect(sg.identity?.keyHere).toBe('store');
    expect(kept.has(`identity/${ada.publicKey.toString('hex')}`)).toBe(true);
    expect(kept.has(`people/${GRACE}/identity/${grace.publicKey.toString('hex')}`)).toBe(true);
    for (const f of [adaFile, graceFile]) expect(JSON.parse(readFileSync(f, 'utf8'))).not.toHaveProperty('secretKey');

    // Their settings keys and box keys their own, beside each identity, made for both at once.
    const [ka, kg] = await Promise.all([ensureSealKey(adaFile), ensureSealKey(graceFile)]);
    expect(ka.equals(kg)).toBe(false);
    expect(dirname(sealKeyFile(graceFile))).toBe(dirname(graceFile));
    const [ba, bg] = await Promise.all([boxKeys(adaFile), boxKeys(graceFile)]);
    expect(ba.publicKey.equals(bg.publicKey)).toBe(false);
    // Each device key of theirs in the key store by their folder too (0576), none in their files.
    expect(secretOf(await signingKey(signingFile(adaFile)), kept.get(`signing/${sa.signing}`))).toBe(true);
    expect(secretOf(await signingKey(signingFile(graceFile)), kept.get(`people/${GRACE}/signing/${sg.signing}`))).toBe(true);
    expect(secretOf(ba, kept.get(`box/${ba.publicKey.toString('hex')}`))).toBe(true);
    expect(secretOf(bg, kept.get(`people/${GRACE}/box/${bg.publicKey.toString('hex')}`))).toBe(true);
    expect(JSON.parse(kept.get('settings-key')!).current).toBe(ka.toString('hex'));
    expect(JSON.parse(kept.get(`people/${GRACE}/settings-key`)!).current).toBe(kg.toString('hex'));
    for (const f of [signingFile(adaFile), signingFile(graceFile), sealKeyFile(adaFile), sealKeyFile(graceFile)]) expect(readFileSync(f, 'utf8')).not.toMatch(/secretKey|current/);

    // A credential of each, in the key store by their folder.
    await plainAt(adaFile, 'online').keep('example.org', { credential: 'ada-token', account: { name: 'ada' } });
    await plainAt(graceFile, 'online').keep('example.org', { credential: 'grace-token', account: { name: 'grace' } });
    expect(kept.get('online/example.org')).toBe('ada-token');
    expect(kept.get(`people/${GRACE}/online/example.org`)).toBe('grace-token');

    // Ada shares a workspace; Grace joins it on her hub; each sees the other's work, as two people's devices would.
    const made = (await (await call(a, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Shared' }) })).json()) as { workspace: { id: string } };
    await call(a, '/w/shared/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n' }) });
    const { link } = (await (await call(a, '/w/shared/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 24 }) })).json()) as { link: string };
    const joined = await call(g, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link, name: 'Shared' }) });
    expect(joined.status).toBe(201);
    const there = ((await joined.json()) as { workspace: { id: string; path: string } }).workspace;
    expect(readFileSync(join(there.path, 'plan.md'), 'utf8')).toBe('# Plan\n');
    // Joined, its git folder is kept beside the folder (0700): the folder holds a pointer to it.
    expect(lstatSync(join(there.path, '.git')).isFile()).toBe(true);
    writeFileSync(join(there.path, 'grace.md'), '# From Grace\n');
    const adaCopy = join(base, 'workspaces first', 'shared');
    await until(() => existsSync(join(adaCopy, 'grace.md')), 30_000, 'Grace’s file at Ada’s');

    // The workspace knows them as two people, each by their own identity and their own key.
    type Node = { identity: { people(): Promise<{ key: string; keys: string[] }[]> } };
    const nodeOf = (h: RunningHub, id: string) => (h.hub as unknown as { hosts: Map<string, { host: { peers: { node: Node } } }> }).hosts.get(id)!.host.peers.node;
    await until(async () => (await nodeOf(a, made.workspace.id).identity.people()).length === 2, 15_000, 'Grace among the workspace’s people at Ada’s');
    const members = await nodeOf(a, made.workspace.id).identity.people();
    expect(members.find((p) => p.key === ada.id)?.keys).toContain(sa.signing);
    expect(members.find((p) => p.key === grace.id)?.keys).toContain(sg.signing);
    expect(members.find((p) => p.key === ada.id)?.keys).not.toContain(sg.signing);
  }, 90_000);
});
