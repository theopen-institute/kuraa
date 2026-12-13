// Workspaces a server gives the people whose identities it keeps (0698): an admin's links for one person each, handed to
// it with whom it gives the workspace to; one handed to each person whose address the rule takes, bound to the device
// that asks (a device the server vouched for), which joins by it; anyone else's device refused by it. Kept until they
// are in; links that ended dropped; those left said back when it is no longer given.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { accountGivenMessage, joinWorkspace, personKeys, readInviteLink, serverAdds, startHost, type Person, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts } from '../src/accounts.js';
import { GivenRefused, GivenWorkspaces, type GivenNewly } from '../src/given.js';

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
  const d = mkdtempSync(join(tmpdir(), `kuraa-given-${name}-`));
  dirs.push(d);
  return d;
};

const timings = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 };
const DAY = 24 * 3600_000;

/** A workspace of `person`'s, syncing, on a computer of theirs. */
async function workspaceOf(person: Person): Promise<RunningHost> {
  const dir = tmp(person.name.toLowerCase());
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', `user.name=${person.name}`, '-c', 'user.email=x@example.org', 'commit', '-q', '-m', 'Initial');
  const h = await startHost({ dir, invites: {}, managePerson: true, timings, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person } });
  running.push(h);
  await h.host.peersForInvites();
  return h;
}

/** Joined by a link, as `who` on a computer whose signing key is `signing`: the folder. */
async function joinAs(invitation: string, who: Person, signing: { publicKey: Buffer; secretKey: Buffer }, name: string): Promise<string> {
  const dir = join(tmp(name), 'notes');
  await joinWorkspace({ dir, invitation, name, person: who, signing, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 });
  return dir;
}

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

