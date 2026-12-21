// How this device reaches the workspace's others, and they it (0028, 0249, 0360, 0677): its swarm on the DHT, under the
// key it should be under (a member's of the week) and made again as that key changes; TCP and the local network;
// relays; tunnels through the devices here; dialling and looking the workspace up; and what it remembers of the others
// between runs. The transport part of a workspace's node (node.ts: PeerNode in three, 0792 R6), which it reaches
// through TransportContext; the links made on its connections are the node's (linkUp).
import type HyperDHT from 'hyperdht';
import Hyperswarm, { type Discovery, type SwarmConnection } from 'hyperswarm';
import Protomux from 'protomux';
import type { SecretPair } from '../base/keys.js';
import { SAVING_BATTERY } from '../base/paces.js';
import type { SigningKey } from '../signer.js';
import type { StepTimer } from '../slowSteps.js';
import { bootstrapNode, useDht } from './dht.js';
import { weekOf, weeklyKeyPair } from './topics.js';
import { isRelayKey, useRelay } from './relay.js';
import type { Identity } from './identity.js';
import type { Member, WorkspaceIdentity } from './config.js';
import { LocalTransport, type Transport } from './transport.js';
import { HintsStore, type Hints } from './hints.js';
import { Tunnels } from './tunnels.js';
import { Reaching } from './reach.js';
import { Announcing } from './announcing.js';
import { NetworkView } from './network.js';
import { Connections, QUIET_MS } from './connections.js';
import { CONTROL, type ControlMessage, type PeerLink } from './link.js';
import { whose } from './whose.js';
import { hereLines, triesLines, watchedConnects, type Try } from './pair-diagnosis.js';
import type { NodeOptions } from './nodeTypes.js';

/** A DHT let go of this slowly, as the app goes away, is said in the log (Hub.suspend waits LET_GO_MS for it). */
const LEAVING_SLOW_MS = 4000;

/** What the transport reaches of the node it is part of (node.ts builds it): each read when asked. */
export interface TransportContext {
  readonly identity: Identity;
  /** The node's options, as they are when asked (a joining node's change as it goes on as a member: becomeMember). */
  options(): NodeOptions;
  myKey(): string;
  /** This device's key pair in the workspace. */
  key(): SecretPair;
  ws(): WorkspaceIdentity;
  closing(): boolean;
  /** Leaving the workspace by its person's own word (node.ts, leaving): its swarm not made again meanwhile (rekey). */
  leaving(): boolean;
  /** The app quitting (0774): the swarm destroyed without taking back its notices on the DHT. */
  quitting(): boolean;
  links(): Map<string, PeerLink>;
  /** Whether a device is a server's (0099), as the policy said when the members last changed. */
  isServerDevice(device: string): boolean;
  /** Whether a device is out of the workspace (node.ts, isOut). */
  isOut(device: string): boolean;
  /** Whether to turn a device away before it says anything (node.ts, refuse). */
  refuse(device: string): boolean;
  /** A link on a connection, to the device whose it is (node.ts, linkUp). */
  linkUp(conn: SwarmConnection, key: string): void;
  /** A hello for a device (node.ts, helloFor). */
  helloFor(link: PeerLink): Promise<ControlMessage>;
  /** The members changed (node.ts, membersChanged). */
  membersChanged(): Promise<void>;
  signingKeyNow(): Promise<SigningKey>;
  /** The app in the background (away.ts): no new swarm made, nor the workspace looked up, meanwhile. */
  suspended(): boolean;
  log(m: string): void;
  logUnlessClosing(e: Error): void;
}

/** How long after the network changed under this device its workspace is looked up (0985): changes come in bursts. */
const NETWORK_SOON_MS = 1000;
/** How long after a device that was here went (0985): time for the same loss to be seen by both, and not at one moment. */
const LOST_SOON_MS = 2000;

