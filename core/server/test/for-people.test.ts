// What a server sets for the people whose identities it keeps (0699): components and limits, set by its owner alone and
// shown to its admins; a person's question held for the workspaces given them answered as it changes; a workspace a
// person hands it refused past the limits, and remembered as theirs within them.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, startHost, type CheckedIdentity, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts } from '../src/accounts.js';
import { ForPeople, ForPeopleRefused } from '../src/forPeople.js';
import { GivenWorkspaces } from '../src/given.js';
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
  const d = mkdtempSync(join(tmpdir(), `kuraa-for-people-${name}-`));
  dirs.push(d);
  return d;
};

const ADA = { id: 'a'.repeat(64), name: 'Ada' };

describe('what a server sets for its people (0699)', () => {
  it('components and limits, checked and kept whole; a person’s held question answered as they change', async () => {
    const data = tmp('server');
    const given = new GivenWorkspaces({ file: join(data, 'given.json') });
    const f = new ForPeople({ file: join(data, 'for-people.json'), changed: () => given.changed() });
    expect(await f.shown()).toEqual({ components: {}, limits: { workspaces: null, bytes: null }, reports: false, by: null, changed: null });
    await expect(f.set({ components: { 'Not An Id': { on: true } } }, ADA)).rejects.toThrow(ForPeopleRefused);
    await expect(f.set({ components: {}, limits: { workspaces: -1 } }, ADA)).rejects.toThrow(ForPeopleRefused);
    // One that is not part of Kuraa (1152): where it is from told them too.
    const tides = { on: true, fixed: false, label: 'Tides', git: { url: 'https://github.com/ada/tides.git', branch: 'built' } };
    await f.set({ components: { tides } }, ADA);
    expect((await f.forYou()).components).toEqual({ tides });
    await f.set({ components: {} }, ADA);

    // A person's question, held as 0698's are, with what it sets for them.
    const answer = async () => ({ given: [], sets: await f.forYou() });
    const first = await given.heldForPerson(answer);
    expect(first.v.sets).toEqual({ components: {} });
    let answered = false;
    const held = given.heldForPerson(answer, { since: first.digest, wait: 60_000 }).then((r) => ((answered = true), r));
    await new Promise((r) => setTimeout(r, 200));
    expect(answered).toBe(false);
    expect(await f.set({ components: { library: { on: false, fixed: true }, words: { on: true } }, limits: { workspaces: 2, bytes: null } }, ADA))
      .toMatchObject({ components: { library: { on: false, fixed: true }, words: { on: true, fixed: false } }, limits: { workspaces: 2, bytes: null }, by: ADA });
    expect((await held).v.sets).toEqual({ components: { library: { on: false, fixed: true }, words: { on: true, fixed: false } } });
    // Kept across a restart; the limits never told its people.
    const again = new ForPeople({ file: join(data, 'for-people.json') });
    expect(await again.shown()).toMatchObject({ limits: { workspaces: 2 } });
    expect(await again.forYou()).not.toHaveProperty('limits');
  });

  it('their reports sent here (0936): said to them only while it takes reports', async () => {
    let at: string | null = null;
    const f = new ForPeople({ file: join(tmp('server'), 'for-people.json'), reportsAt: async () => at });
    await f.set({ components: {}, reports: true }, ADA);
    expect((await f.shown()).reports).toBe(true);
    expect(await f.forYou()).toEqual({ components: {} });
    at = 'https://kuraa.example.org';
    expect(await f.forYou()).toEqual({ components: {}, reportsTo: 'https://kuraa.example.org' });
    // An app from before says nothing of it: left as it was.
    await f.set({ components: {} }, ADA);
    expect((await f.shown()).reports).toBe(true);
    await f.set({ components: {}, reports: false }, ADA);
    expect(await f.forYou()).toEqual({ components: {} });
  });

  it('refuses a workspace past the limits, counted over those kept for that person', async () => {
    const f = new ForPeople({ file: join(tmp('server'), 'for-people.json') });
    const held = (sizes: Record<string, number>) => async (ws: string[]) => ({ count: ws.filter((w) => w in sizes).length, bytes: ws.reduce((n, w) => n + (sizes[w] ?? 0), 0) });
    // No limits: none refused.
    expect(await f.refusal('p1', held({}))).toBeNull();
    await f.set({ components: {}, limits: { workspaces: 2, bytes: 1000 } }, ADA);
    await f.keptFor('w1', 'p1');
    await f.keptFor('w9', 'p2');
    expect(await f.refusal('p1', held({ w1: 100, w9: 900 }))).toBeNull();
    await f.keptFor('w2', 'p1');
    expect(await f.refusal('p1', held({ w1: 100, w2: 100 }))).toMatch(/at most 2 workspaces/);
    // One it let go of is not counted.
    expect(await f.refusal('p1', held({ w1: 100 }))).toBeNull();
    // The room: those of theirs alone.
    expect(await f.refusal('p1', held({ w1: 1000 }))).toMatch(/all the room/);
    expect(await f.refusal('p2', held({ w1: 1000, w9: 10 }))).toBeNull();
  });

  it('counts those being handed over at once, each against the others, until their joins end (0702, low)', async () => {
    const f = new ForPeople({ file: join(tmp('server'), 'for-people.json') });
    await f.set({ components: {}, limits: { workspaces: 2, bytes: null } }, ADA);
    // Nothing held yet: of five handed at once, two pass.
    const none = async () => ({ count: 0, bytes: 0 });
    const five = await Promise.all(['w1', 'w2', 'w3', 'w4', 'w5'].map((w) => f.hand('p1', w, none)));
    const passed = five.filter((h): h is { done(): void } => 'done' in h);
    expect(passed).toHaveLength(2);
    expect(five.filter((h) => 'refused' in h)).toHaveLength(3);
    // Another's are theirs to count.
    expect(await f.hand('p2', 'w9', none)).toHaveProperty('done');
    // One whose join failed: no longer counted, so another passes.
    passed[0]!.done();
    expect(await f.hand('p1', 'w6', none)).toHaveProperty('done');
  });

  it('as a person with an account hands it a workspace they own: within the limits, kept for them; past them, refused', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const laptop = crypto.keyPair();
    const data = tmp('server');
    const file = join(data, 'accounts.json');
    writeFileSync(file, JSON.stringify({ accounts: { 'ada@example.org': {
      email: 'ada@example.org', person: ada.id, name: 'Ada', events: ada.events, key: ada.secretKey!.toString('hex'), devices: [{ key: laptop.publicKey.toString('hex'), name: 'Laptop', added: 1 }], made: 1, changed: 1,
    } } }));
    const a = new Accounts({ file, mail: async () => undefined, serverKey: 'k'.repeat(64), name: 'Ours', origin: 'https://ours.example.org', keepsAt: 'b'.repeat(64), at: 'b'.repeat(64) });
    const f = new ForPeople({ file: join(data, 'for-people.json') });
    await f.set({ components: {}, limits: { workspaces: 1, bytes: null } }, ADA);
    const joined: string[] = [];
    const kept = new Set<string>();
    const paired = new Paired({
      data, signing: crypto.keyPair(), name: 'Ours', join: async (link) => void joined.push(link), accounts: () => a, forPeople: () => f,
      heldOf: async (ws) => ({ count: ws.filter((w) => kept.has(w)).length, bytes: 0 }),
    });
    await paired.people.start();
    running.push({ close: () => paired.people.close() });
    const as: CheckedIdentity = { id: ada.id, name: ada.name, events: ada.events, key: ada.publicKey.toString('hex') };

    const first = await workspaceOf(ada, laptop);
    const link = await first.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await paired.answer({ t: 'add', link, by: 'Laptop' }, as)).toEqual({ t: 'joining', name: 'Ours' });
    kept.add(first.host.peers!.node.ws.id);
    const second = await workspaceOf(ada, laptop);
    const more = await second.host.peers!.inviteLink({ hours: 24, once: true, role: 'server' });
    expect(await paired.answer({ t: 'add', link: more, by: 'Laptop' }, as)).toEqual({ t: 'refused', message: expect.stringMatching(/at most 1 workspace for each person/) });
    expect(joined).toEqual([link]);
  }, 120_000);
});

const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };

/** A workspace of `person`'s, syncing, on a computer of theirs with `signing` its device's key. */
async function workspaceOf(person: Person, signing: { publicKey: Buffer; secretKey: Buffer }): Promise<RunningHost> {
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
