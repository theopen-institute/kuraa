// A device's swarm on the DHT (1040): one Hyperswarm for a device key, whatever number of workspaces are under it. Two
// devices have one connection through the DHT, and each workspace they share has channels of its own on it (link.ts,
// linkTag); a workspace's node has a seat on the swarm (takeSeat), through which it joins its topics, dials its devices
// and is given the connections that are for it. A node whose key no other has is alone on its swarm, as every node was
// before. What is counted here is what Hyperswarm keeps once for the swarm: whom it dials (joinPeer), whether it is let
// go of with the app, when a connection no workspace holds is closed, and when the swarm itself is.
import Hyperswarm, { type Discovery, type PeerInfo, type SwarmConnection } from 'hyperswarm';
import Protomux from 'protomux';
import c from 'compact-encoding';
import type HyperDHT from 'hyperdht';
import type { SecretPair } from '../base/keys.js';
import { bootstrapNode, useDht } from './dht.js';
import { QUIET_MS } from './connections.js';
import { Asking, type Asker } from './asking.js';
import { isHexKey } from './shapes.js';
import { wasShown, type WasSaid } from './keyBefore.js';

/**
 * What a device says to whoever reaches it under a key a folder of its had before it took the device's one (1040,
 * carries/device-one-key.ts): the key it is under now, and nothing more. The connection is that key's own, so it is the
 * device of before that says it. So a device that knows only the key of before (it was off as the other was carried,
 * and has not the workspace's secret of now to find it by) finds it again. Said only to a device of a workspace that
 * key was in: one whose own key is in it and not out, or that shows it holds such a key (its own of before: keyBefore.ts),
 * which it says as the connection opens. Anyone else learns nothing: the keys of before were one for each workspace,
 * and whoever once knew one would learn the one key the device is under everywhere.
 */
// TRANSITION(1040, until 0.40): answering under the keys of before (answerAs), and asking where one is now (NOW, movedTo); by then every device has met the others under its one key, or joins again.
const NOW = 'kuraa/now/1';
/** How long a connection under a key of before stays open once it has said so. */
const NOW_SAID_MS = 5_000;
/** A DHT let go of this slowly, as the app goes away, is said in the log (Hub.suspend waits LET_GO_MS for it). */
const LEAVING_SLOW_MS = 4000;
/** The most keys of before one end shows on a connection. */
const WAS_MOST = 8;

/** What a seat's holder (a workspace's node: nodeTransport.ts) answers and is told: what a connection asks it (asking.ts), and what the swarm does. */
export interface SeatHolder extends Asker {
  /** A relay to go through (network.ts, relayFor). */
  relayThrough(force: boolean | undefined): Buffer | null;
  /** More devices than Hyperswarm's own most (a server's, 0112). */
  maxPeers?: number;
  /** A try to reach a device through the DHT, for a join's report (pair-diagnosis.ts). */
  tried?(publicKey: Buffer, opts: unknown, socket: unknown): void;
  /** A device reached under the key `was` says it is under `now` (NOW). */
  movedTo?(was: string, now: string): void;
  /** This workspace's folder's key of before's word, to the device `to`, that it is under the swarm's key now; null where it had none. */
  wasFor?(to: string): WasSaid | null;
  /** Whether a key is a device of this workspace and not out of it: who is told the key this device is under now. */
  knows?(key: string): Promise<boolean>;
}

interface Answering { server: { listen(keyPair: SecretPair): Promise<void>; close(): Promise<void> }; seats: Set<SwarmSeat> }

interface Held { conn: SwarmConnection; asking: Asking }

/** The swarms of this process: by DHT (its bootstrap nodes) and device key. */
const swarms = new Map<string, Promise<DeviceSwarm>>();

class DeviceSwarm {
  readonly seats = new Set<SwarmSeat>();
  /** How many seats dial each device now. */
  private readonly dials = new Map<string, number>();
  /** The connections open, by the device's key. */
  readonly conns = new Map<string, Held>();
  /** The keys of before this device answers under, to say its key now (NOW): by key, with the seats that asked for it. */
  private readonly befores = new Map<string, Answering>();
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