export class NodeTransport {
  /** Hyperswarm, on the process's DHT node, once started (start), and made again under a new key (rekey). */
  swarm: Hyperswarm | null = null;
  /** The DHT node's options, for each swarm made on it (rekey). */
  private dhtOptions: { port?: number; ephemeral?: true } = {};
  /**
   * The members' keys on the DHT (0677, weeklyKeyPair): each key of the week → its device, this week's and last, under
   * the secret and under the one before (a member that missed the new one is under that one's); and each device's.
   * Kept for the firewall, which must answer at once, and for dialling; worked out again as the members, the secret or
   * the week change (weeklyKeys).
   */
  private weekly = { of: new Map<string, string>(), keys: new Map<string, string[]>(), for: '' };
  /** Taking connections over TCP and saying where on the local network (transport.ts), once started. */
  local: LocalTransport | null = null;
  /** The topics this device is on, chosen again as they change (announcing.ts). */
  readonly announcing: Announcing;
  /** What this device's network is like, and the relays (network.ts). */
  readonly net: NetworkView;
  /** Finding the workspace's devices again: dialling, lookups, presence (reach.ts). */
  readonly reaching: Reaching;
  /** Connections of this layer's own: on the local network, over TCP, tunnels once open (connections.ts). */
  readonly connections: Connections;
  /** Tunnels through and to the devices here (tunnels.ts). */
  readonly tunnels: Tunnels;
  /** What this device remembers of the others between runs (hints.ts). */
  readonly hintsStore: HintsStore;
  /** A joining node's tries to reach a device through the DHT, each with why it failed: said as a join gives up (0921). */
  readonly tries: Try[] = [];

  /** Hyperswarm and its DHT node, as a transport: let go of and taken up again with the app (0360). */
  private readonly swarmTransport: Transport = {
    name: 'the DHT',
    suspend: async () => {
      // One that took long said, with the stage it waited longest for (read on an iPhone: telling the DHT it is leaving).
      const started = Date.now();
      let last = started;
      let longest = { ms: 0, before: '' };
      await this.swarm?.suspend({ log: (m: string) => {
        const ms = Date.now() - last;
        if (ms > longest.ms) longest = { ms, before: m };
        last = Date.now();
      } });
      const took = Date.now() - started;
      if (took >= LEAVING_SLOW_MS) this.ctx.log(`peers: going away: letting go of the DHT took ${took} ms, ${longest.ms} ms of it before "${longest.before}"`);
    },
    resume: async () => {
      const started = Date.now();
      await this.swarm?.resume({ log: (m) => this.ctx.log(`peers: resuming, ${Date.now() - started} ms: ${m}`) });
      // A week begun while away (0677): under its key from now.
      void this.announcing.retopic();
    },
    close: async () => {
      const swarm = this.swarm;
      if (!swarm) return;
      // Quitting, the notices on the DHT are left to expire (0774); `force` leaves the shared DHT node alone (dht.ts).
      if (this.ctx.quitting()) return void (await swarm.destroy({ force: true }));
      // Its server closed beside its topics let go of, not after them (0996): a topic it announces waits for the server
      // to listen, which waits for the DHT to answer, and where the DHT cannot be reached (a network letting no UDP out)
      // that is some 6 s on, a join through a server alone waiting as long to open. Closing the server ends that wait.
      await Promise.all([swarm.server.close(), swarm.clear()]);
      await swarm.destroy();
    },
  };

