// A device's swarm on the DHT (1037): one Hyperswarm for a device key, whatever number of workspaces are under it. Two
// devices have one connection through the DHT, and each workspace they share has channels of its own on it (link.ts,
// linkTag); a workspace's node has a seat on the swarm (takeSeat), through which it joins its topics, dials its devices
// and is given the connections that are for it. A node whose key no other has is alone on its swarm, as every node was
// before. What is counted here is what Hyperswarm keeps once for the swarm: whom it dials (joinPeer), whether it is let
// go of with the app, when a connection no workspace holds is closed, and when the swarm itself is.
import Hyperswarm, { type Discovery, type PeerInfo, type SwarmConnection } from 'hyperswarm';
import type HyperDHT from 'hyperdht';
import Protomux from 'protomux';
import type { SecretPair } from '../base/keys.js';
import { bootstrapNode, useDht } from './dht.js';
import { QUIET_MS } from './connections.js';

/** How long a connection that no workspace holds is kept, where several are on the swarm: for the other end to ask for one. */
export const UNHELD_MS = 3000;

/** What a seat's holder (a workspace's node: nodeTransport.ts) answers and is told. */
export interface SeatHolder {
  /** Whether it wants no connection through the DHT with a device: turned away, or linked another way already. */
  refuses(key: string): boolean;
  /** The names of the channels a device opens to ask for this workspace on a connection (link.ts, linkTag). */
  names(key: string): string[];
  /**
   * A connection for this workspace: a link is made on it; `letGo`, called once that link (and any made after it on the
   * same connection) is gone. `before`: asked for by the name of before 1037, with no workspace's tag (link.ts).
   */
  connected(conn: SwarmConnection, letGo: (heard: boolean) => void, before?: boolean): void;
  /** The name a Kuraa of before 1037 asks by, where this workspace answers it (to say why the two do not sync). */
  nameBefore?: string;
  /** A relay to go through (network.ts, relayFor). */
  relayThrough(force: boolean | undefined): Buffer | null;
  /** More devices than Hyperswarm's own most (a server's, 0112). */
  maxPeers?: number;
  /** A try to reach a device through the DHT, for a join's report (pair-diagnosis.ts). */
  tried?(publicKey: Buffer, opts: unknown, socket: unknown): void;
  closing(): boolean;
}

interface Held { conn: SwarmConnection; holds: Set<SwarmSeat>; unheld: NodeJS.Timeout | null }

/** The swarms of this process: by DHT (its bootstrap nodes) and device key. */
const swarms = new Map<string, Promise<DeviceSwarm>>();

class DeviceSwarm {
  readonly seats = new Set<SwarmSeat>();
  /** How many seats dial each device now. */
  private readonly dials = new Map<string, number>();
  /** The connections open, by the device's key. */
  readonly conns = new Map<string, Held>();
  /** The seats that have let go with the app (suspend). */
  private readonly away = new Set<SwarmSeat>();
  readonly swarm: Hyperswarm;

  constructor(private readonly id: string, dht: HyperDHT, keyPair: SecretPair, readonly mine: string) {
    // Each try to reach a device told to the seats that ask (a joining node's report).
    const watched = new Proxy(dht, {
      get: (t, prop) => {
        if (prop !== 'connect') return Reflect.get(t, prop) as unknown;
        return (publicKey: Buffer, opts?: Parameters<HyperDHT['connect']>[1]) => {
          const socket = t.connect(publicKey, opts);
          for (const s of this.seats) s.holder.tried?.(publicKey, opts, socket);
          return socket;
        };
      },
    });
    this.swarm = new Hyperswarm({
      keyPair,
      dht: watched,
      // Turned away before it says anything only where every workspace here would (a device removed from one is still
      // another's). Hyperswarm bans whomever this refuses, for good: let go of again as a link closes (unban).
      firewall: (remote) => {
        const key = remote.toString('hex');
        return key === this.mine || (this.seats.size > 0 && [...this.seats].every((s) => s.holder.refuses(key)));
      },
      relayThrough: (force) => {
        for (const s of this.seats) {
          const relay = s.holder.relayThrough(force);
          if (relay) return relay;
        }
        return null;
      },
    });
    this.swarm.on('connection', (conn, info) => this.connected(conn, info));
  }

