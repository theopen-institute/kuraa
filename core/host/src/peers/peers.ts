// The host as one of a workspace's devices (see docs/decisions/0028-peers.md).
//
// Git between devices: when a device connects, or says its branches moved, this
// one fetches them (into `<device>/<branch>`) and brings them into its own
// branches: a fast-forward, or a merge made as every device makes it (0025), so
// devices converge without merging each other's merges. When this device's
// branches move, it tells the others. Rooms across devices: rooms.ts.
//
// Every member's work comes in, on every branch (0038): all devices of a
// workspace have the same say. The one exception is about convergence, not
// trust: between two devices that merge differently (another version of
// kuraa), only the one with the lower key makes the merges, and the other
// takes them.
import type { Held } from '../selfWrites.js';
import type { WakeAddress } from './wake.js';
// Of the host, its type alone (0601): what it passes on is taken where it is made, so the peer layer brings nothing of
// the host's own (its formats, session server, HTTP server, hub) with it.
import type { SyncHost } from './sync-host.js';
import { letGoAmong, onlyHere } from './onlyHere.js';
import type { HistoryWait } from '@kuraa-writer/core-routes';
import { PROTOCOL, refsSeqNow, type DataFrame, type PeerLink, type ServerHealth } from './link.js';
import { PeerNode, type NodeEvents } from './node.js';
import { PEER_SPACES } from './transfer.js';
import { SPACES } from '../base/spaceRefs.js';
import { saidByPeer } from './said.js';
import type { Settling } from './checkpointing.js';
import { compareVersions, kuraaVersion } from './versions.js';
import type { Via } from './connections.js';
import type { DataChannel, PeerData } from './data.js';
import type { KeysKnown, Person, Vouched } from './person.js';
import { deviceFor } from './personKeys.js';
import type { Role } from './policy.js';
import type { JoinRole } from './policyOps.js';
import { ANOTHER_COPY_HERE } from './identity.js';
import type { Offer } from './offers.js';
import { WorkElsewhere, type WorkGiven } from './workElsewhere.js';
import { YoursAsking, type YoursAnswerer } from './yoursAsk.js';
import { paced, SAVING_BATTERY, type Paced } from '../base/paces.js';
import { Behind } from './behind.js';
import { Bringing } from './bringing.js';
import { PerDevice } from './perDevice.js';
import { ReturnedWork } from './returned.js';
import { Members, type ClaimLink, type ClaimPlan, type ClaimShown, type LinkInfo, type PeopleInfo } from './members.js';
import { mayChange as mayChangeAt } from './gate.js';
import { commitSigner } from '../signing.js';
import { PathRules, type FileAccess, type NotKeptFile, type PermissionsInfo, type PublicationsInfo, type RulesInfo } from './pathRules.js';

/** Removing a device that signs with this computer's key: another copy of the workspace here (0138). Said by the command line too. */
export { ANOTHER_COPY_HERE };
import type { Founding } from './founding.js';
import type { ForkKnown } from './forksKnown.js';
import type { SigningKey } from '../signer.js';
import { recordKey } from './records.js';
import { latestEach } from './recordIndex.js';
import { oneEachDevice } from './deviceCopies.js';

/** How soon this device tells the others its device data changed (run outputs), in ms: sooner than branches, which come in bursts. */
const DATA_ANNOUNCE_MS = 20;

/**
 * How long, at most, a device leaving the workspace (Host.fork, goOnIn) waits for those connected to hold what it
 * said as it leaves (reachedSince), in ms: long enough for a slow connection, or one through a relay; it leaves at
 * once where they hold it, or where none is connected.
 */
const REACH_MS = 15_000;
/** How long a host stopping waits for a server connected to it to have what was done last (1132): far less where all is well. */
const HAND_OVER_MS = 5_000;

export interface PeerOptions {
  /** What this device is called, as its person named it (0332): taken by the workspace as it starts, if it differs. */
  deviceName?: string;
  /** Where this device can be woken (0400), as its hub registered it: read as the workspace's peers start. */
  wake?: () => WakeAddress | null;
  /** DHT bootstrap nodes (`host:port`): a private network, or tests. Default: Hyperswarm's public ones. */
  bootstrap?: (string | { host: string; port: number })[];
  /** The most one fetch from a device may bring, in bytes. */
  maxFetchBytes?: number;
  /** How many connections the swarm keeps (node.ts): more for a server (0112). */
  maxPeers?: number;
  /** This computer's person's identity (person.ts); default: the one this computer keeps, if any. Tests give their own. */
  person?: Person | null;
  /** Told once a workspace's peers made this computer an identity, there being none (NodeOptions.personMade). */
  personMade?: () => void;
  /** Told as a workspace's word of whose the devices are may have changed (DeviceFor.whoseChanged). */
  whoseChanged?: () => void;
  /** Told as what your settings' list says of this workspace may have changed (1088): its members, its secret, where its servers are. */
  listedChanged?: () => void;
  /**
   * A person whose identity is on another computer, which vouched for this
   * computer's signing key (0170: a server device, approved from their own
   * computer): who this computer is for, without the identity's key. Not with `person`.
   */
  vouched?: Vouched;
  /** How this computer answers a server device of its person's asking for their workspaces (0467): given only your settings' peers, on a computer that keeps your identity. */
  yoursAnswer?: YoursAnswerer;
  /** This computer's signing key (person.ts); default: the one this computer keeps, made on first use. Tests give their own. */
  signing?: SigningKey;
  /** Where the keys this computer's person revoked are kept (person.ts, revokedFile): a server device's own, beside its identity. */
  revokedFile?: string;
  /** How long a device is dialled for, and when the workspace is looked up again while one is missing, in ms (PeerNode; tests). */
  dialMs?: number;
  lookupsMs?: number[];
  /** Relays run by someone, by key (relay.ts; `--relay`): gone through when no member offers one. */
  relays?: string[];
  /** Offer the other members a relay when this network allows (relay.ts). Default: yes. */
  offerRelay?: boolean;
  /** Find devices on the local network too, with or without the internet (lan.ts). Default: yes. */
  lan?: boolean;
  /** A server's (0053): take connections over TCP on this port, for devices on networks that block UDP. */
  peerPort?: number;
  /** A server's: where others reach it over TCP (`host:port`, or a host with peerPort), told to members and in invite links. */
  publicAddress?: string;
  /** A server's: its DHT node on this port, for members to start from (with publicAddress). */
  dhtPort?: number;
  /**
   * Dial this computer's own addresses where another device's word names them (NodeOptions.dialThisComputer, 0977):
   * tests, and a server and a device on one computer. Refused otherwise.
   */
  dialThisComputer?: boolean;
  /** Where the device's one key is kept (NodeOptions.deviceKeyFrom, 1040): its hub's. */
  deviceKeyFrom?: string;
  /** Told as this device reads itself as out of the workspace (NodeOptions.deviceKeyOut, 1135): its hub's. */
  deviceKeyOut?: (workspace: string) => void;
  /** A server's web side (0170: `https://<domain>`), where its pages published are (0268): said to the members. */
  webOrigin?: string;
  /** false: never serve the public DHT. */
  serveDht?: boolean;
  /**
   * Say in the log as each device of the workspace connects and goes (the command line's, a server's above all: its
   * output is how whoever runs it sees it working). Not the desktop app's, whose log no one watches.
   */
  sayConnections?: boolean;
  /** Tests (node.ts): whether a device can be reached directly, which computer this one is on, how soon to go through another device. */
  direct?: (key: string) => boolean;
  computer?: string;
  tunnelAfterMs?: number;
  /** Spaces between readers' devices by their sealed packs alone (0073 step 3b, NodeOptions.spacesSealedOnly). */
  spacesSealedOnly?: boolean;
  /** A workspace made here founded unsealed, and never sealed by the carry (NodeOptions.unsealed: its owner's choice, 0914, or a test's). */
  unsealed?: boolean;
  /** A workspace made here founded with its sealed work on refs of its own (NodeOptions.sealedRefs, 0868). */
  sealedRefs?: boolean;
  /** What this device seals written to pack logs, not chains: a test's (NodeOptions.packLogs). */
  packLogs?: boolean;
  /** The workspace's branches by sealed packs alone (0757, a test's: NodeOptions.branchesSealedOnly). */
  branchesSealedOnly?: boolean;
  /** The current content alone, not the full history: past versions let go of, carrying kept (0756, 0829; NodeOptions.currentContent). */
  currentContent?: boolean;
  /**
   * A node that has just joined this workspace (join.ts, with `keep`), still
   * connected: gone on with (PeerNode.becomeMember) instead of starting another.
   */
  node?: PeerNode;
}

