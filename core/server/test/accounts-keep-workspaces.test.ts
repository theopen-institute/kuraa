// The workspaces of a server's accounts' people (0697): where it keeps them, someone whose identity it keeps hands it a
// workspace they own, as its owner or an admin would, with no role there; a link someone else granted is refused, as is
// anything from them where it keeps no workspaces of its accounts', and from anyone with no account here. The app is
// told where to hand them (`offered.keeps`).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, startHost, type CheckedIdentity, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts } from '../src/accounts.js';
import { Paired } from '../src/paired.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-keeps-${name}-`));
  dirs.push(d);
  return d;
};

const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };

/** A workspace of `person`'s, syncing, on a computer of theirs with `signing` its device's key. */
async function workspaceOf(person: Person, signing = crypto.keyPair()): Promise<RunningHost> {
  const dir = tmp(person.name.toLowerCase());
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', `user.name=${person.name}`, '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Initial');
  const h = await startHost({ dir, invites: {}, managePerson: true, timings, peers: { bootstrap: testnet.bootstrap as never, signing, person } });
  running.push(h);
  await h.host.peersForInvites();
  return h;
}

const asked = (p: Person): CheckedIdentity => ({ id: p.id, name: p.name, events: p.events, key: p.publicKey.toString('hex') });

/**
 * Accounts kept for `people` (their identities' keys held here, as a server keeps them), with the devices it vouched
 * for (`devices`: their signing keys, as a sign-in keeps them), and a server answering.
 */
async function serverKeeping(people: Person[], o: { keeps: boolean; devices?: string[] }) {
  const data = tmp('server');
  const file = join(data, 'accounts.json');
  const accounts = Object.fromEntries(people.map((p) => [`${p.name.toLowerCase()}@example.org`, {
    email: `${p.name.toLowerCase()}@example.org`, person: p.id, name: p.name, events: p.events, key: p.secretKey!.toString('hex'), devices: (o.devices ?? []).map((key) => ({ key, name: 'Laptop', added: 1 })), made: 1, changed: 1,
  }]));
  writeFileSync(file, JSON.stringify({ accounts }));
  const at = crypto.keyPair().publicKey.toString('hex');
  const a = new Accounts({ file, mail: async () => undefined, serverKey: 'k'.repeat(64), name: 'Ours', origin: 'https://ours.example.org', ...(o.keeps ? { keepsAt: at } : {}) });
  const joined: string[] = [];
  const paired = new Paired({ data, signing: crypto.keyPair(), name: 'Ours', join: async (link) => void joined.push(link), accounts: () => a });
  await paired.people.start();
  running.push({ close: () => paired.people.close() });
  return { a, paired, joined, at };
}

describe('a server keeping its accounts’ workspaces (0697)', () => {
  it('takes a workspace its account’s person owns, by their link for a server; refuses one someone else granted', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob-id'), 'person.json'));
    // Her laptop, signed in by her account: the server vouched for its key. A link is granted by the device's key.
    const laptop = crypto.keyPair();
    const { a, paired, joined, at } = await serverKeeping([ada], { keeps: true, devices: [laptop.publicKey.toString('hex')] });
    expect(a.offered).toMatchObject({ keeps: { at } });

    const adas = await workspaceOf(ada, laptop);
    const link = await adas.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await paired.answer({ t: 'add', link, by: 'Laptop' }, asked(ada))).toEqual({ t: 'joining', name: 'Ours' });
    expect(joined).toEqual([link]);

    // A member's link, not a server's: refused.
    const member = await adas.host.peers!.inviteLink({ hours: 24, once: true });
    expect(await paired.answer({ t: 'add', link: member, by: 'Laptop' }, asked(ada))).toEqual({ t: 'refused', message: expect.stringMatching(/link for a server/) });
    // Her workspace on a computer the server never vouched for: not taken as hers.
    const elsewhere = await workspaceOf(ada);
    const unknown = await elsewhere.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await paired.answer({ t: 'add', link: unknown, by: 'Desk' }, asked(ada))).toEqual({ t: 'refused', message: expect.stringMatching(/made by someone else/) });
    // Bob's workspace, its link handed on by Ada: not hers, refused.
    const bobs = await workspaceOf(bob);
    const his = await bobs.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await paired.answer({ t: 'add', link: his, by: 'Laptop' }, asked(ada))).toEqual({ t: 'refused', message: expect.stringMatching(/made by someone else/) });
    // Bob, with no account here and no role: refused, as before.
    expect(await paired.answer({ t: 'add', link: his, by: 'Desk' }, asked(bob))).toEqual({ t: 'refused', code: 'no-role', message: expect.stringMatching(/not this server’s owner/) });
    expect(joined).toHaveLength(1);
  }, 120_000);

  it('where it keeps no workspaces of its accounts’, none is taken; whose keys count as the account’s person’s', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const laptop = crypto.keyPair();
    const off = await serverKeeping([ada], { keeps: false, devices: [laptop.publicKey.toString('hex')] });
    expect(off.a.offered.keeps).toBeUndefined();
    const adas = await workspaceOf(ada, laptop);
    const link = await adas.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await off.paired.answer({ t: 'add', link, by: 'Laptop' }, asked(ada))).toEqual({ t: 'refused', code: 'no-role', message: expect.stringMatching(/not this server’s owner/) });
    expect(off.joined).toEqual([]);

    // keyOf: the identity's key, and a device's the server vouched for (as a sign-in keeps it); no one else's.
    const on = await serverKeeping([ada], { keeps: true, devices: [laptop.publicKey.toString('hex')] });
    expect(await on.a.keyOf(ada.id, ada.publicKey.toString('hex'))).toBe(true);
    expect(await on.a.keyOf(ada.id, laptop.publicKey.toString('hex'))).toBe(true);
    expect(await on.a.keyOf(ada.id, crypto.keyPair().publicKey.toString('hex'))).toBe(false);
    expect(await on.a.holds(ada.id)).toBe(true);
    expect(await on.a.holds('0'.repeat(64))).toBe(false);
  }, 120_000);
});
