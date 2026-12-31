// Rooms across devices (0077, 0246): when people on two devices have the same file
// open, their hosts are in one session of it, so everyone edits one document live.
//
// A session is one Yjs document on one base: started by the first device to
// open the file (from its file), joined by others (from the state of a device
// in it), and over when the last device in it leaves. Each device tells the
// others which sessions it is in: a room's key (branch, path and type version)
// and the session's id. Devices in the same session are kept in step with Yjs
// updates both ways, and who is in it (names, cursors); an edit passes through
// devices in between, so not every device need be linked to every other.
//
// One device holds the lead of a session (0246): the one that started it, until
// it hands the lead on to one device it names, or the others go on without it.
// Only the holder writes the room's text to the file, commits it, and brings
// changes from git into it (Host.leads). So a session has one holder at most,
// whatever its devices see of one another. Every device knows who holds it from
// what each device says it sees (its view: the devices of the session it is
// linked to, and whether it holds the lead), passed on through the session: who
// is with a device is everyone a path of such links reaches (leadership.ts). The
// lead stays where it is while its holder is with the others; the next is the
// first in the session's own order (a hash of its id and each key), not the
// lowest key, so no key made for it leads. Leaving, the holder names the next,
// on its last commit (`lead`); the next carries on with the same document.
//
// Two sessions of one file never combine: two Yjs histories of one text would
// show it twice. Devices that were apart (a network split, or two that opened
// the file at once) meet in git: each side's holder commits, git merges, and the
// devices of the session with the higher id, once the other session holds their
// last commit and they have nothing since, move to the other session
// (Host.switchRoom; the app carries its people's edits not yet sent). A device
// with no holder with it (the holder gone without a word, the network) waits a
// while for it (rejoinMs): no one leads meanwhile. Then the first in order of
// those still together goes on in a session of its own (a fork: the same
// document, a new id), which the others with it follow, so the two sides, when
// they meet, meet in git.
//
// Rooms are shared only with devices of the same room protocol (ROOM_PROTOCOL,
// said in hello): one on an earlier rule would work out another leader; its
// sessions and this device's meet in git.
//
// A device takes live edits from the devices whose person may change the
// document (0066: the workspace's write rules; everyone, where there are none),
// and sends its own to every device in the session, so all can read along. An
// edit passed on from another device says whose it is (`origin`, the device it
// was made on), and is signed by it (0807): taken only if the signature holds
// and both that device's person and the one passing it on may change the
// document, and passed on as it came, once, only where this device takes it. A
// sync's changes are passed on as a sync's, judged as from the device passing
// them on. Who edited is credited as the devices' records say, not as a message
// says; and a device sets where people are (awareness) only for those it brought.
import { hashing, randomBytes } from '../base/crypto.js';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import { covers, documentBeyond, type PresenceUser, type Relay } from '@kuraa-writer/session/server';
import type { Repository } from '../repository.js';
import { first, holderAmong, readView, together, VIEW_MOST, type View } from './leadership.js';
import { commitSigner } from '../signing.js';
import { roomEditText, roomLeadText, roomPassText } from '@kuraa-writer/kernel/signed';
import { sign } from './records.js';
import { verifyBy, verifyHex } from './keyKinds.js';
import { ROOM_PROTOCOL, type PeerLink } from './link.js';
import { isHexKey } from './shapes.js';
import { PerDevice } from './perDevice.js';
import type { PeerNode } from './node.js';
import type { PeerRooms } from './peers.js';

/** A room as other devices know it. */
export interface RoomView {
  /** Its name here (for the relay). */
  name: string;
  /** Branch, path and type version: the same on every device. */
  key: string;
  /** The session it is in (0077); null: none. */
  session: string | null;
  path: string;
  branch: string;
  /** Whether this device leads its session (or it is in none). */
  leading: boolean;
  /** The newest commit whose text it holds. */
  base: string | null;
}

/**
 * What live editing across devices asks of the host (0601 §5 step 2, 0792 R2): its rooms as other devices see them
 * (Kuraa's host gives its desk's, room-sessions.ts), its relay, and what it reads beside them. Given as PeerRooms is
 * made (Peers' `given`), never the host itself.
 */
export interface RoomsHost {
  /** The relay the host's rooms live in. */
  readonly sessionRelay: Relay;
  /** The workspace's repository: commits held, and who signed them. */
  readonly git: Repository;
  readonly features: { keepsRoomState(): boolean };
  readonly timings: { readonly rejoinMs: number; readonly idleCommitMs: number; readonly maxCommitMs: number; readonly flushMs: number; readonly stallMs?: number };
  log(msg: string): void;
  /** The space a path is in, or null (the workspace's own). */
  spaceOf(path: string): string | null;
  /** The move that put a file into the space it is in, where it was made or seen here lately (1000 A17); null: none known. */
  movedInto?(path: string): { space: string; branch: string; commit: string } | null;
  /** Every such move. */
  movedLately?(): { space: string; branch: string; commit: string }[];
  /** A file's text at a commit; null if it has none. */
  textAt(rev: string, path: string): Promise<string | null>;

  /** A room as other devices know it, by its name here. */
  roomView(name: string): RoomView | undefined;
  /** Rooms in a session, open here. */
  liveRooms(): RoomView[];
  /** The room in a session, open here, with this key among devices, if any. */
  liveRoom(key: string): RoomView | undefined;
  /** A room's text as it is now. */
  roomText(name: string): string | undefined;
  /** Who has edited a room since its last commit. */
  roomContributors(name: string): PresenceUser[];
  /** Credit people who edited a room on another device, for the next commit. */
  addContributors(name: string, users: PresenceUser[]): void;
  /** A commit the room holds, as the device that leads its session says (`at`: its room's state vector then; 0246). */
  roomHolds(name: string, commit: string, at?: Uint8Array | null): void;
  /** The same as another device says as the two meet again: taken where this room is on none newer (1125). */
  roomHoldsToo(name: string, commit: string, at: Uint8Array): Promise<void>;
  /** A room's state vector now (null where it is not open). */
  roomVector(name: string): Uint8Array | null;
  /** How far a room's edits went in a commit it made here (its last), for the others (0246); null if not known. */
  committedSvOf(name: string, commit: string): Uint8Array | null;
  /** Whether this device, leading a room, cannot save it now (0246: it hands the lead on). */
  cannotSave(name: string): Promise<boolean>;
  /** The room's session is now another (a fork: the same document, apart from those this device no longer hears). */
  setSession(name: string, session: string): void;
  /** Whether this device may lead a room's session now changed: the lead given up, or taken over. */
  leadingChanged(name: string, may: boolean): void;
  /** The room as last committed, if nothing has been written since: the commit, and how far the room's edits went then. */
  committedOf(name: string): Promise<{ commit: string; sv: Uint8Array } | null>;
  /** A named version of a room this device leads, asked for by another device in its session. */
  namedVersion(name: string, message: string): Promise<string | null>;
  /** Write and commit a room now, if this device leads it (one moving to another session). */
  settleRoom(name: string): Promise<void>;
  /** Move a room to another device's session of the file (0077), only while `ready`; else false. `why`: what its people are told, where it is not that others were joined; what the room read is kept then (Host.notKept). */
  switchRoom(name: string, session: string, state: Uint8Array, base: string | null, ready: () => boolean, why?: string): Promise<boolean>;
}

/** Bytes: as they are on the rooms channel, base64 from a device that has only the control channel (link.ts). */
type Bytes = Uint8Array | string;

type RoomMessage =
  /** In this session (and, `was`: gone on from that one, its holder gone). */
  | { type: 'room'; op: 'open'; key: string; session: string; sv: Bytes; base?: string | null; people?: PresenceUser[]; was?: string; leader?: string | null }
  | { type: 'room'; op: 'sync'; key: string; session: string; sv: Bytes; update: Bytes; base?: string | null; people?: PresenceUser[]; leader?: string | null }
  | {
    type: 'room'; op: 'update'; key: string; update: Bytes; by?: PresenceUser | null;
    /** The device the edit was made on, where it was passed on. */
    origin?: string;
    /** Its signature by the device it was made on (0807: roomEditText). */
    sig?: Uint8Array;
    /** A sync's changes passed on (0807): taken as a sync from the device passing them on. */
    sync?: true;
  }
  | { type: 'room'; op: 'awareness'; key: string; update: Bytes }
  /** Left its session, having committed what it was to: `base`, for the next to build on (`at`: as in `base`). */
  | { type: 'room'; op: 'close'; key: string; base?: string | null; at?: Bytes }
  /**
   * The session's text is held in `commit` (exactly as it was at `sv`, where said), as `by` says (the device that
   * committed it or brought it in; passed on through the session, `id` telling it apart). `at` (0246): its room's
   * state vector when it held it, so a device builds on it only once its room holds as much.
   */
  | { type: 'room'; op: 'base'; key: string; session: string; commit: string; sv?: Bytes; handover?: boolean; at?: Bytes; by?: string; id?: string }
  | { type: 'room'; op: 'want'; key: string; id: string }
  | { type: 'room'; op: 'state'; key: string; id: string; session?: string | null; state?: Bytes; base?: string | null }
  /** A named version of the session's text, asked of its holder (`to`, through the session; `from`, the device asking). */
  | { type: 'room'; op: 'version'; key: string; id: string; message: string; to?: string; from?: string }
  | { type: 'room'; op: 'versioned'; key: string; id: string; commit: string | null; to?: string; from?: string }
  /**
   * What a device of the session sees of it (0246): passed on through the session. Its own (`leader`: whom it knows
   * to hold the lead) also to devices in other sessions of the file, which meet only a session led; and whether it
   * cannot save the session now (`paused`, 0865: git busy there), so handed the lead last, and its session, if it
   * holds the lead, not the one kept where two meet.
   */
  | { type: 'room'; op: 'view'; key: string; session: string; device: string; seq: number; sees: string[]; holds: boolean; leader?: string | null; paused?: boolean }
  /** The views held, to a device just come into the session. */
  | { type: 'room'; op: 'views'; key: string; session: string; views: { device: string; seq: number; sees: string[]; holds: boolean; paused?: boolean }[] }
  /** The lead handed on, by its holder (`from`) to one it names (`to`), on the commit the room holds (`base`, `at`). */
  /** Signed by `from` (`sig`, roomLeadText), so it is taken as `from`'s however far it is passed on (0613 L15). */
  | { type: 'room'; op: 'lead'; key: string; session: string; id: string; from: string; to: string; base?: string | null; at?: Bytes; sig?: string }
  /** The holder (`over`) found to write nothing, by the one next (`to`), which asks for the lead (0246); signed by `to` (roomPassText). */
  | { type: 'room'; op: 'pass'; key: string; session: string; id: string; over: string; to: string; sig?: string };