export interface DeviceInfo {
  name: string;
  key: string;
  /** Whose device it is, as their identity says (0035); null if it does not say. */
  person: string | null;
  /** A server's device (0099): in as itself, no person's. */
  server: boolean;
  /** Connected to this device. */
  online: boolean;
  /**
   * Not connected to this device, but to these (their keys), which say so: it is
   * online, and its work reaches this device through them.
   */
  through: string[];
  /**
   * It merges differently from this device (another version of kuraa, say).
   * Between the two, only the one with the lower key makes merges; the other
   * takes them, so their histories never part.
   */
  otherVersion: boolean;
  /**
   * Another copy of the workspace on this computer (0138): it signs with this
   * computer's key, so it is not removed from here (that would block this
   * computer too).
   */
  thisComputer: boolean;
  /**
   * It runs a kuraa that speaks another protocol (link.ts, PROTOCOL): newer (this
   * one is to be updated) or older (it is). The two do not sync until then.
   */
  kuraa: 'newer' | 'older' | null;
  /** The release of kuraa it said it runs, last it connected while this one ran (`0.14.1`, 0155); null: not known, or not a release. */
  release: string | null;
  /**
   * Connected (0112; any device's since 0551): whether its branch holds this device's latest
   * work; and if not, since when it has not (ms since 1970). A server that keeps
   * not taking it in is no longer relied on (syncsThroughServer).
   */
  holdsMine?: boolean;
  behindSince?: number | null;
  /** A server's, connected (0121): how it says it stands (room on its disk, when it last took in work). */
  health?: ServerHealth | null;
  /** How it is connected here (0053): on the local network, over TCP to a server, through another device, or over the internet (the DHT, directly or by a relay). */
  via: Via | null;
  /** When it was last connected here (ms since 1970), if ever. */
  lastSeen: number | null;
  /** When it was last found on, with no connection got through to it, where it has not been connected since (ms since 1970, 1157). */
  notReached: number | null;
  /** When it last held this device's latest work, as far as this device knows (ms since 1970, 0551); now, while it does. */
  lastSynced: number | null;
  /** What it offers to do (0368): as it says now, connected, or as it last said; empty where it never said. */
  offers: Offer[];
}

export interface PeersStatus {
  /** This device, and whose it is (null if no identity says), and the release it runs (null: not a release, 0155). */
  device: { name: string; key: string; person: string | null; release: string | null };
  /** What this computer's network is like for connecting (PeerNode.network). */
  network: ReturnType<PeerNode['network']>;
  workspace: { id: string; forkedFrom: string | null };
  devices: DeviceInfo[];
  /**
   * This device was removed from the workspace: it took the record of it, and no
   * longer syncs. One offline when it was removed is told by the first it reaches
   * that knows (1145); until then, see noContactSince.
   */
  removed: boolean;
  /** Out because its own join was refused after the welcome (1061): its one-person link `used` by another first, or `refused` otherwise. */
  joinRefused?: 'used' | 'refused';
  /**
   * Removed, with no way back in (0138): the UI suggests claiming ownership (0753), a workspace of its own with this
   * person its owner.
   */
  mayFoundAlone: boolean;
  /**
   * Removed only because its own signing key was revoked by its own person, whose identity is kept here (0433): signing
   * in again on this device (a new signing key, POST /api/person/again) brings this copy back in.
   */
  mayComeBack: boolean;
  /**
   * Since when (ms since 1970) no other device has been connected here: the last
   * time one was, or when syncing started here if later. Null while one is
   * connected, or if there are no others. A long time may mean they are all
   * offline, or that this device was removed while it was.
   */
  noContactSince: number | null;
  /**
   * Since when (ms since 1970) some work of a space this device's person reads has waited here for its key (0777): sealed
   * while this device was away, to a key only another reader's device passes on; or its own work there has waited to be
   * sealed for want of it (0868, step 7). Null where none waits.
   */
  keyAwaitedSince: number | null;
  /** This device waits for its person's own key (1041: self.ts), which another device of theirs, on once, or their recovery key gives it; what is sealed for them opens then. */
  ownKeyAwaited: boolean;
  /** This device's person's own key is still to be named by their identity (1041: self.ts): kept `here`, in this device's key store, where they confirm it is them; or `elsewhere`. Null where it is named. */
  ownKeyOwed: 'here' | 'elsewhere' | 'server' | null;
  /**
   * Work held back for policy operations this device lacks (0071; 0899, R2): whose, on what, and since when it has
   * waited while some device was connected to ask (null: none asked yet). Each is given up on after an hour of that.
   */
  policyWaits: { what: string; from: string; since: number | null }[];
  /** The people of the workspace, as its policy says (0066). */
  people: PeopleInfo;
  /** Why the workspace's records are no longer taken here, if they are not (0136: Identity.tooLarge). */
  tooLarge?: string;
  /** How far the workspace's policy has settled here (0903); null before its first reading. */
  settling: Settling | null;
  /** Records this device made too many of lately, by kind, held back (0745: selfWrites.ts). */
  writesHeld: Held[];
}

/** A device's kuraa beside this one's, from the protocol it speaks; null: the same, or not known. */
/** A device not in step with this one (Peers.apart): its name, whose it is, a server's, and whether it runs an older Kuraa than this one. */
/** A device not in step (0846, 0962); `yours`: this device's person's own (0995 step 7: theirs to update, where older). */
export interface ApartDevice { name: string; person: string | null; server: boolean; older: boolean; yours?: boolean }

const versionOf = (p: number | undefined) => (p === undefined || p === PROTOCOL ? null : p > PROTOCOL ? 'newer' : 'older');

/**
 * What the peer layer asks of live editing across devices (rooms.ts, 0077), where its host has it: each link's coming
 * and going told, its room messages handed on, which devices have a document open. The host makes it (Host.peerRooms),
 * given the node (0601 §5 step 2); a host with no live editing gives none, and the peer layer then has no rooms.
 */
export interface PeerRooms {
  connected(link: PeerLink): void;
  disconnected(link: PeerLink): void;
  /** Where another device's spaces are, or this one's, moved (1000 A17: which devices have a file's move into a space). */
  spacesMoved?(): void;
  /** Who may change what, as this device knows it, may have changed (1000 R1). */
  rulesMoved?(): void;
  message(link: PeerLink, raw: { type: 'room'; [k: string]: unknown }): void;
  /** The devices in a session of this path now. */
  devicesWith(path: string): PeerLink[];
  close(): void;
  /** A device opened a document here (told once a session of it starts with that device). */
  onOpened: ((link: PeerLink, path: string) => void) | null;
}

/** The most commits kept of what one device said in the clear (Peers.saidClear). */
const SAID_IN_CLEAR_MOST = 5000;

export class Peers {
  readonly node: PeerNode;
  /** Live editing across devices, as the host made it (rooms.ts); null for a host with none. */
  readonly rooms: PeerRooms | null;
  /** The host's maker of its device data, given (constructor): null where it gives none. */
  private readonly makeData: ((channel: DataChannel) => PeerData) | null;
  /** Whether it was given live editing (rooms): told to the node, which says so in its hello (0601). */
  private readonly roomsGiven: boolean;
  /** What each device keeps of its own for components, shared with the others (0319): the host's, made by what it gave (`makeData`) once started, carried on the channel this gives (data.ts); null in a host that gives none. */
  data: PeerData | null = null;
  /** What each link last said of its branches and spaces: device data alone needs no sync of branches. */
  private readonly refsSaid = new WeakMap<PeerLink, string>();
  private announceTimer: NodeJS.Timeout | undefined;
  private stopRefs: (() => void) | null = null;
  private closed = false;
  /** When syncing started here (ms since 1970): no device connected since then, at the most, for noContactSince. */
  private readonly started = Date.now();

  /**
   * Told when what `status()` says may have changed (0622): a device connected or gone, its branches moved, the members,
   * its offers, whether it holds this device's work. The host says so on its change feed, for pages to read it again.
   */
  onStatus: (() => void) | null = null;

  private statusChanged(): void {
    if (!this.closed) this.onStatus?.();
  }

