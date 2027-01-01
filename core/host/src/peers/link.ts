// One connection to another device, split into channels (protomux): control
// messages (JSON), rooms (their changes as bytes), components' device data as it happens
// (deviceData.ts, 0319: run outputs, 0062), and git streams, any number at once. A channel's messages sent before the other end opens it wait there
// until it does (protomux), and both ends open both as they connect.
// The connection itself is Hyperswarm's: encrypted (Noise), and the other end
// proved it holds the key it claims (`remotePublicKey`), or, connected under a key
// of the week, signed for its device key over the connection (whose.ts, 0677).
import { Duplex } from 'node:stream';
import { hashing, randomBytes } from '../base/crypto.js';
import Protomux, { type Channel, type Encoding, type Message } from 'protomux';
import c from 'compact-encoding';
import type { SwarmConnection } from 'hyperswarm';
import * as z from 'zod';
import { commit, parsed } from './shapes.js';
import { CHANNEL_NAME } from './data.js';
import { checkMessage } from './messages.js';
import { LinkLife } from './linkState.js';

/** What a channel's stream does, as its methods do it (ChannelStream). */
interface ChannelParts {
  write(chunk: Buffer, cb: (err?: Error | null) => void): void;
  final(cb: (err?: Error | null) => void): void;
  read(): void;
  destroy(err: Error | null, cb: (err?: Error | null) => void): void;
}

/**
 * A channel's stream, its parts as methods, not as options: Bare's streams (bare-stream, on streamx) take Node's way
 * of reading, writing and destroying only from methods, and give options to streamx, which calls them otherwise
 * (`read(cb)`, `write(data, cb)`, `destroy(cb)`): there, a read never ended and the stream never came to its end
 * (0263: a phone's first copy, waiting for ever). Node takes either.
 */
class ChannelStream extends Duplex {
  constructor(private readonly parts: ChannelParts) {
    super();
  }

  override _write(chunk: Buffer, _encoding: BufferEncoding, cb: (err?: Error | null) => void): void {
    this.parts.write(chunk, cb);
  }

  override _final(cb: (err?: Error | null) => void): void {
    this.parts.final(cb);
  }

  override _read(): void {
    this.parts.read();
  }

  override _destroy(err: Error | null, cb: (err?: Error | null) => void): void {
    this.parts.destroy(err, cb);
  }
}

export const CONTROL = 'kuraa/control/1';

/**
 * The version of what devices say to each other (hello, records, rooms, git
 * streams). Two devices that speak different ones do not sync: each says so,
 * and the one running the older kuraa is to be updated (0051). Raised whenever
 * a change would keep an older device from understanding a newer one. 1: before
 * the hello said it; 2: 0050 (records by hash, links without the secret, acks
 * on git streams); 3: 0066 (identities with logs, the workspace's policy: only
 * admins' devices invite and remove, which an older one would not hold to);
 * 4: 0071 (git served as protocol v0 only, records compared by what they say,
 * a want answered once, grants that sign their link's expiry and maker, and
 * branches said only to paired devices); 5: 0072 (devices are in as their people
 * are: no pairing records; a policy ranked by who made it; keys dropped); 6: the
 * network review's fixes (links unlinked, and those let in by them admitted, in
 * the policy; a workspace from before kept to its own geneses and seal; room
 * edits saying whose they are; policy operations asked for by commits); 7:
 * 0077 (rooms are sessions, told apart by an id, with one device leading each)
 * and 0078 (clashes settled by what gives less, not by rank; workspaces from
 * before founded again; attestations and trustee rotations no longer taken);
 * 8: 0082 (a file named `@<identity ID>` is its person's own: only they change
 * it, but to move it unchanged; rooms take a person's feature state only as
 * theirs, and readers' changes to their own);
 * 9: 0099 (servers: a join with role `server`, by a key no one's, which every
 * operation after it names, so an older device would wait for them for ever);
 * 10: 0099 (a server taken out by a revoke, to be invited back: an older device
 * would not count it, and keep the server in);
 * 11: 0109 (a document's own files, `report.md.files/…`, are changed by whoever
 * may change the document: an older device would judge them by their folder);
 * 12: 0110 (the owner and servers read every space, and only a space's maker or
 * the owner changes its readers: an older device would count an admin's change,
 * and send it the space); 13: 0121 (links of their own key, joins proving it;
 * spaces made with a nonce; the owner's `rules`, by which a workspace's history
 * is judged: an older device reads none of them); 14: 0136 (a refused change
 * stays refused merged beside an allowed change to the same file: an older
 * device judged it by the order of the merge's parents, and took it); 15: 0174
 * (keys a server holds, marked in a vouch or in their own `held`, change nothing
 * about the workspace under rules 14: an older device reads a marked vouch as
 * signed wrongly and `held` as no known kind, and would count what they sign);
 * 16: 0268 (pages published, `publish` and `unpublish` in the policy, under rules
 * 16: an older device reads neither, and every operation after one would wait for
 * it for ever); 17: 0454 (an identity moved to a new key, `mov` in its log, and
 * identities' keys of P-256 as well as Ed25519: an older device drops a record
 * with either as unreadable, so it follows the identity no further than the move
 * and counts nothing its new key vouches for, and nothing counts that it would
 * not: it sees less, never more, and needs no later rules); 18: 0550 (a vouch
 * saying what its key is among its person's devices, `keyName` and `serverDevice`, as
 * the identity signed them: an older device drops such a vouch as unreadable, so
 * it counts that browser as no one's, and the server device's changes made by it count
 * nothing there; it sees less, never more, and needs no later rules); 19: 0677
 * (a member on the DHT under its key of the week, each connection there saying
 * whose it is first: an older device dials members by keys they are no longer
 * under, and cannot tell who calls it, so the two cannot sync: MIN_PROTOCOL); 20:
 * 0702's break (a device's statement, a vouch naming its box key, which an older
 * device refuses as unreadable; rules 17, from which only such statements count:
 * MIN_PROTOCOL); 21: 0708 (rules 21: a revoked key's operations cut by what its
 * revoker had seen, and revocations passed on by admins: an older device would
 * judge the policy otherwise, so the two sync only while the workspace's rules
 * are older); 22: 0711 (rules 22: a join by a link counts only where someone who
 * could have made the link let its holder in: an older device would judge the
 * policy otherwise, so the two sync only while the workspace's rules are older);
 * 23: 0712's break (a fresh start of the policy, `start`, which an older device
 * would drop as unreadable, and judge on from the old genesis: MIN_PROTOCOL);
 * 24: 0713 (a device's statement and its binding numbered by their signers, `n`,
 * and ordered by it, not by a clock: an older device drops either as unreadable,
 * and would keep an older one passed on again over them: MIN_PROTOCOL);
 * 25: 0073's sealed marker (`sealed`, which an older device drops as unreadable,
 * and judges a sealed workspace without sealing's rules: SEALED_PROTOCOL, there
 * alone); 26: 0073's step 5 (readers only: in a sealed workspace the owner reads
 * only what names them, by name or as `owner`, and `owner-reads`, the rule that
 * they read everything; an older device would send them every space, and drop
 * the rule as unreadable: SEALED_PROTOCOL, there alone); 27: 0757 (the workspace's own history sealed: in a sealed
 * workspace a server is sent no branches, fetches none and merges nothing, and members merge as people do; an older
 * device would send a server its branches in plain, and wait for its merges: SEALED_PROTOCOL, there alone); 28: 0761
 * (invite links written compactly: an older device cannot read one, in a hello or handed to it, so it lets no one in by
 * a link a newer device made, nor takes one to give; it is told a newer Kuraa is out, and syncs as before); 29: 0802
 * (what is sealed to an X-Wing key bound to what it is for and to whom, `xwing-2`: an older device opens no lockbox, nor
 * settings key, nor server device's vault so sealed, and carries no such lockbox; it waits for its key, is told a
 * newer Kuraa is out, and syncs as before), and, not yet released then, 0806's step 4 (a backup key's X-Wing half, said
 * by a record of a kind an older device drops: it seals for your backup to its X25519 half alone, and makes a new epoch
 * where a newer device sealed one to the X-Wing half); 30: 0868 (a sealed workspace whose start says `sealedRefs`, its
 * sealed work carried on refs of its own: an older device would drop the start's field, so judge its start unsigned, and
 * carry pack logs where its devices carry refs: SEALED_REFS_PROTOCOL, there alone); 31: 0903 (the policy's order
 * settled by checkpoints in the records, the base gone: an older device would judge by its base's order, write to a
 * base no newer device opens, and drop every checkpoint as a record of no known kind, so the two would never agree on
 * the order: MIN_PROTOCOL), and 0915 (the genesis carries its state, no start after it: an older device would drop a
 * new workspace's genesis as unreadable and judge it as having no policy: MIN_PROTOCOL); 32: the plan after the audit
 * of 19 December, one bump for its steps (0931): 0939 (checkpoints place each identity's claim on a signing key: an
 * older device refuses such a checkpoint, and reads a shorter chain), 0940 (a checkpoint is its signing key's: an
 * older device counts it by its device's latest word), 0941 (the heads and the allowance of keys that are no one's:
 * an older device judges junk into the members' share) and 0942 (a handover made final: an older device lets a later
 * revocation undo it, and reads a former owner's chain): each would read another policy from the same records:
 * MIN_PROTOCOL; and, in the same release, 0938 (spaces sealed in a workspace not sealed, by the owner's `private-sealed`
 * or a genesis saying so: an older device would drop the setting as unreadable, and a genesis that says it, and send its
 * servers every space plain: SPACES_SEALED_PROTOCOL, there alone, which the floor everywhere has reached); 33: 0959
 * (a removal saying which spaces its cutoff leaves to their readers, `open`, and a reader's `cutoff` of one: an older
 * device reads such a removal as signed wrongly, and the cutoff as no known operation, so it would read another policy
 * from the same records: MIN_PROTOCOL); 34: 1000, A1 (a removal saying the spaces' commits apart from the workspace's own,
 * `inSpaces`: an older device reads one as signed wrongly, and would keep whoever was taken out in: MIN_PROTOCOL), and
 * 1013 (the workspace's one log, read from the top: checkpoints place the identities' changes too, and an older device
 * would read another policy from the same records: MIN_PROTOCOL); all that rides on 34 is gathered in 1013, *Protocol
 * 34: what it breaks*; 36: 1050 (a change of owner begins the log again, the beginning carrying the owner's identity's
 * word, `handed`: an older device reads such a genesis as signed wrongly and stays under a chain no one writes, and
 * would itself be made the writer after a handover, which a newer one follows no more: MIN_PROTOCOL), and with it,
 * 36 not yet released, 1052 (the log holds operations alone, a signed-out key noted by the primary device, a handover
 * made as its beginning: another state said, and another policy read from the same records), 1053 (a checkpoint
 * of the writer's naming the next: an older device refuses the record, and its chain stops there), 1054 (a join
 * carries the word of the device that let its maker in: an older device refuses the operation, and lets no one in
 * whose join a newer one would count), 1055 (an operation that takes a right to change away says the commits its
 * maker's device held, which stand where an admin made it: an older device refuses the operation's form), and 1067 (an
 * operation names its maker with no number of a statement: an older device refuses it).
 */