  /**
   * A connection through the DHT: gone quiet counts as gone. What it is for is asked on it (asking.ts): each workspace
   * here that dials the device, or found it on its topic, asks for a link; any other answers when asked; and it is
   * closed once no workspace holds it and nothing asked waits for an answer.
   */
  private connected(conn: SwarmConnection, info: PeerInfo): void {
    const key = conn.remotePublicKey.toString('hex');
    (conn as unknown as { setTimeout?(ms: number): void }).setTimeout?.(QUIET_MS);
    conn.on('error', () => undefined);
    const holders = () => [...this.seats].map((s) => s.holder);
    const asking = new Asking(conn, key, holders, () => conn.destroy(), () => holders()[0]);
    const held: Held = { conn, asking };
    this.conns.set(key, held);
    // One connection for every workspace the two devices share: each workspace's link listens for its end, so more
    // than Node's ten listeners is no leak here (a Mac of 8 workspaces warned of one at each connection).
    (conn as unknown as { setMaxListeners?(n: number): void }).setMaxListeners?.(0);
    // The device found on another topic once connected (Hyperswarm makes no second connection for it): the workspaces
    // of that topic ask then, as they would have had it been found on theirs first.
    const onTopic = (t: Buffer) => {
      const topic = new Set([t.toString('hex')]);
      for (const s of this.seats) if (s.on(topic)) asking.ask(s.holder);
    };
    const told = info as unknown as { on?(e: 'topic', f: (t: Buffer) => void): void; off?(e: 'topic', f: (t: Buffer) => void): void } | undefined;
    told?.on?.('topic', onTopic);
    conn.on('close', () => {
      told?.off?.('topic', onTopic);
      if (this.conns.get(key) === held) this.conns.delete(key);
    });
    // Reached under a key of before, it says the key it is under now: told to the workspaces, which look for it there.
    const now = Protomux.from(conn).createChannel({ protocol: NOW });
    const said = now?.addMessage({
      encoding: c.json,
      onmessage: (m: unknown) => {
        const to = (m as { now?: unknown } | null)?.now;
        if (typeof to !== 'string' || !isHexKey(to) || to === key || to === this.mine) return;
        for (const s of this.seats) s.holder.movedTo?.(key, to);
      },
    });
    now?.open();
    // In case it is a key of before that was reached: the workspaces that dial it show their own keys of before, by
    // which a device that does not know this one's key yet (both carried, one behind) knows whom it tells.
    const shown = [...this.seats].filter((s) => s.dials(key)).map((s) => s.holder.wasFor?.(key)).filter((w): w is WasSaid => !!w).slice(0, WAS_MOST);
    if (shown.length) said?.send({ was: shown });
    const found = new Set((info?.topics ?? []).map((t) => t.toString('hex')));
    asking.start([...this.seats].filter((s) => s.dials(key) || s.on(found)).map((s) => s.holder));
  }

  /** A seat asks for the device on the connection there is, if there is one. */
  ask(seat: SwarmSeat, key: string): void {
    if (this.seats.has(seat)) this.conns.get(key)?.asking.ask(seat.holder);
  }

  /** Answer under a key of before, for a seat: whoever reaches it is told this device's key, and let go. */
  answerAs(seat: SwarmSeat, before: SecretPair): void {
    const key = before.publicKey.toString('hex');
    if (key === this.mine || !this.seats.has(seat)) return;
    const has = this.befores.get(key);
    if (has) return void has.seats.add(seat);
    const dht = this.swarm.dht as unknown as { createServer(onconnection: (conn: SwarmConnection) => void): Answering['server'] };
    const answering: Answering = { server: null as unknown as Answering['server'], seats: new Set([seat]) };
    // Whether a key is a device of a workspace this key of before was in, as its node says now.
    const known = async (k: string) => {
      for (const s of answering.seats) if (this.seats.has(s) && (await s.holder.knows?.(k).catch(() => false))) return true;
      return false;
    };
    answering.server = dht.createServer((conn) => {
      conn.on('error', () => undefined);
      const remote = conn.remotePublicKey.toString('hex');
      let told = false;
      let heard = false;
      const tell = () => {
        if (told) return;
        told = true;
        say?.send({ now: this.mine });
      };
      const channel = Protomux.from(conn).createChannel({ protocol: NOW });
      const say = channel?.addMessage({
        encoding: c.json,
        onmessage: (m: unknown) => {
          // The first thing it says, and no more: a stranger is not checked for (signatures, each seat's devices)
          // as often as it cares to write.
          if (heard) return;
          heard = true;
          const was = (m as { was?: unknown } | null)?.was;
          void (async () => {
            for (const w of Array.isArray(was) ? was.slice(0, WAS_MOST) : []) {
              if (told) return;
              const k = wasShown(w, remote, key);
              if (k && (await known(k))) return tell();
            }
            // Neither a device of a workspace here nor showing that it was one: nothing to wait for.
            if (!(await isKnown)) conn.destroy();
          })().catch(() => conn.destroy());
        },
      });
      channel?.open();
      const isKnown = known(remote).catch(() => false);
      void isKnown.then((yes) => (yes ? tell() : undefined));
      setTimeout(() => conn.destroy(), NOW_SAID_MS).unref();
    });
    const server = answering.server;
    this.befores.set(key, answering);
    void server.listen(before).catch(() => undefined);
  }