  private readonly events: NodeEvents = {
    accepted: (link) => {
      if (this.opts.sayConnections) this.host.log(`peers: ${this.said(link)} connected${link.way ? ` (${link.way})` : ''}`);
      this.rooms?.connected(link);
      this.rooms?.spacesMoved?.();
      this.refsSaid.set(link, JSON.stringify([link.heads, link.spaces]));
      this.syncFrom(link);
      this.syncData(link);
      this.node.sealedHeard(link);
      // What was asked of it while its link was replaced (1000 A11): asked again on this one, the doer joining it.
      this.elsewhere.work.back(link);
      // Work waiting for a device (0368): sent, where this one would do it.
      this.elsewhere.devices();
      this.statusChanged();
    },
    // This device listened as out until now: the sessions it is in were not said to the device (rooms' linksFor), so it
    // would not see this one in them, nor reach a holder through it.
    backIn: (link) => this.rooms?.connected(link),
    closed: (link) => {
      if (this.opts.sayConnections && link.accepted) this.host.log(`peers: ${this.said(link)} gone`);
      this.rooms?.disconnected(link);
      this.yours.closed(link);
      // What was asked of it waits a moment for it to connect again (1000 A11: a link is replaced by closing it first).
      if (!this.node.links.get(link.key)?.accepted) this.elsewhere.work.lost(link.key);
      // Whether it went with this device's latest work (0551), kept at once; a member's device behind starts afresh
      // when it comes back (a server's is kept: one that keeps not taking work in is not relied on, syncsThroughServer).
      if (link.accepted && this.sameWorkspace(link)) {
        void this.holding(link, undefined, true).catch(() => undefined).finally(() => {
          if (!this.node.can(link.key, 'relay') && !this.node.links.get(link.key)?.accepted) this.behind.forget(link.key);
          this.statusChanged();
        });
      } else this.statusChanged();
      this.data?.disconnected(link.key);
      this.sync.gone(link);
    },
    refs: (link) => {
      // Its branches or spaces moved: synced. Device data alone (said often, while code runs): only that (0071).
      const said = JSON.stringify([link.heads, link.spaces]);
      if (this.refsSaid.get(link) !== said || !link.heads) {
        this.refsSaid.set(link, said);
        this.syncFrom(link);
        this.rooms?.spacesMoved?.();
        this.statusChanged();
        this.saidClear(link);
        // A carrier keeping plain history its carried packs were not known to hold (0832): asked again, by what is said now;
        // and a server of a sealed workspace told heads at all (vouchSealed: a member saying which of its own its sealed
        // work holds), which after a restart has not looked yet.
        if (this.toldUnheld || (Object.keys(link.heads ?? {}).length && this.node.withholdsBranches(this.node.myKey))) this.dropSpacesAgain();
        // And one keeping plain a space sealed since (0938), as for the whole workspace.
        if (this.toldUnheldSome) void this.dropSealedSpaces();
        // Its plain heads, said by a server of a sealed workspace: which this device's sealed work holds, said back.
        if (this.node.withholdsBranches(link.key)) void this.holding(link).catch(() => undefined);
      }
      this.syncData(link);
      // Its sealed refs (0868): fetched where not as here.
      this.node.sealedHeard(link);
    },
    // A space as a device's sealed packs left it (0073 step 3b): brought in, as its fetched spaces are.
    sealed: (by, space) => void this.sync.bringSealed(by, space),
    // A server of a sealed workspace (0073, step 4): every space it held let go of.
    carrying: () => this.dropSpacesAgain(),
    // A server of a workspace not sealed (0938): the spaces sealed on their own it held let go of.
    carryingSome: () => void this.dropSealedSpaces(),
    // A log it carries grew, where it kept plain history its carried packs were not known to hold (0832): asked again, as
    // the packs may hold it now and the device that sealed them say no more heads (its refs said before its log grew).
    carriedGrew: () => {
      if (this.toldUnheld) this.dropSpacesAgain();
      if (this.toldUnheldSome) void this.dropSealedSpaces();
    },
    // Sealed work taken in (0849): `server status` says when work last came in by it too, as by a fetch.
    carriedTaken: () => {
      this.sync.lastBrought = Date.now();
    },
    // Records came (the policy work waits for may be among them): what waits is tried again now.
    members: () => {
      this.sync.retryNow();
      this.rooms?.rulesMoved?.();
      void this.host.personMayBeKnown?.().catch((e: Error) => this.host.log(`this device's person not read: ${e.message}`));
      this.statusChanged();
      this.opts.listedChanged?.();
      // What the change brings about here (0919, reacting.ts): places given back or by links, a lost key's links closed,
      // stale links unlinked; each once per change.
      void this.members.reacting.changed().catch((e: Error) => this.host.log(`reacting to the policy: ${e.message}`));
    },
    // A device lost or stolen (0454): the hub says it in each workspace of yours (here it is reacted to as the policy changes).
    lost: (r) => {
      if (this.host.options.person) void this.host.options.person.lostKey(r).catch((e: Error) => this.host.log(`a device lost: ${e.message}`));
    },
    // Operations its commits name that it does not hold: not waited for (knownFrom). Not a server's word (0121): it could
    // so have work judged by less of the policy than there is, its makers' joins left out.
    unheld: (link, ids) => this.sync.noteUnheld(link, ids),
    room: (link, m) => this.rooms?.message(link, m),
    work: (link, m) => this.elsewhere.work.received(link, m),
    workStream: (link, ask, stream) => this.elsewhere.work.receivedStream(link, ask, stream),
    // A device said what it offers (a hello said again once its offers are made): work waiting for one, sent (0368, step 5).
    offers: () => {
      this.elsewhere.devices();
      this.statusChanged();
    },
    // Where it takes connections, another than before, said as it connected or since: your list names a server's (0789).
    reached: () => this.opts.listedChanged?.(),
    shown: (link) => {
      this.statusChanged();
      // A server of a sealed workspace saying what it holds (its health): told at once which of its plain heads this
      // device's sealed work holds (vouchSealed), not at the next minute's look.
      if (link.accepted && this.sameWorkspace(link) && this.node.withholdsBranches(link.key)) void this.holding(link).catch(() => undefined);
    },
    data: (link, shelf, frame) => void this.data?.receive(link.key, shelf, frame),
    yours: (link, m) => this.yours.received(link, m),
  };

  /** A server device asking its person's computers for their workspaces, and answering such asking (0467, yoursAsk.ts). */
  readonly yours: YoursAsking;
  /** Who may change and read what, by path, and pages published (pathRules.ts). */
  private readonly paths: PathRules;
  /** The workspace's people and devices, as this person manages them (members.ts). */
  private readonly members: Members;
  /** Other devices' work fetched, brought in and judged (bringing.ts). */
  private readonly sync: Bringing;
  /** What this device wrote before it was signed in again, put back where a merge left it out (1005). */
  private readonly returned: ReturnedWork;

  /**
   * `given`: what the host gives the peer layer of its own, each made by it from what this gives (0601 §5): its live
   * editing across devices (`rooms`), its devices' data (`data`, made as syncing starts), and the work it does for other
   * devices and asks of them (`work`, 0368). A host without them gives none.
   */
  constructor(
    private readonly host: SyncHost,
    private readonly opts: PeerOptions,
    stateDir: string,
    given: { rooms?: (node: PeerNode) => PeerRooms; data?: (channel: DataChannel) => PeerData; work?: WorkGiven } = {},
  ) {
    this.makeData = given.data ?? null;
    this.roomsGiven = given.rooms !== undefined;
    this.yours = new YoursAsking(opts.yoursAnswer ?? null, (m) => this.host.log(m));
    this.node = opts.node ?? new PeerNode({
      dir: host.dir,
      stateDir,
      serial: (fn) => host.serial(fn),
      bootstrap: opts.bootstrap,
      // A server's larger limit is for its first copy of a workspace (hub.ts, joining): each fetch after, the usual (0112).
      maxPeers: opts.maxPeers,
      deviceName: opts.deviceName,
      ...(opts.wake ? { wake: opts.wake } : {}),
      dialMs: opts.dialMs,
      lookupsMs: opts.lookupsMs,
      savingBattery: () => host.budget.budget().battery === 'save',
      relays: opts.relays,
      offerRelay: opts.offerRelay,
      lan: opts.lan,
      peerPort: opts.peerPort,
      publicAddress: opts.publicAddress,
      dhtPort: opts.dhtPort,
      serveDht: opts.serveDht,
      ...(opts.dialThisComputer ? { dialThisComputer: true } : {}),
      ...(opts.deviceKeyFrom ? { deviceKeyFrom: opts.deviceKeyFrom } : {}),
      webOrigin: opts.webOrigin,
      direct: opts.direct,
      tunnelAfterMs: opts.tunnelAfterMs,
      ...this.memberOptions(),
    }, this.events);
    this.members = new Members(this.node, { person: opts.person, keys: host.keys }, stateDir);
    this.paths = new PathRules(host, this.node, { adminOp: (op) => this.members.adminOp(op) });
    this.rooms = given.rooms?.(this.node) ?? null;
    // A device opening a document: each component told, to send it what it should have of it now (0062: runs under way).
    if (this.rooms) this.rooms.onOpened = (link, path) => this.data?.opened(link.key, path);
    this.elsewhere = new WorkElsewhere(host, this.node, stateDir, { closed: () => this.closed, savingBattery: () => this.savingBattery() }, given.work ?? null);
    this.sync = new Bringing(host, this.node, { closed: () => this.closed, data: () => this.data, behind: this.behind.since });
    this.returned = new ReturnedWork({
      git: host.git,
      stateDir,
      signingKeyNow: () => this.node.signingKeyNow(),
      me: async () => (await this.node.me())?.id ?? null,
      cutKeys: () => this.node.identity.cutKeys(),
      made: async () => {
        const policy = await this.node.identity.policy();
        return { policy: policy.founded ? policy.heads : [], workspace: this.node.ws.id };
      },
      bring: (at, commit) => host.serial((turn) => this.sync.asOwnDevice(() => (at.space ? host.bringSpace(turn, at.space, at.branch, commit) : host.bringBranch(turn, at.branch, commit)))),
      closed: () => this.closed,
      log: (m) => host.log(m),
    });
    // Who may change what, where work comes in (0066).
    host.gate = (x, y, space, o) => this.sync.gate(x, y, space ?? null, o?.ours ?? false);
    // Whether each device connected holds this device's work (0112: servers; 0551: every device, to say when it last
    // did), looked at each minute, window open or not (every five while the device saves its battery: 0389).
    this.holdingClock = paced(() => {
      for (const l of this.node.links.values()) if (l.accepted && !l.closed && this.sameWorkspace(l)) void this.holding(l).catch(() => undefined);
    }, () => (this.savingBattery() ? SAVING_BATTERY.holdingMs : 60_000), 60_000);
    // The budget changed: each clock's wait made anew, at its new pace. Online again, as the device's app says (0389): its
    // devices and servers reached at once, not at the next look (the page's warning that it does not sync lasting till).
    let online = host.budget.budget().online;
    this.stopBudget = host.budget.onBudget((b) => {
      this.holdingClock.again();
      this.elsewhere.again();
      if (b.online && !online) this.node.networkBack();
      // Online or no longer, as the device's app says (0985): the page's light told as it happens, not at its next asking.
      if (b.online !== online) this.statusChanged();
      online = b.online;
    });
    this.node.onReachable = () => this.statusChanged();
  }