export const PROTOCOL = 36;
/**
 * The oldest protocol this kuraa still syncs in (0121): from now on, a release
 * that changes the protocol keeps syncing with devices on the one before where
 * it can (it reads what they say, and says nothing they would misread), and a
 * workspace moves to later rules only when its owner says (`rules`); two devices
 * sync where each speaks the older one's protocol, and the workspace's rules are
 * no later than it. 13: nothing older. 15 since 0283 (0.21): every device from
 * 0.20 on serves packs of Kuraa's own (0227), which a device with no git program
 * (a phone) fetches by, and packs are every device's way; an older device fetches
 * only by git's protocol, and serves only that. 19 since 0677: a device from
 * before finds no member under its device key, and would take a member that
 * calls it under its key of the week for a stranger; a hello says why. 20 since
 * 0702's break: nothing older is carried forward (no older version vouches the
 * old way for a key that new devices would count, nor drops their statements).
 * 23 since 0712's break: a device from before can't read a workspace's fresh
 * start, and would judge what follows it otherwise. 24 since 0713: a device from
 * before can't read a numbered statement or binding, and would count the device
 * by an older one. 31 since 0903 and 0915: a device from before judges the
 * policy's order by its base, not the checkpoints, and can't read a genesis
 * that carries its state. 32 since the plan after the audit of 19 December
 * (0931, 0939 to 0942): a device from before reads another policy from the
 * same records, a handover undone among it. 33 since 0959: a device from before
 * would not read a removal that leaves spaces to their readers, nor their cutoffs.
 * 34 since 1000 (A1): a device from before would not read a removal at all, as
 * it says the spaces' commits apart.
 * 35 since 1040: a device from before is under a key from the workspace's secret, not its own, and names its channels
 * without the workspace's tag (linkTag); it is answered on the old name only to hear why the two do not sync.
 * 36 since 1050: a device from before cannot read a beginning that hands the workspace on, and appoints after a handover.
 *
 * As it stands (1000, Not decided 2: the owner, 2026-12-21), it is PROTOCOL itself, and kept so for now: nothing older
 * syncs, a release that raises the protocol cuts off every device not yet updated, and what raises it is gathered into
 * one release. Syncing with the one before, as above, is the rule for when it is lowered again; until then the floors
 * below (each workspace's, minProtocolFor, and Hearing.turnAwayOlder) are reached by nothing.
 */
export const MIN_PROTOCOL = 36;

/**
 * The oldest protocol synced in within a sealed workspace (0073, *Decided* 15): one that knows the marker, and judges by
 * sealing's rules, and sends a server no branches (0757). Elsewhere MIN_PROTOCOL still holds, so no workspace stops for
 * one sealed; and a sealed workspace's floor is never below MIN_PROTOCOL (since 0915's floor at 31, both are under it).
 */
export const SEALED_PROTOCOL = 27;

/**
 * The oldest protocol synced in within a workspace that carries its sealed work on refs of its own (0868, *Tried
 * first*, item 4): one that knows the way. Elsewhere SEALED_PROTOCOL or MIN_PROTOCOL still holds.
 */
export const SEALED_REFS_PROTOCOL = 30;

/**
 * The oldest protocol synced in within a workspace not sealed whose spaces are sealed, or may be made so (0938): one that
 * knows a space sealed on its own. Elsewhere the others still hold.
 */
export const SPACES_SEALED_PROTOCOL = 32;

/**
 * The oldest protocol this device syncs in within a workspace: SEALED_PROTOCOL where it is sealed, SEALED_REFS_PROTOCOL
 * where on refs, SPACES_SEALED_PROTOCOL where only some of it is sealed (`someSealed`, 0938), never below MIN_PROTOCOL.
 * While MIN_PROTOCOL is PROTOCOL, above them all, it is MIN_PROTOCOL everywhere (1000 S7: kept, by the owner, for the
 * day the floor is lowered again).
 */
export const minProtocolFor = (sealed: boolean | undefined, sealedRefs?: boolean, someSealed?: boolean): number =>
  Math.max(MIN_PROTOCOL, sealed && sealedRefs ? SEALED_REFS_PROTOCOL : sealed ? SEALED_PROTOCOL : someSealed ? SPACES_SEALED_PROTOCOL : MIN_PROTOCOL);

/**
 * How a device works out who leads a room's session, said in hello (0246): 1 (none said), the lowest key of those
 * it is linked to (0077); 2, one device holds the lead until it hands it on, known across the session by what each
 * device sees; 3 (0807), and each edit signed by the device it was made on, passed on as it came. Devices share
 * sessions only with devices of the same: the others' sessions meet theirs in git.
 */
export const ROOM_PROTOCOL = 3;

/**
 * Whether two devices sync (0121): each speaks the protocol of the older (its oldest at most that). Since 0712 every
 * workspace is judged by one set of rules (22), which every protocol synced in knows.
 */
export function protocolsMeet(mine: { protocol: number; min: number }, theirs: { protocol: number; min: number }): boolean {
  const older = Math.min(mine.protocol, theirs.protocol);
  return older >= mine.min && older >= theirs.min;
}
const GIT = 'kuraa/git/1';
/**
 * Another device's encrypted connection, carried on this one (node.ts, tunnels):
 * to a device the other end is connected to (it passes the bytes on, reading
 * none of them), or to another of this computer's workspaces.
 */
const TUNNEL = 'kuraa/tunnel/1';
/**
 * Work whose result is a file (0368: a render made for another device): the asker's request first, as JSON; then
 * the doer's answer, its progress and its result, then the file's bytes (work.ts). A stream, as a render may be far
 * larger than a message.
 */
const WORK = 'kuraa/work/1';
const ROOMS = 'kuraa/rooms/1';
/**
 * Components' device data as it happens (deviceData.ts, 0319: run outputs, 0062). Sent on only once the other
 * end has opened it too: a device running an older kuraa never does, and
 * messages for a channel it never opens would wait there, holding the whole
 * connection up once enough of them did (protomux).
 */
