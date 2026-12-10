// This device among the workspace's devices: finding them (Hyperswarm, by the
// workspace's topic), checking who they are, pairing new ones by invite link,
// sharing who the members are, and letting paired devices fetch from it.
//
// Who is let in: a device in the workspace (0072: one whose person the policy
// has in it, its key vouched for by them and neither dropped nor revoked), and,
// for as long as it is connected, a device that presents an invite link a
// member made (any member checks it). It is in for good once its person's join,
// with an admin's grant, is in the policy. A device joining is let in only by
// the link's maker, or by a device the records it is sent show to be in, under
// the genesis the link names. See docs/decisions/0028-peers.md and 0072.
import { join } from 'node:path';
import { writeAllowedSigners } from '../signing.js';
import type { Capability } from './policy.js';
import { SPACES } from '../spaces.js';
import type { Person, Vouched } from './person.js';
import type { PresentOptions } from './present.js';
import type { KeyPair } from '../keys.js';
import type { Duplex } from 'node:stream';
import Hyperswarm, { type Discovery, type SwarmConnection } from 'hyperswarm';
import type { Ref, Repository } from '../repository.js';
import { GitBridge } from './bridge.js';
import { bootstrapNode, useDht } from './dht.js';
import { isRelayKey, useRelay } from './relay.js';
import { Identity, MAX_PROOF } from './identity.js';
import type { Member, WorkspaceIdentity } from './config.js';
import { belongs } from './topics.js';
import { decodeLink, linkProven } from './invite.js';
import { addressGroup } from './tcp.js';
import { LocalTransport, type Transport } from './transport.js';
import { isVersion } from './versions.js';
import { heardNewerProtocol, heardRelease } from './versions.js';
import { branchTips } from './tips.js';
import type { MemberRecord } from './records.js';
import { GitTransfer } from './transfer.js';
import { Access } from './access.js';
import { HintsStore, type Hints } from './hints.js';
import { readOffers, sameOffers, type Offer } from './offers.js';
import { readWake, Wakes, type WakeAddress } from './wake.js';
import { Tunnels } from './tunnels.js';
import { Reaching } from './reach.js';
import { Announcing } from './announcing.js';
import { NetworkView } from './network.js';
import { BaseKeeper, type Settling } from './baseKeeper.js';
import { Gossip, MAX_HAVE, MAX_RECORDS, inParts } from './gossip.js';
import { Hellos } from './hellos.js';
import { Admission } from './admission.js';
import { Self } from './self.js';
import { Connections, QUIET_MS, type Via } from './connections.js';
import { SAVING_BATTERY } from '../paces.js';
import { BEFORE_LET_IN, MIN_PROTOCOL, PROTOCOL, PeerLink, protocolsMeet, readHeads, readData, type ControlMessage, type DataFrame } from './link.js';
import { dataRefs } from './data.js';

export interface NodeOptions {
  /** The repository's working tree. */
  dir: string;
  git: Repository;
  /** .git/kuraa */
  stateDir: string;
  /** DHT bootstrap nodes: a private network, or tests. Default: Hyperswarm's public ones. */
  bootstrap?: unknown[];
  /** The most one fetch from a device may bring, in bytes. Default 2 GiB. */
  maxFetchBytes?: number;
  /** How many connections the swarm keeps (Hyperswarm's maxPeers; 64 by default): more for a server (0112). */
  maxPeers?: number;
  /** What this device is called, as its person named it (0332): taken as the node starts, where it differs. */
  deviceName?: string;
  /** The branch a joining device should start on. */
  branch(): Promise<string>;
  log(m: string): void;
  /** Joining: the invite link to present to the workspace's devices. */
  ticket?: string;
  /** Joining: any device the link's maker vouches for lets this one in. */
  joining?: boolean;
  /**
   * Copying a workspace of yours from another device (copyFromDevice, 0376): no base opened or made (0504) until it
   * goes on as its host's (becomeMember), by when it holds the workspace's records, the `base` record among them. An
   * owner's device copying one otherwise made a base of its own before that record came.
   */
  copying?: boolean;
  /**
   * Joining by a link that does not carry the workspace's secret (0050): the
   * workspace, the topic to look its members up by, and the devices to dial
   * (the link's maker, and those it came in through). The secret comes with the
   * welcome.
   */
  joinAs?: { id: string; forkedFrom: string | null; topic: string; dial: string[]; /** `key@host:port`: servers taking TCP connections (the link's hints). */ tcp?: string[] };
  /** How this device merges, told to the others (merging.ts, mergeSignature). */
  merges?: string;
  /**
   * Whether it edits live with others (Peers given rooms): false, its hello says room protocol 0, so that no device
   * sends it a room's changes (the notes host's, 0601). Not said: it does.
   */
  rooms?: boolean;
  /** Whether it keeps components' device data (Peers given data): false, it reads and announces none (0601). Not said: it does. */
  data?: boolean;
  /** This computer's person's identity (person.ts); undefined: the one this computer keeps, if any. Tests give theirs. */
  person?: Person | null;
  /**
   * Told once this node made this computer an identity, there being none (Self.ensurePerson, 0066): for the hub to
   * open what waits on one (your settings, 0205), as it does when the identity is made from a page.
   */
  personMade?: () => void;
  /** A person whose identity is on another computer, which vouched for this one's signing key (person.ts, 0170): not with `person`. */
  vouched?: Vouched;
  /** This computer's signing key is held by a server (0174: a seat): it says so in each workspace, and vouches for it so. */
  heldByServer?: boolean;
  /** A seat's person's present key (0174, step 2): changes to the workspace signed by it, in their browser. */
  present?: PresentOptions;
  /** This computer's signing key for its person; undefined: the one this computer keeps (made on first use). Tests give theirs. */
  signing?: KeyPair;
  /** Where the keys this computer's person revoked are kept; undefined: beside this computer's identity (person.ts). */
  revokedFile?: string;
  /**
   * Whose device this is, by their identity's file (person.ts): what is read of them where nothing else is given (their
   * identity, signing key, vouch, revoked keys). Undefined: personFile(), the one person this computer keeps (0479).
   */
  personFile?: string;
  /** How long a device is dialled for, when there is reason to (dial), in ms. Default a minute. */
  dialMs?: number;
  /** When to look the workspace up again while a member is missing, in ms after it went (lookAgain). */
  lookupsMs?: number[];
  /** Whether the device saves its battery (0389): looked up again less often (SAVING_BATTERY), unless `lookupsMs` says. */
  savingBattery?: () => boolean;
  /** Where this device can be woken (0400) as these peers start: said again by `sayWake` as it changes. */
  wake?: () => WakeAddress | null;
  /** Relays run by someone (relay.ts, `kuraa-host relay`), by key: gone through when no member offers one. */
  relays?: string[];
  /** Offer the workspace's other members a relay (relay.ts) when this network allows. Default: yes. */
  offerRelay?: boolean;
  /** Find devices on the local network too (lan.ts). Default: yes. */
  lan?: boolean;
  /**
   * A server's: take connections over TCP on this port (tcp.ts), for devices on
   * networks that block the DHT's UDP. With `publicAddress`, said to the members.
   */
  peerPort?: number;
  /** Where others reach this device over TCP (`host:port`, or `host`, with peerPort): told to the members, and put in invite links. */
  publicAddress?: string;
  /** Run this computer's DHT node on this port (dht.ts): with publicAddress, the members can start from it (a server). */
  dhtPort?: number;
  /** false: never serve the public DHT (a node with a public address does after a while, by default). */
  serveDht?: boolean;
  /** A server's web side (0170: `https://<domain>`), where its pages published are (0268): said to the members. */
  webOrigin?: string;
  /** Tests: whether this device can reach a device directly (DHT, local network, TCP); default: every one. Tunnels are not direct. */
  direct?: (key: string) => boolean;
  /** Tests: which computer this device is on (devices of one computer reach each other's workspaces over one link). Default: this one. */
  computer?: string;
  /** How long a device another one reaches is dialled before going through that one instead (tunnels). Default 20 s. */
  tunnelAfterMs?: number;
}

/** What a node joining a workspace (join.ts) takes on when it goes on as the workspace's device for its host. */
export type MemberOptions = Pick<NodeOptions, 'git' | 'branch' | 'log' | 'merges' | 'rooms' | 'data' | 'person' | 'vouched' | 'heldByServer' | 'present' | 'signing' | 'revokedFile' | 'personFile'>;

/** How long a device that connected may take to be let in (its hello, an invite link) before its link is closed (0071). */
const HELLO_MS = 60_000;

/** Where a connection is from, as limits count it (tcp.ts, addressGroup); '' where it cannot be said (0121). */
function addressOf(conn: unknown): string {
  const raw = (conn as { rawStream?: { remoteHost?: string; remoteAddress?: string } }).rawStream;
  const addr = raw?.remoteHost ?? raw?.remoteAddress ?? '';
  return addr ? addressGroup(addr) : '';
}

/**
 * What another device said, fit to log or show (0112): a string, no control
 * characters (no new lines, no terminal escapes, so no forged log lines), and
 * not long.
 */