/** What a device has said of a room it has open. */
interface Said {
  session: string;
  /** The newest commit it said the session's text is held in. */
  base: string | null;
  /** Whom it said holds the lead of its session (0246): null, none it knows of. */
  leader: string | null;
  /** Holding the lead, it said it cannot save the session now (0865). */
  paused?: boolean;
}

/** This device's view of a room it is in, beyond the host's. */
interface Local {
  /** The session all this is of: started afresh when the room is in another. */
  session: string | null;
  /** Whether the host was last told it may lead it. */
  told: boolean;
  /** The lead handed to this device, or a fork of its own made: it takes the lead over (Host.leadingChanged). */
  granted: boolean;
  /** Whether this device held the lead when last looked at. */
  holding: boolean;
  /** Who holds the lead, as last worked out (or the one it was handed to, on its way). */
  leader: string | null;
  /** The devices with this one, as last worked out (this one among them). */
  with: string[];
  /** What the other devices of the session see of it: device → its view. */
  views: Map<string, View>;
  /** The last view this device said, and its number. */
  said: string;
  seq: number;
  /** The holder handed the lead on to this device, not yet heard holding it. */
  handedTo: string | null;
  /** No holder with this device: waited for (rejoinMs). */
  lost: NodeJS.Timeout | null;
  /** No holder came: the first in order of those together is to go on in a fork of its own, which is waited for. */
  orphan: boolean;
  /** Devices that went on from this session in one of their own (a fork): device → from and to. */
  forks: Map<string, { from: string; to: string }>;
  /** What each device said it committed in the session, exactly as the session was at `sv`. */
  committed: Map<string, { commit: string; sv: Uint8Array }>;
  /** Devices found here to write nothing while they led (0246): last in order, in this session and its forks. */
  passedOver: Set<string>;
  /** Going on without a holder passed over that did not hand the lead on (goOn). */
  goingOn: boolean;
  /**
   * Edits the room holds that no commit of the holder's is proven to hold, since when (stalled after stallMs); and
   * when the holder first said a commit holding them (not yet here, say): stalled only stallMs after that, at most.
   */
  owed: { at: Uint8Array; since: number; claimed: number | null } | null;
  /** How far the holder's commits are proven to go (here, and signed by it), and whose. */
  proven: Uint8Array | null;
  provenBy: string | null;
  /** Commits devices said they made, with how far the session went in them, not yet proven: newest last. */
  claims: { by: string; commit: string; sv: Uint8Array; heard: number }[];
  stall: NodeJS.Timeout | null;
  /** This device passed the holder over and waits for it to hand the lead on (HANDOVER_MS). */
  passing: NodeJS.Timeout | null;
  /** Holding the lead, it is to hand it on (passed over, or it cannot save). */
  yielding: boolean;
  /** Holding the lead: looks in a row it could not save, and the timer that looks. */
  stuck: number;
  /** Holding the lead, it cannot save now, as last looked (0865): said in its view, so another session is kept in a meeting. */
  paused: boolean;
  stuckTimer: NodeJS.Timeout | null;
  /** The document was changed here, by a person who might (1000 R1): looked at if they no longer may (yieldText). */
  wrote: boolean;
  /** The others asked what they hold of it (yieldText). */
  yieldingText: boolean;
  /** When that is looked at again, where it was not settled (yieldText). */
  again: NodeJS.Timeout | null;
}

/** How long a device waits for another's answer (a session's state, a named version). */
const ASK_MS = 5000;
/** How often devices of a session giving way to another look again whether they may move. */
const MEET_MS = 250;
/** How long one that passed a holder over waits for it to hand the lead on, before going on without it (0246). */
const HANDOVER_MS = 10_000;
/** How long an edit is given to go from one device to another, before it is asked whether it was taken (yieldText). */
const TAKEN_MS = 1000;
/** How long until that is asked again, where no one answered or the room could not go on from theirs yet (yieldText). */
const TAKEN_AGAIN_MS = 2000;
/** What a room's people are told where what they wrote was not taken, as they might no longer change the file (yieldText). */
const NOT_TAKEN = 'You may no longer change this file. What you wrote since is in its history, as not kept.';
/** The least time a holder is given to commit before it is passed over (HostTimings.stallMs): a busy computer is slow, not stalled. */
const STALL_LEAST_MS = 60_000;
/** How many commits said, not yet proven, a room keeps. */
const CLAIMS_MOST = 8;
/** How many ids of messages passed on through sessions are remembered, so each is passed on once. */
const SEEN_MOST = 2048;
/** How many edits passed on are remembered (by their signatures), so each is passed on once (0807). */
const EDITS_SEEN_MOST = 4096;

/**
 * The most rooms one device is counted as having open (0136): a room is a document open in someone's app there, so
 * far more than anyone has; past it, the rest it says it opens are not kept (a device let in could name rooms without
 * end, each kept here for as long as it stayed connected).
 */
export const ROOMS_MOST = 1024;
/** The room protocol a device speaks (its hello; none said: 1). */
const roomsOf = (l: PeerLink): number => (typeof l.hello?.rooms === 'number' ? l.hello.rooms : 1);

/** The document a room is of, from its key (Host.roomKey: branch, path and type version, apart by NULs); null if it is not one. */
export function pathOf(key: string): string | null {
  const parts = key.split('\0');
  return parts.length === 3 && parts[1] ? parts[1] : null;
}

/** A message's bytes, however they came; empty if they are not bytes at all. */
export function bytesOf(v: unknown): Uint8Array {
  return v instanceof Uint8Array ? v : new Uint8Array();
}

const EMPTY = new Uint8Array();

/** What a device said its room's state vector was as it held a commit (0246): null if it said none (one of an earlier version), as before. */
const atOf = (v: unknown): Uint8Array | null => (v instanceof Uint8Array && v.length ? v : null);

/** What a lead handed on is signed as (roomLeadText): its base and how far the room held it, as the message says them. */
const leadText = (session: string, id: string, from: string, to: string, base: string | null, at: Uint8Array | null): Buffer =>
  Buffer.from(roomLeadText(session, id, from, to, base ?? '', base && at ? Buffer.from(at).toString('hex') : ''));

/**
 * Whether a lead or a pass is the word of the device it names as its sender (0613 L15): heard from that device itself,
 * or signed by it. Neither is otherwise taken: any writer in the session could say another device handed it the lead.
 */
function saidBy(link: PeerLink, device: string, sig: unknown, text: () => Buffer): boolean {
  if (device === link.key) return true;
  if (typeof sig !== 'string') return false;
  try {
    return verifyHex(device, text(), sig);
  } catch {
    return false;
  }
}

/** What a device signs of an edit it made (0807, roomEditText): the workspace, the session, the room's key and the edit, hashed. */
const editText = (workspace: string, session: string, key: string, update: Uint8Array): Buffer =>
  Buffer.from(roomEditText(workspace, session, hashing('sha256').update(key).digest('hex'), hashing('sha256').update(update).digest('hex')));

/** What the relay is told an edit came through (applyPeerUpdate's `peer`): the device passing it on, and the one it was made on. */
const through = (link: string, origin: string) => (origin === link ? link : `${link}>${origin}`);

/** An awareness update (y-protocols): each client's id, clock and state (JSON; null, gone). */
interface AwarenessEntry { id: number; clock: number; state: string }

/** An awareness update read (y-protocols' encoding, lib0's: variable-length numbers and strings); null if it is not one (or its states are not UTF-8). */
export function readAwareness(bytes: Uint8Array): AwarenessEntry[] | null {
  const d = decoding.createDecoder(bytes);
  try {
    const out: AwarenessEntry[] = [];
    for (let count = decoding.readVarUint(d); count > 0; count--) out.push({ id: decoding.readVarUint(d), clock: decoding.readVarUint(d), state: decoding.readVarString(d) });
    return out;
  } catch {
    return null;
  }
}

/** An awareness update made of entries (readAwareness, back). */
export function writeAwareness(entries: AwarenessEntry[]): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, entries.length);
  for (const { id, clock, state } of entries) {
    encoding.writeVarUint(e, id);
    encoding.writeVarUint(e, clock);
    encoding.writeVarString(e, state);
  }
  return encoding.toUint8Array(e);
}

/**
 * What the host asks of live editing across devices (Host.peerRooms), beside what the peer layer does (PeerRooms): each
 * said as it happens to a room here, the rest answered. Rooms is what its host makes.
 */
export interface RoomsAcross extends PeerRooms {
  /** Whether this device may lead a room's session now; a room in no session is its own. */
  mayLead(name: string): boolean;
  /** Another device's session of a file joined, if there is one: its state, from a device in it. */
  join(key: string): Promise<{ session: string; state: Uint8Array; base: string | null } | null>;
  /** A room's document opened here, its session started, joined or moved to. */
  opened(name: string): void;
  /** A room's session left, its last commit `base` where this device led it; `at`, the room's state vector as it left. Whether its lead was handed on to another device. */
  left(key: string, base: string | null, at?: Uint8Array | null): boolean;
  /** A room's text committed here, or a commit brought into it. */
  committed(name: string): void;
  /** The lead of a session taken over here, or handed on by this device, which stays in it. */
  tookLead(name: string): void;
  handedOver(name: string): void;
  /** A named version made by the device leading a room: its commit, or null. */
  askVersion(name: string, message: string): Promise<string | null>;
  /** Whether all a room here reads is another device's to write: the one leading its session says it holds it (1125). */
  heldByLeader(name: string): Promise<boolean>;
  /** A room's file is for other readers now than those of the space it `was` in (null: the workspace's own) (1000 A17). */
  readersChanged(name: string, was: string | null): void;
  /** Where other devices' spaces are, or this one's, moved (1000 A17). */
  spacesMoved(): void;
  /** Git here busy, or done (0865). */
  gitPausedChanged(paused: boolean): void;
}

