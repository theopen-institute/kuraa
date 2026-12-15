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
import { isHidden } from './packs.js';
import type { DeviceFor, Person } from './person.js';
import type { SecretPair } from '../keys.js';
import type { Duplex } from 'node:stream';
import Hyperswarm, { type Discovery, type SwarmConnection } from 'hyperswarm';
import type { Ref, Repository } from '../repository.js';
import { GitBridge } from './bridge.js';
import { bootstrapNode, useDht } from './dht.js';
import { weekOf, weeklyKeyPair } from './topics.js';
import { isRelayKey, useRelay } from './relay.js';
import { Identity } from './identity.js';
import type { Member, WorkspaceIdentity } from './config.js';
import { addressGroup } from './tcp.js';
import { LocalTransport, type Transport } from './transport.js';
import { branchTips } from './tips.js';
import type { MemberRecord } from './records.js';
import { GitTransfer } from './transfer.js';
import { Access } from './access.js';
import { HintsStore, type Hints } from './hints.js';
import type { Offer } from './offers.js';
import type { WakeAddress } from './wake.js';
import { Tunnels } from './tunnels.js';
import { Reaching } from './reach.js';
import { Announcing } from './announcing.js';
import { NetworkView } from './network.js';
import { BaseKeeper, type Settling } from './baseKeeper.js';
import { digestOf, Gossip } from './gossip.js';
import { Hellos } from './hellos.js';
import { Admission } from './admission.js';
import { Self } from './self.js';
import { Connections, QUIET_MS, type Via } from './connections.js';
import { SAVING_BATTERY } from '../paces.js';
import { BEFORE_LET_IN, CONTROL, JOINING_BEFORE_LET_IN, LinkBudget, PeerLink, type ControlMessage, type DataFrame } from './link.js';
import Protomux from 'protomux';
import { dataRefs } from './data.js';
import { Away } from './away.js';
import { ServerWord } from './serverWord.js';
import { Saying } from './saying.js';
import { Welcomes } from './welcomes.js';
import { Hearing } from './hearing.js';
import { Inbox } from './inbox.js';
import { SpaceKeyring } from './spaceKeyring.js';
import { SealedPacks } from './sealedPacks.js';
import { boxKeys, xwingKeys } from '../boxKey.js';
import { xwingPublicOf } from '../signerCore.js';
import { decodeLink } from './invite.js';
import { whose } from './whose.js';
import { stepTimer, type StepTimer } from '../slowSteps.js';
import { letGoListFor, onPastVersionsChanged, pastVersionsFetched, PastVersionsKeeping, setVersionSource } from '../letGo.js';
import type { SigningKey } from '../signer.js';

export interface NodeOptions extends DeviceFor {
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
  /**
   * Spaces between readers' devices by their sealed packs alone (0073 step 3b): plain git fetches a device's branches,
   * not its spaces. Tried by the tests while plain git still carries them too; the way once carriers keep the packs.
   */
  spacesSealedOnly?: boolean;
  /**
   * The workspace's branches by the everyone-space's sealed packs alone (0757), as `spacesSealedOnly` has spaces: plain
   * git fetches none. A test's, to see a copy take its history from the packs a server carries.
   */
  branchesSealedOnly?: boolean;
  /**
   * A workspace made here founded unsealed, as before 0778, and never sealed by the carry (carries/workspace-sealed):
   * your settings' store's (whether it is sealed is not decided, 0778), and a test's, trying what an unsealed workspace
   * still does until the unsealed way goes (0073, *Decided* 15).
   */
  unsealed?: boolean;
  /**
   * Whether this device keeps the current content alone, not the full history (0073, step 6): it carries nothing for
   * others in a sealed workspace, and lets go of past versions of large files (0756). Default: as the device's setting
   * says (Settings › Host, `pastVersions`; unset, the full history, on every device: 0756).
   */
  currentContent?: boolean;
  /** Whether it keeps components' device data (Peers given data): false, it reads and announces none (0601). Not said: it does. */
  data?: boolean;
  /** How long a device is dialled for, when there is reason to (dial), in ms. Default a minute. */
  dialMs?: number;
  /** When to look the workspace up again while a member is missing, in ms after it went (lookAgain). */
  lookupsMs?: number[];
  /** Whether the device saves its battery (0389): looked up again less often (SAVING_BATTERY), unless `lookupsMs` says. */
  savingBattery?: () => boolean;
  /** Where this device can be woken (0400) as these peers start: said again by `sayWake` as it changes. */
  wake?: () => WakeAddress | null;
  /** Relays run by someone (relay.ts, `kuraa relay`), by key: gone through when no member offers one. */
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
  /** How long a device another one reaches is dialled before going through that one instead (tunnels). Default 20 s. */
  tunnelAfterMs?: number;
}

/** What a node joining a workspace (join.ts) takes on when it goes on as the workspace's device for its host. */
export type MemberOptions = Pick<NodeOptions, 'git' | 'branch' | 'log' | 'merges' | 'rooms' | 'data' | 'spacesSealedOnly' | 'branchesSealedOnly' | 'unsealed' | 'currentContent'> & DeviceFor;

/** How long a device that connected may take to be let in (its hello, an invite link) before its link is closed (0071). */
const HELLO_MS = 60_000;

/** Where a connection is from, as limits count it (tcp.ts, addressGroup); '' where it cannot be said (0121). */
function addressOf(conn: unknown): string {
  const raw = (conn as { rawStream?: { remoteHost?: string; remoteAddress?: string } }).rawStream;
  const addr = raw?.remoteHost ?? raw?.remoteAddress ?? '';
  return addr ? addressGroup(addr) : '';
}

/** On a server, whose port anyone reaches (0112): a stranger's time to be let in, and how many may wait at once. */
const SERVER_HELLO_MS = 15_000;
const MAX_UNACCEPTED = 64;

/** How long a device found out of the workspace is kept connected, so it hears so first, before it is let go of (letGo). */
const LET_GO_MS = 1000;
/** How long a copy waits for the records of the device it came from before it may make a base (mayMakeBase). */
const RECORDS_AWAITED_MS = 60_000;

export interface NodeEvents {
  /** A device's hello was accepted: it can be fetched from, and talked to. */
  accepted?(link: PeerLink): void;
  /** A device held back (0670) shown in still: what was not sent it meanwhile (the rooms open here) is sent now. */
  heldIn?(link: PeerLink): void;
  closed?(link: PeerLink): void;
  /** A device says its branches changed. */
  refs?(link: PeerLink): void;
  /** A message about rooms. */
  room?(link: PeerLink, m: Extract<ControlMessage, { type: 'room' }>): void;
  /** Work asked of this device, its answer, or a stop (0368, work.ts). */
  work?(link: PeerLink, m: Extract<ControlMessage, { type: 'work' | 'worked' | 'work-stop' }>): void;
  /** A server device's ask for its person's workspaces, or its answer (0467, yoursAsk.ts). */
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
  /** What is only shown of a device changed (0622): a server's health, or which devices one reaches (0121). */
  shown?(link: PeerLink): void;
  /** A pack from a device's sealed pack log was taken in, moving its refs of a space (0073 step 3b). */
  sealed?(by: string, space: string): void;
  /** This device is a server of a sealed workspace: it reads no space, and lets go of those it held (0073, step 4). */
  carrying?(): void;
}