  /** A connection through the DHT: gone quiet counts as gone; given to the workspaces it is for. */
  private connected(conn: SwarmConnection, info: PeerInfo): void {
    const key = conn.remotePublicKey.toString('hex');
    (conn as unknown as { setTimeout?(ms: number): void }).setTimeout?.(QUIET_MS);
    conn.on('error', () => undefined);
    const held: Held = { conn, holds: new Set(), unheld: null };
    this.conns.set(key, held);
    conn.on('close', () => {
      if (held.unheld) clearTimeout(held.unheld);
      if (this.conns.get(key) === held) this.conns.delete(key);
    });
    const found = new Set((info?.topics ?? []).map((t) => t.toString('hex')));
    // A Kuraa of before names no workspace: answered once for the connection, by the first workspace here that would.
    const first = [...this.seats].find((x) => x.holder.nameBefore);
    if (first) Protomux.from(conn).pair({ protocol: first.holder.nameBefore! }, () => this.give([...this.seats].find((x) => x.holder.nameBefore) ?? first, key, true));
    for (const seat of [...this.seats]) {
      this.answer(seat, held, key);
      // Alone on the swarm, every connection is its workspace's, as it ever was. Among several: the workspace that dials
      // the device or found it on its topic asks; the others answer when asked (answer), so a device is told of no
      // workspace it did not ask for or was not looked for in.
      if (this.seats.size === 1 || seat.dials(key) || seat.on(found)) this.give(seat, key);
    }
    this.unheldSoon(held);
  }

  /** The names a seat answers on, on a connection: the other end asking for its workspace gives it the connection. */
  answer(seat: SwarmSeat, held: Held, key: string): void {
    const mux = Protomux.from(held.conn);
    for (const name of seat.holder.names(key)) mux.pair({ protocol: name }, () => this.give(seat, key));
  }

  /** Give a seat the connection to a device, if there is one and it does not hold it. */
  give(seat: SwarmSeat, key: string, before = false): void {
    const held = this.conns.get(key);
    if (!held || held.holds.has(seat) || !this.seats.has(seat) || seat.holder.closing() || seat.holder.refuses(key)) return;
    if ((held.conn as unknown as { destroyed?: boolean; destroying?: boolean }).destroyed || (held.conn as unknown as { destroying?: boolean }).destroying) return;
    held.holds.add(seat);
    if (held.unheld) clearTimeout(held.unheld);
    held.unheld = null;
    let let_ = false;
    seat.holder.connected(held.conn, (heard) => {
      if (let_) return;
      let_ = true;
      held.holds.delete(seat);
      this.unheldSoon(held, heard);
    }, before);
  }

  /**
   * A connection no workspace holds: closed, at once where one workspace is on the swarm and it heard the other end on it
   * (as its link closing did); else in a while, for the other end to ask for a workspace it has.
   */
  private unheldSoon(held: Held, heard = false): void {
    if (held.holds.size || held.unheld) return;
    if (heard && this.seats.size <= 1) return void held.conn.destroy();
    held.unheld = setTimeout(() => {
      held.unheld = null;
      if (!held.holds.size) held.conn.destroy();
    }, UNHELD_MS);
    held.unheld.unref?.();
  }

  dial(key: string): void {
    const n = this.dials.get(key) ?? 0;
    this.dials.set(key, n + 1);
    if (!n) this.swarm.joinPeer(Buffer.from(key, 'hex'));
  }

  undial(key: string): void {
    const n = (this.dials.get(key) ?? 0) - 1;
    if (n > 0) return void this.dials.set(key, n);
    this.dials.delete(key);
    this.swarm.leavePeer(Buffer.from(key, 'hex'));
  }

  /** Whether the swarm is let go of now (Hyperswarm suspended), and the turn that brings it to what is wanted. */
  asleep = false;
  private turning: Promise<void> | null = null;

  /** Wanted let go of: every workspace on it has let go with the app (0360). */
  private wantsAsleep(): boolean {
    return this.seats.size > 0 && [...this.seats].every((s) => this.away.has(s));
  }