  /** A seat gone: the keys of before only it answered under are answered under no longer. */
  private unanswer(seat: SwarmSeat | null): void {
    for (const [key, a] of this.befores) {
      if (seat) a.seats.delete(seat);
      if (seat && a.seats.size) continue;
      this.befores.delete(key);
      void a.server.close().catch(() => undefined);
    }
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

  /** The seats that came back with the app since they last let go (resume). */
  private readonly back = new Set<SwarmSeat>();

  /**
   * Wanted let go of: a seat on it has let go with the app (0360) and none has come back since. A seat that has said
   * neither (a join or a copy under way, taken as the app was going) keeps the swarm neither awake nor asleep: before,
   * every seat had to let go, and one the hub does not tell kept a phone's swarm awake in the background, its DHT node
   * never bound again on return.
   *
   * A node's suspend means "the app is going", never "this workspace is": only the hub suspends nodes, all of them
   * together (Hub.suspend, and the notes host's one). Anything that came to suspend one workspace's node alone would
   * put every workspace's connections to sleep by this rule; it must not vote here.
   */
  private wantsAsleep(): boolean {
    return this.away.size > 0 && this.back.size === 0;
  }

  /**
   * The swarm brought to what its workspaces want now, one turn at a time: asked again while it turns, it turns again
   * at the end, to what is wanted then. So a phone put away, taken up and put away again in a moment ends let go of,
   * and one taken up twice ends awake, whatever order the calls came in. What it says is said once, by the workspace
   * that began the turn: the stages of coming back, and a letting go that took long, with the stage it waited longest
   * for (read on an iPhone: telling the DHT it is leaving).
   */
  settle(log: (m: string) => void = () => undefined): Promise<void> {
    if (this.turning) return this.turning;
    if (this.wantsAsleep() === this.asleep) return Promise.resolve();
    const turn = (async () => {
      try {
        // Each turn waits on Hyperswarm, so `turning` is set before this ends.
        while (this.wantsAsleep() !== this.asleep) {
          const to = this.wantsAsleep();
          const started = Date.now();
          let last = started;
          let longest = { ms: 0, before: '' };
          if (to) {
            await this.swarm.suspend({ log: (m: string) => {
              const ms = Date.now() - last;
              if (ms > longest.ms) longest = { ms, before: m };
              last = Date.now();
            } });
            const took = Date.now() - started;
            if (took >= LEAVING_SLOW_MS) log(`peers: going away: letting go of the DHT took ${took} ms, ${longest.ms} ms of it before "${longest.before}"`);
          } else await this.swarm.resume({ log: (m) => log(`peers: resuming, ${Date.now() - started} ms: ${m}`) });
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
  suspend(seat: SwarmSeat, log?: (m: string) => void): Promise<void> {
    this.away.add(seat);
    this.back.delete(seat);
    return this.settle(log);
  }

  /** Taken up again, as the first workspace on it comes back. */
  resume(seat: SwarmSeat, log?: (m: string) => void): Promise<void> {
    this.away.delete(seat);
    this.back.add(seat);
    return this.settle(log);
  }

  /** A workspace's node gone from the swarm; the last, the swarm itself (its notices on the DHT taken back unless quitting, 0774). */
  async leave(seat: SwarmSeat, quitting: boolean): Promise<void> {
    this.seats.delete(seat);
    this.away.delete(seat);
    this.back.delete(seat);
    for (const held of this.conns.values()) held.asking.gone(seat.holder);
    this.unanswer(this.seats.size ? seat : null);
    // The seats left may all be away (the one that went was not), or the reverse.
    if (this.seats.size) return void this.settle().catch(() => undefined);
    if (swarms.get(this.id) === this.made) swarms.delete(this.id);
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
    this.shared.ask(this, key);
  }

  /** Answer under a key this workspace's folder had before the device's one, to say the key it is under now (NOW). */
  answerAs(before: SecretPair): void {
    if (!this.closed) this.shared.answerAs(this, before);
  }

  /** Ask on the connection the swarm has to a device, if it has one and this workspace dials the device (a link it had another way is gone). */
  offer(key: string): void {
    if (!this.closed && this.dialled.has(key)) this.shared.ask(this, key);
  }

  leavePeer(publicKey: Buffer): void {
    const key = publicKey.toString('hex');
    if (this.dialled.delete(key)) this.shared.undial(key);
  }

  suspend(log?: (m: string) => void): Promise<void> {
    return this.shared.suspend(this, log);
  }

  resume(log?: (m: string) => void): Promise<void> {
    return this.shared.resume(this, log);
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
  for (const held of shared.conns.values()) held.asking.added(seat.holder);
  // A swarm let go of with the app is taken up for a workspace that has not let go.
  void shared.settle().catch(() => undefined);
  return seat;
}