export class Rooms implements RoomsAcross {
  /** What each device has open: device key → room key → what it said. */
  private readonly remote = new Map<string, Map<string, Said>>();
  /** This device's view of the rooms it is in, by room key. */
  private readonly local = new Map<string, Local>();
  private readonly stops: (() => void)[] = [];
  /** Another device opened a document here not open there before (for run outputs under way: outputs.ts). */
  onOpened: ((link: PeerLink, path: string) => void) | null = null;
  /** Whose clients' awareness each device brought, room by room: room name → client id → device. */
  private readonly clients = new Map<string, Map<number, string>>();
  /** Who each device is, as the records say (its person), to credit with its edits (credit). */
  private readonly people = new Map<string, PresenceUser>();
  /** Questions asked of other devices (a session's state, a named version), by id. */
  private readonly asked = new Map<string, { device: string; answer: (m: RoomMessage | null) => void }>();
  /** Rooms whose session gives way to another: looked at again until it has (meet). */
  private readonly meetings = new Map<string, NodeJS.Timeout>();
  /** A room's sessions met one at a time, again if asked meanwhile (1000 R9). */
  private readonly meeting = new PerDevice<string>({
    stopped: () => this.closed,
    failed: (_key, e) => this.log(`could not meet another session: ${e.message}`),
  });
  /** When a room giving way was last written and committed for it (meetOnce). */
  private readonly settled = new Map<string, number>();
  /** Ids of messages passed on through sessions, oldest first: each is passed on once. */
  private readonly seen = new Set<string>();
  /** The signatures of edits taken or made here, oldest first: each is passed on once (0807). */
  private readonly editsSeen = new Set<string>();
  /** Why this device's edits could not be signed, said once (0807). */
  private unsigned = false;
  private closed = false;
  /** Git here in the middle of an operation, or without a branch (0865): said in this device's views. */
  private gitPaused = false;
  /** The policy the rooms were last looked at by (rulesMoved). */
  private rules: string | null = null;

  constructor(private readonly host: RoomsHost, private readonly node: PeerNode) {
    const relay = host.sessionRelay;
    this.stops.push(relay.onUpdate((name, update, source) => {
      const room = host.roomView(name);
      if (!room?.session) return;
      // Something more the holder is to commit (0246).
      this.owes(room.key);
      // An edit from another device: passed on as it came, signed by the device it was made on (handle, `update`).
      if (source.from === 'peer' && !source.sync) return;
      // A sync's changes (taken as it came: takes): passed on as a sync's, from this device, where they change the room.
      if (source.from === 'peer') {
        const via = source.peer.split('>')[0];
        for (const link of this.peersIn(room)) if (link.key !== via) this.send(link, { type: 'room', op: 'update', key: room.key, update, sync: true });
        return;
      }
      const mine = this.local.get(room.key);
      if (mine?.session === room.session && !mine.wrote) mine.wrote = this.may(this.node.myKey, room.path);
      // Made here: signed, so that every device it reaches through others takes it as this one's (0807).
      const by = source.from === 'host' ? null : source.user;
      const signed = this.signEdit(room.session, room.key, update);
      if (signed) this.editSeen(signed.sig.toString('hex'));
      for (const link of this.peersIn(room)) this.send(link, { type: 'room', op: 'update', key: room.key, update, by, ...signed });
    }));
    this.stops.push(relay.onAwareness((name, update, peer) => {
      const room = host.roomView(name);
      if (!room?.session) return;
      for (const link of this.peersIn(room)) if (link.key !== peer) this.send(link, { type: 'room', op: 'awareness', key: room.key, update });
    }));
  }

  private send(link: PeerLink, m: RoomMessage): void {
    link.sendRoom(m);
  }

  /** Whether a message passed on through sessions is new here: remembered (the last SEEN_MOST), so it is passed on once. */
  private firstSeen(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    if (this.seen.size > SEEN_MOST) this.seen.delete(this.seen.values().next().value!);
    return true;
  }

  /** Whether an edit (by its signature) is new here: remembered (the last EDITS_SEEN_MOST), so it is taken and passed on once. */
  private editSeen(sig: string): boolean {
    if (this.editsSeen.has(sig)) return false;
    this.editsSeen.add(sig);
    if (this.editsSeen.size > EDITS_SEEN_MOST) this.editsSeen.delete(this.editsSeen.values().next().value!);
    return true;
  }

  /**
   * An edit made here, signed by this device (0807), so that a device it reaches through others takes it as its. None
   * where the signer will not: sent unsigned, it is taken only by the devices linked to this one, and passed on by them
   * as a sync's changes.
   */
  private signEdit(session: string, key: string, update: Uint8Array): { sig: Buffer } | null {
    try {
      return { sig: Buffer.from(sign(editText(this.node.ws.id, session, key, update), this.node.key, 'device'), 'hex') };
    } catch (e) {
      if (!this.unsigned) this.log(`this device's edits in rooms could not be signed: ${(e as Error).message}`);
      this.unsigned = true;
      return null;
    }
  }

  /** Whether an edit is signed by the device it says it was made on (0807), in this session of this room. */
  private signedBy(device: string, session: string, key: string, update: Uint8Array, sig: unknown): boolean {
    return sig instanceof Uint8Array && verifyBy(device, editText(this.node.ws.id, session, key, update), sig);
  }

  /**
   * Whether a change to a room is taken from a device (`origin`: the device an
   * edit was made on; null for a sync, which holds anyone's): its document only
   * from those whose people may change it (0066). A person's feature maps
   * (0082): in an edit, only as its maker's own; a sync, whole, from someone who
   * may change the document (what it holds of anyone's maps is shown, never
   * written as theirs: each host writes into its person's file only what they
   * did, features.ts), and from anyone else only if it holds nothing but their
   * own maps. Where no feature keeps state in rooms here, as before.
   */
  private takes(room: RoomView, update: Uint8Array, link: string, origin: string | null): boolean {
    const docOk = this.may(link, room.path) && (origin === null || this.may(origin, room.path));
    if (!this.host.features.keepsRoomState()) return docOk;
    if (origin === null && docOk) return true;
    const w = this.host.sessionRelay.whatChanged(room.name, update);
    if (!w) return docOk;
    if ((w.doc || w.other) && !docOk) return false;
    const maker = this.node.personOfDevice(origin ?? link);
    for (const p of w.people) if (maker !== p) return false;
    return true;
  }

  /** Whether a device's person may read a document: one in a space, only its audience (0066); nothing of it is said to anyone else. */
  private reads(link: PeerLink, path: string): boolean {
    if (!this.node.mayReadSpace(link.key, this.host.spaceOf(path))) return false;
    // A file just moved into its space (1000 A17): only a device that has the move, as it said. To one that has not, the
    // file is everyone's: it would pass what is written here on to those the file was taken from, and commit it for them.
    const moved = this.host.movedInto?.(path);
    return !moved || !!this.hasMove.get(link)?.has(moved.commit);
  }

  /** The moves into spaces each device is known to have, by the commit that made them (reads). */
  private readonly hasMove = new WeakMap<PeerLink, Set<string>>();

  /** Which devices have the moves of files into spaces now: each that came to have one told the rooms of its files open here. */
  spacesMoved(): void {
    const all = this.closed ? [] : this.host.movedLately?.() ?? [];
    for (const moved of new Map(all.map((m) => [m.commit, m])).values()) {
      for (const link of this.node.links.values()) {
        const tip = link.spaces?.[`${moved.space}/${moved.branch}`];
        if (!tip || this.hasMove.get(link)?.has(moved.commit)) continue;
        void (async () => {
          // One it says that is not here yet (its own later work): looked at again once it is.
          if (tip !== moved.commit && !(await this.host.git.isAncestor(moved.commit, tip))) return;
          const has = this.hasMove.get(link) ?? new Set<string>();
          if (has.has(moved.commit)) return;
          this.hasMove.set(link, has.add(moved.commit));
          for (const room of this.closed ? [] : this.host.liveRooms()) {
            if (this.host.movedInto?.(room.path)?.commit !== moved.commit || !this.linksFor(room.path).includes(link)) continue;
            this.send(link, this.openMessage(room));
            this.review(room.key);
          }
        })().catch((e: Error) => this.log(`could not look whether ${link.remote} has a file's move into its space: ${e.message}`));
      }
    }
  }

  /**
   * A room's file is for other readers now (1000 A17: moved into a space, or out of one): each device that may not have it
   * live any more is told the room is closed here, and is out of its session, so that its people go on without this one's;
   * and who leads is worked out again among those left. Nothing is said to a device that could not read it before.
   */
  readersChanged(name: string, was: string | null): void {
    const room = this.host.roomView(name);
    if (!room?.session) return;
    const l = this.localOf(room.key);
    for (const link of this.linksFor(null)) {
      if (this.reads(link, room.path) || !this.node.mayReadSpace(link.key, was)) continue;
      this.send(link, { type: 'room', op: 'close', key: room.key, base: null });
      this.remote.get(link.key)?.delete(room.key);
      this.host.sessionRelay.removePeerAwareness(link.key, room.name);
      this.forgetClients(link.key, room.name);
      const v = l.views.get(link.key);
      if (v) l.views.set(link.key, { ...v, sees: [], holds: false });
    }
    this.review(room.key);
    this.spacesMoved();
  }

  /**
   * Who may change what may have changed (1000 R1). Devices hear of it one after another, so meanwhile one took edits
   * another did not, and their rooms hold different texts. Each, as it hears, says again how far its rooms are, and is
   * told how far the others' are: what it did not take and may now comes to it, and what it took goes to those that did
   * not (`open`, `sync`). What was written here by a person who may change the file no longer, and no one took: yieldText.
   */
  rulesMoved(): void {
    const now = this.node.policyVersion;
    if (this.closed || now === this.rules) return;
    this.rules = now;
    for (const room of this.host.liveRooms()) {
      for (const link of this.peersIn(room)) this.send(link, this.openMessage(room));
      this.review(room.key);
      this.yieldSoon(room.key);
    }
  }

  private yieldSoon(key: string): void {
    void this.yieldText(key).catch((e: Error) => this.log(`could not look whether what was written here was taken: ${e.message}`));
  }