  constructor(private readonly ctx: TransportContext) {
    // The topics this device is on, and what choosing them reaches.
    this.announcing = new Announcing({
      swarm: () => this.swarm,
      closing: () => ctx.closing(),
      ws: () => ctx.ws(),
      joinTopic: () => this.o.joinAs?.topic,
      joining: () => !!this.o.joining,
      identity: ctx.identity,
      log: (m) => ctx.log(m),
      logUnlessClosing: (e) => ctx.logUnlessClosing(e),
      membersChanged: () => ctx.membersChanged(),
      sayOnLan: () => this.lan?.say(true),
      rekey: () => this.rekey(),
    });
    // What this device's network is like, and the relays.
    this.net = new NetworkView({
      dht: () => this.swarm?.dht,
      links: () => ctx.links(),
      workspace: () => ctx.ws().id,
      hints: () => this.hints,
      relays: () => this.o.relays,
      publicAddressOption: () => this.o.publicAddress,
      dhtPort: () => this.o.dhtPort,
      serveDht: () => this.o.serveDht,
      tcp: () => this.tcp,
      onLan: () => !!this.lan,
      joining: () => !!this.o.joining,
    });
    // Finding the devices again, and what it reaches.
    this.reaching = new Reaching({
      swarm: () => this.swarm,
      dhtKeysOf: (device) => this.dhtKeysOf(device),
      closing: () => ctx.closing(),
      joining: () => !!this.o.joining,
      myKey: () => ctx.myKey(),
      workspace: () => ctx.ws().id,
      links: () => ctx.links(),
      identity: ctx.identity,
      hints: () => this.hints,
      log: (m) => ctx.log(m),
      dialMs: () => this.o.dialMs,
      lookupsMs: () => this.o.lookupsMs ?? (this.o.savingBattery?.() ? [...SAVING_BATTERY.lookupsMs] : undefined),
      tunnelAfterMs: () => this.o.tunnelAfterMs,
      dialKnown: () => this.connections.dialKnown(),
      sayOnLan: () => this.lan?.say(true),
      live: (key) => this.live(key),
      tunnelTo: (key, via) => this.tunnels.tunnelTo(key, via, false),
      discoveries: () => this.discoveries,
      retopic: () => this.announcing.retopic(),
    });
    // Connections of this layer's own, and what they reach.
    this.connections = new Connections({
      myKey: () => ctx.myKey(),
      key: () => ctx.key(),
      dhtKeysOf: (device) => this.dhtKeysOf(device),
      closing: () => ctx.closing(),
      links: () => ctx.links(),
      identity: ctx.identity,
      hints: () => this.hints,
      swarm: () => this.swarm,
      refuse: (key) => ctx.refuse(key),
      isOut: (key) => ctx.isOut(key),
      direct: (key) => this.o.direct?.(key),
      mayDialThisComputer: (key, address) => !!this.o.dialThisComputer || !!this.o.ownHints?.includes(`${key}@${address}`),
      connected: (conn) => this.connected(conn),
      report: () => this.o.report,
      log: (m) => ctx.log(m),
    });
    // Tunnels through and to the devices here, and what they reach.
    this.tunnels = new Tunnels({
      computer: () => this.o.computer ?? 'this',
      myKey: () => ctx.myKey(),
      key: () => ctx.key(),
      ws: () => ctx.ws(),
      closing: () => ctx.closing(),
      links: () => ctx.links(),
      identity: ctx.identity,
      isOut: (key) => ctx.isOut(key),
      refuse: (key) => ctx.refuse(key),
      live: (key) => this.live(key),
      ownDialling: () => this.connections.ownDialling,
      ownOpened: (stream, kind, done, expect, also) => this.connections.ownOpened(stream, kind, done, expect, also),
    });
    // What this device remembers of the others, and what it reaches.
    this.hintsStore = new HintsStore({
      stateDir: () => this.o.stateDir,
      log: (m) => ctx.log(m),
      dht: () => this.swarm?.dht,
      isServerDevice: (key) => this.ctx.isServerDevice(key),
      dialThisComputer: () => !!this.o.dialThisComputer,
    });
  }

  private get o(): NodeOptions {
    return this.ctx.options();
  }

  /** The hints as they are now: read and changed in place, kept by the store. */
  get hints(): Hints {
    return this.hintsStore.data;
  }

  /** The topics this device is on (by hex), as the tests look at them. */
  get discoveries(): Map<string, { d: Discovery; client: boolean }> {
    return this.announcing.discoveries;
  }

  /** Devices being dialled, until they are let be (reach.ts, dial): as the tests look at them. */
  get dialling(): Map<string, NodeJS.Timeout> {
    return this.reaching.dialling;
  }

  /** The local network (lan.ts): how this device says where it is. */
  get lan() {
    return this.local?.lan ?? null;
  }

  /** Taking connections over TCP (tcp.ts): the process's port, and how to stop. */
  get tcp() {
    return this.local?.tcp ?? null;
  }

  /** The ways devices reach this one (0249, 0360): the local network first, as it comes back at once. */
  transports(): Transport[] {
    return [...(this.local ? [this.local] : []), this.swarmTransport];
  }