  /** Whether the device saves its battery (0389): what this does on its own, less often. */
  private savingBattery(): boolean {
    return this.host.budget.budget().battery === 'save';
  }

  private readonly holdingClock: Paced;
  private readonly stopBudget: () => void;
  /** Work asked of other devices, and offered to them, of the kinds the host gives (0368, workElsewhere.ts). */
  readonly elsewhere: WorkElsewhere;

  /** Other devices' work fetched, brought in and judged (0071): bringing.ts. */
  asOwnDevice<T>(fn: () => Promise<T>): Promise<T> {
    return this.sync.asOwnDevice(fn);
  }


  /** A device as the log says it: its name (said by it, so made safe to log) and the start of its key. */
  private said(link: PeerLink): string {
    return `${saidByPeer(link.remote ?? link.hello?.name ?? 'a device', 60)} (${link.key.slice(0, 8)}…)`;
  }

  /** What the node needs of this host (the same for a node just joined). */
  private memberOptions() {
    return {
      git: this.host.git,
      // The branch a device joining checks out, as said in a welcome: HEAD where none is (0243).
      branch: async () => (await this.host.branchName()) ?? 'HEAD',
      log: (m: string) => this.host.log(m),
      merges: this.host.mergeSignature,
      ...(this.opts.deviceKeyOut ? { deviceKeyOut: this.opts.deviceKeyOut } : {}),
      awaitingHistory: () => !!this.host.awaitingHistory,
      // What it was given of live editing and of components' data: none, none said or read (0601).
      rooms: this.roomsGiven,
      data: this.makeData !== null,
      spacesSealedOnly: this.opts.spacesSealedOnly,
      ...(this.opts.branchesSealedOnly ? { branchesSealedOnly: true } : {}),
      ...(this.opts.unsealed ? { unsealed: true } : {}),
      ...(this.opts.sealedRefs ? { sealedRefs: true } : {}),
      ...(this.opts.packLogs ? { packLogs: true } : {}),
      ...(this.opts.currentContent !== undefined ? { currentContent: this.opts.currentContent } : {}),
      ...(this.host.device ? { pastVersionsFacts: this.host.device.pastVersions } : {}),
      ...(this.host.pastVersions ? { pastVersions: this.host.pastVersions } : {}),
      ...deviceFor(this.opts, this.host.keys),
    };
  }

  /**
   * Whether whoever signed a commit may change a file in the workspace's own history, by the policy as it is (1000 A17):
   * someone in the workspace, or once in it (what counts of theirs was judged as it came in: gate.ts, cuts.ts).
   */
  async signerMayChange(commit: string, path: string): Promise<boolean> {
    const signer = await commitSigner(this.host.git, commit);
    const person = signer ? await this.node.identity.personOfKey(signer) : null;
    const { policy } = await this.node.policy();
    return !!person && (policy.role(person) !== null || policy.out.people.has(person)) && mayChangeAt(policy, person, path);
  }

  async start(): Promise<void> {
    // A link in another device's commits is checked out as a file holding where it points, never as a link (gate.ts refuses them too).
    await this.host.git.setSetting('core.symlinks', 'false').catch(() => undefined);
    // The key it signs with, before anything is brought in: another than last time, where its work was as it was given it (1005).
    await this.returned.note().catch((e: Error) => this.host.log(`peers: the key this device signs with not noted: ${e.message}`));
    if (this.opts.node) await this.node.becomeMember(this.memberOptions(), this.events);
    else await this.node.start(true);
    this.opts.listedChanged?.();
    // The policy as it stands reacted to (0919): what a stop left undone, and links expired meanwhile.
    void this.members.reacting.changed().catch((e: Error) => this.host.log(`reacting to the policy: ${e.message}`));
    this.stopRefs = this.host.onRefsChanged(() => {
      this.announce();
      this.rooms?.spacesMoved?.();
      void this.returned.putBack();
    });
    void this.returned.putBack();
    this.elsewhere.start();
    const identity = this.node.identity;
    this.data = this.makeData?.({
      myKey: this.node.myKey,
      signing: () => this.node.signingKey(),
      members: () => identity.members(),
      signerOf: (key) => identity.signingKeyOf(key),
      // Whose a device is by the records of its key, and what its person may change as every device's gate judges it
      // (0978): what a device's data asks of the others counts only where its person may.
      whose: async (device, paths) => {
        const person = await identity.personOf(device);
        if (!person) return null;
        const { policy } = await this.node.policy();
        const mayChange = paths.filter((p) => !policy.founded || mayChangeAt(policy, person.key, p, this.host.spaceOf(p)));
        return { person: person.key, name: person.name, mayChange };
      },
      announce: () => this.announce(DATA_ANNOUNCE_MS),
      // As it happens (0062): about a document, to the devices with it open; anything else, to every one.
      // None to a server of a sealed workspace, which reads no shelf (0757).
      live: (shelf, frame, path) => {
        const links = path ? (this.rooms?.devicesWith(path) ?? []) : this.workspaceLinks();
        for (const link of links) if (!this.node.withholdsBranches(link.key)) link.sendData(shelf, asBuffers(frame));
      },
      liveTo: (shelf, frame, device) => {
        const link = this.node.withholdsBranches(device) ? undefined : this.workspaceLinks().find((l) => l.key === device);
        return !!link && link.sendData(shelf, asBuffers(frame));
      },
      log: (m) => this.host.log(m),
    }) ?? null;
    // Run outputs where they were kept before device data (0058; 0319): nothing reads them any more.
    for (const { name } of await this.host.git.refs('refs/kuraa/outputs/').catch(() => [])) await this.host.git.deleteRef(name, { mayFail: true });
    // Spaces as devices' sealed packs left them before (0073 step 3b): brought in, as each pack taken in from now on is.
    void this.sync.bringAllSealed().catch((e: Error) => this.host.log(`peers: sealed spaces not brought in: ${e.message}`));
  }

  /**
   * Tell the other devices this one's branches moved (soon, once for a burst),
   * and to what: a device that has those commits already (it brought them in
   * from another) does not fetch.
   */
  private announce(ms = 200): void {
    // One already due sooner stands.
    if (this.announceTimer && this.announceAt <= Date.now() + ms) return;
    clearTimeout(this.announceTimer);
    this.announceAt = Date.now() + ms;
    this.announceTimer = setTimeout(() => {
      this.announceTimer = undefined;
      // The number on what is said, taken before the refs are read (1000 A6).
      const refsSeq = refsSeqNow();
      void Promise.all([this.node.heads(), this.node.dataRefs()]).then(([heads, data]) => this.node.broadcastRefs(heads, data, refsSeq)).catch((e: Error) => this.host.log(`peers: ${e.message}`));
    }, ms);
  }