export class PeerNode {
  readonly identity: Identity;
  /** Replaced when a joining node goes on as the workspace's device (becomeMember). */
  events: NodeEvents;
  ws!: WorkspaceIdentity;
  key!: SecretPair;
  name = '';
  readonly links = new Map<string, PeerLink>();
  private swarm: Hyperswarm | null = null;
  /** The DHT node's options, for each swarm made on it (rekey). */
  private dhtOptions: { port?: number; ephemeral?: true } = {};
  /**
   * The members' keys on the DHT (0677, weeklyKeyPair): each key of the week → its device, this week's and last, under
   * the secret and under the one before (a member that missed the new one is under that one's); and each device's.
   * Kept for the firewall, which must answer at once, and for dialling; worked out again as the members, the secret or
   * the week change (weeklyKeys).
   */
  private weekly = { of: new Map<string, string>(), keys: new Map<string, string[]>(), for: '' };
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
  private readonly unsetVersionSource: () => void;
  /** Past versions kept as the device's setting says (0756). */
  private readonly pastVersions: PastVersionsKeeping;
  /** The setting no longer followed (close): what this device offers said again as it changes (`keep`, 0756). */
  private readonly unsetKeepSaid: () => void;
  /** Whether this device let past versions go (0771), as its list says; told as that changes (`hearLetGo`). */
  private letGoAny = false;
  private unsetLetGoSaid: (() => void) | null = null;
  /** The work this device's host offers (0368, sayOffers), to which `keep` is added where it keeps the full history. */
  private workOffers: Offer[] = [];
  /** The app going to the background and coming back, and a round in the background (away.ts). */
  private readonly away: Away;
  /** What the workspace's servers say of themselves: health, web sides, and which a release would leave behind (serverWord.ts). */
  private readonly serverWord: ServerWord;
  /** A device let in by a link welcomed, and this one welcomed as it joins (welcomes.ts). */
  private readonly welcomes: Welcomes;
  /** What all this node's links may hold at once (0803): waiting to be written to devices, and to be taken from them. */
  private readonly budget = new LinkBudget();
  // Kept for the firewall, which must answer at once; and for links let in before their device was out (isOut).
  private removedKeys = new Set<string>();
  /**
   * Devices that let this one in by a link, not its maker nor a server, and not yet shown by another device to be in
   * still (0670: Identity.heldBack): nothing of this device's own is served or sent them meanwhile (heldBack).
   */
  private held = new Set<string>();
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
  /** A device's hello heard: what it says of itself kept, and whether it is let in (hearing.ts). */
  private readonly hearing: Hearing;
  /** Each message another device says, handed to what takes it (inbox.ts). */
  private readonly inbox: Inbox;
  /** Space keys (0073, step 2): made before sealing, passed among readers' devices (spaceKeyring.ts). */
  readonly spaceKeys: SpaceKeyring;
  /** Sealed pack logs between readers (0073, step 3a): sealedPacks.ts. */
  readonly sealedPacks: SealedPacks;
  /** Devices met that speak another protocol (PROTOCOL), and which: they do not sync until updated (hearing.ts). */
  get versions(): Map<string, number> {
    return this.hearing.versions;
  }
  /** The release of kuraa each member's device last said it runs (0155), as its hello said it (hearing.ts). */
  get releases(): Map<string, string> {
    return this.hearing.releases;
  }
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
      // A week begun while away (0677): under its key from now.
      void this.retopic();
    },
    close: async () => {
      // Quitting, the notices on the DHT are left to expire (0774); `force` leaves the shared DHT node alone (dht.ts).
      await this.swarm?.destroy(this.quitting ? { force: true } : undefined);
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

  /** What this device says of itself in its hellos as it changes (its offers, where it can be woken), and the phones it may wake (saying.ts). */
  private readonly saying: Saying;

  /** Where this device can be woken changed (0400): said again to every device it is paired with (saying.ts, sayWake). */
  sayWake(wake: WakeAddress | null): Promise<void> {
    return this.saying.sayWake(wake);
  }

  /** What this device offers changed (0368): said again to every device it is paired with, if it differs (saying.ts, sayOffers). */
  sayOffers(offers: Offer[]): void {
    this.workOffers = offers;
    this.saying.sayOffers(this.offersNow());
  }

  /**
   * What this device offers: the work its host does for others, keeping the whole history where it does (0756), and
   * that it let past versions go where it did (0771).
   */
  private offersNow(): Offer[] {
    return [...this.workOffers, ...(this.fullHistory() ? [{ work: 'keep' } as const] : []), ...(this.letGoAny ? [{ work: 'letGo' } as const] : [])];
  }

  /**
   * The whole copies of the workspace this device knows of (0756, *Whole copies* 9), for its owner's Health: this one
   * where it keeps the full history; its servers, by their kind; and each other device in it that last said it does
   * (`keep`), with when. `devices`: how many devices the workspace has, this one too.
   */
  async wholeCopies(): Promise<{ devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] }> {
    const members = (await this.identity.members()).filter((m) => !this.isOut(m.key));
    const known: { name: string; here: boolean; server: boolean; said: number | null }[] = [];
    if (this.fullHistory()) known.push({ name: this.name, here: true, server: this.isServerDevice(this.myKey), said: null });
    let relying = this.letGoAny ? 1 : 0;
    for (const m of members) {
      const server = this.isServerDevice(m.key);
      const heard = this.saying.offersOf(m.key);
      const keeps = !!heard?.offers.some((o) => o.work === 'keep');
      if (server || keeps) known.push({ name: m.name, here: false, server, said: keeps ? heard!.at : null });
      if (heard?.offers.some((o) => o.work === 'letGo')) relying++;
    }
    return { devices: members.length + 1, relying, known };
  }

  /** What another device of the workspace offers to do (0368), live or as it last said (saying.ts, offersOf). */
  offersOf(key: string): { offers: Offer[]; at: number; live: boolean } | null {
    return this.saying.offersOf(key);
  }

  constructor(private readonly o: NodeOptions, events: NodeEvents = {}) {
    this.events = events;
    // What this device says of itself as it changes, and what it reaches of this node.
    this.saying = new Saying({
      links: () => this.links,
      helloFor: (link) => this.helloFor(link),
      hints: () => this.hints,
      saveHints: () => this.hintsStore.save(),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    }, o.wake?.() ?? null);
    this.identity = new Identity(o.git, o.stateDir, o.keys.file);
    this.identity.log = (m) => this.o.log(m);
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
      keys: () => this.o.keys,
      branchTips: () => this.branchTips(),
      unsealed: () => !!this.o.unsealed,
    });
    // Letting a device in, and what it reaches of this node.
    this.admission = new Admission({
      identity: this.identity,
      closing: () => this.closing,
      myKey: () => this.myKey,
      workspace: () => this.ws.id,
      can: (device, cap) => this.can(device, cap),
      signingKeyNow: () => this.signingKeyNow(),
      log: (m) => this.log(m),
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
      sealed: () => !!this.access.policy?.sealed,
      spaceHeads: (device, listed) => this.access.spaceHeads(device, listed),
      withholdsBranches: (device) => this.access.withholdsBranches(device),
      hintsFrom: (device) => this.access.hintsFrom(device),
      relayOffered: () => this.relayOffered,
      relayPublic: () => this.relayPublic,
      publicAddress: () => this.publicAddress,
      dhtAddress: () => this.dhtAddress,
      heads: () => this.heads(),
      signingKeyNow: () => this.signingKeyNow(),
      turnedAway: (link) => this.hearing.turnedAway.has(link),
      offers: () => this.saying.offered,
      wake: () => this.saying.wakeAt,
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
      joinedIn: () => this.welcomes.joinedIn,
      close: () => this.close(),
      dial: (key) => this.dial(key),
      letGo: (link) => this.letGo(link),
      secretChanged: () => this.secretChanged(),
      lost: (r) => this.events.lost?.(r),
      readersChanged: () => {
        this.spaceKeys.sayAll();
        void this.spaceKeys.sealToNamed().catch((e: Error) => this.logUnlessClosing(e));
        this.sealedPacks.sayAll();
        // A reader new to a space given its lockbox now, to start at the log's latest snapshot (0073, step 3c).
        void this.sealedPacks.spacesMoved({ readersChanged: true }).catch((e: Error) => this.logUnlessClosing(e));
        // What this device let go of in a space its person reads no more, fetched back while it can be (0756).
        if (this.access.policy) {
          const hidden = this.access.hiddenRefs(this.myKey);
          void this.pastVersions.unread((space) => !isHidden(`${SPACES}${space}/heads/main`, hidden)).catch((e: Error) => this.logUnlessClosing(e));
        }
      },
      keyEvents: async () => {
        if (await this.self.followLog()) void this.membersChanged().catch(() => undefined);
      },
      refresh: () => this.refresh(),
      retopic: () => this.retopic(),
      heads: () => this.heads(),
      helloFor: (link, same) => this.helloFor(link, same),
      members: () => this.events.members?.(),
      sameRecords: (link) => this.confirmHeld(link),
    });
    this.keeping = new BaseKeeper({
      identity: this.identity,
      stateDir: o.stateDir,
      self: () => this.myKey,
      signingKeyNow: () => this.signingKeyNow(),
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
      log: (m) => this.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
      membersChanged: () => this.membersChanged(),
      sayOnLan: () => this.lan?.say(true),
      rekey: () => this.rekey(),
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
      dhtKeysOf: (device) => this.dhtKeysOf(device),
      closing: () => this.closing,
      joining: () => !!this.o.joining,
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
      dhtKeysOf: (device) => this.dhtKeysOf(device),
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
      // Nor to a device held back (0670): it fetches nothing of this one's until another shows it in still.
      isOut: (device) => this.isOut(device) || this.heldBack(device),
      can: (device, cap) => this.can(device, cap),
      hintsFrom: (device) => this.access.hintsFrom(device),
      hiddenRefs: (device) => this.access.hiddenRefs(device),
      webOrigin: () => this.o.webOrigin ?? null,
      linkTo: async (remote) => {
        const member = (await this.identity.remotes()).find((m) => m.name === remote);
        return member ? this.links.get(member.key) : undefined;
      },
      spacesSealedOnly: () => !!this.o.spacesSealedOnly,
      sealed: () => this.sealedPacks,
      fullHistory: () => this.fullHistory(),
      // A server is a whole copy where it reads (the policy's `wholeCopy`); a person's device may be, by its mode, which
      // it alone knows: asked, it answers or refuses.
      mayBeWholeCopy: (device) => this.can(device, 'wholeCopy') || !this.access.isServerDevice(device),
      letGoBy: (device) => !!this.saying.offersOf(device)?.offers.some((x) => x.work === 'letGo'),
      branchesWithheld: () => !!this.o.branchesSealedOnly || this.access.withholdsBranches(this.myKey),
      readsNoSpace: () => this.readsNoSpace(),
      letGoOfSpaces: () => this.events.carrying?.(),
    }, o.maxFetchBytes);
    // Past versions this device let go of fetched from the whole copies it is linked to (0756).
    this.unsetVersionSource = setVersionSource(this.o.dir, () => this.transfer.versionSource());
    this.pastVersions = new PastVersionsKeeping({ repo: () => this.o.git, copies: () => this.transfer.versionSource(), log: (s) => this.o.log(`peers: ${s}`) });
    this.saying.sayOffers(this.offersNow());
    this.unsetKeepSaid = onPastVersionsChanged(() => this.saying.sayOffers(this.offersNow()));
    void this.hearLetGo();
    // Going away and coming back, and a round in the background, and what they reach of this node.
    this.away = new Away({
      closing: () => this.closing,
      myKey: () => this.myKey,
      links: () => this.links,
      transports: () => this.transports(),
      letGoDials: () => this.reaching.letGo(),
      devicesToDial: () => this.devicesToDial(),
      devicesToMeet: () => this.identity.devicesToMeet(),
      dial: (key) => this.dial(key),
      dialKnown: () => this.connections.dialKnown(),
      lookAgain: () => this.lookAgain(),
      busy: () => this.transfer.busy(),
      log: (m) => this.o.log(m),
    });
    // What the workspace's servers say of themselves, and what it reaches of this node.
    this.serverWord = new ServerWord({
      git: () => this.o.git,
      identity: this.identity,
      hints: () => this.hints,
      isOut: (device) => this.removedKeys.has(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      shown: (link) => this.events.shown?.(link),
    });
    // Welcoming and being welcomed, and what it reaches of this node (becomeMember replaces options and events).
    this.welcomes = new Welcomes({
      identity: this.identity,
      ws: () => this.ws,
      adopted: (ws) => {
        this.ws = ws;
      },
      name: () => this.name,
      myKey: () => this.myKey,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      branch: () => this.o.branch(),
      parts: () => this.gossiping.parts,
      takeRecords: (link, records) => this.takeRecords(link, records),
      tellPresence: () => this.reaching.tellPresence(),
      retopic: () => this.retopic(),
      sayAgain: () => this.self.sayAgain(),
      syncPerson: () => this.self.syncPerson(),
      me: () => this.me(),
      signingKeyNow: () => this.signingKeyNow(),
      membersChanged: () => this.membersChanged(),
      close: () => this.close(),
      out: (why) => this.events.out?.(why),
      welcomed: (link, m, fromServer) => this.events.welcome?.(link, m, fromServer),
      holdBack: (device) => this.holdBack(device),
      log: (m) => this.o.log(m),
    });
    // Hearing a device's hello, and what it reaches of this node (becomeMember replaces options and events).
    this.hearing = new Hearing({
      identity: this.identity,
      access: this.access,
      admission: this.admission,
      gossiping: this.gossiping,
      hintsStore: this.hintsStore,
      hints: () => this.hints,
      saying: this.saying,
      ws: () => this.ws,
      myKey: () => this.myKey,
      events: () => this.events,
      joining: () => !!this.o.joining,
      ticket: () => this.o.ticket,
      isOut: (device) => this.removedKeys.has(device),
      mayComeBack: (device) => this.comingBack.has(device),
      can: (device, cap) => this.can(device, cap),
      isServerDevice: (device) => this.isServerDevice(device),
      letGo: (link) => this.letGo(link),
      prove: (link, h) => this.hellos.prove(link, h),
      takeRecords: (link, records) => this.takeRecords(link, records),
      welcome: (link) => this.welcomes.welcome(link),
      refresh: () => this.refresh(),
      membersChanged: (except) => this.membersChanged(except),
      signingKeyNow: () => this.signingKeyNow(),
      settle: (conn) => this.connections.settle(conn),
      carry: (link) => this.keeping.carry(link),
      sayHealth: (link) => this.transfer.sayHealth(link),
      tellPresence: () => this.reaching.tellPresence(),
      sayAlso: (link) => this.sayAlso(link),
      refsMissed: (link) => void this.refsMissed(link).catch((e: Error) => this.logUnlessClosing(e)),
      sayKeys: (link) => this.sayKeys(link),
      log: (m) => this.o.log(m),
      logUnlessClosing: (e) => this.logUnlessClosing(e),
    });
    this.spaceKeys = new SpaceKeyring({
      stateDir: () => this.o.stateDir,
      workspace: () => this.ws.id,
      identity: this.identity,
      personOfDevice: (device) => this.access.personOfDevice(device),
      // Not a device held back (0670), as the pack logs: no lockbox of this device's made or passed on to it until
      // another shows it in (sayKeys says them then).
      links: () => [...this.links.values()].filter((l) => !this.heldBack(l.key)),
      heldBack: (device) => this.heldBack(device),
      signingKeyNow: () => this.signingKeyNow(),
      box: () => boxKeys(this.o.keys.file),
      xwing: () => xwingKeys(this.o.keys.file),
      // Carriers keep epochs and lockboxes sealed against a quantum computer (0755), as they keep packs (step 4, 6).
      sealed: () => !!this.access.policy?.sealed,
      carries: () => !!this.access.policy?.sealed && (this.access.isServerDevice(this.myKey) || this.fullHistory()),
      changed: () => {
        this.sealedPacks.retry();
        void this.historyFromLink();
      },
      log: (m) => this.o.log(m),
    });
    this.sealedPacks = new SealedPacks({
      stateDir: () => this.o.stateDir,
      workspace: () => this.ws.id,
      git: () => this.o.git,
      identity: this.identity,
      keyring: this.spaceKeys,
      personOfDevice: (device) => this.access.personOfDevice(device),
      // Not a device held back (0670): nothing of this device's own, sealed or not, until another shows it in.
      links: () => [...this.links.values()].filter((l) => l.accepted && !l.closed && !this.heldBack(l.key)),
      heldBack: (device) => this.heldBack(device),
      signingKeyNow: () => this.signingKeyNow(),
      closing: () => this.closing,
      log: (m) => this.o.log(m),
      taken: (by, space) => this.events.sealed?.(by, space),
      // A server of a sealed workspace carries its readers' logs (0073, step 4).
      carrier: () => !!this.access.policy?.sealed && this.access.isServerDevice(this.myKey),
      isCarrier: (device) => !!this.access.policy?.sealed && this.access.isServerDevice(device),
      sealed: () => !!this.access.policy?.sealed,
      // And any person's device that keeps the full history, of the spaces its person does not read (step 6).
      carriesForOthers: () => !!this.access.policy?.sealed && !this.access.isServerDevice(this.myKey) && this.fullHistory(),
      signingKeyOf: (device) => this.identity.signingKeyOf(device),
      myKey: () => this.myKey,
      // Versions a snapshot left out listed (0769): fetched back now by a device of full history, as its round does.
      versionsListed: () => void this.pastVersions.round(),
    });
    // Each message another device says, handed to what takes it, and what it reaches of this node.
    this.inbox = new Inbox({
      spaceKeys: this.spaceKeys,
      sealedPacks: this.sealedPacks,
      identity: this.identity,
      hearing: this.hearing,
      welcomes: this.welcomes,
      serverWord: this.serverWord,
      saying: this.saying,
      gossiping: this.gossiping,
      tunnels: this.tunnels,
      ws: () => this.ws,
      events: () => this.events,
      joining: () => !!this.o.joining,
      isOut: (device) => this.removedKeys.has(device),
      takeRecords: (link, records) => this.takeRecords(link, records),
      reach: () => this.reaching.reach(),
      log: (m) => this.o.log(m),
    });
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
    // Its steps timed: one that takes long said in the log, by name (slowSteps.ts).
    const steps = stepTimer('peers: starting', this.o.log);
    try {
      await this.startNow(found, steps);
    } finally {
      steps.done();
    }
  }

  private async startNow(found: boolean, steps: StepTimer): Promise<void> {
    steps.begin('reading this device and its workspace');
    const ws = await this.identity.workspace();
    const joinAs = this.o.joinAs;
    if (!ws && !found && !joinAs) throw new Error('This repository is not a workspace shared between devices yet');
    // Joining by a link without the secret: the workspace is known by its id until the welcome brings the secret.
    this.ws = ws ?? (joinAs ? { id: joinAs.id, secret: '', forkedFrom: joinAs.forkedFrom } : await this.identity.found());
    this.key = await this.identity.deviceKey();
    this.held = new Set(await this.identity.heldBack());
    // Named for every workspace at once (0332): this one takes it, if it had another (renamed while it was closed).
    if (this.o.deviceName && this.o.deviceName !== (await this.identity.deviceName())) await this.identity.setDeviceName(this.o.deviceName);
    this.name = await this.identity.deviceName();
    // Whose this device is: said in this workspace, with their signature. A computer with no identity yet is given one (0066).
    steps.begin('saying whose this device is');
    await this.self.ensurePerson();
    await this.self.syncPerson();
    steps.begin('writing the workspace’s policy down');
    // The policy written down, if there is none: a workspace made now has its own genesis. A device joining writes
    // none: it takes the workspace's.
    if (!ws && found && !joinAs) await this.self.ensureGenesis(true);
    // Links this device revoked, or made and expired, unlinked in the policy, where their grants could still let someone in.
    if (ws && !this.o.joining) await this.identity.unlinkStale(await this.signingKeyNow()).catch((e: Error) => this.o.log(`peers: could not unlink old invite links: ${e.message}`));
    // What the records say, applied, in case a record was kept and this device stopped before applying it.
    steps.begin('reading the workspace’s policy: applying its records');
    await this.identity.reconcile();
    steps.begin('reading the workspace’s policy: its records');
    this.gossiping.told(await this.identity.records());
    await this.refresh(steps);
    // Out of the workspace already (removed, or its person taken out): it no longer syncs, so it looks for no one,
    // as when it takes the record of it (takeRecords). Every device would turn it away, for as long as it ran (0138).
    if (!joinAs && !this.o.joining && (await this.identity.removed()).includes(this.myKey)) {
      this.o.log('peers: this device is out of the workspace (removed, or its person taken out); not syncing');
      await this.close();
      return;
    }
    // The workspace's base, opened, or made on its owner's device (0504): not waited for.
    this.keepBase();
    steps.begin('starting its git helper');
    await this.bridge.start();
    steps.begin('reading what it remembers of the others');
    await this.hintsStore.read();
    if (this.closing) return;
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
        if (on && on !== asked) this.o.log(`peers: the DHT node is on UDP port ${on}, not ${asked}: that port is taken by something else, or the node was made without it`);
      }, () => undefined);
    }
    // Closed meanwhile: close() found no swarm to destroy, so this lets go of the node.
    if (this.closing) return void (await dht.destroy());
    await this.weeklyKeys();
    this.swarm = this.makeSwarm(dht, this.swarmKey());
    if (this.o.offerRelay !== false) {
      // Offered once it is up, never waited for: on a network that blocks the DHT (a school's, say) it takes
      // minutes to give up, and the workspace (and the app's window) would wait as long to open.
      void useRelay(this.o.bootstrap?.map(bootstrapNode), dhtOptions).then(async (r) => {
        if (this.closing) await r.release();
        else this.net.offer(r);
      }, (e: Error) => this.o.log(`peers: no relay offered: ${e.message}`));
    }
    if (this.closing) return;
    // Just started: this device dials the others, found by the topic and directly (the others do not
    // know it is back). Hyperswarm looks the topic up again when the network changes; so does this, on its schedule.
    // The members, and, for a fork, the devices of the workspace it came from (0072).
    steps.begin('dialling its devices');
    for (const m of await this.devicesToDial()) this.dial(m.key);
    for (const k of joinAs?.dial ?? []) this.dial(k);
    steps.begin('looking the workspace up');
    await this.retopic();
    if (this.closing) return;
    steps.begin('taking connections over TCP and the local network');
    // A port of 0 is any free one (0099), asked for as any other is.
    if (this.o.lan !== false || this.o.peerPort !== undefined) await this.startTcp();
    if (this.closing) return;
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
    this.o.log(`peers: this device is ${this.name} (${this.myKey.slice(0, 8)}…) in workspace ${this.ws.id.slice(0, 8)}…`);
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
      dht,
      firewall: (remote) => {
        const key = this.weekly.of.get(remote.toString('hex')) ?? remote.toString('hex');
        return key === this.myKey || this.refuse(key) || this.connections.keepsOwn(key) || this.o.direct?.(key) === false;
      },
      relayThrough: (force) => this.net.relayFor(force),
      // A server connects to every member of a workspace, and strangers can connect to it (0112): more than the 64 a
      // device's swarm keeps, so connections no one lets in yet do not stop it reaching members.
      ...(this.o.maxPeers ? { maxPeers: this.o.maxPeers } : {}),
    });
    swarm.on('connection', (conn) => this.connected(conn));
    return swarm;
  }

  /** What the DHT node says of the network, followed: as the swarm starts, and for each made again (rekey). */
  private watchNetwork(swarm: Hyperswarm): void {
    swarm.dht.on('network-change', () => {
      if (this.swarm !== swarm) return;
      this.lan?.say(true);
      this.lookAgain();
    });
    // What this network is like is learned after starting: the relay offered, and how good, follows it.
    let relaySaid = this.relayOffered + String(this.relayPublic);
    // The DHT reached again after it could not be (offline, or the network changed under it): the workspace looked up at
    // once, not at the schedule's next look, up to 8 minutes on after a while offline.
    const net = swarm.dht as unknown as { online?: boolean };
    let reachable = net.online !== false;
    swarm.dht.on('network-update', () => {
      if (this.swarm !== swarm) return;
      const was = reachable;
      reachable = net.online !== false;
      if (reachable && !was) this.networkBack();
      const now = this.relayOffered + String(this.relayPublic);
      if (now === relaySaid) return;
      relaySaid = now;
      for (const l of this.links.values()) if (l.accepted) void this.helloFor(l).then((h) => l.send(h), (e: Error) => this.logUnlessClosing(e));
    });
  }

  /**
   * The key this device is under on the DHT (0677): a member's of the week, from the secret; a server's, or a device's
   * joining (it knows no secret yet), its device key.
   */
  private swarmKey(): SecretPair {
    if (!this.ws.secret || this.o.joining || this.isServerDevice(this.myKey)) return this.key;
    return weeklyKeyPair(this.ws.secret, this.myKey, weekOf());
  }

  /**
   * The members' keys of the week (weekly), worked out again where the members, the secret or the week changed: each
   * member not a server's, this week's and last, under the secret and the one before it on record. A fork's, the
   * devices of the workspace it came from too, under that one's secret, and by their own keys as well (that
   * workspace's servers are under those).
   */
  private async weeklyKeys(): Promise<void> {
    const week = weekOf();
    const members = this.ws.secret ? (await this.identity.members()).map((m) => m.key).filter((k) => k !== this.myKey && !this.isServerDevice(k)) : [];
    const before = this.ws.secret ? await this.secretBefore() : null;
    const secrets = [this.ws.secret, ...(before ? [before] : [])].filter(Boolean);
    const originId = this.ws.forkedFrom?.split('@')[0];
    const originSecret = originId && this.ws.secret ? await this.identity.originSecret() : null;
    const origin = originId && originSecret ? [...(await this.identity.devicesOf(originId))].filter((k) => k !== this.myKey) : [];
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

  /** The workspace's secret before the one it has now, as the records say (the latest made before it), if any. */
  private async secretBefore(): Promise<string | null> {
    const made = (await this.identity.records()).filter((r) => r.kind === 'secret' && r.workspace === this.ws.id);
    const current = made.find((r) => r.subject === this.ws.secret);
    const earlier = made.filter((r) => r.subject !== this.ws.secret && (!current || r.at <= current.at));
    if (!earlier.length) return null;
    return earlier.reduce((a, b) => (b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a)).subject;
  }

  /**
   * On the DHT under the key this device should be under now (swarmKey): at a new week, with a new secret, once
   * joined, its swarm made again under it (announcing.ts, retopic, which then joins its topics anew). Its connections
   * through the DHT close, and are made again at once, as each device dials the others.
   */
  private async rekey(): Promise<void> {
    await this.weeklyKeys();
    const swarm = this.swarm;
    if (!swarm || this.closing || this.away.suspended) return;
    const want = this.swarmKey();
    if (want.publicKey.equals(swarm.keyPair.publicKey)) return;
    const dht = await useDht(this.o.bootstrap?.map(bootstrapNode), this.dhtOptions);
    if (this.closing || this.swarm !== swarm) return void (await dht.destroy());
    this.swarm = this.makeSwarm(dht, want);
    this.watchNetwork(this.swarm);
    this.announcing.discoveries.clear();
    this.reaching.letGo();
    this.o.log(`peers: on the DHT under ${want.publicKey.equals(this.key.publicKey) ? 'this device’s key' : 'this week’s key'} now`);
    void swarm.destroy().catch((e: Error) => this.logUnlessClosing(e));
    for (const m of await this.devicesToDial()) this.dial(m.key);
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

  /**
   * The network back (the DHT reached again, or the device's app says it is online again: peers.ts): the workspace's
   * devices and servers looked up and dialled at once (reach.ts, lookNow), as when the app comes back from the background.
   * Not while in the background, nor closing: resume does it then.
   */
  networkBack(): void {
    if (this.closing || this.away.suspended) return;
    this.reaching.lookNow();
  }

  /** The port this process takes TCP connections on, once it does (tcp.ts): for a server device on this computer to dial (0170). */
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

  /** The web sides of the workspace's servers (0268), as each last said (serverWord.ts, serverWebOrigins). */
  serverWebOrigins(): Promise<{ device: string; web: string }[]> {
    return this.serverWord.serverWebOrigins();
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
    // A copy (0376) goes on making no base until it holds what the device it came from holds (mayMakeBase).
    if (this.o.copying) this.awaitRecordsOf([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    Object.assign(this.o, o, { joining: false, copying: false, ticket: undefined });
    this.events = events;
    await this.self.syncPerson();
    // The members the join learned of: just paired, so dialled.
    for (const m of await this.identity.members()) this.dial(m.key);
    // How it merges, and the records, which the join's hello did not carry.
    await this.membersChanged();
    for (const link of [...this.links.values()]) {
      if (link.accepted) events.accepted?.(link);
      else if (link.hello) await this.hearing.hello(link, link.hello);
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
  signingKeyNow(): Promise<SigningKey> {
    return this.self.signingKeyNow();
  }

  /**
   * The key the commits made here are signed with (0035): this computer's
   * signing key for its person, vouched for by their identity if this computer
   * keeps it. A host is one person, whoever edits through it.
   */
  async signingKey(): Promise<SigningKey> {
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

  /** Whether the link this device joined by has opened the workspace's own history here (0757), or holds no key to it. */
  private historyLinkDone = false;

  /**
   * The workspace's own history opened by the key in the link this device joined by (0757): its lockbox, which carriers
   * keep, opened with it and sealed for this device, so that a newcomer reads it whoever is online. Tried as space keys
   * come and as the members change, until it opens.
   */
  private async historyFromLink(): Promise<void> {
    if (this.historyLinkDone || this.closing || !this.access.policy?.sealed) return;
    const code = await this.identity.joinedLink().catch(() => null);
    let seed: string | undefined;
    try {
      seed = code ? decodeLink(code).historyKey : undefined;
    } catch {
      seed = undefined;
    }
    if (!seed) {
      this.historyLinkDone = true;
      return;
    }
    const secretKey = Buffer.from(seed, 'hex');
    const opened = await this.spaceKeys.fromLink(this.access.policy.everyone, { publicKey: xwingPublicOf(secretKey), secretKey }).catch((e: Error) => {
      this.o.log(`peers: the key in the link this device joined by not used: ${e.message}`);
      return false;
    });
    if (!opened) return;
    this.historyLinkDone = true;
    this.o.log('peers: the workspace’s history opened by the key in the link this device joined by');
    this.sealedPacks.retry();
  }

  /** Whether the workspace is sealed (0073, *Decided* 15), as the policy was when the members last changed. */
  get sealed(): boolean {
    return !!this.access.policy?.sealed;
  }

  /** Whether this device reads no space: a server of a sealed workspace (0073, step 4), a carrier of their packs. */
  private readsNoSpace(): boolean {
    return !!this.access.policy?.sealed && this.access.isServerDevice(this.myKey);
  }

  /** Whether a device is withheld the workspace's branches (0757: a server of a sealed workspace). */
  withholdsBranches(device: string): boolean {
    return this.access.withholdsBranches(device);
  }

  /** The servers of this workspace that a release speaking `release` would leave behind (0293: serverWord.ts, serversLeftBehind). */
  serversLeftBehind(release: { protocol: number; min: number }): Promise<{ key: string; name: string; release: string | null }[]> {
    return this.serverWord.serversLeftBehind(release);
  }

  /** Whether it let past versions go (0771), said again to the others whenever that changes. */
  private async hearLetGo(): Promise<void> {
    try {
      const list = letGoListFor(await this.o.git.gitDir());
      if (this.closing) return;
      const said = (holds: boolean) => {
        if (holds === this.letGoAny) return;
        this.letGoAny = holds;
        this.saying.sayOffers(this.offersNow());
      };
      this.unsetLetGoSaid = list.onHolds(said);
      said(await list.holds());
    } catch (e) {
      this.logUnlessClosing(e as Error);
    }
  }

  /** Whether this device keeps the full history (0073 step 6, 0756): its option, else the device's setting. */
  private fullHistory(): boolean {
    return !(this.o.currentContent ?? pastVersionsFetched());
  }

  /** A round of keeping past versions now (0769: the versions opened lately let go of at once), done when it is. */
  pastVersionsRound(): Promise<void> {
    return this.pastVersions.round();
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
   * Whether a device that let this one in is held back (0670): it may have been taken out since the link was made, and
   * welcomed this one from what it had then. Until another device of the workspace shows it in still (confirmHeld),
   * nothing of this device's own is served it (fetches), sent it (rooms' edits) or said to it (where its branches are).
   */
  heldBack(device: string): boolean {
    return this.held.has(device);
  }

  /** Hold back a device that let this one in (welcomes.ts), until another shows it in still. */
  async holdBack(device: string): Promise<void> {
    if (this.held.has(device)) return;
    this.held.add(device);
    await this.identity.setHeldBack([...this.held]);
    this.o.log(`peers: ${device.slice(0, 8)}… let this device in; nothing of this device's is given it until another device of the workspace shows it is in still`);
  }

  /**
   * Another device of the workspace (`by`) said which records it holds (its hello's digest), and this one now holds
   * the same (its records taken, or the same already): the devices held back are in, as both now say, or out, and let
   * go of already (gossip.ts, changed).
   */
  private async confirmHeld(by: PeerLink): Promise<void> {
    if (!this.held.size || !by.accepted || by.closed || this.held.has(by.key) || this.removedKeys.has(by.key)) return;
    const said = by.hello?.workspace === this.ws.id ? by.hello.digest : undefined;
    if (typeof said !== 'string' || said !== digestOf(await this.identity.records())) return;
    const out = new Set(await this.identity.removed());
    for (const k of [...this.held]) {
      this.held.delete(k);
      if (out.has(k)) {
        this.o.log(`peers: ${k.slice(0, 8)}…, which let this device in, is out of the workspace, as ${by.remote ?? by.key.slice(0, 8)} shows: nothing of this device's was given it`);
        continue;
      }
      this.o.log(`peers: ${k.slice(0, 8)}…, which let this device in, is in the workspace still, as ${by.remote ?? by.key.slice(0, 8)} shows`);
      // Told where this device's branches are now: what it fetched meanwhile was refused (transfer.ts).
      const l = this.links.get(k);
      if (l?.accepted && !l.closed) {
        this.refsUnsaid.add(l);
        void this.refsMissed(l).catch((e: Error) => this.logUnlessClosing(e));
        // And, in a sealed workspace, the space keys and pack logs held from it meanwhile (sayKeys).
        this.sayKeys(l);
        this.events.heldIn?.(l);
      }
    }
    await this.identity.setHeldBack([...this.held]);
  }

  /**
   * Say a device's space keys and pack logs (0073): none to a device held back (0670), whose work could carry this
   * device's to it unseen by plain git's hold (transfer.ts); said once another device shows it in (confirmHeld).
   */
  private sayKeys(link: PeerLink): void {
    if (this.heldBack(link.key)) return;
    void this.spaceKeys.say(link).catch((e: Error) => this.logUnlessClosing(e));
    void this.sealedPacks.say(link).catch((e: Error) => this.logUnlessClosing(e));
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
  async refresh(steps?: StepTimer): Promise<void> {
    // Its parts timed where it is a part of starting (0726: a phone's start, 0.4–0.95 s in this, said by part).
    steps?.begin('reading the workspace’s policy: who is out');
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
    steps?.begin('reading the workspace’s policy: what each may do');
    await this.access.update().catch((e: Error) => this.o.log(`peers: could not read the workspace's policy: ${e.message}`));
    // Sealed since (0073, *Decided* 15): a device linked that does not know the marker let go.
    this.hearing.turnAwayOlder(this.links.values());
    // A server of a sealed workspace (0073, step 4): a carrier, which lets go of every space it held.
    if (this.readsNoSpace()) this.events.carrying?.();
    // The members' keys of the week, as the members now are (0677).
    steps?.begin('reading the workspace’s policy: the keys of the week');
    if (this.ws) await this.weeklyKeys();
    steps?.begin('reading the workspace’s policy: who signs commits');
    // The keys commits here are signed with, named by their person (or device), as git checks them.
    const signers: { name: string; key: string }[] = [];
    for (const d of [{ key: this.myKey, name: this.name }, ...(await this.identity.members())]) {
      const key = await this.identity.signingKeyOf(d.key);
      if (key) signers.push({ name: (await this.identity.personOf(key))?.name || d.name, key });
    }
    await writeAllowedSigners(this.o.git, join(this.o.stateDir, 'allowed_signers'), signers).catch((e: Error) => this.o.log(`peers: allowed signers: ${e.message}`));
  }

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

  /**
   * A connection made. Through the DHT, it is known by whose it says it is first (whose.ts, 0677: a member is there
   * under a key of the week), and judged again by that key; this layer's own are made under the device key already.
   */
  private connected(conn: SwarmConnection): void {
    if (this.connections.isOwn(conn)) return this.linkUp(conn, conn.remotePublicKey.toString('hex'));
    // Through the DHT: gone quiet (its keepalives stop) counts as gone, as for this layer's own (QUIET_MS).
    (conn as unknown as { setTimeout?(ms: number): void }).setTimeout?.(QUIET_MS);
    conn.on('error', () => undefined);
    // The other end's link opens its control channel as it connects: held, not refused, until this end's link opens it
    // too (protomux refuses a channel opened at one end that nothing here waits for).
    const mux = Protomux.from(conn);
    let release = () => undefined as void;
    const held = new Promise<void>((resolve) => (release = resolve));
    mux.pair({ protocol: CONTROL }, () => held);
    void whose(conn, this.key).then((key) => {
      const under = conn.remotePublicKey.toString('hex');
      const gone = (conn as unknown as { destroyed?: boolean }).destroyed;
      if (!key || gone || this.closing || (key !== under && (key === this.myKey || this.refuse(key) || this.connections.keepsOwn(key) || this.o.direct?.(key) === false))) conn.destroy();
      else this.linkUp(conn, key);
      mux.unpair({ protocol: CONTROL });
      release();
    });
  }

  /** The keys a device may be under on the DHT: a member's of the week (weekly), else its own. */
  private dhtKeysOf(device: string): string[] {
    return this.weekly.keys.get(device) ?? [device];
  }

  /** A link on a connection, to the device whose it is (`key`). */
  private linkUp(conn: SwarmConnection, key: string): void {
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
      // Joining: its welcome, and all its records, come from a device it has not let in yet (welcomed): as much as they
      // may be, and no more (0803).
      beforeLetIn: this.o.joining ? JOINING_BEFORE_LET_IN : BEFORE_LET_IN,
      log: (m) => this.o.log(m),
      budget: this.budget,
      key,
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
    link.said = this.saying.sendHello(link).catch((e: Error) => this.o.log(`peers: ${e.message}`));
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

  /** A message from a device, taken (inbox.ts): as each link serves them, and as the tests hand them in. */
  private message(link: PeerLink, m: ControlMessage): Promise<void> {
    return this.inbox.take(link, m);
  }

  /** Signed records (records.ts): each taken if its signer may make it, whoever passed it on (gossip.ts, takeRecords). */
  private async takeRecords(link: PeerLink, records: unknown[]): Promise<void> {
    await this.gossiping.takeRecords(link, records);
    // A fresh start of the policy among them (0712), the owner's: pinned, and the topics and members as it has them.
    if (!this.o.joining && (await this.identity.followStart((m) => this.o.log(m)).catch(() => false))) {
      void this.retopic();
      void this.membersChanged().catch((e: Error) => this.logUnlessClosing(e));
    }
    if (this.recordsAwaited && this.recordsAwaited.keys.has(link.key) && typeof link.hello?.digest === 'string' && link.hello.digest === digestOf(await this.identity.records())) this.recordsAwaited.keys.clear();
    this.keepBase();
    await this.confirmHeld(link);
  }

  /** The base opened, or made, and given the records it lacks (0504): after records taken or made here. */
  private keepBase(): void {
    // Not while joining, nor copying: the host that starts after opens it (one program at a time holds a base).
    if (!this.closing && !this.o.joining && !this.o.copying) void this.keeping.ensure(this.mayMakeBase()).catch((e: Error) => this.logUnlessClosing(e));
  }

  /**
   * The devices a copy came from (0376), whose records it waits for before it may make a base (0504), and until when.
   * The copy is made from the records your settings listed, which may be from before the workspace's `base` record; and
   * the device it came from sends its records only once the copy goes on as a member (becomeMember). An owner's device
   * making a base then made a second one, beside the base the workspace already had (seen on CI, yourWorkspaces.test).
   */
  private recordsAwaited: { keys: Set<string>; timer: NodeJS.Timeout } | null = null;

  private awaitRecordsOf(keys: string[]): void {
    if (!keys.length) return;
    const timer = setTimeout(() => {
      this.recordsAwaited = null;
      this.keepBase();
    }, RECORDS_AWAITED_MS);
    timer.unref?.();
    this.recordsAwaited = { keys: new Set(keys), timer };
  }

  /**
   * Whether a base may be made here, where the workspace names none: not by a copy until it holds the records of a
   * device it came from (its hello's digest the same as this one's), unless all of them have gone, or a while has
   * passed: then as any device of the owner's, so that a workspace is never left with no base.
   */
  private mayMakeBase(): boolean {
    const w = this.recordsAwaited;
    if (!w) return true;
    if (w.keys.size && [...w.keys].some((k) => { const l = this.links.get(k); return !!l && l.accepted && !l.closed; })) return false;
    clearTimeout(w.timer);
    this.recordsAwaited = null;
    return true;
  }

  /**
   * The members changed: tell the other devices (not `except`, which told this
   * one) the records taken or made here since, and a new hello (gossip.ts, membersChanged).
   */
  membersChanged(except?: PeerLink): Promise<void> {
    this.keepBase();
    void this.historyFromLink();
    // Who reads a space may have changed: what this device holds of each said again to those who read it now.
    this.spaceKeys.sayAll();
    // A device's X-Wing key named since: the epochs sealed to its box key sealed to it too, for carriers to keep (0777).
    void this.spaceKeys.sealToNamed().catch((e: Error) => this.logUnlessClosing(e));
    this.sealedPacks.sayAll();
    void this.sealedPacks.spacesMoved({ readersChanged: true }).catch((e: Error) => this.logUnlessClosing(e));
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
  /** Said in the log, as the node says what it does. */
  log(m: string): void {
    this.o.log(m);
  }

  private logUnlessClosing(e: Error): void {
    if (!this.closing) this.o.log(`peers: ${e.message}`);
  }

  /** Where this device's components' data is (data.ts): none read where it keeps none (NodeOptions.data). */
  dataRefs(): Promise<Record<string, string>> {
    return this.o.data === false ? Promise.resolve({}) : dataRefs(this.o.git);
  }

  /**
   * Links not let in yet when this device's branches moved (broadcastRefs): their hello may have gone before the move,
   * saying where the branches were, and nothing said it since. Told as each is let in (refsMissed).
   */
  private readonly refsUnsaid = new WeakSet<PeerLink>();

  /** Tell every connected device where this one's branches and device data are, and the spaces each may read (0066). */
  async broadcastRefs(heads: Record<string, string>, data: Record<string, string>): Promise<void> {
    // The spaces read once, and each device told those its person may read (0071: not once for each device).
    const listed = await this.o.git.refs(SPACES);
    // Each space's moves sealed in this device's pack log of it, where its person reads it (0073, step 3a).
    void this.sealedPacks.spacesMoved().catch((e: Error) => this.logUnlessClosing(e));
    for (const link of this.links.values()) {
      if (this.removedKeys.has(link.key)) continue;
      // Held back (0670): told once another device shows it in still (confirmHeld).
      if (this.held.has(link.key)) {
        this.refsUnsaid.add(link);
        continue;
      }
      // No branches nor shelves to a server of a sealed workspace, which carries them sealed (0757).
      const withheld = this.access.withholdsBranches(link.key);
      if (link.accepted) link.send({ type: 'refs', heads: withheld ? {} : heads, data: withheld ? {} : data, spaces: await this.access.spaceHeads(link.key, listed) });
      else if (!link.closed) this.refsUnsaid.add(link);
    }
    // Phones away that lack them, woken (0400): not one connected now (told just now), nor one out of the workspace.
    const here = new Set([...this.links.values()].filter((l) => l.accepted && !l.closed).map((l) => l.key));
    for (const k of this.removedKeys) here.add(k);
    this.saying.wakes.changed(heads, here);
  }

  /**
   * A device let in on a link this device's branches moved while it was not (refsUnsaid): told where they are now. Its
   * hello there said where they were before, and the device, thinking itself up to date, would fetch nothing until
   * they moved again (your workspaces, 0376: an entry written once, never read on your other computer).
   */
  private async refsMissed(link: PeerLink): Promise<void> {
    if (!this.refsUnsaid.delete(link)) return;
    await link.said;
    const [heads, data] = await Promise.all([this.heads(), this.dataRefs()]);
    if (link.closed || this.removedKeys.has(link.key)) return;
    const withheld = this.access.withholdsBranches(link.key);
    link.send({ type: 'refs', heads: withheld ? {} : heads, data: withheld ? {} : data, spaces: await this.access.spaceHeads(link.key) });
  }

  /** Tell every connected device something. */
  broadcast(m: ControlMessage): void {
    for (const link of this.links.values()) if (link.accepted) link.send(m);
  }

  /** The app going to the background (away.ts, suspend). */
  suspend(): Promise<void> {
    return this.away.suspend();
  }

  /** Back from the background (away.ts, resume). */
  resume(): Promise<void> {
    return this.away.resume();
  }

  /** A round in the background (a phone woken to sync, 0327), once resumed (away.ts, settle). */
  settle(deadline: number, quiet = 2000): Promise<{ met: number; settled: boolean; metMs: number | null; busyMs: number }> {
    return this.away.settle(deadline, quiet);
  }

  /**
   * Close: once, a second call waiting for the first to be done (a join stopped by its signal closes its node, and
   * the join's own end closes it again, then takes its folder away: until then, the first close still writes there).
   */
  close(o: { quitting?: boolean; took?: (step: string, ms: number) => void } = {}): Promise<void> {
    this.closed ??= this.closeNow(o);
    return this.closed;
  }

  /** The close under way, or done (close). */
  private closed: Promise<void> | null = null;

  /**
   * The app is quitting (0774): the swarm destroyed without taking back this device's notices on the DHT one topic at
   * a time (a round trip to the nodes nearest each, a second or two for every workspace). Nothing rests on them: they
   * expire by themselves within the DHT's twenty minutes or so, as they do when a computer sleeps or loses its network,
   * and a device that finds one meanwhile tries this one, fails and goes on with the others.
   */
  private quitting = false;

  private async closeNow(o: { quitting?: boolean; took?: (step: string, ms: number) => void }): Promise<void> {
    this.closing = true;
    this.quitting = !!o.quitting;
    const timed = async (step: string, under: Promise<unknown>): Promise<void> => {
      const since = Date.now();
      await under;
      o.took?.(step, Date.now() - since);
    };
    if (this.recordsAwaited) clearTimeout(this.recordsAwaited.timer);
    this.unsetVersionSource();
    this.pastVersions.close();
    this.unsetKeepSaid();
    this.unsetLetGoSaid?.();
    this.unsetLetGoSaid = null;
    this.reaching.close();
    this.announcing.close();
    this.transfer.close();
    this.connections.close();
    await timed("the workspace's base", this.keeping.close().catch((e: Error) => this.o.log(`peers: the workspace's base: ${e.message}`)));
    await timed('pack logs', this.sealedPacks.close().catch((e: Error) => this.o.log(`peers: pack logs: ${e.message}`)));
    if (this.key) this.tunnels.unregister();
    await timed('the local network', this.local?.close() ?? Promise.resolve());
    await this.hintsStore.flush();
    for (const t of this.dialling.values()) clearTimeout(t);
    for (const link of this.links.values()) link.close();
    // Fetches under way end with their links: waited for, so none goes on writing (a pack taken in, its quarantine
    // taken away) once this device is closed.
    await timed('transfers ending', this.transfer.settled());
    await timed('the relay', this.net.release());
    await timed(this.quitting ? 'the DHT' : 'the DHT, its notices taken back', this.swarmTransport.close());
    await timed('the bridge', this.bridge.close());
  }
}