  /**
   * Start reaching the others, as the node starts (node.ts, start): what is remembered of them read, the DHT node and
   * a swarm on it, a relay offered, the devices dialled, the workspace looked up, TCP and the local network taken, the
   * servers known dialled. False where the node closed meanwhile.
   */
  async start(steps: StepTimer): Promise<boolean> {
    const joinAs = this.o.joinAs;
    steps.begin('reading what it remembers of the others');
    await this.hintsStore.read();
    if (this.ctx.closing()) return false;
    this.tunnels.register();
    // The process's DHT node, shared with every other workspace's swarm (dht.ts); this workspace's own key.
    const dhtOptions = { port: this.o.dhtPort, ephemeral: this.o.serveDht === false ? (true as const) : undefined };
    this.dhtOptions = dhtOptions;
    steps.begin('starting the DHT node');
    const dht = await useDht(this.o.bootstrap?.map(bootstrapNode), dhtOptions);
    // A fixed port asked for and taken by something else: the DHT node is on another, which members told of the one
    // asked for will not find (0099). Said, so whoever runs it can see why.
    // Its server socket, once bound: address() gives the client socket while the node deems itself firewalled, which
    // is never the port asked for, and was said as taken when it was not.
    const asked = this.o.dhtPort;
    if (asked) {
      void dht.ready().then(() => {
        const on = (dht as unknown as { localAddress?: () => { port?: number } | null }).localAddress?.()?.port;
        if (on && on !== asked) this.ctx.log(`peers: the DHT node is on UDP port ${on}, not ${asked}: that port is taken by something else, or the node was made without it`);
      }, () => undefined);
    }
    // Closed meanwhile: close() found no swarm to destroy, so this lets go of the node.
    if (this.ctx.closing()) {
      await dht.destroy();
      return false;
    }
    await this.weeklyKeys();
    this.swarm = this.makeSwarm(dht, this.swarmKey());
    if (this.o.offerRelay !== false) {
      // Offered once it is up, never waited for: on a network that blocks the DHT (a school's, say) it takes
      // minutes to give up, and the workspace (and the app's window) would wait as long to open.
      void useRelay(this.o.bootstrap?.map(bootstrapNode), dhtOptions).then(async (r) => {
        if (this.ctx.closing()) await r.release();
        else this.net.offer(r);
      }, (e: Error) => this.ctx.log(`peers: no relay offered: ${e.message}`));
    }
    if (this.ctx.closing()) return false;
    // Just started: this device dials the others, found by the topic and directly (the others do not
    // know it is back). Hyperswarm looks the topic up again when the network changes; so does this, on its schedule.
    // The members, and, for a fork, the devices of the workspace it came from (0072).
    steps.begin('dialling its devices');
    for (const m of await this.devicesToDial()) this.dial(m.key);
    for (const k of joinAs?.dial ?? []) this.dial(k);
    steps.begin('looking the workspace up');
    await this.announcing.retopic();
    if (this.ctx.closing()) return false;
    steps.begin('taking connections over TCP and the local network');
    // A port of 0 is any free one (0099), asked for as any other is.
    if (this.o.lan !== false || this.o.peerPort !== undefined) await this.startTcp();
    if (this.ctx.closing()) return false;
    // Servers this device knows take TCP: for when the DHT cannot be reached (and joining, the link's).
    steps.begin('dialling the servers it knows');
    await this.connections.dialKnown();
    steps.begin('saying where it is');
    for (const hint of joinAs?.tcp ?? []) {
      const at = hint.indexOf('@');
      if (at <= 0) continue;
      const key = hint.slice(0, at);
      const address = hint.slice(at + 1);
      // Kept too: once joined, this device goes on reaching that server the same way.
      this.hints.tcp[key] = [...new Set([address, ...(this.hints.tcp[key] ?? [])])].slice(0, 4);
      this.hintsStore.save();
      this.connections.dialHint(key, address);
    }
    this.watchNetwork(this.swarm);
    // The other workspaces of this computer that devices connected here share with it: over the same links.
    this.tunnels.sayAlsoToOthers();
    this.lookAgain();
    return true;
  }

  /**
   * A swarm on the DHT node, under `keyPair`: at start, and again whenever the key this device should be under changes
   * (rekey). A device connected on the local network or over TCP is not connected to again through the DHT. Hyperswarm
   * bans whomever its firewall refuses, for good: a device let go of when its link closes (unban). A member's key of
   * the week is judged as its device; one not known, by whose it says it is once connected (connected).
   */
  private makeSwarm(dht: unknown, keyPair: SecretPair): Hyperswarm {
    const swarm = new Hyperswarm({
      keyPair,
      // Joining: each try to reach a device kept with why it failed, which Hyperswarm keeps to itself (pair-diagnosis.ts).
      dht: this.o.joining ? watchedConnects(dht as HyperDHT, this.tries, this.o.report).dht : dht,
      firewall: (remote) => {
        const key = this.weekly.of.get(remote.toString('hex')) ?? remote.toString('hex');
        return key === this.ctx.myKey() || this.ctx.refuse(key) || this.connections.keepsOwn(key) || this.o.direct?.(key) === false;
      },
      relayThrough: (force) => this.net.relayFor(force),
      // A server connects to every member of a workspace, and strangers can connect to it (0112): more than the 64 a
      // device's swarm keeps, so connections no one lets in yet do not stop it reaching members.
      ...(this.o.maxPeers ? { maxPeers: this.o.maxPeers } : {}),
    });
    swarm.on('connection', (conn) => this.connected(conn));
    return swarm;
  }