  /**
   * The swarm brought to what its workspaces want now, one turn at a time: asked again while it turns, it turns again
   * at the end, to what is wanted then. So a phone put away, taken up and put away again in a moment ends let go of,
   * and one taken up twice ends awake, whatever order the calls came in.
   */
  settle(o: { log?: (m: string) => void } = {}): Promise<void> {
    if (this.turning) return this.turning;
    if (this.wantsAsleep() === this.asleep) return Promise.resolve();
    const turn = (async () => {
      try {
        // Each turn waits on Hyperswarm, so `turning` is set before this ends.
        while (this.wantsAsleep() !== this.asleep) {
          const to = this.wantsAsleep();
          if (to) await this.swarm.suspend(o);
          else await this.swarm.resume(o);
          this.asleep = to;
        }
      } finally {
        this.turning = null;
      }
    })();
    this.turning = turn;
    return turn;
  }

  /** Let go of with the app (0360), once every workspace on it has: Hyperswarm closes its connections and suspends the DHT node. */
  suspend(seat: SwarmSeat, o: { log?: (m: string) => void }): Promise<void> {
    this.away.add(seat);
    return this.settle(o);
  }

  /** Taken up again, as the first workspace on it comes back. */
  resume(seat: SwarmSeat, o: { log?: (m: string) => void }): Promise<void> {
    this.away.delete(seat);
    return this.settle(o);
  }

  /** A workspace's node gone from the swarm; the last, the swarm itself (its notices on the DHT taken back unless quitting, 0774). */
  async leave(seat: SwarmSeat, quitting: boolean): Promise<void> {
    this.seats.delete(seat);
    this.away.delete(seat);
    for (const [key, held] of this.conns) {
      held.holds.delete(seat);
      // The names it answered on, on each connection: no longer, unless another workspace here answers on them too (a
      // node that joined and the one that goes on as the member, for a moment both on the swarm).
      const mux = Protomux.from(held.conn);
      for (const name of seat.holder.names(key)) mux.unpair({ protocol: name });
      for (const other of this.seats) this.answer(other, held, key);
      if (this.seats.size) this.unheldSoon(held);
    }
    // The seats left may all be away (the one that went was not), or the reverse.
    if (this.seats.size) return void this.settle().catch(() => undefined);
    if (swarms.get(this.id) === this.made) swarms.delete(this.id);
    for (const held of this.conns.values()) if (held.unheld) clearTimeout(held.unheld);
    const swarm = this.swarm;
    if (quitting) return void (await swarm.destroy({ force: true }));
    // Its server closed beside its topics let go of, not after them (0996): a topic it announces waits for the server
    // to listen, which waits for the DHT to answer, and where the DHT cannot be reached (a network letting no UDP out)
    // that is some 6 s on, a join through a server alone waiting as long to open. Closing the server ends that wait.
    await Promise.all([swarm.server.close(), swarm.clear()]);
    await swarm.destroy();
  }

  /** The promise it is kept by (swarms), to take itself off with. */
  made: Promise<DeviceSwarm> | null = null;
}

/** A workspace's node's place on its device's swarm: what it does there, as it did on a swarm of its own. */
export class SwarmSeat {
  private readonly dialled = new Set<string>();
  private readonly sessions = new Map<string, Discovery[]>();
  private closed = false;

  constructor(private readonly shared: DeviceSwarm, readonly holder: SeatHolder) {}

  /** The DHT node the swarm is on. */
  get dht(): Hyperswarm['dht'] {
    return this.shared.swarm.dht;
  }

  /** The key the swarm is under: the device's. */
  get keyPair(): Hyperswarm['keyPair'] {
    return this.shared.swarm.keyPair;
  }

  /** Hyperswarm's own table of devices (connections.ts, unban). */
  get peers(): unknown {
    return (this.shared.swarm as unknown as { peers?: unknown }).peers;
  }

  /** How many workspaces are on the swarm now. */
  get shares(): number {
    return this.shared.seats.size;
  }

  /** Whether the swarm is let go of with the app now (every workspace on it has let go). */
  get asleep(): boolean {
    return this.shared.asleep;
  }

  /** Whether this seat dials a device now. */
  dials(key: string): boolean {
    return this.dialled.has(key);
  }

