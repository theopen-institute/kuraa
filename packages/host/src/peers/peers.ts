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
import type { WakeAddress } from './wake.js';
import { randomBytes } from '../crypto.js';
// Of the host, its type alone (0601): what it passes on is taken where it is made, so the peer layer brings nothing of
// the host's own (its formats, session server, HTTP server, hub) with it.
import type { SyncHost } from './sync-host.js';
import { describeOutcome, NotBrought, WaitingForPolicy } from '../merging.js';
import { gate, policyWaits, type GateResult } from './gate.js';
import { NamesSeen } from './namesSeen.js';
import { commitSigner } from '../signing.js';
import { digestOf } from './gossip.js';
import { clashWords } from './clashes.js';
import { changersFor, changersOf, changes, setChangers, setChanges, type Changers, type ChangersWork } from './changers.js';
import { mergeTrailerValue } from '../merging.js';
import { isoTime } from '../repository.js';
import { PEER_SPACES } from './transfer.js';
import { spaceRef } from '../spaces.js';
import { onlyHere } from './onlyHere.js';
import { PROTOCOL, type DataFrame, type PeerLink, type ServerHealth } from './link.js';
import { PeerNode, saidByPeer, type NodeEvents } from './node.js';
import type { Settling } from './baseKeeper.js';
import { kuraaVersion } from './versions.js';
import type { Via } from './connections.js';
import type { DataChannel, PeerData } from './data.js';
import type { KeysKnown, Person, Vouched } from './person.js';
import type { PresentOptions } from './present.js';
import { PUBLISHING_RULES, WORKSPACE, hashedPath, isGroupName, isRulePath, isWriter, pathsAbove, type JoinRole, type Perm, type Policy, type PolicyOp, type Role } from './policy.js';
import type { ClashInfo } from './clashes.js';
import { HttpError, NotAllowed } from '../errors.js';
import type { KeyPair } from '../keys.js';
import { ANOTHER_COPY_HERE } from './identity.js';
import type { Offer } from './offers.js';
import { offersHere } from '../offers.js';
import { runsMessage } from '../run-messages.js';
import { runsCode } from '@kuraa-writer/kernel/semantics';
import { Work, type RenderAnswer, type RenderAsk, type WorkRun } from './work.js';
import { WaitingRuns } from './waiting.js';
import { YoursAsking, type YoursAnswerer } from './yoursAsk.js';
import { join } from 'node:path';
import type { RunRecord } from '@kuraa-writer/run-kit';
import type { Publications } from '@kuraa-writer/page-kit';
import { paced, SAVING_BATTERY, type Paced } from '../paces.js';
import type { MemberRecord } from './records.js';
import { isHexKey } from './shapes.js';

/** Removing a device that signs with this computer's key: another copy of the workspace here (0138). Said by the command line too. */
export { ANOTHER_COPY_HERE };

/** How soon this device tells the others its device data changed (run outputs), in ms: sooner than branches, which come in bursts. */
const DATA_ANNOUNCE_MS = 20;
/** How long a server may not hold this device's work before it is no longer relied on to pass work on (0112). */
const SERVER_BEHIND_MS = 10 * 60_000;
/**
 * The policy operations held whole (0121): each whose parents are all held whole, back to one with none (a
 * genesis). One whose past is not all here counts as not held.
 */
export function rootedOps(ops: { id: string; parents: string[] }[]): Set<string> {
  const byId = new Map(ops.map((o) => [o.id, o]));
  const children = new Map<string, string[]>();
  const missing = new Map<string, number>();
  const ready: string[] = [];
  for (const o of byId.values()) {
    const parents = [...new Set(o.parents)];
    // A parent not here: never whole, nor anything after it.
    if (parents.some((p) => !byId.has(p))) continue;
    missing.set(o.id, parents.length);
    if (!parents.length) ready.push(o.id);
    for (const p of parents) {
      const list = children.get(p);
      if (list) list.push(o.id);
      else children.set(p, [o.id]);
    }
  }
  const whole = new Set<string>();
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) {
    whole.add(id);
    for (const c of children.get(id) ?? []) {
      const left = missing.get(c)! - 1;
      missing.set(c, left);
      if (left === 0) ready.push(c);
    }
  }
  return whole;
}

/** How long work signed by someone not in the workspace waits for their join to come here (0121). */
const PERSON_WAIT_MS = 10 * 60_000;
/** How long a server has to take in a member's latest, as they said it, before it is fetched from them directly (0121). */
const SERVER_CATCHUP_MS = 30_000;
/** Why someone may not change who reads a space (0110). */
const SPACE_CHANGERS = 'Only whoever chose who reads it, or the workspace’s owner, changes that';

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
  /**
   * A person whose identity is on another computer, which vouched for this
   * computer's signing key (0170: a seat on a server, approved from their own
   * computer): who this computer is for, without the identity's key. Not with `person`.
   */
  vouched?: Vouched;
  /** This computer's signing key is held by a server (0174: a seat on one), said in each workspace: it changes nothing about the workspace. */
  heldByServer?: boolean;
  /** A seat's person's present key (0174, step 2): changes to the workspace signed by it in their browser, once they confirm. */
  present?: PresentOptions;
  /** How this computer answers a seat of its person's asking for their workspaces (0467): given only your settings' peers, on a computer that keeps your identity. */
  yoursAnswer?: YoursAnswerer;
  /** This computer's signing key (person.ts); default: the one this computer keeps, made on first use. Tests give their own. */
  signing?: KeyPair;
  /** Where the keys this computer's person revoked are kept (person.ts, revokedFile): a seat's own, beside its identity. */
  revokedFile?: string;
  /** Whose device this is, by their identity's file (person.ts): each hub's person on a device several people use (0479). Default: personFile(). */
  personFile?: string;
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
  /** A fork of this workspace, or the workspace this one was forked from: fetched from, never merged on its own. */
  related: boolean;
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
  /** When it last held this device's latest work, as far as this device knows (ms since 1970, 0551); now, while it does. */
  lastSynced: number | null;
  /** What it offers to do (0368): as it says now, connected, or as it last said; empty where it never said. */
  offers: Offer[];
}

/** A device that offers some work (0368, Peers.offering): who it is, whether it is connected now, and what it offers. */
export interface OfferingDevice {
  key: string;
  name: string;
  server: boolean;
  /** This device's person's own. */
  own: boolean;
  online: boolean;
  /** When it was last connected, or said what it offers (ms since 1970); now, while connected. */
  lastSeen: number | null;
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
   * longer syncs. A device offline when it was removed is never told (the others
   * no longer let it reach them): see noContactSince.
   */
  removed: boolean;
  /**
   * Removed, with no way back in (0138): this copy may start afresh, a
   * workspace of its own with this person its owner (startAfresh).
   */
  mayStartAfresh: boolean;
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
  /** The people of the workspace, as its policy says (0066). */
  people: PeopleInfo;
  /** Why the workspace's records are no longer taken here, if they are not (0136: Identity.tooLarge). */
  tooLarge?: string;
  /** How far the workspace's policy has settled here (0504); null with no base yet. */
  settling: Settling | null;
}

/** Who may change a file (0066). */
export interface FileAccess {
  canWrite: boolean;
  /** The rule that counts for it: its path, who it names in words, and as the policy says it; null if none (anyone may). */
  rule: { path: string; by: string[]; who: string[] } | null;
  /** Whether this person may make rules (an admin of the workspace). */
  admin: boolean;
  /** This person (identity ID). */
  you: string | null;
  /** Who reads it: null for everyone in the workspace; else its space's audience, and that in words (0066). */
  readers: { audience: string[]; words: string } | null;
  /** This person's changes to it that were not kept (0072: they could not change it), newest first: to tell them, once. */
  notKept: { commit: string; date: string }[];
  /**
   * Where this person only reads the workspace (0508: not among those chosen to change it): the admins' names, to
   * ask, the owner first; absent otherwise.
   */
  onlyReading?: string[];
}

/** An audience in words: "Only you", "Ada and Bo", "editors", "admins". */
export function audienceWords(audience: string[], me: string | null, names: Map<string, string>): string {
  if (audience.length === 1 && audience[0] === me) return 'Only you';
  return listWords(audienceList(audience, me, names));
}

/**
 * Who reads a space in words (0110): its audience, and the owner, who reads
 * every space: "You, Bo and the owner". The workspace's servers read every
 * space too, but work for the owner: not named.
 */
export function readersWords(audience: string[], me: string | null, names: Map<string, string>, policy: Policy): string {
  const words = audienceList(audience, me, names);
  const owner = policy.owner;
  if (owner && !policy.audienceHolds(audience, owner)) words.push(owner === me ? (words.length ? 'you' : 'You') : 'the owner');
  return words.length === 1 && words[0] === 'You' ? 'Only you' : listWords(words);
}

/** An audience's entries in words, you first: "You", "Bo", "editors", "admins". */
function audienceList(audience: string[], me: string | null, names: Map<string, string>): string[] {
  const ordered = [...audience].sort((x, y) => Number(y === me) - Number(x === me));
  return ordered.map((w, i) => (w === me ? (i === 0 ? 'You' : 'you') : w === 'admins' ? 'admins' : w.startsWith('group:') ? names.get(w) ?? w.slice(6) : names.get(w) ?? `${w.slice(0, 8)}…`));
}

/** What the people chosen to change the workspace are called, wherever their group is named in words (0508), rather than its name. */
export const CHANGERS_WORDS = 'whoever can change the workspace';

/** People's names, with the group of those chosen to change the workspace (0508) in words, where there is one. */
function namesWithChangers(names: Map<string, string>, policy: Policy): Map<string, string> {
  const c = policy.founded ? changersOf(policy) : null;
  return c?.state === 'chosen' ? new Map([...names, [`group:${c.group}`, CHANGERS_WORDS]]) : names;
}

const listWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** The workspace's groups and write rules (0066). */
export interface RulesInfo {
  /** Whether this person may change them. */
  admin: boolean;
  /**
   * This computer's key is held by a server (0174: a seat), in a workspace judged by rules 14: nothing it signs
   * changes the workspace (who is in, roles, who reads what, links, its owner), whatever this person may do elsewhere.
   */
  held?: boolean;
  /** This computer's key is held by a server, under rules 14, and its person's present key signs changes in their browser instead (0174, step 2). */
  present?: boolean;
  rules: { path: string; by: string[] }[];
  groups: { name: string; entries: { who: string; role: Role; name: string | null }[] }[];
  /** Every file's and folder's permission (0069): its path (null: private, not one this device knows), who may change it, who reads what is made there. */
  permissions: { path: string | null; private: boolean; write: string[] | null; read: string[] | null }[];
  /**
   * Clashes (0078), the latest first: changes that did not count where they
   * fell in the order (0504); each in words, and whether this person may make
   * the one that lost again (an admin, as the change needs).
   */
  clashes: ClashInfo[];
}

/** A file's pages published (0268), for its Publish dialog: the feature contract's (0328). */
export type PublicationsInfo = Publications;

/** A file's or folder's permissions (0069), for its Permissions… dialog. */
export interface PermissionsInfo {
  path: string;
  folder: boolean;
  /** Its own: who may change it, and (a folder's) who reads what is made in it; null for none. */
  own: { write: string[] | null; read: string[] | null } | null;
  /** What it has from the folders above it, or the workspace: who may change it, who reads it. */
  fromAbove: { write: { path: string; by: string[] } | null; read: { path: string; audience: string[] } | null };
  /** A file's readers now: its space's audience; null for everyone. */
  readers: string[] | null;
  /** Whether this person is an admin (says who changes what, and who reads a folder). */
  admin: boolean;
  /** Whether this person may change it (a file: says who reads it). */
  canWrite: boolean;
  /** Its readers are a space's that someone else chose, which only they or the owner change (0110). */
  readersLocked?: boolean;
}

/** How long after someone changed their name People says what it was (0292): a month. */
export const RECENTLY_RENAMED = 30 * 24 * 60 * 60 * 1000;
/** A name as people would read it: two that differ only in case, spacing or how a letter is written are one. */
export const sameName = (name: string) => name.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
/** What tells apart two people of one name (0292): the start of their identity ID. */
export const idTag = (id: string) => id.slice(0, 6);