const DATA = 'kuraa/data/1';
/** How much of a stream (git, a tunnel) may be sent and not yet taken by the reader at the other end, in bytes. */
const GIT_WINDOW = 1024 * 1024;
/** The most of a stream sent at once: so the other end, keeping to the window, never has more than a piece past it. */
const GIT_PIECE = 64 * 1024;
/** Taken and not yet read past this, the other end is not keeping to the window: the stream is closed. */
const GIT_OVERRUN = 2 * GIT_WINDOW;
/** The most streams (git, tunnels) the other end may have open on one link at once (0071): each runs a process, or holds a connection, here. */
const MAX_STREAMS = 32;
/**
 * How long a stream this device opens waits for the other end to have let it in (0901). Each end lets the other in on its
 * own: a stream opened before the other end has is closed there unanswered ("the stream ended before its frame"), as
 * every fetch at a link's start was where the other end was slower (a device joining, taking in its welcome; a phone
 * waking). Past this, opened all the same, as before.
 */
const LET_IN_THERE_MS = 10_000;
/** Device data carrying more than this, while the connection is backed up, is not sent: it comes with the data ref later (0071). */
const DATA_BACKED_UP_BYTES = 64 * 1024;
/**
 * What may wait to be written to the other end while the connection is backed up, in bytes (messages, room changes,
 * run outputs; streams wait for it themselves): past this, it is not reading what it asks for, and the link is closed
 * (0225: a want saying it holds nothing, again and again, never read, filled this device's memory). The most a
 * device of this kuraa sends at once is the records of a workspace at its limits (50,000 of who people are, 10,000
 * operations: some 40 MB), in messages of a few MB each (MAX_FRAME, 0615), twice to a device joining (its welcome,
 * then what it asks for): this is well above both.
 */
const MAX_BACKLOG = 256 * 1024 * 1024;
/**
 * The largest message sent, in bytes (0615). The connection (Hyperswarm's secret-stream) refuses a frame over 16 MiB
 * (`256³ - 1` bytes) by destroying the stream: a message larger than that closed the link, and a device sending it
 * again each time it connected (a welcome holding every record) was never let in. Records go in parts well under
 * this (gossip.ts, inParts); anything still larger is not sent, and said, rather than the link closed.
 */
export const MAX_FRAME = 15 * 1024 * 1024;
/**
 * What a device may send before it is let in, or has shown it knows the workspace's secret (`belongs`), in bytes
 * (0615): past it, the link is closed. Each message is parsed as it comes, before it is known whether it is from
 * anyone: without this, a stranger could have this device parse 16 MiB frames on each of its 64 links waiting
 * (node.ts, MAX_UNACCEPTED). A device in the workspace says two hellos before then, its first and one with what shows
 * it is in (MAX_PROOF records of about 1 KB each, measured: a vouch 885 bytes, a key event 739), each some 200 KB
 * at the most with its branches: this holds both, twice over.
 */
export const BEFORE_LET_IN = 1024 * 1024;
/**
 * Messages from the other end waiting to be taken, one at a time (serve), past which the connection is read no more
 * until they are down to half: what it sends then waits at its end (protomux, the connection's own backpressure), not
 * here. A device sends a message at a time, so they pile up only behind one taking long (records taken, say, with
 * typing in rooms going on).
 */
const HOLD_AT = 64;
/**
 * Messages waiting past which the link is closed: read no more past HOLD_AT, only one frame holding many (protomux
 * batches them when asked to, which kuraa never does) brings more, as a device sending them to flood this one would.
 */
const MAX_WAITING = 1024;
/**
 * The bytes of the messages waiting to be taken (as they came, before they were parsed) past which the connection is
 * read no more until they are down to half, as for HOLD_AT (0613 2D): a message may be some 15 MB (MAX_FRAME), so
 * HOLD_AT of them could hold a GB here. Taken one by one, a welcome and its parts (0615) pass through it in turn.
 */
const HOLD_BYTES = 32 * 1024 * 1024;
/** Bytes waiting past which the link is closed, as for MAX_WAITING: only frames read before the hold took hold come past HOLD_BYTES. */
const MAX_WAITING_BYTES = 256 * 1024 * 1024;
/**
 * What a device joining takes from a device before it lets it in (0807): its hellos (BEFORE_LET_IN), then its welcome
 * and the welcome's parts (0615), which hold the records of the workspace: some 40 MB at its limits (MAX_BACKLOG), the
 * largest kinds about 1 KB each. Twice and more that; past it, the link is closed, as any is past BEFORE_LET_IN.
 */
export const JOINING_BEFORE_LET_IN = 96 * 1024 * 1024;

/**
 * What all the links of a node may hold at once (0807), each within its own limits (MAX_BACKLOG, HOLD_BYTES,
 * MAX_WAITING_BYTES), across up to its swarm's maxPeers links (64; more on a server). Waiting to be written to devices
 * not reading it (backlog): past NODE_BACKLOG_MOST, the link with the most is closed, as one past its own is. Waiting to
 * be taken from devices: past NODE_HOLD_BYTES, the link with the most is read no more until it has less (slowed, as one
 * past its own HOLD_BYTES is); past NODE_WAITING_MOST, it is closed. A device of this kuraa sends at most some 80 MB to
 * a device joining (its welcome and what it asks for, MAX_BACKLOG), so several at once pass within these; and a node
 * so loaded holds some 1 GB at the most, where 64 links each at their own limits held 32 GB.
 */
export const NODE_BACKLOG_MOST = 512 * 1024 * 1024;
export const NODE_HOLD_BYTES = 128 * 1024 * 1024;
export const NODE_WAITING_MOST = 512 * 1024 * 1024;

/** What a node's links hold at once (0807): the bytes each has waiting to be written and to be taken, and their sums. */
export class LinkBudget {
  backlog = 0;
  waiting = 0;
  readonly links = new Set<PeerLink>();
  constructor(readonly most: { backlog: number; hold: number; waiting: number } = { backlog: NODE_BACKLOG_MOST, hold: NODE_HOLD_BYTES, waiting: NODE_WAITING_MOST }) {}

  /** The link holding the most of what waits to be written (`backlog`) or taken (`waiting`), of those `among`. */
  largest(what: 'backlog' | 'waiting', among: (l: PeerLink) => boolean = () => true): PeerLink | null {
    let most: PeerLink | null = null;
    for (const l of this.links) if (among(l) && (!most || l.holding(what) > most.holding(what))) most = l;
    return most;
  }
}
/** Messages not of their shape said in the log from one link (each is dropped); those after it, counted, not said. */
const SAY_MALFORMED = 5;

/**
 * What a tunnel is asked for: a connection to device `to`, from device `from`
 * (keys, hex); `also`: between two computers' devices over a link the two have
 * for another workspace, kept as a direct link is (node.ts, also).
 */
export interface TunnelAsk { to: string; from: string; also?: boolean; /** Which of the computer's workspaces under that key an `also` is for (tunnels.ts, alsoCode). */ code?: string }

/** A message on the rooms or data channel: its fields as JSON, less those that are bytes, which follow as they are. */
interface RoomFrame { meta: Record<string, unknown> & { bin?: string[] }; data: Buffer[] }

/** A component's message as it happens (deviceData.ts): its fields, and bytes (a run's plots) beside them. */
export interface DataFrame { meta: Record<string, unknown>; data: Buffer[] }

/** A message larger than may be sent (MAX_FRAME): not sent. */
class TooLarge extends Error {}

/**
 * An encoding that notes how many bytes the last message it encoded took (PeerLink, backlog), refuses one larger than
 * may be sent (MAX_FRAME: before it is written, so nothing of it goes), and tells `taking` how large each message
 * coming is before it is parsed (PeerLink, BEFORE_LET_IN).
 */
function measured<T>(e: Encoding<T>, taking: (bytes: number) => void): Encoding<T> & { last: number } {
  const m: Encoding<T> & { last: number } = {
    last: 0,
    preencode(state, v) {
      const s = state as { end: number };
      const at = s.end;
      e.preencode(state, v);
      m.last = s.end - at;
      if (m.last > MAX_FRAME) throw new TooLarge(`${Math.round(m.last / 1024 / 1024)} MB`);
    },
    encode: (state, v) => e.encode(state, v),
    decode: (state) => {
      const s = state as { start: number; end: number };
      taking(s.end - s.start);
      return e.decode(state);
    },
  };
  return m;
}

const buffers = c.array(c.buffer);
const roomFrame: Encoding<RoomFrame> = {
  preencode(state, m) {
    c.json.preencode(state, m.meta);
    buffers.preencode(state, m.data);
  },
  encode(state, m) {
    c.json.encode(state, m.meta);
    buffers.encode(state, m.data);
  },
  decode(state) {
    return { meta: c.json.decode(state) as RoomFrame['meta'], data: buffers.decode(state) };
  },
};

export type RoomMessage = Extract<ControlMessage, { type: 'room' }>;

/** How a server stands, as it says (0121): bytes free on its disk, when it last took in work (ms since 1970), whether it stopped fetching for want of room. */
export interface ServerHealth {
  freeBytes: number | null;
  lastFetch: number | null;
  lowOnSpace: boolean;
  /** Its web side (0170), where its pages published are (0268): an origin, `https://<domain>`; null, none. */
  web?: string | null;
}