  /** Whether one of these topics (hex) is this seat's. */
  on(topics: Set<string>): boolean {
    for (const t of this.sessions.keys()) if (topics.has(t)) return true;
    return false;
  }

  /** Be on a topic: Hyperswarm counts who is (a session each), and leaves it with the last. */
  join(topic: Buffer, opts?: { server?: boolean; client?: boolean }): Discovery {
    const d = this.shared.swarm.join(topic, opts);
    const hex = topic.toString('hex');
    this.sessions.set(hex, [...(this.sessions.get(hex) ?? []), d]);
    return d;
  }

  async leave(topic: Buffer): Promise<void> {
    const hex = topic.toString('hex');
    const mine = this.sessions.get(hex) ?? [];
    this.sessions.delete(hex);
    await Promise.all(mine.map((d) => d.destroy().catch(() => undefined)));
  }

  /** Dial a device; where the device's swarm is connected to it already, for another workspace, this one asks on that connection. */
  joinPeer(publicKey: Buffer): void {
    if (this.closed) return;
    const key = publicKey.toString('hex');
    if (!this.dialled.has(key)) {
      this.dialled.add(key);
      this.shared.dial(key);
    }
    this.shared.give(this, key);
  }

  /** Take the connection the swarm has to a device, if it has one this workspace does not hold (and would dial for, or is alone here). */
  offer(key: string): void {
    if (!this.closed && (this.shared.seats.size === 1 || this.dialled.has(key))) this.shared.give(this, key);
  }

  leavePeer(publicKey: Buffer): void {
    const key = publicKey.toString('hex');
    if (this.dialled.delete(key)) this.shared.undial(key);
  }

  suspend(o: { log?: (m: string) => void } = {}): Promise<void> {
    return this.shared.suspend(this, o);
  }

  resume(o: { log?: (m: string) => void } = {}): Promise<void> {
    return this.shared.resume(this, o);
  }

  /** The node closing: off its topics, dialling no one, and off the swarm, which goes with its last seat. */
  async close(quitting: boolean): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    for (const key of this.dialled) this.shared.undial(key);
    this.dialled.clear();
    const sessions = [...this.sessions.values()].flat();
    this.sessions.clear();
    // The last seat: the swarm's own closing leaves every topic (or, quitting, none).
    if (this.shared.seats.size > 1) await Promise.all(sessions.map((d) => d.destroy().catch(() => undefined)));
    await this.shared.leave(this, quitting);
  }
}

/**
 * A seat on the swarm of the device under `keyPair`, on the process's DHT node for these bootstrap nodes (dht.ts): the
 * swarm made with the first seat, and gone with the last.
 */
export async function takeSeat(o: { bootstrap?: unknown[]; dht: { port?: number; ephemeral?: true }; keyPair: SecretPair; holder: SeatHolder }): Promise<SwarmSeat> {
  const mine = o.keyPair.publicKey.toString('hex');
  const bootstrap = o.bootstrap?.map(bootstrapNode);
  const id = `${bootstrap ? JSON.stringify(bootstrap) : 'public'}|${mine}`;
  let made = swarms.get(id);
  if (!made) {
    made = useDht(bootstrap, o.dht).then((dht) => new DeviceSwarm(id, dht, o.keyPair, mine));
    const mine_ = made;
    void made.then((s) => (s.made = mine_), () => (swarms.get(id) === mine_ ? swarms.delete(id) : false));
    swarms.set(id, made);
  }
  const shared = await made;
  // Gone meanwhile (its last seat left as this one waited): a swarm made anew.
  if (swarms.get(id) !== made) return takeSeat(o);
  const seat = new SwarmSeat(shared, o.holder);
  shared.seats.add(seat);
  const most = Math.max(...[...shared.seats].map((s) => s.holder.maxPeers ?? 0));
  if (most) (shared.swarm as unknown as { maxPeers: number }).maxPeers = most;
  // The connections open already: this workspace answers on them too, and asks as it dials (joinPeer).
  for (const [key, held] of shared.conns) shared.answer(seat, held, key);
  // A swarm let go of with the app is taken up for a workspace that has not let go.
  void shared.settle().catch(() => undefined);
  return seat;
}