/** The workspace's people, by its policy (0066). */
export interface PeopleInfo {
  /** Whether the workspace has a policy yet (no: every member has the same say, 0038). */
  founded: boolean;
  /** Whether this person may invite people, remove devices and change who is in it. */
  admin: boolean;
  /** The workspace's owner (0070); null: one from before that has none. */
  owner: string | null;
  /** Whether this person makes, unmakes and takes out admins: the owner. */
  assignsAdmins: boolean;
  /** This computer's key is held by a server (0174: a seat), under rules 14: it changes nothing about the workspace. */
  held?: boolean;
  /**
   * Each person: `formerly`, the name they went by before, for a while after they changed it (0292: RECENTLY_RENAMED), never of you;
   * `tag`, the start of their identity ID, where someone else here goes by the same name, to tell them apart.
   */
  people: { id: string; role: Role | 'owner'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string; changes?: boolean }[];
  /**
   * Who can change the workspace as a whole (0508, changers.ts): everyone in it; the people chosen (each person's
   * `changes` says whether they are, an admin always), the rest reading only; or as a rule of another shape says,
   * set under Permissions.
   */
  changers: Changers['state'];
  /** The group of the people chosen, where they are (to name it in words, CHANGERS_WORDS, rather than by its name). */
  changersGroup?: string;
  /**
   * The servers in the workspace (0099): each by its key, what its devices call
   * themselves, its devices here, and whether this is one of them.
   */
  servers: { key: string; name: string; devices: string[]; you: boolean }[];
  /** Whether this person invites and removes servers: the owner (0099). */
  managesServers: boolean;
  /** Servers taken out before, not blocked (0121): the owner may still block one whose key went astray since. */
  formerServers: { key: string; name: string }[];
  /**
   * The latest removals (0072: people taken out, computers dropped; 0099:
   * servers), each with the names of those whose devices hold it so far, and its policy entry's id (the view of it).
   */
  removals: { op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[];
}

/** An invite link this device made, and whether it still lets people in. */
export interface LinkInfo {
  id: string;
  created: number;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used';
  /** used: the name of whom it let in, where known. */
  by?: string;
}

/** A device's kuraa beside this one's, from the protocol it speaks; null: the same, or not known. */
const versionOf = (p: number | undefined) => (p === undefined || p === PROTOCOL ? null : p > PROTOCOL ? 'newer' : 'older');

/**
 * What the peer layer asks of live editing across devices (rooms.ts, 0077), where its host has it: each link's coming
 * and going told, its room messages handed on, which devices have a document open. The host makes it (Host.peerRooms),
 * given the node (0601 §5 step 2); a host with no live editing gives none, and the peer layer then has no rooms.
 */
export interface PeerRooms {
  connected(link: PeerLink): void;
  disconnected(link: PeerLink): void;
  message(link: PeerLink, raw: { type: 'room'; [k: string]: unknown }): void;
  /** The devices in a session of this path now. */
  devicesWith(path: string): PeerLink[];
  close(): void;
  /** A device opened a document here (told once a session of it starts with that device). */
  onOpened: ((link: PeerLink, path: string) => void) | null;
}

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
  private readonly fetching = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();
  /** Fetching device data from a device, beside its branches (0062); and asked again meanwhile. */
  private readonly fetchingData = new Map<string, Promise<void>>();
  private readonly againData = new Set<string>();
  /** Work waiting on a device that merges differently, already logged: `remote/branch`. */
  private readonly waiting = new Set<string>();
  /**
   * A device's sync to try again (0071): a fetch failed, work waits for its
   * policy, or bringing something in failed. One timer per device, backing off
   * (to a minute), and at once when records come (the policy may be among them).
   */
  private readonly retries = new Map<string, NodeJS.Timeout>();
  private readonly retryMs = new Map<string, number>();
  /** The latest link to each device: a sync under way reads it each round (one that reconnected meanwhile said other heads). */
  private readonly linkTo = new Map<string, PeerLink>();
  /** What each link last said of its branches and spaces: device data alone needs no sync of branches. */
  private readonly refsSaid = new WeakMap<PeerLink, string>();
  /** Spaces from a device not brought in as they were (NotBrought), already logged: `remote/ref` → commit. */
  private readonly notBrought = new Map<string, string>();
  /** The workspace's policy and what goes with it for judging work, as of a set of records (gate). */
  private gateCache: { digest: string; ctx: Promise<Omit<import('./gate.js').GateContext, 'remake' | 'mergeTrailer'> | null> } | null = null;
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
      if (this.opts.sayConnections) this.host.log(`peers: ${this.said(link)} connected`);
      this.rooms?.connected(link);
      this.refsSaid.set(link, JSON.stringify([link.heads, link.spaces]));
      this.syncFrom(link);
      this.syncData(link);
      // Runs waiting for a device (0368): sent, where this one would run them.
      void this.waitingRuns?.tryAll();
      this.statusChanged();
    },
    closed: (link) => {
      if (this.opts.sayConnections && link.accepted) this.host.log(`peers: ${this.said(link)} gone`);
      this.rooms?.disconnected(link);
      this.yours.closed(link);
      if (!this.node.links.get(link.key)?.accepted) this.work.gone(link.key);
      // Whether it went with this device's latest work (0551), kept at once; a member's device behind starts afresh
      // when it comes back (a server's is kept: one that keeps not taking work in is not relied on, syncsThroughServer).
      if (link.accepted && this.sameWorkspace(link)) {
        void this.holding(link, undefined, true).catch(() => undefined).finally(() => {
          if (!this.node.can(link.key, 'relay') && !this.node.links.get(link.key)?.accepted) this.behind.delete(link.key);
          this.statusChanged();
        });
      } else this.statusChanged();
      this.data?.disconnected(link.key);
      const remote = link.remote;
      if (remote && this.linkTo.get(remote) === link) {
        this.linkTo.delete(remote);
        clearTimeout(this.retries.get(remote));
        this.retries.delete(remote);
      }
    },
    refs: (link) => {
      // Its branches or spaces moved: synced. Device data alone (said often, while code runs): only that (0071).
      const said = JSON.stringify([link.heads, link.spaces]);
      if (this.refsSaid.get(link) !== said || !link.heads) {
        this.refsSaid.set(link, said);
        this.syncFrom(link);
        this.statusChanged();
      }
      this.syncData(link);
    },
    // Records came (the policy work waits for may be among them): what waits is tried again now.
    members: () => {
      this.retryNow();
      this.statusChanged();
    },
    // A device lost or stolen (0454): the hub says it in each workspace of yours, else this one makes its secret anew.
    lost: (r) => {
      const said = this.host.options.person ? this.host.options.person.lostKey(r) : this.lostHere(r);
      void said.catch((e: Error) => this.host.log(`a device lost: ${e.message}`));
    },
    // Operations its commits name that it does not hold: not waited for (knownFrom). Not a server's word (0121): it could
    // so have work judged by less of the policy than there is, its makers' joins left out.
    unheld: (link, ids) => {
      if (this.node.can(link.key, 'relay')) return;
      const had = this.unheld.get(link.key) ?? new Set<string>();
      for (const id of ids) had.add(id);
      this.unheld.set(link.key, had);
      this.retryNow();
    },
    room: (link, m) => this.rooms?.message(link, m),
    work: (link, m) => this.work.received(link, m),
    workStream: (link, ask, stream) => this.work.receivedStream(link, ask, stream),
    // A device said what it offers (a hello said again once its offers are made): runs waiting for one, sent (step 5).
    offers: () => {
      void this.waitingRuns?.tryAll();
      this.statusChanged();
    },
    shown: () => this.statusChanged(),
    data: (link, shelf, frame) => void this.data?.receive(link.key, shelf, frame),
    yours: (link, m) => this.yours.received(link, m),
  };

  /** A seat asking its person's computers for their workspaces, and answering such asking (0467, yoursAsk.ts). */
  readonly yours: YoursAsking;

  /**
   * `given`: what the host gives the peer layer of its own, each made by it from what this gives (0601 §5): its live
   * editing across devices (`rooms`), and its devices' data (`data`, made as syncing starts). A host without them gives
   * none.
   */
  constructor(
    private readonly host: SyncHost,
    private readonly opts: PeerOptions,
    stateDir: string,
    given: { rooms?: (node: PeerNode) => PeerRooms; data?: (channel: DataChannel) => PeerData } = {},
  ) {
    this.makeData = given.data ?? null;
    this.roomsGiven = given.rooms !== undefined;
    this.yours = new YoursAsking(opts.yoursAnswer ?? null, (m) => this.host.log(m));
    this.node = opts.node ?? new PeerNode({
      dir: host.dir,
      stateDir,
      bootstrap: opts.bootstrap,
      // A server's larger limit is for its first copy of a workspace (hub.ts, joining): each fetch after, the usual (0112).
      maxPeers: opts.maxPeers,
      deviceName: opts.deviceName,
      ...(opts.wake ? { wake: opts.wake } : {}),
      ...(opts.personMade ? { personMade: opts.personMade } : {}),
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
      webOrigin: opts.webOrigin,
      direct: opts.direct,
      computer: opts.computer,
      tunnelAfterMs: opts.tunnelAfterMs,
      ...this.memberOptions(),
    }, this.events);
    this.rooms = given.rooms?.(this.node) ?? null;
    // A device opening a document: each component told, to send it what it should have of it now (0062: runs under way).
    if (this.rooms) this.rooms.onOpened = (link, path) => this.data?.opened(link.key, path);
    this.stateDir = stateDir;
    // Who may change what, where work comes in (0066).
    host.gate = (x, y, space, o) => this.gate(x, y, space ?? null, o?.ours ?? false);
    // Whether each device connected holds this device's work (0112: servers; 0551: every device, to say when it last
    // did), looked at each minute, window open or not (every five while the device saves its battery: 0389).
    this.holdingClock = paced(() => {
      for (const l of this.node.links.values()) if (l.accepted && !l.closed && this.sameWorkspace(l)) void this.holding(l).catch(() => undefined);
    }, () => (this.savingBattery() ? SAVING_BATTERY.holdingMs : 60_000), 60_000);
    // The budget changed: each clock's wait made anew, at its new pace.
    this.stopBudget = host.budget.onBudget(() => {
      for (const c of [this.holdingClock, this.offersClock, this.waitingClock]) c?.again();
    });
  }

  /** Whether the device saves its battery (0389): what this does on its own, less often. */
  private savingBattery(): boolean {
    return this.host.budget.budget().battery === 'save';
  }

  private readonly holdingClock: Paced;
  private readonly stopBudget: () => void;
  /** Work asked of other devices, and asked of this one (0368, work.ts). */
  private readonly work = new Work({
    runFor: () => this.host.runner?.runFor ?? 'nobody',
    myPerson: () => this.node.personOfDevice(this.node.myKey),
    asker: async (key) => {
      if (!(await this.node.identity.members()).some((m) => m.key === key)) return null;
      const person = this.node.personOfDevice(key);
      return { key, person, name: (await this.node.identity.personOf(key))?.name ?? key.slice(0, 8) };
    },
    mayRead: (key, path) => this.node.mayReadSpace(key, this.host.spaceOf(path)),
    run: (asker, run) => this.host.runFor(asker, run),
    renderFor: () => this.host.runner?.renderFor ?? 'nobody',
    render: (asker, ask, mayRunCode, progress, signal) => this.host.renderFor(asker, ask, mayRunCode, progress, signal),
    stop: (path) => {
      if (this.host.runner?.enabled) this.host.runner.interrupt(path);
    },
    log: (m) => this.host.log(m),
  });
  /** The device each document's runs were last taken by (0368): asked first again, as its session holds their state. */
  private readonly runsTakenBy = new Map<string, string>();

  /**
   * A chunk run asked of another device (0368): of those connected that offer to run its language for this one (a
   * server, then this person's own, then others'; the one already running the document's session first), each in
   * turn until one takes it. The run as it was queued there, named as that device's; or why none did.
   */
  async runElsewhere(run: WorkRun): Promise<{ record: RunRecord } | { why: string | null }> {
    const devices = (await this.runningFor(run.language)).filter((d) => d.online);
    const last = this.runsTakenBy.get(run.path);
    devices.sort((a, b) => Number(b.key === last) - Number(a.key === last));
    let why: string | null = null;
    for (const d of devices) {
      const link = this.node.links.get(d.key);
      if (!link?.accepted || link.closed) continue;
      const answer = await this.work.ask(link, run);
      if (answer.ok) {
        this.runsTakenBy.set(run.path, d.key);
        return { record: { ...(answer.record as unknown as RunRecord), device: d.name } };
      }
      why = `${d.name}: ${answer.why}`;
    }
    return { why };
  }

  /**
   * The devices that would run code for this one (0368), in Peers.offering's order: those whose run offer is for the
   * members, or for their own person's devices and this is one; of a language only, where given.
   */
  async runningFor(language?: string): Promise<OfferingDevice[]> {
    const forMe = (o: Offer, own: boolean) => o.work === 'run' && (o.for === 'members' || (o.for === 'own' && own)) && (!language || o.engines.some((e) => e.handles.includes(language)));
    return (await this.offering((offers) => offers.some((o) => forMe(o, true)))).filter((d) => d.offers.some((o) => forMe(o, d.own)));
  }

  /**
   * The devices that would render a file of this extension (`.rmd`) to `format` for this one (0368, step 4), in
   * Peers.offering's order: by an offer for the members, or for their own person's devices and this is one.
   */
  async renderingFor(extension: string, format: string): Promise<OfferingDevice[]> {
    const ext = extension.toLowerCase();
    const forMe = (o: Offer, own: boolean) => o.work === 'render' && (o.for === 'members' || (o.for === 'own' && own)) && o.extensions.includes(ext) && o.formats.includes(format);
    return (await this.offering((offers) => offers.some((o) => forMe(o, true)))).filter((d) => d.offers.some((o) => forMe(o, d.own)));
  }

  /** The formats the devices online would render a file of this extension to for this one (0368, step 4). */
  async renderFormatsFor(extension: string): Promise<string[]> {
    const ext = extension.toLowerCase();
    const forMe = (o: Offer, own: boolean) => o.work === 'render' && (o.for === 'members' || (o.for === 'own' && own)) && o.extensions.includes(ext);
    const out = new Set<string>();
    for (const d of await this.offering((offers) => offers.some((o) => forMe(o, true)))) {
      if (!d.online) continue;
      for (const o of d.offers) if (forMe(o, d.own) && o.work === 'render') for (const f of o.formats) out.add(f);
    }
    return [...out];
  }

  /**
   * A render asked of another device (0368, step 4): of those online that would render it for this one, each in turn
   * until one does not refuse. What it made (or why it could not), and which device; or why none would.
   */
  async renderElsewhere(extension: string, ask: RenderAsk, progress: (m: string) => void, signal: AbortSignal): Promise<{ device: string; answer: Exclude<RenderAnswer, { refused: string }> } | { why: string | null }> {
    const devices = (await this.renderingFor(extension, ask.format)).filter((d) => d.online);
    let why: string | null = null;
    for (const d of devices) {
      const link = this.node.links.get(d.key);
      if (!link?.accepted || link.closed || signal.aborted) continue;
      progress(`Rendering on ${d.name}…`);
      const answer = await this.work.askRender(link, ask, progress, signal);
      if (!('refused' in answer)) return { device: d.name, answer };
      why = `${d.name}: ${answer.refused}`;
    }
    return { why };
  }

  /** Stop what runs for a document on the devices this one asked to run it (0368), and what waits for one. */
  stopElsewhere(path: string): void {
    void this.waitingRuns?.drop(path);
    this.work.stopAsked(path, (key) => {
      const l = this.node.links.get(key);
      return l?.accepted && !l.closed ? l : undefined;
    });
  }

  private offersClock: Paced | undefined;
  private waitingClock: Paced | undefined;
  /** Runs waiting for a device that is offline (0368, step 5). */
  waitingRuns: WaitingRuns | null = null;
  private stopOffers: (() => void) | undefined;

  /** What this device offers to do (0368), made from what its host can do now, said in its hello where it changed. */
  private async sayOffers(): Promise<void> {
    if (this.closed || !this.host.runner) return;
    try {
      this.node.sayOffers(await offersHere(this.host.runner, { render: this.host.runner.renderFor, run: this.host.runner.runFor }));
    } catch (e) {
      this.host.log(`peers: what this device offers could not be worked out: ${(e as Error).message}`);
    }
  }

  /**
   * The workspace's other devices that offer what `test` asks (0368), as this device knows them now: connected, or as
   * each last said, with when. In the order work would go to them: servers, then this person's own devices, then
   * others'; connected before not; the one heard from most recently first.
   */
  async offering(test: (offers: Offer[]) => boolean): Promise<OfferingDevice[]> {
    const id = this.node.identity;
    const me = (await id.personOf(this.node.myKey))?.key ?? null;
    const out: (OfferingDevice & { rank: number })[] = [];
    const names = await id.deviceNames();
    for (const m of await id.devicesToMeet()) {
      if (m.key === this.node.myKey) continue;
      const heard = this.node.offersOf(m.key);
      if (!heard || !test(heard.offers)) continue;
      const server = await id.isServerDevice(m.key);
      const own = !!me && (await id.personOf(m.key))?.key === me;
      out.push({ key: m.key, name: names.get(m.key) ?? m.name, server, own, online: heard.live, lastSeen: heard.live ? Date.now() : this.node.lastSeen(m.key) ?? heard.at, offers: heard.offers, rank: server ? 0 : own ? 1 : 2 });
    }
    return out
      .sort((a, b) => a.rank - b.rank || Number(b.online) - Number(a.online) || (b.lastSeen ?? 0) - (a.lastSeen ?? 0))
      .map(({ rank: _, ...d }) => d);
  }

  private readonly stateDir: string;
  /** The names this device has seen its people go by (0292): for "formerly …". */
  private namesSeenStore: NamesSeen | null = null;
  private get namesSeen(): NamesSeen {
    return (this.namesSeenStore ??= new NamesSeen(this.stateDir));
  }

  /** The workspace's write rules, applied to the commits `y` brings to `x` (gate.ts). */
  private async gate(x: string | null, y: string, space: string | null = null, ours = false): Promise<GateResult> {
    const ctx = await this.gateContext();
    if (!ctx) return { keeps: new Map(), refused: [], waitFor: [] };
    // Who the device bringing them is (0099): what no one known signed is its. Not for this device's own commits.
    const from = this.bringing && !ours ? await this.node.identity.whoIs(this.bringing) : undefined;
    // Verdicts kept by commit, with the records they were judged by (0099): each judged once, not at every merge.
    const cacheKey = `${this.gateCache?.digest ?? ''}\0${ctx.policy.version}\0${mergeTrailerValue(this.host.mergeSignature)}`;
    return gate(this.host.git, x, y, { ...ctx, space, from, cache: this.verdicts, cacheKey, known: this.knownFrom(ctx.known, this.bringing), remake: (a, b) => this.host.remakeMergeTree(a, b), mergeTrailer: mergeTrailerValue(this.host.mergeSignature), waitForPerson: (p) => this.waitForPerson(p) });
  }

  /** Since when work signed by each person not in the workspace yet has waited for their join (0121). */
  private readonly waitedFor = new Map<string, number>();

  /** Whether to wait still for someone's join before judging work they signed (0121): ten minutes at most. */
  private waitForPerson(person: string): boolean {
    const since = this.waitedFor.get(person);
    if (since === undefined) {
      this.waitedFor.set(person, Date.now());
      if (this.waitedFor.size > 1000) this.waitedFor.delete(this.waitedFor.keys().next().value!);
      return true;
    }
    return Date.now() - since < PERSON_WAIT_MS;
  }

  /**
   * The policy operations commits from a device are judged knowing (gate.ts):
   * those held here, and those the device said it does not hold, though its
   * commits name them (node.ts, ops). A device holds every operation the commits
   * it has name (it waited for them itself, or made them): one that does not
   * named one that is no one's, and its commits are judged by the policy held,
   * not waited on for ever.
   */
  private knownFrom(known: Set<string>, device: string | null): Set<string> {
    const unheld = device ? this.unheld.get(device) : undefined;
    return unheld?.size ? new Set([...known, ...unheld]) : known;
  }

  /** Commits' verdicts, kept between gates (gate.ts, GateContext.cache). */
  private readonly verdicts = new Map<string, [string, { commit: string; by: string | null } | null][]>();

  /** Operations a device said it does not hold, though commits it sent name them (knownFrom). */
  private readonly unheld = new Map<string, Set<string>>();
  /** The device whose work is being brought in (inside host.serial): whose commits the gate judges. */
  private bringing: string | null = null;

  /**
   * Bring in what came from this person's backup (0115, inside host.serial): as
   * work from one of their own devices, this one. Commits no one known signed
   * are theirs, judged by what they may change, as every device that takes the
   * work from here judges them too.
   */
  async asOwnDevice<T>(fn: () => Promise<T>): Promise<T> {
    this.bringing = this.node.myKey;
    try {
      return await fn();
    } finally {
      this.bringing = null;
    }
  }

  /** Ask a device for the policy operations its commits name that this one lacks; those it does not hold, it says (unheld). */
  private askFor(link: PeerLink, ops: string[]): void {
    const unheld = this.unheld.get(link.key);
    // People waited for (0121) are not operations to ask for: their joins come with the records.
    const ask = ops.filter((id) => isHexKey(id) && !unheld?.has(id)).slice(0, 100);
    if (ask.length) link.send({ type: 'ops', ids: ask });
  }

  /** The policy, people and cutoffs work is judged by, worked out once for each set of records (0071); null: no policy. */
  private async gateContext() {
    const id = this.node.identity;
    const records = await id.records();
    const digest = digestOf(records);
    if (this.gateCache?.digest !== digest) {
      const ctx = (async () => {
        const policy = await id.policy(records);
        if (!policy.founded) return null;
        const people = await id.people();
        const byKey = new Map(people.flatMap((p) => p.keys.map((k) => [k, p.key] as const)));
        const names = new Map(people.map((p) => [p.key, p.name]));
        // Held whole (0121): an operation whose past is not all here is not known, so work naming it waits for the rest, and
        // is not judged by a policy short of someone's join.
        const known = rootedOps(records.filter((r) => r.kind === 'policy').map((r) => ({ id: r.subject, parents: r.parents ?? [] })));
        // Servers, now or before (0099): the keys whose joins as a server counted.
        const servers = await id.everServers(records);
        return { policy, known, servers, personOf: (k: string) => byKey.get(k) ?? null, nameOf: (p: string) => names.get(p) ?? (servers.has(p) ? 'a server' : null), cutKeys: await id.cutKeys() };
      })();
      this.gateCache = { digest, ctx };
      ctx.catch(() => {
        if (this.gateCache?.ctx === ctx) this.gateCache = null;
      });
    }
    return this.gateCache.ctx;
  }

  /** The policy operations the commits `theirs` brings to `ours` name and this device lacks (gate.ts, policyWaits). */
  private async policyWaits(ours: string | null, theirs: string, device: string): Promise<string[]> {
    const ctx = await this.gateContext();
    return ctx ? policyWaits(this.host.git, ours, theirs, this.knownFrom(ctx.known, device)) : [];
  }

  /** Try a device's sync again later, backing off (0071). */
  private retryLater(remote: string): void {
    if (this.closed || this.retries.has(remote)) return;
    const ms = Math.min((this.retryMs.get(remote) ?? 1000) * 2, 60_000);
    this.retryMs.set(remote, ms);
    const timer = setTimeout(() => {
      this.retries.delete(remote);
      const link = this.linkTo.get(remote);
      if (link && link.accepted && !link.closed) void this.syncFrom(link);
    }, ms);
    timer.unref();
    this.retries.set(remote, timer);
  }

  /** Try every sync that waits now (records came). */
  /** A device as the log says it: its name (said by it, so made safe to log) and the start of its key. */
  private said(link: PeerLink): string {
    return `${saidByPeer(link.remote ?? link.hello?.name ?? 'a device', 60)} (${link.key.slice(0, 8)}…)`;
  }

  private retryNow(): void {
    for (const [remote, timer] of [...this.retries]) {
      clearTimeout(timer);
      this.retries.delete(remote);
      const link = this.linkTo.get(remote);
      if (link && link.accepted && !link.closed) void this.syncFrom(link);
    }
  }

  /** Work held back until the policy it names has come: tried again shortly (gate.ts). */
  private readonly waitingForPolicy = new Set<string>();

  /** What the node needs of this host (the same for a node just joined). */
  private memberOptions() {
    return {
      git: this.host.git,
      // The branch a device joining checks out, as said in a welcome: HEAD where none is (0243).
      branch: async () => (await this.host.branchName()) ?? 'HEAD',
      log: (m: string) => this.host.log(m),
      merges: this.host.mergeSignature,
      // What it was given of live editing and of components' data: none, none said or read (0601).
      rooms: this.roomsGiven,
      data: this.makeData !== null,
      person: this.opts.person,
      personMade: this.opts.personMade,
      vouched: this.opts.vouched,
      heldByServer: this.opts.heldByServer,
      present: this.opts.present,
      signing: this.opts.signing,
      revokedFile: this.opts.revokedFile,
      personFile: this.opts.personFile,
    };
  }

  async start(): Promise<void> {
    // A link in another device's commits is checked out as a file holding where it points, never as a link (gate.ts refuses them too).
    await this.host.git.setSetting('core.symlinks', 'false').catch(() => undefined);
    if (this.opts.node) await this.node.becomeMember(this.memberOptions(), this.events);
    else await this.node.start(true);
    this.stopRefs = this.host.onRefsChanged(() => this.announce());
    // What this device offers to do (0368): said in its hello, made again when where code runs comes or goes, and
    // every five minutes (a renderer's program fetched, say; every fifteen while the device saves its battery: 0389).
    void this.sayOffers();
    this.stopOffers = this.host.runner?.onAvailability(() => void this.sayOffers());
    this.offersClock = paced(() => this.sayOffers(), () => (this.savingBattery() ? SAVING_BATTERY.offersMs : 5 * 60_000), 5 * 60_000);
    // Runs waiting for a device that is offline (0368, step 5): tried as devices come, and each minute (their day up;
    // every five while the device saves its battery: 0389).
    this.waitingRuns = new WaitingRuns(join(this.stateDir, 'waiting-runs.json'), {
      send: (run) => this.runElsewhere(run),
      tell: (path, record) => this.host.broadcastPath(path, runsMessage(path, { type: 'run', run: record })),
      log: (m) => this.host.log(m),
    });
    void this.waitingRuns.tryAll();
    this.waitingClock = paced(() => this.waitingRuns?.tryAll(), () => (this.savingBattery() ? SAVING_BATTERY.waitingMs : 60_000), 60_000);
    const identity = this.node.identity;
    this.data = this.makeData?.({
      myKey: this.node.myKey,
      signing: () => this.node.signingKey(),
      members: () => identity.members(),
      signerOf: (key) => identity.signingKeyOf(key),
      announce: () => this.announce(DATA_ANNOUNCE_MS),
      // As it happens (0062): about a document, to the devices with it open; anything else, to every one.
      live: (shelf, frame, path) => {
        const links = path ? (this.rooms?.devicesWith(path) ?? []) : this.workspaceLinks();
        for (const link of links) link.sendData(shelf, asBuffers(frame));
      },
      liveTo: (shelf, frame, device) => {
        const link = this.workspaceLinks().find((l) => l.key === device);
        return !!link && link.sendData(shelf, asBuffers(frame));
      },
      log: (m) => this.host.log(m),
    }) ?? null;
    // Run outputs where they were kept before device data (0058; 0319): nothing reads them any more.
    for (const { name } of await this.host.git.refs('refs/kuraa/outputs/').catch(() => [])) await this.host.git.deleteRef(name, { mayFail: true });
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
      void Promise.all([this.node.heads(), this.node.dataRefs()]).then(([heads, data]) => this.node.broadcastRefs(heads, data)).catch((e: Error) => this.host.log(`peers: ${e.message}`));
    }, ms);
  }

  /** When the announcement waiting is due (ms since 1970). */
  private announceAt = 0;

  /**
   * Whether this device has every branch the device says it has, as far as it
   * goes or further: then fetching its branches would bring nothing. Its
   * tracking branches (`<device>/<branch>`) are moved to what it said, as a
   * fetch would. (Device data is fetched apart: syncData.)
   */
  private async upToDate(link: PeerLink): Promise<boolean> {
    const theirs = link.heads;
    if (!theirs) return false;
    const mine = await this.node.heads();
    for (const [branch, oid] of Object.entries(theirs)) {
      const here = mine[branch];
      if (here === oid) continue;
      if (!here || !(await this.host.git.isAncestor(oid, here))) return false;
    }
    const remote = link.remote!;
    // Its spaces this person may read, likewise (0066): each held here as far, in this device's history of it.
    for (const [name, oid] of Object.entries(link.spaces ?? {})) {
      const m = /^([0-9a-f]{32})\/(.+)$/.exec(name);
      if (!m) continue;
      const here = (await this.host.git.commitAt(spaceRef(m[1]!, m[2]!))) ?? '';
      if (here !== oid && (!here || !(await this.host.git.isAncestor(oid, here)))) return false;
    }
    const tracking = new Map((await this.branchesOf(remote)).map((b) => [b.branch, b.oid]));
    // Each from what it was (0071): a fetch under way meanwhile is not moved back.
    const moves = Object.entries(theirs).filter(([b, oid]) => tracking.get(b) !== oid).map(([b, oid]) => ({ name: `refs/remotes/${remote}/${b}`, oid, expect: tracking.get(b) ?? null }));
    if (moves.length) await this.host.git.setRefs(moves, { mayFail: true });
    return true;
  }

  /**
   * Whether a member reached through a tunnel syncs through a server instead
   * (0099, as the owner chose: "Live editing only"): a server connected here that
   * the member is connected to too holds both their work and merges it, so the two
   * need not fetch from each other through it; the tunnel carries their live rooms.
   */
  private syncsThroughServer(link: PeerLink): boolean {
    const n = this.node;
    if (n.can(n.myKey, 'relay') || n.can(link.key, 'relay') || n.via(link.key) !== 'tunnel') return false;
    // Not a server that has kept not taking this device's work in (0112): it may be broken, or withholding it.
    const now = Date.now();
    const relied = (key: string) => {
      const since = this.behind.get(key);
      return since === undefined || now - since < SERVER_BEHIND_MS;
    };
    const servers = new Set([...n.links.values()].filter((l) => l.accepted && !l.closed && n.can(l.key, 'relay') && relied(l.key)).map((l) => l.key));
    // The member is connected to one of them, as that server says (it told this device whom it is connected to).
    return [...n.links.values()].some((l) => servers.has(l.key) && l.present.has(link.key));
  }

  /**
   * Whether a server this device relies on to pass a member's work on holds it
   * (0121): its branch, as fetched from it here, holds the member's latest, as the
   * member said it. Not as the server says its branch (0243): a server's word alone
   * changes nothing, and a member whose work no server's fetched branch has is
   * fetched from directly (a server showing each member only that member's work,
   * or saying it holds what it does not).
   */
  private async serverHoldsTheirs(link: PeerLink): Promise<boolean> {
    const n = this.node;
    const git = this.host.git;
    const branch = await this.host.branchName().catch(() => null);
    const theirs = branch ? link.heads?.[branch] : undefined;
    if (!branch || !theirs) return true;
    for (const l of n.links.values()) {
      if (!l.accepted || l.closed || !l.remote || !n.can(l.key, 'relay') || !l.present.has(link.key)) continue;
      const fetched = await git.commitAt(`refs/remotes/${l.remote}/${branch}`);
      if (fetched && (fetched === theirs || (await git.isAncestor(theirs, fetched)))) return true;
    }
    return false;
  }

  /** When work from another device was last brought in here (0112: a server's status says it); null, not since starting. */
  lastBrought: number | null = null;

  /** Since when each device connected has not held this device's latest work (0112, 0551), by its device key. */
  private readonly behind = new Map<string, number>();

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
  private async holding(link: PeerLink, head?: { branch: string; commit: string } | null, last = false): Promise<{ holdsMine: boolean; behindSince: number | null }> {
    const mine = head === undefined ? await this.myHead() : head;
    const theirs = mine ? link.heads?.[mine.branch] : undefined;
    let holds = !mine || theirs === mine.commit;
    if (mine && theirs && !holds) {
      const k = `${mine.commit} ${theirs}`;
      const known = this.holdsCache.get(k);
      holds = known ?? (await this.host.git.isAncestor(mine.commit, theirs));
      if (known === undefined) {
        if (this.holdsCache.size >= 64) this.holdsCache.delete(this.holdsCache.keys().next().value!);
        this.holdsCache.set(k, holds);
      }
    }
    if (holds) {
      if (this.behind.delete(link.key)) this.statusChanged();
      // Nothing written here yet: nothing it could have synced.
      if (mine) this.node.noteSynced(link.key, last);
    } else if (!this.behind.has(link.key)) {
      this.behind.set(link.key, Date.now());
      this.statusChanged();
    }
    return { holdsMine: holds, behindSince: this.behind.get(link.key) ?? null };
  }

  /** Fetch from a device and bring its work in; one at a time per device, again if asked meanwhile. */
  syncFrom(link: PeerLink): Promise<void> {
    if (this.closed) return Promise.resolve();
    // Through a server (0121): nothing to fetch from the member while it holds their latest; one that has not taken it
    // in a while after they said it (it fetches too), fetched from the member after all.
    if (this.syncsThroughServer(link)) return this.serverHoldsTheirs(link).then((held) => (held ? undefined : this.unlessServerCatchesUp(link)));
    return this.syncNow(link);
  }

  /** Members' work a server lacked when they said it, looked at again once it has had time to take it in (0121). */
  private readonly catchingUp = new Map<string, NodeJS.Timeout>();

  private unlessServerCatchesUp(link: PeerLink): void {
    if (this.catchingUp.has(link.key)) return;
    const t = setTimeout(() => {
      this.catchingUp.delete(link.key);
      if (this.closed || link.closed) return;
      const through = this.syncsThroughServer(link);
      void (through ? this.serverHoldsTheirs(link) : Promise.resolve(false))
        .then((held) => (held ? undefined : this.syncNow(link)))
        .catch(() => undefined);
    }, SERVER_CATCHUP_MS);
    t.unref();
    this.catchingUp.set(link.key, t);
  }

  private syncNow(link: PeerLink): Promise<void> {
    if (this.closed) return Promise.resolve();
    const remote = link.remote!;
    // The newest link to it counts, whichever started the sync under way.
    if (!link.closed || !this.linkTo.has(remote)) this.linkTo.set(remote, link);
    const running = this.fetching.get(remote);
    if (running) {
      this.again.add(remote);
      return running;
    }
    const run = (async () => {
      do {
        this.again.delete(remote);
        const l = this.linkTo.get(remote) ?? link;
        if (l.closed) return;
        if (await this.upToDate(l)) {
          this.retryMs.delete(remote);
          continue;
        }
        const asked = Date.now();
        // Not fetched (the network, the device busy): tried again, and anything asked meanwhile still is.
        if (!(await this.node.fetch(remote))) {
          this.retryLater(remote);
          continue;
        }
        this.timing(`fetched branches from ${remote} in ${Date.now() - asked} ms`);
        if (l.hello?.workspace !== this.node.ws.id) return; // a fork: fetched, never merged on its own
        if (this.closed) return;
        if (await this.bringIn(l)) this.retryLater(remote);
        else this.retryMs.delete(remote);
      } while (this.again.has(remote) && !this.closed);
    })().catch((e: Error) => {
      this.host.log(`peers: syncing with ${remote} failed: ${e.message}`);
      this.retryLater(remote);
    }).finally(() => this.fetching.delete(remote));
    this.fetching.set(remote, run);
    return run;
  }

  /**
   * Fetch the device data a device has that this one lacks (run outputs), and take it: in a
   * queue of its own (0062), so it never waits on its branches being
   * brought in (a merge, rooms settling). One at a time per device, again if
   * asked meanwhile.
   */
  syncData(link: PeerLink): Promise<void> {
    if (this.closed || !this.data || link.hello?.workspace !== this.node.ws.id) return Promise.resolve();
    const remote = link.remote!;
    const running = this.fetchingData.get(remote);
    if (running) {
      this.againData.add(remote);
      return running;
    }
    const run = (async () => {
      do {
        this.againData.delete(remote);
        if (!(await this.data!.lacks(link.data))) continue;
        const asked = Date.now();
        if (!(await this.node.fetchData(remote))) return;
        this.timing(`fetched device data from ${remote} in ${Date.now() - asked} ms`);
        await this.data!.adopt(remote, link.key);
      } while (this.againData.has(remote) && !this.closed);
    })().catch((e: Error) => this.host.log(`peers: taking ${remote}’s device data failed: ${e.message}`)).finally(() => this.fetchingData.delete(remote));
    this.fetchingData.set(remote, run);
    return run;
  }

  /** The devices connected of this workspace, accepted. */
  private workspaceLinks(): PeerLink[] {
    return [...this.node.links.values()].filter((l) => l.accepted && l.hello?.workspace === this.node.ws.id);
  }

  /** A step's timing, logged when asked for (KURAA_TIMINGS). */
  private timing(m: string): void {
    if (process.env.KURAA_TIMINGS) this.host.log(`peers timing: ${m}`);
  }

  /** Sync with every connected device now. */
  async syncAll(): Promise<string> {
    const links = [...this.node.links.values()].filter((l) => l.accepted);
    await Promise.all(links.flatMap((l) => [this.syncFrom(l), this.syncData(l)]));
    return links.length ? `Synced with ${links.map((l) => l.remote).join(', ')}` : 'No other device is connected';
  }

  /** The branches a device has, from what was fetched. */
  private async branchesOf(remote: string): Promise<{ branch: string; oid: string }[]> {
    return (await this.host.git.refs(`refs/remotes/${remote}/`))
      .map(({ name, oid }) => ({ branch: name.slice(`refs/remotes/${remote}/`.length), oid }))
      .filter((b) => b.branch !== 'HEAD');
  }

  /**
   * Bring a device's branches in. Of two devices, the one with the lower key
   * makes the merges, and the other only fast-forwards (0077): two devices that
   * merge differently would each make their own merge of the same work, and
   * their histories would part; and devices that each merged the others' merges
   * at once would each make a new one, and could go on so for ever.
   */
  private async bringIn(link: PeerLink): Promise<boolean> {
    const remote = link.remote!;
    const forwardOnly = this.takesMergesOf(link);
    let retry = false;
    // Each on its own (0071): one that fails (a file in the way, the policy not here yet) holds up none of the others.
    for (const { branch, oid } of await this.branchesOf(remote)) {
      try {
        if (await this.bringBranch(branch, oid, link, forwardOnly)) retry = true;
      } catch (e) {
        this.host.log(`peers: bringing in ${branch} from ${remote} failed: ${(e as Error).message}`);
        retry = true;
      }
    }
    // Its spaces this person may read (0066): node.ts serves only those; taken only if this device's person and the
    // sender's both read the space by the policy here (0071), so no one plants a made-up space in others' folders.
    for (const { name: ref, oid } of await this.host.git.refs(`${PEER_SPACES}${remote}/`)) {
      const m = new RegExp(`^${PEER_SPACES}${remote}/([0-9a-f]{32})/heads/(.+)$`).exec(ref);
      if (!m) continue;
      const [, id, branch] = m as unknown as [string, string, string];
      const key = `${remote}/${ref}`;
      const mineAccess = this.node.spaceAccess(this.node.myKey, id);
      const theirsAccess = this.node.spaceAccess(link.key, id);
      // Its operation not here yet: tried again once it may have come.
      if (mineAccess === 'unknown' || theirsAccess === 'unknown') {
        retry = true;
        continue;
      }
      if (mineAccess === 'no' || theirsAccess === 'no') continue;
      try {
        if (await this.bringSpace(id, branch, oid, link, forwardOnly, key)) retry = true;
      } catch (e) {
        if (e instanceof NotBrought) {
          if (this.notBrought.get(key) !== oid) this.host.log(`peers: ${remote}'s history of a space ${e.message}`);
          this.notBrought.set(key, oid);
          continue;
        }
        this.host.log(`peers: bringing in a space's ${branch} from ${remote} failed: ${(e as Error).message}`);
        retry = true;
      }
    }
    return retry;
  }

  /**
   * Whether this device only takes a device's merges, that one making the merges of the two (0077). A server makes the
   * merges (0099: it brings together work made apart, members never online at once), and a member takes its merges;
   * between two others, people or servers, the lower key, as ever. Still one merger for each pair. Between two servers
   * (0112), as between two people: the lower key, else both would merge each other's merges for ever.
   */
  private takesMergesOf(link: PeerLink): boolean {
    const meServer = this.node.can(this.node.myKey, 'merge');
    const themServer = this.node.can(link.key, 'merge');
    return meServer === themServer ? link.key < this.node.myKey : themServer;
  }

  /**
   * Whether work a device has (`oid`) is held already by another device connected here whose merges this one takes
   * (takesMergesOf), as it said or as it was fetched (`tips`): that one merges this device's work with it, and this one
   * takes its merge then, rather than making one of its own (0077). One merger for each pair was not enough: of three
   * devices, the middle one merged the lowest's merges as they came to it from the highest, which took them as they
   * were, and the lowest merged the middle one's merges; each made a merge the other lacked, and went on so for ever.
   */
  private async mergerHolds(link: PeerLink, oid: string, tips: (l: PeerLink, remote: string) => Promise<(string | null | undefined)[]>): Promise<boolean> {
    for (const l of this.node.links.values()) {
      if (l.key === link.key || !l.accepted || l.closed || !l.remote || l.hello?.workspace !== this.node.ws.id || !this.takesMergesOf(l)) continue;
      for (const tip of new Set(await tips(l, l.remote))) {
        // A commit said and not fetched yet is not here: not its ancestor, as far as git can tell.
        if (tip && (tip === oid || (await this.host.git.isAncestor(oid, tip)))) return true;
      }
    }
    return false;
  }

  /**
   * This device's work that no other device is known to hold (0402: before its copy is removed): onlyHere.ts. Empty:
   * everything here is held elsewhere too, as far as this device last heard.
   */
  async onlyHere(): Promise<string[]> {
    return onlyHere(this.host.git, await this.node.heads());
  }

  /** Whether `mine` holds `theirs` already (nothing to bring in), or the commit is not here. */
  private async holds(mine: string, theirs: string): Promise<boolean> {
    return !!mine && (mine === theirs || (await this.host.git.isAncestor(theirs, mine)));
  }

  /** Bring a device's history of a space in (Host.bringSpace), as a branch is (bringBranch). Whether it waits for the policy. */
  private async bringSpace(id: string, branch: string, oid: string, link: PeerLink, forwardOnly: boolean, key: string): Promise<boolean> {
    const own = spaceRef(id, branch);
    const mineNow = async () => (await this.host.git.commitAt(own)) ?? '';
    if (await this.holds(await mineNow(), oid)) return false;
    return this.host.serial(async () => {
      // Closing: brought in no more (the write rules are let go of once syncs have stopped).
      if (this.closed) return false;
      const mine = await mineNow();
      if (await this.holds(mine, oid)) return false;
      // Merging differently (0071): as for branches, only the other makes the merges.
      const merger = (l: PeerLink, remote: string) => this.host.git.commitAt(`${PEER_SPACES}${remote}/${id}/heads/${branch}`).then((fetched) => [l.spaces?.[`${id}/${branch}`], fetched]);
      if (mine && !(await this.host.git.isAncestor(mine, oid)) && (forwardOnly || (await this.mergerHolds(link, oid, merger)))) {
        if (forwardOnly && !this.waiting.has(key) && this.node.mergesDiffer(link.key)) this.host.log(`peers: ${link.remote} merges differently from this device (another version of kuraa?); its work in a space comes in once it has merged this device's`);
        this.waiting.add(key);
        return false;
      }
      this.waiting.delete(key);
      const waits = await this.policyWaits(mine || null, oid, link.key);
      try {
        if (waits.length) throw new WaitingForPolicy(waits);
        this.bringing = link.key;
        const outcome = await this.host.bringSpace(id, branch, oid).finally(() => void (this.bringing = null));
        this.waitingForPolicy.delete(key);
        this.notBrought.delete(key);
        if (outcome.kind !== 'same') {
          this.lastBrought = Date.now();
          this.host.log(`peers: brought in a space's ${branch} from ${link.remote}${describeOutcome(outcome)}`);
        }
        return false;
      } catch (e) {
        if (!(e instanceof WaitingForPolicy)) throw e;
        this.askFor(link, e.heads);
        if (!this.waitingForPolicy.has(key)) this.host.log(`peers: ${link.remote}'s work in a space is ${e.message}`);
        this.waitingForPolicy.add(key);
        return true;
      }
    });
  }

  /**
   * Bring a device's commit into a branch (Host.bringBranch). `forwardOnly`: only
   * if no merge is needed (the other device will make it, and this one take it then).
   * The commit as checked, not its ref again (a fetch may move that meanwhile).
   * Whether it waits for the workspace's policy (tried again).
   */
  private async bringBranch(branch: string, oid: string, link: PeerLink, forwardOnly: boolean): Promise<boolean> {
    const mineNow = async () => (await this.host.git.resolve(`refs/heads/${branch}`)) ?? '';
    // Held already: nothing to do, and nothing waits in the queue for it (0071).
    if (await this.holds(await mineNow(), oid)) return false;
    return this.host.serial(async () => {
      if (this.closed) return false;
      const current = await this.host.branchName();
      const mine = await mineNow();
      if (await this.holds(mine, oid)) return false;
      const from = link.remote ?? branch;
      // Or held by a device that merges this one's work (mergerHolds): its merge taken, once made.
      const merger = (l: PeerLink, remote: string) => this.host.git.commitAt(`refs/remotes/${remote}/${branch}`).then((fetched) => [l.heads?.[branch], fetched]);
      if (mine && !(await this.host.git.isAncestor(mine, oid)) && (forwardOnly || (await this.mergerHolds(link, oid, merger)))) {
        if (forwardOnly && !this.waiting.has(`${from}/${branch}`) && this.node.mergesDiffer(link.key)) this.host.log(`peers: ${from} merges differently from this device (another version of kuraa?); its work on ${branch} comes in once it has merged this device's`);
        this.waiting.add(`${from}/${branch}`);
        return false;
      }
      this.waiting.delete(`${from}/${branch}`);
      let outcome;
      try {
        // Waiting for the policy is known before the room's edits are committed for it (0071).
        const waits = await this.policyWaits(mine || null, oid, link.key);
        if (waits.length) throw new WaitingForPolicy(waits);
        this.bringing = link.key;
        outcome = await this.host.bringBranch(branch, oid).finally(() => void (this.bringing = null));
      } catch (e) {
        if (!(e instanceof WaitingForPolicy)) throw e;
        this.askFor(link, e.heads);
        // The policy travels with the records, which come with every hello: soon (retryLater, retryNow).
        if (!this.waitingForPolicy.has(`${from}/${branch}`)) this.host.log(`peers: ${from}'s work on ${branch} is ${e.message}`);
        this.waitingForPolicy.add(`${from}/${branch}`);
        return true;
      }
      this.waitingForPolicy.delete(`${from}/${branch}`);
      if (branch === current && outcome.kind !== 'same') {
        this.lastBrought = Date.now();
        this.host.log(`peers: brought in ${branch} from ${from}${describeOutcome(outcome)}`);
      }
      return false;
    });
  }

  /**
   * Make an invite link (CLI: kuraa-host invite): for one person (`once`: the
   * first device it lets in uses it up) or anyone with it, until it expires
   * (`hours`; null: never) or is revoked.
   */
  async inviteLink(o: { hours: number | null; once: boolean; role?: JoinRole; group?: string; changes?: boolean }): Promise<string> {
    // With the ways in besides the DHT this device knows: relays named, servers that take TCP (0053).
    // Putting its holder in a group, signed by this person (0066): the workspace, as a member, unless it says otherwise.
    const person = await this.node.me();
    const group = o.group ?? (person && o.role !== 'server' ? await this.changersFor(o.role === 'admin', o.changes ?? true) : undefined);
    const grant = person ? { key: await this.node.signingKeyNow(), group, role: o.role } : undefined;
    // A link for a server (0099) lets one in.
    const link = await this.node.identity.createLink(o.hours, o.role === 'server' || o.once, await this.node.linkHints(), grant);
    // On record, so every member announces its topic while it lets people in (0050).
    await this.node.membersChanged();
    return link;
  }

  /** What changers.ts changes (0508), as this person: the policy as it stands, and their operations. */
  private changersWork(): ChangersWork {
    return { policy: async () => (await this.node.policy()).policy, op: (op) => this.adminOp(op) };
  }

  /** The group a link for a person puts its holder in, besides the workspace (0508, changers.ts). */
  private changersFor(admin: boolean, may: boolean): Promise<string | undefined> {
    return changersFor(this.changersWork(), admin, may);
  }

  /** Who can change the workspace as a whole (0508): everyone in it, or the people chosen (changers.ts). */
  async setChangers(to: 'everyone' | 'chosen'): Promise<void> {
    await setChangers(this.changersWork(), to);
  }

  /** Whether a person may change the workspace as a whole, or only read it (0508, changers.ts). An admin always may. */
  async setChanges(person: string, may: boolean): Promise<void> {
    await setChanges(this.changersWork(), person, may);
  }

  /** The invite links this device made, and whether each still lets people in. */
  async links(): Promise<LinkInfo[]> {
    const revoked = await this.node.identity.revokedLinks();
    const used = await this.node.identity.usedLinks();
    // Whom a link for one person let in, by name, as the policy says (where it has their join yet).
    const { policy } = await this.node.policy();
    const names = new Map([...(await this.node.identity.people()).map((p) => [p.key, p.name] as const), ...(await this.node.identity.serverNames())]);
    return (await this.node.identity.links()).map((l) => {
      const who = policy.usedBy.get(l.id);
      const by = who ? names.get(who) : undefined;
      return {
        id: l.id,
        created: l.created,
        expires: l.expires,
        once: !!l.once,
        state: used.includes(l.id) || who ? 'used' : revoked.includes(l.id) ? 'revoked' : l.expires && l.expires < Date.now() ? 'expired' : 'active',
        ...(by?.trim() ? { by } : {}),
      };
    });
  }

  /** Revoke an invite link, on record, and tell the other devices. */
  async revokeLink(id: string): Promise<void> {
    // Unlinked in the policy too (0066): no join by it counts after, whoever holds its grant.
    await this.node.identity.revokeLink(id, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /**
   * Remove a device from the workspace, for good, and tell the others: its own
   * person (or an admin; the owner, for an admin's computer). It keeps its copy.
   * Its signing key is revoked (one's own, where this computer keeps one's
   * identity: in every workspace) or dropped here (0072), with the commits this
   * device has; what it signs from now on counts for nothing. The workspace's
   * secret is made anew, so the device, which knew the old one, can no longer
   * find the others (0050). One's own whose key is revoked, not where `secret`
   * is false (0433): it may then come back by signing in again on it. Whether
   * its key was revoked, and the key it signed with.
   */
  async removeDevice(key: string, o: { secret?: boolean } = {}): Promise<{ revoked: boolean; key: string | null }> {
    if (key === this.node.myKey) throw new Error('This is this device: another device removes it');
    if (!(await this.node.identity.members()).some((m) => m.key === key)) throw new Error('No such device in this workspace');
    // A server's device (0099): removing it would drop the whole server's key, for good. A server is taken out as one.
    if (await this.node.identity.isServerDevice(key)) throw new NotAllowed('This is a server’s device: remove the server from its view under People instead');
    // An admin, or the same person: one's own lost or retired computer (0068).
    if (!(await this.node.identity.mayRemove(this.node.myKey, key))) throw new NotAllowed('Only an admin of this workspace (the owner, for an admin’s), or whoever it is, can remove a computer');
    const target = await this.node.identity.signingKeyOf(key);
    // Another copy of the workspace on this computer (0138): it signs with this computer's key, so removing it would
    // block this computer itself, for good.
    if (target && target === (await this.node.signingKeyNow()).publicKey.toString('hex')) throw new HttpError(409, ANOTHER_COPY_HERE);
    // One's own: its signing key revoked too, if this computer keeps one's identity, so what it signs from now on is no one's.
    const revoked = await this.revokeOwn(key);
    if (!revoked && target) await this.node.identity.dropKey(target, await this.node.branchTips(), await this.node.signingKeyNow());
    if (!revoked || o.secret !== false) await this.node.newSecret();
    // Told first, with the others (it stops syncing once it takes the record); then let go of, in any case.
    const link = this.node.links.get(key);
    await this.node.membersChanged();
    if (link) setTimeout(() => link.close(), 1000).unref();
    return { revoked, key: target };
  }

  /**
   * Revoke the signing key of one of this person's own other computers (a lost
   * or retired one), where this computer keeps their identity (person.ts), and
   * say so in this workspace at once (with its cutoff); the person's other
   * workspaces say so as they next sync. Whether it was revoked.
   */
  private async revokeOwn(device: string): Promise<boolean> {
    const id = this.node.identity;
    const me = (await this.node.person())?.id;
    const key = await id.signingKeyOf(device);
    if (!me || !key || (await id.personIdOf(device)) !== me || this.opts.person !== undefined) return false;
    const { identityAct, IdentityNotConfirmed, personFile, readPerson, revokeKey } = await import('./person.js');
    const file = this.opts.personFile ?? personFile();
    const p = await readPerson(file);
    if (!p || p.id !== me) return false;
    try {
      // Removed by its person, here: their presence asked where the key store keeps the identity (0578).
      await identityAct('remove a device from yours', () => revokeKey(key, file));
    } catch (e) {
      // Declined: nothing is done, rather than the device dropped from this workspace alone.
      if (e instanceof IdentityNotConfirmed) throw e;
      return false;
    }
    await this.node.signingKey();
    return true;
  }

  /**
   * Take a server out of the workspace (0099), the owner's to do: as a person is
   * taken out (a revoke, with the commits this device has), to be invited back
   * by a new link if the owner chooses; or, `forGood` (its key lost or stolen), a
   * drop of its key, after which no link lets that key in again. Either way the
   * workspace's secret is made anew, so its devices can no longer find the others.
   */
  async removeServer(key: string, o: { forGood?: boolean } = {}): Promise<void> {
    const { policy, me } = await this.node.policy();
    // One taken out before stays the owner's to block (0121: its key may have gone astray since); not removed again.
    const was = !policy.isServer(key) && (await this.node.identity.everServers()).has(key) && !policy.dropped.has(key);
    if (!policy.isServer(key) && !(o.forGood && was)) throw new Error('No such server in this workspace');
    if (!policy.isOwner(me)) throw new NotAllowed('Only the workspace’s owner removes a server');
    const devices = (await this.node.identity.servers()).find((s) => s.key === key)?.devices.map((d) => d.key) ?? [];
    if (o.forGood) await this.node.identity.dropKey(key, await this.node.branchTips(), await this.node.signingKeyNow());
    else await this.adminOp({ t: 'revoke', group: WORKSPACE, who: key, cutoff: await this.node.branchTips() });
    // Links for a server this device made and not yet used: unlinked, so the server does not come back by one (the
    // owner makes a new one to invite it back).
    for (const l of await this.links()) {
      if (l.state !== 'active') continue;
      const made = (await this.node.identity.links()).find((x) => x.id === l.id);
      if (made?.server) await this.node.identity.revokeLink(l.id, await this.node.signingKeyNow());
    }
    await this.node.newSecret();
    await this.node.membersChanged();
    for (const d of devices) {
      const link = this.node.links.get(d);
      if (link) setTimeout(() => link.close(), 1000).unref();
    }
  }

  /** What this device is called, to people and to the devices of its workspace. */
  async rename(name: string): Promise<void> {
    if (!name.trim()) throw new Error('A device needs a name');
    await this.node.identity.setDeviceName(name);
    this.node.name = await this.node.identity.deviceName();
    // Said in the records at once (syncPerson), so the others show the new name, not only those it pairs with later.
    await this.node.signingKey();
    await this.node.membersChanged();
  }

  /**
   * The people of the workspace (0066), as its policy says: each with their role,
   * their name as their identity says it, and their devices here; and whether
   * this person may change who is in it.
   */
  async people(): Promise<PeopleInfo> {
    const id = this.node.identity;
    const { policy, me } = await this.node.policy();
    const known = new Map((await id.people()).map((p) => [p.key, p]));
    const servers = (await id.servers()).map((s) => ({ key: s.key, name: s.devices.map((d) => d.name).find(Boolean) ?? `${s.key.slice(0, 8)}…`, devices: s.devices.map((d) => d.key), you: s.key === me }));
    // A person by their name; a server (0099), now or before, by what its devices call themselves.
    const names = new Map([...[...known].map(([k, p]) => [k, p.name] as const), ...(await id.serverNames())]);
    const nameOf = (k: string) => names.get(k) || `${k.slice(0, 8)}…`;
    // What each went by before, where this device saw them change it (0292): noted as their names are read.
    const renamed = await this.namesSeen.note(new Map(policy.people().flatMap((p) => (known.get(p.id)?.name ? [[p.id, known.get(p.id)!.name] as const] : []))));
    // How many people here go by each name, told apart as people would not: case, spacing, how it is written (0292).
    const alike = new Map<string, number>();
    for (const p of policy.people()) {
      const name = known.get(p.id)?.name;
      if (name?.trim()) alike.set(sameName(name), (alike.get(sameName(name)) ?? 0) + 1);
    }
    const held = !id.present && policy.rulesVersion >= 14 && (await id.isHeld((await this.node.signingKeyNow()).publicKey.toString('hex')));
    const changers = changersOf(policy);
    return {
      founded: policy.founded,
      changers: changers.state,
      ...(changers.state === 'chosen' ? { changersGroup: changers.group } : {}),
      admin: policy.founded ? policy.isAdmin(me) : true,
      ...(held ? { held } : {}),
      // The owner (0070), and whether this person makes and unmakes admins (the owner).
      owner: policy.owner,
      assignsAdmins: policy.founded ? policy.mayAssignAdmins(me) : true,
      people: policy.people().map((p) => {
        const k = known.get(p.id);
        // Not said of yourself: it is there so others know who you are, and you know what you were called.
        const was = p.id === me ? undefined : renamed.get(p.id);
        const formerly = was && was.from.trim() && Date.now() - was.at < RECENTLY_RENAMED ? was.from : null;
        const tag = k?.name && (alike.get(sameName(k.name)) ?? 0) > 1 ? idTag(p.id) : null;
        const can = policy.founded ? changes(policy, changers, p.id) : true;
        return { id: p.id, role: (p.id === policy.owner ? 'owner' : p.role) as Role | 'owner', name: k?.name ?? null, devices: k?.devices ?? [], you: p.id === me, ...(formerly ? { formerly } : {}), ...(tag ? { tag } : {}), ...(can !== null ? { changes: can } : {}) };
      }),
      servers,
      managesServers: policy.founded && policy.isOwner(me),
      formerServers: policy.founded && policy.isOwner(me)
        ? [...(await id.everServers())].filter((k) => !policy.servers.has(k) && !policy.dropped.has(k)).map((key) => ({ key, name: nameOf(key) }))
        : [],
      removals: (await id.confirmations()).map((r) => ({ op: r.op, kind: r.kind, who: nameOf(r.who), by: r.by ? nameOf(r.by) : null, confirmedBy: r.confirmedBy.map(nameOf) })),
    };
  }


  /** Give the owner's role to someone in the workspace (the owner's to do, 0070): they stay an admin. */
  async makeOwner(person: string): Promise<void> {
    await this.adminOp({ t: 'owner', who: person });
  }

  /** Make a person of the workspace an admin, or a member (an admin's to do). */
  async setRole(person: string, role: Role): Promise<void> {
    const { policy } = await this.node.policy();
    // An admin made a member where only the people chosen may change the workspace (0508): still among them, as an
    // admin they could; whether they stay is for an admin to say after.
    const c = policy.founded ? changersOf(policy) : null;
    if (role === 'member' && c?.state === 'chosen' && policy.isAdmin(person) && !policy.groups.get(c.group)?.has(person)) {
      await this.adminOp({ t: 'grant', group: c.group, who: person, role: 'member' });
    }
    await this.adminOp({ t: 'grant', group: WORKSPACE, who: person, role });
  }

  /**
   * Take a person out of the workspace (an admin's to do; or anyone, themselves):
   * their devices are out with them (0072), and the secret is made anew (0050).
   */
  async removePerson(person: string): Promise<void> {
    const devices = (await this.node.identity.people()).find((p) => p.key === person)?.devices ?? [];
    // With the commits this device has: what they made among them still counts, and nothing else (their cutoff).
    await this.adminOp({ t: 'revoke', group: WORKSPACE, who: person, cutoff: await this.node.branchTips() });
    if (devices.some((d) => d !== this.node.myKey)) await this.node.newSecret();
    await this.node.membersChanged();
  }

  /**
   * Who may change a file (0066), for the editor: whether this person may, the
   * rule that says so (its path, and who it names, in words). A file this
   * person may not change opens read only.
   */
  async access(path: string): Promise<FileAccess> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const rule = policy.founded ? policy.ruleFor(path) : null;
    const names = namesWithChangers(new Map((await this.node.identity.people()).map((p) => [p.key, p.name])), policy);
    const words = (w: string) => (w === 'admins' ? 'admins' : w.startsWith('group:') ? names.get(w) ?? w.slice(6) : names.get(w) ?? `${w.slice(0, 8)}…`);
    const canWrite = !policy.founded || policy.mayWrite(me, path);
    // Read only by the whole workspace's permission, where it names the people chosen (0508): whom to ask.
    const onlyReading = !canWrite && rule?.path === '' && changersOf(policy).state === 'chosen'
      ? policy.people().filter((p) => policy.isAdmin(p.id) && p.id !== me).sort((a, b) => Number(policy.isOwner(b.id)) - Number(policy.isOwner(a.id))).map((p) => names.get(p.id) || `${p.id.slice(0, 8)}…`)
      : null;
    return {
      canWrite,
      ...(onlyReading ? { onlyReading } : {}),
      // In words, and as the policy says it (for the document's Permissions… to show and change: 0067).
      rule: rule && { path: rule.path, by: rule.by.map(words), who: rule.by },
      // Whether this person may say who changes it (make a rule): the workspace's admins (0066).
      admin: policy.founded && policy.isAdmin(me),
      you: me,
      // Who reads it: everyone in the workspace (null), or a space's audience (0066).
      readers: space ? { audience: policy.spaces.get(space)?.audience ?? [], words: readersWords(policy.spaces.get(space)?.audience ?? [], me, names, policy) } : null,
      notKept: await this.notKeptOf(path, me),
    };
  }

  /**
   * Whether this person may make a file in a folder ('' the top, else without its `/`): by the permission nearest it,
   * which a file made there would have (0508: ＋, dropping and adding files offered only where they would be kept).
   */
  async mayMake(folder: string): Promise<boolean> {
    const { policy, me } = await this.node.policy();
    return !policy.founded || policy.mayWrite(me, folder ? `${folder}/` : '');
  }

  /** A person's changes to a file that were not kept (Host.notKept), the latest few: whose each is, by its signature. */
  private async notKeptOf(path: string, me: string | null): Promise<{ commit: string; date: string }[]> {
    if (!me) return [];
    const out: { commit: string; date: string }[] = [];
    for (const { commit } of (await this.host.notKept(path)).slice(0, 20)) {
      const key = await commitSigner(this.host.git, commit);
      if (!key || (await this.node.identity.personIdOf(key)) !== me) continue;
      const c = await this.host.git.commit(commit);
      const date = c ? isoTime(c.author) : '';
      if (date) out.push({ commit, date });
      if (out.length >= 5) break;
    }
    return out;
  }

  /**
   * What the file list marks (0069): for each file, who reads it (if not
   * everyone) and who may change it (if not anyone), in words; and each folder
   * with permissions of its own.
   */
  async marks(paths: string[]): Promise<{ files: Map<string, { readers?: string; writers?: string }>; folders: { path: string; readers?: string; writers?: string }[] }> {
    const { policy, me } = await this.node.policy();
    const names = namesWithChangers(new Map((await this.node.identity.people()).map((p) => [p.key, p.name])), policy);
    const words = (who: string[]) => audienceWords(who, me, names);
    const readers = await this.readersInWords();
    const files = new Map<string, { readers?: string; writers?: string }>();
    const folders = new Set<string>();
    // The whole workspace's permission naming the people chosen (0508) marks no file: it is the workspace's, said in
    // its settings, and whoever only reads is told above each document.
    const chosen = policy.founded && changersOf(policy).state === 'chosen';
    for (const path of paths) {
      const space = this.host.spaceOf(path);
      const found = policy.founded ? policy.ruleFor(path) : null;
      const rule = found && !(chosen && found.path === '') ? found : null;
      const m = { ...(space ? { readers: readers.get(space) ?? '' } : {}), ...(rule ? { writers: words(rule.by) } : {}) };
      if (m.readers !== undefined || m.writers !== undefined) files.set(path, m);
      for (const f of pathsAbove(path).slice(1)) if (f) folders.add(f);
    }
    const marked: { path: string; readers?: string; writers?: string }[] = [];
    for (const f of [...folders].sort()) {
      const own = policy.permAt(f)?.perm;
      if (own) marked.push({ path: f, ...(own.read ? { readers: readersWords(own.read, me, names, policy) } : {}), ...(own.write ? { writers: words(own.write) } : {}) });
    }
    return { files, folders: marked };
  }

  /** Who reads each space, in words ("You, Bo and the owner", "editors and the owner"), for the file list (0066, 0110). */
  async readersInWords(): Promise<Map<string, string>> {
    const { policy, me } = await this.node.policy();
    const names = new Map((await this.node.identity.people()).map((p) => [p.key, p.name]));
    const out = new Map<string, string>();
    for (const [id, s] of policy.spaces) out.set(id, readersWords(s.audience, me, names, policy));
    return out;
  }

  /**
   * Who may read a file (0066, 0072): everyone in the workspace (`null`), or
   * an audience (people's IDs, `group:<name>`, `admins`), which must include
   * this person. The audience its folder has puts it in the folder's space.
   * Any other is a space of the file's own: where it has one already (it alone
   * is in it, and it is no folder's), that space's readers change, its history
   * going to whoever is added; else one is made, and the file moves there as
   * it is now, its history staying with those who read it then.
   */
  async setAudience(path: string, audience: string[] | null): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('Who reads what is for a workspace shared with other people, once it has a policy');
    if (!(await this.access(path)).canWrite) throw new NotAllowed('Only someone who may change this file says who reads it');
    const wanted = audience && this.cleanAudience(audience);
    if (wanted) this.notYouAlone(wanted, me);
    const current = this.host.spaceOf(path);
    const folder = policy.readFor(path);
    let target: string | null;
    if (!wanted) target = null;
    else if (folder && folder.audience.join() === wanted.join()) target = folder.space ?? (await this.spaceFor(wanted));
    else if (current && this.ownSpace(policy, current, path)) {
      if (!policy.mayChangeSpace(me, current)) throw new NotAllowed(SPACE_CHANGERS);
      await this.changeSpace(current, wanted);
      if (!(await this.node.policy()).policy.mayRead(me, current)) throw new NotAllowed('You would not be able to read it yourself: include yourself');
      return;
    } else target = await this.newSpace(wanted);
    if (target && !(await this.node.policy()).policy.mayRead(me, target)) throw new NotAllowed('You would not be able to read it yourself: include yourself');
    await this.host.moveToSpace(path, target);
  }

  /**
   * No one makes something read by themselves alone (0110): the owner and the
   * workspace's servers read everything, so it would not be; what is to be
   * one's own alone is kept in a workspace one owns.
   */
  private notYouAlone(audience: string[], me: string): void {
    if (audience.length === 1 && audience[0] === me) throw new NotAllowed('Choose who besides you reads it: what is only yours belongs in a workspace of your own (the owner reads everything in this one)');
  }

  /** An audience as the policy names one: sorted, each entry someone it can name. */
  private cleanAudience(audience: string[]): string[] {
    const wanted = [...new Set(audience)].sort();
    if (!wanted.length || !wanted.every(isWriter)) throw new NotAllowed('An audience names people, groups or admins');
    return wanted;
  }

  /** Whether a space is a file's own (0072): it alone is in it, and it is no folder's. */
  private ownSpace(policy: Policy, space: string, path: string): boolean {
    return !policy.isFolderSpace(space) && this.host.spaces.entries().every(([p, s]) => s !== space || p === path);
  }

  /** A new space for an audience (0072: a folder's own, or a file's). */
  private async newSpace(audience: string[]): Promise<string> {
    // Its ID its maker's (0121): no one makes it again at the same time, naming others.
    const id = await this.node.identity.newSpace(this.cleanAudience(audience), await this.node.signingKeyNow());
    await this.node.membersChanged();
    return id;
  }

  /** Who reads a space, changed (0072): no file moves; whoever is added is sent its history. */
  private async changeSpace(space: string, audience: string[]): Promise<void> {
    await this.node.identity.makeSpace(space, this.cleanAudience(audience), await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /**
   * The space with an audience, for a folder's permission from before 0072,
   * which names none: one that has it, or one made for it now; null for
   * everyone in the workspace.
   */
  private async spaceFor(audience: string[] | null): Promise<string | null> {
    if (!audience) return null;
    const wanted = this.cleanAudience(audience);
    const { policy } = await this.node.policy();
    const same = [...policy.spaces].find(([, s]) => s.audience.join() === wanted.join());
    return same ? same[0] : this.newSpace(wanted);
  }

  /** Who reads a file now: its space's audience; null for everyone in the workspace. */
  private audienceOf(policy: Policy, path: string): string[] | null {
    const space = this.host.spaceOf(path);
    return space ? policy.spaces.get(space)?.audience ?? [] : null;
  }

  /** Every file this device holds (the workspace's and its spaces'), and every folder they are in (`dir/`). */
  private async knownPaths(): Promise<{ files: string[]; folders: string[] }> {
    const listed = await this.host.git.files({ others: true });
    const files = [...new Set([...listed, ...this.host.spaces.entries().map(([p]) => p)])];
    const folders = new Set<string>();
    for (const f of files) for (const p of pathsAbove(f).slice(1)) if (p) folders.add(p);
    return { files, folders: [...folders] };
  }

  /**
   * A file's pages published (0268), for its Publish dialog: each with its links on the workspace's servers and how
   * far the file has moved on since; and whether this person may publish it, or why not.
   */
  async publications(path: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const key = space ? hashedPath(policy.workspace, path) : path;
    const servers = (await this.node.serverWebOrigins()).map((s) => s.web);
    const names = new Map((await this.node.identity.people()).map((p) => [p.key, p.name]));
    const head = space ? this.host.spaces.refOf(space) : 'HEAD';
    const now = head ? await this.host.git.commitAt(head) : null;
    const log = now ? await this.host.git.fileLog(now, path, { max: 100 }).catch(() => []) : [];
    const text = now ? await this.host.git.objectAt(now, path) : null;
    const pages: PublicationsInfo['pages'] = [];
    for (const pub of policy.publications.values()) {
      if (pub.path !== key || pub.space !== space) continue;
      const shown = await this.host.git.commit(pub.version).catch(() => null);
      let changes = 0;
      for (const c of log) if (c.oid !== pub.version && !(await this.host.git.isAncestor(c.oid, pub.version).catch(() => false))) changes++;
      pages.push({
        id: pub.id,
        version: pub.version,
        at: shown ? shown.committer.time * 1000 : null,
        by: pub.by === me ? 'you' : names.get(pub.by) ?? 'someone no longer here',
        mine: pub.by === me,
        links: servers.map((s) => `${s}/p/${pub.id}`),
        changes,
        changed: text !== (await this.host.git.objectAt(pub.version, path).catch(() => null)),
      });
    }
    return { path, ...this.mayPublishHere(policy, me, path, space, servers), inSpace: !!space, servers, pages };
  }

  /** Whether this person may publish a file here, and why not (0268). */
  private mayPublishHere(policy: Policy, me: string | null, path: string, space: string | null, servers: string[]): { may: boolean; why: string | null } {
    const no = (why: string) => ({ may: false, why });
    if (!policy.founded || !me) return no('Pages are published from a workspace shared through a server.');
    if (policy.rulesVersion < PUBLISHING_RULES) return no('Publishing waits for the workspace’s owner to open it in a newer Kuraa.');
    if (!policy.mayPublish(me, space)) return no(space ? 'Only whoever chose who reads this file, or the workspace’s owner, publishes it.' : 'Only the workspace’s admins publish its files: they say who reads them.');
    // What the server renders with no environment (0107): as this host's renderers say, or, where it loads none
    // (running nothing), by its type, as a server's say for a document that is Pandoc's Markdown (0428 §4: `toPandoc`)
    // and runs no code.
    const type = this.host.typeFor(path);
    const renderer = this.host.runner?.standaloneFor(path, type);
    if (!(renderer ? renderer.formats.includes('html') : !!type?.toPandoc && !runsCode(type))) return no(type && runsCode(type) ? 'A document whose code runs cannot be published yet: a server runs no code.' : 'Only Markdown documents can be published.');
    if (!servers.length) return no('Pages are published by a server with a web address, and none of this workspace’s servers has one.');
    return { may: true, why: null };
  }

  /**
   * Publish a file (0268): its page made from the commit that holds it as it is now, what is being typed committed
   * first; `update`, a page of it already published, shown from now on as it is now instead, at the same link.
   */
  async publish(path: string, update?: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const servers = (await this.node.serverWebOrigins()).map((s) => s.web);
    const may = this.mayPublishHere(policy, me, path, space, servers);
    if (!may.may) throw new NotAllowed(may.why!);
    const key = space ? hashedPath(policy.workspace, path) : path;
    if (update) {
      const had = policy.publications.get(update);
      if (!had || had.path !== key || had.space !== space) throw new HttpError(404, 'This page is not published');
    }
    const version = await this.host.committedAt(path);
    if (!version) throw new HttpError(409, 'This file is not saved in the workspace’s history yet: try again in a moment.');
    const id = update ?? randomBytes(16).toString('hex');
    await this.node.identity.makePolicy({ t: 'publish', id, path: key, ...(space ? { space } : {}), version, kind: 'document' }, await this.node.signingKeyNow());
    await this.node.membersChanged();
    return this.publications(path);
  }

  /** Take a file's page away (0268): its link shows nothing from now on, for good. */
  async unpublish(path: string, id: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const pub = policy.publications.get(id);
    const space = this.host.spaceOf(path);
    if (!pub || pub.space !== space || pub.path !== (space ? hashedPath(policy.workspace, path) : path)) throw new HttpError(404, 'This page is not published');
    if (!policy.mayPublish(me, pub.space)) throw new NotAllowed(pub.space ? 'Only whoever chose who reads this file, or the workspace’s owner, unpublishes it.' : 'Only the workspace’s admins unpublish its pages.');
    await this.node.identity.makePolicy({ t: 'unpublish', id }, await this.node.signingKeyNow());
    await this.node.membersChanged();
    return this.publications(path);
  }

  /**
   * A file's or folder's permissions (0069), for its Permissions… dialog: its
   * own (who may change it; a folder's, who reads what is made in it), what it
   * has from above (the nearest folder's, or the workspace's), who reads it (a
   * file: its space), and what this person may say.
   */
  async permissions(path: string): Promise<PermissionsInfo> {
    const { policy, me } = await this.node.policy();
    const folder = path === '' || path.endsWith('/');
    const parent = path === '' ? null : pathsAbove(path)[1] ?? null;
    const own = policy.permAt(path);
    const access = folder ? null : await this.access(path);
    return {
      path,
      folder,
      own: own ? { write: own.perm.write ?? null, read: own.perm.read ?? null } : null,
      fromAbove: {
        write: parent === null ? null : policy.ruleFor(parent),
        read: parent === null ? null : folder ? policy.readFor(parent) : policy.readFor(path),
      },
      readers: folder ? null : this.audienceOf(policy, path),
      admin: policy.founded && policy.isAdmin(me),
      canWrite: access ? access.canWrite : policy.founded && policy.isAdmin(me),
      readersLocked: this.readersLocked(policy, me, path, folder, own?.perm.space),
    };
  }

  /** Whether who reads a path is a space someone else chose, not this person's to change (0110): a file's own, or a folder's. */
  private readersLocked(policy: Policy, me: string | null, path: string, folder: boolean, folderSpace: string | undefined): boolean {
    if (!policy.founded) return false;
    const space = folder ? folderSpace : this.host.spaceOf(path);
    if (!space || !policy.spaces.has(space)) return false;
    if (!folder && !this.ownSpace(policy, space, path)) return false;
    return !policy.mayChangeSpace(me, space);
  }

  /**
   * Say a file's or folder's permissions (0069): who may change it (`write`:
   * people, groups, admins; null takes its own away, so it follows its folder's),
   * and who reads it (`read`: a file moves to that audience's space, whoever may
   * change it says; a folder's is who reads what is made in it, its files that
   * followed it moving with it). What it says of changing, and a folder's of
   * reading, is an admin's to say. A private path is named by its hash.
   */
  async setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('Permissions are for a workspace shared with other people, once it has a policy');
    if (path !== '' && !isRulePath(path)) throw new NotAllowed('Not a file or folder');
    const folder = path === '' || path.endsWith('/');
    const clean = (list: string[] | null | undefined) => (list === undefined ? undefined : list && list.length ? [...new Set(list)].sort() : null);
    const write = clean(change.write);
    const read = clean(change.read);
    for (const l of [write, read]) if (l && !l.every(isWriter)) throw new NotAllowed('Name people, groups or admins');
    if (read) this.notYouAlone(read, me);
    if (write !== undefined || (folder && read !== undefined)) {
      if (!policy.isAdmin(me)) throw new NotAllowed('Only an admin of this workspace says who can change what, and who reads a folder');
      const own = policy.permAt(path);
      // A folder's readers changed where it has a space: that space's, whoever made it or the owner says (0110).
      const ownSpace = folder && own?.perm.space && policy.spaces.has(own.perm.space) ? own.perm.space : undefined;
      if (folder && read && ownSpace && read.join() !== (policy.spaces.get(ownSpace)?.audience ?? []).join() && !policy.mayChangeSpace(me, ownSpace)) throw new NotAllowed(SPACE_CHANGERS);
      const nextWrite = write === undefined ? own?.perm.write : write ?? undefined;
      const nextRead = folder ? (read === undefined ? own?.perm.read : read ?? undefined) : undefined;
      const parent = path === '' ? null : pathsAbove(path)[1] ?? null;
      // Named by its hash where it is private: in a space, under a folder fewer read, or a folder fewer read itself.
      const hidden = !!this.host.spaceOf(path) || !!nextRead || (parent !== null && !!policy.readFor(folder ? parent : path));
      const key = hidden && path !== '' ? hashedPath(policy.workspace, path) : path;
      // A folder read by fewer has a space of its own (0072): who reads it is that space's audience.
      const hadSpace = folder && own?.perm.space && policy.spaces.has(own.perm.space) ? own.perm.space : undefined;
      const before = folder ? (own?.perm.read ? policy.readFor(path)?.audience ?? own.perm.read : (parent !== null ? policy.readFor(parent)?.audience : undefined) ?? null) : null;
      let space = folder && nextRead ? hadSpace : undefined;
      // Readers changed: the same space, its readers changed; no file moves, whoever is added is sent its history.
      if (folder && read && hadSpace) await this.changeSpace(hadSpace, read);
      // Read by fewer from now: a space of its own, which its files that read as it did move into.
      if (folder && read && !hadSpace) space = await this.newSpace(read);
      if (own && own.key !== key) await this.adminOp({ t: 'perm', path: own.key });
      await this.adminOp({ t: 'perm', path: key, ...(nextWrite ? { write: nextWrite } : {}), ...(nextRead ? { read: nextRead } : {}), ...(nextRead && space ? { space } : {}) });
      if (folder && read !== undefined && !(read && hadSpace)) {
        // Its files that followed it (who read them was who read the folder) follow it still.
        const now = (await this.node.policy()).policy;
        const above = parent !== null ? now.readFor(parent) : null;
        const target = read ? space! : above?.space ?? (await this.spaceFor(above?.audience ?? null));
        const after = read ?? above?.audience ?? null;
        if ((before ?? []).join() !== (after ?? []).join() || hadSpace) {
          for (const f of (await this.knownPaths()).files.filter((x) => x.startsWith(path))) {
            const followed = hadSpace ? this.host.spaceOf(f) === hadSpace : (this.audienceOf(now, f) ?? []).join() === (before ?? []).join();
            if (!followed || !now.mayWrite(me, f)) continue;
            await this.host.moveToSpace(f, target);
          }
        }
      }
    }
    if (!folder && read !== undefined) await this.setAudience(path, read);
  }

  /**
   * What a new file is made into (0069): the space of who reads what is made in
   * its folder (made for that audience if none has it), or null for everyone.
   * Not one this person could not read.
   */
  async spaceForNew(path: string): Promise<string | null> {
    const { policy, me } = await this.node.policy();
    const folder = policy.founded ? policy.readFor(path) : null;
    if (!folder) return null;
    const id = folder.space ?? (await this.spaceFor(folder.audience));
    return id && (await this.node.policy()).policy.mayRead(me, id) ? id : null;
  }

  /** The permissions of a path (a folder's, with those under it) that a move would take with it. */
  private async ownPermissions(from: string, isFolder: boolean): Promise<{ path: string; key: string; perm: Perm }[]> {
    const { policy } = await this.node.policy();
    const known = await this.knownPaths();
    const paths = isFolder ? [`${from}/`, ...known.files.filter((f) => f.startsWith(`${from}/`)), ...known.folders.filter((f) => f.startsWith(`${from}/`) && f !== `${from}/`)] : [from];
    const out: { path: string; key: string; perm: Perm }[] = [];
    for (const p of new Set(paths)) {
      const at = policy.permAt(p);
      if (at) out.push({ path: p, ...at });
    }
    return out;
  }

  /** Why a move may not be made (a path with permissions of its own, moved by someone who cannot carry them: 0069); null if it may. */
  async whyNotMove(from: string, isFolder: boolean): Promise<string | null> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || policy.isAdmin(me) || !(await this.ownPermissions(from, isFolder)).length) return null;
    return isFolder ? 'This folder, or something in it, has permissions of its own: only an admin can move it, so they go with it' : 'This file has permissions of its own: only an admin can move it, so they go with it';
  }

  /**
   * After a move (0069): its permissions go with it (an admin's: whyNotMove
   * refused anyone else's), and a file that read as its folder said reads as
   * its new folder says.
   */
  async moved(from: string, to: string, isFolder: boolean): Promise<void> {
    const before = (await this.node.policy()).policy;
    const carried = await this.ownPermissions(from, isFolder);
    for (const c of carried) {
      const path = isFolder ? `${to}/${c.path.slice(from.length + 1)}`.replace(/\/\/$/, '/') : to;
      const key = c.key.startsWith('h:') ? hashedPath(before.workspace, path) : path;
      await this.adminOp({ t: 'perm', path: c.key });
      await this.adminOp({ t: 'perm', path: key, ...c.perm });
    }
    if (isFolder) return;
    const was = before.readFor(from)?.audience ?? null;
    const now = (await this.node.policy()).policy;
    const next = now.readFor(to)?.audience ?? null;
    const has = this.audienceOf(now, to);
    // It followed its old folder: it follows its new one.
    if ((has ?? []).join() === (was ?? []).join() && (next ?? []).join() !== (has ?? []).join() && now.mayWrite((await this.node.policy()).me, to)) {
      await this.host.moveToSpace(to, now.readFor(to)?.space ?? (await this.spaceFor(next)));
    }
  }

  /** Say who may change a path (an admin's to do): people's IDs, `group:<name>`, or `admins`; none takes the rule away (as setPermissions). */
  async setRule(path: string, by: string[]): Promise<void> {
    if (!isRulePath(path)) throw new NotAllowed('Not a path a rule can name: a file, a folder ending in /, or nothing for the whole workspace');
    await this.setPermissions(path, { write: by.length ? by : null });
  }

  /** Put someone in a group, or take them out (role null): an admin's of the group, or the workspace's. */
  async setGroupRole(group: string, who: string, role: Role | null): Promise<void> {
    if (!isGroupName(group)) throw new NotAllowed('A group’s name is lowercase letters, digits and dashes');
    await this.adminOp(role ? { t: 'grant', group, who, role } : { t: 'revoke', group, who });
  }

  /** The workspace's groups and rules, as its policy says, for those who manage them; with its clashes, and whether it is to be founded again. */
  async rules(): Promise<RulesInfo> {
    const { policy, me } = await this.node.policy();
    const id = this.node.identity;
    const names = new Map((await id.people()).map((p) => [p.key, p.name]));
    // Private paths by their hash: shown as the path where this device knows it, else as private.
    const known = await this.knownPaths();
    const byHash = new Map(['', ...known.files, ...known.folders].map((p) => [hashedPath(policy.workspace, p), p]));
    const shown = (key: string) => (key.startsWith('h:') ? byHash.get(key) ?? null : key);
    const keyHeld = policy.rulesVersion >= 14 && (await id.isHeld((await this.node.signingKeyNow()).publicKey.toString('hex')));
    const held = keyHeld && !id.present;
    return {
      admin: policy.founded ? policy.isAdmin(me) : false,
      ...(held ? { held } : {}),
      ...(keyHeld && id.present ? { present: true } : {}),
      rules: [...policy.rules].map(([key, by]) => ({ path: shown(key) ?? key, by })).filter((r) => !r.path.startsWith('h:')).sort((a, b) => (a.path < b.path ? -1 : 1)),
      permissions: [...policy.perms].map(([key, p]) => ({ path: shown(key), private: key.startsWith('h:'), write: p.write ?? null, read: p.read ?? null }))
        .sort((a, b) => ((a.path ?? '\uffff') < (b.path ?? '\uffff') ? -1 : 1)),
      groups: [...policy.groups].filter(([g]) => g !== WORKSPACE).map(([name, entries]) => ({
        name,
        entries: [...entries].map(([who, role]) => ({ who, role, name: who.startsWith('group:') ? who.slice(6) : names.get(who) ?? null })),
      })),
      // Everyone sees them (every device holds the operations anyway); admins may make the one that lost again (0078).
      clashes: await clashWords(policy, await id.policyEntries(), (key) => id.personOfKey(key), names, me, shown),
    };
  }

  /** Make a clash's losing change again, on purpose, after both (0078): as this person's, if they may. */
  async redo(op: string): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      await this.node.identity.redo(op, await this.node.signingKeyNow(), await this.node.branchTips());
    } catch (e) {
      throw new NotAllowed((e as Error).message);
    }
    await this.node.membersChanged();
  }

  private async adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'rule' | 'perm' | 'owner' }>): Promise<void> {
    if (!(await this.node.me())) throw new NotAllowed('This computer has no identity');
    try {
      await this.node.identity.adminOp(op, await this.node.signingKeyNow());
    } catch (e) {
      throw new NotAllowed((e as Error).message);
    }
    await this.node.membersChanged();
  }

  /** Whether this copy may start afresh (0138): out of the workspace, as the person this computer's key is still said to be. */
  async mayStartAfresh(): Promise<boolean> {
    const person = await this.node.me();
    return !!person && (await this.node.identity.mayStartAfresh(person.id, await this.node.signingKeyNow()));
  }

  /**
   * Whether this copy would be in again with a new signing key (0433): out only because its own person, whose identity
   * is kept here, revoked the key it signs with.
   */
  async mayComeBack(): Promise<boolean> {
    const person = await this.node.person();
    return !!person && (await this.node.identity.mayComeBackHere(person.id));
  }

  /**
   * A person's signing keys as this workspace knows them (0433: your devices in Account), each with the names of the
   * devices signing with it, whether a server holds it, and when one of them was last seen here (now, if connected);
   * and their keys cut (revoked, or left behind).
   */
  async keysOf(person: string): Promise<KeysKnown> {
    const { keys, cut, revoked } = await this.node.identity.keysOf(person);
    return {
      revoked,
      keys: keys.map((k) => {
        const seen = k.devices.map((d) => (this.node.links.get(d.key)?.accepted ? Date.now() : this.node.lastSeen(d.key))).filter((t): t is number => t !== null);
        // Named by the devices signing with it; or, where none does (a browser's), as its person's identity said (0550).
        const names = [...new Set(k.devices.map((d) => d.name).filter(Boolean))];
        return { key: k.key, names: names.length ? names : k.said ? [k.said.name] : [], held: k.held, seen: seen.length ? Math.max(...seen) : null, within: k.said?.seat ?? null };
      }),
      cut,
    };
  }

  /**
   * A key revoked as lost or stolen (0454): the revocation said here too, where this device is that person's (it may
   * be the only one of theirs in this workspace), and the secret made anew where a device signs with it, unless one was
   * made since the revocation by a device still in (another device's, after it in the base's order: 0517).
   */
  async lostHere(r: Pick<MemberRecord, 'person' | 'personKey' | 'subject' | 'proof' | 'at'> & { sig?: string }): Promise<boolean> {
    if (!r.person || !r.personKey || !r.proof) return false;
    if ((await this.node.me())?.id === r.person) {
      await this.node.identity.revokeKey(r.person, r.personKey, r.subject, r.proof, await this.node.branchTips(), { lost: true });
    }
    // Only for a revocation that counts (0473 L4): not one by a key its identity replaced, nor of a key never theirs.
    if (!(await this.node.identity.cutKeys()).has(r.subject)) return false;
    // One made since by a device still in, which every device takes alike; not one the lost device made (0473 M7).
    if (await this.node.identity.secretSince(r)) return false;
    return this.secretAnewFor(r.subject);
  }

  /**
   * Make the workspace's secret anew where a device that signs with `key` is (0433: a device removed that may be in
   * someone else's hands), so that it can no longer find the others; told to the members. Whether it was made. Not
   * for this device's own key: the others would go on finding it by the new one.
   */
  async secretAnewFor(key: string): Promise<boolean> {
    // Its revocation said here first (syncPerson), so the device is out, and never sent the new secret.
    if (key === (await this.node.signingKey()).publicKey.toString('hex')) return false;
    // In or out by now (its key revoked a moment ago, say): a device that last said it signs with it.
    if (!(await this.node.identity.devicesSigningWith(key)).some((d) => d !== this.node.myKey)) return false;
    await this.node.newSecret();
    await this.node.membersChanged();
    return true;
  }

  /**
   * Start this copy afresh (0138): a workspace of its own, this person its
   * owner (identity.ts, startAfresh). This device's syncing stops first; the
   * host starts it again after, as a new workspace's (Host, startAfresh).
   */
  /**
   * Begin settling the workspace's policy again (0504, step 4): the owner's, where settling has not moved for long
   * (most of those it counts on gone, and not coming back). A new base carries on from the old one's order.
   */
  async settleAgain(): Promise<void> {
    if (!(await this.node.identity.baseRecord())) throw new HttpError(409, 'This workspace has no base to settle its policy in yet');
    await this.node.settleAgain();
  }

  async startAfresh(): Promise<void> {
    if (!(await this.mayStartAfresh())) throw new HttpError(409, 'This device is in its workspace, or its key is no longer yours: there is nothing to start afresh');
    const person = (await this.node.me())!;
    await this.node.identity.startAfresh(person.id, await this.node.signingKeyNow());
  }

  async status(): Promise<PeersStatus> {
    const id = this.node.identity;
    const devices: DeviceInfo[] = [];
    const mine = (await this.node.signingKeyNow()).publicKey.toString('hex');
    const names = await id.deviceNames();
    const head = await this.myHead();
    for (const m of await id.devicesToMeet()) {
      const link = this.node.links.get(m.key);
      const held = link?.accepted && !link.closed && this.sameWorkspace(link) ? await this.holding(link, head) : null;
      devices.push({
        name: names.get(m.key) ?? m.name,
        key: m.key,
        person: (await id.personOf(m.key))?.name ?? null,
        server: await id.isServerDevice(m.key),
        online: !!link?.accepted,
        through: this.node.through(m.key).map((l) => l.key),
        otherVersion: this.node.mergesDiffer(m.key),
        related: !!link?.hello && link.hello.workspace !== this.node.ws.id,
        thisComputer: (await id.signingKeyOf(m.key)) === mine,
        kuraa: versionOf(this.node.versions.get(m.key)),
        release: this.node.releases.get(m.key) ?? null,
        via: this.node.via(m.key),
        lastSeen: this.node.lastSeen(m.key),
        lastSynced: this.node.lastSynced(m.key),
        offers: this.node.offersOf(m.key)?.offers ?? [],
        ...(held ?? {}),
        ...(link?.accepted && this.node.isServerDevice(m.key) ? { health: link.health } : {}),
      });
    }
    const connected = devices.some((d) => d.online);
    const removed = (await id.removed()).includes(this.node.myKey);
    return {
      device: { name: this.node.name, key: this.node.myKey, person: (await id.personOf(this.node.myKey))?.name ?? null, release: kuraaVersion() },
      network: this.node.network(),
      workspace: { id: this.node.ws.id, forkedFrom: this.node.ws.forkedFrom },
      devices,
      removed,
      mayStartAfresh: removed && (await this.mayStartAfresh()),
      mayComeBack: removed && (await this.mayComeBack()),
      people: await this.people(),
      noContactSince: connected || !devices.length ? null : Math.max(this.started, ...devices.map((d) => d.lastSeen ?? 0)),
      ...(id.tooLarge ? { tooLarge: id.tooLarge } : {}),
      settling: this.node.settling,
    };
  }

  /** Stop. The write rules go on judging what syncs bring in until `judging` (a push to the online copies under way) is done. */
  async close(judging?: Promise<unknown>): Promise<void> {
    this.closed = true;
    this.yours.close();
    clearTimeout(this.announceTimer);
    this.holdingClock.stop();
    this.offersClock?.stop();
    this.waitingClock?.stop();
    this.stopBudget();
    this.stopOffers?.();
    for (const t of this.catchingUp.values()) clearTimeout(t);
    for (const t of this.retries.values()) clearTimeout(t);
    this.retries.clear();
    this.stopRefs?.();
    this.data?.close();
    // Let fetches under way finish, but not hold closing up for long.
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.allSettled([...this.fetching.values(), ...this.fetchingData.values()]), new Promise((r) => (timer = setTimeout(r, 5000)))]);
    clearTimeout(timer);
    this.rooms?.close();
    await Promise.all([this.node.close(), judging?.catch(() => undefined)]);
    // Only now (0071): work a sync still brings in is judged by the write rules as ever.
    this.host.gate = null;
  }
}

/** A component's message as the link sends it: its bytes as Buffers. */
function asBuffers(frame: { meta: Record<string, unknown>; data: Uint8Array[] }): DataFrame {
  return { meta: frame.meta, data: frame.data.map((b) => (Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength))) };
}