  /** What a join saw of the network, as lines for Details: each try to reach a device and why it failed, and how this computer stands. */
  seenLines(): string[] {
    return [...triesLines(this.tries, 'The device'), ...this.hereLines()];
  }

  /** How this computer stands on the network, as its DHT node sees it (pair-diagnosis.ts, hereLines). */
  hereLines(): string[] {
    const dht = this.swarm?.dht as HyperDHT | undefined;
    return dht ? hereLines(dht) : [];
  }

  /** What the DHT node says of the network, followed: as the swarm starts, and for each made again (rekey). */
  private watchNetwork(swarm: Hyperswarm): void {
    swarm.dht.on('network-change', () => {
      if (this.swarm !== swarm) return;
      this.networkChanged();
    });
    // What this network is like is learned after starting: the relay offered, and how good, follows it.
    let relaySaid = this.net.relayOffered + String(this.net.relayPublic);
    // The DHT reached again after it could not be (offline, or the network changed under it): the workspace looked up at
    // once, not at the schedule's next look, up to 8 minutes on after a while offline.
    const net = swarm.dht as unknown as { online?: boolean };
    let reachable = net.online !== false;
    swarm.dht.on('network-update', () => {
      if (this.swarm !== swarm) return;
      const was = reachable;
      reachable = net.online !== false;
      if (reachable && !was) this.networkBack();
      // Whether the network can be reached changed (0985): said, for the page's light to follow it as it happens.
      if (reachable !== was) this.onReachable?.();
      const now = this.net.relayOffered + String(this.net.relayPublic);
      if (now === relaySaid) return;
      relaySaid = now;
      for (const l of this.ctx.links().values()) if (l.accepted) void this.ctx.helloFor(l).then((h) => l.send(h), (e: Error) => this.ctx.logUnlessClosing(e));
    });
  }

  /**
   * The key this device is under on the DHT (0677): a member's of the week, from the secret; a server's, or a device's
   * joining (it knows no secret yet), its device key.
   */
  private swarmKey(): SecretPair {
    const ws = this.ctx.ws();
    if (!ws.secret || this.o.joining || this.ctx.isServerDevice(this.ctx.myKey())) return this.ctx.key();
    return weeklyKeyPair(ws.secret, this.ctx.myKey(), weekOf());
  }

  /**
   * The members' keys of the week (weekly), worked out again where the members, the secret or the week changed: each
   * member not a server's, this week's and last, under the secret and the one before it on record. A fork's, the
   * devices of the workspace it came from too, under that one's secret, and by their own keys as well (that
   * workspace's servers are under those).
   */
  async weeklyKeys(): Promise<void> {
    const week = weekOf();
    const members = this.ctx.ws().secret ? (await this.ctx.identity.members()).map((m) => m.key).filter((k) => k !== this.ctx.myKey() && !this.ctx.isServerDevice(k)) : [];
    const before = this.ctx.ws().secret ? await this.secretBefore() : null;
    const secrets = [this.ctx.ws().secret, ...(before ? [before] : [])].filter(Boolean);
    const originId = this.ctx.ws().forkedFrom?.split('@')[0];
    const originSecret = originId && this.ctx.ws().secret ? await this.ctx.identity.originSecret() : null;
    const origin = originId && originSecret ? [...(await this.ctx.identity.devicesOf(originId))].filter((k) => k !== this.ctx.myKey()) : [];
    const now = `${week}\0${secrets.join()}\0${members.join()}\0${originSecret ?? ''}\0${origin.join()}`;
    if (now === this.weekly.for) return;
    const of = new Map<string, string>();
    const keys = new Map<string, string[]>();
    const add = (device: string, under: string[], own: boolean) => {
      const mine = keys.get(device) ?? (own ? [device] : []);
      for (const secret of under) {
        for (const w of [week, week - 1]) {
          const k = weeklyKeyPair(secret, device, w).publicKey.toString('hex');
          of.set(k, device);
          mine.push(k);
        }
      }
      keys.set(device, mine);
    };
    for (const device of members) add(device, secrets, false);
    if (originSecret) for (const device of origin) add(device, [originSecret], true);
    this.weekly = { of, keys, for: now };
  }