  /** When the announcement waiting is due (ms since 1970). */
  private announceAt = 0;

  /**
   * Why a copy still waiting for its history (0846) waits, said to whoever looks at the workspace: the disk all but full;
   * the policy its history names, which the devices named hold; connected, its history coming; or no device online
   * that has it (the trial, 2026-12-18: a phone joining showed an empty workspace and said nothing of why). And (0961) a
   * server that carries the workspace sealed, which never holds its history in the clear (0757): kept here sealed, not
   * waiting; and a copy whose sealed history is here but whose key no member's device has sealed for it yet.
   */
  historyWait(): HistoryWait {
    if (this.node.withholdsBranches(this.node.myKey)) return { why: 'sealed' };
    // How far it has come (0927), whatever it waits for now: what came before a link broke is still here.
    const count = this.node.copyCount();
    const came = count ? { came: count } : {};
    if (this.node.roomShort) return { why: 'room', ...came };
    const keys = this.sync.policyWaitsOn();
    if (keys.length) {
      // Named as each signed its name in the workspace's records, read again for the next time it is asked (the list is
      // asked every few seconds while a copy waits); a device not named yet left out (none: "one of its other devices").
      void this.node.identity.deviceNames().then((n) => void (this.namesForWait = n), () => undefined);
      return { why: 'policy', from: keys.flatMap((k) => this.namesForWait.get(k) ?? []), ...came };
    }
    // Here, all of it perhaps, but locked: "coming in" or "All here. Opening…" would be said for ever (0961).
    if (this.node.historyKeyAwaited) return { why: 'key', ...came };
    return { why: this.node.anyConnected ? 'arriving' : 'devices', ...came };
  }

  /** The devices' names, as historyWait last read them. */
  private namesForWait = new Map<string, string>();

  /** Whether other devices' work is still coming in (1156: Bringing.arriving), or this copy's history is. */
  get arriving(): boolean {
    return this.sync.arriving || !!this.host.awaitingHistory;
  }

  /** When work from another device was last brought in here (0112: a server's status says it); null, not since starting. */
  get lastBrought(): number | null {
    return this.sync.lastBrought;
  }

  /** Since when each device connected has not held this device's latest work (0112, 0551, 0896), by its device key. */
  private readonly behind = new Behind();

  /** This device's branch and its commit now: the work each device is asked to hold (holding). */
  private async myHead(): Promise<{ branch: string; commit: string } | null> {
    const branch = await this.host.branchName().catch(() => null);
    const commit = branch ? await this.host.git.commitAt(`refs/heads/${branch}`) : null;
    return branch && commit ? { branch, commit } : null;
  }

  /** Whether one commit has another in it (holding), the last few answers kept: asked for each device every few seconds while People is shown. */
  private readonly holdsCache = new Map<string, boolean>();

  /** A link of this workspace's, not of a separate workspace's met through it (0138): its branches say nothing of this one's. */
  private sameWorkspace(link: PeerLink): boolean {
    return !link.hello || link.hello.workspace === this.node.ws.id;
  }

  /**
   * Whether a device's branch holds this device's latest work (0112: a server's; 0551: any device's), as it last
   * said its branches, and since when it has not; kept for syncsThroughServer, and when it does, noted as the time
   * it last synced (0551). `head`: this device's, where the caller has it (undefined: read here; null: it has none); `last`: its link
   * closing, the time kept at once.
   */
  private async holding(link: PeerLink, head?: { branch: string; commit: string } | null, last = false): Promise<{ holdsMine: boolean; behindSince: number | null } | null> {
    const mine = head === undefined ? await this.myHead() : head;
    if (mine) this.behind.noteHead(mine);
    // A server of a sealed workspace holds no branch, and is said none (0757): it holds this device's latest work once
    // it holds this device's chain of the workspace's history (0868) to where the work is, as it says with its health
    // (0849). One that has not said (a release before) is said neither to hold it nor to lack it.
    if (mine && this.node.withholdsBranches(link.key)) {
      const { everyone } = await this.node.identity.policy();
      if (!link.heldChains) {
        if (this.behind.forget(link.key)) this.statusChanged();
        return null;
      }
      const theirs = link.heldChains.get(this.node.myKey);
      const holdsOne = (h: { branch: string; commit: string }) => this.node.sealedHolds(everyone, h.branch, h.commit, theirs).catch(() => false);
      const holds = await holdsOne(mine);
      if (holds) await this.vouchSealed(link, mine);
      return this.held(link, mine, holds, last, theirs ?? '', holdsOne);
    }
    const theirs = mine ? link.heads?.[mine.branch] : undefined;
    const holdsOne = async (h: { branch: string; commit: string }) => {
      const at = link.heads?.[h.branch];
      if (at === h.commit) return true;
      if (!at) return false;
      const k = `${h.commit} ${at}`;
      const known = this.holdsCache.get(k);
      if (known !== undefined) return known;
      const holds = await this.host.git.isAncestor(h.commit, at);
      if (this.holdsCache.size >= 64) this.holdsCache.delete(this.holdsCache.keys().next().value!);
      this.holdsCache.set(k, holds);
      return holds;
    };
    return this.held(link, mine, !mine || (await holdsOne(mine)), last, theirs ?? '', holdsOne);
  }

  /**
   * A server of a sealed workspace that holds this device's latest work sealed, told which of the plain heads it still
   * says it has are in that work (0832, the trial of 0868): its own commits said back, nothing it did not know. It takes
   * them as said in the clear by a device whose sealed packs it carries, and lets go of that plain history: after a
   * restart too, which forgets what members said before the workspace was sealed, and they never say it since (0757).
   */
  private async vouchSealed(link: PeerLink, mine: { branch: string; commit: string }): Promise<void> {
    const held: Record<string, string> = {};
    for (const [name, oid] of Object.entries(link.heads ?? {})) {
      if (oid === mine.commit || (await this.host.git.isAncestor(oid, mine.commit).catch(() => false))) held[name] = oid;
    }
    await this.node.sayHeldSealed(link, held);
  }

  /**
   * Whether a device holds this device's latest work, as worked out (holding): kept, with since when it has not (Behind:
   * from its oldest head still lacked, once it is seen to take more in, 0896), and when it does, the time it synced.
   */
  private async held(
    link: PeerLink,
    mine: { branch: string; commit: string } | null,
    holds: boolean,
    last: boolean,
    mark: string,
    holdsOne: (head: { branch: string; commit: string }) => Promise<boolean>,
  ): Promise<{ holdsMine: boolean; behindSince: number | null }> {
    if (await this.behind.seen(link.key, holds, mark, mine?.branch, holdsOne)) this.statusChanged();
    // Nothing written here yet: nothing it could have synced.
    if (holds && mine) this.node.noteSynced(link.key, last);
    return { holdsMine: holds, behindSince: this.behind.since.get(link.key) ?? null };
  }

  async syncFrom(link: PeerLink): Promise<void> {
    await this.sync.syncFrom(link);
    await this.dropFetched();
  }

  async syncData(link: PeerLink): Promise<void> {
    await this.sync.syncData(link);
    await this.dropFetched();
  }

  /**
   * On a server of a sealed workspace, what a fetch begun before it was sealed left here after its plain history was let
   * go of, let go of too (dropSpaces): nothing else would ask again, and it was kept readable until the server restarted.
   */
  private async dropFetched(): Promise<void> {
    if (this.closed || !this.node.withholdsBranches(this.node.myKey)) return;
    if ((await this.host.git.refs().catch(() => [])).length) this.dropSpacesAgain();
  }

  /** The devices connected of this workspace, accepted. */
  private workspaceLinks(): PeerLink[] {
    // None while this device reads itself as out and listens (node.ts, listeningOut): nothing of its own is sent, its device data neither.
    if (this.node.listeningOut()) return [];
    return [...this.node.links.values()].filter((l) => l.accepted && l.hello?.workspace === this.node.ws.id);
  }

  syncAll(): Promise<string> {
    return this.sync.syncAll();
  }

  /**
   * This device's work that no other device is known to hold (0402: before its copy is removed): onlyHere.ts. Empty:
   * everything here is held elsewhere too, as far as this device last heard.
   */
  async onlyHere(): Promise<string[]> {
    const letGo = letGoAmong(await this.node.identity.members(), (key) => this.node.offersOf(key));
    const said = this.workspaceLinks().filter((l) => !letGo.has(l.remote ?? '')).map((l) => l.spaces ?? {});
    return onlyHere(this.host.git, await this.node.heads(), { said, letGo });
  }

