// Relays (peers/relay.ts) and the process's one DHT node (peers/dht.ts): two
// devices connect through a relay, which passes on what it cannot read; every
// swarm in a process shares one DHT node, gone once the last lets go of it; and
// the DHT nodes known are kept between runs. A relay named in a device's answer
// is gone through by whoever came (0850), and which relay a device names.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Hyperswarm from 'hyperswarm';
import HyperDHT from 'hyperdht';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { Relay, keptRelayKey } from '../src/peers/relay.js';
import { dhtNodesRunning, useDht } from '../src/peers/dht.js';
import { NetworkView, type NetworkContext } from '../src/peers/network.js';
import type { Hints } from '../src/peers/hints.js';
import type { PeerLink } from '../src/peers/link.js';

let testnet: Testnet;
beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});

describe('a relay', () => {
  it('connects two devices through it, passing on what it cannot read', async () => {
    // The relay on a DHT node of its own (another computer), the devices on theirs.
    const relayDht = new HyperDHT({ bootstrap: testnet.bootstrap });
    const relay = new Relay(relayDht);
    await relay.start();
    const through = () => Buffer.from(relay.key, 'hex');
    const a = new Hyperswarm({ bootstrap: testnet.bootstrap as never, relayThrough: through });
    const b = new Hyperswarm({ bootstrap: testnet.bootstrap as never, relayThrough: through });
    const got = new Promise<string>((resolve) => b.on('connection', (c) => {
      c.on('error', () => undefined);
      c.once('data', (d: Buffer) => resolve(d.toString()));
    }));
    a.on('connection', (c) => {
      c.on('error', () => undefined);
      c.write('hello through the relay');
    });
    await b.listen();
    a.joinPeer(b.keyPair.publicKey);
    expect(await got).toBe('hello through the relay');
    // Both went to the relay with the same token, and it paired them.
    const stats = (relay as unknown as { relay: { stats: { pairings: { matched: number } } } }).relay.stats;
    await new Promise((r) => setTimeout(r, 200));
    expect(stats.pairings.matched).toBeGreaterThan(0);
    await a.destroy();
    await b.destroy();
    await relay.close();
    await relayDht.destroy();
  }, 30_000);

  it('run on its own keeps its key, so the key people named goes on working', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-relay-'));
    try {
      const file = join(dir, 'relay.json');
      const one = await keptRelayKey(file);
      const two = await keptRelayKey(file);
      expect(two.publicKey.equals(one.publicKey)).toBe(true);
      expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')))).toEqual(['seed']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a relay named in an answer (0850)', () => {
  it('is gone through by the device that came, which named none', async () => {
    const relayDht = new HyperDHT({ bootstrap: testnet.bootstrap });
    const relay = new Relay(relayDht, HyperDHT.keyPair(), true);
    await relay.start();
    // The device found names the relay only as it answers: Hyperswarm asks then with no `force`, and with true or false
    // as it dials. The device coming names none, as one joining by an older link would not.
    const asked: (boolean | undefined)[] = [];
    const found = new Hyperswarm({ bootstrap: testnet.bootstrap as never, relayThrough: (force) => (asked.push(force), force === undefined ? Buffer.from(relay.key, 'hex') : null) });
    const coming = new Hyperswarm({ bootstrap: testnet.bootstrap as never });
    const got = new Promise<string>((resolve) => found.on('connection', (c) => {
      c.on('error', () => undefined);
      c.once('data', (d: Buffer) => resolve(d.toString()));
    }));
    coming.on('connection', (c) => {
      c.on('error', () => undefined);
      c.write('hello through the server');
    });
    await found.listen();
    coming.joinPeer(found.keyPair.publicKey);
    expect(await got).toBe('hello through the server');
    expect(asked).toContain(undefined);
    // Both went to it with the token the answer named, and it paired them.
    const stats = (relay as unknown as { relay: { stats: { pairings: { matched: number } } } }).relay.stats;
    await new Promise((r) => setTimeout(r, 200));
    expect(stats.pairings.matched).toBeGreaterThan(0);
    await coming.destroy();
    await found.destroy();
    await relay.close();
    await relayDht.destroy();
  }, 30_000);
});

describe('the relay a device names (0850)', () => {
  const key = (n: number) => n.toString(16).padStart(2, '0').repeat(32);
  const [NAMED, REMEMBERED, MEMBERS, OWN] = [key(1), key(2), key(3), key(4)];
  function view(o: { firewalled?: boolean; randomized?: boolean; joining?: boolean } = {}) {
    // A member connected here offers its own relay, on a public address: told to members only (0112).
    const member = { accepted: true, hello: { workspace: 'w', relay: MEMBERS, relayPublic: true } } as unknown as PeerLink;
    const ctx: NetworkContext = {
      dht: () => ({ firewalled: o.firewalled ?? true, randomized: o.randomized ?? false }),
      links: () => new Map([['m', member]]),
      workspace: () => 'w',
      hints: () => ({ relays: [REMEMBERED, OWN] }) as unknown as Hints,
      relays: () => [NAMED],
      publicAddressOption: () => undefined,
      dhtPort: () => undefined,
      serveDht: () => undefined,
      tcp: () => null,
      onLan: () => false,
      joining: () => !!o.joining,
    };
    const net = new NetworkView(ctx);
    net.offer({ relay: { key: OWN, kept: true } as Relay, release: async () => undefined });
    return net;
  }
  const named = (net: NetworkView, force: boolean | undefined) => {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(net.relayFor(force)?.toString('hex') ?? 'none');
    return [...seen].sort();
  };

  it('answering from behind a router: one that keeps its key, never a member’s own, nor its own', () => {
    expect(named(view(), undefined)).toEqual([NAMED, REMEMBERED].sort());
  });

  it('answering on a public address: none, as whoever came connects directly', () => {
    expect(named(view({ firewalled: false }), undefined)).toEqual(['none']);
  });

  it('dialling on an ordinary network: none until a try failed, then the members’ first', () => {
    expect(named(view(), false)).toEqual(['none']);
    expect(named(view(), true)).toEqual([MEMBERS]);
    expect(named(view({ randomized: true }), false)).toEqual([MEMBERS]);
  });

  it('dialling as a device joining: one its link names, at once', () => {
    expect(named(view({ joining: true }), false)).toEqual([NAMED, REMEMBERED].sort());
  });

  it('a server’s own, kept and on a public address, among those it names to members and in links', () => {
    expect(view({ firewalled: false }).named()).toEqual([OWN, NAMED]);
    // Behind a router, its relay is no help to anyone: not named.
    expect(view().named()).toEqual([NAMED]);
  });
});

describe('the process’s DHT node', () => {
  it('is one for every swarm, destroyed once the last lets go of it', async () => {
    const before = dhtNodesRunning();
    const one = await useDht(testnet.bootstrap);
    const two = await useDht(testnet.bootstrap);
    expect(dhtNodesRunning()).toBe(before + 1);
    const a = new Hyperswarm({ dht: one });
    const b = new Hyperswarm({ dht: two });
    // Two swarms on one node still connect to each other (a fork and its origin on one hub).
    const connected = new Promise<void>((resolve) => b.on('connection', (c) => {
      c.on('error', () => undefined);
      resolve();
    }));
    a.on('connection', (c) => c.on('error', () => undefined));
    await b.listen();
    a.joinPeer(b.keyPair.publicKey);
    await connected;
    await a.destroy();
    expect(dhtNodesRunning()).toBe(before + 1);
    expect((one as unknown as { destroyed: boolean }).destroyed).toBe(false);
    await b.destroy();
    expect(dhtNodesRunning()).toBe(before);
  }, 30_000);

  it('on the public network, starts from the DHT nodes it knew last time', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-dht-'));
    const file = join(dir, 'dht-nodes.json');
    const was = process.env.KURAA_DHT_NODES;
    process.env.KURAA_DHT_NODES = file;
    try {
      // No bootstrap given (the public network); the testnet's nodes, kept from last time, are where it starts.
      const { writeFileSync } = await import('node:fs');
      writeFileSync(file, JSON.stringify(testnet.nodes.map((n) => ({ host: '127.0.0.1', port: n.address().port }))));
      const dht = await useDht();
      const known = (dht as unknown as { toArray(): { port: number }[] }).toArray().map((n) => n.port);
      expect(known.some((p) => testnet.nodes.some((n) => n.address().port === p))).toBe(true);
      await dht.destroy();
      // Kept again as it stops.
      expect(JSON.parse(readFileSync(file, 'utf8')).length).toBeGreaterThan(0);
    } finally {
      if (was === undefined) delete process.env.KURAA_DHT_NODES;
      else process.env.KURAA_DHT_NODES = was;
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
