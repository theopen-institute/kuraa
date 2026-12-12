// A seat keeps its person's settings (0384): founded, for someone who only uses a browser, by their browser's key once
// they confirm (never by the key the server holds); taken, for someone approved from their computer, from that computer,
// and never founded there; nothing sealed opened, nothing handed on.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { standardTypes } from '@kuraa-writer/formats';
import { createPerson, vouchFor, type Person } from '../src/peers/person.js';
import { vouchMessage } from '../src/peers/records.js';
import { WaitingSigner, type PresentVouch } from '../src/peers/present.js';
import { forSeat, YouKeeper, type YouSource } from '../src/youStore.js';
import { allSignedMessage, take } from '../src/settingsTaken.js';
import { changeSettingsAllSigned, entriesText, readYou } from '../src/you.js';
import { startHub, type RunningHub } from './kuraa-host.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

let testnet: Testnet;
const dirs: string[] = [];
const keepers: YouKeeper[] = [];
const hubs: RunningHub[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const k of keepers.splice(0)) await k.close().catch(() => undefined);
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

async function until(cond: () => boolean | Promise<boolean>, ms = 20_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const log = (name: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${name}] ${m}`) : () => undefined);

/** One of Ada's own computers, keeping her identity. */
function computer(person: Person, name: string): YouKeeper {
  const k = new YouKeeper({
    dir: join(temp(`kuraa-you-${name}-`), 'you'),
    peers: () => ({ bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person, lan: false }),
    types: standardTypes, timings: FAST, log: log(name),
  });
  keepers.push(k);
  return k;
}

/** A seat of Ada's on a server: its key held by the server and vouched for as such; a present key in her browser. */
function seat(person: Person, o: { found: boolean; source?: YouSource | null }) {
  const signing = crypto.keyPair();
  const browser = crypto.keyPair();
  const present: PresentVouch = {
    key: hex(browser), person: person.id, personKey: hex(person), name: person.name,
    proof: vouchFor(person, hex(browser)).proof,
    keyProof: crypto.sign(vouchMessage(hex(browser), person.id, person.name), browser.secretKey).toString('hex'),
  };
  const signer = new WaitingSigner([hex(browser)], 20_000);
  const peers = () => ({
    bootstrap: testnet.bootstrap as never, signing, person: null, vouched: vouchFor(person, hex(signing), person.name, { held: true }),
    heldByServer: true, present: { signer, vouches: [present] }, lan: false, computer: 'seat:test',
  });
  const keeper = new YouKeeper({
    dir: join(temp('kuraa-you-seat-'), 'you'),
    peers,
    types: standardTypes, timings: FAST, log: log('seat'),
    seat: { found: o.found, source: async () => o.source ?? null },
  });
  keepers.push(keeper);
  /** Her browser confirming what the seat asks it to sign, as her passkey unlocks its key. */
  const confirm = () => {
    for (const a of signer.asked()) {
      const message = Buffer.from(a.messages[hex(browser)]!, 'hex');
      signer.answer(a.id, hex(browser), crypto.sign(message, browser.secretKey).toString('hex'));
    }
    return signer.asked().length === 0;
  };
  return { keeper, signer, browser, signing, confirm, peers };
}

describe('a seat keeps its person’s settings (0384)', () => {
  it('for someone who only uses a browser: founded as their page asks, signed by their browser’s key once confirmed', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const s = seat(ada, { found: true });
    await s.keeper.start();
    // Not founded as the seat starts: nothing asked of her browser yet.
    expect(await s.keeper.read()).toBeNull();
    expect(s.signer.asked()).toEqual([]);

    const founding = s.keeper.found();
    await until(() => s.signer.asked().length > 0, 20_000, 'the founding to be asked of her browser');
    expect(s.signer.asked()[0]!.what).toMatch(/Keep your settings on this server/);
    s.confirm();
    expect(await founding).toBe(true);
    expect(await s.keeper.change({ name: 'Ada', color: '#30a46c' })).toEqual({ name: 'Ada', color: '#30a46c' });

    // Founded by her browser's key, not the key the server holds; she is its owner.
    const identity = s.keeper.host!.host.peers!.node.identity;
    const entries = [...(await identity.policyEntries()).values()];
    const genesis = entries.find((e) => e.op.t === 'genesis')!;
    expect(genesis.signer).toBe(hex(s.browser));
    expect((await identity.policy()).isAdmin(ada.id)).toBe(true);
    // Handed on to no one, and nothing sealed opened.
    expect(await s.keeper.source()).toBeNull();
    expect(await s.keeper.sealed()).toBeNull();
  });

  // 0673: where her computers sign every setting, a change made in her browser on the seat is signed by its present key.
  it('where her computers sign every setting: a change in her browser signed by its present key, as she confirms', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const s = seat(ada, { found: true });
    await s.keeper.start();
    const founding = s.keeper.found();
    await until(() => s.signer.asked().length > 0, 20_000, 'the founding to be asked');
    s.confirm();
    expect(await founding).toBe(true);
    // Before her computers say so (someone who only uses a browser): written as it is, nothing asked.
    expect(await s.keeper.change({ name: 'Ada' })).toEqual({ name: 'Ada' });
    expect(s.signer.asked()).toEqual([]);
    // A computer of hers says since when they sign every setting.
    const laptop = crypto.keyPair();
    const file = join(s.keeper.host!.host.dir, 'settings.json');
    const sinceNow = Date.now();
    writeFileSync(file, changeSettingsAllSigned(readFileSync(file, 'utf8'), { since: sinceNow, by: hex(laptop), sig: crypto.sign(allSignedMessage(hex(laptop), sinceNow), laptop.secretKey).toString('hex') }, sinceNow));
    // Filling in what the page kept would ask as it opens: nothing filled in.
    expect(await s.keeper.change({ email: 'ada@example.org' }, { fill: true })).toEqual({ name: 'Ada' });
    expect(s.signer.asked()).toEqual([]);
    // A change: asked of her browser, signed by its key; her computers take it.
    const changing = s.keeper.change({ color: '#30a46c', name: 'Ada L.' });
    await until(() => s.signer.asked().length > 0, 20_000, 'the change to be asked of her browser');
    expect(s.signer.asked()[0]!.what).toMatch(/Change your settings/);
    s.confirm();
    expect(await changing).toEqual({ name: 'Ada L.', color: '#30a46c' });
    const text = readFileSync(file, 'utf8');
    expect(JSON.parse(text).color).toMatchObject({ value: '#30a46c', by: hex(s.browser) });
    const judge = { me: hex(laptop), mine: new Set([hex(laptop), hex(s.browser)]), gone: new Set([hex(s.signing)]) };
    expect(readYou(entriesText(take(text, {}, judge, { sealed: sinceNow, all: sinceNow }).entries))).toEqual({ name: 'Ada L.', color: '#30a46c' });
    // Not confirmed: nothing changed.
    const refused = s.keeper.change({ color: '#e5484d' });
    await until(() => s.signer.asked().length > 0, 20_000, 'the next change to be asked');
    s.signer.refuse(s.signer.asked()[0]!.id);
    await expect(refused).rejects.toThrow(/Not confirmed/);
    expect((await s.keeper.read())!.color).toBe('#30a46c');
  });

  it('not confirmed: nothing kept, and not asked again while the seat runs', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const s = seat(ada, { found: true });
    await s.keeper.start();
    const founding = s.keeper.found();
    await until(() => s.signer.asked().length > 0, 20_000, 'the founding to be asked');
    s.signer.refuse(s.signer.asked()[0]!.id);
    expect(await founding).toBe(false);
    expect(await s.keeper.read()).toBeNull();
    expect(existsSync(join((s.keeper as unknown as { o: { dir: string } }).o.dir, '.git'))).toBe(false);
    expect(await s.keeper.found()).toBe(false);
    expect(s.signer.asked()).toEqual([]);
  });

  it('for someone approved from their computer: taken from it, kept in step, never founded on the seat', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    await laptop.change({ name: 'Ada', color: '#30a46c' });
    const full = await laptop.source();
    // What the seat is given: nothing sealed, and not the laptop's own loopback address.
    const src = forSeat({ ...full, seal: 'ab'.repeat(32) });
    expect(src).not.toBeNull();
    expect(src).not.toHaveProperty('seal');
    expect(src!.from).not.toHaveProperty('tcp');

    // A seat approved before its person's computer kept a store: none, and none founded, even as a page asks.
    const before = seat(ada, { found: false });
    await before.keeper.start();
    expect(await before.keeper.found()).toBe(false);
    expect(await before.keeper.read()).toBeNull();
    expect(before.signer.asked()).toEqual([]);

    const s = seat(ada, { found: false, source: src });
    await s.keeper.start();
    await until(async () => (await s.keeper.read())?.name === 'Ada', 40_000, 'the seat to take her settings from the laptop');
    expect(await s.keeper.read()).toMatchObject({ name: 'Ada', color: '#30a46c' });
    expect(s.signer.asked()).toEqual([]);
    // Changed in the browser (on the seat): the laptop takes it; and the other way.
    await s.keeper.change({ color: '#8e4ec6' });
    await until(async () => (await laptop.read())?.color === '#8e4ec6', 40_000, 'the laptop to take the seat’s change');
    await laptop.change({ editorsOff: ['text'] });
    await until(async () => (await s.keeper.read())?.editorsOff?.[0] === 'text', 40_000, 'the seat to take the laptop’s change');
  });

  it('on a seat’s hub: its page asks for them, is asked to confirm the founding, and has them; the hub’s owner it is not', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const s = seat(ada, { found: true });
    const home = temp('kuraa-you-seat-hub-');
    const h = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), owner: false, create: false,
      you: { dir: join(home, 'you'), seat: { found: true, source: async () => null } }, hosts: { timings: FAST }, peers: s.peers() as never,
    });
    hubs.push(h);
    const call = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    expect((await call('/hub/api/you')).status).toBe(404);
    // The page, opening, sends what this browser kept; while it waits, it looks for a change to confirm, as PresentSign does.
    const asking = call('/hub/api/you', { method: 'PATCH', body: JSON.stringify({ change: { name: 'Ada' }, fill: true }) });
    let asked: { id: string; messages: Record<string, string>; what: string } | undefined;
    await until(async () => !!(asked = ((await (await call('/hub/api/signing')).json()) as { asked: typeof asked[] }).asked[0]), 20_000, 'the founding asked of the page');
    expect(asked!.what).toMatch(/Keep your settings on this server/);
    const signature = crypto.sign(Buffer.from(asked!.messages[hex(s.browser)]!, 'hex'), s.browser.secretKey).toString('hex');
    expect((await call(`/hub/api/signing/${asked!.id}`, { method: 'POST', body: JSON.stringify({ key: hex(s.browser), signature }) })).status).toBe(200);
    const answer = await asking;
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ settings: { name: 'Ada' } });
    expect(await (await call('/hub/api/you')).json()).toEqual({ settings: { name: 'Ada' } });
    // Its owner's routes stay closed to the seat's page.
    expect((await call('/hub/api/settings', { method: 'PUT', body: '{}' })).status).toBe(403);
  });
});