/**
 * What a turning away is, for the device turned away to act by (1054: said beside the words, which are for a log and
 * not read): `others`, not this device's to let in by the link, another's may (0711); `server-one`, a server, which
 * lets in by a link for one person only (0112); `again`, not just now; `awaited`, this device cannot say yet (its
 * policy not here); `older`, the two run Kuraas that do not sync, which an update mends; `removed`, the device is out
 * of the workspace. None: the link itself refused, or anything else.
 */
export const REFUSAL_CODES = ['others', 'server-one', 'again', 'awaited', 'older', 'removed'] as const;
export type RefusalCode = (typeof REFUSAL_CODES)[number];
export const isRefusalCode = (v: unknown): v is RefusalCode => (REFUSAL_CODES as readonly unknown[]).includes(v);

/** Messages on the control channel. */
export type ControlMessage =
  | {
      type: 'hello';
      /**
       * The workspace: only to a device paired with, one that has shown it knows the secret, and from a device joining
       * (0674); else ''.
       */
      workspace: string;
      /**
       * Its name. Like its version, only to a device it is paired with, or that has shown it knows the workspace's
       * secret (`belongs`), and from a device joining (0136): anyone who knows a device's key can connect to it.
       */
      name?: string;
      /** The version of what it says (PROTOCOL); none: 1. */
      protocol?: number;
      /** The oldest protocol it still syncs in (0121): none, its own alone. */
      minProtocol?: number;
      /** The version of kuraa it runs, as released (`0.10.0`); none from a build that is not one (pnpm dev). */
      version?: string;
      /**
       * That it puts each release in place itself (a server run with --auto-update, 0284): a device about to update
       * does not warn of it, as it follows (0293). Only where `version` is said.
       */
      updatesItself?: boolean;
      /**
       * That it knows the workspace's secret, as only a device in it does (0136): a code from the secret for this
       * device to the one it says it to (topics.ts, belongsFor). Not from a device joining, which has none yet.
       */
      belongs?: string;
      /**
       * The key this device's folder had before it took the device's one key (1040), with that key's word for it to
       * the device it says it to (keyBefore.ts): heard as the device it was, though it missed a secret made anew.
       */
      was?: { key: string; signature: string };
      /** An invite link, from a device that joined (or is joining) by one. */
      link?: string;
      /** How it merges (merging.ts, mergeSignature). */
      merges: string;
      /** How it works out who leads a room's session (ROOM_PROTOCOL); none: 1. */
      rooms?: number;
      /**
       * Which signed membership records it holds (records.ts: who is in, who was
       * removed, links revoked or used, people), as one hash (node.ts, digestOf):
       * a device that holds others asks for what it lacks (want). Only to a device
       * it is paired with: empty to one it does not know yet, which, if it has
       * shown it knows the secret, then sends what shows it is in (proof, 0136).
       */
      digest: string;
      /** Its branches: name → commit (a device fetches only when it lacks one). */
      heads?: Record<string, string>;
      /** The number on what it says of its refs here (refsSeqNow, 1000 A6): with its heads, to a device it is paired with. */
      refsSeq?: number;
      /**
       * That it serves packs of its own (packs.ts, 0227: `kuraa-pack` streams), as well as `git upload-pack`: a device
       * that fetches by packs may fetch from it so. Only to a device it is paired with.
       */
      packs?: number;
      /**
       * What it offers to do (0368, offers.ts): the kinds of work it can do, and for whom. Only to a device it is paired
       * with; said again when it changes. None: it offers nothing (an older release). Sent as offers.ts's `Offer`s;
       * kept as it bounds them (heardOffers), and read by the kinds of work known here (readOffers).
       */
      offers?: unknown[];
      /**
       * Where it can be woken (0400): a wake relay and its token there, said by a phone the system puts to sleep. Only to
       * a device it is paired with; none: it is not woken (a computer, or a phone with no relay). Taken as wake.ts
       * reads it (readWake).
       */
      wake?: unknown;
      /** The tips of the spaces the receiving device's person may read (`<id>/<branch>` → commit), 0066. */
      spaces?: Record<string, string>;
      /** The device data it has, its own and other members' (deviceData.ts): `<shelf>/<device key>` → commit. Only to a device it is paired with. */
      data?: Record<string, string>;
      /** Its sealed refs (0868), of the spaces whose chains the other holds: `<space>/<device key>` → commit. Only to a device it is paired with. */
      sealed?: Record<string, string>;
      /** The key of the relay it offers members (relay.ts): only to a device it is paired with. */
      relay?: string;
      /** Its relay is on a public address (anyone can reach it): the best kind. */
      relayPublic?: boolean;
      /** Relays named in its settings, shared with the members. */
      relays?: string[];
      /** Where it takes TCP (a server, tcp.ts): `host:port`. */
      tcp?: string[];
      /** Its DHT node, to start from (a server): `host:port`. */
      dht?: string;
      /**
       * To a device that may not know it is in (0072): the records that show it
       * is, each signed in itself: its person's key events, the key it signs
       * with, that key vouched for, and of the policy operations that key
       * signed, its joins alone (0136). Only in a hello of its own, sent once to
       * a device whose hello showed it knows the secret and said it did not know
       * this one (an empty digest): never in the first, which goes before
       * anything is heard.
       */
      proof?: unknown[];
      /**
       * A device joining by a link: the signing key its join will be signed with (the device letting it in says so:
       * policy.ts, admit). And one that joined by it (0136), to a member that has not said it holds its join.
       */
      signer?: string;
      /**
       * And (0121) the link's own key's word that this signing key is its holder's
       * (invite.ts, linkProofFor): the link shown lacks the key's secret half, so
       * a device it is shown to cannot join by it with a key of its own.
       */
      linkProof?: string;
      /**
       * And (0654) the signing key's own word that it joins from this device (invite.ts, holderProofFor): the link's
       * key's word, shown to whomever a joining device reaches, lets no one else in from a key of their own.
       */
      holderProof?: string;
    }
  /** The answer to a joining device: what it needs to set itself up, and the records (the joining device checks who welcomed it by them). */
  | {
      type: 'welcome';
      name: string;
      members: { key: string; name: string }[];
      branch: string;
      records: unknown[];
      /** The workspace's secret: the link does not carry it (0050). */
      secret?: string;
      /** The word of the device welcoming that it let this one in by its link (1054), for its join to carry. */
      letIn?: { by: string; at: number; sig: string };
      /**
       * Its records go on in this many records messages after it (0615): one message holds only so much (MAX_FRAME).
       * None: all are here. A device of a release before takes those after as any records.
       */
      parts?: number;
    }
  /** This device's branches changed, to these (name → commit): fetch them, unless this device has them already. */
  | { type: 'refs'; heads?: Record<string, string>; data?: Record<string, string>; spaces?: Record<string, string>; sealed?: Record<string, string>; refsSeq?: number }
  /** Signed membership records the other device lacks: just taken or made here, or asked for (want); `unheld`: policy operations asked for (ops) that it does not hold. */
  | { type: 'records'; records: unknown[]; unheld?: string[] }
  /** Asking for policy operations that commits it sent name (gate.ts): sent those it holds, and told of those it does not (records, unheld). */
  | { type: 'ops'; ids: string[] }
  /** Asking for the records this device lacks: it says which it has (each by the start of the hash of what it says, records.ts, shortKey). */
  | { type: 'want'; have: string[]; /** It answers a want of the other end's: not answered with another (0071). */ reply?: boolean }
  /**
   * Which other workspaces this device's computer is in, each as a code from its
   * secret and this computer's device in it, hidden by the same (node.ts, sayAlso).
   */
  | { type: 'also'; entries: { t: string; k: string }[] }
  /** The devices of the workspace this one is connected to now: sent whenever that changes (node.ts, reach). */
  | { type: 'present'; keys: string[] }
  /** How a server stands (0121), to the members it is connected to, now and then: the room left on its disk, when it last took in work. */
  | { type: 'health'; freeBytes?: number; lastFetch?: number; lowOnSpace?: boolean; web?: string; /** A sealed workspace's server's (0849, 0868): each device's chain of its history it holds, by the device's key. */ chains?: Record<string, string> }
  /**
   * Asking a device that offers it to do some work for this one (0368, work.ts): what is asked under its kind's name
   * (`run`: a chunk run, run-work.ts). Named, never code to run as such: the device doing it runs the code only where
   * its own copy of the document holds it.
   */
  | { type: 'work'; id: string; [kind: string]: unknown }
  /** The answer (0368): taken (the record of it there: the run as it was queued) or not, and why. */
  | { type: 'worked'; id: string; ok: boolean; why?: string; record?: unknown }
  /** Stop what is done for a document that this device asked for (0368). */
  | { type: 'work-stop'; path: string }
  /** What this device asked for under an id is no longer wanted (1000 A11): it gave up waiting, and may ask another. Of any kind of work. */
  | { type: 'work-unwanted'; id: string }
  /** A server device asking a computer of its person's for their workspaces (0467, yoursAsk.ts): signed by a present key. */
  | { type: 'yours'; id: string; ask: unknown }
  /** The answer (0467): what was asked, or why not. */
  | { type: 'yours-answer'; id: string; ok: boolean; why?: string; answer?: unknown }
  /**
   * Told to go: why, in words for a log, and (1054) as a code where the device told is to do something by it
   * (RefusalCode), which no device reads from the words.
   */
  | { type: 'bye'; reason: string; code?: string }
  /** Rooms: what this device has open, and changes to them (see rooms.ts). */
  | { type: 'room'; [k: string]: unknown }
  /** A component's device data as it happens (deviceData.ts): only on its own channel. */
  | { type: 'data'; shelf: string; frame: DataFrame }
  /**
   * Space keys (0073, spaceKeyring.ts), only to a device whose person reads the space: what this one holds of each (a
   * hash, `have`; `reply`: answering the other's, not answered again), or the records where the other's differ.
   */
  | { type: 'space-keys'; have?: Record<string, string>; records?: unknown[]; reply?: boolean }
  /**
   * Pack logs (0073, sealedPacks.ts), only to a device whose person reads the space: each bound to its device by its signed
   * word. `held` (0868, step 7): those this device let go of, each with the chain that holds its work.
   */
  | { type: 'pack-logs'; logs: unknown[]; held?: unknown[] };