  /**
   * What was written here in a file this device's person may no longer change (1000 R1): the others, who knew so before
   * this device did, may not have taken it, and never will. Were it left, this room would show a text no one else sees.
   * Asked of each device with this one that may change the file: where they hold it all between them, it is in the text
   * and nothing is done; else the room goes on from theirs, what it read kept
   * among the file's changes not kept (switchRoom), and its people are told (`reseeded`, `why`). A room this
   * device leads is not looked at here: the others go on without it in a session of their own (goOn), to which it moves
   * (meetOnce), and what it committed is refused where it comes, and said (Host.notKept). Where none answers (a busy
   * device, slower than ASK_MS), or the room cannot be moved yet, it is looked at again: nothing else may come to say so.
   */
  private async yieldText(key: string): Promise<void> {
    const room = this.host.liveRoom(key);
    const l = this.local.get(key);
    if (!room?.session || !l?.wrote || l.yieldingText || l.session !== room.session || room.leading || this.may(this.node.myKey, room.path)) return;
    // None with this one: looked at again once one is (`sync`).
    if (!this.peersIn(room).some((p) => this.may(p.key, room.path))) return;
    const held = this.host.sessionRelay.state(room.name);
    if (!held) return;
    l.yieldingText = true;
    let settled = false;
    try {
      await new Promise((r) => setTimeout(r, TAKEN_MS));
      const still = () => !this.closed && this.local.get(key) === l && l.session === this.host.liveRoom(key)?.session && !this.may(this.node.myKey, room.path);
      if (!still()) return;
      const theirs: { by: string; state: Uint8Array; base: string | null }[] = [];
      await Promise.all(this.peersIn(room).filter((p) => this.may(p.key, room.path)).map(async (p) => {
        const m = await this.ask(p, { type: 'room', op: 'want', key, id: '' });
        if (m?.op === 'state' && m.session === room.session && m.state) theirs.push({ by: p.key, state: bytesOf(m.state), base: m.base ?? null });
      }));
      if (!theirs.length || !still()) return;
      if (!documentBeyond(held, theirs.map((t) => t.state))) {
        l.wrote = false;
        settled = true;
        return;
      }
      const from = theirs.find((t) => t.by === l.leader) ?? theirs[0]!;
      if (await this.host.switchRoom(room.name, room.session, from.state, from.base, still, NOT_TAKEN)) {
        this.log(`${room.path}: what was written here was not taken, as it may no longer be changed here: shown as the others have it`);
        l.wrote = false;
        settled = true;
        this.left(key, null);
      }
    } finally {
      l.yieldingText = false;
      // Looked at from the start again, so nothing is asked where the room has gone, or is another session's, by then.
      if (!settled && !this.closed && this.local.get(key) === l) {
        if (l.again) clearTimeout(l.again);
        l.again = setTimeout(() => {
          l.again = null;
          this.yieldSoon(key);
        }, TAKEN_AGAIN_MS);
        l.again.unref?.();
      }
    }
  }

  /**
   * Connected devices of this workspace that may read a document: none out of it, its link being let go of (0072), and
   * none while this device reads itself as out and listens (node.ts, listeningOut); and only those of this room protocol, unless `any` (what an older device has open is still counted: devicesWith).
   */
  private linksFor(path: string | null, any = false): PeerLink[] {
    return [...this.node.links.values()].filter((l) => l.accepted && !l.closed && !this.node.isOut(l.key) && !this.node.listeningOut() && l.hello?.workspace === this.node.ws.id && (any || roomsOf(l) >= ROOM_PROTOCOL) && (path === null || this.reads(l, path)));
  }

  private said(device: string, key: string): Said | undefined {
    return this.remote.get(device)?.get(key);
  }

  /** Connected devices in a room's session. */
  private peersIn(room: RoomView): PeerLink[] {
    return this.linksFor(room.path).filter((l) => room.session !== null && this.said(l.key, room.key)?.session === room.session);
  }

  /** Connected devices in a session of a room (by its key), named. */
  private peersInSession(key: string, session: string): PeerLink[] {
    return this.linksFor(pathOf(key)).filter((l) => this.said(l.key, key)?.session === session);
  }

  /** Whether a device's person may change a file, in the space it is in: as the gate would judge a commit of it (1000 R1). */
  private may(device: string, path: string): boolean {
    return this.node.mayWrite(device, path, this.host.spaceOf(path));
  }

  /** Whether a device may change a room's document (0066). */
  private writes(room: { path: string }): (device: string) => boolean {
    return (d) => this.may(d, room.path);
  }

  /** The devices with this one in a room's session (0246): those a path of links between devices that may change it reaches. */
  private withOf(room: RoomView, l: Local): Set<string> {
    return together(this.node.myKey, this.peersIn(room).map((p) => p.key), l.views, this.writes(room));
  }

  /**
   * Whether this device may lead a room's session now: it holds the lead, or it
   * was handed to it (or it forked) and it is to take it over. A room in no session: its own.
   */
  mayLead(name: string): boolean {
    const room = this.host.roomView(name);
    if (!room?.session) return true;
    const l = this.local.get(room.key);
    if (l?.yielding) return false;
    return room.leading || (!!l?.granted && l.session === room.session);
  }

  /**
   * How long a room may owe the holder's commits before the holder is found to write nothing (0246): a commit comes at
   * most maxCommitMs after an edit, idleCommitMs after the last; so that and twice idleCommitMs, never under a minute.
   */
  private get stallMs(): number {
    const t = this.host.timings;
    return t.stallMs ?? Math.max(STALL_LEAST_MS, t.maxCommitMs + 2 * t.idleCommitMs);
  }

  private fresh(session: string | null): Local {
    return { session, told: false, granted: false, holding: false, leader: null, with: [], views: new Map(), said: '', seq: 0, handedTo: null, lost: null, orphan: false, forks: new Map(), committed: new Map(), passedOver: new Set(), goingOn: false, owed: null, proven: null, provenBy: null, claims: [], stall: null, passing: null, yielding: false, stuck: 0, paused: false, stuckTimer: null, wrote: false, yieldingText: false, again: null };
  }

  private stopTimers(l: Local): void {
    for (const t of [l.lost, l.stall, l.passing, l.again]) if (t) clearTimeout(t);
    if (l.stuckTimer) clearInterval(l.stuckTimer);
    l.lost = l.stall = l.passing = l.again = l.stuckTimer = null;
  }

  private localOf(key: string): Local {
    let l = this.local.get(key);
    if (!l) {
      l = this.fresh(this.host.liveRoom(key)?.session ?? null);
      this.local.set(key, l);
    }
    return l;
  }

  /** The room is in another session now: nothing known of the one before counts (but whether the host was told it may lead). */
  private renew(key: string, session: string | null): Local {
    const was = this.local.get(key);
    if (was) this.stopTimers(was);
    const l = this.fresh(session);
    l.told = was?.told ?? false;
    l.seq = was?.seq ?? 0;
    // Remembered in the session's forks, and wherever the room goes while it is here.
    if (was) l.passedOver = was.passedOver;
    this.local.set(key, l);
    return l;
  }

  private forget(key: string): void {
    const l = this.local.get(key);
    if (l) this.stopTimers(l);
    this.local.delete(key);
    this.stopMeeting(key);
  }

  /**
   * Work out again who holds the lead of a room's session (0246), say what this
   * device sees if that changed, wait for a holder gone, tell the host when
   * whether it may lead changes; and whether to meet another session.
   */
  private review(key: string): void {
    // Nor before the node knows its own key (1000 A12: the host has its rooms as the node starts): no device is
    // connected until it does, and each that connects is told the rooms open then (connected).
    if (this.closed || !this.node.key) return;
    // Not open here any more: kept until it is left (left), which says who is next.
    const room = this.host.liveRoom(key);
    if (!room?.session) return;
    let l = this.localOf(key);
    if (l.session !== room.session) l = this.renew(key, room.session);
    const w = this.withOf(room, l);
    l.with = [...w];
    if (room.leading) {
      l.granted = false;
      l.handedTo = null;
    } else l.yielding = false;
    l.holding = room.leading;
    this.watchSaving(room, l);
    const holder = holderAmong(this.node.myKey, room.leading, w, l.views);
    const coming = l.handedTo !== null && w.has(l.handedTo) ? l.handedTo : null;
    if (holder && l.handedTo === holder) l.handedTo = null;
    l.leader = holder ?? coming ?? (l.granted ? this.node.myKey : null);
    if (l.leader && !l.passedOver.has(l.leader)) l.goingOn = false;
    this.sayView(room, l);
    // Without a holder: none with it, or one passed over that did not hand the lead on.
    const without = l.orphan || (l.goingOn && !!l.leader && l.passedOver.has(l.leader) && !room.leading);
    if (l.leader && !without) {
      if (l.lost) clearTimeout(l.lost);
      l.lost = null;
      l.orphan = false;
    } else if (without) {
      // Gone on without it: those with this one, or the forks made, may have changed who goes on (goOn).
      this.goOn(key);
      return;
    } else if (!l.lost) {
      l.lost = setTimeout(() => this.rejoinTimedOut(key), this.host.timings.rejoinMs);
    }
    const may = this.mayLead(room.name);
    if (may !== l.told) {
      l.told = may;
      this.host.leadingChanged(room.name, may);
    }
    this.owes(key);
    void this.meet(key);
  }

  /**
   * Whether the room owes the holder's commits (0246): it holds edits that no commit of the holder's, proven, holds.
   * Owed for stallMs (looked at again then, stallCheck), the holder is found to write nothing.
   */
  private owes(key: string): void {
    const room = this.host.liveRoom(key);
    const l = this.local.get(key);
    if (!room?.session || !l || l.session !== room.session) return;
    const holder = l.leader;
    const clear = () => {
      l.owed = null;
      if (l.stall) clearTimeout(l.stall);
      l.stall = null;
    };
    // (Not while going on without it, or waiting for it to hand on: it is passed over already. One passed over before, in
    // a session this device came to since, is watched as any.)
    // Nor on a device that may not change the document: its own edits, refused, are in its room and never committed.
    if (room.leading || !holder || holder === this.node.myKey || l.granted || l.goingOn || l.passing || !this.may(this.node.myKey, room.path)) return clear();
    if (l.provenBy !== holder) {
      l.proven = null;
      l.provenBy = holder;
      clear();
    }
    const now = this.host.sessionRelay.stateVector(room.name);
    if (!now) return;
    if (l.proven && covers(l.proven, now)) return clear();
    // Owed from now; or, a commit since covering what was owed, from now again.
    if (!l.owed || (l.proven && covers(l.proven, l.owed.at))) l.owed = { at: now, since: Date.now(), claimed: null };
    if (!l.stall) l.stall = setTimeout(() => void this.stallCheck(key).catch((e: Error) => this.log(`could not look whether a room's holder writes: ${e.message}`)), Math.max(0, l.owed.since + this.stallMs - Date.now()));
  }

  /** Owed for stallMs, as far as was known: the holder's commits said since proven if they can be, and the holder passed over if it still owes. */
  private async stallCheck(key: string): Promise<void> {
    const l = this.local.get(key);
    if (!l) return;
    l.stall = null;
    await this.prove(key);
    if (this.local.get(key) !== l) return;
    this.owes(key);
    const owed = l.owed;
    if (!owed || !l.leader || Date.now() - owed.since < this.stallMs) return;
    // Said committed and not yet here (on its way by git): given stallMs from when it was first said, once.
    const said = l.claims.find((c) => c.by === l.leader && covers(c.sv, owed.at));
    if (said && owed.claimed === null) owed.claimed = said.heard;
    if (owed.claimed !== null && Date.now() - owed.claimed < this.stallMs) {
      if (l.stall) clearTimeout(l.stall);
      l.stall = setTimeout(() => void this.stallCheck(key).catch(() => undefined), owed.claimed + this.stallMs - Date.now());
      return;
    }
    this.stalled(key);
  }