  /** The workspace's secret before the one it has now (0916: Identity.secretBefore), if any. */
  private secretBefore(): Promise<string | null> {
    return this.ctx.identity.secretBefore();
  }

  /**
   * On the DHT under the key this device should be under now (swarmKey): at a new week, with a new secret, once
   * joined, its swarm made again under it (announcing.ts, retopic, which then joins its topics anew). Its connections
   * through the DHT close, and are made again at once, as each device dials the others. Not on a device leaving the
   * workspace (node.ts, leaving): its leaving makes the secret anew, and it waits on its connections, closed after.
   */
  private async rekey(): Promise<void> {
    await this.weeklyKeys();
    const swarm = this.swarm;
    if (!swarm || this.ctx.closing() || this.ctx.suspended() || this.ctx.leaving()) return;
    const want = this.swarmKey();
    if (want.publicKey.equals(swarm.keyPair.publicKey)) return;
    const dht = await useDht(this.o.bootstrap?.map(bootstrapNode), this.dhtOptions);
    if (this.ctx.closing() || this.swarm !== swarm) return void (await dht.destroy());
    this.swarm = this.makeSwarm(dht, want);
    this.watchNetwork(this.swarm);
    this.announcing.discoveries.clear();
    this.reaching.letGo();
    this.ctx.log(`peers: on the DHT under ${want.publicKey.equals(this.ctx.key().publicKey) ? 'this device’s key' : 'this week’s key'} now`);
    void swarm.destroy().catch((e: Error) => this.ctx.logUnlessClosing(e));
    for (const m of await this.devicesToDial()) this.dial(m.key);
  }

  /** Dial a device for a while (reach.ts, dial). */
  dial(key: string): void {
    this.reaching.dial(key);
  }

  /**
   * The devices to meet, the one seen here last first, those never seen last: Hyperswarm connects three at a time, in
   * the order they are dialled, and a device that is away takes a slot for a second or two before it is given up on
   * (0327: a phone's round in the background waited behind two away devices for the one online, seen a moment before).
   */
  async devicesToDial(): Promise<Member[]> {
    const seen = (m: Member) => this.hints.seen[m.key] ?? 0;
    return (await this.ctx.identity.devicesToMeet()).sort((a, b) => seen(b) - seen(a));
  }

  /** Look the workspace up again on the schedule, from its start (reach.ts, lookAgain). */
  lookAgain(): void {
    this.reaching.lookAgain();
  }

  /** Told when the DHT can be reached again, or no longer (0985). */
  onReachable: (() => void) | null = null;

  /**
   * The network back (the DHT reached again, or the device's app says it is online again: peers.ts): the workspace's
   * devices and servers looked up and dialled at once (reach.ts, lookNow), as when the app comes back from the background.
   * Not while in the background, nor closing: resume does it then.
   */
  networkBack(): void {
    if (this.ctx.closing() || this.ctx.suspended()) return;
    this.reaching.lookNow();
  }

  /**
   * The network changed under this device (0985: the DHT node's interfaces, or the app's word, a phone gone from Wi-Fi
   * to cellular or from one Wi-Fi to another): said on the LAN it is on now, and its workspace looked up in a moment,
   * once for however many changes come together. Before, the schedule from its start: fifteen seconds at the least.
   */
  networkChanged(): void {
    if (this.ctx.closing() || this.ctx.suspended()) return;
    this.lan?.say(true);
    this.reaching.lookSoon(this.soon(NETWORK_SOON_MS));
  }

  /** A device that was here went (0985): the workspace looked up in a moment, not at the schedule's first wait. */
  lookSoon(): void {
    if (this.ctx.closing() || this.ctx.suspended()) return this.reaching.lookAgain();
    this.reaching.lookSoon(this.soon(LOST_SOON_MS));
  }

  /** A moment, no longer than the schedule's own first wait where one is given (the tests' shorter times). */
  private soon(ms: number): number {
    return Math.min(ms, this.o.lookupsMs?.[0] ?? ms);
  }

  /** The port this process takes TCP connections on, once it does (tcp.ts). */
  get tcpPort(): number | null {
    return this.tcp?.port ?? null;
  }