/** A ref's name as git allows one: no control characters, spaces or what git refuses. */
const refName = z.string().refine((name) => !!name && name.length <= 1000 && !name.includes('..') && !name.startsWith('-') && !name.startsWith('/') && !name.endsWith('/')
  && !name.endsWith('.lock') && !name.includes('//') && !name.includes('@{') && !/[\x00-\x20\x7f~^:?*[\\]/.test(name));
const heads = z.record(refName, commit);
/** A shelf (its component's id) and a device's key. */
const shelfKey = z.string().regex(new RegExp(`^${CHANNEL_NAME}/[0-9a-f]{64}$`));
const data = z.record(shelfKey, commit);
/** More entries than any device has (each is checked, so counted first). */
const tooMany = (v: unknown) => !!v && typeof v === 'object' && Object.keys(v).length > 10_000;

/** Branches as a device says they are, checked: name → commit; null if they are not. */
export const readHeads = (v: unknown): Record<string, string> | null => (tooMany(v) ? null : parsed(heads, v));

/** Device data as a device says it has it, checked: `<shelf>/<device key>` → commit; null if not said, or not so. */
export const readData = (v: unknown): Record<string, string> | null => (tooMany(v) ? null : parsed(data, v));

let lastRefsSeq = 0;
/**
 * A number for what this device is about to say of its refs (1000 A6), taken before they are read: higher than any
 * taken before, and not below the time, so a device started again does not go back. A hello made before the refs
 * moved and sent after a `refs` that says where they went then carries the lower number, and is passed over for them
 * (PeerLink.takeRefs), as rooms' views are by their `seq` (rooms.ts).
 */
export function refsSeqNow(): number {
  lastRefsSeq = Math.max(lastRefsSeq + 1, Date.now());
  return lastRefsSeq;
}

/** What a link is made with besides its connection (node.ts). */
/** What went over a device's links, in bytes (0744, 1158): its messages and streams, as they are before the connection seals them. */
export interface Traffic {
  sent: number;
  taken: number;
}

export interface LinkOptions {
  /** Where what goes over this link is counted: the device's, for as long as the node is (1158). None: not counted. */
  traffic?: Traffic;
  /**
   * What the other end may send before it is let in or shows it knows the secret, in bytes (BEFORE_LET_IN; a device
   * joining, which takes its welcome from a device it has not let in yet, JOINING_BEFORE_LET_IN): as it is when each
   * message comes (0970: a link made while the device joined kept a join's allowance after it was in).
   */
  beforeLetIn?: number | (() => number);
  /** Where to say what was not sent, or why the link was closed (0615). */
  log?(m: string): void;
  /** What all the node's links may hold at once (0807): shared by them; none, this link's own. */
  budget?: LinkBudget;
  /**
   * The workspace's tag on this connection (1040, linkTag): part of the name of every channel of the link, so the links
   * of several workspaces go over the one connection two devices have. None: the names alone (a link made by hand).
   */
  tag?: string;
  /**
   * How the link lets go of a connection it shares (1040): called as it closes, in place of destroying the connection,
   * once its own channels are closed. None: the connection is the link's own, and destroyed with it.
   */
  release?(): void;
}

/**
 * A workspace's tag on the connection between two devices (1040): from its id and both their keys, the same at both
 * ends, so each workspace the two share has channels of its own on the one connection, and a device told a tag learns
 * of a workspace only what it knew (its id).
 */
export function linkTag(workspace: string, a: string, b: string): string {
  const [low, high] = a < b ? [a, b] : [b, a];
  return hashing('sha256').update(`kuraa link\0${workspace}\0${low}\0${high}`).digest('hex').slice(0, 32);
}

export class PeerLink extends LinkLife {
  readonly key: string;
  /** The workspace's tag on the connection (LinkOptions.tag), in every channel's name. */
  private readonly tag: string;
  private readonly release: (() => void) | null;
  private readonly traffic: Traffic;
  /** Every channel of the link open now: closed with it where the connection is shared (close). */
  private readonly channels = new Set<Channel>();
  /** A channel's name on this connection: the protocol's, and the workspace's tag. */
  private named(protocol: string): string {
    return this.tag ? `${protocol}/${this.tag}` : protocol;
  }
  private readonly mux: Protomux;
  private readonly control: Channel;
  private readonly send_: Message<unknown>;
  /** The rooms and data channels, opened once the other end is let in (0615): none before. */
  private rooms: Channel | null = null;
  private sendFrame: Message<RoomFrame> | null = null;
  private dataChannel: Channel | null = null;
  private sendDataFrame: Message<RoomFrame> | null = null;
  /** Resolved once the other end is let in (or the link closed): its rooms and data channels wait for it (pair). */
  private openTheirs!: () => void;
  private readonly whenLetIn = new Promise<void>((resolve) => (this.openTheirs = resolve));
  /** Resolved once the other end has let this one in (letInThere), or the link closed. */
  private theyLetIn!: () => void;
  private readonly whenLetInThere = new Promise<void>((resolve) => (this.theyLetIn = resolve));
  /**
   * The other end has let this device in (0901): the rooms channel open at both ends, as every release since 0615 opens
   * it there as it lets a device in. Streams this device opens wait for it (LET_IN_THERE_MS).
   */
  letInThere = false;
  private readonly listeners = new Set<(m: ControlMessage, bytes: number) => void>();
  private gitHandler: ((service: string, protocol: string, stream: Duplex) => void) | null = null;
  private tunnelHandler: ((ask: TunnelAsk, stream: Duplex) => void) | null = null;
  private workHandler: ((ask: Record<string, unknown>, stream: Duplex) => void) | null = null;

  /** Let in, its hello accepted (LinkLife): its rooms and data channels are opened then (0615). */
  override letIn(): boolean {
    const was = this.state.at === 'in';
    const now = super.letIn();
    if (now && !was) this.openChannels();
    return now;
  }

  /** The name it goes by here: its remote's name. */
  remote: string | null = null;
  hello: Extract<ControlMessage, { type: 'hello' }> | null = null;
  /** Its hello showed it knows the workspace's secret (0136): it may be told who this device is. */
  belongs = false;
  /** This device has sent it the hello with its proof (0136): once on a link. */
  proved = false;
  /** The devices of the workspace the other end says it is connected to. */
  present = new Set<string>();

  /**
   * Where the other end is reached, for the log: the address and port this connection goes to, and over what. Over
   * UDP through a relay, the address is the relay's; on the local network, the device's own; else its router's
   * (0921: how a device met another, told apart in the network sim and in the field).
   */
  get way(): string {
    const raw = (this.conn as { rawStream?: { remoteHost?: string; remoteAddress?: string; remotePort?: number } }).rawStream;
    if (raw?.remoteHost) return `${raw.remoteHost}:${raw.remotePort}, UDP`;
    if (raw?.remoteAddress) return `${raw.remoteAddress}:${raw.remotePort}, TCP`;
    return '';
  }
  /** This device's hello to it, sent (node.ts): what this device says on the link comes after it. */
  said: Promise<void> = Promise.resolve();
  /** Its branches as it last said (name → commit); null: not said, so fetched to know. */
  heads: Record<string, string> | null = null;
  /** The tips of its spaces this device's person may read, as it last said (0066). */
  spaces: Record<string, string> | null = null;
  /** The device data it has, as it last said (`<shelf>/<device key>` → commit); null: not said. */
  data: Record<string, string> | null = null;
  /** Its sealed refs as it last said (0868: `<space>/<device key>` → commit); null: not said. */
  sealed: Record<string, string> | null = null;
  /** The number on what it last said of its refs, the highest heard (1000 A6); null: none said (a release before). */
  refsSeq: number | null = null;

  /** Whether what it says of its refs under this number is older than what it said before (1000 A6). */
  refsOlder(seq: number | undefined): boolean {
    return seq !== undefined && this.refsSeq !== null && seq < this.refsSeq;
  }

  /**
   * What it says of its refs (a hello or `refs`) taken as where they are, unless it said newer before (1000 A6): a hello
   * made before its refs moved can come after the `refs` that says where they went. One without a number (a release
   * before) is taken as now. Whether it was taken.
   */
  takeRefs(m: { heads?: unknown; spaces?: unknown; data?: unknown; sealed?: unknown; refsSeq?: number }): boolean {
    if (this.refsOlder(m.refsSeq)) return false;
    this.heads = readHeads(m.heads);
    this.spaces = readHeads(m.spaces);
    this.data = readData(m.data);
    this.sealed = readHeads(m.sealed);
    if (m.refsSeq !== undefined) this.refsSeq = m.refsSeq;
    return true;
  }
  /** How it stands, a server, as it last said (0121); null: not said. */
  health: ServerHealth | null = null;
  /** A sealed workspace's server's, as it last said with its health (0849, 0868): the commit of each device's chain of the workspace's history it holds; null, never said. */
  heldChains: Map<string, string> | null = null;
  /** When the link was made: one never let in is closed after a while (node.ts). */
  readonly opened = Date.now();
  /** Streams the other end has open on this link now (git, tunnels): at most MAX_STREAMS. */
  private streams = 0;
  /** Streams this device has open on this link now (fetches, work asked for): said where the link is replaced (0901). */
  private mine = 0;

  /** Streams open on this link now, either end's. */
  get openStreams(): number {
    return this.streams + this.mine;
  }
  /** The data channel is backed up: large frames wait for the data ref (sendData). */
  private dataBacked = false;
  /** Sent while the connection was backed up and not yet written, in bytes: at most MAX_BACKLOG. */
  private backlog = 0;
  /** The encodings of what is sent, each saying how large its last message was (backlog), and of what comes (taking). */
  private readonly sizes = { control: measured(c.json, (n) => this.taking(n)), rooms: measured(roomFrame, (n) => this.taking(n)), data: measured(roomFrame, (n) => this.taking(n)) };
  /** What the other end has sent before it was let in, in bytes (BEFORE_LET_IN). */
  private before = 0;
  private readonly beforeLetIn: () => number;
  private readonly log: (m: string) => void;
  /** What all the node's links hold at once (0807). */
  private readonly budget: LinkBudget;
  /** The size of the message coming, as it came (taking), for the one delivered next (deliver). */
  private coming = 0;
  /** Messages from the other end not of their shape (deliver), dropped. */
  private malformed = 0;
  /** Messages from the other end waiting to be taken (serve), their bytes, and the last of them. */
  private waiting = 0;
  private waitingBytes = 0;
  private inbox: Promise<void> = Promise.resolve();
  /** The connection is read no more until the messages waiting are fewer (HOLD_AT). */
  private held = false;

  constructor(readonly conn: SwarmConnection, private readonly onClose: () => void, o: LinkOptions = {}) {
    super();
    this.key = conn.remotePublicKey.toString('hex');
    this.tag = o.tag ?? '';
    this.traffic = o.traffic ?? { sent: 0, taken: 0 };
    this.release = o.release ?? null;
    const most = o.beforeLetIn ?? BEFORE_LET_IN;
    this.beforeLetIn = typeof most === 'function' ? most : () => most;
    this.log = o.log ?? (() => undefined);
    this.budget = o.budget ?? new LinkBudget();
    this.budget.links.add(this);
    this.mux = Protomux.from(conn);
    // Written out: nothing waits (backlog). Every channel is told, as they share the connection.
    this.control = this.mux.createChannel({ protocol: this.named(CONTROL), onclose: () => this.close(), ondrain: () => this.setBacklog(0) })!;
    this.send_ = this.control.addMessage({
      encoding: this.sizes.control,
      // Room and data messages come only on their own channels.
      onmessage: (m) => {
        const type = (m as ControlMessage | null)?.type;
        if (type !== 'room' && type !== 'data') this.deliver(m as ControlMessage);
      },
    });
    this.control.open();
    // Rooms and device data only with a device let in (0615), as streams are (below): opened at the other end first, the
    // channel waits here, what comes on it held unread (protomux, as for any channel not yet opened at one end), and
    // is taken once the device is let in, as it was sent; never let in, none of it is.
    this.mux.pair({ protocol: this.named(ROOMS) }, () => this.whenLetIn);
    this.mux.pair({ protocol: this.named(DATA) }, () => this.whenLetIn);
    // Streams only from a device let in (0136): opened for anyone, each took up to GIT_OVERRUN of what it was sent before
    // any request came to be refused (node.ts, serveGit, tunnelAsked), so a stranger had a device hold MAX_STREAMS times
    // that for as long as it was given to say hello. Not opened here, the channel is closed at the other end (protomux).
    this.mux.pair({ protocol: this.named(GIT) }, (id) => this.acceptGit(id));
    this.mux.pair({ protocol: this.named(TUNNEL) }, (id) => {
      if (id && this.accepted && this.streams < MAX_STREAMS) this.byteChannel(TUNNEL, id, null, true);
    });
    this.mux.pair({ protocol: this.named(WORK) }, (id) => {
      if (id && this.accepted && this.streams < MAX_STREAMS) this.byteChannel(WORK, id, null, true);
    });
    conn.on('error', this.gone);
    conn.on('close', this.gone);
  }

  /** The connection gone: so is the link. */
  private readonly gone = () => this.close();

  send(m: ControlMessage): void {
    if (!this.closed) this.sending(() => this.send_.send(m), this.sizes.control, m.type);
  }

  /** The rooms and data channels, opened as the other end is let in (accepted). */
  private openChannels(): void {
    this.rooms = this.mux.createChannel({
      protocol: this.named(ROOMS),
      onopen: () => {
        this.letInThere = true;
        this.theyLetIn();
      },
    });
    this.dataChannel = this.mux.createChannel({ protocol: this.named(DATA), ondrain: () => void (this.dataBacked = false) });
    // The connection gone already: none.
    if (this.rooms) {
      this.sendFrame = this.rooms.addMessage({ encoding: this.sizes.rooms, onmessage: (f) => this.receiveFrame(f) });
      this.rooms.open();
    }
    if (this.dataChannel) {
      this.sendDataFrame = this.dataChannel.addMessage({
        encoding: this.sizes.data,
        // Its fields and bytes, as a message of its kind (checked as any is, deliver).
        onmessage: (f) => {
          const m = f?.meta as { shelf?: unknown; frame?: unknown } | null;
          this.deliver({ type: 'data', shelf: m?.shelf, frame: { meta: m?.frame, data: f?.data } });
        },
      });
      this.dataChannel.open();
    }
    this.openTheirs();
  }

  /**
   * A message coming, of `bytes`, before it is parsed: from a device not let in, nor shown to know the workspace's
   * secret, counted, and past BEFORE_LET_IN the link is closed, the message unparsed (0615).
   */
  private taking(bytes: number): void {
    this.coming = bytes;
    this.traffic.taken += bytes;
    if (this.accepted || this.belongs || this.closed) return;
    this.before += bytes;
    const most = this.beforeLetIn();
    if (this.before <= most) return;
    this.log(`peers: ${this.key.slice(0, 8)}… sent more than ${Math.round(most / 1024)} KB before it was let in; closed`);
    this.close();
    // Not parsed (protomux, which ends the connection, closed already).
    throw new Error('sent too much before it was let in');
  }

  /** Send, unless the message is too large to (MAX_FRAME): then said, not sent, and the link kept (0615). */
  private sending(send: () => boolean, size: { last: number }, what: string): void {
    let drained: boolean;
    try {
      drained = send();
    } catch (e) {
      if (!(e instanceof TooLarge)) throw e;
      this.log(`peers: a ${what} message to ${this.key.slice(0, 8)}… was not sent: at ${e.message} it is larger than a connection carries`);
      return;
    }
    this.sent(drained, size);
  }

  /**
   * A message was sent: if the connection is backed up, it waits to be written, and counts towards what may
   * (MAX_BACKLOG); past that the link is closed. Written out (drained), nothing waits.
   */
  private sent(drained: boolean, size: { last: number }): void {
    this.traffic.sent += size.last;
    if (drained) return this.setBacklog(0);
    this.setBacklog(this.backlog + size.last);
    if (this.backlog > MAX_BACKLOG) return this.close();
    // The node's links together past what they may hold (0807): the one not reading the most of it is closed.
    if (this.budget.backlog > this.budget.most.backlog) this.overBudget('backlog', 'not reading what it is sent');
  }

  /** What waits on this link to be written to the other end (`backlog`), or to be taken from it (`waiting`), in bytes. */
  holding(what: 'backlog' | 'waiting'): number {
    return what === 'backlog' ? this.backlog : this.waitingBytes;
  }

  private setBacklog(n: number): void {
    if (!this.closed) this.budget.backlog += n - this.backlog;
    this.backlog = n;
  }

  /** Taken (or let go of): no longer waiting, here or in the node's budget. */
  private unwait(bytes: number): void {
    this.waitingBytes -= bytes;
    if (!this.closed) this.budget.waiting -= bytes;
  }

  /** The node's links together hold more than they may (0807): the link holding the most of it is closed, said in the log. */
  private overBudget(what: 'backlog' | 'waiting', why: string): void {
    const most = this.budget.largest(what);
    if (!most) return;
    this.log(`peers: ${most.key.slice(0, 8)}… ${why}, with ${Math.round(most.holding(what) / 1024 / 1024)} MB of what this device's links may hold at once; closed`);
    most.close();
  }

  /** Whether its connection is read (not held: HOLD_AT, HOLD_BYTES, and the node's, 0807). */
  get reading(): boolean {
    return !this.held;
  }

  /** Read no more until what waits is taken (HOLD_AT, HOLD_BYTES; and the node's, 0807). */
  private hold(): void {
    if (this.held || this.closed) return;
    this.held = true;
    this.conn.pause();
  }

  /**
   * Send a message about rooms, on the rooms channel: its fields that are bytes
   * (Yjs updates, state vectors) go as they are. Both channels share one
   * connection, so messages arrive in the order sent.
   */
  sendRoom(m: RoomMessage): void {
    const frame = this.sendFrame;
    if (this.closed || !frame) return;
    const meta: RoomFrame['meta'] = {};
    const bin: string[] = [];
    const data: Buffer[] = [];
    for (const [k, v] of Object.entries(m)) {
      if (v instanceof Uint8Array) {
        bin.push(k);
        data.push(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
      } else meta[k] = v;
    }
    this.sending(() => frame.send({ meta: { ...meta, bin }, data }), this.sizes.rooms, `room ${typeof m.op === 'string' ? m.op : ''}`.trim());
  }

  /** Whether the other end takes device data as it happens: it runs a kuraa that has opened its channel. */
  get takesData(): boolean {
    return !this.closed && !!this.dataChannel?.opened;
  }

  /** Send a component's message (deviceData.ts), if the other end takes them; returns whether it was sent. */
  sendData(shelf: string, f: DataFrame): boolean {
    const frame = this.sendDataFrame;
    if (!this.takesData || !frame) return false;
    // A slow connection (a relay, a tunnel): bytes are not piled up in memory for it; they come with the data ref.
    if (this.dataBacked && f.data.reduce((n, b) => n + b.length, 0) > DATA_BACKED_UP_BYTES) return false;
    let sent = false;
    this.sending(() => {
      const drained = frame.send({ meta: { shelf, frame: f.meta }, data: f.data });
      sent = true;
      if (!drained) this.dataBacked = true;
      return drained;
    }, this.sizes.data, `${shelf} data`);
    return sent;
  }

  private receiveFrame(f: RoomFrame): void {
    if (!f || !f.meta || typeof f.meta !== 'object' || !Array.isArray(f.data)) return;
    const { bin = [], ...m } = f.meta;
    if (!Array.isArray(bin)) return;
    bin.forEach((k, i) => {
      if (typeof k === 'string') m[k] = f.data[i] ?? Buffer.alloc(0);
    });
    this.deliver({ ...m, type: 'room' });
  }

  /**
   * A message from the other end, as it came: checked against the schema of its kind (messages.ts, 0613 2D), and
   * taken only if it is of it. One not of it is dropped, and said in the log (the first few from a link); one of a
   * kind not known here (a later release's), dropped without a word.
   */
  private deliver(v: unknown): void {
    const bytes = this.coming;
    this.coming = 0;
    // Closed (turned away, replaced, let go of): nothing more it says is taken.
    if (this.closed) return;
    // Held: read again once the messages waiting are fewer (serve). Protomux resumes reading for its own reasons (a
    // channel's messages it held until the channel opened), so held again here.
    if (this.held) this.conn.pause();
    const checked = checkMessage(v);
    if ('why' in checked) {
      if (++this.malformed <= SAY_MALFORMED) {
        const kind = `${String((v as { type?: unknown }).type)}${(v as { type?: unknown }).type === 'room' ? ` ${String((v as { op?: unknown }).op)}` : ''}`.slice(0, 60);
        this.log(`peers: a ${kind} message from ${this.key.slice(0, 8)}… is not of its shape (${checked.why}): dropped${this.malformed === SAY_MALFORMED ? ' (more from it not said)' : ''}`);
      }
      return;
    }
    if (!('m' in checked)) return;
    for (const fn of this.listeners) fn(checked.m, bytes);
  }

  /**
   * Take what the other end says one message at a time, in the order sent (node.ts): a room message never overtakes the
   * hello before it. Messages waiting past HOLD_AT, the connection is read no more until they are half as many, so a
   * device sending faster than they are taken waits, rather than piling them up here; past MAX_WAITING the link is
   * closed. Once it is, none still waiting is taken. `failed`: what went wrong taking one.
   */
  serve(fn: (m: ControlMessage) => Promise<void>, failed: (e: Error) => void): void {
    this.onMessage((m, bytes) => this.queue(() => fn(m), failed, bytes));
  }

  /**
   * Something to do in turn with the messages taken (serve): after those before it, before those after. `bytes`: the
   * message's, as it came, held here until it is taken (HOLD_BYTES).
   */
  queue(fn: () => Promise<void>, failed: (e: Error) => void = () => undefined, bytes = 0): void {
    if (this.closed) return;
    this.waitingBytes += bytes;
    this.budget.waiting += bytes;
    if (++this.waiting > MAX_WAITING || this.waitingBytes > MAX_WAITING_BYTES) return this.close();
    if (this.waiting >= HOLD_AT || this.waitingBytes >= HOLD_BYTES) this.hold();
    // The node's links together (0807): past what may wait at once, the one with the most closed; past what may wait
    // read, the one with the most still read is read no more, until it has less (and, if more comes, the next).
    if (this.budget.waiting > this.budget.most.waiting) this.overBudget('waiting', 'sent more than is taken');
    else if (this.budget.waiting >= this.budget.most.hold) this.budget.largest('waiting', (l) => l.reading && l.holding('waiting') > 0)?.hold();
    if (this.closed) return;
    this.inbox = this.inbox
      .then(() => (this.closed ? undefined : fn()))
      .catch(failed)
      .then(() => {
        this.waiting--;
        this.unwait(bytes);
        if (!this.held || this.waiting > HOLD_AT / 2 || this.waitingBytes > HOLD_BYTES / 2) return;
        // Held for the node's links together: until they hold half as much, or this one holds nothing.
        if (this.budget.waiting > this.budget.most.hold / 2 && this.waitingBytes > 0) return;
        this.held = false;
        if (!this.closed) this.conn.resume();
      });
  }

  /**
   * Something done in the link's turn, as a message is (queue), waited for: done once it is, or the link is closed and it
   * was not. What goes wrong in it is `failed`'s.
   */
  turn(fn: () => Promise<void>, failed: (e: Error) => void): Promise<void> {
    this.queue(fn, failed);
    return this.inbox;
  }

  onMessage(fn: (m: ControlMessage, bytes: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Answer git requests from the other end (it fetching from this device). */
  onGit(fn: (service: string, protocol: string, stream: Duplex) => void): void {
    this.gitHandler = fn;
  }

  /**
   * Once the other end has let this device in (letInThere), the link has closed, or LET_IN_THERE_MS have gone by: what a
   * stream this device opens waits for (0901).
   */
  answering(ms = LET_IN_THERE_MS): Promise<void> {
    if (this.letInThere || this.closed) return Promise.resolve();
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([this.whenLetInThere, new Promise<void>((r) => (timer = setTimeout(r, ms)))]).finally(() => clearTimeout(timer));
  }

  /** Once the other end has let this device in (letInThere), or the link has closed: however long that takes. */
  theyLetInHere(): Promise<void> {
    return this.whenLetInThere;
  }

  /** A stream to a git service on the other device: `git-upload-pack`. */
  openGit(service: string, protocol: string): Duplex {
    return this.byteChannel(GIT, randomBytes(16), { service, protocol });
  }

  private acceptGit(id: Buffer | null): void {
    if (!id || !this.accepted || this.streams >= MAX_STREAMS) return;
    this.byteChannel(GIT, id, null, true);
  }

  /** Answer tunnels the other end asks for (node.ts). */
  onTunnel(fn: (ask: TunnelAsk, stream: Duplex) => void): void {
    this.tunnelHandler = fn;
  }

  /** A stream carrying a connection from device `from` to device `to`, through (or to) the other end. */
  openTunnel(ask: TunnelAsk): Duplex {
    return this.byteChannel(TUNNEL, randomBytes(16), ask);
  }

  /** Answer work the other end asks for over a stream (node.ts, work.ts: 0368). */
  onWork(fn: (ask: Record<string, unknown>, stream: Duplex) => void): void {
    this.workHandler = fn;
  }

  /** A stream asking the other end for work whose result is a file (0368): `ask` first, its answer then read from it. */
  openWork(ask: Record<string, unknown>): Duplex {
    return this.byteChannel(WORK, randomBytes(16), ask);
  }

  /**
   * A stream over its own channel (git, a tunnel); the opening side sends what it asks for
   * first. Each end tells the other how much it has taken (ack), and a writer
   * waits while a window's worth is not yet taken, as it waits while the
   * connection is backed up: a fast writer (git upload-pack sending a large
   * pack) cannot pile a pack up in memory, here or at a slow reader there.
   */
  private byteChannel(protocol: string, id: Buffer, ask: object | null, incoming = false): Duplex {
    if (incoming) this.streams++;
    let counted = incoming;
    // The channel's messages, made once the channel is (the stream needs them first).
    const msg = {} as { data: Message<Buffer>; end: Message<Buffer>; ack: Message<number> };
    let ended = false;
    let waiting: (() => void) | null = null;
    /** Sent and not yet taken there; the connection backed up. */
    let inflight = 0;
    let backedUp = false;
    /** Taken here (pushed to the reader) and not yet said. */
    let unacked = 0;
    const release = () => {
      if (!waiting || (!channel.closed && (backedUp || inflight > GIT_WINDOW))) return;
      const cb = waiting;
      waiting = null;
      cb();
    };
    const ack = () => {
      if (!unacked || channel.closed) return;
      msg.ack.send(unacked);
      unacked = 0;
    };
    // Opened by this device: opened there once the other end has let this one in, or a while has gone by (0901); what
    // is written meanwhile waits (a writable writes one chunk at a time, so one waits at most), as does its end.
    let opened = incoming;
    let held: (() => void) | null = null;
    const once = (fn: () => void) => {
      if (opened) fn();
      else held = fn;
    };
    // A write held for the other end to let this device in: let go of as the channel or the link closes, sending
    // nothing, as one waiting for the window is. Bare's streams (streamx) destroy only once the write under way has
    // ended, so a fetch asked of a device that never let this one in (this device removed) never ended there, and the
    // node closing waited its whole while for it. Ended with no error, though nothing was sent: the writer would take
    // the piece for sent, were the stream not destroyed in the same turn (each caller of letGo does), so none goes on.
    const letGo = () => {
      const h = held;
      held = null;
      h?.();
    };
    const stream = new ChannelStream({
      write: (chunk, cb) => once(() => {
        // In pieces, each waiting for the window as a write does: the other end never has more than a piece past it.
        let at = 0;
        const next = () => {
          if (channel.closed || this.closed) return cb();
          while (at < chunk.length) {
            const piece = chunk.subarray(at, at + GIT_PIECE);
            at += piece.length;
            inflight += piece.length;
            this.traffic.sent += piece.length;
            backedUp = !msg.data.send(piece);
            if (at < chunk.length && (backedUp || inflight > GIT_WINDOW)) {
              waiting = next;
              return;
            }
          }
          waiting = cb;
          release();
        };
        next();
      }),
      final: (cb) => once(() => {
        if (!channel.closed && !this.closed) msg.end.send(Buffer.alloc(0));
        cb();
      }),
      // The reader wants more: say what it has taken, so the other end sends on.
      read: () => ack(),
      destroy: (err, cb) => {
        // Never opened (destroyed while waiting): nothing to close there.
        if (opened) channel.close();
        cb(err);
      },
    });
    const made = this.mux.createChannel({
      protocol: this.named(protocol),
      id,
      ondrain: () => {
        backedUp = false;
        release();
      },
      onclose: () => {
        if (counted) {
          counted = false;
          this.streams--;
        }
        release();
        letGo();
        if (made) this.channels.delete(made);
        if (!ended) stream.push(null);
        stream.destroy();
      },
    });
    // None made (1000 A16): the connection gone, a link closed a moment before (or one of that id open already). The
    // stream ends at once, as one does whose link closes, not thrown at the caller.
    if (!made) {
      if (counted) {
        counted = false;
        this.streams--;
      }
      opened = false;
      stream.destroy();
      return stream;
    }
    const channel = made;
    this.channels.add(channel);
    // One request a channel: protomux delivers a message as often as it is sent, and each request served runs a
    // process (git upload-pack) or opens a connection (a tunnel), which MAX_STREAMS, counting channels, did not bound.
    let asked = false;
    const request = channel.addMessage({
      encoding: c.json,
      onmessage: (m) => {
        if (ask || asked) return void stream.destroy();
        asked = true;
        if (protocol === GIT) {
          const r = m as { service?: unknown; protocol?: unknown };
          // The protocol the other end asks for, as git says it (`version=2`, and the like): passed to nothing else.
          const protocol = typeof r.protocol === 'string' && /^[a-z0-9=:._-]{0,100}$/i.test(r.protocol) ? r.protocol : '';
          if (this.gitHandler && typeof r.service === 'string') this.gitHandler(r.service, protocol, stream);
          else stream.destroy();
        } else if (protocol === WORK) {
          if (this.workHandler && m && typeof m === 'object' && !Array.isArray(m)) this.workHandler(m as Record<string, unknown>, stream);
          else stream.destroy();
        } else {
          const r = m as { to?: unknown; from?: unknown };
          const key = /^[0-9a-f]{64}$/;
          if (this.tunnelHandler && typeof r.to === 'string' && key.test(r.to) && typeof r.from === 'string' && key.test(r.from)) this.tunnelHandler({ to: r.to, from: r.from, ...((m as { also?: unknown }).also === true ? { also: true } : {}), ...(typeof (m as { code?: unknown }).code === 'string' && /^[0-9a-f]{32}$/.test((m as { code: string }).code) ? { code: (m as { code: string }).code } : {}) }, stream);
          else stream.destroy();
        }
      },
    });
    msg.data = channel.addMessage({
      encoding: c.buffer,
      onmessage: (b) => {
        unacked += b.length;
        this.traffic.taken += b.length;
        // Sent past the window (a writer that does not wait for acks): closed, before it piles up here.
        if (unacked > GIT_OVERRUN) return void channel.close();
        // Taken while the reader keeps up; once it does not, said when it reads again (read).
        if (stream.push(b) && unacked >= GIT_WINDOW / 4) ack();
      },
    });
    msg.end = channel.addMessage({
      encoding: c.buffer,
      onmessage: () => {
        ended = true;
        stream.push(null);
      },
    });
    msg.ack = channel.addMessage({
      encoding: c.uint,
      onmessage: (n) => {
        inflight = Math.max(0, inflight - n);
        release();
      },
    });
    if (incoming) {
      channel.open();
      return stream;
    }
    this.mine++;
    stream.once('close', () => this.mine--);
    void this.answering().then(() => {
      if (stream.destroyed) return;
      // The link gone meanwhile: the stream ends, as it would have once opened.
      if (this.closed) {
        letGo();
        return void stream.destroy();
      }
      channel.open();
      opened = true;
      if (ask) request.send(ask);
      const h = held;
      held = null;
      h?.();
    });
    return stream;
  }

  close(): void {
    if (!this.ended()) return;
    this.budget.backlog -= this.backlog;
    this.budget.waiting -= this.waitingBytes;
    this.budget.links.delete(this);
    this.openTheirs();
    this.theyLetIn();
    if (this.release) {
      // The connection is shared (1040): this workspace's channels closed, its names waited on no longer, and its hold
      // on the connection let go of; the other workspaces' links go on.
      const conn = this.conn as unknown as { off?(e: string, fn: () => void): void };
      conn.off?.('error', this.gone);
      conn.off?.('close', this.gone);
      for (const p of [ROOMS, DATA, GIT, TUNNEL, WORK]) this.mux.unpair({ protocol: this.named(p) });
      for (const ch of [this.control, this.rooms, this.dataChannel, ...this.channels]) ch?.close();
      this.channels.clear();
      if (this.held) this.conn.resume();
      this.release();
    } else {
      this.conn.destroy();
    }
    this.onClose();
  }
}
