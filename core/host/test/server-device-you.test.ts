// A server device keeps its person's settings (0384): taken from their computer, the server made one of their devices (0702),
// and never founded there; nothing sealed opened, nothing handed on.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { createPerson, personFile, vouchFor, type Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { newBoxKeys } from '../src/boxKey.js';
import { forServerDevice, YouKeeper, type YouSource } from '../src/youStore.js';
import { readEntries, YOU_FILE } from '../src/you.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

let testnet: Testnet;
const dirs: string[] = [];
const keepers: YouKeeper[] = [];

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const k of keepers.splice(0)) await k.close().catch(() => undefined);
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
    keys: new PersonKeys(personFile()),
    dir: join(temp(`kuraa-you-${name}-`), 'you'),
    peers: () => ({ bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person, lan: false }),
    types: standardTypes, timings: FAST, log: log(name),
  });
  keepers.push(k);
  return k;
}

/**
 * A server device of Ada's on a server, the server made one of her devices (0702): its key stated as a device's, with
 * its box key, as a server makes it (counted after the fresh start her laptop makes, 0712).
 */
function serverDevice(person: Person, o: { source?: YouSource | null }) {
  const signing = crypto.keyPair();
  const vouched = vouchFor(person, hex(signing), person.name, { box: hex(newBoxKeys()) });
  const peers = () => ({
    bootstrap: testnet.bootstrap as never, signing, person: null, vouched, lan: false, computer: 'server-device:test',
  });
  const dir = join(temp('kuraa-you-server-device-'), 'you');
  const keeper = new YouKeeper({
    keys: new PersonKeys(personFile()),
    dir,
    peers,
    types: standardTypes, timings: FAST, log: log('serverDevice'),
    // Signing what a page changes with its own key, as a device of Ada's (0702), as the hub gives it.
    serverDevice: { found: false, source: async () => o.source ?? null, signing: async () => signing },
  });
  keepers.push(keeper);
  return { keeper, signing, peers, dir };
}

describe('a server device keeps its person’s settings (0384)', () => {
  it('for someone approved from their computer: taken from it, kept in step, never founded on the server device', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-you-person-'), 'person.json'));
    const laptop = computer(ada, 'laptop');
    await laptop.start();
    await laptop.change({ name: 'Ada', color: '#30a46c' });
    const full = await laptop.source();
    // What the server device is given: nothing sealed, and not the laptop's own loopback address.
    const src = forServerDevice({ ...full, seal: 'ab'.repeat(32) });
    expect(src).not.toBeNull();
    expect(src).not.toHaveProperty('seal');
    expect(src!.from).not.toHaveProperty('tcp');

    // A server device approved before its person's computer kept a store: none, and none founded, even as a page asks.
    const before = serverDevice(ada, {});
    await before.keeper.start();
    expect(await before.keeper.found()).toBe(false);
    expect(await before.keeper.read()).toBeNull();

    const s = serverDevice(ada, { source: src });
    await s.keeper.start();
    await until(async () => (await s.keeper.read())?.name === 'Ada', 40_000, 'the server device to take her settings from the laptop');
    expect(await s.keeper.read()).toMatchObject({ name: 'Ada', color: '#30a46c' });
    // Changed in the browser (on the server device): the laptop takes it; and the other way.
    await s.keeper.change({ color: '#8e4ec6' });
    // Signed by the server device's own key, a device of hers (0702), as her computers sign theirs.
    const kept = readEntries(readFileSync(join(s.dir, YOU_FILE), 'utf8')).color;
    expect(kept).toMatchObject({ value: '#8e4ec6', by: hex(s.signing) });
    expect(kept?.sig).toMatch(/^[0-9a-f]{128}$/);
    await until(async () => (await laptop.read())?.color === '#8e4ec6', 40_000, 'the laptop to take the server device’s change');
    await laptop.change({ editorsOff: ['text'] });
    await until(async () => (await s.keeper.read())?.editorsOff?.[0] === 'text', 40_000, 'the server device to take the laptop’s change');
  });

});
