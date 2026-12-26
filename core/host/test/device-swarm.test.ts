// A device's swarm (1040, deviceSwarm.ts): the workspaces under one key on one Hyperswarm, a connection given to those
// it is asked for, and the swarm let go of and taken up with the app whatever order the calls come in.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import Protomux from 'protomux';
import type { SwarmConnection } from 'hyperswarm';
import { takeSeat, type SeatHolder, type SwarmSeat } from '../src/peers/deviceSwarm.js';
import { wasFor } from '../src/peers/keyBefore.js';

describe('a device’s swarm', () => {
  let testnet: Testnet;
  const seats: SwarmSeat[] = [];

  beforeAll(async () => {
    testnet = await createTestnet(3);
  });

  afterAll(async () => {
    await Promise.all(seats.map((s) => s.close(true).catch(() => undefined)));
    await testnet.destroy();
  });

  const tagOf = (name: string) => crypto.hash(Buffer.from(name)).toString('hex').slice(0, 32);

  /** A workspace's place on a device's swarm: it asks for `name` on each connection it is given, and says which it was given. */
  const seat = async (keyPair: ReturnType<typeof crypto.keyPair>, name: string, more: Partial<SeatHolder> = {}) => {
    const given: SwarmConnection[] = [];
    const opened: SwarmConnection[] = [];
    const holder: SeatHolder = {
      refuses: () => false,
      // Its tag on a connection: the same at both ends, as a workspace's is.
      tags: () => [tagOf(name)],
      shows: async () => undefined,
      mayAsk: async () => true,
      connected: (conn, tag, letGo) => {
        given.push(conn);
        const ch = Protomux.from(conn).createChannel({ protocol: `test/${tag}`, onopen: () => opened.push(conn), onclose: () => letGo() });
        ch?.open();
      },
      relayThrough: () => null,
      closing: () => false,
      ...more,
    };
    const s = await takeSeat({ bootstrap: testnet.bootstrap as never, dht: { ephemeral: true }, keyPair, holder });
    seats.push(s);
    // On a topic, as a workspace's node is (announcing.ts): the swarm takes connections once it is.
    s.join(crypto.hash(Buffer.from(`topic ${name}`)), { server: true, client: false });
    return { seat: s, given, opened };
  };

  it('gives a connection to the workspaces asked for by name, and to no other', async () => {
    const x = crypto.keyPair();
    const y = crypto.keyPair();
    const xa = await seat(x, 'a');
    const xb = await seat(x, 'b');
    const ya = await seat(y, 'a');
    const yb = await seat(y, 'b');
    const yc = await seat(y, 'c');
    expect(xa.seat.shares).toBe(2);
    xa.seat.joinPeer(y.publicKey);
    await vi.waitFor(() => expect(xa.opened).toHaveLength(1), { timeout: 20_000 });
    await vi.waitFor(() => expect(ya.opened).toHaveLength(1));
    // The other workspaces were given nothing: no one asked for them.
    expect(xb.given).toHaveLength(0);
    expect(yb.given).toHaveLength(0);
    expect(yc.given).toHaveLength(0);
    // A second workspace asks on the connection there is.
    xb.seat.joinPeer(y.publicKey);
    await vi.waitFor(() => expect(xb.opened).toHaveLength(1));
    await vi.waitFor(() => expect(yb.opened).toHaveLength(1));
    expect(xb.opened[0]).toBe(xa.opened[0]);
    expect(yc.given).toHaveLength(0);
  }, 40_000);

  it('answers only who may ask: anyone else is given no link, and no word, as for a workspace not held (1040, sixth decision)', async () => {
    const x = crypto.keyPair();
    const y = crypto.keyPair();
    const xa = await seat(x, 'kept');
    const xn = await seat(x, 'not held there');
    const ya = await seat(y, 'kept', { mayAsk: async () => false });
    xa.seat.joinPeer(y.publicKey);
    xn.seat.joinPeer(y.publicKey);
    await new Promise((r) => setTimeout(r, 2000));
    expect(xa.given).toHaveLength(0);
    expect(xn.given).toHaveLength(0);
    expect(ya.given).toHaveLength(0);
  }, 40_000);

  it('links a workspace opened at one end after the other asked for it, at both ends', async () => {
    const x = crypto.keyPair();
    const y = crypto.keyPair();
    const xa = await seat(x, 'a');
    const xd = await seat(x, 'd');
    const ya = await seat(y, 'a');
    xa.seat.joinPeer(y.publicKey);
    await vi.waitFor(() => expect(ya.opened).toHaveLength(1), { timeout: 20_000 });
    // Asked for where the other end has not opened it yet: answered no.
    xd.seat.joinPeer(y.publicKey);
    await new Promise((r) => setTimeout(r, 300));
    expect(xd.given).toHaveLength(0);
    // Opened there since: linked on the connection there is, at both ends.
    const yd = await seat(y, 'd');
    await vi.waitFor(() => expect(yd.opened).toHaveLength(1));
    await vi.waitFor(() => expect(xd.opened).toHaveLength(1));
    expect(xd.opened[0]).toBe(xa.opened[0]);
  }, 40_000);

  it('says the key it is under now, under a key of before, only to a device of that workspace', async () => {
    const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
    const [x, xBefore, y, z, w, wBefore] = [0, 1, 2, 3, 4, 5].map(() => crypto.keyPair()) as [ReturnType<typeof crypto.keyPair>, ReturnType<typeof crypto.keyPair>, ReturnType<typeof crypto.keyPair>, ReturnType<typeof crypto.keyPair>, ReturnType<typeof crypto.keyPair>, ReturnType<typeof crypto.keyPair>];
    // In the workspace: y by its key, w by the key it had before (it shows that one).
    const known = new Set([hex(y), hex(wBefore)]);
    const xa = await seat(x, 'a', { knows: (k) => Promise.resolve(known.has(k)) });
    xa.seat.answerAs(xBefore);
    const told = (into: string[][]): Partial<SeatHolder> => ({ movedTo: (was, now) => void into.push([was, now]) });
    const [toY, toZ, toW]: [string[][], string[][], string[][]] = [[], [], []];
    const ya = await seat(y, 'a', told(toY));
    const za = await seat(z, 'a', told(toZ));
    const wa = await seat(w, 'a', { ...told(toW), wasFor: (to) => wasFor(wBefore, hex(w), to) });
    for (const s of [ya, za, wa]) s.seat.joinPeer(xBefore.publicKey);
    await vi.waitFor(() => expect(toY).toContainEqual([hex(xBefore), hex(x)]), { timeout: 20_000 });
    await vi.waitFor(() => expect(toW).toContainEqual([hex(xBefore), hex(x)]), { timeout: 20_000 });
    // A stranger to the workspace reached it too, and was told nothing.
    await new Promise((r) => setTimeout(r, 2000));
    expect(toZ).toEqual([]);
  }, 60_000);

  it('ends let go of, or awake, as last asked, whatever was under way', async () => {
    const k = crypto.keyPair();
    const a = (await seat(k, 'a')).seat;
    const b = (await seat(k, 'b')).seat;
    // One of two away, the other back since: the swarm stays up.
    await b.resume();
    await a.suspend();
    expect(a.asleep).toBe(false);
    await b.suspend();
    expect(a.asleep).toBe(true);
    // Taken up, put away, while the first is under way: ends put away.
    const turns = [a.resume(), b.resume(), a.suspend(), b.suspend()];
    await Promise.all(turns);
    expect(a.asleep).toBe(true);
    // Put away, taken up, put away, taken up: ends awake.
    await Promise.all([a.resume(), a.suspend(), a.resume(), b.resume()]);
    expect(a.asleep).toBe(false);
    // One workspace taken up, then put away again, while the other stays away.
    await Promise.all([a.suspend(), b.suspend()]);
    await Promise.all([a.resume(), a.suspend()]);
    expect(a.asleep).toBe(true);
  }, 40_000);

  it('is let go of when the only workspace not away leaves, and taken up as one says it is back', async () => {
    const k = crypto.keyPair();
    const a = (await seat(k, 'a')).seat;
    const b = (await seat(k, 'b')).seat;
    await b.resume();
    await a.suspend();
    expect(a.asleep).toBe(false);
    await b.close(false);
    await vi.waitFor(() => expect(a.asleep).toBe(true));
    // One that comes and says nothing (a join under way as the app went) leaves it as it is; saying it is back takes it up.
    const c = (await seat(k, 'c')).seat;
    await new Promise((r) => setTimeout(r, 500));
    expect(c.asleep).toBe(true);
    await c.resume();
    await vi.waitFor(() => expect(c.asleep).toBe(false));
  }, 40_000);

  it('is let go of as one seat goes with the app, though another has said nothing (a join under way, your settings before they were told)', async () => {
    const k = crypto.keyPair();
    const a = (await seat(k, 'a')).seat;
    const quiet = (await seat(k, 'quiet')).seat;
    await a.suspend();
    expect(quiet.asleep).toBe(true);
    await a.resume();
    expect(quiet.asleep).toBe(false);
  }, 40_000);
});