  /**
   * The newest commit the holder said holds the session as it was that is here and signed with its key, or holds
   * the room's text as it is here, the room being as it was then (nothing written since: a commit of no change of
   * text, made by someone else) (0246): how far it went, proven.
   */
  private async prove(key: string): Promise<void> {
    const l = this.local.get(key);
    const holder = l?.leader;
    const room = this.host.liveRoom(key);
    if (!l || !room || !holder || !l.claims.some((c) => c.by === holder)) return;
    const signer = await this.node.identity.signingKeyOf(holder).catch(() => null);
    const repo = this.host.git;
    for (let i = l.claims.length - 1; i >= 0; i--) {
      const c = l.claims[i]!;
      if (c.by !== holder || !(await repo.has(c.commit).catch(() => false))) continue;
      const signed = !!signer && (await commitSigner(repo, c.commit).catch(() => null)) === signer;
      const now = this.host.sessionRelay.stateVector(room.name);
      const same = !signed && !!now && covers(c.sv, now) && covers(now, c.sv) && (await this.host.textAt(c.commit, room.path).catch(() => null)) === this.host.roomText(room.name);
      if (!signed && !same) continue;
      if (l.provenBy !== holder) {
        l.provenBy = holder;
        l.owed = null;
      }
      l.proven = c.sv;
      l.claims = l.claims.slice(i + 1);
      return;
    }
  }

  /**
   * The holder found to write nothing here (0246): passed over, here and in the session's forks. The one next in
   * order, if this is it, asks for the lead (`pass`), and goes on without the holder in a fork of its own if it is not
   * handed on in time; the others follow it once it does (goOn).
   */
  private stalled(key: string): void {
    const room = this.host.liveRoom(key);
    const l = this.local.get(key);
    const holder = l?.leader;
    if (!room?.session || !l || !holder || holder === this.node.myKey) return;
    l.passedOver.add(holder);
    l.owed = null;
    this.log(`${room.path}: the device leading it (${holder.slice(0, 8)}) committed nothing of it for ${Math.round(this.stallMs / 1000)} s: passed over`);
    const writes = this.writes(room);
    const next = first(room.session, l.with.filter((d) => d !== holder && writes(d)), this.later(l));
    if (next === this.node.myKey) {
      const id = randomBytes(8).toString('hex');
      this.firstSeen(`pass:${id}`);
      const sig = sign(Buffer.from(roomPassText(room.session, id, holder, this.node.myKey)), this.node.key, 'device');
      for (const link of this.peersIn(room)) this.send(link, { type: 'room', op: 'pass', key, session: room.session, id, over: holder, to: this.node.myKey, sig });
      if (l.passing) clearTimeout(l.passing);
      l.passing = setTimeout(() => {
        l.passing = null;
        if (this.local.get(key) !== l || l.granted) return;
        l.goingOn = true;
        this.review(key);
      }, HANDOVER_MS);
    } else l.goingOn = true;
    this.review(key);
  }

  /** Holding the lead: looked at every idleCommitMs whether it can save; twice in a row not, and another may lead, it hands the lead on (0246). */
  private watchSaving(room: RoomView, l: Local): void {
    if (!room.leading) {
      if (l.stuckTimer) clearInterval(l.stuckTimer);
      l.stuckTimer = null;
      l.stuck = 0;
      l.paused = false;
      return;
    }
    if (l.stuckTimer) return;
    l.stuckTimer = setInterval(() => void this.stuckCheck(room.key).catch((e: Error) => this.log(`could not look whether a room can be saved: ${e.message}`)), this.host.timings.idleCommitMs);
  }

  private async stuckCheck(key: string): Promise<void> {
    const room = this.host.liveRoom(key);
    const l = this.local.get(key);
    if (!room?.session || !l || !room.leading || l.yielding) return;
    const cannot = await this.host.cannotSave(room.name);
    if (this.local.get(key) !== l) return;
    // Said, so that, where this session meets another, the other is kept (meetOnce): alone in it, there is no one to hand on to.
    if (cannot !== l.paused) {
      l.paused = cannot;
      this.sayView(room, l);
      void this.meet(key);
    }
    const writes = this.writes(room);
    if (!l.with.some((d) => d !== this.node.myKey && writes(d))) {
      l.stuck = 0;
      return;
    }
    l.stuck = cannot ? l.stuck + 1 : 0;
    if (l.stuck < 2) return;
    this.log(`${room.path}: it cannot be saved here; handing the lead of its session on`);
    l.yielding = true;
    this.review(key);
  }

  /** What this device sees of a room's session, said to the others there if it changed (0246); none from a device that may not change it. */
  private sayView(room: RoomView, l: Local): void {
    if (!this.may(this.node.myKey, room.path)) return;
    const sees = this.peersIn(room).map((p) => p.key).filter(this.writes(room)).sort().slice(0, VIEW_MOST);
    const paused = this.gitPaused || (room.leading && l.paused);
    const said = JSON.stringify([room.session, sees, room.leading, l.leader, paused]);
    if (said === l.said) return;
    l.said = said;
    l.seq = Math.max(l.seq + 1, Date.now());
    // To every device with the file: those of another session hear whether this one is led (meet).
    for (const link of this.linksFor(room.path)) this.send(link, { type: 'room', op: 'view', key: room.key, session: room.session!, device: this.node.myKey, seq: l.seq, sees, holds: room.leading, leader: l.leader, ...(paused ? { paused } : {}) });
  }

  /** This device's view as last said (none yet: null). */
  private ownView(room: RoomView, l: Local): RoomMessage | null {
    if (!l.said) return null;
    const [, sees, holds, leader, paused] = JSON.parse(l.said) as [string, string[], boolean, string | null, boolean];
    return { type: 'room', op: 'view', key: room.key, session: room.session!, device: this.node.myKey, seq: l.seq, sees, holds, leader, ...(paused ? { paused } : {}) };
  }

  /** This device's view, and every view held, as one message (to a device just come into the session). */
  private viewsMessage(room: RoomView, l: Local): RoomMessage {
    const views = [...l.views].map(([device, v]) => ({ device, ...v }));
    if (l.said) {
      const [, sees, holds, , paused] = JSON.parse(l.said) as [string, string[], boolean, string | null, boolean];
      views.push({ device: this.node.myKey, seq: l.seq, sees, holds, ...(paused ? { paused } : {}) });
    }
    return { type: 'room', op: 'views', key: room.key, session: room.session!, views };
  }

  /**
   * A view of another device of the session, newer than the one held: kept, and passed on to the others there. Whether it
   * was. Only from the device it is of, or passed on by one that may change the document (0975): a view says who holds the
   * session's lead (review, holderAmong) and whom each device sees (together), and is not signed, so a device that only
   * reads could otherwise say a writer holds it, or that the one that holds it does not. The devices a session holds
   * together are linked through writers alone (withOf), so a view that came only through a reader names none of them.
   */
  private takeView(room: RoomView, l: Local, from: PeerLink, device: string, v: View): boolean {
    if (device === this.node.myKey || !this.may(device, room.path)) return false;
    if (from.key !== device && !this.may(from.key, room.path)) return false;
    const had = l.views.get(device);
    if ((had && had.seq >= v.seq) || (!had && l.views.size >= VIEW_MOST)) return false;
    l.views.set(device, v);
    for (const link of this.peersIn(room)) {
      if (link !== from && link.key !== device) this.send(link, { type: 'room', op: 'view', key: room.key, session: room.session!, device, ...v });
    }
    return true;
  }

  /** No holder came back in time (rejoinMs): this side goes on without it (goOn). */
  private rejoinTimedOut(key: string): void {
    const l = this.local.get(key);
    const room = this.host.liveRoom(key);
    if (!l?.lost || !room?.session) return;
    l.lost = null;
    // Gone on without (goOn), unless a holder is with it now (review takes that back).
    l.orphan = true;
    this.review(key);
  }

  /**
   * No holder with this device: of those with it, and those that went on from
   * the session in one of their own, the first in the session's order that may
   * change it goes on. This device, if that is it: in a session of its own (a
   * fork), which it tells the others, and takes the lead of; else the session
   * that one went on in, or (it has not yet) wait for it.
   */
  private goOn(key: string): void {
    const room = this.host.liveRoom(key);
    const l = this.local.get(key);
    if (!room?.session || !l || !(l.orphan || l.goingOn)) return;
    const writes = this.writes(room);
    const candidates = new Map<string, string | null>([...this.withOf(room, l)].filter(writes).map((k) => [k, null]));
    for (const [by, f] of l.forks) {
      // Only one still in the session it went on in (not one come back since, as two sessions meeting).
      if (f.from === room.session && writes(by) && this.said(by, key)?.session === f.to) candidates.set(by, f.to);
    }
    const next = first(room.session, candidates.keys(), this.later(l));
    if (!next) return;
    const to = candidates.get(next);
    const was = room.session;
    if (next === this.node.myKey) {
      const fork = randomBytes(8).toString('hex');
      this.follow(room, fork, was);
      this.localOf(key).granted = true;
      this.log(`${room.path}: going on in a session of this device's own`);
    } else if (to) {
      this.follow(room, to, was);
      this.log(`${room.path}: going on in the session of the device that went on from the one before`);
    } else return;
    this.review(key);
  }

  /** Go on in another session with the same document (a fork, made here or by another): told to every device, with the one before (`was`). */
  private follow(room: RoomView, session: string, was: string): void {
    this.host.setSession(room.name, session);
    const wrote = this.local.get(room.key)?.wrote ?? false;
    // The same document, what was written in it here too.
    this.renew(room.key, session).wrote = wrote;
    const now = this.host.roomView(room.name)!;
    for (const link of this.linksFor(now.path)) this.send(link, this.openMessage(now, was));
  }

  private openMessage(room: RoomView, was?: string): RoomMessage {
    const relay = this.host.sessionRelay;
    return { type: 'room', op: 'open', key: room.key, session: room.session!, sv: relay.stateVector(room.name) ?? EMPTY, base: room.base, people: this.host.roomContributors(room.name), leader: this.leaderOf(room), ...(was ? { was } : {}) };
  }

  /** Whom this device knows to hold the lead of a room's session (itself, if it does), as it tells devices (open, sync). */
  private leaderOf(room: RoomView): string | null {
    if (room.leading) return this.node.myKey;
    const l = this.local.get(room.key);
    return l?.session === room.session ? l.leader : null;
  }