export function saidByPeer(x: unknown, max = 200): string {
  // And no characters that turn text around (0121: U+202A–202E, U+2066–2069), which can make a log line read otherwise.
  const s = String(x ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
/**
 * A server's word for where its web side is (0268): an origin alone, `https://<domain>[:port]` (or plain HTTP on this
 * computer, for tests), nothing else; null if not one.
 */
export function webOriginOf(x: unknown): string | null {
  if (typeof x !== 'string' || x.length > 300) return null;
  let u: URL;
  try {
    u = new URL(x);
  } catch {
    return null;
  }
  const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  if ((u.protocol !== 'https:' && !local) || u.username || u.password || u.origin !== x) return null;
  return u.origin;
}

/** On a server, whose port anyone reaches (0112): a stranger's time to be let in, and how many may wait at once. */
const SERVER_HELLO_MS = 15_000;
const MAX_UNACCEPTED = 64;

/** The most devices of another kuraa version remembered (versions), so one that keeps connecting cannot grow it. */
const MAX_VERSIONS = 256;

/**
 * The most hellos taken from a device not let in yet (0225: a stranger's tens of thousands, each heard, in the moment
 * before its link closed): its first, the one with what shows it is in (prove), and what it says again as it learns
 * more meanwhile, twice over. Past them, the link is closed.
 */
const MAX_HELLOS_WAITING = 8;

/**
 * The most parts of records a welcome is said to come in (0615: welcome, parts), each MAX_RECORDS at the most: more
 * than a workspace at its limits needs (60,000 records). Said more, the welcome is taken with this many.
 */
const MAX_WELCOME_PARTS = 24;

/** How long a device found out of the workspace is kept connected, so it hears so first, before it is let go of (letGo). */
const LET_GO_MS = 1000;

export interface NodeEvents {
  /** A device's hello was accepted: it can be fetched from, and talked to. */
  accepted?(link: PeerLink): void;
  closed?(link: PeerLink): void;
  /** A device says its branches changed. */
  refs?(link: PeerLink): void;
  /** A message about rooms. */
  room?(link: PeerLink, m: Extract<ControlMessage, { type: 'room' }>): void;
  /** Work asked of this device, its answer, or a stop (0368, work.ts). */
  work?(link: PeerLink, m: Extract<ControlMessage, { type: 'work' | 'worked' | 'work-stop' }>): void;
  /** A seat's ask for its person's workspaces, or its answer (0467, yoursAsk.ts). */
  yours?(link: PeerLink, m: Extract<ControlMessage, { type: 'yours' | 'yours-answer' }>): void;
  /** A device of this workspace said what it offers to do (0368), in a hello. */
  offers?(link: PeerLink): void;
  /** Work whose result is a file, asked over a stream (0368: a render). */
  workStream?(link: PeerLink, ask: Record<string, unknown>, stream: Duplex): void;
  /** A component's device data as it happens on the device (deviceData.ts, 0319). */
  data?(link: PeerLink, shelf: string, frame: DataFrame): void;
  /** The answer of the device that let this one in, when joining; `fromServer`: a server's (0099), its copy to be checked. */
  welcome?(link: PeerLink, m: Extract<ControlMessage, { type: 'welcome' }>, fromServer?: boolean): void;
  /** The members changed (a device paired or removed). */
  members?(): void;
  /** A key revoked as lost or stolen (0454), the record taken from another device. */
  lost?(r: MemberRecord): void;
  /** A device turned this one away, saying why. */
  refused?(link: PeerLink, reason: string): void;
  /** Joining, this device is out of the workspace even with its own join counted: why (0099). */
  out?(why: string): void;
  /** A device does not hold these policy operations, asked for as its commits name them (gate.ts). */
  unheld?(link: PeerLink, ids: string[]): void;
  /** What is only shown of a device changed (0621): a server's health, or which devices one reaches (0121). */
  shown?(link: PeerLink): void;
}

export class PeerNode {
  readonly identity: Identity;
  /** Replaced when a joining node goes on as the workspace's device (becomeMember). */
  events: NodeEvents;
  ws!: WorkspaceIdentity;
  key!: KeyPair;
  name = '';
  readonly links = new Map<string, PeerLink>();
  private swarm: Hyperswarm | null = null;
  readonly bridge: GitBridge;
  /** Whom this device is for, and the key it signs with (self.ts). */
  private readonly self: Self;
  /** Letting a device in: by a link, one at a time; weighing what a stranger shows (admission.ts). */
  private readonly admission: Admission;
  /** What this device says to another: its hello, the link it shows, what shows it is in (hellos.ts). */
  private readonly hellos: Hellos;
  /** Who is in, passed on between devices (gossip.ts). */
  private readonly gossiping: Gossip;
  /** The workspace's base (0504): its policy settled, carried over the links let in. */
  private readonly keeping: BaseKeeper;
  /** Who may do what, as the records said when the members last changed (access.ts). */
  private readonly access: Access;
  /** Git between this device and the others: serving, fetching, and the room on the disk (transfer.ts). */
  private readonly transfer: GitTransfer;
  // Kept for the firewall, which must answer at once; and for links let in before their device was out (isOut).
  private removedKeys = new Set<string>();
  /**
   * Of those, devices out only because their own person revoked their key (0433: Identity.mayComeBack): not turned
   * away before their hello, which may show a new key their person vouched for, but out until it does.
   */
  private comingBack = new Set<string>();
  /** Links of devices out of the workspace, to be closed in a moment (letGo). */
  private readonly lettingGo = new WeakSet<PeerLink>();
  private closing = false;
  /** The topics this device is on, chosen again as they change (announcing.ts). */
  private readonly announcing: Announcing;
  /** The topics this device is on (by hex), as the tests look at them. */
  private get discoveries(): Map<string, { d: Discovery; client: boolean }> {
    return this.announcing.discoveries;
  }
  /** What this device's network is like, and the relays (network.ts). */
  private readonly net: NetworkView;
  /** Finding the workspace's devices again: dialling, lookups, presence (reach.ts). */
  private readonly reaching: Reaching;
  /** Devices being dialled, until they are let be (reach.ts, dial): as the tests look at them. */
  private get dialling(): Map<string, NodeJS.Timeout> {
    return this.reaching.dialling;
  }
  /** Devices met that speak another protocol (PROTOCOL), and which: they do not sync until updated. */
  readonly versions = new Map<string, number>();
  /**
   * The release of kuraa each member's device last said it runs (0155), as its hello said it: shown, never
   * acted on but as versionNews says. A member's alone (anyone can say hello), so it is as long as the members.
   */
  readonly releases = new Map<string, string>();
  /** Taking connections over TCP and saying where on the local network (transport.ts), once started. */
  private local: LocalTransport | null = null;
  /** The local network (lan.ts): how this device says where it is. */
  private get lan() {
    return this.local?.lan ?? null;
  }
  /** Taking connections over TCP (tcp.ts): the process's port, and how to stop. */
  private get tcp() {
    return this.local?.tcp ?? null;
  }
  /** Hyperswarm and its DHT node, as a transport: let go of and taken up again with the app (0360). */
  private readonly swarmTransport: Transport = {
    name: 'the DHT',
    suspend: async () => {
      await this.swarm?.suspend();
    },
    resume: async () => {
      const started = Date.now();
      await this.swarm?.resume({ log: (m) => this.o.log(`peers: resuming, ${Date.now() - started} ms: ${m}`) });
    },
    close: async () => {
      await this.swarm?.destroy();
    },
  };
  /** The ways devices reach this one (0249, 0360): the local network first, as it comes back at once. */
  private transports(): Transport[] {
    return [...(this.local ? [this.local] : []), this.swarmTransport];
  }
  /** Connections of this layer's own: on the local network, over TCP, tunnels once open (connections.ts). */
  private readonly connections: Connections;
  /** Tunnels through and to the devices here (tunnels.ts). */
  private readonly tunnels: Tunnels;
  /** What this device remembers of the others between runs (hints.ts). */
  private readonly hintsStore: HintsStore;
  /** The hints as they are now: read and changed in place here, kept by the store. */
  private get hints(): Hints {
    return this.hintsStore.data;
  }

  /** What this device offers to do (0368), as its hello says: set by its host's peers (sayOffers). */
  private offered: Offer[] = [];
  /** What each link's device was last told this one offers, in a hello. */
  private readonly offersSent = new WeakMap<PeerLink, unknown>();

  /** A hello for a link's device, sent, noting what it said this device offers. */
  private sendHello(link: PeerLink): Promise<void> {
    return this.helloFor(link).then((h) => {
      this.offersSent.set(link, (h as { offers?: unknown }).offers);
      link.send(h);
    });
  }

  /** Where this device can be woken (0400), as its hello says: as it was when these peers started, then set by its hub (sayWake). */
  private wakeAt: WakeAddress | null;
  /** The phones this device may wake (0400), as their hellos said. */
  private readonly wakes = new Wakes({
    kept: () => this.hints.wakes,
    save: () => this.hintsStore.save(),
    log: (m) => this.logUnlessClosing(new Error(m)),
  });

  /**
   * Where this device can be woken changed (0400): said again to every device it is paired with. Null: woken no more
   * (0402: its person signing out), which each forgets as it hears. Settles once each hello is sent.
   */
  sayWake(wake: WakeAddress | null): Promise<void> {
    const w = wake && readWake(wake);
    if (JSON.stringify(w) === JSON.stringify(this.wakeAt)) return Promise.resolve();
    this.wakeAt = w;
    const sent = [...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => this.sendHello(l).catch((e: Error) => this.logUnlessClosing(e)));
    return Promise.all(sent).then(() => undefined);
  }

  /** What this device offers changed (0368): said again to every device it is paired with, if it differs. */
  sayOffers(offers: Offer[]): void {
    if (sameOffers(this.offered, offers)) return;
    this.offered = offers;
    for (const l of this.links.values()) if (l.accepted && !l.closed) void this.sendHello(l).catch((e: Error) => this.logUnlessClosing(e));
  }

  /**
   * What another device of the workspace offers to do (0368): as its hello says, connected; else as it last said,
   * with when; null where it never said.
   */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    const link = this.links.get(key);
    if (link?.accepted && !link.closed && Array.isArray(link.hello?.offers)) return { offers: readOffers(link.hello.offers), at: Date.now(), live: true };
    const heard = this.hints.offers[key];
    return heard ? { ...heard, live: false } : null;
  }

  constructor(private readonly o: NodeOptions, events: NodeEvents = {}) {
    this.events = events;
    this.wakeAt = readWake(o.wake?.() ?? null);
    this.identity = new Identity(o.git, o.stateDir);
    this.identity.present = o.present?.signer ?? null;
    // Whom this device is for and its signing key, and what they reach of this node (becomeMember replaces options).
    this.self = new Self({
      identity: this.identity,
      git: () => this.o.git,
      log: (m) => this.o.log(m),
      name: () => this.name,
      person: () => this.o.person,
      personMade: () => this.o.personMade?.(),
      vouched: () => this.o.vouched,
      signing: () => this.o.signing,
      revokedFile: () => this.o.revokedFile,
      personFile: () => this.o.personFile,
      heldByServer: () => this.o.heldByServer,
      present: () => this.o.present,
      branchTips: () => this.branchTips(),
    });
    // Letting a device in, and what it reaches of this node.
    this.admission = new Admission({
      identity: this.identity,
      closing: () => this.closing,
      myKey: () => this.myKey,
      workspace: () => this.ws.id,
      can: (device, cap) => this.can(device, cap),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
    // What this device says to another, and what saying it reaches of this node.
    this.hellos = new Hellos({
      identity: this.identity,
      ws: () => this.ws,
      myKey: () => this.myKey,
      name: () => this.name,
      git: () => this.o.git,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      merges: () => this.o.merges,
      rooms: () => this.o.rooms !== false,
      dataRefs: () => this.dataRefs(),
      relays: () => this.o.relays,
      spaceHeads: (device, listed) => this.access.spaceHeads(device, listed),
      hintsFrom: (device) => this.access.hintsFrom(device),
      relayOffered: () => this.relayOffered,
      relayPublic: () => this.relayPublic,
      publicAddress: () => this.publicAddress,
      dhtAddress: () => this.dhtAddress,
      heads: () => this.heads(),
      signingKeyNow: () => this.signingKeyNow(),
      turnedAway: (link) => this.turnedAway.has(link),
      offers: () => this.offered,
      wake: () => this.wakeAt,
    });
    // Who is in, passed on between devices, and what it reaches of this node.
    this.gossiping = new Gossip({
      closing: () => this.closing,
      myKey: () => this.myKey,
      workspace: () => this.ws.id,
      links: () => this.links,
      identity: this.identity,
      git: () => this.o.git,
      dataRefs: () => this.dataRefs(),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
      isOut: (key) => this.removedKeys.has(key),
      joining: () => !!this.o.joining,
      joinedIn: () => this.joinedIn,
      close: () => this.close(),
      dial: (key) => this.dial(key),
      letGo: (link) => this.letGo(link),
      secretChanged: () => this.secretChanged(),
      lost: (r) => this.events.lost?.(r),
      keyEvents: async () => {
        if (await this.self.followLog()) void this.membersChanged().catch(() => undefined);
      },
      refresh: () => this.refresh(),
      retopic: () => this.retopic(),
      heads: () => this.heads(),
      helloFor: (link, same) => this.helloFor(link, same),
      members: () => this.events.members?.(),
    });
    this.keeping = new BaseKeeper({
      identity: this.identity,
      stateDir: o.stateDir,
      self: () => this.myKey,
      changed: (before, taken) => this.gossiping.changed(before, taken),
      links: () => [...this.links.values()].filter((l) => l.accepted && l.hello?.workspace === this.ws.id),
      log: (m) => this.o.log(m),
    });
    // The topics this device is on, and what choosing them reaches of this node.
    this.announcing = new Announcing({
      swarm: () => this.swarm,
      closing: () => this.closing,
      ws: () => this.ws,
      joinTopic: () => this.o.joinAs?.topic,
      joining: () => !!this.o.joining,
      identity: this.identity,
      signingKeyNow: () => this.signingKeyNow(),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
      membersChanged: () => this.membersChanged(),
      sayOnLan: () => this.lan?.say(true),
    });
    // What this device's network is like, and the relays.
    this.net = new NetworkView({
      dht: () => this.swarm?.dht,
      links: () => this.links,
      workspace: () => this.ws.id,
      hints: () => this.hints,
      relays: () => this.o.relays,
      publicAddressOption: () => this.o.publicAddress,
      dhtPort: () => this.o.dhtPort,
      serveDht: () => this.o.serveDht,
      tcp: () => this.tcp,
      onLan: () => !!this.lan,
    });
    // Finding the devices again, and what it reaches of this node.
    this.reaching = new Reaching({
      swarm: () => this.swarm,
      closing: () => this.closing,
      myKey: () => this.myKey,
      workspace: () => this.ws.id,
      links: () => this.links,
      identity: this.identity,
      hints: () => this.hints,
      log: (m) => this.o.log(m),
      dialMs: () => this.o.dialMs,
      lookupsMs: () => this.o.lookupsMs ?? (this.o.savingBattery?.() ? [...SAVING_BATTERY.lookupsMs] : undefined),
      tunnelAfterMs: () => this.o.tunnelAfterMs,
      dialKnown: () => this.connections.dialKnown(),
      sayOnLan: () => this.lan?.say(true),
      live: (key) => this.live(key),
      tunnelTo: (key, via) => this.tunnelTo(key, via),
      discoveries: () => this.discoveries,
      retopic: () => this.retopic(),
    });
    // Connections of this layer's own, and what they reach of this node.
    this.connections = new Connections({
      myKey: () => this.myKey,
      key: () => this.key,
      closing: () => this.closing,
      links: () => this.links,
      identity: this.identity,
      hints: () => this.hints,
      swarm: () => this.swarm,
      refuse: (key) => this.refuse(key),
      isOut: (key) => this.removedKeys.has(key),
      direct: (key) => this.o.direct?.(key),
      connected: (conn) => this.connected(conn),
      log: (m) => this.o.log(m),
    });
    // Tunnels through and to the devices here, and what they reach of this node.
    this.tunnels = new Tunnels({
      computer: () => this.computer,
      myKey: () => this.myKey,
      key: () => this.key,
      ws: () => this.ws,
      closing: () => this.closing,
      links: () => this.links,
      identity: this.identity,
      isOut: (key) => this.removedKeys.has(key),
      refuse: (key) => this.refuse(key),
      live: (key) => this.live(key),
      ownDialling: () => this.connections.ownDialling,
      ownOpened: (stream, kind, done, expect, also) => this.connections.ownOpened(stream, kind, done, expect, also),
    });
    // What this device remembers of the others, and what it reaches of this node.
    this.hintsStore = new HintsStore({
      stateDir: () => this.o.stateDir,
      log: (m) => this.o.log(m),
      dht: () => this.swarm?.dht,
    });
    // Who may do what, and what it reaches of this node, read as it is when asked (becomeMember replaces options).
    this.access = new Access({
      git: () => this.o.git,
      myKey: () => this.myKey,
      identity: this.identity,
      closing: () => this.closing,
      sayHealth: () => this.transfer.sayHealth(),
    });
    // What git serving and fetching reach of this node, read as it is when they ask (becomeMember replaces options).
    this.transfer = new GitTransfer({
      git: () => this.o.git,
      dir: () => this.o.dir,
      log: (m) => this.o.log(m),
      closing: () => this.closing,
      links: () => this.links,
      myKey: () => this.myKey,
      binDir: () => this.bridge.binDir,
      isOut: (device) => this.isOut(device),
      can: (device, cap) => this.can(device, cap),
      hintsFrom: (device) => this.access.hintsFrom(device),
      hiddenRefs: (device) => this.access.hiddenRefs(device),
      webOrigin: () => this.o.webOrigin ?? null,
      linkTo: async (remote) => {
        const member = (await this.identity.remotes()).find((m) => m.name === remote);
        return member ? this.links.get(member.key) : undefined;
      },
    }, o.maxFetchBytes);
    this.bridge = new GitBridge({
      stateDir: o.stateDir,
      // As much as it may, but never past the room on the disk less what is kept free (0121).
      maxBytes: () => this.transfer.maxBytes(),
      log: (m) => this.o.log(m),
      open: (key, service, protocol) => {
        const link = this.links.get(key);
        if (!link?.accepted) return `the device ${key.slice(0, 8)}… is not connected`;
        return link.openGit(service, protocol);
      },
    });
  }

  /** How far the workspace's policy has settled here (0504), null with no base yet. */
  get settling(): Settling | null {
    return this.keeping.settling;
  }

  /** Begin settling again, in a new base carrying on from this one (0504, step 4): the owner's. */
  settleAgain(): Promise<void> {
    return this.keeping.beginAgain();
  }

  get myKey(): string {
    return this.key.publicKey.toString('hex');
  }

  /** Which computer this device is on (tests run several in one process). */
  private get computer(): string {
    return this.o.computer ?? 'this';
  }

  /** This computer's DHT node, where members can start from it (network.ts, dhtAddress). */
  private get dhtAddress(): string | null {
    return this.net.dhtAddress;
  }

  /** Start, as a device of the workspace this repository belongs to; `found` makes it one if it is not yet. */
  async start(found: boolean): Promise<void> {
    const ws = await this.identity.workspace();
    const joinAs = this.o.joinAs;
    if (!ws && !found && !joinAs) throw new Error('This repository is not a workspace shared between devices yet');
    // Joining by a link without the secret: the workspace is known by its id until the welcome brings the secret.
    this.ws = ws ?? (joinAs ? { id: joinAs.id, secret: '', forkedFrom: joinAs.forkedFrom } : await this.identity.found());
    this.key = await this.identity.deviceKey();
    // Named for every workspace at once (0332): this one takes it, if it had another (renamed while it was closed).
    if (this.o.deviceName && this.o.deviceName !== (await this.identity.deviceName())) await this.identity.setDeviceName(this.o.deviceName);
    this.name = await this.identity.deviceName();
    // Whose this device is: said in this workspace, with their signature. A computer with no identity yet is given one (0066).
    await this.self.ensurePerson();
    await this.self.syncPerson();
    // The policy written down, if there is none: a workspace made now has its own genesis; one this
    // device was in from before, everyone an admin. A device joining writes none: it takes the workspace's.
    if (!ws && found && !joinAs) await this.self.ensureGenesis(true);
    else if (ws && !this.o.joining) await this.self.ensureGenesis(false);
    // Links this device revoked, or made and expired, unlinked in the policy, where their grants could still let someone in.
    if (ws && !this.o.joining) await this.identity.unlinkStale(await this.signingKeyNow()).catch((e: Error) => this.o.log(`peers: could not unlink old invite links: ${e.message}`));
    // What the records say, applied, in case a record was kept and this device stopped before applying it.
    await this.identity.reconcile();
    this.gossiping.told(await this.identity.records());
    await this.refresh();
    // Out of the workspace already (removed, or its person taken out): it no longer syncs, so it looks for no one,
    // as when it takes the record of it (takeRecords). Every device would turn it away, for as long as it ran (0138).
    if (!joinAs && !this.o.joining && (await this.identity.removed()).includes(this.myKey)) {
      this.o.log('peers: this device is out of the workspace (removed, or its person taken out); not syncing');
      await this.close();
      return;
    }
    // The workspace's base, opened, or made on its owner's device (0504): not waited for.
    this.keepBase();
    await this.bridge.start();
    await this.hintsStore.read();
    if (this.closing) return;
    this.tunnels.register();
    // The process's DHT node, shared with every other workspace's swarm (dht.ts); this workspace's own key.
    const dhtOptions = { port: this.o.dhtPort, ephemeral: this.o.serveDht === false ? true : undefined };
    const dht = await useDht(this.o.bootstrap?.map(bootstrapNode), dhtOptions);
    // A fixed port asked for and taken by something else: the DHT node is on another, which members told of the one
    // asked for will not find (0099). Said, so whoever runs it can see why.
    const on = (dht as unknown as { address?: () => { port?: number } | null }).address?.()?.port;
    if (this.o.dhtPort && on && on !== this.o.dhtPort) this.o.log(`peers: UDP port ${this.o.dhtPort} is taken by something else: the DHT node is on ${on} instead`);
    // Closed meanwhile: close() found no swarm to destroy, so this lets go of the node.
    if (this.closing) return void (await dht.destroy());
    this.swarm = new Hyperswarm({
      keyPair: this.key,
      dht,
      // A device connected on the local network or over TCP is not connected to again through the DHT.
      // Hyperswarm bans whomever this refuses, for good: a device let go of when its link closes (unban).
      firewall: (remote) => {
        const key = remote.toString('hex');
        return this.refuse(key) || this.connections.keepsOwn(key) || this.o.direct?.(key) === false;
      },
      relayThrough: (force) => this.net.relayFor(force),
      // A server connects to every member of a workspace, and strangers can connect to it (0112): more than the 64 a
      // device's swarm keeps, so connections no one lets in yet do not stop it reaching members.
      ...(this.o.maxPeers ? { maxPeers: this.o.maxPeers } : {}),
    });
    if (this.o.offerRelay !== false) {
      // Offered once it is up, never waited for: on a network that blocks the DHT (a school's, say) it takes
      // minutes to give up, and the workspace (and the app's window) would wait as long to open.
      void useRelay(this.o.bootstrap?.map(bootstrapNode), dhtOptions).then(async (r) => {
        if (this.closing) await r.release();
        else this.net.offer(r);
      }, (e: Error) => this.o.log(`peers: no relay offered: ${e.message}`));
    }
    if (this.closing) return;
    this.swarm.on('connection', (conn) => this.connected(conn));
    // Just started: this device dials the others, found by the topic and directly (the others do not
    // know it is back). Hyperswarm looks the topic up again when the network changes; so does this, on its schedule.
    // The members, and, for a fork, the devices of the workspace it came from (0072).
    for (const m of await this.devicesToDial()) this.dial(m.key);
    for (const k of joinAs?.dial ?? []) this.dial(k);
    await this.retopic();
    if (this.closing) return;
    // A port of 0 is any free one (0099), asked for as any other is.
    if (this.o.lan !== false || this.o.peerPort !== undefined) await this.startTcp();
    if (this.closing) return;
    // Servers this device knows take TCP: for when the DHT cannot be reached (and joining, the link's).
    await this.connections.dialKnown();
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
    this.swarm.dht.on('network-change', () => {
      this.lan?.say(true);
      this.lookAgain();
    });
    // What this network is like is learned after starting: the relay offered, and how good, follows it.
    let relaySaid = this.relayOffered + String(this.relayPublic);
    this.swarm.dht.on('network-update', () => {
      const now = this.relayOffered + String(this.relayPublic);
      if (now === relaySaid) return;
      relaySaid = now;
      for (const l of this.links.values()) if (l.accepted) void this.helloFor(l).then((h) => l.send(h), (e: Error) => this.logUnlessClosing(e));
    });
    // The other workspaces of this computer that devices connected here share with it: over the same links.
    this.tunnels.sayAlsoToOthers();
    this.lookAgain();
    this.o.log(`peers: this device is ${this.name} (${this.myKey.slice(0, 8)}…) in workspace ${this.ws.id.slice(0, 8)}…`);
  }

  /** Dial a device for a while (reach.ts, dial): as the node and the tests ask. */
  private dial(key: string): void {
    this.reaching.dial(key);
  }

  /**
   * The devices to meet, the one seen here last first, those never seen last: Hyperswarm connects three at a time, in
   * the order they are dialled, and a device that is away takes a slot for a second or two before it is given up on
   * (0327: a phone's round in the background waited behind two away devices for the one online, seen a moment before).
   */
  private async devicesToDial(): Promise<Member[]> {
    const seen = (m: Member) => this.hints.seen[m.key] ?? 0;
    return (await this.identity.devicesToMeet()).sort((a, b) => seen(b) - seen(a));
  }

  /** Look the workspace up again on the schedule, from its start (reach.ts, lookAgain). */
  private lookAgain(): void {
    this.reaching.lookAgain();
  }

  /** The port this process takes TCP connections on, once it does (tcp.ts): for a seat on this computer to dial (0170). */
  get tcpPort(): number | null {
    return this.tcp?.port ?? null;
  }

  /**
   * Take connections over TCP (tcp.ts): on the local network, where this device
   * says it is (lan.ts), and from anywhere on a server's --peer-port. Encrypted
   * and checked with this device's key, as the DHT's connections are.
   */
  private async startTcp(): Promise<void> {
    this.local = new LocalTransport({
      key: this.myKey,
      port: this.o.peerPort,
      lan: this.o.lan !== false,
      accept: (sock, settled) => this.connections.tcpAccept(sock, settled),
      keys: () => this.announcing.lanKeys,
      found: (key, host, p) => this.connections.lanFound(key, host, p),
      log: (m) => this.o.log(m),
    });
    // Closed meanwhile (0071: nothing of a device outlives its closing): close() lets go of what it took (transport.ts).
    await this.local.start();
  }

  /** Let Hyperswarm connect to a device again (connections.ts, unban): when a link closes, and as the tests ask for it. */
  private unban(key: string): void {
    this.connections.unban(key);
  }

  /** A link to the device, not closed. */
  private live(key: string): boolean {
    return this.connections.live(key);
  }

  // Tunnels: another device's connection, carried on a link (tunnels.ts) -----------

  /** Go through `via` to a device (tunnels.ts, tunnelTo). */
  tunnelTo(key: string, via: PeerLink, also = false): void {
    this.tunnels.tunnelTo(key, via, also);
  }

  /** A tunnel from another device has reached this one: a link like any other, once it proves it is `from`. */
  tunnelArrived(from: string, stream: Duplex, also = false): void {
    this.tunnels.tunnelArrived(from, stream, also);
  }

  /** Tell a device connected here which of this computer's other workspaces this computer is in (tunnels.ts, sayAlso). */
  sayAlso(link: PeerLink): void {
    this.tunnels.sayAlso(link);
  }

  /** Be on the topics this device should be on, and on no others (announcing.ts, retopic). */
  retopic(): Promise<void> {
    return this.announcing.retopic();
  }

  /** The workspace's secret on file now (a record made it anew): the topics follow it. */
  private async secretChanged(): Promise<void> {
    const ws = await this.identity.workspace();
    if (!ws || ws.secret === this.ws.secret) return;
    this.ws = ws;
    this.o.log('peers: the workspace\'s secret was made anew; finding the devices by the new one');
    await this.retopic();
  }

  /**
   * Make the workspace's secret anew (Peers.removeDevice: a device removed knew
   * the old one) and go on by it; the members get it with the records, and a
   * removed device never does (membersChanged).
   */
  async newSecret(): Promise<void> {
    await this.identity.newSecret();
    await this.secretChanged();
  }

  /** Members not connected here that a device connected here says it is connected to. */
  through(key: string): PeerLink[] {
    return this.reaching.through(key);
  }

  /** The relay this device offers members, if it does (network.ts, relayOffered). */
  get relayOffered(): string | null {
    return this.net.relayOffered;
  }

  /** Whether the relay offered is on a public address (no router in the way): the best kind. */
  get relayPublic(): boolean {
    return this.net.relayPublic;
  }

  /** Where others reach this device over TCP, as said (with peerPort for a host given alone); null if nowhere. */
  get publicAddress(): string | null {
    return this.net.publicAddress;
  }

  /** Each server's web side as it last said (0268), by its device: what is kept in the repository's settings, up to date. */
  private readonly serverWeb = new Map<string, string | null>();

  /** The web sides of the workspace's servers (0268), as each last said: where its pages published are. */
  async serverWebOrigins(): Promise<{ device: string; web: string }[]> {
    const said = await this.o.git.settingsMatching('^kuraa-server\\..*\\.web$');
    const out: { device: string; web: string }[] = [];
    for (const [name, value] of said) {
      const device = /^kuraa-server\.([0-9a-f]{64})\.web$/.exec(name)?.[1];
      const web = webOriginOf(value);
      if (device && web && this.isServerDevice(device)) out.push({ device, web });
    }
    return out.sort((a, b) => (a.web < b.web ? -1 : a.web > b.web ? 1 : 0));
  }

  /**
   * What an invite link made here says about reaching the workspace, besides
   * the DHT (invite.ts, hints): relays named (here or by members), and servers
   * that take TCP, this one's or members', as `key@host:port`. A device joining
   * from a network the DHT cannot cross, or both ends on hard networks, gets in
   * through them.
   */
  async linkHints(): Promise<{ relays: string[]; tcp: string[] }> {
    const tcp: string[] = [];
    if (this.publicAddress) tcp.push(`${this.myKey}@${this.publicAddress}`);
    const members = new Set((await this.identity.members()).map((m) => m.key));
    for (const [key, addresses] of Object.entries(this.hints.tcp)) if (members.has(key)) for (const a of addresses) tcp.push(`${key}@${a}`);
    return { relays: [...new Set([...(this.o.relays ?? []), ...this.hints.relays])].filter(isRelayKey).slice(0, 4), tcp: tcp.slice(0, 4) };
  }

  /** How a device is connected here, if it is. */
  via(key: string): Via | null {
    const link = this.links.get(key);
    if (!link?.accepted || link.closed) return null;
    return this.connections.kindOf(link.conn) ?? 'internet';
  }

  /** When a device was last connected here (ms since 1970), if ever (kept between runs). */
  lastSeen(key: string): number | null {
    return this.hints.seen[key] ?? null;
  }

  /** When a device last held this device's latest work (ms since 1970, 0551), if ever (kept between runs). */
  lastSynced(key: string): number | null {
    return this.hints.synced[key] ?? null;
  }

  /** That a device holds this device's latest work now (0551); `last`, as its link closes. */
  noteSynced(key: string, last = false): void {
    if (!this.removedKeys.has(key)) this.hintsStore.noteSynced(key, Date.now(), last);
  }

  /** What this computer's network is like, as far as connecting goes (network.ts, network). */
  network(): { kind: 'starting' | 'open' | 'router' | 'hard' | 'unreachable'; tcp: string | null; lan: boolean } {
    return this.net.network();
  }

  /** Whether this computer is behind a router that changes its port for each connection (network.ts, slowNetwork). */
  get slowNetwork(): boolean {
    return this.net.slowNetwork;
  }

  /**
   * Joining is over (join.ts): go on as this workspace's device for good, for
   * its host, on the connections the join made. Starting again instead would
   * mean connecting to every device anew, which on a network that is slow to
   * connect through takes as long as the join did. Devices already let in are
   * told to `events` as if they had just been; those that said hello while this
   * device was being let in are answered now, as a member.
   */
  async becomeMember(o: MemberOptions, events: NodeEvents): Promise<void> {
    Object.assign(this.o, o, { joining: false, copying: false, ticket: undefined });
    this.events = events;
    await this.self.syncPerson();
    // The members the join learned of: just paired, so dialled.
    for (const m of await this.identity.members()) this.dial(m.key);
    // How it merges, and the records, which the join's hello did not carry.
    await this.membersChanged();
    for (const link of [...this.links.values()]) {
      if (link.accepted) events.accepted?.(link);
      else if (link.hello) await this.hello(link, link.hello);
    }
    this.reaching.tellPresence();
    await this.retopic();
    this.lookAgain();
  }

  /** The commits this device's branches, and the spaces it holds, are at: a cutoff's heads (0066). */
  branchTips(): Promise<string[]> {
    return branchTips(this.o.git);
  }

  /** This computer's person's key, if it keeps one (self.ts, person). */
  person(): Promise<Person | null> {
    return this.self.person();
  }

  /** The workspace's policy, and who this device is to it (self.ts, policy). */
  policy(): Promise<{ policy: import('./policy.js').Policy; me: string | null }> {
    return this.self.policy();
  }

  /** Whom this computer is for, by their identity (self.ts, me). */
  me(): Promise<{ id: string; name: string } | null> {
    return this.self.me();
  }

  /** This computer's signing key, for its person (self.ts, signingKeyNow). */
  signingKeyNow(): Promise<KeyPair> {
    return this.self.signingKeyNow();
  }

  /**
   * The key the commits made here are signed with (0035): this computer's
   * signing key for its person, vouched for by their identity if this computer
   * keeps it. A host is one person, whoever edits through it.
   */
  async signingKey(): Promise<KeyPair> {
    if (await this.self.syncPerson()) void this.membersChanged().catch(() => undefined);
    return this.signingKeyNow();
  }

  /** Whether a device's person may change a file, by the workspace's write rules (access.ts, mayWrite). */
  mayWrite(device: string, path: string): boolean {
    return this.access.mayWrite(device, path);
  }

  /** Whether a device (this one too) is a server's, as the policy said when the members last changed (0099). */
  isServerDevice(device: string): boolean {
    return this.access.isServerDevice(device);
  }

  /**
   * The servers of this workspace that a release speaking `release` would no longer sync with, and that will not follow
   * it on their own (0293): each a server still, as the workspace's records say, that last said it does not update
   * itself, and whose protocols do not meet the release's (by this workspace's rules, 0121). A server never heard
   * from since this release is not known, and not listed.
   */
  async serversLeftBehind(release: { protocol: number; min: number }): Promise<{ key: string; name: string; release: string | null }[]> {
    const rules = this.access.policy?.rulesVersion ?? 12;
    const members = await this.identity.members();
    const out: { key: string; name: string; release: string | null }[] = [];
    for (const [key, s] of Object.entries(this.hints.servers)) {
      const member = members.find((m) => m.key === key);
      if (!member || this.removedKeys.has(key) || !this.isServerDevice(key) || s.updatesItself) continue;
      if (protocolsMeet(release, { protocol: s.protocol, min: s.min }, rules)) continue;
      out.push({ key, name: member.name, release: s.release });
    }
    return out;
  }

  /** What a device does by its kind (0121: Policy.can), as the records said when the members last changed. */
  can(device: string, cap: Capability): boolean {
    return this.access.can(device, cap);
  }

  /** Whose a device is (its person's identity ID; a server's key, for a server's: 0099), as the records said when the members last changed; null if no one's known. */
  personOfDevice(device: string): string | null {
    return this.access.personOfDevice(device);
  }

  /** Whether a device's person may read a space: yes, no, or not known here yet (access.ts, spaceAccess). */
  spaceAccess(device: string, space: string): 'read' | 'no' | 'unknown' {
    return this.access.spaceAccess(device, space);
  }

  /** Whether a device's person may read a file of a space (null: the workspace's own, which anyone in it reads) (0066). */
  mayReadSpace(device: string, space: string | null): boolean {
    return this.access.mayReadSpace(device, space);
  }

  /**
   * Whether a device is out of the workspace (0072: removed, its key dropped or
   * revoked, or its person taken out), as the records said when the members last
   * changed. Its link, if it was let in before, is being let go of (letGo):
   * meanwhile nothing is served to it, sent it, or taken from it, but the
   * records saying it is out.
   */
  isOut(device: string): boolean {
    return this.removedKeys.has(device);
  }

  /**
   * A link of a device out of the workspace: closed in a moment (LET_GO_MS), so it
   * hears first that it is out (one reached only through this device would never
   * hear otherwise); once only, however often its removal is said.
   */
  private letGo(link: PeerLink): void {
    if (this.lettingGo.has(link)) return;
    this.lettingGo.add(link);
    setTimeout(() => link.close(), LET_GO_MS).unref();
  }

  /** Read the removed devices again (after a change), and tell git which keys sign for which devices. */
  async refresh(): Promise<void> {
    this.removedKeys = new Set(await this.identity.removed());
    // Out only by their own person's revocation (0433): Hyperswarm may connect to them again, which it banned while
    // its firewall refused them, so a device that signs with a new key now can show it.
    const before = this.comingBack;
    this.comingBack = await this.identity.mayComeBack();
    for (const k of this.comingBack) if (!before.has(k) && !this.live(k)) this.unban(k);
    // What is remembered of removed devices: let go of.
    let pruned = false;
    for (const k of this.removedKeys) {
      if (k in this.hints.seen || k in this.hints.synced || k in this.hints.tcp || k in this.hints.servers) pruned = true;
      delete this.hints.seen[k];
      delete this.hints.synced[k];
      delete this.hints.tcp[k];
      delete this.hints.servers[k];
    }
    if (pruned) this.hintsStore.save();
    await this.access.update().catch((e: Error) => this.o.log(`peers: could not read the workspace's policy: ${e.message}`));
    // The keys commits here are signed with, named by their person (or device), as git checks them.
    const signers: { name: string; key: string }[] = [];
    for (const d of [{ key: this.myKey, name: this.name }, ...(await this.identity.members())]) {
      const key = await this.identity.signingKeyOf(d.key);
      if (key) signers.push({ name: (await this.identity.personOf(key))?.name || d.name, key });
    }
    await writeAllowedSigners(this.o.git, join(this.o.stateDir, 'allowed_signers'), signers).catch((e: Error) => this.o.log(`peers: allowed signers: ${e.message}`));
  }

  /** Joining: let in, and in the workspace with its own join (welcomed); before, records saying it is out wait for that. */
  private joinedIn = false;

  /**
   * Whether to turn a device away before it says anything: a removed one. Only
   * devices that know the workspace's secret find it at all; any other device
   * not paired is turned away after its hello, unless it brings an invite link,
   * or shows it knows the secret and then what shows it is in (0136: prove).
   * Not one out only because its own person revoked its key (0433): it may show
   * a new key, as a device not known to be in does (hello).
   */
  private refuse(key: string): boolean {
    return this.closing || (this.removedKeys.has(key) && !this.comingBack.has(key));
  }

  private connected(conn: SwarmConnection): void {
    const key = conn.remotePublicKey.toString('hex');
    // Through the DHT: gone quiet (its keepalives stop) counts as gone, as for this layer's own (QUIET_MS).
    if (!this.connections.isOwn(conn)) (conn as unknown as { setTimeout?(ms: number): void }).setTimeout?.(QUIET_MS);
    this.links.get(key)?.close();
    // So many not let in yet at once (0112): past that, the one waiting longest makes way, as a device that is in is let in
    // at its hello, a moment after connecting.
    if (!this.o.joining) {
      // Not one that has said hello (0121): it is being let in (a join through a server takes a moment); of the rest, from
      // the address that holds the most places, the one waiting longest.
      const waiting = [...this.links.values()].filter((l) => !l.accepted && !l.closed && !l.hello);
      if (waiting.length >= MAX_UNACCEPTED) {
        const counts = new Map<string, number>();
        for (const l of waiting) counts.set(addressOf(l.conn), (counts.get(addressOf(l.conn)) ?? 0) + 1);
        const most = [...counts].sort((a, b) => b[1] - a[1])[0]![0];
        waiting.find((l) => addressOf(l.conn) === most)?.close();
      }
    }
    // Not let in a while after connecting (no hello, or none that lets it in): closed, not kept up by keepalives for good;
    // on a server, sooner.
    const helloTimer = setTimeout(() => {
      if (!link.accepted && !link.closed && !this.o.joining) link.close();
    }, this.can(this.myKey, 'exposed') ? SERVER_HELLO_MS : HELLO_MS);
    helloTimer.unref();
    const link: PeerLink = new PeerLink(conn, () => {
      clearTimeout(helloTimer);
      if (this.links.get(key) === link) this.links.delete(key);
      // Hyperswarm may connect to it again (its firewall refused it while this link was open).
      if (!this.closing && !this.live(key)) this.unban(key);
      if (!link.accepted || this.closing) return;
      this.hints.seen[key] = Date.now();
      this.hintsStore.save();
      this.events.closed?.(link);
      // Gone: the others hear it, and the workspace is looked up again on the schedule from its start.
      this.reaching.tellPresence();
      this.lookAgain();
    }, {
      // Joining: its welcome, and all its records, come from a device it has not let in yet (welcomed).
      beforeLetIn: this.o.joining ? Infinity : BEFORE_LET_IN,
      log: (m) => this.o.log(m),
    });
    this.links.set(key, link);
    // One message at a time, in the order sent: a room message never overtakes the hello before it. A device sending
    // faster than they are taken waits (link.ts, serve).
    link.serve((m) => this.message(link, m), (e) => this.o.log(`peers: ${e.message}`));
    link.onGit((service, protocol, stream) => this.serveGit(link, service, protocol, stream));
    link.onTunnel((ask, stream) => this.tunnels.tunnelAsked(link, ask, stream));
    // Work whose result is a file (0368), only between devices of this workspace, let in.
    link.onWork((ask, stream) => {
      if (link.accepted && link.hello?.workspace === this.ws.id && this.events.workStream) this.events.workStream(link, ask, stream);
      else stream.destroy();
    });
    // This device's hello goes first: nothing it says on this link (room messages, once it has let the
    // other in) may reach the other before it, or the other, not having let this one in yet, would drop it.
    link.said = this.sendHello(link).catch((e: Error) => this.o.log(`peers: ${e.message}`));
  }

  /**
   * A hello for a device (hellos.ts, helloFor): as the node sends it at connecting, after a change and once the
   * network is known, and as the tests ask for it.
   */
  private helloFor(link: PeerLink, same?: { heads: Record<string, string>; spaces: Ref[]; data: Record<string, string>; digest: string } | null, proving = false): Promise<ControlMessage> {
    return this.hellos.helloFor(link, same, proving);
  }

  /** This device's branches: name → commit. */
  async heads(): Promise<Record<string, string>> {
    const heads: Record<string, string> = {};
    for (const { name, oid } of await this.o.git.refs('refs/heads/')) heads[name.slice('refs/heads/'.length)] = oid;
    return heads;
  }

  /**
   * Whether a device merges differently from this one (another version of
   * kuraa, or other document types): only one of the two may then make the
   * merges between them. Unknown until it has said hello.
   */
  mergesDiffer(key: string): boolean {
    const hello = this.links.get(key)?.hello;
    return !!hello && hello.merges !== (this.o.merges ?? '');
  }

  private async message(link: PeerLink, m: ControlMessage): Promise<void> {
    await link.said;
    // Told to go (bye): nothing more it says is taken, in the moment before its link closes, but its own bye.
    if (this.turnedAway.has(link) && m.type !== 'bye') return;
    if (m.type === 'hello') {
      // Not let in yet: a few hellos at the most, each heard costing what it does (MAX_HELLOS_WAITING).
      if (!link.accepted) {
        const n = (this.hellosWaiting.get(link) ?? 0) + 1;
        this.hellosWaiting.set(link, n);
        if (n > MAX_HELLOS_WAITING) return link.close();
      }
      return this.hello(link, m);
    }
    if (m.type === 'welcome') {
      // In parts (0615): its records, and as many messages of them after it, taken together.
      const parts = Math.min(MAX_WELCOME_PARTS, typeof m.parts === 'number' && Number.isInteger(m.parts) && m.parts > 0 ? m.parts : 0);
      if (!parts || !this.o.joining || link.accepted) return this.welcomed(link, m);
      this.welcoming.set(link, { m, records: Array.isArray(m.records) ? [...m.records] : [], left: parts });
      return;
    }
    const welcoming = this.welcoming.get(link);
    if (welcoming) {
      // The rest of its welcome's records; once all have come (or anything else does), the welcome is taken.
      if (m.type === 'records' && Array.isArray(m.records)) welcoming.records.push(...m.records.slice(0, MAX_RECORDS));
      if (m.type === 'records' && --welcoming.left > 0) return;
      this.welcoming.delete(link);
      await this.welcomed(link, { ...welcoming.m, records: welcoming.records });
      if (m.type === 'records') return;
    }
    // Turned away, whether this device took the other in or not: a device joining has not yet (0072).
    if (m.type === 'bye') {
      // Logged from a device let in, or while joining (whoever turns this one away says why): not a stranger's words (0112).
      const reason = saidByPeer(m.reason);
      if (link.accepted || this.o.joining) this.o.log(`peers: ${saidByPeer(link.remote ?? link.hello?.name ?? link.key.slice(0, 8))} left: ${reason}`);
      this.events.refused?.(link, reason);
      link.close();
      return;
    }
    if (!link.accepted) return;
    // Out of the workspace since it was let in, and being let go of: only its asking for the records it lacks
    // answered, so it learns it is out (answerWant: never the secret); nothing else it says is taken.
    if (this.removedKeys.has(link.key) && m.type !== 'want') return;
    if (m.type === 'refs') {
      link.heads = readHeads(m.heads);
      link.spaces = readHeads(m.spaces);
      link.data = readData(m.data);
      if (link.heads) this.wakes.refs(link.key, link.heads);
      this.events.refs?.(link);
    }
    else if (m.type === 'room') this.events.room?.(link, m);
    else if (m.type === 'work' || m.type === 'worked' || m.type === 'work-stop') {
      // Work asked of this device, or answered (0368): only between devices of this workspace, let in.
      if (link.accepted && link.hello?.workspace === this.ws.id) this.events.work?.(link, m);
    }
    else if (m.type === 'yours' || m.type === 'yours-answer') {
      // A seat asking a computer of its person's for their workspaces, or answered (0467): only between devices of this workspace (your settings'), let in.
      if (link.hello?.workspace === this.ws.id) this.events.yours?.(link, m);
    }
    else if (m.type === 'data') {
      if (link.hello?.workspace === this.ws.id) this.events.data?.(link, m.shelf, m.frame);
    }
    else if (m.type === 'records') {
      if (link.hello?.workspace === this.ws.id && Array.isArray(m.records)) await this.takeRecords(link, m.records.slice(0, MAX_RECORDS));
      if (link.hello?.workspace === this.ws.id && Array.isArray(m.unheld)) {
        const ids = m.unheld.slice(0, 100).filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x));
        const held = new Set((await this.identity.records()).filter((r) => r.kind === 'policy').map((r) => r.subject));
        if (ids.length) this.events.unheld?.(link, ids.filter((id) => !held.has(id)));
      }
    }
    else if (m.type === 'ops') {
      if (link.hello?.workspace === this.ws.id && Array.isArray(m.ids)) await this.gossiping.asked(link, { ops: m.ids.slice(0, 100).filter((x): x is string => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)) });
    }
    else if (m.type === 'want') {
      if (link.hello?.workspace === this.ws.id && Array.isArray(m.have)) await this.gossiping.asked(link, { want: { have: m.have.slice(0, MAX_HAVE), reply: m.reply === true } });
    }
    else if (m.type === 'also') {
      if (Array.isArray(m.entries)) this.tunnels.heardAlso(link, m.entries);
    }
    else if (m.type === 'health') {
      // Only a server's word (0121): numbers shown in its view, nothing done by them; and where its web side is (0268).
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
      if (this.can(link.key, 'exposed')) {
        const web = webOriginOf(m.web);
        link.health = { freeBytes: num(m.freeBytes), lastFetch: num(m.lastFetch), lowOnSpace: m.lowOnSpace === true, web };
        this.events.shown?.(link);
        // Where its pages published are (0268), kept for when it is not connected.
        if (web !== this.serverWeb.get(link.key)) {
          this.serverWeb.set(link.key, web);
          const name = `kuraa-server.${link.key}.web`;
          await (web ? this.o.git.setSetting(name, web) : this.o.git.unsetSetting(name)).catch(() => undefined);
        }
      }
    }
    else if (m.type === 'present') {
      link.present = new Set((Array.isArray(m.keys) ? m.keys : []).filter((k): k is string => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k)));
      await this.reaching.reach();
      this.events.shown?.(link);
    }
  }

  private async hello(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    // Shown to know the workspace's secret, as only a device in it does (0136): it may be told who this one is.
    if (h.workspace === this.ws.id && belongs(this.ws.secret, link.key, this.myKey, h.belongs)) link.belongs = true;
    await this.heard(link, h);
    await this.hellos.prove(link, h);
  }

  /** Links this device said bye on: told nothing more (prove), and nothing more taken from (message). */
  private readonly turnedAway = new WeakSet<PeerLink>();
  /** A welcome in parts (0615), with its records so far, and how many parts are still to come. */
  private readonly welcoming = new WeakMap<PeerLink, { m: Extract<ControlMessage, { type: 'welcome' }>; records: unknown[]; left: number }>();
  /** Hellos taken from each link not let in yet (MAX_HELLOS_WAITING). */
  private readonly hellosWaiting = new WeakMap<PeerLink, number>();

  /** Signed records (records.ts): each taken if its signer may make it, whoever passed it on (gossip.ts, takeRecords). */
  private async takeRecords(link: PeerLink, records: unknown[]): Promise<void> {
    await this.gossiping.takeRecords(link, records);
    this.keepBase();
  }

  /** The base opened, or made, and given the records it lacks (0504): after records taken or made here. */
  private keepBase(): void {
    // Not while joining, nor copying: the host that starts after opens it (one program at a time holds a base).
    if (!this.closing && !this.o.joining && !this.o.copying) void this.keeping.ensure().catch((e: Error) => this.logUnlessClosing(e));
  }

  private async heard(link: PeerLink, h: Extract<ControlMessage, { type: 'hello' }>): Promise<void> {
    // Another version of what devices say: no syncing, and each says why (an older device, which
    // does not know of this, sees only that it was turned away). The newer one's kuraa is the one to have.
    // What a device says of its version is news only from one known to be in the workspace (0099: anyone can reach
    // a server's address and say anything), and once an hour at most, whatever it says.
    const inWorkspace = (await this.identity.members()).some((m) => m.key === link.key);
    // A device on a newer release: told, so this one may update sooner (speaking the same protocol, it need not).
    // Which release it runs, to show (0155): a member's, kept while this runs; one that says none (not a release) has none.
    if (inWorkspace) {
      if (typeof h.version === 'string' && isVersion(h.version)) this.releases.set(link.key, h.version);
      else this.releases.delete(link.key);
    }
    if (inWorkspace) heardRelease(h.version);
    // What it offers to do (0368), kept to say who could do what this device cannot, while it is away. Only where it
    // says (a hello to a device it is paired with).
    // Where it can be woken (0400), kept with the branches it says, from a hello to a device it is paired with (one
    // that says its branches); one that says none is not woken.
    if (inWorkspace && h.workspace === this.ws.id && h.heads !== undefined) this.wakes.heard(link.key, h.wake, readHeads(h.heads) ?? {});
    if (inWorkspace && h.workspace === this.ws.id && h.offers !== undefined) {
      this.hintsStore.noteOffers(link.key, h.offers);
      // Told once the hello is taken in (work waiting for a device that offers it: 0368, step 5).
      setTimeout(() => this.events.offers?.(link), 0);
    }
    const theirs = typeof h.protocol === 'number' && Number.isInteger(h.protocol) ? h.protocol : 1;
    const theirMin = typeof h.minProtocol === 'number' && Number.isInteger(h.minProtocol) && h.minProtocol <= theirs ? h.minProtocol : theirs;
    // A server of this workspace: what it runs, kept, whether or not the two sync (0293): an update of this device
    // that would leave it behind is warned of (serversLeftBehind).
    if (inWorkspace && h.workspace === this.ws.id && this.isServerDevice(link.key)) {
      const release = typeof h.version === 'string' && isVersion(h.version) ? h.version : null;
      this.hintsStore.noteServer(link.key, { protocol: theirs, min: theirMin, release, updatesItself: h.updatesItself === true });
    }
    // Another protocol, but one both speak, for rules this workspace is judged by (0121): synced, as the older speaks.
    const rules = this.access.policy?.rulesVersion ?? 12;
    if (theirs !== PROTOCOL && !protocolsMeet({ protocol: PROTOCOL, min: MIN_PROTOCOL }, { protocol: theirs, min: theirMin }, rules)) {
      const known = this.versions.get(link.key);
      this.versions.delete(link.key);
      this.versions.set(link.key, theirs);
      // The oldest forgotten: any device can say hello.
      if (this.versions.size > MAX_VERSIONS) this.versions.delete(this.versions.keys().next().value!);
      if (known !== theirs) this.o.log(`peers: ${saidByPeer(h.name ?? 'a device')} (${link.key.slice(0, 8)}…) runs ${theirs > PROTOCOL ? 'a newer' : 'an older'} kuraa; the two do not sync until ${theirs > PROTOCOL ? 'this one is' : 'it is'} updated`);
      if (theirs > PROTOCOL && inWorkspace) heardNewerProtocol(theirs, this.ws.id);
      link.send({ type: 'bye', reason: theirs > PROTOCOL ? 'this device runs an older kuraa: update it to sync' : 'the other device runs an older kuraa: update that one to sync' });
      this.turnedAway.add(link);
      setTimeout(() => link.close(), 100);
      return;
    }
    this.versions.delete(link.key);
    // Again, from a device already accepted: what it now knows of the members.
    if (link.accepted) {
      // Out since it was let in: nothing it now says is taken, and it is let go of (letGo), whoever took it out.
      if (this.removedKeys.has(link.key)) return this.letGo(link);
      // A device is let in as one workspace's, or a related one's: it does not become another's (0071).
      if (h.workspace !== link.hello?.workspace) return link.close();
      const before = JSON.stringify([link.heads, link.spaces, link.hello?.servesGit]);
      link.hello = h;
      link.heads = readHeads(h.heads);
      link.spaces = readHeads(h.spaces);
      link.data = readData(h.data);
      if (h.workspace === this.ws.id && this.access.hintsFrom(link.key)) this.hintsStore.noteHints(link.key, h);
      if (h.workspace === this.ws.id) await this.gossiping.asked(link, { gossip: true });
      // Its branches or the spaces this device may read changed (it may have been let read one): fetched (0071). And
      // where it now says it serves no git (0263): a fetch refused by git's protocol is made again by packs, at once.
      if (JSON.stringify([link.heads, link.spaces, h.servesGit]) !== before) this.events.refs?.(link);
      return;
    }
    const bye = (reason: string) => {
      link.send({ type: 'bye', reason });
      this.turnedAway.add(link);
      setTimeout(() => link.close(), 100);
    };
    // One that may come back (0433) is heard out: shown to know the secret, its proof may show a new key (below).
    if (this.removedKeys.has(link.key) && !(this.comingBack.has(link.key) && h.workspace === this.ws.id)) return bye('this device was removed from the workspace');
    const same = h.workspace === this.ws.id;
    // A fork and the workspace it came from may fetch from each other; neither brings the other's work in on its own.
    const related = (h.forkedFrom ?? '').startsWith(`${this.ws.id}@`) || (this.ws.forkedFrom ?? '').startsWith(`${h.workspace}@`);
    if (!same && !related) return bye('another workspace');
    let member: Member | undefined = (await this.identity.members()).find((x) => x.key === link.key);
    // A fork meeting a device of the workspace it was forked from: in that one, as the records of it here say (0072).
    if (!member && !same && (this.ws.forkedFrom ?? '').startsWith(`${h.workspace}@`) && (await this.identity.devicesOf(h.workspace)).has(link.key)) {
      const name = h.name ?? 'device';
      member = (await this.identity.remotes()).find((x) => x.key === link.key) ?? { key: link.key, name: (await this.identity.addRemote(link.key, name)) ?? name };
    }
    if (!member && this.o.joining) {
      // Joining: a device of the workspace may let this one in; it is paired with
      // once its welcome shows the link's maker vouches for it (welcomed).
      if (same && this.o.ticket) {
        link.hello = h;
        return;
      }
      return bye('not paired with this device');
    }
    // A device this one does not know to be in, showing it is (0072): of its records, those about it, taken only if
    // they show it is in, and it is judged again. Nothing else a stranger sends is kept, or passed on.
    // Only from one that has shown it knows the workspace's secret (0136): weighing costs, and no other sends any.
    if (!member && same && link.belongs && Array.isArray(h.proof) && h.proof.length && this.admission.mayWeigh(link.key)) {
      const proven = await this.identity.proven(link.key, h.proof.slice(0, MAX_PROOF));
      if (proven.length) await this.takeRecords(link, proven);
      member = (await this.identity.members()).find((x) => x.key === link.key);
    }
    // One that may come back (0433), whose proof showed no new key: still out, and told so with the records that say
    // it (a device offline when its key was revoked never heard), so it says it was removed, and may sign in again.
    if (!member && same && this.comingBack.has(link.key) && Array.isArray(h.proof)) {
      const told = await this.identity.revocationsOf(link.key);
      if (told.length) link.send({ type: 'records', records: told });
      return bye('this device was removed from the workspace');
    }
    // A device in already, joining again by a link (0099: a server whose join got as far as its join, then stopped,
    // tried again as the same device): welcomed as one let in is, so its join goes on, rather than waiting for ever.
    if (member && same && typeof h.link === 'string' && typeof h.signer === 'string' && !link.accepted) await this.welcome(link);
    // Let in by a link here a moment ago, connecting again before its join came (0072). Not one out since (0433: its
    // key revoked a moment after it joined, it is heard out above, and not let in by the link it no longer counts by).
    const recently = this.admission.letIn.get(link.key);
    if (!member && same && recently && recently.until > Date.now() && !this.removedKeys.has(link.key)) {
      member = { key: link.key, name: recently.name };
      // Still joining (it shows the link and its signing key, and knows no secret yet): its welcome went to the
      // connection it had, replaced meanwhile, so it is welcomed on this one, or it would wait for it in vain (0225).
      if (typeof h.link === 'string' && typeof h.signer === 'string' && !link.belongs) await this.welcome(link);
    }
    if (!member) {
      // Shown to know the secret, but not yet what shows it is in (0136): that comes in a hello of its own, as this
      // device's said it did not know it (prove). Waited for, until let in or the time for that is over (connected).
      // A device that may come back (0433) shows the link it joined by, long used: its proof is waited for all the same.
      if (same && link.belongs && !Array.isArray(h.proof) && (typeof h.link !== 'string' || this.comingBack.has(link.key))) {
        link.hello = h;
        return;
      }
      if (!same || typeof h.link !== 'string') return bye('not in this workspace');
      const code = h.link;
      // One device let in by a link at a time here (0071): two at once by a link for one person would both
      // pass the check before either used it up.
      const admitted = await this.admission.oneAtATime(async (): Promise<{ why: string } | { l: ReturnType<typeof decodeLink>; name: string }> => {
        const why = await this.admission.refuseLink(code);
        if (why) return { why: `not paired with this device, and ${why}` };
        const l = decodeLink(code);
        // A server lets people in by a link for one person only (0112): its admit counts for no other (policy.ts), and
        // by a link for anyone, a stranger with fresh keys could be let in, and fetch everything, over and over.
        if (this.can(this.myKey, 'exposed') && !l.once) return { why: 'a server lets people in only by a link for one person' };
        // Its holder, not a device it was shown to (0121): the link's key signed the device's signing key. A server lets
        // no one in by a link from before, which has no key: whoever saw one could be let in by it.
        if (!linkProven(l, h.signer, h.linkProof)) return { why: 'the device did not show it holds the link (it may have been shown it by another)' };
        if (this.can(this.myKey, 'exposed') && l.grant && !l.grant.linkKey) return { why: 'the link was made by an older kuraa, and a server lets no one in by one: ask for a new link' };
        // Its connection gone meanwhile (replaced by another, say): nothing used up for it, nor anyone let in; it is,
        // as it says hello on the one it has now (0225: its link for one person used up, and no welcome sent).
        if (link.closed) return { why: 'its connection closed' };
        const name = await this.admission.admit(link.key, h.name ?? 'device');
        if (!name) return { why: 'this device was removed from the workspace' };
        // A link for one person lets one device in: used up, on record, so no other device lets anyone else in by it.
        if (l.once) await this.identity.useLink(l.id);
        // Let in by it, in the policy (admit): its holder's join counts, the link checked here, by this device's clock.
        if (typeof h.signer === 'string') await this.identity.admit(l.id, h.signer, await this.signingKeyNow()).catch((e: Error) => this.o.log(`peers: could not say in the policy who was let in: ${e.message}`));
        return { l, name };
      });
      if ('why' in admitted) return bye(admitted.why);
      const { l, name } = admitted;
      const how = `by invite link ${l.id}${l.once ? ', now used' : ''}`;
      member = { key: link.key, name };
      await this.refresh();
      this.o.log(`peers: paired with ${name} (${link.key.slice(0, 8)}…), ${how}`);
      await this.welcome(link);
      // Not waited for, and so caught: it may still be going when this device closes (its folder gone, say).
      void this.membersChanged(link).catch((e: Error) => this.logUnlessClosing(e));
    }
    // Its connection closed while it was being let in: not let in on it (it would be counted connected, and never
    // gone, as its closing came first); a device let in by a link is welcomed on the one it has now (letIn).
    if (link.closed) return;
    link.accepted = true;
    // Let in: the listener counts it no longer (0121).
    this.connections.settle(link.conn);
    link.remote = member.name;
    link.hello = h;
    link.heads = readHeads(h.heads);
    link.spaces = readHeads(h.spaces);
    link.data = readData(h.data);
    if (same) await this.gossiping.asked(link, { gossip: true });
    if (same) this.keeping.carry(link);
    // Where to reach others (relays, DHT nodes, addresses): only from a device that is someone here, a person's or a
    // server's (0099), not from one let in by a link a moment ago.
    if (same && this.access.hintsFrom(link.key)) this.hintsStore.noteHints(link.key, h);
    this.hints.seen[link.key] = Date.now();
    // A server says how it stands to each member let in, and every few minutes after (0121).
    if (this.can(this.myKey, 'exposed')) void this.transfer.sayHealth(link).catch(() => undefined);
    this.events.accepted?.(link);
    this.reaching.tellPresence();
    this.sayAlso(link);
    // Its hello said what this device offered before its offers were made (it was let in after they changed, 0368): said again.
    void link.said.then(() => {
      const sent = this.offersSent.get(link);
      if (!link.closed && sent !== undefined && !sameOffers(readOffers(sent), this.offered)) return this.sendHello(link);
    }).catch((e: Error) => this.logUnlessClosing(e));
  }

  /**
   * Welcome a device let in by a link (heard): what it needs to set itself up, with the workspace's secret, which the
   * link no longer carries (0050). Its records in parts (0615), the welcome holding as many as fit in one message
   * (a device of a release before takes those whole), the rest in records messages after it, which a device of this
   * release takes with the welcome, and one before takes as records from a device it has let in.
   */
  private async welcome(link: PeerLink): Promise<void> {
    const members = (await this.identity.members()).filter((x) => x.key !== link.key);
    const welcome = { type: 'welcome' as const, name: this.name, members: members.map((x) => ({ key: x.key, name: x.name })), branch: await this.o.branch(), secret: this.ws.secret };
    const room = Math.max(0, this.gossiping.parts.welcome - Buffer.byteLength(JSON.stringify(welcome)));
    const [first = [], ...rest] = inParts(await this.identity.records(), { ...this.gossiping.parts, first: room, firstMost: Infinity });
    link.send({ ...welcome, records: first, ...(rest.length ? { parts: rest.length } : {}) });
    for (const records of rest) link.send({ type: 'records', records });
  }

  /**
   * A device let this one in (joining). The link's maker is paired already.
   * Any other must show, by the records it sends, that
   * the link's maker vouches for it (traced from the maker and the devices it
   * came in through, as the link says, signed): someone who only knows the
   * workspace's secret, from an old link, say, does not get to be the device
   * this one starts from. Then its records are taken, and the members it names
   * that are vouched for in the same way.
   */
  private async welcomed(link: PeerLink, m: Extract<ControlMessage, { type: 'welcome' }>): Promise<void> {
    if (!this.o.joining) return;
    // Let in by a server (0099): what it hands over is checked.
    let fromServer = false;
    const records = Array.isArray(m.records) ? m.records : [];
    let members = Array.isArray(m.members) ? m.members : [];
    if (!link.accepted) {
      const t = this.o.ticket;
      if (!t || !link.hello || link.hello.workspace !== this.ws.id) return;
      const l = decodeLink(t);
      // In the workspace, as the policy the link's genesis roots says (0072): someone who only knows its secret is not.
      // In the workspace, a person's device or a server's (0099); a server's welcome is checked (its secret here, its
      // first copy as it is fetched: join.ts), as a person's need not be.
      const known = await this.identity.devicesIn(records, this.ws.id);
      known.add(l.issuer.key);
      const people = await this.identity.devicesIn(records, this.ws.id, { people: true });
      people.add(l.issuer.key);
      fromServer = !people.has(link.key);
      if (!known.has(link.key)) {
        this.o.log(`peers: ${saidByPeer(m.name ?? link.hello.name ?? 'a device')} (${link.key.slice(0, 8)}…) offered to let this device in, but the records it sent do not show it to be in the workspace; not joining through it`);
        link.close();
        return;
      }
      // By the name its welcome says: its hello says none to a device joining, which cannot show it knows the secret (0136).
      const name = await this.identity.addRemote(link.key, typeof m.name === 'string' && m.name ? m.name : link.hello.name ?? 'device');
      if (!name) {
        // Removed, as this device's own records say: nothing joined through it, and said, not waited on in silence.
        this.o.log(`peers: ${saidByPeer(m.name ?? link.hello.name ?? 'a device')} (${link.key.slice(0, 8)}…) offered to let this device in, but it is out of the workspace; not joining through it`);
        link.close();
        return;
      }
      link.accepted = true;
      link.remote = name;
      members = members.filter((x) => known.has(x.key));
      this.reaching.tellPresence();
    }
    // The workspace's secret, from the device that let this one in (the link did not carry it, 0050).
    if (!this.ws.secret) {
      const secret = typeof m.secret === 'string' && /^[0-9a-f]{32,128}$/.test(m.secret) ? m.secret : null;
      // From a server (0099): the secret a person's device last made, as the records it sent say, where they say one.
      const ticket = this.o.ticket ? (() => { try { return decodeLink(this.o.ticket!); } catch { return undefined; } })() : undefined;
      if (secret && fromServer && !(await this.identity.secretMatches(records, this.ws.id, secret, ticket))) {
        this.o.log(`peers: ${saidByPeer(link.hello?.name ?? link.key.slice(0, 8))} (a server) let this device in with a secret none of the workspace's people made; not joining through it`);
        link.close();
        return;
      }
      if (!secret) {
        this.o.log(`peers: ${saidByPeer(link.hello?.name ?? link.key.slice(0, 8))} let this device in without the workspace's secret; not joining through it`);
        link.close();
        return;
      }
      await this.identity.adopt({ id: this.ws.id, secret, forkedFrom: this.ws.forkedFrom });
      this.ws = { ...this.ws, secret };
      void this.retopic();
      // Who this device is, said now that it is in a workspace (0072): nothing could be before it had the secret.
      this.self.sayAgain();
      await this.self.syncPerson();
    }
    await this.takeRecords(link, records);
    // Let in by a link that puts this person in a group: said in the policy (0066). A server (0099), by a link for one,
    // says so itself, with its key: no person's.
    const person = await this.me();
    const asServer = !person && !!this.o.ticket && decodeLink(this.o.ticket).grant?.role === 'server';
    if ((person || asServer) && this.o.ticket) {
      await this.identity.joinPolicy(decodeLink(this.o.ticket), await this.signingKeyNow()).catch((e: Error) => this.o.log(`peers: could not join the workspace's policy: ${e.message}`));
    }
    // Out, its own join counted or not (0099): a key removed for good, or a link that did not let it back in.
    if ((await this.identity.removed()).includes(this.myKey)) {
      const key = (await this.signingKeyNow()).publicKey.toString('hex');
      const why = (await this.identity.policy()).dropped.has(key)
        ? 'this computer’s key was removed from the workspace for good (lost or stolen), so it cannot join with it again'
        : 'this computer is out of the workspace, and the link did not let it back in';
      this.o.log(`peers: ${why}`);
      this.events.out?.(why);
      await this.close();
      return;
    }
    this.joinedIn = true;
    if ((person || asServer) && this.o.ticket) void this.membersChanged().catch(() => undefined);
    this.events.welcome?.(link, { ...m, members }, fromServer);
  }

  /**
   * The members changed: tell the other devices (not `except`, which told this
   * one) the records taken or made here since, and a new hello (gossip.ts, membersChanged).
   */
  membersChanged(except?: PeerLink): Promise<void> {
    this.keepBase();
    return this.gossiping.membersChanged(except);
  }

  /** Let a paired device fetch (transfer.ts, serveGit): on its link, and as the tests ask for it. */
  private serveGit(link: PeerLink, service: string, protocol: string, stream: Duplex): void {
    this.transfer.serveGit(link, service, protocol, stream);
  }

  /** The most one fetch brings from now on (0121: a server's node, its first copy made, back to the usual). */
  setMaxFetchBytes(bytes: number): void {
    this.transfer.setMaxFetchBytes(bytes);
  }

  /** Fetch a paired device's branches, and the spaces it lets this one fetch (transfer.ts, fetch). Returns whether it worked. */
  fetch(remote: string, o: { progress?: (said: string) => void } = {}): Promise<boolean> {
    return this.transfer.fetch(remote, o);
  }

  /** Fetch the device data a paired device has (transfer.ts, fetchData). */
  fetchData(remote: string): Promise<boolean> {
    return this.transfer.fetchData(remote);
  }

  /** Something that went wrong in the background, logged; not once this device is closing (what it worked on may be gone). */
  private logUnlessClosing(e: Error): void {
    if (!this.closing) this.o.log(`peers: ${e.message}`);
  }

  /** Where this device's components' data is (data.ts): none read where it keeps none (NodeOptions.data). */
  dataRefs(): Promise<Record<string, string>> {
    return this.o.data === false ? Promise.resolve({}) : dataRefs(this.o.git);
  }

  /** Tell every connected device where this one's branches and device data are, and the spaces each may read (0066). */
  async broadcastRefs(heads: Record<string, string>, data: Record<string, string>): Promise<void> {
    // The spaces read once, and each device told those its person may read (0071: not once for each device).
    const listed = await this.o.git.refs(SPACES);
    for (const link of this.links.values()) if (link.accepted && !this.removedKeys.has(link.key)) link.send({ type: 'refs', heads, data, spaces: await this.access.spaceHeads(link.key, listed) });
    // Phones away that lack them, woken (0400): not one connected now (told just now), nor one out of the workspace.
    const here = new Set([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    for (const k of this.removedKeys) here.add(k);
    this.wakes.changed(heads, here);
  }

  /** Tell every connected device something. */
  broadcast(m: ControlMessage): void {
    for (const link of this.links.values()) if (link.accepted) link.send(m);
  }

  /** Whether the app is away (suspend): no links, its DHT node quiet, until it is back. */
  private suspended = false;
  /** What was asked last: away (suspend) or back (resume). Each turn looks at it again after its waits (0613 L13). */
  private wantAway = false;
  /** Suspending and resuming, one turn at a time, in the order asked (0613 L13): never a transport resumed under a suspend. */
  private turning: Promise<void> = Promise.resolve();

  private turn(fn: () => Promise<void>): Promise<void> {
    const run = this.turning.then(fn);
    this.turning = run.catch(() => undefined);
    return run;
  }

  /**
   * The app going to the background (a phone's, 0221's step 8): every link closed, and Hyperswarm's connections, its
   * discovery and the DHT node suspended (as it asks, before the system stops the process): nothing is left seeming
   * open that the other end has already given up on. resume undoes it.
   */
  suspend(): Promise<void> {
    this.wantAway = true;
    return this.turn(async () => {
      // Back meanwhile (resume asked after this): nothing to undo.
      if (this.closing || this.suspended || !this.wantAway) return;
      this.suspended = true;
      this.reaching.letGo();
      for (const link of this.links.values()) link.close();
      // Each transport let go of (0360): the DHT's, and the TCP listener and the local network's socket, which a phone's
      // system may take from a process in the background, so they would not be listening on its return.
      for (const t of this.transports()) await t.suspend().catch((e: Error) => this.o.log(`peers: could not let go of ${t.name}: ${e.message}`));
    });
  }

  /** Back from the background: each transport again, the workspace's devices dialled as at the start. */
  resume(): Promise<void> {
    this.wantAway = false;
    return this.turn(async () => {
      if (this.closing || !this.suspended || this.wantAway) return;
      this.suspended = false;
      // Each stage of it said, with how long it has taken: reaching devices again waits for all of it (0327).
      for (const t of this.transports()) {
        if (this.closing) return;
        await t.resume().catch((e: Error) => this.o.log(`peers: could not take up ${t.name} again: ${e.message}`));
      }
      // Away again meanwhile (0613 L13): no device dialled, as that suspend comes next.
      if (this.closing || this.wantAway) return;
      for (const m of await this.devicesToDial()) this.dial(m.key);
      if (this.closing || this.wantAway) return;
      await this.connections.dialKnown();
      this.lookAgain();
    });
  }

  /**
   * A round in the background (a phone woken to sync, 0327), once resumed: done when this workspace's devices and this
   * one have, as far as can be told, taken each other's work: one of those it has to meet let in (or none to meet), and
   * nothing fetched or served, and no device let in or gone, for `quiet` ms. At `deadline` (ms since 1970), done
   * whatever stands. Says how many devices it was linked with at the end, and whether it was done before the deadline.
   */
  async settle(deadline: number, quiet = 2000): Promise<{ met: number; settled: boolean; metMs: number | null; busyMs: number }> {
    const started = Date.now();
    const toMeet = (await this.identity.devicesToMeet()).filter((m) => m.key !== this.myKey).length;
    let met = -1;
    let still = started;
    // How long until a device was first let in, and for how long something was fetched or served (what a round's
    // time went on: 0327).
    let metMs: number | null = null;
    let busyMs = 0;
    let last = started;
    for (;;) {
      const now = [...this.links.values()].filter((l) => l.accepted).length;
      const busy = this.transfer.busy();
      if (busy) busyMs += Date.now() - last;
      last = Date.now();
      if (now > 0 && metMs === null) metMs = Date.now() - started;
      if (now !== met || busy) {
        met = now;
        still = Date.now();
      }
      if ((toMeet === 0 || met > 0) && Date.now() - still >= quiet) return { met, settled: true, metMs, busyMs };
      if (this.closing || this.suspended || Date.now() >= deadline) return { met, settled: false, metMs, busyMs };
      await new Promise((r) => setTimeout(r, Math.max(0, Math.min(250, deadline - Date.now()))));
    }
  }

  async close(): Promise<void> {
    if (this.closing) return;
    this.closing = true;
    this.reaching.close();
    this.announcing.close();
    this.transfer.close();
    this.connections.close();
    await this.keeping.close().catch((e: Error) => this.o.log(`peers: the workspace's base: ${e.message}`));
    if (this.key) this.tunnels.unregister();
    await this.local?.close();
    await this.hintsStore.flush();
    for (const t of this.dialling.values()) clearTimeout(t);
    for (const link of this.links.values()) link.close();
    // Fetches under way end with their links: waited for, so none goes on writing (a pack taken in, its quarantine
    // taken away) once this device is closed.
    await this.transfer.settled();
    await this.net.release();
    await this.swarmTransport.close();
    await this.bridge.close();
  }
}
