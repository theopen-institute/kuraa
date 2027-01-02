// Sealed refs, the write side (0868, step 2): each device's sealed packs of a space (its own history, too) are a
// chain of signed commits on a ref of its own, `refs/sealed/<space>/<device key>`, in a bare repository kept for them
// alone, `kuraa/history/sealed.git` in the workspace's git folder. Nothing in it names an object of the history people read, nor
// the other way round, so each is collected, packed and counted on its own (item 1).
//
// A sealed commit (item 3) is a commit as git writes it: its tree an `envelope` (the branches, the commits its pack builds
// on, how many parts follow) and `pack/0001`, `pack/0002`, …, the pack in parts of at most 8 MiB, each sealed by the
// space's epoch key; its parent the ref's last commit; its author the device's key, at time zero; signed by the
// device's signing key now (git's SSH `gpgsig`, signing.ts), so a carrier checks whose it is without opening it.
//
// A **whole pack** (item 7) is a commit with no parent (`Kuraa-Sealed: whole`) holding the whole history: a chain's first,
// and the next once the packs since come to as much as it, and to WHOLE_LEAST at least. The previous whole pack is kept on
// `refs/sealed-before/<space>/<device key>` until the next, that commit alone, as a pack log keeps its older snapshot
// (step 1).
//
// **Collected by what is kept** (0956): git's collection keeps what any ref reaches, and every chain's commits name
// other chains' commits as parents (item 3), so it kept every whole pack any chain ever named (App Testing's: 9 of them
// under each tip, 235 MB where 96 were needed). So the sealed repository is collected by Kuraa: it keeps each chain's own
// line, from its tip back by first parents to its latest whole pack; the previous whole packs on `sealed-before`; and of
// the commits of other chains those name, the lines of those whose chain no ref here holds, or holds behind them. A
// commit of a chain held here that its line has passed (made whole since) goes: that chain's whole pack holds what it
// left. Offered, what is kept is what is served, and a commit's parents are followed only as far as they are here.
//
// **Offering and taking them** (step 3): a device says its sealed refs beside its branches (`sealed` in its hello and
// `refs` messages), and serves the sealed repository on the link (`kuraa-sealed-pack`, packs.ts's protocol) to every
// device let in, as every device of a sealed workspace carries every space (0073, step 6). A fetch is in two parts on one
// stream (item 5), so that a link that breaks loses at most one part:
//
//   asking:   { have: [commit…] }, the tips of the chains it holds
//   serving:  { refs: { <space>/<device>: commit }, objects: [{ type, size }], sizes: { blob: size } }, then the bytes
//             of each object, one after another: the commits its chains have that those do not reach, and their trees,
//             which are small; `sizes`, the size of each blob those commits name, for a first copy to say how far it
//             has come (0927; not said by a release before, nor past SIZES_MOST blobs)
//   asking:   { blobs: [id…] }, as many times as it needs; then { done: true }
//   serving:  { sizes: [size | null] }, then the bytes of each it gives: the first of those asked, in order, until
//             they come to a part (8 MiB), the rest asked again; only blobs of the commits it sent
//
// Each object is kept as it comes, so a fetch broken off is taken up at the blob it broke at. Then each ref not as it is
// here is taken onto `refs/sealed/<space>/<device>` only as *Taking a sealed ref* has it: a fast-forward of what is
// held, or a whole pack (no parent); newer by its signed number; each new commit signed by that device's signing key now,
// as a sealed commit is made, its parts all here; that device's person reading the space now; within what this device
// carries for that device (CARRY_MOST). Who passed it on does not count.
//
// **Reading them** (step 4): a device reads each other device's chain of each space its person reads, from the commit
// after the last it read, or from its whole pack where the chain was made whole since: each envelope and part opened by
// the space's epoch key, bound to where it is, the parts put together into the pack its envelope says, and taken in as
// a pack log's pack is (SealedPacks.takeIn: apart, checked, kept, its branches set on `refs/kuraa/sealed-spaces/<its
// signing key>/<space>/`), from where they are brought into the space as ever (bringing.ts). A pack whose commits it
// builds on are not here yet, or whose epoch does not open here yet, waits, and is read again as more comes. Its own
// chains it does not read: its work is in its history. In such a workspace no pack log is written (SealedPacks).
//
// **Binary files on their own** (step 5, item 6): a binary file of 64 KiB or more (git's test, or the attributes') is
// left out of the pack and sealed by itself, in parts as a pack is, at `large/<two>/<name>/0001` … in the commit's tree,
// its name random and the envelope saying which file each is. A copy already sealed here, by this device or read from
// another's chain, is named again, not sealed again: a whole pack holds each by name only. A reader opens each, checks it
// by its id and writes it into the history before the pack, whose trees name it.
//
// **A whole pack stands on its own** (step 6, item 7): its writer checks so before sealing it, and each reader before
// taking it in, by the pack alone (a quarantine seeing none of the device's objects): one with a hole is not written, or
// not read, and said in Health (refused).
//
// **One full copy, shared** (0868, *One full copy for a space, shared*): a whole pack is a **base**, its message saying its
// generation (`Kuraa-Sealed-Base`) and which chains' work it holds, how far (`Kuraa-Sealed-Holds`). Every other chain
// begins on it: its first own commit (`Kuraa-Sealed: based`) has the base as its first parent, and holds only what its
// device has that the base does not. So a chain's line, by first parents, runs down to its base, and is kept, served,
// fetched and counted with it; a base many chains begin on is one commit, held once. Only a device moves its own chain, to
// the best base here (the highest generation, then the lowest id) it has read and found to stand on its own. A next base
// is made as the packs since the best come to as much as it (item 7), by a device that has read what is here.
//
// **A chain let go of** (step 7, part 4): one whose signer reads its space no more is said, served and taken no more. It
// goes once a base made by someone who reads the space says it holds it all, never by the clock (letGoOfUnread).
//
// **Damage** (sealedDamage.ts): what is kept is looked over, each object read a few at a time (1081). A damaged one is
// taken out, and a chain that lacks one is as one not held: neither said nor served, nor said to be had as others are asked, so that a
// fetch brings what is missing as it brings a new chain. Where none has brought it for a while (MEND_WAIT_MS), a device
// that reads the space seals the work again from its own history: its own chain begun again, or a base made.
import { createReadStream } from 'node:fs';
import { mkdir, open, readdir, rm, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { hashing, randomBytes } from '../base/crypto.js';
import { readIfThere } from '../base/files.js';
import { writePrivate, type KeyPair } from '../base/keys.js';
import { serialQueue } from '../base/serial.js';
import type { Ref, Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { signCommitObject } from '../signing.js';
import { openBlock, sealBlock, type EpochKey } from '../signer.js';
import { splitSignature, sshSigner } from '../signing.js';
import { checkReached } from './objectCheck.js';
import { letGoListFor, type LetGoItem, type WholeCopies } from './letGo.js';
import { endSent, frame, NO_ANSWER, Reader, type PackSource, outgoing } from './packs.js';
import type { PeerLink } from './link.js';
import { CARRY_MOST } from './sealedPacks.js';
import type { CopyProgress } from './copyProgress.js';
import { saidByPeer } from './said.js';
import { PerDevice } from './perDevice.js';
import { inState } from '../base/stateFolder.js';
import { readOn, type ReadOn } from './readOn.js';
import { type Damaged, damagedIn, lacksOf, readDamaged, SEALED_REFS, takeOut, writeDamaged } from './sealedDamage.js';

/** Each device's chain of a space: `<space>/<device key>`. */
export { SEALED_REFS };
/** Each chain's previous whole pack, kept until its next (item 7). */
export const SEALED_BEFORE = 'refs/sealed-before/';
/** The most a pack's part holds (item 3): a link that breaks loses no more than one (step 1: no push came near it). */
export const PART_MOST = 8 * 1024 * 1024;
/** A binary file of this size or more is sealed on its own, not in a pack (item 6): fetched only by those that keep it. */
export const BINARY_ALONE = 64 * 1024;
/**
 * The least the packs since a chain's last whole pack come to before the next (item 7), whatever the whole pack's size:
 * a small history's packs would otherwise make it whole again every few kilobytes, replacing the chain under each
 * fetch (the trial, 2026-12-18). A busy device's week (step 1: about 1.3 MB a day) still comes to one.
 */
export const WHOLE_LEAST = 4 * 1024 * 1024;
/** The pieces a pack is read from its file in, to be taken in (1000 S3). */
const PIECE = 1024 * 1024;
/** A binary file's sealed copy's name: random, so that its place says nothing of the file. */
const COPY = /^[0-9a-f]{32}$/;
/** What a part begins with: the epoch's name, the nonce and the tag. */
const HEAD_BYTES = 32 + 24 + 16;
/** The service the sealed repository is served under on a link, and its protocol's version. */
export const SEALED_PACK_SERVICE = 'kuraa-sealed-pack';
export const SEALED_VERSION = 'sealed=1';
/**
 * The most blobs asked at once. The serving device gives them in order until they come to a part (8 MiB), at least one,
 * and says the sizes of those it gave: a link that breaks loses no more than a part, and small ones come many a round.
 */
export const BLOBS_ASKED = 256;
/** The most blobs whose sizes are said with the commits (0927): past it, none are (a frame is 4 MiB at most). */
const SIZES_MOST = 40_000;
/** The most chains' tips a device says it has. */
const MAX_HAVES = 1024;
/** The most commits and trees a first part brings, and the most one of them may be. */
const MOST_OBJECTS = 200_000;
const MOST_OBJECT_BYTES = 1024 * 1024;
/** A fetch stopped where it would bring more than this device has room for (the disk less 1 GB kept free, or a fetch's most). */
const NO_ROOM = 'more than this device has room for (it keeps 1 GB of its disk free)';
const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const CHAIN = /^([0-9a-f]{32})\/([0-9a-f]{64})$/;
/** How long a fetch of sealed refs may take, and be quiet. */
const FETCH_MS = 10 * 60_000;
const IDLE_MS = 60_000;
/** A fetch closed unanswered is asked again after this (0901), once. */
const AGAIN_MS = 3_000;
/** The sealed repository's folder, in the workspace's git folder's `kuraa`. */
export const SEALED_REPOSITORY = 'sealed.git';
/** How many sets of refs the commits kept are remembered for (keptCommits): a partly sealed workspace's devices each hold some. */
const KEPT_MEMO_MOST = 8;
/** Said by shapeOf where a sealed commit's parts are not all here. */
const PART_NOT_HERE = 'a part of it is not here yet';
/**
 * The sealed repository collected (0956): soon after a whole pack is written or taken here (its chain's old line let go
 * of), no sooner than COLLECT_APART_MS after the last, and once loose objects come to about COLLECT_LOOSE; and as it is
 * first opened where the last was more than COLLECT_EVERY_MS ago, or never, COLLECT_START_MS after.
 */
const COLLECT_SOON_MS = 10_000;
const COLLECT_APART_MS = 10 * 60_000;
const COLLECT_START_MS = 2 * 60_000;
const COLLECT_EVERY_MS = 24 * 60 * 60_000;
const COLLECT_LOOSE = 2048;
/** A loose object not kept, younger than this, left by a collection: a fetch writes each as it comes, before a ref names it. */
const COLLECT_GRACE_MS = 60 * 60_000;

/** A base is made a moment after it is due, at random within this: mostly one device makes it, and the others hear of it first. */
const BASE_WAIT_MS = 5 * 60_000;
/** A base due that could not be made is tried again no sooner than this; meanwhile what is new goes on packs as ever. */
const BASE_APART_MS = 60 * 60_000;

/** How long what a damaged chain lacks is waited for from other devices, before this one seals the work again. */
const MEND_WAIT_MS = 60 * 60_000;
/** Damage met as a chain is served: the whole looked over after this, no sooner than DOUBT_APART_MS after the last time. */
const DOUBT_MS = 10_000;
const DOUBT_APART_MS = 60 * 60_000;

/** What a collection of the sealed repository did (0956): when, what it kept and took away. */
export interface SealedCollected {
  at: number;
  /** The commits kept, and all objects kept. */
  commits: number;
  objects: number;
  dropped: number;
  packed: number;
}

export interface SealedRefsContext {
  /** The workspace's git folder's `kuraa`, where the sealed repository and this device's state of its chains are. */
  stateDir(): string;
  workspace(): string;
  git(): Repository;
  /** The epoch to seal a space's next pack under, and its key (SpaceKeyring.prepare); null where not ready here. */
  epoch(space: string): Promise<{ epoch: string; key: EpochKey } | null>;
  signingKeyNow(): Promise<KeyPair>;
  /** This device's key: its chains' refs are by it, as a rotation does not change it (item 2). */
  myKey(): string;
  log(m: string): void;
  /** A device's signing key now (hex), or null where it is no one's here (Identity.signingKeyOf). */
  signingKeyOf(device: string): Promise<string | null>;
  /** Whether a device's person reads a space now (the everyone-space: everyone in the workspace). */
  reads(device: string, space: string): boolean;
  /**
   * Whether a device that is no one's now had a key once a person's who reads the space still (revoked, or left behind
   * in a recovery), and this device reads the space: a reader takes what such a device sealed while theirs, which
   * reaches it from carriers, and judges each plain commit in it by the cut (*A key cut since*); a carrier does not.
   */
  readOnce(device: string, space: string): Promise<boolean>;
  /**
   * Whether a device's chain of a space is kept here: its person, or whose its key once was, reads the space now, and
   * this device holds the space's chains. Null where that cannot be told now (no policy here yet, a space it does not
   * name, a device not known): the chain is left as it is.
   */
  keeps(device: string, space: string): Promise<boolean | null>;
  /**
   * A fetch given the most it may bring, in bytes: the room on the disk, measured once its turn has come, in the turns
   * fetches of branches take while room is short (transfer.ts, inRoomTurn: 1000 R9).
   */
  inRoomTurn<T>(fetch: (room: number) => Promise<T>): Promise<T>;
  /** The whole copies this device can reach now, for past versions it let go of (0756); null, none. */
  wholeCopies?(): WholeCopies | null;
  /** Its spaces looked at again (append): what one lacked may be here now (lacks). */
  again?(): void;
  /** Its refs moved here (a chain of its written, or another's taken): said to the devices let in. */
  moved(): void;
  /** The most it carries of one device's chains, in bytes (CARRY_MOST, where not said). */
  carryMost?(): number;
  /** The least the packs since a base come to before the next, in bytes (WHOLE_LEAST, where not said). */
  wholeLeast?(): number;
  /** How long after a base is due this device makes it, where no other has (at random within BASE_WAIT_MS, where not said). */
  baseWait?(): number;
  /** Another device's chains taken here (a server says so with its health, 0849). */
  taken?(): void;
  /** Every device let in heard again (heard), as it last said its sealed refs: one may have what a chain here lacks. */
  askAll?(): void;
  /** How long what a damaged chain lacks is waited for (MEND_WAIT_MS, where not said). */
  mendWait?(): number;
  /** A copy waiting for its history (0846): what a fetch brings counted (0927); null while none waits. */
  progress?(): CopyProgress | null;
  /** Whether this device's person reads a space now: its chains are read here (step 4). */
  readsHere(space: string): boolean;
  /** An epoch's key of a space, where it opens here (SpaceKeyring.open); null where not (yet). */
  open(space: string, epoch: string): Promise<EpochKey | null>;
  /**
   * A pack taken into the history as a pack log's is, its branches set on the signer's sealed-spaces refs
   * (SealedPacks.takeIn); `objectsOnly`, none set: a base another's chain begins on, whose own first pack says its branches.
   */
  takeIn(by: string, space: string, envelope: { refs: Record<string, string>; data?: Record<string, string>; builds: string[] }, pack: PackSource, o?: { objectsOnly?: boolean }): Promise<void>;
}

/**
 * How far each chain is read here (step 4): `<space>/<device>` → its last commit read, the key it was signed by, and the
 * commits its pack left the space at (its branches and shelves; `data`, which of them are shelves), which this device's
 * next pack builds on (item 3).
 */
type Read = Record<string, { commit: string; by: string; left?: string[]; data?: Record<string, string>; seq?: number }>;

/** An envelope as opened, checked for its shape; null where it is not one. */
export function readEnvelope(v: unknown): RefEnvelope | null {
  if (!v || typeof v !== 'object') return null;
  const e = v as Partial<RefEnvelope>;
  const ids = (r: unknown): r is Record<string, string> => !!r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((x) => typeof x === 'string' && ID.test(x));
  if (e.v !== 1 || (e.kind !== 'pack' && e.kind !== 'whole' && e.kind !== 'based') || !ids(e.refs) || (e.data !== undefined && !ids(e.data))) return null;
  if (!Array.isArray(e.builds) || !e.builds.every((b) => typeof b === 'string' && ID.test(b)) || (e.kind === 'whole' && e.builds.length)) return null;
  if (!Number.isSafeInteger(e.parts) || e.parts! < 1 || !Number.isSafeInteger(e.bytes) || e.bytes! < 0) return null;
  const large = e.large as unknown;
  if (large !== undefined && (!large || typeof large !== 'object' || Array.isArray(large) || !Object.entries(large).every(([k, n]) => ID.test(k) && typeof n === 'string' && COPY.test(n)))) return null;
  return e as RefEnvelope;
}

/** What a sealed commit's envelope says, sealed as its parts are. */
export interface RefEnvelope {
  v: 1;
  /** `whole`, a base; `based`, a chain's first on a base; `pack`, on the chain's last. */
  kind: 'pack' | 'whole' | 'based';
  /** The space's branches as this pack leaves them. */
  refs: Record<string, string>;
  /** This device's shelves of components' data (the everyone-space's, 0757), as it leaves them. */
  data?: Record<string, string>;
  /** The commits its pack builds on, held by those that read it: none in a whole pack. */
  builds: string[];
  /** How many parts follow (`pack/0001` …), and the pack's bytes. */
  parts: number;
  bytes: number;
  /**
   * The binary files its pack leaves out (item 6), by their id: the name of the sealed copy of each, which its commit's
   * tree holds at `large/<first two of the name>/<name>/0001` …, in parts as a pack is.
   */
  large?: Record<string, string>;
}

/** The sealed copies of a space's binary files held here (its own, and those it read), by the file's id: reused, not sealed again. */
type Copies = Record<string, Record<string, { name: string; tree: string }>>;

/** This device's chain of a space, as it last wrote it. */
interface Chain {
  /** Its last commit: what the ref is at. */
  commit: string;
  refs: Record<string, string>;
  data?: Record<string, string>;
  /** The commit of each other device's chain it last named as a parent (item 3), by the device's key. */
  named?: Record<string, string>;
  /**
   * Its chain as another device held it further (item 8), taken in the place of what was here: read back before the next
   * is written, which begins again. `past`: the number of what was here, where higher.
   */
  back?: string;
  past?: number;
}

type State = Record<string, Chain>;

/**
 * Whole packs refused as not standing on their own (item 7, step 6), by `<space>/<device>`: why, and when. Another's,
 * read no further until its chain moves; this device's own, not written, its chain left where it was.
 */
type Refused = Record<string, { why: string; at: number }>;

/** A whole pack refused, as Health says it: whose chain (this device's own, not written), of which space, why, when. */
export interface RefusedWhole { device: string; space: string; why: string; at: number }

/**
 * A sealed commit's number in its device's chain of the space (`Kuraa-Sealed-Seq`), one more than the commit it follows
 * on its ref, a whole pack's too: signed with it, so that no one passing a chain on can put an older whole pack in the
 * place of a newer (a whole pack is the one move that is not a fast-forward). Null where not said.
 */
export function seqOf(raw: Buffer | null): number | null {
  const m = raw ? /\nKuraa-Sealed-Seq: (\d{1,15})\n/.exec(raw.toString('latin1')) : null;
  return m ? Number(m[1]) : null;
}

/** What a sealed commit says it is: a base (`whole`), a chain's first on one (`based`), or a pack on its last. */
function kindOf(raw: Buffer | null): 'pack' | 'whole' | 'based' | null {
  return (raw && (/\n\nKuraa-Sealed: (pack|whole|based)\n/.exec(raw.toString('latin1'))?.[1] as 'pack' | 'whole' | 'based' | undefined)) ?? null;
}

/** A base's generation, by its message; 0 for a whole pack from before bases were shared, which no other chain begins on. */
function generationOf(raw: Buffer | null): number {
  return Number(/\nKuraa-Sealed-Base: (\d{1,9})\n/.exec(raw?.toString('latin1') ?? '')?.[1] ?? 0);
}

/** The chains whose work a base says it holds, by device: how far, by the number the device signed. */
function heldBy(raw: Buffer | null): Map<string, number> {
  return new Map([...(raw?.toString('latin1') ?? '').matchAll(/\nKuraa-Sealed-Holds: ([0-9a-f]{64}) (\d{1,15})(?=\n)/g)].map((m) => [m[1]!, Number(m[2])]));
}

/** A sealed commit's message, as one is made: what it is, its number, and a base's generation and what it holds. */
const MADE = /\n\nKuraa-Sealed: (?:(?:pack|based)\nKuraa-Sealed-Seq: \d{1,15}\n|whole\nKuraa-Sealed-Seq: \d{1,15}\n(?:Kuraa-Sealed-Base: \d{1,9}\n(?:Kuraa-Sealed-Holds: [0-9a-f]{64} \d{1,15}\n)*)?)$/;

/** A chain's line, summed up: where it ends below, its device's first commit on it, and its packs' bytes since. */
interface Line {
  /** The whole pack its line comes down to: its base, another's or its own. */
  root: string;
  /** Its device's first commit on its line: the root where its own, or its first pack on another's. */
  start: string;
  /** The root's generation (generationOf). */
  generation: number;
  /** The bytes of the packs on the root, binary files aside. */
  since: number;
}

/** Whether a base is better than another (a chain moves to it): of a later generation, or, of the same, of the lower id. */
const better = (a: { root: string; generation: number }, b: { root: string; generation: number }) =>
  a.generation > b.generation || (a.generation === b.generation && a.root < b.root);

/** Where a part or envelope is in its commit's tree, bound into its seal with whose chain it is of which space. */
export function placeOf(workspace: string, space: string, device: string, path: string): Buffer {
  return hashing('sha256').update(`kuraa-sealed-ref\0${workspace}\0${space}\0${device}\0${path}`).digest();
}

/**
 * Where a part of a binary file's sealed copy is, bound into its seal: bound to no device, so that each device's chain
 * may name the one copy (a part moved to another copy is found out as the file's id is checked).
 */
export function copyPlaceOf(workspace: string, space: string, name: string, part: string): Buffer {
  return placeOf(workspace, space, '', `large/${name}/${part}`);
}

/** Bytes sealed by an epoch's key, as a sealed repository holds them: the epoch's name, the nonce, the tag, then the body. */
export function sealedBytes(epoch: { epoch: string; key: EpochKey }, place: Buffer, plain: Buffer): Buffer {
  const name = Buffer.from(epoch.epoch, 'hex');
  if (name.length !== 32) throw new Error('An epoch’s name is 32 bytes');
  const body = Buffer.from(plain);
  const { nonce, tag } = sealBlock(epoch.key, place, body);
  return Buffer.concat([name, nonce, tag, body]);
}

/** The blobs' sizes a serving device said (0927), each a whole number of bytes no larger than a part; null where none. */
function sizesOf(v: unknown): Map<string, number> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = new Map<string, number>();
  for (const [id, n] of Object.entries(v)) {
    if (ID.test(id) && typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= PART_MOST + HEAD_BYTES) out.set(id, n);
  }
  return out;
}

/** `length` bytes of a file from `from`, read until all have come. */
async function readAt(file: FileHandle, from: number, length: number): Promise<Buffer> {
  const out = Buffer.alloc(length);
  for (let got = 0; got < length; ) {
    const { bytesRead } = await file.read(out, got, length - got, from + got);
    if (!bytesRead) throw new Error('a pack shorter than it was written');
    got += bytesRead;
  }
  return out;
}

/** Where a sealed copy of a binary file is in its commit's tree (item 6). */
const copyAt = (name: string) => `large/${name.slice(0, 2)}/${name}`;

/** The commits an envelope leaves the space at: its branches, and its device's shelves. */
const tipsOf = (e: Pick<RefEnvelope, 'refs' | 'data'>) => [...new Set([...Object.values(e.refs), ...Object.values(e.data ?? {})])];

/** A file's id, as git names it. */
const fileId = (bytes: Buffer) => hashing('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

/** A tree object of these entries (each a blob, or a tree where `tree`), in git's order. */
function treeObject(entries: { name: string; oid: string; tree?: boolean }[]): Buffer {
  const key = (e: { name: string; tree?: boolean }) => (e.tree ? `${e.name}/` : e.name);
  const sorted = [...entries].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  return Buffer.concat(sorted.map((e) => Buffer.concat([Buffer.from(`${e.tree ? '40000' : '100644'} ${e.name}\0`), Buffer.from(e.oid, 'hex')])));
}

const same = (a: Record<string, string> = {}, b: Record<string, string> = {}) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

export class SealedRefs {
  private repo: Repository | null = null;
  /** The sealed repository being made: every caller meanwhile waits on the same (two inits at once meet on git's lock). */
  private opening: Promise<Repository> | null = null;
  private readonly writing = serialQueue();
  private state: State | null = null;

  constructor(private readonly ctx: SealedRefsContext) {}

  private get file(): string {
    return inState(this.ctx.stateDir(), 'sealed-refs.json');
  }

  /** The sealed repository, made bare where it is not yet (item 1). */
  async sealed(): Promise<Repository> {
    if (this.repo) return this.repo;
    if (this.closed) throw new Error('the sealed repository is closed');
    this.opening ??= (async () => {
      const dir = inState(this.ctx.stateDir(), SEALED_REPOSITORY);
      await mkdir(dir, { recursive: true });
      const repo = repositoryAt(dir);
      await repo.init(undefined, { bare: true });
      this.damaged = await readDamaged(this.ctx.stateDir());
      this.repo = repo;
      this.mendLater();
      void this.collectOnStart().catch((e: Error) => this.ctx.log(`peers: the sealed repository not collected: ${e.message}`));
      return repo;
    })().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async load(): Promise<State> {
    if (this.state) return this.state;
    const text = await readIfThere(this.file);
    let s: State = {};
    try {
      s = text ? (JSON.parse(text) as State) : {};
    } catch {
      this.ctx.log('peers: this device’s state of its sealed refs could not be read: each chain begins again with a whole pack');
    }
    this.state = s;
    return s;
  }

  /** The ref of this device's chain of a space. */
  refOf(space: string): string {
    return `${SEALED_REFS}${space}/${this.ctx.myKey()}`;
  }

  /**
   * The space's branches (and the everyone-space's shelves) sealed onto this device's chain where they are not where its
   * last commit left them: a pack of what is new since; its first on the space's best base, where it has no chain, or a
   * better base is here than its own; or a base, where the space has none, or the packs since come to as much as it.
   * Its commit, or null where nothing moved or the space's key is not ready here.
   */
  append(space: string, refs: Record<string, string>, data: Record<string, string> = {}): Promise<string | null> {
    return this.writing(async () => {
      // A base due that cannot be made now: what is new goes on a pack as ever, and it is tried again later.
      const tried = this.baseTried.get(space);
      const written = await this.write(space, refs, data, true).catch((e: Error) => {
        if (this.closed || this.baseTried.get(space) === tried) throw e;
        this.ctx.log(`peers: a space's next whole sealed pack not made yet: ${e.message}`);
        return 'no base' as const;
      });
      return written === 'no base' ? (this.write(space, refs, data, false) as Promise<string | null>) : written;
    });
  }

  /** When a base due for a space was last tried. */
  private readonly baseTried = new Map<string, number>();
  /** When this device makes a base due for a space, if no other has by then (baseWait). */
  private readonly baseAt = new Map<string, number>();
  private baseTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly lines = new Map<string, Line>();

  /** A chain's line summed up (Line), from its tip; null where some of it is not here. What was walked is remembered. */
  private async lineAt(sealed: Repository, tip: string): Promise<Line | null> {
    const walked: string[] = [];
    let line: Line | undefined;
    for (let at: string | undefined = tip; at && !(line = this.lines.get(at)); ) {
      const c = await sealed.commit(at);
      if (!c) return null;
      walked.push(at);
      at = c.parents[0];
    }
    for (const c of walked.reverse()) {
      const raw = await sealed.rawCommit(c);
      if (!line) line = { root: c, start: c, generation: generationOf(raw), since: 0 };
      else line = { ...line, since: line.since + (await this.packBytes(sealed, c)), ...(kindOf(raw) === 'based' ? { start: c } : {}) };
      this.lines.set(c, line);
    }
    return line ?? null;
  }

  /** The bytes of a sealed commit's pack, its binary files aside. */
  private async packBytes(sealed: Repository, commit: string): Promise<number> {
    return (await sealed.list(`${commit}:pack`, { sizes: true, mayFail: true })).reduce((n, e) => n + (e.size ?? 0), 0);
  }

  /**
   * The bases a space's chains here begin on, but the chains no one takes any more, best first, each with the bytes of
   * the packs all the chains on it hold since.
   */
  private async basesOf(sealed: Repository, space: string): Promise<{ root: string; generation: number; since: number }[]> {
    const out = new Map<string, { root: string; generation: number; since: number }>();
    for (const { name, oid } of await sealed.refs(`${SEALED_REFS}${space}/`)) {
      if (this.unread.has(name.slice(SEALED_REFS.length))) continue;
      const line = await this.lineAt(sealed, oid);
      if (!line?.generation) continue;
      const held = out.get(line.root);
      out.set(line.root, { root: line.root, generation: line.generation, since: (held?.since ?? 0) + line.since });
    }
    return [...out.values()].sort((a, b) => (better(a, b) ? -1 : 1));
  }

  /** Whether some chain here has more that this device could read now: none that does not open, nor waits for its key. */
  private async readsOn(sealed: Repository, space: string): Promise<boolean> {
    const read = await this.loadRead();
    for (const { name: ref, oid } of await sealed.refs(`${SEALED_REFS}${space}/`)) {
      const name = ref.slice(SEALED_REFS.length);
      if (ref === this.refOf(space) || this.unread.has(name) || this.damaged[name] || this.unreadable.has(oid) || this.keyless.has(name)) continue;
      if (read[name]?.commit !== oid) return true;
    }
    return false;
  }

  /** Whether a base due for a space is to be made now: a while after it came due (baseWait), looked at again then. */
  private baseNow(space: string): boolean {
    const now = Date.now();
    if (now - (this.baseTried.get(space) ?? -Infinity) < BASE_APART_MS) return false;
    const at = this.baseAt.get(space) ?? now + (this.ctx.baseWait?.() ?? Math.random() * BASE_WAIT_MS);
    if (at <= now) return true;
    this.baseAt.set(space, at);
    if (this.baseTimer) clearTimeout(this.baseTimer);
    this.baseTimer = setTimeout(() => this.ctx.again?.(), Math.min(...this.baseAt.values()) - now + 100);
    (this.baseTimer as { unref?: () => void }).unref?.();
    return false;
  }

  /** The chains whose work, all of what this device read of them, is in what `want` reaches: what a base made of it says it holds. */
  private async holding(space: string, want: string[]): Promise<Map<string, number>> {
    const git = this.ctx.git();
    const out = new Map<string, number>();
    for (const [name, r] of Object.entries(await this.loadRead())) {
      const m = CHAIN.exec(name);
      if (!m || m[1] !== space || m[2] === this.ctx.myKey() || !r.left) continue;
      // Read before its number was kept with it: the number its commit says.
      const seq = r.seq ?? seqOf(await (await this.sealed()).rawCommit(r.commit));
      if (seq === null) continue;
      // The shelves of one who reads the space no more count for nothing: no device keeps them (deviceData.ts, adoptNow).
      const shelves = new Set(r.data && (await this.ctx.keeps(m[2]!, space)) === false ? Object.values(r.data) : []);
      let all = true;
      for (const c of r.left) {
        if (shelves.has(c)) continue;
        let reached = want.includes(c);
        for (const w of want) reached ||= await git.isAncestor(c, w).catch(() => false);
        if (!(all = reached)) break;
      }
      if (all) out.set(m[2]!, seq);
    }
    return out;
  }

  /** A chain written (append); 'no base' where only a base was due, and it cannot be made now. */
  private async write(space: string, refs: Record<string, string>, data: Record<string, string>, mayBase: boolean): Promise<string | null | 'no base'> {
    const state = await this.load();
    const sealed = await this.sealed();
    const ref = this.refOf(space);
    const at = await this.tipAt(sealed, ref);
    // Its own state and its ref agree, or the state is set aside: its chain begins again on a base (a device brought
    // back from a backup, or that lost its state).
    const line = at ? await this.lineAt(sealed, at) : null;
    // Damaged: a commit of its line not here waits for another device to bring it; after a while its chain begins again.
    const hurt = this.damaged[`${space}/${this.ctx.myKey()}`];
    if (hurt && !line && !this.waitedOut(hurt)) return null;
    const before = line && state[space]?.commit === at ? state[space] : undefined;
    // Taken from another device, further than it was here (take): what this device wrote there and has no more, in a
    // server's keeping alone perhaps, read back first. What is written now begins again, in its place on every device.
    if (at && state[space]?.back === at && !hurt && !this.unreadable.has(at) && (await this.loadRead())[`${space}/${this.ctx.myKey()}`]?.commit !== at) {
      void this.read().catch((e: Error) => this.ctx.log(`peers: sealed refs not read: ${e.message}`));
      return null;
    }
    // Its chain begun with a signing key this device has no more (1004): removed and signed in again (0433), say. Each
    // commit of a chain is taken only signed by its device's key now, so the others take nothing written onto it: it
    // begins again, by its key now, though nothing moved.
    const fresh = !before || (!!hurt && this.waitedOut(hurt)) || (await this.signedByAnother(sealed, line!.start));
    const bases = await this.basesOf(sealed, space);
    // The best base here it may begin on: read, opened and standing on its own; where it has a chain, better than its own.
    let onto: { root: string; envelope: RefEnvelope } | null = null;
    for (const b of bases) {
      if (!fresh && !better(b, line!)) break;
      const envelope = await this.standing(sealed, space, b.root);
      if (!envelope) continue;
      onto = { root: b.root, envelope };
      break;
    }
    // A base, where there is none to begin on; or as the packs since come to as much as it (item 7), or where it is to
    // stand in for another's chain (standsInByBase), by a device that has read what is here. A whole pack from before bases were shared is none: the first is due at once.
    const least = this.ctx.wholeLeast?.() ?? WHOLE_LEAST;
    const mine = bases.find((b) => b.root === line?.root);
    const due = !onto && !fresh && mayBase
      && (!mine || mine.since >= Math.max(await this.packBytes(sealed, mine.root), least) || (await this.standsInByBase(sealed, space, [...Object.values(refs), ...Object.values(data)])))
      && !(await this.readsOn(sealed, space));
    if (!due) this.baseAt.delete(space);
    const whole = !onto && (fresh || (due && this.baseNow(space)));
    if (before && !fresh && !onto && !whole && same(before.refs, refs) && same(before.data, data)) return null;
    const epoch = await this.ctx.epoch(space);
    if (!epoch) return null;
    const git = this.ctx.git();
    const device = this.ctx.myKey();
    const want = [...new Set([...Object.values(refs), ...Object.values(data)])];
    if (whole && !fresh) {
      this.baseTried.set(space, Date.now());
      this.baseAt.delete(space);
    }
    // Its parents (item 3): its last commit, then the commit of each other device's chain whose work it took in since
    // its last; its pack builds on what each left the space at, so it holds only what this device added.
    const named: Record<string, string> = { ...before?.named };
    const others: string[] = [];
    // On a base it builds on what the base left alone, so that the two hold all it has, whatever becomes of other chains.
    const from = onto?.envelope ?? (whole ? null : before!);
    const tips = new Set<string>(from ? [...Object.values(from.refs), ...Object.values(from.data ?? {})] : []);
    if (!whole && !onto) {
      for (const [name, r] of Object.entries(await this.loadRead())) {
        const m = CHAIN.exec(name);
        if (!m || m[1] !== space || m[2] === device || named[m[2]!] === r.commit || this.unread.has(name) || !(await sealed.has(r.commit))) continue;
        others.push(r.commit);
        named[m[2]!] = r.commit;
        for (const t of r.left ?? []) tips.add(t);
      }
    }
    const builds: string[] = [];
    for (const oid of tips) if (await git.has(oid)) builds.push(oid);
    const workspace = this.ctx.workspace();
    // The past versions it holds that this device let go of (step 7), each named by its sealed copy, as binary files are.
    const past = await this.pastCopies(sealed, epoch, space, want, builds);
    if (!past) {
      if (whole && !fresh) return 'no base';
      if (fresh) await this.refuse(space, device, 'past versions this device let go of could not be had from another device yet');
      return null;
    }
    // Its binary files of BINARY_ALONE or more (item 6), each sealed on its own, or the copy of it already sealed here
    // named again: a whole pack holds each again by name only. The pack is built without them (1000 S3), not built
    // with them and taken in apart to leave them out: what it holds is never a change of one of them.
    let large: Record<string, string> = Object.fromEntries([...past].map(([oid, c]) => [oid, c.name]));
    let copies: { name: string; tree: string }[] = [...past.values()];
    const binary = await git.binaryFiles(want, builds, BINARY_ALONE).catch((e: Error) => {
      this.ctx.log(`peers: binary files not looked for: ${e.message}`);
      return [];
    });
    const known = ((await this.loadCopies())[space] ??= {});
    try {
      for (const oid of new Set(binary.map((f) => f.oid))) {
        let copy = known[oid];
        if (!copy || !(await this.copyHere(sealed, copy.tree))) copy = known[oid] = await this.sealCopy(sealed, epoch, space, await git.read(oid));
        large[oid] = copy.name;
        copies.push(copy);
      }
    } catch (e) {
      this.ctx.log(`peers: binary files kept in the sealed pack: ${(e as Error).message}`);
      [large, copies] = [Object.fromEntries([...past].map(([oid, c]) => [oid, c.name])), [...past.values()]];
    }
    // The pack read from its file a part at a time (1000 S3), as a plain pack is sent: never whole in memory.
    const tmp = await outgoing(git);
    const parts: { name: string; oid: string }[] = [];
    let bytes: number;
    try {
      await git.writePack(want, builds, tmp, Object.keys(large).length ? { leave: Object.keys(large) } : {});
      bytes = (await stat(tmp)).size;
      // A whole pack stands on its own (item 7): every object its branches reach is in it, but the binary files it
      // names, checked by the pack alone, not by this device's history. One with a hole is not written: its chain stays
      // where it was, and Health says so, till the history is mended (0826, 0860).
      if (whole) {
        const hole = await this.holeOf(() => createReadStream(tmp, { highWaterMark: PIECE }), want, new Set(Object.keys(large)));
        if (hole) {
          this.ctx.log(`peers: a whole sealed pack not written, as it does not hold the whole history: ${hole}`);
          await this.refuse(space, device, hole);
          return fresh ? null : 'no base';
        }
        await this.unrefuse(space, device);
      }
      const file = await open(tmp, 'r');
      try {
        for (let i = 0, from = 0; from < bytes || i === 0; i++, from += PART_MOST) {
          const name = String(i + 1).padStart(4, '0');
          const body = await readAt(file, from, Math.min(PART_MOST, bytes - from));
          parts.push({ name, oid: await sealed.writeObject('blob', sealedBytes(epoch, placeOf(workspace, space, device, `pack/${name}`), body)) });
        }
      } finally {
        await file.close();
      }
    } finally {
      await rm(tmp, { force: true });
    }
    const envelope: RefEnvelope = {
      v: 1, kind: onto ? 'based' : whole ? 'whole' : 'pack', refs, ...(Object.keys(data).length ? { data } : {}), builds, parts: parts.length, bytes,
      ...(Object.keys(large).length ? { large } : {}),
    };
    const env = await sealed.writeObject('blob', sealedBytes(epoch, placeOf(workspace, space, device, 'envelope'), Buffer.from(JSON.stringify(envelope))));
    const packTree = await sealed.writeObject('tree', treeObject(parts));
    const top = [{ name: 'envelope', oid: env }, { name: 'pack', oid: packTree, tree: true }];
    if (copies.length) top.push({ name: 'large', oid: await this.copiesTree(sealed, copies), tree: true });
    const tree = await sealed.writeObject('tree', treeObject(top));
    const parents = onto ? [onto.root] : whole ? [] : [before!.commit, ...others];
    const who = `${device} <sealed@kuraa> 0 +0000`;
    // Its last commit lost with its number: the time in seconds, past any count, as a number no higher is taken by no one.
    const last = at ? await sealed.rawCommit(at) : null;
    const seq = Math.max(last ? (seqOf(last) ?? 0) : at ? Math.floor(Date.now() / 1000) : 0, state[space]?.past ?? 0) + 1;
    // A base's generation, and the chains whose work it holds: by these a carrier, who opens nothing, lets go of a chain.
    const says = whole ? [`Kuraa-Sealed-Base: ${(bases[0]?.generation ?? 0) + 1}\n`, ...[...(await this.holding(space, want))].sort().map(([d, n]) => `Kuraa-Sealed-Holds: ${d} ${n}\n`)].join('') : '';
    const raw = Buffer.from(`tree ${tree}\n${parents.map((p) => `parent ${p}\n`).join('')}author ${who}\ncommitter ${who}\n\nKuraa-Sealed: ${envelope.kind}\nKuraa-Sealed-Seq: ${seq}\n${says}`);
    const commit = await sealed.writeRawCommit(signCommitObject(raw, await this.ctx.signingKeyNow()));
    // A base, or a chain begun on one, replaces the chain (item 7): the one move that is not a fast-forward. The base it
    // was on kept, said to no one.
    if ((whole || onto) && line && !hurt) await sealed.setRef(`${SEALED_BEFORE}${space}/${device}`, line.root);
    if (!(await sealed.setRef(ref, commit, { expect: at ?? null, mayFail: true }))) throw new Error('this device’s sealed ref moved while it was written');
    state[space] = {
      commit, refs, ...(Object.keys(data).length ? { data } : {}),
      ...(Object.keys(named).length ? { named } : {}),
    };
    await writePrivate(this.file, JSON.stringify(state));
    if (this.anyDamaged) await this.lookOver(sealed, Object.keys(this.damaged));
    if (whole) {
      this.stood.set(commit, envelope);
      this.baseTried.delete(space);
    }
    if (onto) await this.unrefuse(space, device);
    if (copies.length) await this.saveCopies();
    // Collected by what is kept (0956), not by git's housekeeping, which keeps every whole pack a chain ever named and
    // fails once one is taken away: soon after a chain begins again (the line before let go of), or once loose objects pile up.
    if ((whole || onto) && line) this.collectSoon();
    else void this.collectIfLoose();
    this.ctx.moved();
    if (whole) void this.letGoOfUnread().catch((e: Error) => this.ctx.log(`peers: sealed refs no longer read not let go of: ${e.message}`));
    return commit;
  }

  /** The spaces whose chain waits for past versions this device let go of (pastCopies). */
  private readonly lacking = new Set<string>();

  /** Whether a chain here was not written for want of past versions let go of: tried again as a device is met, or a chain read. */
  get lacks(): boolean {
    return this.lacking.size > 0;
  }

  /**
   * The past versions a pack of `want` past `builds` holds that this device let go of (0756), by id, each with its
   * sealed copy (step 7): one here already (this device's chain held it before, or another's read here does), else
   * sealed now from the version as a whole copy gives it, one at a time, never written into the history again. Null where
   * one cannot be had now: the pack would have a hole, so it is not made.
   */
  private async pastCopies(sealed: Repository, epoch: { epoch: string; key: EpochKey }, space: string, want: string[], builds: string[]): Promise<Map<string, { name: string; tree: string }> | null> {
    const out = new Map<string, { name: string; tree: string }>();
    const git = this.ctx.git();
    const list = letGoListFor(await git.gitDir());
    if (await list.holds()) {
      const tmp = await outgoing(git);
      const { left } = await git.writePackLeaving(want, builds, tmp).finally(() => rm(tmp, { force: true }));
      const known = ((await this.loadCopies())[space] ??= {});
      for (const [oid, at] of left) {
        let copy = known[oid];
        if (!copy || !(await this.copyHere(sealed, copy.tree))) {
          const item: LetGoItem = (await list.get(oid)) ?? { type: 'blob', size: at.size ?? 0, space: '', commit: at.commit, path: at.path };
          const bytes = (await this.ctx.wholeCopies?.()?.get([{ oid, item }]))?.get(oid);
          if (!bytes || fileId(bytes) !== oid) {
            this.ctx.log(`peers: a space's sealed ref not written yet: ${left.length} past versions let go of here are in it, and ${at.path} could not be had from another device`);
            this.lacking.add(space);
            await this.saveCopies();
            return null;
          }
          copy = known[oid] = await this.sealCopy(sealed, epoch, space, bytes);
        }
        out.set(oid, copy);
      }
    }
    this.lacking.delete(space);
    return out;
  }

  /** Whether a commit of this device's chain is signed by another key than this device's now. */
  private async signedByAnother(sealed: Repository, commit: string): Promise<boolean> {
    const raw = await sealed.rawCommit(commit);
    const signed = raw ? splitSignature(raw) : null;
    return !!signed && sshSigner(signed.payload, signed.armored) !== (await this.ctx.signingKeyNow()).publicKey.toString('hex');
  }

  private copies: Copies | null = null;

  private get copiesFile(): string {
    return inState(this.ctx.stateDir(), 'sealed-copies.json');
  }

  private async loadCopies(): Promise<Copies> {
    if (this.copies) return this.copies;
    let c: Copies = {};
    try {
      c = JSON.parse((await readIfThere(this.copiesFile)) ?? '{}') as Copies;
    } catch {
      // Lost: each binary file sealed again as it is next sealed.
    }
    this.copies = c;
    return c;
  }

  private async saveCopies(): Promise<void> {
    await writePrivate(this.copiesFile, JSON.stringify(this.copies ?? {}));
  }

  /** The sealed copies of binary files a whole pack holds, kept as where each is found. */
  private async nameCopies(sealed: Repository, space: string, commit: string, envelope: RefEnvelope): Promise<void> {
    const copies = ((await this.loadCopies())[space] ??= {});
    for (const [oid, name] of Object.entries(envelope.large ?? {})) {
      const tree = await sealed.objectAt(commit, copyAt(name));
      if (tree) copies[oid] = { name, tree };
    }
    await this.saveCopies();
  }

  /** A version's sealed copy on a chain here, with its space; null where none is, or not whole. */
  private async copyOf(oid: string): Promise<{ space: string; name: string; tree: string } | null> {
    for (const [space, of] of Object.entries(await this.loadCopies())) {
      const copy = of[oid];
      if (copy && (await this.copyHere(await this.sealed(), copy.tree))) return { space, ...copy };
    }
    return null;
  }

  /**
   * A past version this device let go of (0756), opened from its sealed copy on a chain here and checked by its id: had
   * back with no other device, and whether or not the pack log it was let go of on is anywhere still (step 7, part 5).
   * Null where no chain here holds a copy of it, or its key is not here.
   */
  async versionHere(oid: string): Promise<Buffer | null> {
    const copy = await this.copyOf(oid);
    if (!copy) return null;
    const sealed = await this.sealed();
    const bodies: Buffer[] = [];
    for (const e of (await sealed.list(copy.tree)).sort((a, b) => (a.path < b.path ? -1 : 1))) {
      const blob = sealedHead(await sealed.read(e.oid));
      const key = blob && (await this.ctx.open(copy.space, blob.epoch));
      if (!key) return null;
      const body = Buffer.from(blob.body);
      if (!openBlock(key, copyPlaceOf(this.ctx.workspace(), copy.space, copy.name, e.path), body, { nonce: blob.nonce, tag: blob.tag })) return null;
      bodies.push(body);
    }
    const file = Buffer.concat(bodies);
    return fileId(file) === oid ? file : null;
  }

  /** Whether a past version let go of can be had from a chain here (versionHere), and so waits for no pack log. */
  async holdsVersion(oid: string): Promise<boolean> {
    return !!(await this.copyOf(oid));
  }

  /** Whether a sealed copy's tree is here with all its parts. */
  private async copyHere(sealed: Repository, tree: string): Promise<boolean> {
    const parts = await sealed.list(tree, { mayFail: true });
    return parts.length > 0 && !(await sealed.missing(parts.map((e) => e.oid))).length;
  }

  /** A binary file sealed on its own (item 6): in parts of at most PART_MOST, by a random name. */
  private async sealCopy(sealed: Repository, epoch: { epoch: string; key: EpochKey }, space: string, bytes: Buffer): Promise<{ name: string; tree: string }> {
    const name = randomBytes(16).toString('hex');
    const parts: { name: string; oid: string }[] = [];
    for (let i = 0, from = 0; from < bytes.length || i === 0; i++, from += PART_MOST) {
      const part = String(i + 1).padStart(4, '0');
      parts.push({ name: part, oid: await sealed.writeObject('blob', sealedBytes(epoch, copyPlaceOf(this.ctx.workspace(), space, name, part), bytes.subarray(from, from + PART_MOST))) });
    }
    return { name, tree: await sealed.writeObject('tree', treeObject(parts)) };
  }

  /** The `large` tree of these sealed copies: by the first two of each name, then the name. */
  private async copiesTree(sealed: Repository, copies: { name: string; tree: string }[]): Promise<string> {
    const shards = new Map<string, Map<string, string>>();
    for (const c of copies) {
      const shard = shards.get(c.name.slice(0, 2)) ?? new Map<string, string>();
      shard.set(c.name, c.tree);
      shards.set(c.name.slice(0, 2), shard);
    }
    const top: { name: string; oid: string; tree: boolean }[] = [];
    for (const [shard, names] of shards) {
      top.push({ name: shard, oid: await sealed.writeObject('tree', treeObject([...names].map(([name, oid]) => ({ name, oid, tree: true })))), tree: true });
    }
    return sealed.writeObject('tree', treeObject(top));
  }

  /**
   * Why a whole pack does not stand on its own, or null where it does (item 7): taken in apart, seeing none of this
   * device's objects but the binary files `aside` writes beside it (item 6: a pack written before 1000 S3 may hold a
   * change of one, which a reader has before the pack), and every object `tips` reach looked for in it, the binary files
   * `named` aside.
   */
  private async holeOf(pack: () => AsyncIterable<Uint8Array>, tips: string[], named: Set<string>, aside?: (write: (bytes: Buffer) => Promise<void>) => Promise<void>): Promise<string | null> {
    const held = await this.ctx.git().quarantine({ alone: true });
    try {
      await aside?.(async (bytes) => void (await held.repo.writeBlob(bytes)));
      await held.repo.takePack(pack());
      return await checkReached(held.repo, tips, [], { blobs: async (absent) => absent.filter((id) => !named.has(id)) });
    } catch (e) {
      // A change of an object it does not hold, most often: the pack cannot be taken in by itself.
      return `it cannot be read by itself: ${(e as Error).message}`;
    } finally {
      await held.drop();
    }
  }

  private refusedState: Refused | null = null;

  private get refusedFile(): string {
    return inState(this.ctx.stateDir(), 'sealed-refused.json');
  }

  private async loadRefused(): Promise<Refused> {
    if (this.refusedState) return this.refusedState;
    let r: Refused = {};
    try {
      r = JSON.parse((await readIfThere(this.refusedFile)) ?? '{}') as Refused;
    } catch {
      // Lost: each is found again as its whole pack is next read or written.
    }
    this.refusedState = r;
    return r;
  }

  private async refuse(space: string, device: string, why: string): Promise<void> {
    const r = await this.loadRefused();
    r[`${space}/${device}`] = { why: why.slice(0, 300), at: Date.now() };
    await writePrivate(this.refusedFile, JSON.stringify(r));
  }

  private async unrefuse(space: string, device: string): Promise<void> {
    const r = await this.loadRefused();
    if (!r[`${space}/${device}`]) return;
    delete r[`${space}/${device}`];
    await writePrivate(this.refusedFile, JSON.stringify(r));
  }

  /** The whole packs refused here (step 6), for Health: others' read no further, this device's own not written. */
  async refused(): Promise<RefusedWhole[]> {
    return Object.entries(await this.loadRefused()).flatMap(([name, r]) => {
      const m = CHAIN.exec(name);
      return m ? [{ space: m[1]!, device: m[2]!, why: r.why, at: r.at }] : [];
    });
  }

  /** Each device's chain of a space held here, by the device's key (a server says those of the workspace's history: 0849). */
  async chainsOf(space: string): Promise<Record<string, string>> {
    return Object.fromEntries(Object.entries(await this.said()).filter(([n]) => n.startsWith(`${space}/`)).map(([n, oid]) => [n.slice(space.length + 1), oid]));
  }

  /**
   * Whether another device holds this device's latest work on a branch of a space (0849, as a log held far enough): this
   * device's last commit of its chain has the branch at `commit` or past it, and the other holds that commit of the chain
   * or a later (`theirs`, by the number it was signed with). False where it is not on the chain yet (on its way).
   */
  async holds(space: string, branch: string, commit: string, theirs: string | undefined): Promise<boolean> {
    const chain = (await this.load())[space];
    const at = chain?.refs[branch];
    if (!chain || !at || !theirs) return false;
    if (at !== commit && !(await this.ctx.git().isAncestor(commit, at).catch(() => false))) return false;
    if (theirs === chain.commit) return true;
    const sealed = await this.sealed();
    if (!(await sealed.has(theirs))) return false;
    return (seqOf(await sealed.rawCommit(theirs)) ?? 0) >= (seqOf(await sealed.rawCommit(chain.commit)) ?? Infinity);
  }

  /** The sealed refs it says to other devices: those here, but for the chains no one takes any more (letGoOfUnread). */
  async offered(): Promise<Record<string, string>> {
    return Object.fromEntries(Object.entries(await this.said()).filter(([name]) => !this.unread.has(name)));
  }

  /** The sealed refs here, `<space>/<device key>` → commit, but of the damaged chains, which are as ones not here. */
  async said(): Promise<Record<string, string>> {
    const sealed = await this.sealed();
    return Object.fromEntries((await sealed.refs(SEALED_REFS)).map(({ name, oid }) => [name.slice(SEALED_REFS.length), oid]).filter(([name]) => !this.damaged[name!]));
  }

  /**
   * The sealed repository served on a link (item 5), of the spaces whose chains the asking device holds (`gives`): their refs, the commits and trees they have that the asking
   * device's tips do not reach, then the blobs of those it asks for, a few at a time. Never the whole packs kept on
   * `sealed-before`, nor any blob of a commit it did not send.
   */
  async serve(stream: Duplex, gives: (space: string) => boolean): Promise<void> {
    const reader = new Reader(stream);
    try {
      const sealed = await this.sealed();
      const ask = (await reader.frame()) as { have?: unknown };
      const given = (name: string) => gives(name.slice(SEALED_REFS.length, name.indexOf('/', SEALED_REFS.length)));
      const refs = (await sealed.refs(SEALED_REFS)).filter((r) => given(r.name) && !this.unread.has(r.name.slice(SEALED_REFS.length)) && !this.damaged[r.name.slice(SEALED_REFS.length)]);
      const asked = Array.isArray(ask.have) ? [...new Set(ask.have.filter((h): h is string => typeof h === 'string' && ID.test(h)))].slice(0, MAX_HAVES) : [];
      // What is served is what is kept (0956): each chain's line, and the lines of other chains its commits name that are
      // kept here. A have counts only where it is one of those: the asking device learns nothing of commits it is not
      // given. It holds its line, from it back to its whole pack, and that is not sent; nothing more is taken from it,
      // as what it reaches through other chains' commits may have been collected there.
      const served = await this.keptCommits(sealed, refs);
      const had = new Set<string>();
      for (const h of asked) if (served.has(h) && !had.has(h) && (await sealed.has(h))) for (const c of await this.lineOf(sealed, h)) had.add(c);
      const sending = (await this.reach(sealed, [...served])).filter((c) => served.has(c) && !had.has(c));
      const objects: { type: 'commit' | 'tree'; data: Buffer }[] = [];
      const blobs = new Set<string>();
      // Each blob's size, said with the commits (0927): a git tree names its blobs but not their sizes, and the asking
      // device has none of them yet.
      const sizes: Record<string, number> = {};
      for (const oid of sending) {
        // Whole in its trees only (1043): one a fetch left here without them is not this device's to pass on.
        if (!(await this.blobsOf(sealed, oid))) continue;
        objects.push({ type: 'commit', data: (await sealed.rawCommit(oid))! });
        const trees = [(await sealed.treeAt(oid))!, ...(await this.treesUnder(sealed, oid, ''))];
        const got = await sealed.readMany(trees);
        for (const t of trees) objects.push({ type: 'tree', data: got.get(t)!.data });
        for (const e of await sealed.list(oid, { recursive: true, sizes: true })) {
          blobs.add(e.oid);
          if (e.type === 'blob' && e.size !== undefined) sizes[e.oid] = e.size;
        }
      }
      const sized = Object.keys(sizes).length <= SIZES_MOST;
      await send(stream, frame({ refs: Object.fromEntries(refs.map((r) => [r.name.slice(SEALED_REFS.length), r.oid])), objects: objects.map((o) => ({ type: o.type, size: o.data.length })), ...(sized ? { sizes } : {}) }));
      for (const o of objects) await send(stream, o.data);
      for (;;) {
        const more = (await reader.frame().catch(() => null)) as { blobs?: unknown; from?: unknown; done?: unknown } | null;
        if (!more || more.done || !Array.isArray(more.blobs)) break;
        const ids = more.blobs.filter((b): b is string => typeof b === 'string' && ID.test(b)).slice(0, BLOBS_ASKED);
        // In order, until they come to a part: those after are asked again.
        const bodies: (Buffer | null)[] = [];
        let bytes = 0;
        for (const id of ids) {
          // One damaged here is not given, as one not here: another device may have it.
          const got = blobs.has(id) ? (await sealed.readMany([id]).catch(() => this.doubted()))?.get(id) : null;
          const body = got?.type === 'blob' ? got.data : null;
          if (body && bodies.length && bytes + body.length > PART_MOST + HEAD_BYTES) break;
          bytes += body?.length ?? 0;
          bodies.push(body);
        }
        // The first of them from where the asking device has it to (`from`), said back so that it knows: a part broken
        // off as a link went is gone on with, not sent whole each time (a phone open for seconds never got one across).
        const first = bodies[0];
        const from = first && typeof more.from === 'number' && Number.isSafeInteger(more.from) && more.from > 0 && more.from < first.length ? more.from : 0;
        await send(stream, frame({ sizes: bodies.map((b) => b?.length ?? null), ...(from ? { from } : {}) }));
        for (const [i, b] of bodies.entries()) if (b) await send(stream, i === 0 && from ? b.subarray(from) : b);
      }
      await endSent(stream);
    } catch (e) {
      if (stream.destroyed || stream.writableEnded) return;
      stream.end(frame({ error: (e as Error).message.slice(0, 500) }));
      // Not the link's doing, nor what was asked: something here may not be to be read.
      this.doubted();
    }
  }

  /** The trees under a commit's tree, or under its folder `path`, each with those under it. */
  private async treesUnder(repo: Repository, commit: string, path: string): Promise<string[]> {
    const out: string[] = [];
    for (const e of await repo.list(path ? `${commit}:${path}` : commit)) {
      if (e.type !== 'tree') continue;
      const under = path ? `${path}/${e.path}` : e.path;
      out.push(e.oid, ...(await this.treesUnder(repo, commit, under)));
    }
    return out;
  }

  /**
   * The devices fetched from now, one at a time for each, again if asked meanwhile (1000 R9): by the link it was heard on
   * last, which a fetch going when it was heard on a newer one hands on to (1000 A16).
   */
  private readonly fetching = new PerDevice<string>({
    stopped: () => this.closed,
    failed: (device, e) => void (this.closed ? undefined : this.ctx.log(`peers: sealed refs not fetched from ${device.slice(0, 8)}…: ${e.message}`)),
  });
  /** The devices whose last fetch here was closed unanswered (NO_ANSWER, 0901): asked again, once (heard). */
  private readonly unanswered = new Set<string>();
  /** The links not fetched from until the other end lets this device in (heard, 0961). */
  private readonly notLetIn = new WeakSet<PeerLink>();

  /**
   * A chain's tip refused here for what it is (not one that may be taken, nor as a sealed pack is made), by its name
   * (`<space>/<device>`): not fetched again for it, nor said again, while this device runs. Refused for whose it is or
   * room, it is asked again, as those change.
   */
  private readonly refusedTip = new Map<string, string>();

  /**
   * Another device's sealed refs heard: fetched from it where any is not as here, then each taken as checked. What it
   * says while a fetch from it is going is looked at again once that one ends, on the link it said it on, not lost: the
   * fetch may have had its refs from before. That is not waited for here (a fetch's own step may be what heard it).
   */
  async heard(link: PeerLink): Promise<void> {
    const going = this.fetching.running(link.key);
    const done = this.fetching.run(link.key, () => this.heardOn(link));
    if (!going) await done;
  }

  /** A device's sealed refs looked at on a link, in its turn; `again`, the one try more of a fetch closed unanswered. */
  private async heardOn(link: PeerLink, again = false): Promise<void> {
    if (link.closed) return;
    // Not let in there (0961): a device says its sealed refs to any member's device, let in or not, and drops a stream
    // from one it has not let in unanswered. So a server asked a laptop that had not let it in, every time it said its
    // refs, and logged it each time (the App Testing server, 2026-12-19). It waits for the stream's moment (link.ts,
    // LET_IN_THERE_MS) as any fetch does; still not let in, it asks nothing until it is, then fetches what it said.
    await link.answering();
    if (!link.letInThere) {
      if (link.closed || this.notLetIn.has(link)) return;
      this.notLetIn.add(link);
      this.ctx.log(`peers: sealed refs not fetched from ${link.key.slice(0, 8)}… yet: it has not let this device in (fetched once it does)`);
      void link.theyLetInHere().then(() => {
        this.notLetIn.delete(link);
        if (!link.closed && !this.closed) return this.heard(link);
      }).catch((e: Error) => this.ctx.log(`peers: sealed refs not fetched from ${link.key.slice(0, 8)}…: ${e.message}`));
      return;
    }
    const device = link.key;
    const theirs = link.sealed;
    if (!theirs) return;
    const mine = await this.said();
    // Nor for a chain whose signer reads the space no more (step 7, part 4): a device whose policy is older, or a
    // release before, says it still, and this one has let go of it.
    let wanted = false;
    for (const [name, oid] of Object.entries(theirs)) {
      const m = mine[name] === oid || this.refusedTip.get(name) === oid || this.gaveNone.has(`${device} ${name} ${oid}`) ? null : CHAIN.exec(name);
      if (!m || !(await this.readBy(m[2]!, m[1]!))) continue;
      wanted = true;
      break;
    }
    if (!wanted) return;
    await this.fetchFrom(link);
    // Closed unanswered (0901): asked again, once, a moment later, where the link is still open and nothing newer was
    // heard meanwhile (one replaced has its successor heard as it is let in).
    if (this.unanswered.delete(device) && !again && !link.closed) {
      await new Promise((done) => setTimeout(done, AGAIN_MS));
      if (!this.fetching.asked(device)) void this.fetching.run(device, () => this.heardOn(link, true));
    }
  }

  /**
   * What a device has of the sealed refs, fetched in two parts (item 5), each object kept as it comes; then each ref not
   * as it is here taken as checked (take). How many were taken.
   */
  async fetchFrom(link: PeerLink): Promise<number> {
    const sealed = await this.sealed();
    // In its turn for the room on the disk, as a fetch of branches is (1000 R9): what it takes is written there too.
    return this.ctx.inRoomTurn((room) => this.fetchWithin(sealed, link, room));
  }

  private async fetchWithin(sealed: Repository, link: PeerLink, roomGiven: number): Promise<number> {
    const stream = link.openGit(SEALED_PACK_SERVICE, SEALED_VERSION);
    let idle: NodeJS.Timeout | undefined;
    const stop = (why: string) => stream.destroy(new Error(why));
    const timer = setTimeout(() => stop(`not done within ${Math.round(FETCH_MS / 1000)} s`), FETCH_MS);
    const quiet = () => {
      clearTimeout(idle);
      idle = setTimeout(() => stop(`nothing came for ${Math.round(IDLE_MS / 1000)} s`), IDLE_MS);
    };
    quiet();
    const reader = new Reader(stream, quiet);
    const wanted: { space: string; device: string; oid: string }[] = [];
    /** This fetch, as the one filling a part (partBegun). */
    const filling = {};
    try {
      const mine = await this.said();
      stream.write(frame({ have: [...new Set(Object.values(mine))].slice(0, MAX_HAVES) }));
      const said = (await reader.frame()) as { refs?: unknown; objects?: unknown; sizes?: unknown; error?: unknown };
      if (typeof said.error === 'string') throw new Error(`the other device said: ${saidByPeer(said.error)}`);
      const objects = Array.isArray(said.objects) ? said.objects : null;
      if (!said.refs || typeof said.refs !== 'object' || !objects || objects.length > MOST_OBJECTS) throw new Error('the other device answered wrongly');
      let room = roomGiven;
      // Each commit kept once its trees are, which come after it (1043): a link that breaks between them leaves no
      // commit here without its trees, which nothing asked for again once no device served it any more.
      let commit: Buffer | null = null;
      for (const o of objects as { type?: unknown; size?: unknown }[]) {
        const size = typeof o.size === 'number' && Number.isSafeInteger(o.size) && o.size >= 0 && o.size <= MOST_OBJECT_BYTES ? o.size : -1;
        if ((o.type !== 'commit' && o.type !== 'tree') || size < 0) throw new Error('the other device named its commits wrongly');
        // Said as what it is (the trial, 2026-12-18): this device's room, not the other's doing.
        if ((room -= size) < 0) throw new Error(NO_ROOM);
        const data = await reader.exactly(size);
        if (o.type === 'tree') await sealed.writeObject('tree', data);
        else {
          if (commit) await sealed.writeObject('commit', commit);
          commit = data;
        }
      }
      if (commit) await sealed.writeObject('commit', commit);
      // The refs not as they are here, and worth fetching for: the rest of the checks once their blobs are here (take).
      for (const [name, oid] of Object.entries(said.refs as Record<string, unknown>)) {
        const m = CHAIN.exec(name);
        if (!m || typeof oid !== 'string' || !ID.test(oid) || mine[name] === oid || this.refusedTip.get(name) === oid) continue;
        const why = await this.notTaken(m[1]!, m[2]!);
        if (why) this.ctx.log(`peers: a sealed ref of ${m[2]!.slice(0, 8)}… not taken: ${why}`);
        else wanted.push({ space: m[1]!, device: m[2]!, oid });
      }
      // The blobs their new commits name that are not here, a few at a time, each kept as it comes. While a copy waits
      // for its history (0927), each counted by its size as the other device said it, those here already as come: a
      // fetch broken off and taken up again goes on from where it was. Not where it said none (a release before).
      const sizes = sizesOf(said.sizes);
      const counted = sizes ? this.ctx.progress?.() ?? null : null;
      const needed = new Set<string>();
      for (const w of wanted) {
        if (!(await sealed.has(w.oid))) continue;
        const held = mine[`${w.space}/${w.device}`];
        const not = held && (await this.lineOf(sealed, w.oid)).includes(held) ? [held] : [];
        for (const oid of await this.reach(sealed, [w.oid], not)) {
          // A commit here without its trees (1043: another chain's, left by a fetch that broke off) is passed over, as
          // one not here is: the other device did not send it, so its blobs are not this fetch's to ask for.
          const blobs = await this.blobsOf(sealed, oid);
          if (!blobs) continue;
          const missing = new Set(await sealed.missing(blobs));
          for (const id of missing) needed.add(id);
          for (const id of counted ? blobs : []) {
            const size = sizes!.get(id) ?? 0;
            counted!.expect(id, size, missing.has(id) ? 0 : size);
          }
        }
      }
      // What came of a part before its link went (`partBegun`) is asked for first, from where it came to: taken up by
      // this fetch alone (`by`), where no other is filling it; one nothing here needs any more is let go of.
      let begun = this.partBegun && !this.partBegun.by ? this.partBegun : null;
      if (begun && !needed.has(begun.id)) begun = this.partBegun = null;
      if (begun) begun.by = filling;
      const first = begun?.id;
      for (let ids = first ? [first, ...[...needed].filter((id) => id !== first)] : [...needed]; ids.length; ) {
        const asked = ids.slice(0, BLOBS_ASKED);
        const had = begun ? begun.pieces.reduce((n, p) => n + p.length, 0) : 0;
        stream.write(frame({ blobs: asked, ...(had ? { from: had } : {}) }));
        const answer = (await reader.frame()) as { sizes?: unknown; from?: unknown };
        // Gone on with only where the other device says it sends from there (one of before sends the part whole).
        const goesOn = begun && had > 0 && answer.from === had ? begun.pieces : null;
        if (begun && this.partBegun === begun) this.partBegun = null;
        begun = null;
        // The first of those asked, as many as come to a part: the rest asked again.
        const sizes = Array.isArray(answer.sizes) && answer.sizes.length >= 1 && answer.sizes.length <= asked.length ? answer.sizes : null;
        if (!sizes) throw new Error('the other device answered wrongly');
        ids = ids.slice(sizes.length);
        for (const [j, size] of sizes.entries()) {
          if (size === null) continue;
          if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0 || size > PART_MOST + HEAD_BYTES) throw new Error('a blob larger than a part');
          if ((room -= size) < 0) throw new Error(NO_ROOM);
          // One part's worth is kept as it comes, so that a link that goes before its end loses none of it.
          const now = { id: asked[j]!, pieces: (j === 0 && goesOn) || [], by: filling as object | null };
          if (!this.partBegun?.by || this.partBegun.by === filling) this.partBegun = now;
          const data = await reader.exactly(size, now.pieces);
          if (this.partBegun === now) this.partBegun = null;
          if ((await sealed.writeObject('blob', data)) !== asked[j]) throw new Error('a blob not what it was asked for');
          counted?.done(asked[j]!);
        }
      }
      stream.write(frame({ done: true }));
      for (const w of wanted) if (this.damaged[`${w.space}/${w.device}`]) this.gaveNone.add(`${link.key} ${w.space}/${w.device} ${w.oid}`);
    } catch (e) {
      if ((e as Error).message === NO_ANSWER) this.unanswered.add(link.key);
      this.ctx.log(`peers: sealed refs not fetched from ${link.key.slice(0, 8)}…: ${(e as Error).message}`);
    } finally {
      clearTimeout(timer);
      clearTimeout(idle);
      // A part this fetch was in the middle of: the next one's to go on with.
      if (this.partBegun?.by === filling) this.partBegun.by = null;
      if (!stream.destroyed) stream.end();
      // What is here changed: what is kept is worked out again (a commit another names may have come).
      this.keptMemo.clear();
    }
    // Each taken that came whole, the rest left for the next fetch, which asks only for what is still missing.
    let taken = 0;
    for (const w of wanted) if (await this.take(w.space, w.device, w.oid)) taken++;
    if (this.anyDamaged && wanted.length && (await this.writing(() => this.lookOver(sealed, Object.keys(this.damaged))))) this.mended();
    if (taken) {
      void this.collectIfLoose();
      this.ctx.moved();
      this.ctx.taken?.();
      // A base taken may say it holds a chain no one takes any more.
      if (this.unread.size) void this.letGoOfUnread().catch((e: Error) => this.ctx.log(`peers: sealed refs no longer read not let go of: ${e.message}`));
      void this.read().catch((e: Error) => this.ctx.log(`peers: sealed refs not read: ${e.message}`));
    }
    return taken;
  }

  /** Whether a device's chain of a space may be taken here: its person reads the space now, or, for a reader, did by a key cut since. */
  private async readBy(device: string, space: string): Promise<boolean> {
    return this.ctx.reads(device, space) || this.ctx.readOnce(device, space);
  }

  /** Why a device's chain of a space is not taken, before anything of it is fetched; null where it may be. */
  private async notTaken(space: string, device: string): Promise<string | null> {
    if (!(await this.readBy(device, space))) return 'its person does not read the space';
    if (!(await this.ctx.signingKeyOf(device))) return 'it is no one’s here';
    if ((await this.heldOf(device)) >= this.carryMost) return this.overSaid;
    return null;
  }

  private get carryMost(): number {
    return this.ctx.carryMost?.() ?? CARRY_MOST;
  }

  private get overSaid(): string {
    return `over what this device carries for one device (${Math.round(this.carryMost / 1024 ** 2)} MiB)`;
  }

  /** Each sealed commit's own blobs' bytes, counted once: the same commit always holds the same. */
  private readonly bytesOf = new Map<string, number>();

  /** The bytes a chain holds: each commit's own blobs, from its tip to its whole pack, by its first parents (item 3). */
  private async chainBytes(sealed: Repository, tip: string): Promise<number> {
    let bytes = 0;
    for (const oid of await this.lineOf(sealed, tip)) {
      let b = this.bytesOf.get(oid);
      if (b === undefined) {
        b = (await sealed.list(oid, { recursive: true, sizes: true, mayFail: true })).reduce((n, e) => n + (e.size ?? 0), 0);
        this.bytesOf.set(oid, b);
      }
      bytes += b;
    }
    return bytes;
  }

  /** What this device holds of another's chains, every space's (CARRY_MOST counts it). */
  private async heldOf(device: string): Promise<number> {
    const sealed = await this.sealed();
    let bytes = 0;
    for (const r of await sealed.refs(SEALED_REFS)) if (r.name.endsWith(`/${device}`)) bytes += await this.chainBytes(sealed, r.oid);
    return bytes;
  }

  /**
   * A device's chain of a space taken onto its ref where it is sound (*Taking a sealed ref*): a fast-forward of what is
   * held, or a whole pack of its own, or a chain begun again on a base, which is here whole (it is taken on that chain's
   * word, which names it by its hash: whose it is does not count); each new commit signed by that device's signing key now; that device's person
   * reading the space now (or, taken by a reader, by a key cut since: readOnce). Whether it was taken. Its own device's own chain too, where another holds it further (item 8).
   */
  async take(space: string, device: string, oid: string): Promise<boolean> {
    return this.writing(async () => {
      const sealed = await this.sealed();
      const ref = `${SEALED_REFS}${space}/${device}`;
      const at = await this.tipAt(sealed, ref);
      if (at === oid) return false;
      // Its last commit damaged, and taken out: another's is taken as one new here. This device's own is not, as no one
      // can say it is not older than what was lost: it begins again (write).
      const held = at && (await sealed.has(at)) ? at : null;
      if (at && !held && device === this.ctx.myKey()) return false;
      const refused = (why: string, lasting = false) => {
        this.ctx.log(`peers: a sealed ref of ${device.slice(0, 8)}… not taken: ${why}`);
        if (lasting) this.refusedTip.set(`${space}/${device}`, oid);
        return false;
      };
      if (!(await this.readBy(device, space))) return refused('its person does not read the space');
      const signer = await this.ctx.signingKeyOf(device);
      if (!signer) return refused('it is no one’s here');
      const tip = await sealed.commit(oid);
      if (!tip) return refused('its commit is not here');
      // Forward where what is held is on its line (its first parents): what joins them through other chains' commits
      // may have been collected (0956).
      const ownLine = await this.lineOf(sealed, oid);
      const forward = !held || ownLine.includes(held);
      const raw = await sealed.rawCommit(oid);
      const whole = !tip.parents.length && !!raw && /\n\nKuraa-Sealed: whole\n/.test(raw.toString('latin1'));
      const seq = seqOf(raw);
      const heldSeq = held ? (seqOf(await sealed.rawCommit(held)) ?? 0) : 0;
      // This device's own, on a line beside the one here since that began: written before it was brought back from a
      // backup, which it has written on since (item 8). Not the line of before it last began again, which others say yet.
      const mine = device === this.ctx.myKey();
      const from = mine && held && !forward && seq !== null && !(await this.lineOf(sealed, held)).includes(oid) ? (await this.lineAt(sealed, held))?.start : undefined;
      const beside = !!from && seq! >= (seqOf(await sealed.rawCommit(from)) ?? Infinity);
      const behind = seq === null || (held && seq <= heldSeq && !beside);
      // A chain said behind what is held, by the number its device signed (which runs on across its whole packs): a
      // device the later pushes have not reached yet, saying the chain as it last saw it (the phone, waking, each
      // quarter hour); this device's own chain too, as every push leaves the others behind. Nothing to take, and
      // nothing to say (the trial, 2026-12-18). Never an older whole pack passed on again, either.
      if (behind) return false;
      // Begun again since what is held, its whole pack, or its first commit on a base, under its tip (item 7): a device
      // writes on it at once, so one that missed the moment it was the tip is offered it only with packs on it. Taken as
      // that commit would be, where it is newer than what is held by its device's number; one no newer is a fork (item 8),
      // refused.
      const [root, second] = ownLine as [string, string | undefined];
      const based = !!second && kindOf(await sealed.rawCommit(second)) === 'based';
      const start = based ? second! : root;
      const rawStart = await sealed.rawCommit(start);
      const begun = based || (kindOf(rawStart) === 'whole' && !(await sealed.commit(start))?.parents.length);
      const startSeq = seqOf(rawStart);
      const madeWhole = !forward && !whole && begun && startSeq !== null && startSeq > heldSeq;
      // Said with the numbers and the first commit of what was offered (the Issues review, 2026-12-18): a fork told
      // from a chain made whole since. Remembered only where its line is all here, down to a whole pack: one a fetch
      // broke off in is asked again.
      if (!forward && !whole && !madeWhole && !beside) return refused(`not a fast-forward of what is held (${heldSeq}), nor a whole pack, nor made whole since (${seq}, on ${start.slice(0, 8)}… ${begun ? `whole at ${startSeq}` : 'not whole'})`, begun);
      // Each commit new to it on the chain itself (its first parents) signed by that device's key now, as that device's
      // (author), and said a sealed pack; each commit of other chains it names as parents (item 3) here whole, as made.
      const line = new Set(await this.lineOf(sealed, oid, held && forward ? held : undefined));
      if (based && line.delete(root)) {
        const bytes = await sealed.rawCommit(root);
        if (!bytes) return refused(PART_NOT_HERE);
        if (kindOf(bytes) !== 'whole' || !generationOf(bytes) || !MADE.test(splitSignature(bytes)?.payload.toString('latin1') ?? '') || (await sealed.commit(root))!.parents.length) return refused('what it begins on is not a base', true);
        const shape = await this.shapeOf(sealed, root);
        if (shape) return refused(shape);
      }
      for (const c of await this.reach(sealed, [oid], held && forward ? [held] : [])) {
        if (!line.has(c)) {
          // Not whole here, another chain's commit is passed over (0956): served only while it is kept where it came from,
          // it is that chain's to bring, its whole pack since holding what it left.
          const shape = await this.shapeOf(sealed, c);
          if (shape && shape !== PART_NOT_HERE) return refused(shape);
          continue;
        }
        const bytes = await sealed.rawCommit(c);
        const parts = bytes ? splitSignature(bytes) : null;
        if (!parts || sshSigner(parts.payload, parts.armored) !== signer) return refused('a commit of it is not signed by its key now');
        const text = parts.payload.toString('latin1');
        if (!text.includes(`\nauthor ${device} <sealed@kuraa> 0 +0000\n`) || !MADE.test(text) || (kindOf(bytes) === 'based' && c !== start)) return refused('a commit of it is not a sealed pack of that device', true);
        const shape = await this.shapeOf(sealed, c);
        if (shape) return refused(shape);
      }
      // Within what this device carries for that device: its other chains, and this one as it would be.
      const others = (await this.heldOf(device)) - (held ? await this.chainBytes(sealed, held) : 0);
      if (others + (await this.chainBytes(sealed, oid)) > this.carryMost) return refused(this.overSaid);
      // Its own chain, further elsewhere (item 8): its next begins again, once this is read back (write). Kept first, so
      // that one stopped between the two is read back all the same as it is taken again.
      if (mine) {
        const state = await this.load();
        const past = Math.max(heldSeq, state[space]?.past ?? 0);
        state[space] = { commit: '', refs: {}, back: oid, ...(past > seq! ? { past } : {}) };
        await writePrivate(this.file, JSON.stringify(state));
      }
      if (!(await sealed.setRef(ref, oid, { expect: at, mayFail: true }))) return false;
      if (mine) this.ctx.log('peers: this device’s own sealed work of a space was further on another device than here (a backup put back, say): read back before more is written');
      // Made whole since what was held: the line before let go of, collected soon (0956).
      if (held && !forward) this.collectSoon();
      return true;
    });
  }

  /**
   * Why a sealed commit is not as one is made (item 3), null where it is: an `envelope` and a `pack` of parts
   * `0001`, `0002`, …, and where it left binary files out, `large` (item 6): `<two>/<name>/0001` …, each name 32 of hex
   * beginning with its two; nothing else, each here. A chain is passed on only once all of it is.
   */
  private async shapeOf(sealed: Repository, commit: string): Promise<string | null> {
    // A tree of it not here (1043) is a part not here, not a commit made wrongly: what it is cannot be told yet.
    if (!(await this.blobsOf(sealed, commit))) return PART_NOT_HERE;
    const top = await sealed.list(commit, { mayFail: true });
    const inOrder = (parts: { path: string; type: string }[]) => parts.length > 0 && parts.every((e, i) => e.type === 'blob' && e.path === String(i + 1).padStart(4, '0'));
    const not = 'a commit of it is not a sealed pack as one is made';
    const kinds = top.map((e) => `${e.path}:${e.type}`).sort().join(',');
    if (kinds !== 'envelope:blob,pack:tree' && kinds !== 'envelope:blob,large:tree,pack:tree') return not;
    const parts = await sealed.list(`${commit}:pack`, { mayFail: true });
    if (!inOrder(parts)) return not;
    const blobs = [...top.filter((e) => e.type === 'blob'), ...parts];
    if (kinds.includes('large')) {
      const shards = await sealed.list(`${commit}:large`, { mayFail: true });
      if (!shards.length) return not;
      for (const shard of shards) {
        if (shard.type !== 'tree' || !/^[0-9a-f]{2}$/.test(shard.path)) return not;
        const copies = await sealed.list(`${commit}:large/${shard.path}`, { mayFail: true });
        if (!copies.length) return not;
        for (const copy of copies) {
          if (copy.type !== 'tree' || !COPY.test(copy.path) || !copy.path.startsWith(shard.path)) return not;
          const own = await sealed.list(`${commit}:large/${shard.path}/${copy.path}`, { mayFail: true });
          if (!inOrder(own)) return not;
          blobs.push(...own);
        }
      }
    }
    if ((await sealed.missing(blobs.map((e) => e.oid))).length) return PART_NOT_HERE;
    return null;
  }

  private readState: Read | null = null;
  private readonly reading = serialQueue();
  private readAgain = false;
  private readRunning: Promise<void> | null = null;
  /** Chains that would not open, by their tip: not tried again until they move. */
  private readonly unreadable = new Set<string>();
  /**
   * Chains here whose next commit waits for its epoch's key (`<space>/<device>`): sealed for this device by no member's
   * device yet (the App Testing server's log, 2026-12-20). Its bytes may all have come; it opens only once the key does.
   * Each since when.
   */
  private readonly keyless = new Map<string, number>();

  /** Whether some chain of a space is here and waits for its key to be read (keyless). */
  waitsForKey(space: string): boolean {
    for (const name of this.keyless.keys()) if (name.startsWith(`${space}/`)) return true;
    return false;
  }

  /** Since when some chain of a space read here has waited for its key (0777, as a pack log's): the earliest; null where none does. */
  keyAwaitedSince(): number | null {
    const since = [...this.keyless].filter(([name]) => this.ctx.readsHere(name.slice(0, name.indexOf('/')))).map(([, at]) => at);
    return since.length ? Math.min(...since) : null;
  }

  private get readFile(): string {
    return inState(this.ctx.stateDir(), 'sealed-read.json');
  }

  private async loadRead(): Promise<Read> {
    if (this.readState) return this.readState;
    let r: Read = {};
    try {
      r = JSON.parse((await readIfThere(this.readFile)) ?? '{}') as Read;
    } catch {
      this.ctx.log('peers: how far this device read the sealed refs could not be read: each chain read again from its whole pack');
    }
    this.readState = r;
    return r;
  }

  /** Whether a device's chain of a space, by the key it signs with, is read here: its pack log's packs set no refs (SealedPacks). */
  chainRead(by: string, space: string): boolean {
    return !!this.readBySigner(space, by);
  }

  /**
   * This device's chain of a space, as what it holds of the pack logs is told by (SealedPacks.letGoOfLogs): its number, and
   * whether it holds a commit, as one of the branches and shelves it left the space at reaches it. Null where it has none.
   */
  async ownChain(space: string): Promise<{ seq: number; holds(commit: string): Promise<boolean> } | null> {
    const chain = this.damaged[`${space}/${this.ctx.myKey()}`] ? undefined : (await this.load())[space];
    const seq = chain?.commit ? seqOf(await (await this.sealed()).rawCommit(chain.commit)) : null;
    if (!chain || seq === null) return null;
    const tips = [...new Set([...Object.values(chain.refs), ...Object.values(chain.data ?? {})])];
    const git = this.ctx.git();
    return {
      seq,
      holds: async (commit) => {
        if (tips.includes(commit)) return true;
        if (!(await git.has(commit))) return false;
        for (const tip of tips) if (await git.isAncestor(commit, tip).catch(() => false)) return true;
        return false;
      },
    };
  }

  /** The chains said here (offered), `<space>/<device>`, each with the number its device signed its last commit with. */
  async numbers(): Promise<Record<string, number>> {
    // Whose chains are read here (readBySigner) known with them, from the start.
    await this.loadRead();
    const sealed = await this.sealed();
    const out: Record<string, number> = {};
    for (const [name, oid] of Object.entries(await this.offered())) {
      const seq = seqOf(await sealed.rawCommit(oid));
      if (seq !== null) out[name] = seq;
    }
    return out;
  }

  /** The other device whose chain of a space, signed by the key `by`, was read here; null where none was. */
  readBySigner(space: string, by: string): string | null {
    const name = Object.entries(this.readState ?? {}).find(([n, r]) => r.by === by && n.startsWith(`${space}/`) && !n.endsWith(this.ctx.myKey()))?.[0];
    return name?.slice(space.length + 1) ?? null;
  }

  /**
   * Every chain of the spaces this device's person reads, read from where it was left (step 4), again while any read
   * brings what another waited on. Asked while it reads, once more after.
   */
  read(): Promise<void> {
    if (this.closed) return Promise.resolve();
    this.readAgain = true;
    this.readRunning ??= (async () => {
      try {
        let took = false;
        while (this.readAgain && !this.closed) {
          this.readAgain = false;
          took = (await this.readRound()) || took;
          if (this.readAgain || this.closed) continue;
          // What a chain of this device's own waited for may be in what was read.
          // Or a better base than its own chain's, or its work on it to be made one.
          // One asked for while this looks is read too, in the round after: it was let go by, and what it was for not read.
          const [own, any] = [this.ownRead, took];
          this.ownRead = took = false;
          if (own || (any && (this.lacks || (await this.basesMoved())))) this.ctx.again?.();
        }
      } finally {
        this.readRunning = null;
      }
    })();
    return this.readRunning;
  }

  /** Whether this device's own chain, taken from another device, was read back since `again` was last asked. */
  private ownRead = false;

  /** Whether a base is here that this device's chain of some space may move to, or a next one is due. */
  private async basesMoved(): Promise<boolean> {
    const sealed = await this.sealed();
    for (const [space, chain] of Object.entries(await this.load())) {
      if (!chain.commit) continue;
      const mine = await this.lineAt(sealed, chain.commit);
      const best = (await this.basesOf(sealed, space))[0];
      if (mine && best && (better(best, mine) || (best.root === mine.root && best.since >= (this.ctx.wholeLeast?.() ?? WHOLE_LEAST)))) return true;
    }
    return false;
  }

  /** The bases found to stand on their own, each with what it says (standing); null, not one. */
  private readonly stood = new Map<string, RefEnvelope | null>();

  /**
   * A base's envelope, where this device's chain may begin on it: it opens here, all its branches are at is in the
   * history here, and it holds all of that by itself (item 7), so that a device new to the space has the whole from it.
   * Null where not, or not yet.
   */
  private async standing(sealed: Repository, space: string, base: string): Promise<RefEnvelope | null> {
    const known = this.stood.get(base);
    if (known !== undefined) return known;
    if (await this.shapeOf(sealed, base)) return null;
    const maker = await this.deviceOf(sealed, base);
    if (!maker) return null;
    const o = await this.openedAt(sealed, space, base, maker);
    if (o === 'wait') return null;
    const envelope = 'why' in o ? null : o.envelope;
    if (envelope) for (const oid of tipsOf(envelope)) if (!(await this.ctx.git().has(oid))) return null;
    const hole = 'why' in o ? o.why : o.envelope.kind !== 'whole' ? 'not a whole pack' : await o.hole();
    if (hole) this.ctx.log(`peers: a base of ${maker.slice(0, 8)}… not begun on: ${hole}`);
    else {
      // Its sealed copies of binary files are the ones named from now on, so that each file is held once.
      await this.nameCopies(sealed, space, base, envelope!);
    }
    this.stood.set(base, hole ? null : envelope);
    return hole ? null : envelope;
  }

  /**
   * A sealed commit opened: its envelope, its pack a part at a time, each binary file it left out, and whether it stands
   * on its own; 'wait' where a key is not here (`waits` told so), or why it cannot be.
   */
  private async openedAt(sealed: Repository, space: string, commit: string, maker: string, waits?: () => void) {
    const git = this.ctx.git();
    const entries = await sealed.list(commit, { recursive: true });
    const opened = async (path: string, place = placeOf(this.ctx.workspace(), space, maker, path)): Promise<Buffer | 'wait' | null> => {
      const oid = entries.find((e) => e.path === path)?.oid;
      const blob = oid ? sealedHead(await sealed.read(oid)) : null;
      if (!blob) return null;
      const key = await this.ctx.open(space, blob.epoch);
      if (!key) {
        waits?.();
        return 'wait';
      }
      const body = Buffer.from(blob.body);
      return openBlock(key, place, body, { nonce: blob.nonce, tag: blob.tag }) ? body : null;
    };
    const env = await opened('envelope');
    if (env === 'wait') return 'wait' as const;
    let envelope: RefEnvelope | null;
    try {
      envelope = env ? readEnvelope(JSON.parse(env.toString('utf8'))) : null;
    } catch {
      envelope = null;
    }
    if (!envelope) return { why: 'an envelope that does not open, or is not one' };
    const { parts, bytes, large = {}, refs, data = {} } = envelope;
    const partPath = (i: number) => `pack/${String(i).padStart(4, '0')}`;
    const pack: PackSource = {
      bytes,
      chunks: async function* () {
        for (let i = 1; i <= parts; i++) {
          const part = await opened(partPath(i));
          if (!part || part === 'wait') throw new Error('a part that does not open');
          yield part;
        }
      },
    };
    /** Its parts each opened here, and coming to the size its envelope says, before any is taken in: null where so. */
    const parted = async (): Promise<'wait' | { why: string } | null> => {
      let n = 0;
      for (let i = 1; i <= parts; i++) {
        const part = await opened(partPath(i));
        if (part === 'wait') return 'wait';
        if (!part) return { why: 'a part that does not open' };
        n += part.length;
      }
      return n === bytes ? null : { why: 'a pack not the size its envelope says' };
    };
    /** A binary file it left out (item 6), opened from its sealed copy and checked by its id. */
    const fileOf = async (oid: string, copy: string): Promise<{ file: Buffer } | { wait: true } | { why: string }> => {
      const at = copyAt(copy);
      const bodies: Buffer[] = [];
      for (const e of entries.filter((x) => x.path.startsWith(`${at}/`)).sort((a, b) => (a.path < b.path ? -1 : 1))) {
        const part = await opened(e.path, copyPlaceOf(this.ctx.workspace(), space, copy, e.path.slice(at.length + 1)));
        if (part === 'wait') return { wait: true };
        if (!part) return { why: 'a part of a binary file that does not open' };
        bodies.push(part);
      }
      const file = Buffer.concat(bodies);
      return fileId(file) === oid ? { file } : { why: 'a binary file not the one its envelope names' };
    };
    /** Why its pack does not hold all its branches reach by itself, the binary files it names beside it; null where it does. */
    const hole = async (): Promise<string | null> => {
      const gone = new Set(await git.missing(Object.keys(large)));
      return this.holeOf(() => pack.chunks(), [...new Set([...Object.values(refs), ...Object.values(data)])], new Set(Object.keys(large)), async (write) => {
        for (const [id, copy] of Object.entries(large)) {
          const got = gone.has(id) ? await fileOf(id, copy) : { file: await git.read(id) };
          if (!('file' in got)) throw new Error('a binary file it names does not open');
          await write(got.file);
        }
      });
    };
    return { envelope, pack, parted, fileOf, hole };
  }

  /** Each chain read once, again while any read brought what another waited on; whether any was. */
  private async readRound(): Promise<boolean> {
    let progress = true;
    let took = false;
    while (progress) {
      progress = false;
      const sealed = await this.sealed();
      for (const { name, oid } of await sealed.refs(SEALED_REFS)) {
        if (this.closed) return took;
        const m = CHAIN.exec(name.slice(SEALED_REFS.length));
        // Its own is in its history, but where another device had it further (Chain.back).
        const own = m?.[2] === this.ctx.myKey();
        if (!m || (own && (await this.load())[m[1]!]?.back !== oid) || !this.ctx.readsHere(m[1]!) || this.unreadable.has(oid) || this.damaged[m[0]]) continue;
        if ((await this.loadRead())[`${m[1]}/${m[2]}`]?.commit === oid) continue;
        if ((await this.reading(() => this.readChain(m[1]!, m[2]!, oid))) > 0) progress = took = true;
        // Read back, or not to be read at all: its chain may be written again.
        if (own && (this.unreadable.has(oid) || (await this.loadRead())[m[0]]?.commit === oid)) this.ownRead = true;
      }
    }
    return took;
  }

  /**
   * A chain's own commits, by their first parents, oldest first: from its whole pack (or `stop`, not included) to `tip`.
   * Its other parents are other devices' chains (item 3).
   */
  private async lineOf(sealed: Repository, tip: string, stop?: string): Promise<string[]> {
    const out: string[] = [];
    for (let at: string | undefined = tip; at && at !== stop; ) {
      out.push(at);
      at = (await sealed.commit(at))?.parents[0];
    }
    return out.reverse();
  }

  /** Whose a sealed commit is, by its author (a device's key); null where it is not a sealed pack's. */
  private async deviceOf(sealed: Repository, commit: string): Promise<string | null> {
    const raw = await sealed.rawCommit(commit);
    return raw ? (/\nauthor ([0-9a-f]{64}) <sealed@kuraa> 0 \+0000\n/.exec(raw.toString('latin1'))?.[1] ?? null) : null;
  }

  /**
   * A chain read from the commit after the last read here, or from its whole pack, to `tip`; how many of its commits
   * were taken in. Before each, the commits of other chains it names as parents (item 3), as far as each names, as its
   * pack builds on what they left: a device that holds no ref of those chains has them in its ancestry all the same.
   */
  private async readChain(space: string, device: string, tip: string, depth = 0): Promise<number> {
    const sealed = await this.sealed();
    const git = this.ctx.git();
    const state = await this.loadRead();
    const name = `${space}/${device}`;
    const by = await this.ctx.signingKeyOf(device);
    if (!by || depth > 32) return 0;
    const last = state[name]?.commit;
    if (last === tip) {
      this.keyless.delete(name);
      return 0;
    }
    // From the commit after the last read where that is on its line, else from its whole pack.
    const line = await this.lineOf(sealed, tip);
    // Begun on a base (*One full copy, shared*): its first commit another's, whose word it is taken on being this chain's.
    const based = line.length > 1 && kindOf(await sealed.rawCommit(line[1]!)) === 'based';
    const after = last ? line.indexOf(last) : -1;
    const failed = (why: string) => {
      this.ctx.log(`peers: a sealed ref of ${device.slice(0, 8)}… not read: ${why}`);
      this.unreadable.add(tip);
      return 0;
    };
    let taken = 0;
    for (const commit of after >= 0 ? line.slice(after + 1) : line) {
      // Not all here (a chain another names, its parts not brought): waits.
      if (await this.shapeOf(sealed, commit)) return taken;
      const raw = await sealed.rawCommit(commit);
      const base = based && commit === line[0];
      const signed = raw && !base ? splitSignature(raw) : null;
      if (!base && (!signed || sshSigner(signed.payload, signed.armored) !== by)) return failed('a commit not signed by its device’s key now');
      // The chains it builds on, read first as far as it names them.
      const head = await sealed.commit(commit);
      for (const parent of head?.parents.slice(1) ?? []) {
        const other = await this.deviceOf(sealed, parent);
        if (!other || other === this.ctx.myKey() || other === device) continue;
        const read = state[`${space}/${other}`];
        if (read?.commit === parent) continue;
        // Read as far already, by the number its device signed (0956): what joins the two may have been collected. And a
        // commit not here, or not whole here, is passed over: its own chain brings what it left.
        const seq = seqOf(await sealed.rawCommit(parent));
        const readSeq = read ? (read.seq ?? seqOf(await sealed.rawCommit(read.commit))) : null;
        if (seq === null || (readSeq !== null && seq <= readSeq) || (await this.shapeOf(sealed, parent))) continue;
        taken += await this.readChain(space, other, parent, depth + 1);
      }
      const o = await this.openedAt(sealed, space, commit, base ? ((await this.deviceOf(sealed, commit)) ?? '') : device, () => {
        if (!this.keyless.has(name)) this.keyless.set(name, Date.now());
      });
      if (o === 'wait') return taken;
      if ('why' in o) return failed(o.why!);
      const { envelope, pack, fileOf } = o;
      if (base) {
        if (envelope.kind !== 'whole') return failed('what it begins on is not a base');
        // Had already, by another chain on it or the work it was made of: nothing to take in.
        let had = true;
        for (const oid of tipsOf(envelope)) had &&= await git.has(oid);
        if (had) {
          // But the past versions let go of here that it has are found in it from now on (versionHere).
          await this.nameCopies(sealed, space, commit, envelope);
          continue;
        }
      }
      // It waits until the commits it builds on have come, from another chain or this one's whole pack.
      for (const oid of envelope.builds) if (!(await git.has(oid))) return taken;
      // Its parts each opened here before any is taken in; then opened again as the pack is taken in, a part at a time,
      // never joined into one (1000 S3).
      const parted = await o.parted();
      if (parted === 'wait') return taken;
      if (parted) return failed(parted.why);
      // The binary files it left out (item 6), each opened from its sealed copy and checked by its id, into the
      // history before the pack, whose trees name them (and a change in it may be of one).
      const copies = ((await this.loadCopies())[space] ??= {});
      let copied = false;
      // Past versions this device let go of (0756) among them: left let go of (`has` counts them as had). A whole pack is
      // checked with each, from its copy.
      const gone = new Set(await git.missing(Object.keys(envelope.large ?? {})));
      for (const [oid, copy] of Object.entries(envelope.large ?? {})) {
        const tree = await sealed.objectAt(commit, copyAt(copy));
        if (!tree) return failed('a binary file its envelope names is not in it');
        if (copies[oid]?.tree !== tree) [copies[oid], copied] = [{ name: copy, tree }, true];
        const letGo = gone.has(oid) && (await git.has(oid));
        if (!gone.has(oid) || (letGo && envelope.kind !== 'whole')) continue;
        const got = await fileOf(oid, copy);
        if ('wait' in got) return taken;
        if ('why' in got) return failed(got.why);
        if (!letGo) {
          await git.writeBlob(got.file);
          gone.delete(oid);
        }
      }
      if (copied) await this.saveCopies();
      // A whole pack stands on its own (item 7), checked again here by the pack alone, the binary files it names beside
      // it (an entry may be a change of one): a reader that has the history would otherwise never see a hole, only a
      // device new to the space would. One with a hole is refused, said in Health, and its chain read no further until
      // it moves.
      if (envelope.kind === 'whole') {
        const hole = await o.hole();
        this.stood.set(commit, hole ? null : envelope);
        if (hole) {
          await this.refuse(space, device, hole);
          return failed(`its whole pack does not hold the whole history: ${hole}`);
        }
        await this.unrefuse(space, device);
      }
      try {
        await this.ctx.takeIn(by, space, envelope, pack, base ? { objectsOnly: true } : {});
      } catch (e) {
        return failed((e as Error).message);
      }
      // A base only: its chain is read as far as its own first commit on it, next.
      if (base) {
        taken++;
        continue;
      }
      state[name] = { commit, by, left: tipsOf(envelope), ...(Object.keys(envelope.data ?? {}).length ? { data: envelope.data } : {}), ...(seqOf(raw) !== null ? { seq: seqOf(raw)! } : {}) };
      await writePrivate(this.readFile, JSON.stringify(state));
      this.keyless.delete(name);
      taken++;
    }
    return taken;
  }

  /**
   * The commits `from` reach that `not` do not, each after its parents, by the parents that are here (0956): a commit
   * may name another chain's commit a collection took away, where git's own walks stop, failing.
   */
  private async reach(sealed: Repository, from: string[], not: string[] = []): Promise<string[]> {
    const parents = new Map<string, string[] | null>();
    const parentsOf = async (c: string): Promise<string[] | null> => {
      if (!parents.has(c)) parents.set(c, (await sealed.commit(c))?.parents ?? null);
      return parents.get(c)!;
    };
    const done = new Set<string>();
    for (const stack = [...not]; stack.length; ) {
      const c = stack.pop()!;
      if (done.has(c)) continue;
      done.add(c);
      stack.push(...((await parentsOf(c)) ?? []));
    }
    const out: string[] = [];
    for (const start of from) {
      const stack: [string, boolean][] = [[start, false]];
      while (stack.length) {
        const [c, parentsOut] = stack.pop()!;
        if (done.has(c)) continue;
        if (parentsOut) {
          done.add(c);
          out.push(c);
          continue;
        }
        const ps = await parentsOf(c);
        if (!ps) {
          done.add(c);
          continue;
        }
        stack.push([c, true]);
        for (const p of ps) if (!done.has(p)) stack.push([p, false]);
      }
    }
    return out;
  }

  /** The commits kept and served, as worked out, by the refs they were worked out from (every one, or a device's). */
  private readonly keptMemo = new Map<string, Set<string>>();

  /**
   * The commits kept here, and served (0956): each chain's own line, from its tip back by its first parents to its
   * latest whole pack; and, of the commits of other chains those name as parents (item 3), each whose chain no ref here
   * holds (let go of, or not taken: this chain alone keeps it, until its next whole pack, item 7), or holds behind it
   * (to be taken next), with its own line, and so on. A commit of a chain held here that its line has passed (made whole
   * since, by the number its device signed) is not kept: that chain's whole pack holds what it left. Not the previous
   * whole packs on `sealed-before`, kept by a collection but never served.
   */
  private async keptCommits(sealed: Repository, of?: Ref[]): Promise<Set<string>> {
    const refs = of ?? (await sealed.refs(SEALED_REFS));
    const key = refs.map((r) => `${r.name} ${r.oid}`).sort().join('\n');
    const memo = this.keptMemo.get(key);
    if (memo) return memo;
    const tipOf = new Map(refs.map((r) => [r.name.slice(SEALED_REFS.length), r.oid]));
    const kept = new Set<string>();
    const todo: { space: string; commit: string }[] = [];
    const keepLine = async (space: string, tip: string) => {
      for (const c of await this.lineOf(sealed, tip)) {
        if (kept.has(c)) continue;
        kept.add(c);
        todo.push({ space, commit: c });
      }
    };
    for (const [name, tip] of tipOf) await keepLine(name.slice(0, name.indexOf('/')), tip);
    const seqs = new Map<string, number | null>();
    const seq = async (c: string) => {
      if (!seqs.has(c)) seqs.set(c, seqOf(await sealed.rawCommit(c)));
      return seqs.get(c)!;
    };
    while (todo.length) {
      const { space, commit } = todo.pop()!;
      for (const p of (await sealed.commit(commit))?.parents.slice(1) ?? []) {
        if (kept.has(p) || !(await sealed.has(p))) continue;
        const device = await this.deviceOf(sealed, p);
        const held = device ? tipOf.get(`${space}/${device}`) : undefined;
        if (held) {
          const [mine, theirs] = [await seq(p), await seq(held)];
          if (mine !== null && theirs !== null && mine <= theirs) continue;
        }
        await keepLine(space, p);
      }
    }
    if (this.keptMemo.size >= KEPT_MEMO_MOST) this.keptMemo.clear();
    this.keptMemo.set(key, kept);
    return kept;
  }

  /**
   * The blobs a sealed commit's trees name; null where the commit or a tree of it is not here (1043). A fetch of a
   * release before kept a commit as it came, before its trees: broken off between them, it left the commit here without
   * them, and where no device served that commit any more (its chain made whole since) nothing brought them. Reading
   * such a commit's tree fails, so every reader asks here first and treats it as a commit whose parts are not here.
   */
  private async blobsOf(sealed: Repository, commit: string): Promise<string[] | null> {
    const top = await sealed.treeAt(commit);
    if (!top) return null;
    const out: string[] = [];
    for (const stack = [top]; stack.length; ) {
      const tree = stack.pop()!;
      if (!(await sealed.has(tree))) return null;
      for (const e of await sealed.list(tree)) {
        if (e.type === 'tree') stack.push(e.oid);
        else out.push(e.oid);
      }
    }
    return out;
  }

  /** A sealed commit's objects: itself, its trees, and the blobs they name; those of its trees not here left out. */
  private async objectsOf(sealed: Repository, commit: string): Promise<string[]> {
    const out = [commit];
    const top = await sealed.treeAt(commit);
    if (!top) return out;
    for (const stack = [top]; stack.length; ) {
      const tree = stack.pop()!;
      out.push(tree);
      if (!(await sealed.has(tree))) continue;
      for (const e of await sealed.list(tree)) {
        if (e.type === 'tree') stack.push(e.oid);
        else out.push(e.oid);
      }
    }
    return out;
  }

  private get collectedFile(): string {
    return inState(this.ctx.stateDir(), 'sealed-collected.json');
  }

  /** The chains here whose signers read their spaces no more, by `<space>/<device>`, as last looked at (letGoOfUnread). */
  private readonly unread = new Set<string>();

  /**
   * Others' chains looked at by who reads their spaces now (step 7, part 4): one whose signer reads its space no more is
   * from then said and served no more, and said again where its signer reads it again. It is let go of, and collected,
   * once a base here says it holds all of it: one some chain still said begins on, made and signed by a device whose
   * person reads the space. One no such base holds is kept, however long: it may be the last copy. This device's own
   * chains it never lets go of: their numbers run on.
   */
  letGoOfUnread(): Promise<void> {
    if (this.closed) return Promise.resolve();
    return this.writing(() => this.reading(async () => {
      if (this.closed) return;
      const sealed = await this.sealed();
      const was = [...this.unread].sort().join(' ');
      const refs = new Map((await sealed.refs(SEALED_REFS)).map((r) => [r.name.slice(SEALED_REFS.length), r.oid]));
      for (const name of [...this.unread]) if (!refs.has(name)) this.unread.delete(name);
      for (const name of refs.keys()) {
        const m = CHAIN.exec(name);
        if (!m || m[2] === this.ctx.myKey()) continue;
        const keeps = await this.ctx.keeps(m[2]!, m[1]!);
        if (keeps) this.unread.delete(name);
        else if (keeps === false) this.unread.add(name);
      }
      let gone = false;
      for (const name of [...this.unread]) {
        const [, space, device] = CHAIN.exec(name)!;
        if (!(await this.heldByBase(sealed, space!, device!, refs.get(name)!))) continue;
        await sealed.deleteRef(`${SEALED_REFS}${name}`);
        this.unread.delete(name);
        this.keyless.delete(name);
        this.refusedTip.delete(name);
        if (this.damaged[name]) await this.lookOver(sealed, [name]);
        await this.unrefuse(space!, device!);
        this.ctx.log(`peers: a sealed ref of ${device!.slice(0, 8)}… let go of: its person reads the space no more, and a whole pack made since holds it`);
        gone = true;
      }
      if (gone) {
        this.keptMemo.clear();
        this.collectSoon();
      }
      if (gone || [...this.unread].sort().join(' ') !== was) this.ctx.moved();
    }));
  }

  /** Whether a base here says it holds a device's chain as far as `tip`: made by one who reads the space, and begun on or its maker's still. */
  private async heldByBase(sealed: Repository, space: string, device: string, tip: string): Promise<boolean> {
    const seq = await this.numberOf(sealed, `${space}/${device}`, tip);
    if (seq === null) return false;
    for (const { root } of await this.basesOf(sealed, space)) {
      const raw = await sealed.rawCommit(root);
      if ((heldBy(raw).get(device) ?? -1) < seq) continue;
      const maker = await this.deviceOf(sealed, root);
      const signed = splitSignature(raw!);
      if (!maker || maker === device || !signed || sshSigner(signed.payload, signed.armored) !== (await this.ctx.signingKeyOf(maker))) continue;
      // Never on the word of one damaged here: a part of what it holds may be nowhere else.
      if ((maker === this.ctx.myKey() || (await this.ctx.keeps(maker, space))) && !(await this.shapeOf(sealed, root))) return true;
    }
    return false;
  }

  /** The number a chain's last commit was signed with; as it was read here, where the commit itself is lost. */
  private async numberOf(sealed: Repository, name: string, tip: string): Promise<number | null> {
    const raw = await sealed.rawCommit(tip);
    const read = raw ? undefined : (await this.loadRead())[name];
    return raw ? seqOf(raw) : read?.commit === tip ? (read.seq ?? null) : null;
  }

  /** The chains here that lack something, by `<space>/<device>` (sealedDamage.ts): read as the repository is opened. */
  private damaged: Damaged = {};
  /** What a device has already given all it has of, for a damaged chain: `<device> <chain> <its tip there>`, not asked again for it. */
  private readonly gaveNone = new Set<string>();
  /**
   * The sealed blob a fetch was in the middle of as its link went, and what had come of it: one, of a part's size at
   * most, in memory. The next fetch from any device goes on from there, and the blob is checked by its name as any is.
   */
  private partBegun: { id: string; pieces: Buffer[]; by: object | null } | null = null;
  private mendTimer: ReturnType<typeof setTimeout> | null = null;
  private doubtTimer: ReturnType<typeof setTimeout> | null = null;
  private doubtedAt = -Infinity;

  private get anyDamaged(): boolean {
    return Object.keys(this.damaged).length > 0;
  }

  /** Where a ref is, its commit here or not (`resolve` says none where it is not). */
  private async tipAt(sealed: Repository, ref: string): Promise<string | null> {
    return (await sealed.refs(ref)).find((r) => r.name === ref)?.oid ?? null;
  }

  private get mendWait(): number {
    return this.ctx.mendWait?.() ?? MEND_WAIT_MS;
  }

  /** Whether what a damaged chain lacks has been waited for long enough. */
  private waitedOut(d: { at: number }): boolean {
    return Date.now() - d.at >= this.mendWait;
  }

  /**
   * What is kept here looked over for damage: every object each chain needs looked for, and, in `full`, each object read
   * first and the damaged ones taken out. A chain that lacks some is from then as one not held, and every device met is
   * asked for it. Its previous whole packs (`sealed-before`) are not mended: one damaged is let go of, a spare.
   */
  async check(o: { full: boolean }): Promise<void> {
    if (this.closed) return;
    const sealed = await this.sealed();
    const found = o.full ? await damagedIn(sealed, () => this.closed) : [];
    if (this.closed) return;
    const was = new Set(Object.keys(this.damaged));
    const mended = await this.writing(() => this.reading(async () => {
      if (this.closed) return false;
      const out = found.length ? await takeOut(sealed, found) : 0;
      if (out) this.ctx.log(`peers: the sealed repository looked over: ${out} damaged object${out > 1 ? 's' : ''} taken out, to be had from another device`);
      this.forget();
      for (const r of await sealed.refs(SEALED_BEFORE)) if ((await lacksOf(sealed, r.oid)).length) await sealed.deleteRef(r.name);
      return this.lookOver(sealed, (await sealed.refs(SEALED_REFS)).map((r) => r.name.slice(SEALED_REFS.length)));
    }));
    if (this.closed) return;
    const more = Object.keys(this.damaged).filter((name) => !was.has(name));
    if (mended) this.mended();
    if (!more.length) return;
    this.ctx.log(`peers: ${more.length} sealed ref${more.length > 1 ? 's' : ''} here lack${more.length > 1 ? '' : 's'} a part: asked of every device met`);
    this.gaveNone.clear();
    // Said no more, until mended; and asked for.
    this.ctx.moved();
    this.ctx.askAll?.();
    this.mendLater();
  }

  /**
   * A step of the pass through what is kept here (1081; history-walk.ts): its objects after `after` read, each checked
   * against its id. One that cannot be read: all of it looked over soon, the damaged taken out (check, in full).
   */
  async readOn(after: string, maxBytes: number): Promise<ReadOn> {
    const read = await readOn(await this.sealed(), after, maxBytes, () => this.closed);
    if (read.unsound.length) this.doubted();
    return read;
  }

  /** What was worked out from objects that may be here no more: worked out again. */
  private forget(): void {
    this.lines.clear();
    this.stood.clear();
    this.bytesOf.clear();
    this.keptMemo.clear();
  }

  /** What these chains lack looked for (in the turn of the writing), and kept: whether one damaged before is whole now, or gone. */
  private async lookOver(sealed: Repository, names: string[]): Promise<boolean> {
    let mended = false;
    let changed = false;
    for (const name of new Set(names)) {
      const tip = await this.tipAt(sealed, `${SEALED_REFS}${name}`);
      const lacks = tip ? await lacksOf(sealed, tip) : [];
      const was = this.damaged[name];
      if (lacks.length) this.damaged[name] = { at: was?.at ?? Date.now(), lacks };
      else if (was) {
        delete this.damaged[name];
        mended = true;
      }
      changed ||= JSON.stringify(was) !== JSON.stringify(this.damaged[name]);
    }
    if (changed) await writeDamaged(this.ctx.stateDir(), this.damaged);
    return mended;
  }

  /** A damaged chain is whole again: said and served, and read on, and what this device could not write meanwhile written. */
  private mended(): void {
    if (this.closed) return;
    this.ctx.log(`peers: a damaged sealed ref mended${this.anyDamaged ? `, ${Object.keys(this.damaged).length} to go` : ''}`);
    this.forget();
    // One that did not open may have been the damage's doing.
    this.unreadable.clear();
    this.ctx.moved();
    this.ctx.again?.();
    void this.read().catch((e: Error) => this.ctx.log(`peers: sealed refs not read: ${e.message}`));
  }

  /** This device's spaces looked at again as the first damaged chain has been waited for long enough. */
  private mendLater(): void {
    if (this.mendTimer) clearTimeout(this.mendTimer);
    this.mendTimer = null;
    const left = Object.values(this.damaged).map((d) => d.at + this.mendWait - Date.now()).filter((ms) => ms > 0);
    if (this.closed || !left.length) return;
    this.mendTimer = setTimeout(() => {
      this.mendLater();
      this.ctx.again?.();
    }, Math.min(...left) + 100);
    (this.mendTimer as { unref?: () => void }).unref?.();
  }

  /**
   * Whether a base made now of what `want` reaches would stand in for another's chain: one damaged here, waited for long
   * enough; or one whose signer is no longer in, or reads the space no more (1162): a carrier takes it no more, so what
   * others' packs build on is missing wherever it was not held before. In no sound base yet, and all of its work read
   * here. One not all read is not: a base would not hold it.
   */
  private async standsInByBase(sealed: Repository, space: string, want: string[]): Promise<boolean> {
    let holds: Map<string, number> | null = null;
    for (const { name: ref, oid: tip } of await sealed.refs(`${SEALED_REFS}${space}/`)) {
      const name = ref.slice(SEALED_REFS.length);
      const device = CHAIN.exec(name)?.[2];
      if (!device || device === this.ctx.myKey()) continue;
      const d = this.damaged[name];
      if (!(d ? this.waitedOut(d) : await this.signerOut(device, space))) continue;
      const seq = await this.numberOf(sealed, name, tip);
      if (seq === null || (await this.heldByBase(sealed, space, device, tip))) continue;
      holds ??= await this.holding(space, want);
      if ((holds.get(device) ?? -1) >= seq) return true;
    }
    return false;
  }

  /** Whether a chain's signer is out, or reads the space no more, as far as can be told: what a carrier takes no more (notTaken). */
  private async signerOut(device: string, space: string): Promise<boolean> {
    return !this.ctx.reads(device, space) && (await this.ctx.keeps(device, space)) !== null;
  }

  /** The damaged chains no device has mended for a while, nor a sound base stands in for, for Health: whose, and since when. */
  async unmended(): Promise<{ space: string; device: string; at: number }[]> {
    const sealed = await this.sealed();
    const out: { space: string; device: string; at: number }[] = [];
    for (const [name, d] of Object.entries(this.damaged)) {
      const m = CHAIN.exec(name);
      const tip = m ? await this.tipAt(sealed, `${SEALED_REFS}${name}`) : null;
      if (!m || !tip || !this.waitedOut(d) || (await this.heldByBase(sealed, m[1]!, m[2]!, tip))) continue;
      out.push({ space: m[1]!, device: m[2]!, at: d.at });
    }
    return out;
  }

  /** Something here could not be read as it was served: all of it looked over soon. */
  private doubted(): null {
    if (this.closed || this.doubtTimer || Date.now() - this.doubtedAt < DOUBT_APART_MS) return null;
    this.doubtedAt = Date.now();
    this.doubtTimer = setTimeout(() => {
      this.doubtTimer = null;
      void this.check({ full: true }).catch((e: Error) => this.ctx.log(`peers: the sealed repository not looked over: ${e.message}`));
    }, DOUBT_MS);
    (this.doubtTimer as { unref?: () => void }).unref?.();
    return null;
  }

  private collectTimer: ReturnType<typeof setTimeout> | null = null;
  private collectedAt = 0;

  /**
   * The sealed repository collected by what is kept (0956), every other object taken away (a loose one once older than
   * `graceMs`, an hour where not said) and what is kept packed: what it did, or null where closed. In the order of its
   * writing and reading, so that nothing it takes away is written or read meanwhile but by a fetch, whose objects are
   * young. Nothing, and null, while what a chain needs cannot be told (untold, 1089).
   */
  collect(o: { graceMs?: number } = {}): Promise<SealedCollected | null> {
    if (this.closed) return Promise.resolve(null);
    return this.writing(() => this.reading(async () => {
      if (this.closed) return null;
      const sealed = await this.sealed();
      const untold = await this.untold(sealed);
      if (untold) {
        this.collectedAt = Date.now();
        if (this.untoldSaid !== untold) this.ctx.log(`peers: the sealed repository not collected: a part of the sealed ref ${untold} is not here, so what it needs cannot be told`);
        this.untoldSaid = untold;
        return null;
      }
      this.untoldSaid = null;
      const commits = await this.keptCommits(sealed);
      const before = (await sealed.refs(SEALED_BEFORE)).map((r) => r.oid);
      const keep = new Set<string>();
      for (const c of [...commits, ...before]) if (await sealed.has(c)) for (const id of await this.objectsOf(sealed, c)) keep.add(id);
      // Any other ref (none is made here): all it reaches, as git keeps it.
      for (const r of await sealed.refs('refs/')) {
        if (r.name.startsWith(SEALED_REFS) || r.name.startsWith(SEALED_BEFORE)) continue;
        for (const c of await this.reach(sealed, [r.oid])) for (const id of await this.objectsOf(sealed, c)) keep.add(id);
      }
      const done = await sealed.keepOnly([...keep], { graceMs: o.graceMs ?? COLLECT_GRACE_MS });
      this.keptMemo.clear();
      this.collectedAt = Date.now();
      const said: SealedCollected = { at: this.collectedAt, commits: commits.size, objects: keep.size, dropped: done.dropped, packed: done.packed };
      await writePrivate(this.collectedFile, JSON.stringify(said));
      // The binary files' copies no longer here forgotten: sealed again where a pack next leaves one out.
      const copies = await this.loadCopies();
      let forgot = false;
      for (const of of Object.values(copies)) {
        for (const [oid, copy] of Object.entries(of)) {
          if (keep.has(copy.tree)) continue;
          delete of[oid];
          forgot = true;
        }
      }
      if (forgot) await this.saveCopies();
      this.bytesOf.clear();
      if (done.dropped) this.ctx.log(`peers: the sealed repository collected: ${done.dropped} objects taken away, ${keep.size} kept`);
      return said;
    }));
  }

  /** The chain last said to keep the sealed repository from being collected (untold): said once. */
  private untoldSaid: string | null = null;

  /**
   * A chain here, by `<space>/<device>`, of which not all that it needs can be told (1089): a commit of its line is not
   * here, or a tree of one, so what lies beneath is named by nothing here, the whole pack it goes on from too, and would be
   * taken away as no chain's. Null where there is none. Not one a sound base here holds all of: nothing of it is needed.
   */
  private async untold(sealed: Repository): Promise<string | null> {
    for (const { name: ref, oid } of await sealed.refs(SEALED_REFS)) {
      const name = ref.slice(SEALED_REFS.length);
      const [space, device] = name.split('/');
      for (const c of await this.lineOf(sealed, oid)) {
        if (await this.blobsOf(sealed, c)) continue;
        if (await this.heldByBase(sealed, space!, device!, oid)) break;
        return name;
      }
    }
    return null;
  }

  /** A collection soon (COLLECT_SOON_MS, or `ms`), no sooner than COLLECT_APART_MS after the last; one for all asked meanwhile. */
  private collectSoon(ms = COLLECT_SOON_MS): void {
    if (this.closed || this.collectTimer) return;
    this.collectTimer = setTimeout(() => {
      this.collectTimer = null;
      void this.collect().catch((e: Error) => this.ctx.log(`peers: the sealed repository not collected: ${e.message}`));
    }, Math.max(ms, this.collectedAt + COLLECT_APART_MS - Date.now()));
    (this.collectTimer as { unref?: () => void }).unref?.();
  }

  /** A collection soon where loose objects have piled up (about COLLECT_LOOSE): they are packed by it. */
  private async collectIfLoose(): Promise<void> {
    if (this.closed || this.collectTimer || !this.repo) return;
    const objects = join(await this.repo.gitDir(), 'objects');
    // A sixteenth of the folders counted, as git's gc --auto counts one in 256.
    let n = 0;
    // eslint-disable-next-line kuraa/read-not-absent -- a count only: a folder not read counts none
    for (let i = 0; i < 16; i++) n += (await readdir(join(objects, `0${i.toString(16)}`)).catch(() => [])).length;
    if (n * 16 > COLLECT_LOOSE) this.collectSoon();
  }

  /** Once the sealed repository is first opened: a collection where none was made for a day, or ever (0956). */
  private async collectOnStart(): Promise<void> {
    let last: Partial<SealedCollected> | null = null;
    try {
      last = JSON.parse((await readIfThere(this.collectedFile)) ?? 'null') as Partial<SealedCollected> | null;
    } catch {
      // Not read: collected as one never collected.
    }
    if (typeof last?.at === 'number') this.collectedAt = Math.min(last.at, Date.now());
    if (!last?.at || Date.now() - last.at > COLLECT_EVERY_MS) this.collectSoon(COLLECT_START_MS);
  }

  private closed = false;

  close(): void {
    this.closed = true;
    this.partBegun = null;
    if (this.collectTimer) clearTimeout(this.collectTimer);
    this.collectTimer = null;
    if (this.baseTimer) clearTimeout(this.baseTimer);
    this.baseTimer = null;
    if (this.mendTimer) clearTimeout(this.mendTimer);
    if (this.doubtTimer) clearTimeout(this.doubtTimer);
    this.repo?.close();
    this.repo = null;
  }
}

/** Bytes written to a stream, waited on where it asks to be (a part is 8 MiB). */
async function send(stream: Duplex, bytes: Buffer): Promise<void> {
  if (stream.destroyed) throw new Error('the stream closed');
  if (stream.write(bytes)) return;
  await new Promise<void>((done, failed) => {
    const off = () => {
      stream.off('drain', drained);
      stream.off('close', closed);
    };
    const drained = () => {
      off();
      done();
    };
    const closed = () => {
      off();
      failed(new Error('the stream closed'));
    };
    stream.once('drain', drained).once('close', closed);
  });
}

/** A sealed part or envelope as stored: its epoch's name, nonce, tag and sealed body; null where too short (step 4 opens it). */
export function sealedHead(bytes: Buffer): { epoch: string; nonce: Buffer; tag: Buffer; body: Buffer } | null {
  if (bytes.length < HEAD_BYTES) return null;
  return { epoch: bytes.subarray(0, 32).toString('hex'), nonce: bytes.subarray(32, 56), tag: bytes.subarray(56, 72), body: bytes.subarray(72) };
}