  /** The connected devices of this workspace with a document open, on any branch (of any room protocol). */
  devicesWith(path: string): PeerLink[] {
    return this.linksFor(path, true).filter((l) => [...(this.remote.get(l.key)?.keys() ?? [])].some((key) => pathOf(key) === path));
  }

  /** A device connected: tell it which sessions this one is in. */
  connected(link: PeerLink): void {
    if (link.hello?.workspace !== this.node.ws.id) return;
    void this.know(link.key, link.remote);
    if (roomsOf(link) < ROOM_PROTOCOL) return;
    for (const room of this.host.liveRooms()) if (this.reads(link, room.path)) this.send(link, this.openMessage(room));
  }

  /** Who a device is, as the records say (its person), for credit. */
  private async know(device: string, remote: string | null): Promise<PresenceUser> {
    const person = await this.node.identity.personOf(device).catch(() => null);
    const user = { name: person?.name || remote || 'someone on another device', email: '', color: '' };
    this.people.set(device, user);
    return user;
  }

  /**
   * Whom to credit with edits made on a device: its person, as the records say;
   * not as the message says, which any device could make say anyone. The colour
   * a message says, which credits no one, is kept.
   */
  private credit(device: string, said?: PresenceUser | null): PresenceUser {
    const known = this.people.get(device);
    if (!known) void this.know(device, this.node.links.get(device)?.remote ?? null);
    const user = known ?? { name: this.node.links.get(device)?.remote ?? 'someone on another device', email: '', color: '' };
    return { ...user, color: typeof said?.color === 'string' ? said.color.slice(0, 32) : '' };
  }

  /**
   * Of an awareness update from a device, the entries it may set: for clients
   * it brought, or new ones; never for this device's own clients, or another
   * device's. Null if none.
   */
  private ownAwareness(link: PeerLink, name: string, update: Uint8Array): Uint8Array | null {
    const entries = readAwareness(update);
    if (!entries) return null;
    const owners = this.clients.get(name) ?? new Map<number, string>();
    this.clients.set(name, owners);
    const present = new Set((readAwareness(this.host.sessionRelay.awarenessState(name) ?? EMPTY) ?? []).map((e) => e.id));
    const mine = entries.filter((e) => {
      const owner = owners.get(e.id);
      return owner === link.key || (owner === undefined && !present.has(e.id));
    });
    for (const e of mine) {
      if (e.state === 'null') owners.delete(e.id);
      else owners.set(e.id, link.key);
    }
    return mine.length ? writeAwareness(mine) : null;
  }

  /** A device's clients are gone from a room (or every room): no longer its. */
  private forgetClients(device: string, name?: string): void {
    for (const [room, owners] of this.clients) {
      if (name !== undefined && room !== name) continue;
      for (const [id, owner] of owners) if (owner === device) owners.delete(id);
    }
  }

  /**
   * A device went away. Its people leave the rooms. Whether the holder of a
   * session this one is in is still with it is worked out again (review): one
   * gone without a word is waited for (rejoinMs), perhaps only the network.
   */
  disconnected(link: PeerLink): void {
    const had = this.remote.get(link.key);
    this.remote.delete(link.key);
    this.host.sessionRelay.removePeerAwareness(link.key);
    this.forgetClients(link.key);
    this.people.delete(link.key);
    for (const [id, q] of this.asked) {
      if (q.device !== link.key) continue;
      this.asked.delete(id);
      q.answer(null);
    }
    for (const key of had?.keys() ?? []) this.review(key);
  }

  /** A room's document opened here (its session started, joined or moved to): the other devices are told it is in its session. */
  opened(name: string): void {
    const room = this.host.roomView(name);
    if (!room?.session) return;
    const l = this.renew(room.key, room.session);
    l.told = room.leading;
    for (const link of this.linksFor(room.path)) this.send(link, this.openMessage(room));
    this.review(room.key);
  }

  /**
   * This device left a room's session (its last commit `base`, if it led it; `at`, its room's state vector as it
   * left): if it held the lead, it hands it to the first in order of those with it (0246); it says it sees no one;
   * and the others are told. Whether it handed the lead on.
   */
  left(key: string, base: string | null, at: Uint8Array | null = null): boolean {
    const l = this.local.get(key);
    let handed = false;
    if (l?.session) {
      if (l.holding) handed = this.handOn(key, l, base, at);
      if (l.said) {
        l.seq = Math.max(l.seq + 1, Date.now());
        for (const link of this.peersInSession(key, l.session)) this.send(link, { type: 'room', op: 'view', key, session: l.session, device: this.node.myKey, seq: l.seq, sees: [], holds: false });
      }
    }
    this.forget(key);
    // Only to this workspace's devices (0071): a fork's are not told what is open here.
    for (const link of this.linksFor(pathOf(key))) this.send(link, { type: 'room', op: 'close', key, base, ...(base && at ? { at } : {}) });
    return handed;
  }

  /** The lead handed by this device to the first in order of the others with it, on `base` (0246): said through the session. Whether there was one. */
  private handOn(key: string, l: Local, base: string | null, at: Uint8Array | null): boolean {
    const path = pathOf(key);
    if (!l.session || path === null) return false;
    const to = first(l.session, l.with.filter((d) => d !== this.node.myKey && this.may(d, path)), this.later(l));
    l.holding = false;
    if (!to) return false;
    l.handedTo = to;
    const id = randomBytes(8).toString('hex');
    this.firstSeen(`lead:${id}`);
    this.log(`${path}: handing the lead of its session on to ${to.slice(0, 8)}`);
    const sig = sign(leadText(l.session, id, this.node.myKey, to, base, at), this.node.key, 'device');
    for (const link of this.peersInSession(key, l.session)) this.send(link, { type: 'room', op: 'lead', key, session: l.session, id, from: this.node.myKey, to, base, ...(base && at ? { at } : {}), sig });
    return true;
  }

  /** The room's text was committed here, or a commit brought into it: the others are told (and pass it on through the session). */
  committed(name: string): void {
    const room = this.host.roomView(name);
    if (!room?.session) return;
    void (async () => {
      const exact = await this.host.committedOf(name);
      const commit = exact?.commit ?? room.base;
      if (!commit) return;
      // How far the session went in it, where this device made it: what it proves it wrote (0246).
      const sv = exact?.sv ?? this.host.committedSvOf(name, commit);
      const now = this.host.roomView(name);
      if (now?.session !== room.session) return;
      // The room holds the commit now (committed from it, or brought into it): what it holds, so the others build on it
      // only once theirs holds as much (0246; the edits that brought it in may be on their way).
      const at = this.host.roomVector(name);
      const id = randomBytes(8).toString('hex');
      this.firstSeen(`base:${id}`);
      const l = this.local.get(room.key);
      if (sv && l?.session === room.session) l.committed.set(this.node.myKey, { commit, sv });
      for (const link of this.linksFor(room.path)) this.send(link, { type: 'room', op: 'base', key: room.key, session: room.session!, commit, by: this.node.myKey, id, ...(sv ? { sv } : {}), ...(at ? { at } : {}) });
      void this.meet(room.key);
    })().catch((e: Error) => this.log(`could not say ${room.path} was committed: ${e.message}`));
  }

  /** This device took the lead of a session over (Host.takeOver): the others are told. */
  tookLead(name: string): void {
    const room = this.host.roomView(name);
    if (room) this.review(room.key);
  }

  /**
   * Git here busy, or done (0865: FollowGit): said in this device's view of each room it is in, so that the lead is
   * handed to it, or taken by it, after every other device; one whose git is busy saves nothing, nor brings anything in.
   */
  gitPausedChanged(paused: boolean): void {
    if (paused === this.gitPaused) return;
    this.gitPaused = paused;
    for (const key of [...this.local.keys()]) this.review(key);
  }

  /** The devices a session's lead goes to after every other (first): those passed over, and those whose git is busy (0865). */
  private later(l: Local): Set<string> {
    const later = new Set(l.passedOver);
    for (const [d, v] of l.views) if (v.paused) later.add(d);
    if (this.gitPaused) later.add(this.node.myKey);
    return later;
  }

  /** This device held a session's lead and handed it on, staying in the session: its last commit, said, and the next named. */
  handedOver(name: string): void {
    const room = this.host.roomView(name);
    if (!room?.session) return;
    this.committed(name);
    const l = this.localOf(room.key);
    if (l.session === room.session) this.handOn(room.key, l, room.base, this.host.roomVector(name));
    this.review(room.key);
  }

  /**
   * Join the session another device has of a file, if any: its state, from a
   * device in it that may change it. Of two sessions (devices meeting), the one
   * that is kept: the one with the lower id. Null if none, or no answer.
   */
  async join(key: string): Promise<{ session: string; state: Uint8Array; base: string | null } | null> {
    // A session led first, so as not to join one going on without its holder.
    const sessions = this.sessionsOf(key, null);
    const led = sessions.filter((s) => s.led && !s.passed);
    let kept: { session: string; links: PeerLink[] } | null = null;
    for (const s of led.length ? led : sessions) if (!kept || s.session < kept.session) kept = s;
    if (!kept) return null;
    const source = kept.links.find((l) => this.may(l.key, pathOf(key) ?? '')) ?? null;
    if (!source) return null;
    const m = await this.ask(source, { type: 'room', op: 'want', key, id: '' });
    if (!m || m.op !== 'state' || typeof m.session !== 'string' || !m.state) return null;
    const state = bytesOf(m.state);
    return state.length ? { session: m.session, state, base: m.base ?? null } : null;
  }

  /**
   * The sessions connected devices say they are in for a room key (but `except`), each with the devices in it, and
   * whether one of them says who leads it; only those with one that may change it.
   */
  private sessionsOf(key: string, except: string | null): { session: string; links: PeerLink[]; led: boolean; passed: boolean; paused: boolean }[] {
    const path = pathOf(key);
    if (path === null) return [];
    const by = new Map<string, PeerLink[]>();
    for (const l of this.linksFor(path)) {
      const s = this.said(l.key, key)?.session;
      if (s && s !== except) by.set(s, [...(by.get(s) ?? []), l]);
    }
    return [...by].filter(([, links]) => links.some((l) => this.may(l.key, path))).map(([session, links]) => ({ session, links, led: links.some((l) => !!this.said(l.key, key)?.leader), passed: links.some((l) => this.passed(l.key, key)), paused: links.some((l) => !!this.said(l.key, key)?.paused) }));
  }