  /** Which of the owner's devices confirms the changes to who is in (1013): no longer this one, or this one again (node.ts, orderHere). */
  orderHere(here: boolean, to?: string): Promise<boolean> {
    return this.node.orderHere(here, to);
  }

  /** The log begun again by hand (1020; node.ts). */
  beginAgain(): Promise<string> {
    return this.node.beginAgain();
  }

  /** The workspace's people and devices, as this person manages them (0066, 0072, 0099, 0433, 0508): members.ts. */
  inviteLink(o: { hours: number | null; once: boolean; role?: JoinRole; group?: string; changes?: boolean; place?: string; owner?: boolean }, headers?: Record<string, string | string[] | undefined>): Promise<string> {
    return this.members.inviteLink(o, headers);
  }

  setChangers(to: 'everyone' | 'chosen'): Promise<void> {
    return this.members.setChangers(to);
  }

  setChanges(person: string, may: boolean): Promise<void> {
    return this.members.setChanges(person, may);
  }

  links(): Promise<LinkInfo[]> {
    return this.members.links();
  }

  revokeLink(id: string): Promise<void> {
    return this.members.revokeLink(id);
  }

  async removeDevice(key: string, o?: { secret?: boolean; closeLinks?: boolean }): Promise<{ revoked: boolean; key: string | null }> {
    if (key === this.node.myKey) await this.giveLast();
    return this.members.removeDevice(key, o);
  }

  removeServer(key: string, o?: { forGood?: boolean }): Promise<void> {
    return this.members.removeServer(key, o);
  }

  rename(name: string): Promise<void> {
    return this.members.rename(name);
  }

  /** The workspace's people, with whether its private files are sealed (0938), and how many of those this device holds. */
  async people(): Promise<PeopleInfo> {
    const [people, { policy }] = await Promise.all([this.members.people(), this.node.policy()]);
    if (!policy.founded || policy.sealed || !policy.someSealed) return people;
    const files = this.host.spaces.entries().filter(([path, space]) => policy.spaceSealed(space) && !path.endsWith('/.gitkeep') && !this.host.belongsTo?.(path)).length;
    return { ...people, privateSealed: { on: policy.privateSealed, files } };
  }

  makeOwner(person: string, headers?: Record<string, string | string[] | undefined>): Promise<void> {
    return this.members.makeOwner(person, headers);
  }

  setRole(person: string, role: Role): Promise<void> {
    return this.members.setRole(person, role);
  }

  async removePerson(person: string, o?: { closeLinks?: boolean }): Promise<void> {
    if (person === (await this.node.me())?.id) await this.giveLast();
    return this.members.removePerson(person, o);
  }

  /**
   * Before this device goes out of the workspace (1140): what is typed here written and committed, as the commits it has
   * are those that count of it from then on (its cutoff), and given to a device connected, none being taken after.
   */
  private async giveLast(): Promise<void> {
    try {
      await this.host.serial(async (turn) => this.host.commitAll?.(turn));
      await this.node.handOver(HAND_OVER_MS, true);
    } catch (e) {
      this.host.log(`peers: what was written last was not given before leaving: ${(e as Error).message}`);
    }
  }

  /** Someone who lost their identity, recognised in a new one (0686: continuity.ts). */
  recognise(lost: string, next: string): Promise<{ spacesLeft: number }> {
    return this.members.recognise(lost, next);
  }

  /** Who may change and read what, and pages published (0066, 0069, 0268): pathRules.ts. */
  /** The files with changes of this person's that were not kept lately (1084). */
  notKept(): Promise<NotKeptFile[]> {
    return this.paths.notKept();
  }

  access(path: string): Promise<FileAccess> {
    return this.paths.access(path);
  }

  mayMake(folder: string): Promise<boolean> {
    return this.paths.mayMake(folder);
  }

  /** Whether this person may change a path here, as the gate will judge it (1000 R1): pathRules.ts. */
  mayChangeHere(path: string, o?: { space?: string | null; going?: (doc: string) => boolean }): Promise<boolean> {
    return this.paths.mayChangeHere(path, o);
  }

  marks(paths: string[]): ReturnType<PathRules['marks']> {
    return this.paths.marks(paths);
  }

  readersInWords(): Promise<Map<string, string>> {
    return this.paths.readersInWords();
  }

  setAudience(path: string, audience: string[] | null): Promise<void> {
    return this.paths.setAudience(path, audience);
  }

  /** Agree, as a reader of a file's space, to whom its audience now names (0073, step 2b): pathRules.ts. */
  agreeToReaders(path: string): Promise<void> {
    return this.paths.agree(path);
  }

  /**
   * Let go of every space held, as a carrier (0073, step 4): their refs, what was fetched of them, and their files; and
   * of the workspace's branches and their files (0757). Each time the policy is read sealed here: a workspace may be
   * sealed at any time, not only across an update, so this is no carry (0754).
   */
  private async dropSpaces(): Promise<void> {
    try {
      // Only once the sealed packs it carries hold what it would let go of (0832): it may hold the only copy of commits
      // a device sent it before the workspace was sealed.
      const unheld = await this.notHeldSealed();
      if (unheld) {
        if (this.toldUnheld !== unheld) this.host.log(`peers: the workspace is sealed, but this server keeps ${unheld} of its plain history until a member's sealed packs it carries hold them`);
        this.toldUnheld = unheld;
        return;
      }
      this.toldUnheld = 0;
      const n = await this.host.serial((turn) => this.host.dropSpaces(turn, [PEER_SPACES]));
      if (n) this.host.log(`peers: the workspace is sealed, so this server let go of the ${n === 1 ? 'space' : `${n} spaces`} it held: it carries their sealed packs now`);
      // And of the workspace's own history (0757), which it carries as the everyone-space's packs.
      const b = await this.host.serial((turn) => this.host.dropBranches(turn));
      if (b) this.host.log(`peers: the workspace is sealed, so this server let go of its ${b === 1 ? 'branch' : `${b} branches`} and their files: it carries the workspace's history sealed now`);
      // And of their objects, which nothing here reaches then. Looked at each time, with none left to let go of too: a
      // ref that came meanwhile (a fetch under way, syncFrom) keeps them all until the next time.
      const o = await this.host.serial((turn) => this.host.dropUnreached(turn));
      if (o) this.host.log(`peers: the workspace is sealed, so this server let go of ${o} objects of its plain history that nothing here reaches`);
    } catch (e) {
      this.host.log(`peers: could not let go of the spaces held here: ${(e as Error).message}`);
    }
  }

  /** How many refs of plain history this server last said it keeps, not yet held sealed (notHeldSealed): said once. */
  private toldUnheld = 0;