describe('workspaces a server gives its accounts’ people (0698)', () => {
  it('hands each person a link bound to the device asking, which joins by it; no one else’s device can', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const bo = await keys.createPerson('Bo', join(tmp('bo-id'), 'person.json'));
    const cy = await keys.createPerson('Cy', join(tmp('cy-id'), 'person.json'));
    const adas = await workspaceOf(ada);
    const ws = adas.host.peers!.node.ws.id;

    const given = new GivenWorkspaces({ file: join(tmp('server'), 'given.json') });
    // Only links for one person each, as a member, with a key of their own: not a server's, nor one for many.
    const forServer = await adas.host.peers!.inviteLink({ hours: 24 * 7, once: true, role: 'server' });
    await expect(given.give({ name: 'Notes', domains: ['example.org'], emails: [], links: [forServer] }, { id: ada.id, name: 'Ada' })).rejects.toThrow(GivenRefused);
    const many = await adas.host.peers!.inviteLink({ hours: 24 * 7, once: false });
    await expect(given.give({ name: 'Notes', domains: ['example.org'], emails: [], links: [many] }, { id: ada.id, name: 'Ada' })).rejects.toThrow(GivenRefused);

    const links = await Promise.all([1, 2, 3].map(() => adas.host.peers!.inviteLink({ hours: 24 * 90, once: true })));
    expect(await given.give({ name: 'Notes', domains: ['@Example.org'], emails: [], kept: true, links }, { id: ada.id, name: 'Ada' }))
      .toMatchObject({ workspace: ws, name: 'Notes', domains: ['example.org'], kept: true, left: 3, people: 0 });

    // Bo's laptop asks: one link, bound to its key, the same each time until he is in.
    const boLaptop = crypto.keyPair();
    const out = await given.forPerson(bo.id, 'bo@example.org', hex(boLaptop), async () => false);
    expect(out).toEqual([{ workspace: ws, name: 'Notes', kept: true, link: expect.any(String) }]);
    const bound = out[0]!.link!;
    expect((await readInviteLink(bound)).linkSecret).toBeFalsy();
    expect((await given.forPerson(bo.id, 'bo@example.org', hex(boLaptop), async () => false))[0]!.link).toBe(bound);
    expect(await given.list()).toMatchObject([{ left: 2, people: 1 }]);
    // An address the rule does not take: nothing.
    expect(await given.forPerson(cy.id, 'cy@elsewhere.org', hex(crypto.keyPair()), async () => false)).toEqual([]);

    // Bo's link shown to Cy is no use to Cy's computer; Bo's laptop joins by it.
    await expect(joinAs(bound, cy, crypto.keyPair(), 'cee')).rejects.toThrow();
    const dirB = await joinAs(bound, bo, boLaptop, 'bee');
    expect(existsSync(join(dirB, 'notes.md'))).toBe(true);

    // In: told so, and the link he was given no longer kept for him.
    expect(await given.forPerson(bo.id, 'bo@example.org', hex(boLaptop), async () => true)).toEqual([{ workspace: ws, name: 'Notes', kept: true, member: true }]);
    expect(await given.list()).toMatchObject([{ left: 2, people: 0 }]);

    // No longer given: the two links left said back, to be taken back.
    expect((await given.ungive(ws)).links.sort()).toEqual((await Promise.all(links.slice(1).map(async (l) => (await readInviteLink(l)).id))).sort());
    expect(await given.list()).toEqual([]);
  }, 180_000);

  it('hands each link once, however many ask at once; a link refused is replaced, a few times at most (0702, low)', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const adas = await workspaceOf(ada);
    const ws = adas.host.peers!.node.ws.id;
    const given = new GivenWorkspaces({ file: join(tmp('server'), 'given.json') });
    const links = await Promise.all([1, 2, 3, 4, 5, 6].map(() => adas.host.peers!.inviteLink({ hours: 24 * 7, once: true })));
    await given.give({ name: 'Notes', domains: ['example.org'], emails: [], links: links.slice(0, 3) }, { id: ada.id, name: 'Ada' });

    // Five people ask at once, links added meanwhile: three handed, each to one, none put back.
    const people = ['a', 'b', 'c', 'd', 'e'].map((c) => ({ id: c.repeat(64), device: crypto.keyPair() }));
    const asked = people.map((p) => given.forPerson(p.id, `${p.id[0]}@example.org`, hex(p.device), async () => false));
    const more = given.addLinks(ws, links.slice(3, 4));
    const out = (await Promise.all(asked)).map((o) => o[0]!);
    await more;
    const handed = out.filter((o) => o.link);
    const ids = await Promise.all(handed.map(async (o) => (await readInviteLink(o.link!)).id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(handed.length + (await given.list())[0]!.left).toBe(4);

    // One person's app says theirs was refused: dropped, another handed; past REPLACED_MOST, theirs kept.
    await given.addLinks(ws, links.slice(4));
    const bo = people.find((_, i) => out[i]!.link)!;
    const bos = (failed: string[] = []) => given.forPerson(bo.id, `${bo.id[0]}@example.org`, hex(bo.device), async () => false, failed).then((o) => o[0]!);
    const first = (await bos()).link!;
    const second = (await bos([ws])).link;
    expect(second).toBeTruthy();
    expect((await readInviteLink(second!)).id).not.toBe((await readInviteLink(first)).id);
    expect((await bos()).link).toBe(second);
    let last = second;
    for (let i = 0; i < 5; i++) last = (await bos([ws])).link ?? last;
    expect((await bos([ws])).link).toBe(last);
    // In: counted afresh.
    await given.forPerson(bo.id, `${bo.id[0]}@example.org`, hex(bo.device), async () => true);
    expect(await given.list()).toMatchObject([{ people: handed.length - 1 }]);
  }, 120_000);

  it('drops the links that ended; an invitation adds its address; a device is asked for by a key the server vouched for', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const adas = await workspaceOf(ada);
    const ws = adas.host.peers!.node.ws.id;
    const file = join(tmp('server'), 'given.json');
    const links = await Promise.all([1, 2].map(() => adas.host.peers!.inviteLink({ hours: 48, once: true })));
    await new GivenWorkspaces({ file }).give({ name: 'Notes', domains: [], emails: ['Bo@example.org'], links }, { id: ada.id, name: 'Ada' });

    // An invitation adds its address; one not given here is passed over.
    const now = new GivenWorkspaces({ file });
    await now.addEmail([ws, 'f'.repeat(32)], 'cy@example.org');
    expect(await now.list()).toMatchObject([{ emails: ['bo@example.org', 'cy@example.org'] }]);

    // Three days on, both links have ended: none handed, the person told to wait.
    const later = new GivenWorkspaces({ file, now: () => Date.now() + 3 * DAY });
    expect(await later.forPerson('b'.repeat(64), 'bo@example.org', hex(crypto.keyPair()), async () => false)).toEqual([{ workspace: ws, name: 'Notes', kept: false, waiting: true }]);
    expect(await later.list()).toMatchObject([{ left: 0, people: 0 }]);

    // The device asking: one the server vouched for, signing what it asks now.
    const laptop = crypto.keyPair();
    const accountsFile = join(tmp('accounts'), 'accounts.json');
    writeFileSync(accountsFile, JSON.stringify({ accounts: { 'bo@example.org': {
      email: 'bo@example.org', person: 'b'.repeat(64), name: 'Bo', events: [], key: '0'.repeat(128), recovery: null, devices: [{ key: hex(laptop), name: 'Laptop', added: 1 }], made: 1, changed: 1,
    } } }));
    const serverKey = 'k'.repeat(64);
    const a = new Accounts({ file: accountsFile, mail: async () => undefined, serverKey, name: 'Ours', origin: 'https://ours.example.org', at: 'a'.repeat(64) });
    const at = Date.now();
    const signed = (k: { secretKey: Buffer }, when = at) => crypto.sign(accountGivenMessage(serverKey, 'bo@example.org', when), k.secretKey).toString('hex');
    expect(await a.deviceAsking({ email: 'bo@example.org', key: hex(laptop), at, sig: signed(laptop) })).toMatchObject({ person: 'b'.repeat(64) });
    const other = crypto.keyPair();
    await expect(a.deviceAsking({ email: 'bo@example.org', key: hex(other), at, sig: signed(other) })).rejects.toThrow(/Not a device of this account/);
    await expect(a.deviceAsking({ email: 'bo@example.org', key: hex(laptop), at, sig: signed(other) })).rejects.toThrow(/Not signed by that device/);
    await expect(a.deviceAsking({ email: 'bo@example.org', key: hex(laptop), at: at - DAY, sig: signed(laptop, at - DAY) })).rejects.toThrow(/too long ago/);
  }, 120_000);

  it('holds an answer until it changes: a person’s as a workspace is given them or links come; an admin’s as links are used', async () => {
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const adas = await workspaceOf(ada);
    const ws = adas.host.peers!.node.ws.id;
    const newly: GivenNewly[] = [];
    const given = new GivenWorkspaces({ file: join(tmp('server'), 'given.json'), told: (g) => newly.push(g) });
    const bo = { person: 'b'.repeat(64), email: 'bo@example.org', key: hex(crypto.keyPair()) };
    const out = () => false;
    const forBo = (o: { since?: string; wait?: number }) => given.forPersonHeld(bo.person, bo.email, bo.key, async () => out(), o);

    // Nothing for Bo yet: asked again with what it said, held.
    const first = await forBo({});
    expect(first.v).toEqual([]);
    let answered = false;
    const held = forBo({ since: first.digest, wait: 60_000 }).then((r) => ((answered = true), r));
    await new Promise((r) => setTimeout(r, 200));
    expect(answered).toBe(false);
    // Given to his domain, with one link: answered at once, with it. Told as newly given, his address among them.
    const one = await adas.host.peers!.inviteLink({ hours: 24 * 90, once: true });
    await given.give({ name: 'Notes', domains: ['example.org'], emails: [], links: [one] }, { id: ada.id, name: 'Ada' });
    const r = await held;
    expect(r.v).toEqual([{ workspace: ws, name: 'Notes', kept: false, link: expect.any(String) }]);
    expect(r.digest).not.toBe(first.digest);
    expect(newly.map((g) => [g.name, g.by, g.takes('bo@example.org'), g.takes('cy@elsewhere.org')])).toEqual([['Notes', 'Ada', true, false]]);
    // Given again to the same addresses and one more: only the one more is newly given it.
    await given.give({ name: 'Notes', domains: ['example.org'], emails: ['cy@elsewhere.org'], links: [one] }, { id: ada.id, name: 'Ada' });
    expect([newly[1]!.takes('bo@example.org'), newly[1]!.takes('cy@elsewhere.org')]).toEqual([false, true]);

    // An admin's question, held: answered as Dee takes the last link, so their app hands more.
    const list = await given.listHeld({});
    expect(list.v).toMatchObject([{ left: 0, people: 1 }]);
    const two = await adas.host.peers!.inviteLink({ hours: 24 * 90, once: true });
    await given.addLinks(ws, [two]);
    const before = await given.listHeld({});
    const admins = given.listHeld({ since: before.digest, wait: 60_000 });
    await given.forPerson('d'.repeat(64), 'dee@example.org', hex(crypto.keyPair()), async () => false);
    expect((await admins).v).toMatchObject([{ left: 0, people: 2 }]);

    // Nothing new: held to the end of its wait, then the same.
    const quiet = await forBo({ since: (await forBo({})).digest, wait: 300 });
    expect(quiet.v).toEqual(r.v);
  }, 120_000);

  it('a paired request held past the usual twenty seconds is answered, not cut off', async () => {
    const { listenForAdds, askServer } = await serverAdds();
    const ada = await (await personKeys()).createPerson('Ada', join(tmp('ada-id'), 'person.json'));
    const keyPair = crypto.keyPair();
    const listening = await listenForAdds({
      bootstrap: testnet.bootstrap as never, keyPair,
      answer: async (r) => {
        if (r.t === 'given' && r.wait) await new Promise((done) => setTimeout(done, r.wait));
        return { t: 'given', given: [], digest: 'later' };
      },
    });
    running.push(listening);
    const a = await askServer(hex(keyPair), { t: 'given', wait: 25_000, since: 'now' }, { bootstrap: testnet.bootstrap as never, as: ada, ms: 25_000 + 30_000 });
    expect(a).toMatchObject({ t: 'given', digest: 'later' });
  }, 120_000);

  it('those with an account whose address it newly takes are told by mail, once, unless in already', async () => {
    const accountsFile = join(tmp('accounts'), 'accounts.json');
    const account = (name: string, email: string) => ({ email, person: name[0]!.repeat(64), name, events: [], key: '0'.repeat(128), recovery: null, devices: [], made: 1, changed: 1 });
    writeFileSync(accountsFile, JSON.stringify({ accounts: { 'bo@example.org': account('bo', 'bo@example.org'), 'cy@example.org': account('cy', 'cy@example.org'), 'dee@elsewhere.org': account('dee', 'dee@elsewhere.org') } }));
    const mailed: { to: string; subject: string; text: string }[] = [];
    const a = new Accounts({ file: accountsFile, mail: async (m) => void mailed.push(m as never), serverKey: 'k'.repeat(64), name: 'Ours', origin: 'https://ours.example.org', at: 'a'.repeat(64) });
    const takes = (e: string) => e.endsWith('@example.org');
    expect(await a.tellGiven({ name: 'Notes', by: 'Ada', kept: true, takes }, async (person) => person === 'c'.repeat(64))).toBe(1);
    expect(mailed).toEqual([{ to: 'bo@example.org', subject: 'Notes, on Ours', text: expect.stringMatching(/Ada gave you Notes.*stay in it while Ours keeps your identity.*Open Kuraa/s) }]);
  });
});