  /**
   * Whether a device says its session of a room is led by one passed over here (0246): not joined where another may be.
   * (It is met as any: this device moves to it only once it holds this one's commit, which one that writes nothing never does.)
   */
  private passed(device: string, key: string): boolean {
    const leader = this.said(device, key)?.leader;
    return !!leader && !!this.local.get(key)?.passedOver.has(leader);
  }

  /** Ask a device something (through `link`; `device`, the one to answer, where it is passed on), and wait (a while) for its answer. */
  private ask(link: PeerLink, m: Extract<RoomMessage, { op: 'want' | 'version' }>, device = link.key): Promise<RoomMessage | null> {
    const id = randomBytes(8).toString('hex');
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.asked.delete(id);
        resolve(null);
      }, ASK_MS);
      this.asked.set(id, {
        device,
        answer: (a) => {
          clearTimeout(timer);
          resolve(a);
        },
      });
      this.send(link, { ...m, id });
    });
  }

  /** A named version of a room another device leads: made there (Host.commitRoom), asked through the session where it is not linked to this one. Its commit, or null. */
  async askVersion(name: string, message: string): Promise<string | null> {
    const room = this.host.roomView(name);
    const holder = room ? this.local.get(room.key)?.leader : null;
    if (!room?.session || !holder || holder === this.node.myKey) return null;
    const m: Extract<RoomMessage, { op: 'version' }> = { type: 'room', op: 'version', key: room.key, id: '', message: message.slice(0, 2000) };
    const direct = this.peersIn(room).find((p) => p.key === holder);
    const through = direct ?? this.peersIn(room).find((p) => this.may(p.key, room.path));
    if (!through) return null;
    const a = await this.ask(through, direct ? m : { ...m, to: holder, from: this.node.myKey }, holder);
    return a?.op === 'versioned' && typeof a.commit === 'string' ? a.commit : null;
  }

  /**
   * Whether all a room here reads is another device's to write (1125): the one leading its session, asked, says it
   * holds it; or this person may not change the file. Not where the holder is gone, or does not answer: what was typed
   * here a moment before may be nowhere else. Another device in the session holding it is no answer: it may be asking the same.
   */
  async heldByLeader(name: string): Promise<boolean> {
    const room = this.host.roomView(name);
    if (!room?.session || room.leading) return false;
    if (!this.may(this.node.myKey, room.path)) return true;
    const holder = this.local.get(room.key)?.leader;
    const link = this.peersIn(room).find((p) => p.key === holder);
    if (!link) return false;
    const m = await this.ask(link, { type: 'room', op: 'want', key: room.key, id: '' });
    if (m?.op !== 'state' || m.session !== room.session || !m.state) return false;
    const held = this.host.sessionRelay.state(name);
    return !held || !documentBeyond(held, [bytesOf(m.state)]);
  }

  message(link: PeerLink, raw: { type: 'room'; [k: string]: unknown }): void {
    try {
      this.handle(link, raw);
    } catch (e) {
      this.host.log(`peers: a room message from ${link.remote} could not be used: ${(e as Error).message}`);
    }
  }

  private handle(link: PeerLink, raw: { type: 'room'; [k: string]: unknown }): void {
    // Nothing taken from, or answered to, a device out of the workspace (0072), its link being let go of.
    if (link.hello?.workspace !== this.node.ws.id || this.node.isOut(link.key)) return;
    // Of its shape, as its op's schema says (messages.ts: checked as it came, PeerLink.deliver).
    const m = raw as unknown as RoomMessage;
    // A document in a space: nothing taken from, or given to, a device whose person may not read it (0066).
    const about = pathOf(m.key);
    if (about !== null && !this.reads(link, about)) return;
    const relay = this.host.sessionRelay;
    const room = this.host.liveRoom(m.key);
    const theirs = this.remote.get(link.key) ?? new Map<string, Said>();
    this.remote.set(link.key, theirs);
    // A device of an earlier room protocol: what it has open is kept (devicesWith), nothing more (0246).
    const older = roomsOf(link) < ROOM_PROTOCOL;
    if (older && m.op !== 'open' && m.op !== 'sync' && m.op !== 'close') return;
    switch (m.op) {
      case 'open':
      case 'sync': {
        const before = theirs.get(m.key);
        // So many open there already: not kept (0136).
        if (!before && theirs.size >= ROOMS_MOST) return;
        const path = pathOf(m.key);
        const fresh = path !== null && ![...theirs.keys()].some((k) => pathOf(k) === path);
        const same = before?.session === m.session;
        theirs.set(m.key, { session: m.session, base: m.base ?? (same ? before.base : null), leader: m.leader ?? null });
        if (fresh) this.onOpened?.(link, path);
        if (!room || older) return;
        const l = this.localOf(m.key);
        // Gone on from this session in one of its own, its holder gone: followed, if it is the one to go on now (goOn).
        if (m.op === 'open' && m.was !== undefined && m.was === room.session && m.session !== room.session) {
          l.forks.set(link.key, { from: m.was, to: m.session });
          if (l.orphan || l.goingOn) this.goOn(m.key);
        }
        const now = this.host.liveRoom(m.key)!;
        if (m.session === now.session) {
          const theyMay = this.may(link.key, now.path);
          // Who edited it there since its last commit: credited by whichever device commits (its person, as the records say).
          if (m.people?.length && theyMay) this.host.addContributors(now.name, [this.credit(link.key)]);
          if (m.op === 'sync' && this.takes(now, bytesOf(m.update), link.key, null)) relay.applyPeerUpdate(now.name, bytesOf(m.update), link.key, null, { sync: true });
          if (m.base && theyMay) void this.host.roomHoldsToo(now.name, m.base, bytesOf(m.sv)).catch((e: Error) => this.log(`could not tell what ${now.path}'s room holds: ${e.message}`));
          const update = relay.diff(now.name, bytesOf(m.sv));
          if (m.op === 'open') {
            const local = this.local.get(now.key);
            this.send(link, { type: 'room', op: 'sync', key: now.key, session: now.session!, sv: relay.stateVector(now.name) ?? EMPTY, update: update ?? EMPTY, base: now.base, people: this.host.roomContributors(now.name), leader: this.leaderOf(now) });
            // What is known of who sees whom in the session, to one come into it (0246).
            if (local?.session === now.session) this.send(link, this.viewsMessage(now, local));
          } else {
            if (update) this.send(link, { type: 'room', op: 'update', key: now.key, update });
            // This device's own view, to one it now knows to be in the session (one said before it knew may not have been taken).
            const local = this.local.get(now.key);
            const own = local?.session === now.session ? this.ownView(now, local) : null;
            if (own) this.send(link, own);
            // With one that may change it: what was written here since this device's person might not (yieldText).
            this.yieldSoon(now.key);
          }
          const people = relay.awarenessState(now.name);
          if (people) this.send(link, { type: 'room', op: 'awareness', key: now.key, update: people });
        }
        this.review(m.key);
        return;
      }
      case 'close': {
        const said = theirs.get(m.key);
        theirs.delete(m.key);
        if (room && !older && said?.session === room.session) {
          relay.removePeerAwareness(link.key, room.name);
          this.forgetClients(link.key, room.name);
          const l = this.localOf(m.key);
          // It held the lead: the one it named builds on its last commit.
          if (m.base && l.leader === link.key) this.host.roomHolds(room.name, m.base, atOf(m.at));
          const v = l.views.get(link.key);
          if (v) l.views.set(link.key, { ...v, sees: [], holds: false });
        }
        this.review(m.key);
        return;
      }
      case 'base': {
        const said = theirs.get(m.key);
        const commit = m.commit;
        if (!said || said.session !== m.session) return;
        if (m.id !== undefined && !this.firstSeen(`base:${m.id}`)) return;
        const by = m.by ?? link.key;
        said.base = commit;
        if (room && room.session === m.session && this.may(link.key, room.path) && this.may(by, room.path)) {
          const l = this.localOf(m.key);
          this.host.roomHolds(room.name, commit, atOf(m.at));
          if (m.sv !== undefined) {
            l.committed.set(by, { commit, sv: bytesOf(m.sv) });
            // A commit it says it made: proven once here and signed by it (0246).
            l.claims = [...l.claims, { by, commit, sv: bytesOf(m.sv), heard: Date.now() }].slice(-CLAIMS_MOST);
            void this.prove(m.key).then(() => this.owes(m.key)).catch(() => undefined);
          }
          // Passed on, by a device of the session that may change it: to every device with the file (those of another
          // session hear what this one holds, to meet it).
          if (m.id !== undefined && this.may(this.node.myKey, room.path)) {
            for (const other of this.linksFor(room.path)) if (other !== link && other.key !== by) this.send(other, { ...m, by });
          }
        }
        this.review(m.key);
        return;
      }
      case 'view':
      case 'views': {
        // A device's own view: whom it knows to lead its session, whichever session that is.
        const said = theirs.get(m.key);
        if (m.op === 'view' && m.device === link.key && said?.session === m.session) {
          const was = [said.leader, said.paused];
          said.leader = m.leader ?? null;
          said.paused = m.paused === true && m.holds === true;
          // Another session led, or its holder's git busy or done (0865), changes which is kept: met again (a session
          // kept stops meeting, and would not look again).
          if (room && m.session !== room.session && (was[0] !== said.leader || !!was[1] !== said.paused)) void this.meet(m.key);
        }
        if (!room || m.session !== room.session || said?.session !== room.session) return;
        const l = this.localOf(m.key);
        if (l.session !== room.session) return;
        const all: unknown[] = m.op === 'view' ? [m] : m.views.slice(0, VIEW_MOST + 1);
        let changed = false;
        for (const raw of all) {
          const one = raw as { device?: unknown; seq?: unknown; sees?: unknown; holds?: unknown; paused?: unknown } | null;
          const device = one && isHexKey(one.device) ? one.device : null;
          const v = device && readView(one!);
          if (device && v && this.takeView(room, l, link, device, v)) changed = true;
        }
        if (changed) this.review(m.key);
        return;
      }
      case 'pass': {
        if (!room || m.session !== room.session || theirs.get(m.key)?.session !== room.session || !this.may(link.key, room.path)) return;
        const { over, to } = m;
        // Only the asker's own word: from it, or signed by it (0613 L15).
        if (!saidBy(link, to, m.sig, () => Buffer.from(roomPassText(m.session, m.id, over, to)))) {
          this.log(`${room.path}: a pass for ${to.slice(0, 8)} not signed by it, from ${link.remote}: not taken`);
          return;
        }
        if (!this.firstSeen(`pass:${m.id}`)) return;
        for (const other of this.peersIn(room)) if (other !== link) this.send(other, m);
        const l = this.localOf(m.key);
        if (l.session !== room.session || over !== this.node.myKey || !room.leading || l.yielding) return;
        // Passed over: handed on, if to the one it would name itself (so one it found to write nothing cannot take it so).
        const writes = this.writes(room);
        if (first(room.session, l.with.filter((d) => d !== this.node.myKey && writes(d)), this.later(l)) !== to) return;
        this.log(`${room.path}: found to have committed nothing of it; handing the lead of its session on`);
        l.yielding = true;
        this.review(m.key);
        return;
      }
      case 'lead': {
        if (!room || m.session !== room.session || theirs.get(m.key)?.session !== room.session || !this.may(link.key, room.path)) return;
        const { from, to } = m;
        // Only the holder's own word: from it, or signed by it, however far passed on (0613 L15).
        if (!saidBy(link, from, m.sig, () => leadText(m.session, m.id, from, to, m.base ?? null, atOf(m.at)))) {
          this.log(`${room.path}: a lead said to be handed on by ${from.slice(0, 8)}, not signed by it, from ${link.remote}: not taken`);
          return;
        }
        if (!this.firstSeen(`lead:${m.id}`)) return;
        for (const other of this.peersIn(room)) if (other !== link && other.key !== from) this.send(other, m);
        const l = this.localOf(m.key);
        if (l.session !== room.session) return;
        if (m.base) this.host.roomHolds(room.name, m.base, atOf(m.at));
        // The one handing it on no longer holds it.
        const v = l.views.get(from);
        if (v) l.views.set(from, { ...v, holds: false });
        if (!room.leading) {
          if (to === this.node.myKey && this.may(to, room.path)) {
            l.granted = true;
            this.log(`${room.path}: the lead of its session handed to this device`);
          } else l.handedTo = to;
        }
        this.review(m.key);
        return;
      }
      case 'update': {
        // Only from a device in this session: two sessions never combine (0077).
        if (!room?.session || theirs.get(m.key)?.session !== room.session) return;
        const update = bytesOf(m.update);
        // A sync's changes passed on: judged as a sync from the device passing them on, whole from one that may change
        // the document, never written as anyone's own (host.ts, onFeatureChange), crediting no one (0807).
        if (m.sync) {
          if (this.takes(room, update, link.key, null)) relay.applyPeerUpdate(room.name, update, link.key, null, { sync: true });
          return;
        }
        // Only from a device whose person may change the document (0066), made on one whose person may too: any other's
        // edits are not taken, whoever passes them on. Made on another than the device passing it on: only as signed by
        // it (0807), so no device passes its own edits, or a person's notes, on as another's.
        const origin = m.origin ?? link.key;
        const signed = this.signedBy(origin, room.session, room.key, update, m.sig);
        if (origin !== link.key && !signed) {
          this.log(`${room.path}: an edit said to be made on ${origin.slice(0, 8)}, not signed by it, from ${link.remote}: not taken`);
          return;
        }
        const sig = signed ? Buffer.from(m.sig!).toString('hex') : null;
        if (sig && this.editsSeen.has(sig)) return;
        if (!this.takes(room, update, link.key, origin)) return;
        if (sig) this.editSeen(sig);
        relay.applyPeerUpdate(room.name, update, through(link.key, origin), this.credit(origin, m.by));
        // Passed on as it came, its signature with it, to the others of the session (none to the device it was made on);
        // unsigned (its device could sign none), as a sync's changes, which no device takes as anyone's own.
        const on: RoomMessage = sig ? { type: 'room', op: 'update', key: room.key, update, by: m.by ?? null, origin, sig: m.sig } : { type: 'room', op: 'update', key: room.key, update, sync: true };
        for (const other of this.peersIn(room)) if (other !== link && other.key !== origin) this.send(other, on);
        return;
      }
      case 'awareness': {
        const own = room && theirs.get(m.key)?.session === room.session ? this.ownAwareness(link, room.name, bytesOf(m.update)) : null;
        if (room && own) relay.applyPeerAwareness(room.name, own, link.key);
        return;
      }
      case 'want': {
        const state = room && relay.state(room.name);
        this.send(link, room && state ? { type: 'room', op: 'state', key: m.key, id: m.id, session: room.session, state, base: room.base } : { type: 'room', op: 'state', key: m.key, id: m.id, session: null });
        return;
      }
      case 'state':
      case 'versioned': {
        // An answer passed on through the session to the device that asked (0246).
        if (m.op === 'versioned' && m.to !== undefined && m.to !== this.node.myKey) {
          if (room && theirs.get(m.key)?.session === room.session && this.firstSeen(`versioned:${m.id}`)) {
            for (const other of this.peersIn(room)) if (other !== link) this.send(other, m);
          }
          return;
        }
        const q = this.asked.get(m.id);
        if (!q || (q.device !== link.key && !(m.op === 'versioned' && m.to === this.node.myKey && m.from === q.device))) return;
        this.asked.delete(m.id);
        // A session's state is taken only from a device that may change the document.
        q.answer(m.op === 'state' && !this.may(link.key, about ?? '') ? null : m);
        return;
      }
      case 'version': {
        // Asked of another device: passed on through the session to it (0246).
        if (m.to !== undefined && m.to !== this.node.myKey) {
          if (room && theirs.get(m.key)?.session === room.session && m.from !== undefined && this.firstSeen(`version:${m.id}`)) {
            for (const other of this.peersIn(room)) if (other !== link) this.send(other, m);
          }
          return;
        }
        const asker = m.to === this.node.myKey ? m.from ?? null : link.key;
        if (!asker) return;
        const reply = (commit: string | null) => {
          if (asker === link.key) return this.send(link, { type: 'room', op: 'versioned', key: m.key, id: m.id, commit });
          const answer: RoomMessage = { type: 'room', op: 'versioned', key: m.key, id: m.id, commit, to: asker, from: this.node.myKey };
          this.firstSeen(`versioned:${m.id}`);
          if (room) for (const other of this.peersIn(room)) this.send(other, answer);
        };
        if (!room || theirs.get(m.key)?.session !== room.session || !this.may(link.key, room.path) || !this.may(asker, room.path) || !room.leading) return reply(null);
        void this.host.namedVersion(room.name, m.message).then(reply, () => reply(null));
        return;
      }
    }
  }

  /**
   * Two sessions of one file meet (0077): the one with the higher id gives way, to a session led (0246: one whose
   * devices go on without their holder is not gone to; they will be in a session of their own soon).
   * Its holder commits; once the other session holds that commit (its devices
   * say so: base) and a device has nothing in the session beyond it, the device
   * moves to the other session. Looked at again on news, and every MEET_MS while
   * it gives way.
   */
  private meet(key: string): Promise<void> {
    return this.meeting.run(key, () => this.meetOnce(key));
  }

  private async meetOnce(key: string): Promise<void> {
    const room = this.host.liveRoom(key);
    const others = room ? this.sessionsOf(key, room.session).filter((s) => s.led) : [];
    if (!room?.session || !others.length) return this.stopMeeting(key);
    const l = this.localOf(key);
    const anyWriter = [...this.withOf(room, l)].some(this.writes(room));
    // Not kept, where another may be: a session whose holder cannot save it now (0865: git busy there), which brings in
    // nothing either, so would never come to hold the others' commits. Alone in it, it cannot hand the lead on; it goes
    // to another instead.
    const free = others.filter((s) => !s.paused);
    const minePaused = !!l.leader && (l.leader === this.node.myKey ? room.leading && (l.paused || this.gitPaused) : !!this.said(l.leader, key)?.paused);
    const kept = (free.length ? free : others).reduce((a, b) => (b.session < a.session ? b : a));
    const mineKept = minePaused ? !free.length && room.session < kept.session : !free.length || room.session < kept.session;
    // This session is kept: the others come to it.
    if (anyWriter && l.leader && mineKept) return this.stopMeeting(key);
    if (!this.meetings.has(key)) this.meetings.set(key, setInterval(() => void this.meet(key), MEET_MS));
    // No one in this session may change the document (0066): nothing in it is ever committed, so
    // there is nothing to wait for; it moves now. (Not while the one leading it is only missing for now.)
    if (!anyWriter) {
      if (l.lost || l.orphan || l.granted) return;
      if (await this.moveTo(key, room.name, kept, () => true)) this.left(key, null);
      return;
    }
    // Its holder, gone or not yet come: waited for.
    const holder = l.leader;
    if (!holder) return;
    const me = holder === this.node.myKey;
    const committed = me ? await this.host.committedOf(room.name) : l.committed.get(holder) ?? null;
    const now = this.host.sessionRelay.stateVector(room.name);
    if (!committed || !now || !covers(committed.sv, now)) {
      // Its holder commits what it has, now and again until the other holds it.
      if (me && Date.now() - (this.settled.get(key) ?? 0) > this.host.timings.flushMs) {
        this.settled.set(key, Date.now());
        await this.host.settleRoom(room.name);
      }
      return;
    }
    let held = false;
    for (const k of kept.links) {
      const base = this.said(k.key, key)?.base;
      if (base && (base === committed.commit || (await this.host.git.isAncestor(committed.commit, base)))) {
        held = true;
        break;
      }
    }
    if (!held) return;
    const moved = await this.moveTo(key, room.name, kept, () => {
      const v = this.host.sessionRelay.stateVector(room.name);
      return !!v && covers(committed.sv, v);
    });
    if (moved) this.left(key, committed.commit);
  }

  /** This device's room moved into the session kept, its state asked of a device in it: whether it moved. */
  private async moveTo(key: string, name: string, kept: { session: string; links: PeerLink[]; led: boolean; passed: boolean }, ready: () => boolean): Promise<boolean> {
    const source = kept.links.find((l) => this.may(l.key, pathOf(key) ?? '')) ?? kept.links[0]!;
    const m = await this.ask(source, { type: 'room', op: 'want', key, id: '' });
    if (!m || m.op !== 'state' || m.session !== kept.session || !m.state) return false;
    if (!(await this.host.switchRoom(name, kept.session, bytesOf(m.state), m.base ?? null, ready))) return false;
    this.log(`${pathOf(key)}: moved to the session kept`);
    return true;
  }

  private stopMeeting(key: string): void {
    const t = this.meetings.get(key);
    if (t) clearInterval(t);
    this.meetings.delete(key);
    this.settled.delete(key);
  }

  private log(m: string): void {
    this.host.log(`peers: ${m}`);
  }

  close(): void {
    this.closed = true;
    for (const stop of this.stops) stop();
    for (const key of [...this.local.keys(), ...this.meetings.keys()]) this.forget(key);
    for (const q of this.asked.values()) q.answer(null);
    this.asked.clear();
  }
}