  /**
   * Let go of the spaces sealed on their own that this server held plain (0938, step 3): a server of a workspace not
   * sealed reads its branches and its other spaces, and carries those sealed. As dropSpaces, only once the sealed packs
   * it carries hold what it would let go of.
   */
  private async dropSealedSpaces(): Promise<void> {
    try {
      const policy = await this.node.identity.policy();
      if (!policy.founded || policy.sealed || !this.node.isServerDevice(this.node.myKey)) return;
      const held = new Set([...(await this.host.git.refs(SPACES)), ...(await this.host.git.refs(PEER_SPACES))].map((r) => /\/([0-9a-f]{32})\/heads\//.exec(r.name)?.[1]).filter((id): id is string => !!id && policy.spaceSealed(id)));
      if (!held.size) return;
      const unheld = await this.notHeldSealed((name) => [...held].some((id) => name.includes(`/${id}/`)));
      if (unheld) {
        if (this.toldUnheldSome !== unheld) this.host.log(`peers: some spaces are sealed, but this server keeps ${unheld} of their plain history until a reader's sealed packs it carries hold them`);
        this.toldUnheldSome = unheld;
        return;
      }
      this.toldUnheldSome = 0;
      const n = await this.host.serial((turn) => this.host.dropSpaces(turn, [PEER_SPACES], held));
      if (n) this.host.log(`peers: ${n === 1 ? 'a space is' : `${n} spaces are`} sealed, so this server let go of ${n === 1 ? 'it' : 'them'}: it carries their sealed packs now`);
    } catch (e) {
      this.host.log(`peers: could not let go of the sealed spaces held here: ${(e as Error).message}`);
    }
  }

  /** As toldUnheld, for the spaces sealed on their own (dropSealedSpaces). */
  private toldUnheldSome = 0;

  /**
   * What each device last said of its branches and spaces in the clear (0832): a member of a sealed workspace says this
   * server none once it is sealed (0757: withholdsBranches), and the logs that hold them are carried only after, so
   * what it said before is what its carried packs are known to hold. Kept while the server runs: after a restart, what
   * it keeps it keeps (said so) until a device says its heads in the clear again.
   */
  private saidInClear = new Map<string, Set<string>>();

  private saidClear(link: PeerLink): void {
    const oids = [...Object.values(link.heads ?? {}), ...Object.values(link.spaces ?? {})];
    if (!oids.length) return;
    // Added to what it said before, not put in its place (0938): in a workspace not sealed a device goes on saying its
    // branches in the clear once a space is sealed, and says that space no more, whose tips it said before. What it
    // said is in its history still, and in the logs that pack it as it moves. The newest kept, so many at most.
    const said = [...(this.saidInClear.get(link.key) ?? []), ...oids];
    this.saidInClear.set(link.key, new Set(said.slice(-SAID_IN_CLEAR_MOST)));
  }

  /** dropSpaces asked again, once at a time (1000 R9): one workspace's, so one key. */
  private readonly dropping = new PerDevice<'spaces'>({
    stopped: () => this.closed,
    failed: (_k, e) => this.host.log(`peers: letting go of the spaces held: ${e.message}`),
  });

  /** dropSpaces asked again as a carried log grows, once at a time: asked meanwhile, once more after (a log grows by many blocks). */
  private dropSpacesAgain(): void {
    void this.dropping.run('spaces', () => this.dropSpaces());
  }

  /**
   * How many of the refs a carrier would let go of (its spaces', its branches, what it fetched of devices') hold commits
   * no member's sealed packs it carries are known to hold (0832): known by a device whose logs it carries, or whose
   * chain of that very space it holds (0868, step 7), having said a head, or a space's tip, that has the ref's commit in
   * its history. A device says its branches' heads in the clear as it meets this one, and none once they are sealed: its
   * chain of a space, begun with a whole pack only then, holds all it said of it.
   */
  private async notHeldSealed(only?: (ref: string) => boolean): Promise<number> {
    const git = this.host.git;
    const refs = [...(await git.refs(SPACES)), ...(await git.refs(PEER_SPACES)), ...(await git.refs('refs/heads/')), ...(await git.refs('refs/remotes/'))].filter((r) => !only || only(r.name));
    if (!refs.length) return 0;
    const signers = await this.node.sealedPacks.carriedSigners();
    const chains = await this.node.sealedRefs.said();
    const { everyone } = await this.node.identity.policy();
    for (const link of this.workspaceLinks()) this.saidClear(link);
    const carried = new Set<string>();
    for (const device of this.saidInClear.keys()) {
      const signer = await this.node.identity.signingKeyOf(device).catch(() => null);
      if (signer && signers.has(signer)) carried.add(device);
    }
    let unheld = 0;
    for (const r of refs) {
      const space = /\/([0-9a-f]{32})\/heads\//.exec(r.name)?.[1] ?? everyone;
      const said = new Set([...this.saidInClear].flatMap(([device, oids]) => (carried.has(device) || chains[`${space}/${device}`] ? [...oids] : [])));
      let held = said.has(r.oid);
      for (const tip of said) {
        if (held) break;
        held = await git.isAncestor(r.oid, tip).catch(() => false);
      }
      if (!held) unheld++;
    }
    return unheld;
  }

  /** Whether this device would seal the workspace now, as its owner's (0778): from the records alone. */
  async maySeal(): Promise<boolean> {
    if (this.opts.unsealed) return false;
    return this.node.identity.maySeal(await this.node.signingKeyNow());
  }

  /** Seal the workspace (0073, *Decided* 15; Seal…, 0914): the owner's word. Each device's chains begin as it is read (nodeHistory.ts, policyRead). */
  async seal(): Promise<void> {
    await this.node.identity.seal(await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /** Whether the owner reads everything, as the sealed workspace's rule (0073, step 5): the owner's word. */
  async ownerReads(on: boolean): Promise<void> {
    await this.node.identity.ownerReads(on, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /** Private files sealed, in a workspace not sealed (0938): the owner's word, in Settings' Privacy. */
  async privateSealed(on: boolean): Promise<void> {
    await this.node.identity.privateSealed(on, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /** Say no, as a reader of a file's space, to whom its audience proposes (0073, step 5): pathRules.ts. */
  declineReaders(path: string): Promise<void> {
    return this.paths.decline(path);
  }

  publications(path: string): Promise<PublicationsInfo> {
    return this.paths.publications(path);
  }

  publish(path: string, update?: string): Promise<PublicationsInfo> {
    return this.paths.publish(path, update);
  }

  unpublish(path: string, id: string): Promise<PublicationsInfo> {
    return this.paths.unpublish(path, id);
  }

  permissions(path: string): Promise<PermissionsInfo> {
    return this.paths.permissions(path);
  }

  setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }): Promise<void> {
    return this.paths.setPermissions(path, change);
  }

  spaceForNew(path: string): Promise<string | null> {
    return this.paths.spaceForNew(path);
  }

  privateSpace(): Promise<string> {
    return this.paths.privateSpace();
  }

  permitPrivateFolder(folder: string): Promise<void> {
    return this.paths.permitPrivateFolder(folder);
  }

  notListed(paths: readonly string[]): Promise<Set<string>> {
    return this.paths.notListed(paths);
  }

  whyNotMove(from: string, isFolder: boolean): Promise<string | null> {
    return this.paths.whyNotMove(from, isFolder);
  }

  moved(from: string, to: string, isFolder: boolean): Promise<void> {
    return this.paths.moved(from, to, isFolder);
  }

  setRule(path: string, by: string[]): Promise<void> {
    return this.paths.setRule(path, by);
  }

  rules(): Promise<RulesInfo> {
    return this.paths.rules();
  }

  setGroupRole(group: string, who: string, role: Role | null): Promise<void> {
    return this.members.setGroupRole(group, who, role);
  }

  redo(op: string): Promise<void> {
    return this.members.redo(op);
  }

  /** A change that had no effect no longer said in Health (0937): on all your devices, by your settings, or where they are not kept, on this one. */
  async dismissClash(op: string): Promise<void> {
    const ws = await this.node.identity.workspace();
    if (ws && (await this.host.options.yourDismissed?.()?.dismiss(ws.id, op))) return;
    await this.node.identity.dismissClash(op);
  }

  mayFoundAlone(): Promise<boolean> {
    return this.members.mayFoundAlone();
  }

  mayComeBack(): Promise<boolean> {
    return this.members.mayComeBack();
  }

  keysOf(person: string): Promise<KeysKnown> {
    return this.members.keysOf(person);
  }

  lostHere(r: Parameters<Members['lostHere']>[0]): Promise<boolean> {
    return this.members.lostHere(r);
  }

  /** The claim of ownership this person would make (0753: founding.ts, Host.fork). */
  founding(o: { reclaims?: boolean; offer?: boolean; beside?: boolean } = {}): Promise<Founding> {
    return this.members.founding(o);
  }

  /** The forks this workspace knows of (1070: forksKnown.ts). */
  forksKnown(): Promise<ForkKnown[]> {
    return this.node.identity.forksKnown();
  }

  /** This workspace told of the forks known elsewhere that it has not heard of (1070), by a device of someone in it; the others told at once. */
  async tellForks(known: readonly ForkKnown[]): Promise<void> {
    if (await this.node.identity.tellForks(known)) await this.node.membersChanged();
  }

  /** Why this person may not leave the workspace, or null (Members.whyNotLeave): asked before a claim says anything (1000 A7). */
  whyNotLeave(): Promise<string | null> {
    return this.members.whyNotLeave();
  }

  /** The claim's notice, said before leaving (0689, 0753). */
  announceFounding(f: Founding): Promise<void> {
    return this.members.announceFounding(f);
  }

  /** What claiming ownership here would do, for its dialog (0753). */
  claimPlan(): Promise<ClaimPlan> {
    return this.members.claimPlan();
  }

  /** What begins a fork beside this copy (1069: Members.forking). */
  forking(): ReturnType<Members['forking']> {
    return this.members.forking();
  }

  /** The claim of ownership a link is for, as this copy's notices say (0753). */
  claimOf(link: ClaimLink): Promise<ClaimShown | null> {
    return this.members.claimOf(link);
  }

  /** That this person joins the claim a link is for, said before leaving (0753). */
  sayJoined(link: ClaimLink): Promise<void> {
    return this.members.sayJoined(link);
  }

  /** What People proposes (0702, H5) done, as this person chose to: spaces carried over, places given back. */
  acceptProposals(): Promise<void> {
    return this.members.acceptProposals();
  }

  /** The policy as it stands reacted to (0919, reacting.ts): awaited where what it does is wanted at once (a claim made here, host.ts). */
  react(): Promise<void> {
    return this.members.reacting.changed();
  }

  mayGoOnIn(link: Parameters<Members['mayGoOnIn']>[0]): Promise<string | null> {
    return this.members.mayGoOnIn(link);
  }

  linkGenesis(genesis: string): Promise<'here' | 'ended' | 'begun' | 'other'> {
    return this.members.linkGenesis(genesis);
  }

  leave(): Promise<void> {
    return this.members.leave();
  }

  /** The records this device holds now: to ask, as it leaves, after those it makes from here on (reachedSince). */
  async recordsNow(): Promise<Set<string>> {
    return new Set((await this.node.identity.records()).map(recordKey));
  }

  /**
   * Waited on, before this device leaves the workspace (Host.fork, goOnIn), until the devices connected hold the
   * records it made since `before` (recordsNow), or for `ms` at most: each that holds them passes them on to those
   * it reaches (gossip.ts, reached). How many hold them, of how many connected; logged where some did not show it.
   */
  async reachedSince(before: Set<string>, ms = REACH_MS): Promise<{ reached: number; of: number }> {
    const me = this.node.myKey;
    const made = (await this.node.identity.records()).filter((r) => r.by === me && !before.has(recordKey(r)));
    const { reached, not } = await this.node.reached(made, ms);
    if (not.length) this.node.log(`peers: ${not.map((k) => `${k.slice(0, 8)}…`).join(', ')} did not show ${made.length === 1 ? 'it holds the record' : `they hold the ${made.length} records`} made as this device leaves, within ${Math.round(ms / 1000)} s; ${reached.length ? 'those that did pass them on' : 'any device connected later is told by those that have them'}`);
    return { reached: reached.length, of: reached.length + not.length };
  }

  /**
   * The devices not in step with this one (0846; 0962), for Health: each began a history of its own, with no commit in
   * common with the workspace's, which this device holds, and has not carried its work onto it yet. By name, whose it
   * is, and whether it runs an older Kuraa than this one (as it last said, 0155), which updating mends. None that is
   * out of the workspace.
   */
  async apart(): Promise<ApartDevice[]> {
    const keys = await this.sync.apartFrom();
    if (!keys.length) return [];
    const id = this.node.identity;
    const names = await id.deviceNames();
    const own = kuraaVersion();
    const me = (await id.personOf((await this.node.signingKeyNow()).publicKey.toString('hex')))?.key ?? null;
    const out: ApartDevice[] = [];
    for (const m of await id.members()) {
      if (!keys.includes(m.key)) continue;
      const release = this.node.releases.get(m.key);
      const person = await id.personOf(m.key);
      out.push({ name: names.get(m.key) ?? m.name, person: person?.name ?? null, server: await id.isServerDevice(m.key), older: !!own && !!release && compareVersions(release, own) < 0, yours: !!me && person?.key === me });
    }
    return out;
  }

  async status(): Promise<PeersStatus> {
    const id = this.node.identity;
    const devices: DeviceInfo[] = [];
    const mine = (await this.node.signingKeyNow()).publicKey.toString('hex');
    const names = await id.deviceNames();
    const head = await this.myHead();
    for (const m of await id.members()) {
      const link = this.node.links.get(m.key);
      const held = link?.accepted && !link.closed && this.sameWorkspace(link) ? await this.holding(link, head) : null;
      devices.push({
        name: names.get(m.key) ?? m.name,
        key: m.key,
        person: (await id.personOf(m.key))?.name ?? null,
        server: await id.isServerDevice(m.key),
        // Connected: let in, and not closed since (0782: a link closing, not yet taken off the list, said it was).
        online: !!link?.accepted && !link.closed,
        through: this.node.through(m.key).map((l) => l.key),
        otherVersion: this.node.mergesDiffer(m.key),
        thisComputer: (await id.signingKeyOf(m.key)) === mine,
        kuraa: versionOf(this.node.versions.get(m.key)),
        release: this.node.releases.get(m.key) ?? null,
        via: this.node.via(m.key),
        lastSeen: this.node.lastSeen(m.key),
        notReached: this.node.notReached(m.key),
        lastSynced: this.node.lastSynced(m.key),
        offers: this.elsewhere.offersOf(m.key)?.offers ?? [],
        ...(held ?? {}),
        ...(link?.accepted && this.node.isServerDevice(m.key) ? { health: link.health } : {}),
      });
    }
    // One entry for each device of a person's, its earlier copies here folded into it (deviceCopies.ts).
    const keyOf = new Map(await Promise.all(devices.map(async (d) => [d.key, await id.signingKeyOf(d.key)] as const)));
    const bound = latestEach('signs', await id.records());
    const listed = oneEachDevice(devices, (k) => keyOf.get(k) ?? null, (k) => bound.get(k)?.n ?? bound.get(k)?.at ?? 0);
    const connected = listed.some((d) => d.online);
    // Out too where its own join was refused after the welcome (1061): neither in nor removed, said with the reason.
    const out = (await id.removed()).includes(this.node.myKey);
    const joinRefused = out ? null : await id.joinRefusedHere();
    const removed = out || !!joinRefused;
    return {
      device: { name: this.node.name, key: this.node.myKey, person: (await id.personOf(this.node.myKey))?.name ?? null, release: kuraaVersion() },
      // A device whose app says it has no network (0985: a phone's, in airplane mode) cannot be reached, whatever the
      // DHT node has noticed: quiet, it may not for minutes.
      network: this.host.budget.budget().online === false ? { ...this.node.network(), kind: 'unreachable' as const } : this.node.network(),
      workspace: { id: this.node.ws.id, forkedFrom: this.node.ws.forkedFrom },
      devices: listed,
      removed,
      ...(joinRefused ? { joinRefused: joinRefused === 'linkUsed' ? 'used' as const : 'refused' as const } : {}),
      mayFoundAlone: removed && !joinRefused && (await this.mayFoundAlone()),
      mayComeBack: removed && (await this.mayComeBack()),
      people: await this.people(),
      noContactSince: connected || !devices.length ? null : Math.max(this.started, ...devices.map((d) => d.lastSeen ?? 0)),
      keyAwaitedSince: await this.node.keyAwaitedSince(),
      ownKeyAwaited: this.node.ownKeyAwaited(),
      ownKeyOwed: this.node.ownKeyOwed(),
      policyWaits: this.sync.policyWaits().map((w) => ({ what: w.what, from: devices.find((d) => d.key === w.from)?.name ?? 'another device', since: w.since })),
      ...(id.tooLarge ? { tooLarge: id.tooLarge } : {}),
      settling: await this.node.settling(),
      writesHeld: this.node.identity.writes.list(),
    };
  }

  /**
   * Stop. The write rules go on judging what syncs bring in until `judging` (a push to the online copies under way) is
   * done. `quitting`: the app is quitting, this device's notices on the DHT left to expire (0774). `took`: each step's
   * time, for the stop's line in the log (0774).
   */
  async close(judging?: Promise<unknown>, o: { quitting?: boolean; took?: (step: string, ms: number) => void } = {}): Promise<void> {
    this.closed = true;
    this.yours.close();
    clearTimeout(this.announceTimer);
    this.holdingClock.stop();
    this.elsewhere.stop();
    this.stopBudget();
    this.sync.stop();
    this.stopRefs?.();
    this.data?.close();
    // What was done last, to a server connected now, which is there when the others are not (1132).
    const from = Date.now();
    await this.node.handOver(HAND_OVER_MS).catch((e: Error) => this.host.log(`peers: not handed over to a server: ${e.message}`));
    o.took?.('giving a server its last changes', Date.now() - from);
    // Let fetches under way finish, but not hold closing up for long.
    let timer: NodeJS.Timeout | undefined;
    const since = Date.now();
    await Promise.race([Promise.allSettled([...this.sync.underWay(), this.returned.settled()]), new Promise((r) => (timer = setTimeout(r, 5000)))]);
    clearTimeout(timer);
    o.took?.('fetches under way', Date.now() - since);
    this.rooms?.close();
    await Promise.all([this.node.close({ quitting: o.quitting, took: o.took }), judging?.catch(() => undefined)]);
    // Only now (0071): work a sync still brings in is judged by the write rules as ever.
    this.host.gate = null;
  }
}

/** A component's message as the link sends it: its bytes as Buffers. */
function asBuffers(frame: { meta: Record<string, unknown>; data: Uint8Array[] }): DataFrame {
  return { meta: frame.meta, data: frame.data.map((b) => (Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength))) };
}