  /**
   * Take connections over TCP (tcp.ts): on the local network, where this device
   * says it is (lan.ts), and from anywhere on a server's --peer-port. Encrypted
   * and checked with this device's key, as the DHT's connections are.
   */
  async startTcp(): Promise<void> {
    this.local = new LocalTransport({
      key: this.ctx.myKey(),
      port: this.o.peerPort,
      lan: this.o.lan !== false,
      accept: (sock, settled) => this.connections.tcpAccept(sock, settled),
      keys: () => this.announcing.lanKeys,
      found: (key, host, p) => this.connections.lanFound(key, host, p),
      log: (m) => this.ctx.log(m),
    });
    // Closed meanwhile (0071: nothing of a device outlives its closing): close() lets go of what it took (transport.ts).
    await this.local.start();
  }

  /** Let Hyperswarm connect to a device again (connections.ts, unban): when a link closes, and as the tests ask for it. */
  unban(key: string): void {
    this.connections.unban(key);
  }

  /** A link to the device, not closed. */
  live(key: string): boolean {
    return this.connections.live(key);
  }

  /**
   * A connection made. Through the DHT, it is known by whose it says it is first (whose.ts, 0677: a member is there
   * under a key of the week), and judged again by that key; this layer's own are made under the device key already.
   */
  private connected(conn: SwarmConnection): void {
    if (this.connections.isOwn(conn)) return this.ctx.linkUp(conn, conn.remotePublicKey.toString('hex'));
    // Through the DHT: gone quiet (its keepalives stop) counts as gone, as for this layer's own (QUIET_MS).
    (conn as unknown as { setTimeout?(ms: number): void }).setTimeout?.(QUIET_MS);
    conn.on('error', () => undefined);
    // The other end's link opens its control channel as it connects: held, not refused, until this end's link opens it
    // too (protomux refuses a channel opened at one end that nothing here waits for).
    const mux = Protomux.from(conn);
    let release = () => undefined as void;
    const held = new Promise<void>((resolve) => (release = resolve));
    mux.pair({ protocol: CONTROL }, () => held);
    void whose(conn, this.ctx.key()).then((key) => {
      const under = conn.remotePublicKey.toString('hex');
      const gone = (conn as unknown as { destroyed?: boolean }).destroyed;
      if (!key || gone || this.ctx.closing() || (key !== under && (key === this.ctx.myKey() || this.ctx.refuse(key) || this.connections.keepsOwn(key) || this.o.direct?.(key) === false))) conn.destroy();
      else this.ctx.linkUp(conn, key);
      mux.unpair({ protocol: CONTROL });
      release();
    });
  }

  /** What is remembered of these devices (removed ones: nodeMembership.ts, refresh) let go of. */
  forget(keys: Iterable<string>): void {
    let pruned = false;
    const hints = this.hints;
    for (const k of keys) {
      if (k in hints.seen || k in hints.synced || k in hints.tcp || k in hints.servers) pruned = true;
      delete hints.seen[k];
      delete hints.synced[k];
      delete hints.tcp[k];
      delete hints.servers[k];
    }
    if (pruned) this.hintsStore.save();
  }

  /** The keys a device may be under on the DHT: a member's of the week (weekly), else its own. */
  dhtKeysOf(device: string): string[] {
    return this.weekly.keys.get(device) ?? [device];
  }

  /**
   * What an invite link made here says about reaching the workspace, besides
   * the DHT (invite.ts, hints): relays named (here or by members: a server names its own, 0850), and servers
   * that take TCP, this one's or members', as `key@host:port`. A device joining
   * from a network the DHT cannot cross, or both ends on hard networks, gets in
   * through them.
   */
  async linkHints(): Promise<{ relays: string[]; tcp: string[] }> {
    const tcp: string[] = [];
    const publicAddress = this.net.publicAddress;
    if (publicAddress) tcp.push(`${this.ctx.myKey()}@${publicAddress}`);
    const members = new Set((await this.ctx.identity.members()).map((m) => m.key));
    for (const [key, addresses] of Object.entries(this.hints.tcp)) if (members.has(key)) for (const a of addresses) tcp.push(`${key}@${a}`);
    // Its own kept relay (a server's) and those named first (0850), then those members named.
    return { relays: [...new Set([...this.net.named(), ...this.hints.relays])].filter(isRelayKey).slice(0, 4), tcp: tcp.slice(0, 4) };
  }

  /** The swarm destroyed, as the node closes last (its notices taken back unless quitting: swarmTransport). */
  closeSwarm(): Promise<void> {
    return this.swarmTransport.close();
  }
}
