// TRANSITION(0868, until 0.35): the pack logs, the way sealed work travelled before sealed refs (0868), carried and read
// beside them until the trial ends (step 7): this module, its store (`pack-logs/`, `pack-logs.json`), the `pack-logs`
// message (messages.ts) and what counts on them (`large`, `away`, lent blocks) go together, once refs are the one way.
//
// Sealed pack logs between readers (0073, step 3a): for each space its person reads, this device keeps a Hypercore of
// its own, sealed by the space's keys (spaceKeyring.ts), and appends a pack to it as the space's branches move here:
// an envelope (the branches, the commits it builds on, how many blocks follow) and the thin pack from the tips of the
// pack before (Repository.writePack), in blocks of 1 MiB. Readers' devices learn of each other's logs by the device's
// signed word binding a log to it, replicate them on the link, and take each pack in as a fetched pack is taken
// (quarantined, checked, kept), on refs of their own (SEALED_SPACES), from which they are brought into the space (step
// 3b, bringing.ts). Part of a workspace's node (node.ts), which it reaches through SealedPacksContext.
//
// From time to time a pack is a **snapshot** (step 3c): the whole space, its whole history, built on nothing: a log's
// first pack, and the next once the packs since the last snapshot come to as much as it. A device new to a log starts at
// its latest snapshot (said beside the log's binding), never reading what came before; and each device that holds a
// log keeps its last two snapshots and the packs after the newer, clearing the rest (0073, *Decided* 11).
//
// A log's first pack builds on what the device has taken of the space from others' logs, where it has taken any (0757):
// its readers have that too, so a device new to a space sends only what it adds, and its own first snapshot comes once
// its packs come to about as much as the snapshot it built on.
//
// In a sealed workspace its own history is a space too (0757), the **everyone-space** (`Policy.everyone`), read by every
// person in it: each member's device packs the workspace's branches (`refs/heads/*`) in a log of it, and they are
// brought in from there as a space's are (bringing.ts).
//
// A **carrier** (step 4: a server of a sealed workspace) reads no space. It is told every reader's log of the
// workspace, keeps each bound to a current reader's signing key whole, unopened (no key: its blocks as they came,
// sealed), and so passes them on to readers who meet it and not each other; one it keeps already it keeps on once its
// key is cut, while that key's person reads the space still (0859), as readers read it (0830). It counts what it keeps against each
// log's signer (CARRY_MOST), lets go of a log whose signer reads its space no more (a week after, UNREAD_GRACE_MS, so
// that what that device lent comes back to it first: 0756), and clears what the log's own device says it keeps no more
// (its older snapshot). A reader too reads nothing more of a log whose signer reads its space no more (readLog): what
// that device writes after, under an epoch it still holds, is not taken in.
//
// **Any device a carrier** (step 6): in a sealed workspace every device carries, in the same way, every log of the spaces
// its person does not read, whole, whatever it keeps of its own past versions (0829), as it reads
// those they do: a whole copy of the workspace, in plain of what it reads, sealed of what it does not. So every device
// there is told every log, and takes a log passed on by any device of the workspace, each judged by its signer.
//
// A **personal backup** on a git server (step 4c) held each of its person's devices' own logs as git holds anything,
// unable to read them: under `refs/kuraa/packs/<space>/<log>`, a commit of the log's binding and the blocks its device
// keeps, each as Hypercore stores it, sealed (`blocks/<index>`). A device reading the backup takes each log in as it takes
// one carried on a link, from where it left it. Since 0757 a backup is a copy of its device, the spaces read plain
// (backups.ts): no log is put there, and those put before are still taken in.
//
// Each block is sealed in Hypercore's place for it (its `encryption` provider), as 0073's spike had it: in the padding
// Hypercore leaves before each block, the epoch's name (32 bytes), a random nonce (24) and XChaCha20-Poly1305's tag
// (16); the log's key and the block's index its associated data, so a block opens only where it was written. A carrier
// (step 4) keeps the blocks as they are, padding and all, and opens none.
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { challengesFor, LARGE_FILE_BYTES, letGoFile, letGoListFor, openedListFor, unaccountedFor, type LetGoItem, type WholeCopies } from './letGo.js';
import { fileFromEntry, largeEntries } from './packEntries.js';
import { MAX_PROVED_BLOCKS, type BlocksAsked } from './pastVersions.js';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import Corestore, { type Core, type Encryption } from 'corestore';
import Protomux from 'protomux';
import { packLogText } from '@kuraa-writer/kernel/signed';
import { hashing, randomBytes } from '../base/crypto.js';
import { readIfThere, setAsideUnreadable, isThereFollowing } from '../base/files.js';
import { writePrivate, type KeyPair } from '../base/keys.js';
import type { Repository } from '../repository.js';
import { serialQueue } from '../base/serial.js';
import { SPACES } from '../base/spaceRefs.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import { CHANNEL_NAME, dataRefs } from './data.js';
import { checkReached, type FoundAt } from './objectCheck.js';
import type { PackSource } from './packs.js';
import { everyoneSpace } from './policy.js';
import type { SpaceKeyring } from './spaceKeyring.js';
import { openBlock, sealBlock, signHex, type EpochKey, type SigningKey } from '../signer.js';
import type { SealedRefs } from './sealedRefs.js';
import { inState } from '../base/stateFolder.js';
import { outgoing } from './packs.js';

/**
 * The stores whose pack logs are carried on each connection (1040). Two devices have one connection through the DHT for
 * all the workspaces they share (deviceSwarm.ts), and Corestore answers on a connection, for a log not open yet, from
 * the store that replicated on it last. So where several stores are on one, a log asked for is looked for in each.
 *
 * This takes over the answer Corestore itself gives on a connection for a log not open (its pairing of
 * 'hypercore/alpha') and calls its own `_attachMaybe` on each store: read from corestore 7.16 (lib and index.js,
 * replicate). Neither is part of what it promises, and the types do not say if one goes: the test that does is
 * hub-one-key.test.ts, "carries the pack logs of two sealed workspaces on the one connection two devices have".
 */
const storesOn = new WeakMap<object, Set<Corestore>>();

/** A store's logs carried on a connection (Corestore's replication), beside any other workspace's there. */
function carryOn(conn: PeerLink['conn'], store: Corestore): void {
  let on = storesOn.get(conn);
  if (!on) storesOn.set(conn, (on = new Set()));
  if (on.has(store)) return;
  on.add(store);
  store.replicate(conn);
  if (on.size < 2) return;
  const stores = on;
  const mux = Protomux.from(conn);
  type Asked = { closing?: boolean; _attachMaybe(mux: unknown, discoveryKey: Buffer): Promise<void> };
  mux.pair({ protocol: 'hypercore/alpha' }, async (discoveryKey) => {
    if (!discoveryKey || discoveryKey.byteLength !== 32) return;
    for (const s of stores as unknown as Set<Asked>) if (!s.closing) await s._attachMaybe(mux, discoveryKey);
  });
}

/** The workspace's own branches: what the everyone-space's packs carry (0757). */
const HEADS = 'refs/heads/';

/** Where the packs of another device's log are taken to: `<signing key>/<space>/heads/<branch>`. Hidden from every fetch. */
export const SEALED_SPACES = 'refs/kuraa/sealed-spaces/';

/** A device's own logs as a personal backup holds them (0073, step 4c): `<space>/<log key>`, here and there. Hidden from every fetch. */
export const PACKS = 'refs/kuraa/packs/';
/** Where the logs a personal backup holds are fetched to: `<remote>/<space>/<log key>`. Hidden from every fetch. */
export const BACKUP_PACKS = 'refs/kuraa/backup-packs/';

/** The most a carrier keeps of one signer's logs (0073, step 4: a flood costs its maker alone): 20 GiB. */
export const CARRY_MOST = 20 * 1024 ** 3;

/** The most of a device's former logs of a space it remembers as its own (0859), one for each signing key it had. */
const MOST_FORMER = 8;

/** How long a log's reader waits for its peers to say how long it is, before reading what it has (readLog). */
const UPDATE_WAIT = 10_000;

/** A pack's data blocks: 1 MiB each, well within a link's largest frame. */
export const BLOCK = 1024 * 1024;
/** The most a pack may be (2 GiB, as a fetch's most): an envelope saying more is not read. */
const MOST_BYTES = 2 * 1024 ** 3;

const EPOCH = 32;
const NONCE = () => sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
const TAG = () => sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES;
const HEX64 = /^[0-9a-f]{64}$/;
const OID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;

/** The associated data of a block: its log's key and its index, so it opens only where it was written. */
function placeOf(core: { key: Buffer | null }, index: number): Buffer {
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(index));
  return Buffer.concat([Buffer.from('kuraa-pack-block\0'), core.key ?? Buffer.alloc(32), at]);
}

/** Thrown where a block's epoch does not open here (yet): its lockbox has not come. */
export class NoKey extends Error {}

/** A space's keys as Hypercore's encryption provider: `current` seals what is appended; any epoch this device opens, opens. */
export class SpaceSealing implements Encryption {
  current: { epoch: string; key: EpochKey } | null = null;

  constructor(private readonly open: (epoch: string) => Promise<EpochKey | null>) {}

  padding(): number {
    return EPOCH + NONCE() + TAG();
  }

  encrypt(index: number, block: Buffer, _fork: number, core: { key: Buffer | null }): void {
    if (!this.current) throw new Error('no epoch to seal under');
    const head = block.subarray(0, this.padding());
    const { nonce, tag } = sealBlock(this.current.key, placeOf(core, index), block.subarray(this.padding()));
    Buffer.from(this.current.epoch, 'hex').copy(head, 0);
    nonce.copy(head, EPOCH);
    tag.copy(head, EPOCH + NONCE());
  }

  async decrypt(index: number, block: Buffer, core: { key: Buffer | null }): Promise<void> {
    const head = block.subarray(0, this.padding());
    const epoch = head.subarray(0, EPOCH).toString('hex');
    const key = await this.open(epoch);
    if (!key) throw new NoKey(`no key here for epoch ${epoch.slice(0, 8)}…`);
    const seal = { nonce: head.subarray(EPOCH, EPOCH + NONCE()), tag: head.subarray(EPOCH + NONCE()) };
    if (!openBlock(key, placeOf(core, index), block.subarray(this.padding()), seal)) throw new Error(`block ${index} does not open under its epoch`);
  }
}

/** A device's word that a space's pack log is its own: the log's key, the signing key that says so, its signature. */
export interface PackLogBinding {
  space: string;
  core: string;
  by: string;
  sig: string;
}

export function bindLog(workspace: string, space: string, core: string, signer: KeyPair): PackLogBinding {
  const by = signer.publicKey.toString('hex');
  return { space, core, by, sig: signHex('device', signer, packLogText(workspace, space, core, by)) };
}

/** A binding as another device sent it, checked for its shape and signature; null where it is not one. */
export function readBinding(workspace: string, v: unknown): PackLogBinding | null {
  if (!v || typeof v !== 'object') return null;
  const b = v as Record<string, unknown>;
  if (typeof b.space !== 'string' || !/^[0-9a-f]{32}$/.test(b.space) || typeof b.core !== 'string' || !HEX64.test(b.core) || typeof b.by !== 'string' || !HEX64.test(b.by) || typeof b.sig !== 'string' || !/^[0-9a-f]{128}$/.test(b.sig)) return null;
  try {
    return crypto.verify(Buffer.from(packLogText(workspace, b.space, b.core, b.by)), Buffer.from(b.sig, 'hex'), Buffer.from(b.by, 'hex')) ? { space: b.space, core: b.core, by: b.by, sig: b.sig } : null;
  } catch {
    return null;
  }
}

/**
 * A pack's envelope: its first block. The branches it carries, the commits it builds on, its data blocks and bytes. A
 * snapshot's carries the whole space and builds on nothing. The everyone-space's (0757) carries its device's own
 * shelves too (`data`: `<shelf>/<device key>` → commit, as `refs/kuraa/data/` names them), sealed as the rest.
 */
export interface Envelope {
  v: 1;
  kind: 'pack' | 'snapshot';
  refs: Record<string, string>;
  builds: string[];
  blocks: number;
  bytes: number;
  /**
   * A pack's large files held whole (0756, step 8), by id: where each entry starts in the pack and how long it is, so
   * one is fetched as the blocks that hold it. None where it has none (or was written before).
   */
  large?: Record<string, [number, number]>;
  data?: Record<string, string>;
  /**
   * A snapshot from a device that let past versions go (0769): each it leaves out, by id, where it is held whole (a
   * place in another log's newest snapshot that leaves nothing out), its size, and a commit and path that have it.
   */
  away?: Record<string, Away>;
}

/** A past version a snapshot left out (0769), and where it is held whole. */
export interface Away {
  log: string;
  at: number;
  entry: [number, number];
  size: number;
  commit: string;
  path: string;
}

/** A shelf's name in an envelope's `data`: as `refs/kuraa/data/` has it. */
const SHELF_REF = new RegExp(`^${CHANNEL_NAME}/[0-9a-f]{64}$`);

export function readEnvelope(block: Buffer): Envelope | null {
  let e: Record<string, unknown>;
  try {
    e = JSON.parse(block.toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (e.v !== 1 || (e.kind !== 'pack' && e.kind !== 'snapshot') || !e.refs || typeof e.refs !== 'object' || !Array.isArray(e.builds)) return null;
  const refs = Object.entries(e.refs as Record<string, unknown>);
  if (refs.length > 10_000 || !refs.every(([b, o]) => typeof o === 'string' && OID.test(o) && !!b && b.length <= 1000 && !/(^|\/)\.\.?(\/|$)|\/\/|[\x00-\x20\x7f~^:?*[\\]/.test(b))) return null;
  if (e.builds.length > 10_000 || !e.builds.every((o) => typeof o === 'string' && OID.test(o)) || (e.kind === 'snapshot' && e.builds.length)) return null;
  if (!Number.isSafeInteger(e.blocks) || !Number.isSafeInteger(e.bytes) || (e.bytes as number) < 0 || (e.bytes as number) > MOST_BYTES) return null;
  if ((e.blocks as number) !== Math.ceil((e.bytes as number) / BLOCK)) return null;
  const large = e.large === undefined ? undefined : largeOf(e.large, e.bytes as number);
  if (large === null) return null;
  const data = e.data === undefined ? [] : e.data && typeof e.data === 'object' ? Object.entries(e.data as Record<string, unknown>) : null;
  if (!data || data.length > 1000 || !data.every(([n, o]) => SHELF_REF.test(n) && typeof o === 'string' && OID.test(o))) return null;
  const away = e.away === undefined ? undefined : e.kind === 'snapshot' ? awayOf(e.away) : null;
  if (away === null) return null;
  return {
    v: 1, kind: e.kind, refs: Object.fromEntries(refs) as Record<string, string>, builds: e.builds as string[], blocks: e.blocks as number, bytes: e.bytes as number,
    ...(large ? { large } : {}),
    ...(data.length ? { data: Object.fromEntries(data) as Record<string, string> } : {}),
    ...(away ? { away } : {}),
  };
}

/** A snapshot's versions left out (0769), each where it is held; null where it is not one. */
function awayOf(v: unknown): Record<string, Away> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const all = Object.entries(v as Record<string, Record<string, unknown>>);
  if (all.length > 100_000) return null;
  const out: Record<string, Away> = {};
  for (const [oid, a] of all) {
    const { log, at, entry, size, commit, path } = a ?? {};
    if (!OID.test(oid) || typeof log !== 'string' || !/^[0-9a-f]{64}$/.test(log) || !Number.isSafeInteger(at) || (at as number) < 0) return null;
    if (!Array.isArray(entry) || entry.length !== 2 || !entry.every((n) => Number.isSafeInteger(n) && (n as number) > 0)) return null;
    if (!Number.isSafeInteger(size) || (size as number) < 0 || typeof commit !== 'string' || !OID.test(commit) || typeof path !== 'string' || !path || path.length > 4096) return null;
    out[oid] = { log, at: at as number, entry: entry as [number, number], size: size as number, commit, path };
  }
  return out;
}

/** A pack's list of its large files, each an id and its entry's place within `bytes`; null where it is not one. */
function largeOf(v: unknown, bytes: number): Record<string, [number, number]> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const all = Object.entries(v as Record<string, unknown>);
  if (all.length > 100_000) return null;
  for (const [oid, at] of all) {
    if (!OID.test(oid) || !Array.isArray(at) || at.length !== 2 || !at.every((n) => Number.isSafeInteger(n) && (n as number) > 0)) return null;
    if ((at[0] as number) + (at[1] as number) > bytes) return null;
  }
  return Object.fromEntries(all) as Record<string, [number, number]>;
}

/** What the sealed packs reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface SealedPacksContext {
  stateDir(): string;
  workspace(): string;
  git(): Repository;
  readonly identity: Identity;
  readonly keyring: SpaceKeyring;
  personOfDevice(device: string): string | null;
  /** The devices let in: none while this device reads itself as out and listens. */
  links(): Iterable<PeerLink>;
  /** Whether this device reads itself as out and listens still (nodeMembership.ts, listenOut): its logs neither said nor carried meanwhile. */
  listeningOut(): boolean;
  signingKeyNow(): Promise<SigningKey>;
  closing(): boolean;
  log(m: string): void;
  /** A pack taken in moved a device's refs of a space (`by`: the signing key its log is bound to): brought in (0073 step 3b). */
  taken(by: string, space: string): void;
  /** Whether this device carries, and whether another does (0073, step 4: a server of a sealed workspace). */
  carrier(): boolean;
  isCarrier(device: string): boolean;
  /** Whether the workspace is sealed (0073, *Decided* 15): every device told every log, any device's taken. */
  sealed(): boolean;
  /**
   * Whether this device, a person's, carries the logs of the spaces its person does not read (0073, step 6): in a
   * sealed workspace, any; whole, past versions fetched when opened or not (the device's setting, 0756: 0829).
   */
  carriesForOthers(): boolean;
  /** The signing key a device signs with here: whether a log is its own. */
  signingKeyOf(device: string): Promise<string | null>;
  /** This device's key: its own shelves are `<shelf>/<its key>` (0757: packed in the everyone-space's). */
  myKey(): string;
  /** This device's chains of the spaces, where the workspace chose sealed refs (0868): written beside its logs; else null. */
  refs?(): SealedRefs | null;
  /** Past versions were listed as let go of as a snapshot named them (0769): a round of keeping them, soon. */
  versionsListed?(): void;
  /** The whole copies this device reaches now (transfer.ts): a file a pack's snapshots hold, missing here, fetched from them (0804). */
  wholeCopies?(): WholeCopies | null;
  /** A carried log grew (0832): what this carrier keeps until its readers' sealed packs hold it, asked about again. */
  carriedGrew?(): void;
  /** Blocks of a carried log came (0849): work taken in, said to the members with how it stands. Once a second at most. */
  carriedTaken?(): void;
}

type LogsMessage = Extract<ControlMessage, { type: 'pack-logs' }>;

/** A log's blocks where they are read from (its core, or a backup): how many there are, and one opened, or null where it is not there. */
interface Blocks {
  length: number;
  get(index: number): Promise<Buffer | null>;
}

/** A snapshot in a log: its envelope's index, its data blocks, and (this device's own) its bytes. */
export interface Snapshot {
  at: number;
  blocks: number;
  bytes?: number;
  /** Its large files held whole, as its envelope says (0756). */
  large?: Record<string, [number, number]>;
  /** It left past versions out (0769: a device that let them go wrote it): never where another leaves one out on its word. */
  leaves?: true;
}

/**
 * What is kept of the logs, in pack-logs.json: this device's own (the branches its last pack carried, its last two
 * snapshots, the bytes of its packs since the newer), and others' (how far taken, the last two snapshots taken, and
 * where a device said the latest is, not yet read).
 */
interface State {
  /**
   * `base`: where its first pack built on others' logs (0757), about how large their snapshot was: its own comes then.
   * `data`: the shelves its last pack carried (the everyone-space's). `large`, `lent`, `lentChecks`: where its large
   * files are, and its blocks cleared once a carrier held them (0756). `named`: the log's name in the store, where it
   * is not the first, `packs/<space>`; `former`: the logs this device wrote the space in before, bound to signing keys
   * it has no more (0859: cut in a rotation or a recovery), the latest last.
   */
  mine: Record<string, { binding: PackLogBinding; refs: Record<string, string>; snapshots?: Snapshot[]; since?: number; base?: number; data?: Record<string, string>; large?: Record<string, OwnPlace>; lent?: number; lentChecks?: LentCheck[]; named?: string; former?: PackLogBinding[] }>;
  /**
   * `large`: where each of its packs this device took holds a large file whole, while its log keeps the pack; `lent`,
   * `lentChecks`: its blocks cleared here once a carrier held them, on a device that let go of past versions (0756).
   */
  theirs: Record<string, { binding: PackLogBinding; taken: number; snapshots?: Snapshot[]; latest?: number; large?: Record<string, OwnPlace>; lent?: number; lentChecks?: LentCheck[] }>;
  /** A carrier's (step 4): the logs it keeps, unopened, and where their own devices said their last two snapshots are. */
  carried?: Record<string, { binding: PackLogBinding; snapshots?: number[]; unread?: number }>;
}

/** A snapshot leaving past versions out (0769, snapshotLeaving): what it left out and where, what it carried, its pack. */
interface Leaving {
  away: Record<string, Away>;
  carried: string[];
  data: Buffer;
  large: Record<string, [number, number]> | undefined;
}

/** A challenge about a run of blocks this device cleared once a carrier held them (0756, step 8), kept to ask again. */
interface LentCheck {
  first: number;
  last: number;
  word: string;
  proof: string;
}

/** A log whose blocks a device that let go of past versions lends to the carriers (0756): its own, or another's it reads. */
interface Lendable {
  binding: PackLogBinding;
  snapshots?: Snapshot[];
  lent?: number;
  lentChecks?: LentCheck[];
}

/** Challenges kept for each run cleared, beside the one asked as it was. */
const LENT_CHECKS = 3;

/** How long a carrier keeps the log of a signer who reads its space no more (0756): time for what it let go of to come back. */
export const UNREAD_GRACE_MS = 7 * 24 * 3600_000;

/** Where a log holds a large file whole (0756, step 8): the pack's envelope's index, the entry's place in it. */
interface OwnPlace {
  at: number;
  entry: [number, number];
}

/** Whether a log keeps a block by its snapshots (0073, *Decided* 11): from its older snapshot on, but the packs between the two. */
function keptBy(snapshots: Snapshot[] | undefined, i: number): boolean {
  const [older, newer] = snapshots && snapshots.length > 1 ? snapshots : [undefined, snapshots?.[0]];
  if (!newer) return true;
  if (!older) return i >= newer.at;
  return i >= newer.at || (i >= older.at && i <= older.at + older.blocks);
}

/** The blocks of its log a place spans: its first and last. */
export function blocksOf(place: SealedPlace): [number, number] {
  const [offset, length] = place.entry;
  return [place.at + 1 + Math.floor(offset / BLOCK), place.at + 1 + Math.floor((offset + length - 1) / BLOCK)];
}

/** The last two snapshots, with one more. */
const lastTwo = (list: Snapshot[] | undefined, s: Snapshot) => [...(list ?? []).filter((x) => x.at !== s.at), s].sort((x, y) => x.at - y.at).slice(-2);

/** Where a version is held whole in a sealed snapshot (0756): the log, its snapshot's envelope's index, the entry's place in its pack. */
export interface SealedPlace {
  log: string;
  at: number;
  entry: [number, number];
}

/** A log's binding as it is said: with its latest snapshot, where there is one. */
type Said = PackLogBinding & { snapshot?: number };

/** Where a device said a log's latest snapshot is: an index, or undefined where it said none (or nothing that is one). */
function saidSnapshot(v: unknown): number | undefined {
  const at = (v as { snapshot?: unknown } | null)?.snapshot;
  return typeof at === 'number' && Number.isSafeInteger(at) && at >= 0 ? at : undefined;
}

/** The length up to which a log's blocks are all here from `from` (has(from, end) holds for every end up to it). */
async function heldTo(core: Core, from: number): Promise<number> {
  if (await core.has(from, core.length)) return core.length;
  let lo = from;
  let hi = core.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (await core.has(from, mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export class SealedPacks {
  private store: Corestore | null = null;
  private state: State | null = null;
  private readonly cores = new Map<string, Core>();
  private readonly carried = new WeakSet<PeerLink>();
  private readonly writing = serialQueue();
  private readonly reading = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();
  /** Others' logs whose next block's epoch does not open here (NoKey), each since when it has not (0777). */
  private readonly keyAwaited = new Map<string, number>();

  /**
   * Since when some log of a space this device's person reads has waited for its key (0777): its lockbox not come, as
   * another reader's device made it while this one was away, sealed to a key no carrier keeps. The earliest; null where
   * none waits. Not a space read no more, whose new epochs are rightly sealed to no device here.
   */
  async keyAwaitedSince(): Promise<number | null> {
    if (!this.keyAwaited.size) return null;
    const [state, r] = await Promise.all([this.load(), this.readers()]);
    const me = r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    const since = [...this.keyAwaited].filter(([core]) => {
      const space = state.theirs[core]?.binding.space;
      return !!space && r.reads(me, space);
    }).map(([, at]) => at);
    return since.length ? Math.min(...since) : null;
  }
  /** Logs a personal backup holds, by their key: the backup's commit of each, read before the log's core (step 4c). */
  private readonly backed = new Map<string, string>();
  private closed = false;

  constructor(private readonly ctx: SealedPacksContext) {}

  private get dir(): string {
    return inState(this.ctx.stateDir(), 'pack-logs');
  }

  private get file(): string {
    return inState(this.ctx.stateDir(), 'pack-logs.json');
  }

  private async load(): Promise<State> {
    if (this.state) return this.state;
    let state: State = { mine: {}, theirs: {} };
    // None only where there is no file: one that cannot be read now is thrown, and read again when next asked, never
    // taken for none and saved over (0832). One that is not JSON is set aside, and said.
    const text = await readIfThere(this.file);
    if (text !== null) {
      try {
        const raw = JSON.parse(text) as Partial<State>;
        state = { mine: raw.mine ?? {}, theirs: raw.theirs ?? {}, carried: raw.carried ?? {} };
      } catch (e) {
        const aside = await setAsideUnreadable(this.file);
        this.ctx.log(`peers: what is kept of the sealed packs' logs could not be read (${(e as Error).message}): set aside as ${aside}`);
      }
    }
    return (this.state ??= state);
  }

  private save(): Promise<void> {
    return writePrivate(this.file, JSON.stringify(this.state));
  }

  /** The store being opened: one opening for all who ask meanwhile, as a second on the same folder finds it locked. */
  private opening: Promise<Corestore> | null = null;

  private open(): Promise<Corestore> {
    if (this.store) return Promise.resolve(this.store);
    // Never made again once closed: a store opened as the host stops writes files in its folder (a server device's
    // copy, then sealed, would lose them halfway: 0073, step 4b).
    if (this.closed) return Promise.reject(new Error('closed'));
    this.opening ??= (async () => {
      await mkdir(this.dir, { recursive: true });
      const store = new Corestore(this.dir);
      await store.ready();
      if (this.closed) {
        await store.close();
        throw new Error('closed');
      }
      this.store = store;
      for (const link of this.ctx.links()) this.carry(link);
      return store;
    })().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  /** This device's own logs, opened: one session each, its sealing set before each append. */
  private readonly mineOpen = new Map<string, { core: Core; sealing: SpaceSealing }>();

  /**
   * A log's core, opened (this device's by its name, another's by its key), sealed by the space's keys. This device's
   * is named as its state says (`named`, given where the state does not say it yet: a log being begun).
   */
  private async core(binding: PackLogBinding, mine: boolean, named?: string): Promise<{ core: Core; sealing: SpaceSealing }> {
    const name = mine ? (named ?? (await this.load()).mine[binding.space]?.named ?? `packs/${binding.space}`) : null;
    const open = name ? this.mineOpen.get(name) : undefined;
    if (open) return open;
    const store = await this.open();
    const sealing = new SpaceSealing((epoch) => this.ctx.keyring.open(binding.space, epoch));
    const core = name ? store.get({ name, encryption: sealing }) : store.get({ key: Buffer.from(binding.core, 'hex'), encryption: sealing });
    await core.ready();
    if (name) this.mineOpen.set(name, { core, sealing });
    return { core, sealing };
  }

  /** Whether a log is one this device writes, or wrote before under a signing key it has no more (0859). */
  private ownLog(state: State, core: string): boolean {
    return Object.values(state.mine).some((m) => m.binding.core === core || !!m.former?.some((f) => f.core === core));
  }

  /**
   * Who reads a space for sealing (its audience alone, as step 2's keys), and whose each signing key is; and, where the
   * workspace is sealed, the ID its own history is sealed under (0757), else null.
   */
  private async readers(): Promise<{ reads(person: string | null | undefined, space: string): boolean; personOfKey: Map<string, string>; signerReads(key: string, space: string): boolean; everyone: string | null; sealedSpace(space: string): boolean }> {
    const [policy, sealing] = await Promise.all([this.ctx.identity.policy(), this.ctx.identity.sealing()]);
    const reads = (person: string | null | undefined, space: string) => !!person && policy.audienceReaders(space).has(person);
    return {
      reads,
      personOfKey: sealing.personOfKey,
      // Whether a log's signer reads its space, as a reader takes it: its key a reader's now, or a reader's once (0830,
      // as 0806 step 5 for key records), revoked or left behind in a recovery since, whose person reads it still. What it
      // wrote while theirs reaches this device from carriers and readers, never from its own device, which is out; the
      // commits in it are judged by its cut (cuts.ts) as they are brought in. So a recovery that let go of every device
      // that wrote a space, as one on a blank computer does, finds what they wrote in it on a carrier.
      signerReads: (key, space) => reads(sealing.personOfKey.get(key) ?? sealing.onceOfKey.get(key), space),
      everyone: policy.sealed ? policy.everyone : null,
      // Whether a space is sealed (Policy.spaceSealed): every one in a sealed workspace; in one not, those sealed on their
      // own (0938), whose logs alone a carrier keeps, as its servers read the rest.
      sealedSpace: (space) => policy.spaceSealed(space),
    };
  }

  /** Carry the logs over a link let in (Corestore's replication on the link members already have), once the store is open. */
  carry(link: PeerLink): void {
    if (!this.store || this.carried.has(link) || link.closed || !link.accepted || this.ctx.listeningOut()) return;
    this.carried.add(link);
    try {
      carryOn(link.conn, this.store);
    } catch (e) {
      this.ctx.log(`peers: pack logs not carried to ${link.key.slice(0, 8)}…: ${(e as Error).message}`);
    }
  }

  /** Whether this workspace's logs are carried on a connection (carryOn): one closed with its link, as Corestore is taken off a connection only as it closes (node.ts, linkUp). */
  carriesOn(conn: object): boolean {
    return !!this.store && !!storesOn.get(conn)?.has(this.store);
  }

  /**
   * The spaces' branches may have moved here: a pack appended to this device's log of each space its person reads,
   * where its branches are not where its last pack left them. Where the space's key is not ready here (prepare: no
   * epoch opens yet), not now. `readersChanged`: who reads may have changed, so each space's keys are prepared even
   * where it has not moved: a reader new to it given its lockbox now, not at its next change, so that it can start at
   * the log's latest snapshot.
   */
  spacesMoved(o: { readersChanged?: boolean } = {}): Promise<void> {
    return this.writing(async () => {
      if (this.closed || this.ctx.closing()) return;
      const git = this.ctx.git();
      const r = await this.readers();
      const me = await this.ctx.signingKeyNow();
      const mine = r.personOfKey.get(me.publicKey.toString('hex'));
      const bySpace = new Map<string, Record<string, string>>();
      for (const { name, oid } of await git.refs(SPACES)) {
        const m = /^refs\/spaces\/([0-9a-f]{32})\/heads\/(.+)$/.exec(name);
        if (m) bySpace.set(m[1]!, { ...bySpace.get(m[1]!), [m[2]!]: oid });
      }
      // The workspace's own history, in a sealed workspace (0757): its branches, packed as the everyone-space's, and
      // this device's own shelves beside them.
      let shelves: Record<string, string> = {};
      if (r.everyone) {
        const heads = Object.fromEntries((await git.refs(HEADS)).map(({ name, oid }) => [name.slice(HEADS.length), oid]));
        if (Object.keys(heads).length) bySpace.set(r.everyone, heads);
        const own = `/${this.ctx.myKey()}`;
        shelves = Object.fromEntries(Object.entries(await dataRefs(git)).filter(([n]) => n.endsWith(own)));
      }
      // Where the workspace chose sealed refs (0868, step 4), onto this device's chain alone: no pack log written.
      const chains = this.ctx.refs?.() ?? null;
      for (const [space, refs] of bySpace) {
        if (!r.reads(mine, space)) continue;
        if (chains) {
          if (o.readersChanged) await this.ctx.keyring.prepare(space).catch(() => null);
          await chains.append(space, refs, space === r.everyone ? shelves : {})
            .catch((e: Error) => this.ctx.log(`peers: a space's sealed ref not written: ${e.message}`));
          continue;
        }
        try {
          await this.pack(space, refs, me, !!o.readersChanged, space === r.everyone ? shelves : {});
        } catch (e) {
          this.ctx.log(`peers: a space's pack not sealed: ${(e as Error).message}`);
        }
      }
    });
  }

  private async pack(space: string, refs: Record<string, string>, me: KeyPair, readersChanged: boolean, shelves: Record<string, string>): Promise<void> {
    const state = await this.load();
    const held = state.mine[space];
    // Its log bound to a signing key this device has no more (0859): cut in a rotation of its person's recovery key, or
    // left behind in a recovery (0806, 0830). Its readers and carriers judge what it writes by that key's cut, and take
    // nothing written after it, so its packs go to a new log, bound to its key now, begun as a log is (on others' logs,
    // or a snapshot); the old one is left to carriers and readers as what it wrote while it was its.
    const myKey = me.publicKey.toString('hex');
    const rebound = !!held?.binding.by && held.binding.by !== myKey;
    const before = rebound ? undefined : held;
    const named = rebound ? `packs/${space}/${myKey.slice(0, 16)}` : undefined;
    const same = (a: Record<string, string>, b: Record<string, string>) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
    if (before && same(before.refs, refs) && same(before.data ?? {}, shelves)) {
      if (readersChanged) await this.ctx.keyring.prepare(space);
      return;
    }
    const ready = await this.ctx.keyring.prepare(space);
    if (!ready) return;
    const git = this.ctx.git();
    const binding = before ? before.binding : { space, core: '', by: '', sig: '' };
    const { core, sealing } = await this.core(binding, true, named);
    if (!before) Object.assign(binding, bindLog(this.ctx.workspace(), space, core.key!.toString('hex'), me));
    // A log's first pack builds on what this device has taken of the space from others' logs, where it has taken any
    // (0757): their readers have it too, so a device need not send the whole history again, nor hold it.
    const others = before ? null : await this.takenOfOthers(space, me);
    // A snapshot where the log has none (its first pack, unless it built on others'; then once its packs come to about
    // as much as their snapshot did), or the packs since the last come to as much as it. Never from a device that let
    // go of past versions (0756, *Whole copies* 7): a snapshot is a whole history, and a log clears its older packs
    // once one is written. Its packs build on the last, as ever; its first on others', or, with none taken, not at all.
    const newest = before?.snapshots?.at(-1);
    const since = before?.since ?? 0;
    const letGo = isThereFollowing(letGoFile(await git.gitDir()));
    const wanted = newest ? since >= (newest.bytes ?? 0) : others ? !others.builds.length : since >= (before?.base ?? 0);
    const want = [...new Set([...Object.values(refs), ...Object.values(shelves)])];
    const tmp = await outgoing(git);
    // A device that let past versions go (0756) writes its snapshot leaving them out where each is held for good, the
    // rest carried (0769); where it cannot, none, its packs building on the last, and its first on others'.
    let leaving: Leaving | null = null;
    if (letGo && wanted) {
      try {
        leaving = await this.snapshotLeaving(space, want, tmp, state);
      } catch (e) {
        this.ctx.log(`peers: a snapshot leaving past versions out not written: ${(e as Error).message}`);
      } finally {
        await rm(tmp, { force: true });
      }
    }
    if (letGo && !leaving && !before && !others?.builds.length) {
      this.ctx.log(`peers: a space's first pack not sealed here: this device let go of past versions, none it could leave out is held for good, and no other reader's log of it is taken here to build on`);
      return;
    }
    const snapshot = wanted && (!letGo || !!leaving);
    // Built on what the last pack carried, of it what is still here (a branch taken away and its commits gone: not).
    // Where a commit built on is gone from every log a reader reads (a branch forced back), the reader waits for this
    // log's next snapshot, read from as soon as it is said (takeFrom).
    const builds: string[] = snapshot ? [] : (others?.builds ?? []);
    if (!snapshot && before) for (const oid of new Set([...Object.values(before.refs), ...Object.values(before.data ?? {})])) if (await git.has(oid)) builds.push(oid);
    let data: Buffer;
    if (leaving) data = leaving.data;
    else {
      try {
        await git.writePack(want, builds, tmp);
        data = await readFile(tmp);
      } finally {
        await rm(tmp, { force: true });
      }
    }
    const blocks: Buffer[] = [];
    for (let at = 0; at < data.length; at += BLOCK) blocks.push(data.subarray(at, at + BLOCK));
    const large = leaving ? leaving.large : await this.largeIn(data);
    const away = leaving && Object.keys(leaving.away).length ? leaving.away : undefined;
    const envelope: Envelope = {
      v: 1, kind: snapshot ? 'snapshot' : 'pack', refs, builds, blocks: blocks.length, bytes: data.length,
      ...(large ? { large } : {}), ...(Object.keys(shelves).length ? { data: shelves } : {}), ...(away ? { away } : {}),
    };
    sealing.current = ready;
    const at = core.length;
    await core.append([Buffer.from(JSON.stringify(envelope)), ...blocks]);
    const snapshots = snapshot ? lastTwo(before?.snapshots, { at, blocks: blocks.length, bytes: data.length, ...(large ? { large } : {}), ...(away ? { leaves: true as const } : {}) }) : (before?.snapshots ?? []);
    const base = before?.base ?? (others?.builds.length ? others.base : undefined);
    // Where each large file is, in this log (0756): kept while the pack is, the newest place of each.
    const floor = snapshots.length > 1 ? snapshots[0]!.at : (snapshots[0]?.at ?? 0);
    const places = Object.fromEntries(Object.entries(before?.large ?? {}).filter(([, p]) => p.at >= floor));
    for (const [oid, entry] of Object.entries(large ?? {})) places[oid] = { at, entry };
    state.mine[space] = {
      binding,
      refs,
      snapshots,
      since: snapshot ? 0 : since + data.length,
      ...(base !== undefined && !snapshots.length ? { base } : {}),
      ...(Object.keys(shelves).length ? { data: shelves } : {}),
      ...(Object.keys(places).length ? { large: places } : {}),
      // Its blocks cleared once a carrier held them, kept as they were (lendLogs, auditLent).
      ...(before?.lent !== undefined ? { lent: before.lent } : {}),
      ...(before?.lentChecks?.length ? { lentChecks: before.lentChecks } : {}),
      ...((named ?? before?.named) ? { named: named ?? before!.named } : {}),
      ...(rebound ? { former: [...(held!.former ?? []), held!.binding].slice(-MOST_FORMER) } : before?.former?.length ? { former: before.former } : {}),
    };
    await this.save();
    if (rebound) {
      this.ctx.log(`peers: this device's pack log of a space was bound to a signing key it has no more (${held!.binding.by.slice(0, 8)}…): its packs go to a new log (${binding.core.slice(0, 8)}…), bound to its key now`);
      const old = held!.named ?? `packs/${space}`;
      const open = this.mineOpen.get(old);
      this.mineOpen.delete(old);
      await open?.core.close().catch(() => undefined);
    }
    // What it let go of followed to where the snapshot says it is, before the packs before it are cleared (0769).
    if (leaving) await this.followOwn(binding.core, at, leaving);
    if (snapshot) await this.clear(core, snapshots);
    // Said where its latest snapshot is now, or, a new log that built on others', that it is.
    if (snapshot || !before) this.sayAll();
  }

  /**
   * A snapshot of `want` from a device that let past versions go (0769), written to `tmp`: each version it let go of
   * that the snapshot reaches left out where another log's newest snapshot that leaves nothing out holds it whole
   * (`away`: that place), else carried (read from where its list says, put in for the pack, let go of again), and
   * held whole in it. Null where one cannot be had now, or a version carried is held in it only as a change of another.
   */
  private async snapshotLeaving(space: string, want: string[], tmp: string, state: State): Promise<Leaving | null> {
    const git = this.ctx.git();
    const list = letGoListFor(await git.gitDir());
    let p = await git.writePackLeaving(want, [], tmp);
    const away: Record<string, Away> = {};
    const carry = new Map<string, Buffer>();
    for (const [oid] of p.left) {
      const item = await list.get(oid);
      if (!item) return null;
      const held = this.heldForGood(space, oid, state);
      if (held) {
        away[oid] = { ...held, size: item.size, commit: item.commit, path: item.path };
        continue;
      }
      const place = item.sealed ?? (await this.whereIs(space, oid));
      const bytes = place ? await this.versionFrom(place, oid) : null;
      if (!bytes) return null;
      carry.set(oid, bytes);
    }
    if (carry.size) {
      try {
        for (const [oid, bytes] of carry) if ((await git.writeBlob(bytes)) !== oid) return null;
        p = await git.writePackLeaving(want, [], tmp);
      } finally {
        // Let go of again: those still let go of (0815). One opened meanwhile (fetched back, taken off the list, kept
        // as opened) is the device's again, never dropped unlisted.
        const keptOpened = new Set(await openedListFor(await git.gitDir()).kept());
        const again: string[] = [];
        for (const oid of carry.keys()) if ((await list.get(oid)) && !keptOpened.has(oid)) again.push(oid);
        if (again.length) await git.dropVersions(again);
      }
      if (p.left.some(([oid]) => !away[oid])) return null;
    }
    const data = await readFile(tmp);
    const large = await this.largeIn(data);
    if ([...carry.keys()].some((oid) => !large?.[oid])) return null;
    return { away, carried: [...carry.keys()], data, large };
  }

  /**
   * Where a version is held for good in a space (0769): whole in the newest snapshot of another device's log, that
   * snapshot leaving nothing out (its device keeps the full history, and its next snapshot holds it again). Never one
   * that left versions out itself: two devices that let go would each rely on the other, and lose it as both roll.
   */
  private heldForGood(space: string, oid: string, state: State): SealedPlace | null {
    for (const t of Object.values(state.theirs)) {
      if (t.binding.space !== space || !t.binding.core) continue;
      const s = t.snapshots?.at(-1);
      const entry = s && !s.leaves ? s.large?.[oid] : undefined;
      if (entry) return { log: t.binding.core, at: s!.at, entry };
    }
    return null;
  }

  /**
   * After this device's snapshot that left versions out (0769): what it let go of moved in its list to where the
   * snapshot says, its challenges worked out afresh over those blocks as sealed (none where they are not here):
   * those carried, to the snapshot itself; those left out, to the snapshot that holds them.
   */
  private async followOwn(log: string, at: number, leaving: Leaving): Promise<void> {
    const list = letGoListFor(await this.ctx.git().gitDir());
    const moved = new Map<string, LetGoItem>();
    const places: [string, SealedPlace][] = [
      ...leaving.carried.map((oid): [string, SealedPlace] => [oid, { log, at, entry: leaving.large![oid]! }]),
      ...Object.entries(leaving.away).map(([oid, a]): [string, SealedPlace] => [oid, { log: a.log, at: a.at, entry: a.entry }]),
    ];
    for (const [oid, place] of places) {
      const item = await list.get(oid);
      if (!item) continue;
      const [first, last] = blocksOf(place);
      const raw = last - first < MAX_PROVED_BLOCKS ? await this.rawBlocks(place) : null;
      moved.set(oid, { ...item, sealed: place, challenges: raw ? challengesFor(raw) : [] });
    }
    if (moved.size) await list.add(moved);
  }

  /**
   * The versions a snapshot of another's left out (0769) that are not here: listed as let go of, at the place it
   * names, their challenges worked out over those blocks as sealed where they are here. A device of full history
   * fetches them back at its next round, told now; one that lets them go keeps them listed.
   */
  private async listAway(space: string, away: Record<string, Away>): Promise<void> {
    const git = this.ctx.git();
    const list = letGoListFor(await git.gitDir());
    const named = space === everyoneSpace(this.ctx.workspace()) ? '' : space;
    const items = new Map<string, LetGoItem>();
    for (const [oid, a] of Object.entries(away)) {
      if ((await list.get(oid)) || (await git.has(oid))) continue;
      const sealed = { log: a.log, at: a.at, entry: a.entry };
      const [first, last] = blocksOf(sealed);
      const raw = last - first < MAX_PROVED_BLOCKS ? await this.rawBlocks(sealed) : null;
      items.set(oid, { type: 'blob', size: a.size, space: named, commit: a.commit, path: a.path, sealed, ...(raw ? { challenges: challengesFor(raw) } : {}) });
    }
    if (!items.size) return;
    await list.add(items);
    this.ctx.log(`peers: ${items.size} past ${items.size === 1 ? 'version' : 'versions'} a snapshot left out listed as let go of, held whole in another log`);
    this.ctx.versionsListed?.();
  }

  /**
   * The tips this device has taken of a space from other devices' logs (SEALED_SPACES), still here, for a first pack to
   * build on; and about how large the latest snapshot taken of those logs is.
   */
  private async takenOfOthers(space: string, me: KeyPair): Promise<{ builds: string[]; base: number }> {
    const git = this.ctx.git();
    const own = me.publicKey.toString('hex');
    const builds = new Set<string>();
    for (const { name, oid } of await git.refs(SEALED_SPACES)) {
      const m = /^([0-9a-f]{64})\/([0-9a-f]{32})\/heads\//.exec(name.slice(SEALED_SPACES.length));
      if (m && m[1] !== own && m[2] === space && builds.size < 1000 && (await git.has(oid))) builds.add(oid);
    }
    let base = 0;
    for (const t of Object.values((await this.load()).theirs)) if (t.binding.space === space) base = Math.max(base, (t.snapshots?.at(-1)?.blocks ?? 0) * BLOCK);
    return { builds: [...builds], base };
  }

  /**
   * Where a pack holds its large files whole (0756, step 8), from its index, made as a pack taken in makes it (in a
   * quarantine, dropped after). None where it holds none, or the index could not be made (said).
   */
  private async largeIn(data: Buffer): Promise<Record<string, [number, number]> | undefined> {
    if (!data.length) return undefined;
    const git = this.ctx.git();
    let held: Awaited<ReturnType<Repository['quarantine']>> | null = null;
    try {
      held = await git.quarantine();
      await held.repo.takePack((async function* () {
        yield data;
      })());
      const dir = join(await held.repo.gitDir(), 'objects', 'pack');
      const idx = (await readdir(dir)).find((f) => f.endsWith('.idx'));
      if (!idx) return undefined;
      const large = largeEntries(data, await readFile(join(dir, idx)), LARGE_FILE_BYTES);
      return Object.keys(large).length ? large : undefined;
    } catch (e) {
      this.ctx.log(`peers: a pack's large files not listed: ${(e as Error).message}`);
      return undefined;
    } finally {
      await held?.drop();
    }
  }

  /** A log kept from its older snapshot on, without the packs between the two (kept: the last two snapshots, the packs after the newer). */
  private async clear(core: Core, snapshots: Snapshot[]): Promise<void> {
    const [older, newer] = snapshots.length > 1 ? snapshots : [undefined, snapshots[0]];
    if (!newer) return;
    const gaps: [number, number][] = older ? [[0, older.at], [older.at + 1 + older.blocks, newer.at]] : [[0, newer.at]];
    for (const [start, end] of gaps) if (end > start) await core.clear(start, end).catch((e: Error) => this.ctx.log(`peers: a pack log not cleared: ${e.message}`));
  }

  /** Which blocks of a log (by its key) this device holds, of how many: null where it holds none of the log open. */
  async held(coreKey: string): Promise<{ length: number; held: number[] } | null> {
    const core = [...this.mineOpen.values()].find((m) => m.core.key?.toString('hex') === coreKey)?.core ?? this.cores.get(coreKey);
    if (!core) return null;
    const held: number[] = [];
    for (let i = 0; i < core.length; i++) if (await core.has(i)) held.push(i);
    return { length: core.length, held };
  }

  /** Say to a device let in the logs of each space its person reads (this device's and others' it knows). */
  async say(link: PeerLink): Promise<void> {
    if (!link.accepted || link.closed || this.ctx.listeningOut()) return;
    const state = await this.load();
    const r = await this.readers();
    const person = this.ctx.personOfDevice(link.key);
    // To a carrier, every log (0073, step 4); in a sealed workspace, to every device, any of which may carry (step 6);
    // else, those of spaces its person reads. A carrier says those it keeps, where its own devices said their latest
    // snapshot is.
    const toCarrier = this.ctx.isCarrier(link.key) || this.ctx.sealed();
    const carried = Object.values(state.carried ?? {}).map((x) => ({ binding: x.binding, snapshots: x.snapshots?.map((at) => ({ at, blocks: 0 })) }));
    const logs: Said[] = [...Object.values(state.mine), ...Object.values(state.theirs), ...carried]
      .filter((x) => (toCarrier && r.sealedSpace(x.binding.space)) || r.reads(person, x.binding.space))
      .map((x) => {
        const at = x.snapshots?.at(-1)?.at;
        return at === undefined ? x.binding : { ...x.binding, snapshot: at };
      });
    if (logs.length) {
      await this.open();
      this.carry(link);
      link.send({ type: 'pack-logs', logs });
    }
  }

  sayAll(): void {
    // Who reads may have changed: a carrier lets go of the logs of those who read their spaces no more.
    if (this.ctx.carrier() || Object.keys(this.state?.carried ?? {}).length) void this.letGoOfOld().catch((e: Error) => this.ctx.log(`peers: carried pack logs: ${e.message}`));
    for (const link of this.ctx.links()) void this.say(link).catch((e: Error) => this.ctx.log(`peers: could not say pack logs: ${e.message}`));
    // Logs said before this device could judge them, judged again now (take).
    for (const [core, { link, said }] of this.unjudged) {
      this.unjudged.delete(core);
      if (!link.closed) void this.take(link, { type: 'pack-logs', logs: [said] }).catch(() => undefined);
    }
  }

  /** Logs said that this device could not judge yet, by their key: judged again as the members change. */
  private readonly unjudged = new Map<string, { link: PeerLink; said: Said }>();

  /**
   * Logs a device said: each kept and followed where it is bound to a reader's signing key, of a space this device's
   * person and the sender's read; taken only from such a device, so passed on among readers alone.
   */
  async take(link: PeerLink, m: LogsMessage): Promise<void> {
    if (this.ctx.carrier()) return this.takeCarried(link, m);
    const r = await this.readers();
    const sender = this.ctx.personOfDevice(link.key);
    // A carrier passes on readers' logs (0073, step 4), as any device of a sealed workspace may (step 6): taken from it
    // as from a reader, each still judged by its signer.
    const fromCarrier = this.ctx.isCarrier(link.key) || this.ctx.sealed();
    const carries = this.ctx.carriesForOthers();
    /** Logs of spaces this device's person does not read, bound to a reader's key: carried (step 6). */
    const forOthers: unknown[] = [];
    const me = (await this.ctx.signingKeyNow()).publicKey.toString('hex');
    const mine = r.personOfKey.get(me);
    const state = await this.load();
    let added = false;
    // A log known here said again: the device saying it may hold more of it (a carrier, or a reader back), read on.
    let again = false;
    for (const v of m.logs.slice(0, 10_000)) {
      const b = readBinding(this.ctx.workspace(), v);
      if (!b || b.by === me || this.ownLog(state, b.core)) continue;
      // Where the log's latest snapshot is, as the device says: read from there by one that has not read so far (readLog).
      const latest = saidSnapshot(v);
      // Not read here, its signer reading it: carried, where this device carries for others (step 6).
      if (carries && !r.reads(mine, b.space) && r.reads(r.personOfKey.get(b.by), b.space)) {
        forOthers.push(v);
        continue;
      }
      const known = state.theirs[b.core];
      if (known) {
        again = true;
        if (latest !== undefined && latest > known.taken && latest > (known.latest ?? -1) && (fromCarrier || r.reads(sender, b.space))) {
          known.latest = latest;
          added = true;
        } else if (latest !== undefined && latest > known.taken && latest > (known.latest ?? -1)) {
          // Said, so that a reader back that never takes a carried change can be told apart in a log (a reader waited for
          // one on CI, once, with nothing here to say why): the device saying it was not known as a carrier, nor a reader.
          this.ctx.log(`peers: a newer snapshot of pack log ${b.core.slice(0, 8)}… said by ${link.key.slice(0, 8)}… not taken: not known here as a carrier, nor as reading its space`);
        }
        continue;
      }
      if (!(fromCarrier || r.reads(sender, b.space)) || !r.reads(mine, b.space) || !r.signerReads(b.by, b.space)) {
        // Not judged yet where this device does not know the space, or the log's device, yet (its policy operation, or
        // its person's statement, not come): kept aside, and judged again as the members change (sayAll).
        if (this.unjudged.size < 1000) this.unjudged.set(b.core, { link, said: latest === undefined ? b : { ...b, snapshot: latest } });
        continue;
      }
      this.unjudged.delete(b.core);
      state.theirs[b.core] = latest === undefined ? { binding: b, taken: 0 } : { binding: b, taken: 0, latest };
      added = true;
    }
    if (forOthers.length) await this.takeCarried(link, { ...m, logs: forOthers as LogsMessage['logs'] });
    if (!added && !again) return;
    if (added) await this.save();
    await this.open();
    this.carry(link);
    this.retry();
  }

  /** A carrier's logs open, by their key: each fetched whole as it grows (its range), unopened. */
  private readonly carriedOpen = new Map<string, { core: Core; range: { destroy(): void } | null }>();
  /** Signers whose logs a carrier stopped fetching, over CARRY_MOST: said once. */
  private readonly overBudget = new Set<string>();

  /**
   * Logs said to a carrier (0073, step 4): each kept where it is bound to the signing key of someone who reads its
   * space now, as the policy says, whoever passed it on (a key cut since keeps on it what it carries: 0859); and where the log's own device says where its latest snapshot
   * is, the log kept from the older of its last two on.
   */
  private async takeCarried(link: PeerLink, m: LogsMessage): Promise<void> {
    const r = await this.readers();
    const state = await this.load();
    const carried = (state.carried ??= {});
    const senderKey = await this.ctx.signingKeyOf(link.key);
    let changed = false;
    for (const v of m.logs.slice(0, 10_000)) {
      const b = readBinding(this.ctx.workspace(), v);
      // Only a sealed space's (0938): one its servers read comes to them plain.
      if (!b || !r.sealedSpace(b.space)) continue;
      if (!r.reads(r.personOfKey.get(b.by), b.space)) {
        if (!carried[b.core] && this.unjudged.size < 1000) this.unjudged.set(b.core, { link, said: v as Said });
        continue;
      }
      this.unjudged.delete(b.core);
      if (!carried[b.core]) changed = true;
      const entry = (carried[b.core] ??= { binding: b });
      const latest = saidSnapshot(v);
      if (latest !== undefined && senderKey === b.by && !entry.snapshots?.includes(latest)) {
        entry.snapshots = [...(entry.snapshots ?? []), latest].sort((x, y) => x - y).slice(-2);
        changed = true;
      }
    }
    if (changed) await this.save();
    if (!Object.keys(carried).length) return;
    await this.open();
    this.carry(link);
    // Each kept, as said (and those kept before this device last started, open again).
    for (const [key, entry] of Object.entries(carried)) await this.keepCarried(key, entry);
    // What it keeps now said to the readers it meets.
    if (changed) for (const l of this.ctx.links()) void this.say(l).catch(() => undefined);
  }

  /** A carried log open, fetched whole as it grows (within its signer's budget), and cleared below its older snapshot. */
  private async keepCarried(key: string, entry: { binding: PackLogBinding; snapshots?: number[] }): Promise<void> {
    let open = this.carriedOpen.get(key);
    if (!open) {
      const store = await this.open();
      const core = store.get({ key: Buffer.from(key, 'hex') });
      await core.ready();
      open = { core, range: null };
      this.carriedOpen.set(key, open);
      core.on('append', () => {
        void this.budget(entry.binding.by);
        this.ctx.carriedGrew?.();
      });
      core.on('download', () => this.carriedCame());
    }
    if (!open.range && !this.overBudget.has(entry.binding.by)) open.range = open.core.download({ start: 0, end: -1 });
    const from = entry.snapshots && entry.snapshots.length > 1 ? entry.snapshots[0]! : 0;
    if (from > 0) await open.core.clear(0, from).catch((e: Error) => this.ctx.log(`peers: a carried pack log not cleared: ${e.message}`));
    await this.budget(entry.binding.by);
  }

  private carriedCameTimer: NodeJS.Timeout | null = null;

  /** Blocks of a carried log came: said once they stop coming for a second (a pack comes in many). */
  private carriedCame(): void {
    if (this.carriedCameTimer) clearTimeout(this.carriedCameTimer);
    this.carriedCameTimer = setTimeout(() => {
      this.carriedCameTimer = null;
      if (!this.closed) this.ctx.carriedTaken?.();
    }, 1000);
    this.carriedCameTimer.unref();
  }

  /**
   * How far a carrier holds each log of the workspace's own history it carries (0849: the everyone-space's, one for
   * each member's device): its key → the length up to which every block it keeps is here, from the older of the two
   * snapshots its device said on. Said to the members with how it stands: a member's device holds its latest work held
   * once its log is held to where the pack with it ends. Empty where this device carries none, or the workspace is
   * not sealed.
   */
  async heldLogs(): Promise<Record<string, number>> {
    if (!this.ctx.carrier() || this.closed) return {};
    const [state, r] = await Promise.all([this.load(), this.readers()]);
    if (!r.everyone) return {};
    const held: Record<string, number> = {};
    for (const [key, entry] of Object.entries(state.carried ?? {})) {
      if (entry.binding.space !== r.everyone) continue;
      const core = this.carriedOpen.get(key)?.core;
      if (!core) continue;
      const from = Math.min(entry.snapshots && entry.snapshots.length > 1 ? entry.snapshots[0]! : 0, core.length);
      held[key] = await heldTo(core, from);
    }
    return held;
  }

  /**
   * Where this device's log of the workspace's own history (0849, the everyone-space's) must be held to for a carrier
   * to hold `commit`, its latest on `branch`: the log's key and its length, where its last pack has the commit in it;
   * null where it has not (not packed yet: on its way), or the workspace is not sealed.
   */
  async packedTo(branch: string, commit: string): Promise<{ core: string; length: number } | null> {
    if (this.closed) return null;
    const [state, r] = await Promise.all([this.load(), this.readers()]);
    if (!r.everyone) return null;
    const own = state.mine[r.everyone];
    const at = own?.refs[branch];
    if (!own || !at) return null;
    if (at !== commit && !(await this.ctx.git().isAncestor(commit, at).catch(() => false))) return null;
    const { core } = await this.core(own.binding, true);
    return { core: own.binding.core, length: core.length };
  }

  /** What a carrier keeps of one signer's logs, counted (0073, step 4): over CARRY_MOST, no more of them fetched. */
  private async budget(by: string): Promise<void> {
    const state = await this.load();
    const theirs = Object.entries(state.carried ?? {}).filter(([, x]) => x.binding.by === by).map(([k]) => this.carriedOpen.get(k)).filter((x) => !!x);
    const bytes = theirs.reduce((n, x) => n + x.core.byteLength, 0);
    if (bytes <= CARRY_MOST || this.overBudget.has(by)) return;
    this.overBudget.add(by);
    for (const x of theirs) {
      x.range?.destroy();
      x.range = null;
    }
    this.ctx.log(`peers: the pack logs of ${by.slice(0, 8)}… are over what this device carries for one device (${Math.round(CARRY_MOST / 1024 ** 3)} GiB): no more of them taken`);
  }

  /**
   * A carrier lets go of the logs whose signers read their spaces no more: cleared, and forgotten. A person's device
   * (step 6) too of those of spaces its person reads now (followed as a reader's, as they are said again), and of all
   * it carries once it carries for others no more.
   */
  private async letGoOfOld(): Promise<void> {
    const state = await this.load();
    const r = await this.readers();
    const server = this.ctx.carrier();
    const carries = this.ctx.carriesForOthers();
    const mine = server ? undefined : r.personOfKey.get((await this.ctx.signingKeyNow()).publicKey.toString('hex'));
    let gone = false;
    const now = Date.now();
    for (const [key, x] of Object.entries(state.carried ?? {})) {
      const reads = r.signerReads(x.binding.by, x.binding.space);
      // Its signer reads it no more (its key no reader's, now or once: a key cut while its person reads the space still
      // is kept on, 0859, as readers read it, 0830): kept a while (UNREAD_GRACE_MS), so that what their device let go
      // of, and lent to carriers, comes back to it first (0756).
      if (!reads && x.unread === undefined) {
        x.unread = now;
        gone = true;
      } else if (reads && x.unread !== undefined) {
        delete x.unread;
        gone = true;
      }
      const keep = (reads || now - x.unread! < UNREAD_GRACE_MS) && (server || (carries && !r.reads(mine, x.binding.space)));
      if (keep) continue;
      const open = this.carriedOpen.get(key);
      open?.range?.destroy();
      if (open) await open.core.clear(0, open.core.length).catch(() => undefined);
      await open?.core.close().catch(() => undefined);
      this.carriedOpen.delete(key);
      delete state.carried![key];
      gone = true;
    }
    if (gone) await this.save();
  }

  /**
   * The signers whose logs this device carries with something in them (0832): the readers whose sealed packs hold what
   * they say they have, for a server to let go of the plain history it held before the workspace was sealed.
   */
  async carriedSigners(): Promise<Set<string>> {
    const state = await this.load();
    const out = new Set<string>();
    for (const [key, x] of Object.entries(state.carried ?? {})) if ((this.carriedOpen.get(key)?.core.length ?? 0) > 0) out.add(x.binding.by);
    return out;
  }

  /** What a carrier holds of a log (by its key), for the tests: its length, and the blocks here. */
  async carriedHeld(coreKey: string): Promise<{ length: number; held: number[] } | null> {
    const open = this.carriedOpen.get(coreKey);
    if (!open) return null;
    const held: number[] = [];
    for (let i = 0; i < open.core.length; i++) if (await open.core.has(i)) held.push(i);
    return { length: open.core.length, held };
  }

  /** Read every log followed again from where it was left: after keys came (a lockbox), or commits a pack waits for. */
  retry(): void {
    void this.load().then((state) => {
      for (const core of Object.keys(state.theirs)) this.read(core);
    });
  }

  /** Read a log from where it was left, once at a time; asked again meanwhile, once more after. */
  private read(coreKey: string): void {
    if (this.closed) return;
    if (this.reading.has(coreKey)) {
      this.again.add(coreKey);
      return;
    }
    const run = this.readLog(coreKey)
      .then(() => void this.keyAwaited.delete(coreKey))
      .catch((e: Error) => {
        // Its key not here yet: waited for, and said once it has been for a while (0777).
        if (e instanceof NoKey) {
          if (!this.keyAwaited.has(coreKey)) this.keyAwaited.set(coreKey, Date.now());
        } else if (!this.closed) this.ctx.log(`peers: a sealed pack log not read: ${e.message}`);
      })
      .finally(() => {
        this.reading.delete(coreKey);
        if (this.again.delete(coreKey)) this.read(coreKey);
      });
    this.reading.set(coreKey, run);
  }

  private async readLog(coreKey: string): Promise<void> {
    const state = await this.load();
    const entry = state.theirs[coreKey];
    if (!entry) return;
    // Its device's person reads its space no more (taken out of it, or out of the workspace): nothing more of it read,
    // as nothing of it would be brought in (bringing.ts, spaceAccess), while a device taken out, sealing under an epoch
    // it still holds, could go on filling this one's repository with packs no one brings in. Read again once they read
    // it again (said again, taken: retry). A key cut while its person still reads it is read (0830: signerReads), as
    // far as carriers and readers hold it: its own device is out, and no link of this one's reaches it.
    const r = await this.readers();
    if (!r.signerReads(entry.binding.by, entry.binding.space)) return;
    // What a personal backup holds of it first (step 4c): it may hold what no device met now does.
    const backed = this.backed.get(coreKey);
    if (backed) {
      this.backed.delete(coreKey);
      await this.takeFrom(entry, await this.backupBlocks(entry.binding, backed));
    }
    let core = this.cores.get(coreKey);
    if (!core) {
      core = (await this.core(entry.binding, false)).core;
      // Closed meanwhile: not read, as close let go of the others' logs open then (close).
      if (this.closed) return void (await core.close().catch(() => undefined));
      this.cores.set(coreKey, core);
      core.on('append', () => this.read(coreKey));
    }
    // Not waited on for ever: an upgrade waits for every peer to answer, and one whose link is going may never; the log
    // is read again as it grows ('append'), and nothing else of it is read while this waits.
    let waited: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([core.update({ wait: true }).catch(() => false), new Promise((r) => (waited = setTimeout(r, UPDATE_WAIT)))]);
    clearTimeout(waited);
    const c = core;
    await this.takeFrom(entry, { length: c.length, get: (i) => c.get(i, { timeout: 30_000 }) });
  }

  /** A log's packs taken in from where this device left it, as far as `blocks` holds them, each once the commits it builds on are here. */
  private async takeFrom(entry: State['theirs'][string], blocks: Blocks): Promise<void> {
    const git = this.ctx.git();
    // Said to have a snapshot past what is read here: read from it, the packs before it never fetched.
    if (entry.latest !== undefined && entry.latest > entry.taken && entry.latest < blocks.length) {
      const head = await blocks.get(entry.latest);
      if (!head) return;
      if (readEnvelope(head)?.kind === 'snapshot') entry.taken = entry.latest;
      delete entry.latest;
      await this.save();
    } else if (entry.latest !== undefined && entry.latest <= entry.taken) delete entry.latest;
    while (!this.closed && entry.taken < blocks.length) {
      const head = await blocks.get(entry.taken);
      if (!head) return;
      const envelope = readEnvelope(head);
      if (!envelope) throw new Error(`block ${entry.taken} of a log is no pack's envelope`);
      if (entry.taken + 1 + envelope.blocks > blocks.length) return;
      // It waits until the commits it builds on have come, from its own log or another's.
      for (const oid of envelope.builds) if (!(await git.has(oid))) return;
      const parts: Buffer[] = [];
      for (let i = 1; i <= envelope.blocks; i++) {
        const b = await blocks.get(entry.taken + i);
        if (!b) return;
        parts.push(b);
      }
      const data = Buffer.concat(parts);
      if (data.length !== envelope.bytes) throw new Error('a pack is not the size its envelope says');
      // What a snapshot left out listed first (0769): never a commit here whose version is neither here nor listed.
      if (envelope.away) await this.listAway(entry.binding.space, envelope.away);
      await this.takePack(entry.binding, envelope, data);
      const at = entry.taken;
      // Where its large files are (0756): kept while the log keeps the pack, so a version another added is found too.
      for (const [oid, place] of Object.entries(envelope.large ?? {})) (entry.large ??= {})[oid] = { at, entry: place };
      if (envelope.kind === 'snapshot') {
        const leaves = envelope.away && Object.keys(envelope.away).length ? { leaves: true as const } : {};
        entry.snapshots = lastTwo(entry.snapshots, { at, blocks: envelope.blocks, ...(envelope.large ? { large: envelope.large } : {}), ...leaves });
        for (const [oid, p] of Object.entries(entry.large ?? {})) if (!keptBy(entry.snapshots, p.at)) delete entry.large![oid];
        if (envelope.large || envelope.away) await this.repoint(entry.binding.core, at, envelope.large ?? {}, envelope.away ?? {});
      }
      entry.taken += 1 + envelope.blocks;
      await this.save();
      if (envelope.kind === 'snapshot') {
        const core = this.cores.get(entry.binding.core);
        if (core) await this.clear(core, entry.snapshots!);
        this.sayAll();
      }
    }
  }

  // TRANSITION(0757, until 0.33): a backup's sealed logs of the spaces its person reads, put there before 0757, taken in
  /**
   * The logs a personal backup holds, as fetched to `refs/kuraa/backup-packs/<remote>/` (step 4c): each judged as a
   * log said by a device is (bound to the signing key of someone who reads its space, which this device's person reads
   * too), then read from where this device left it, its blocks opened here by the space's keys.
   */
  async fromBackup(remote: string): Promise<void> {
    if (this.closed || this.ctx.carrier()) return;
    const repo = this.ctx.git();
    const prefix = `${BACKUP_PACKS}${remote}/`;
    const refs = await repo.refs(prefix);
    if (!refs.length) return;
    const r = await this.readers();
    const me = (await this.ctx.signingKeyNow()).publicKey.toString('hex');
    const mine = r.personOfKey.get(me);
    const state = await this.load();
    let changed = false;
    const found: string[] = [];
    for (const { name, oid } of refs.slice(0, 10_000)) {
      const m = /^([0-9a-f]{32})\/([0-9a-f]{64})$/.exec(name.slice(prefix.length));
      if (!m) continue;
      let v: unknown;
      try {
        v = JSON.parse((await repo.fileAt(oid, 'binding.json'))?.toString('utf8') ?? '');
      } catch {
        continue;
      }
      const b = readBinding(this.ctx.workspace(), v);
      if (!b || b.space !== m[1] || b.core !== m[2] || b.by === me || this.ownLog(state, b.core)) continue;
      if (!r.reads(mine, b.space) || !r.signerReads(b.by, b.space)) continue;
      const latest = saidSnapshot(v);
      const known = state.theirs[b.core];
      if (!known) {
        state.theirs[b.core] = latest === undefined ? { binding: b, taken: 0 } : { binding: b, taken: 0, latest };
        changed = true;
      } else if (latest !== undefined && latest > known.taken && latest > (known.latest ?? -1)) {
        known.latest = latest;
        changed = true;
      }
      this.backed.set(b.core, oid);
      found.push(b.core);
    }
    if (changed) await this.save();
    for (const core of found) this.read(core);
  }

  /** A log's blocks as a backup's commit of it holds them, each opened by the space's keys where it was written (its log, its index). */
  private async backupBlocks(binding: PackLogBinding, commit: string): Promise<Blocks> {
    const repo = this.ctx.git();
    const oids = new Map<number, string>();
    for (const e of await repo.list(`${commit}:blocks`, { mayFail: true })) if (e.type === 'blob' && /^(0|[1-9]\d{0,9})$/.test(e.path)) oids.set(Number(e.path), e.oid);
    const length = [...oids.keys()].reduce((n, i) => Math.max(n, i + 1), 0);
    const sealing = new SpaceSealing((epoch) => this.ctx.keyring.open(binding.space, epoch));
    const at = { key: Buffer.from(binding.core, 'hex') };
    return {
      length,
      get: async (i) => {
        const oid = oids.get(i);
        if (!oid) return null;
        const block = Buffer.from(await repo.read(oid));
        if (block.length < sealing.padding()) throw new Error(`block ${i} of a log on a backup is cut short`);
        await sealing.decrypt(i, block, at);
        return block.subarray(sealing.padding());
      },
    };
  }

  /**
   * Where a version is held whole in a space's logs (0756, step 8), as their envelopes said: the log, the pack's
   * envelope, its entry's place. This device's own log first (any pack of it kept), else a snapshot of a log, the
   * newest first, else another's pack its log keeps still. None where none lists it. The workspace's own history (`''`,
   * as letGo names it) is the everyone-space's (0757).
   */
  async whereIs(space: string, oid: string): Promise<SealedPlace | null> {
    if (space === '') space = everyoneSpace(this.ctx.workspace());
    const state = await this.load();
    const own = state.mine[space];
    const p = own?.binding.core ? own.large?.[oid] : undefined;
    if (p) return { log: own!.binding.core, at: p.at, entry: p.entry };
    const logs = [...Object.values(state.mine).map((m) => ({ binding: m.binding, snapshots: m.snapshots })), ...Object.values(state.theirs)];
    for (const { binding, snapshots } of logs) {
      if (binding.space !== space || !binding.core) continue;
      for (const s of [...(snapshots ?? [])].reverse()) {
        const entry = s.large?.[oid];
        if (entry) return { log: binding.core, at: s.at, entry };
      }
    }
    // Else a pack of another's log, not a snapshot, its log keeping it still: moved to a snapshot as one comes (repoint).
    for (const t of Object.values(state.theirs)) {
      const p = t.binding.space === space ? t.large?.[oid] : undefined;
      if (p) return { log: t.binding.core, at: p.at, entry: p.entry };
    }
    return null;
  }

  /**
   * Versions this device let go of held in another's log (0756), that log having taken a snapshot that holds them
   * (`large`, at `at`): moved there, with challenges worked out afresh over its blocks as sealed, here as it was just
   * read, where they were in that log, or in one that no longer keeps where they were. Before the log clears the packs
   * between its two snapshots, which carriers no longer keep either. Never one in this device's own logs, which roll no
   * more once it let go.
   */
  private async repoint(log: string, at: number, large: Record<string, [number, number]>, away: Record<string, Away> = {}): Promise<void> {
    const gitDir = await this.ctx.git().gitDir();
    if (!isThereFollowing(letGoFile(gitDir))) return;
    const list = letGoListFor(gitDir);
    const state = await this.load();
    const moved = new Map<string, LetGoItem>();
    // Where the snapshot holds each, or, one it left out (0769), where it says that is held.
    const places: [string, SealedPlace][] = [
      ...Object.entries(large).map(([oid, entry]): [string, SealedPlace] => [oid, { log, at, entry }]),
      ...Object.entries(away).map(([oid, a]): [string, SealedPlace] => [oid, { log: a.log, at: a.at, entry: a.entry }]),
    ];
    for (const [oid, place] of places) {
      const item = await list.get(oid);
      if (!item?.sealed || Object.values(state.mine).some((m) => m.binding.core === item.sealed!.log)) continue;
      const was = state.theirs[item.sealed.log];
      if (item.sealed.log !== log && was && keptBy(was.snapshots, item.sealed.at)) continue;
      const [first, last] = blocksOf(place);
      if (last - first >= MAX_PROVED_BLOCKS) continue;
      const raw = await this.rawBlocks(place);
      if (raw) moved.set(oid, { ...item, sealed: place, challenges: challengesFor(raw) });
    }
    if (!moved.size) return;
    await list.add(moved);
    this.ctx.log(`peers: ${moved.size} past ${moved.size === 1 ? 'version' : 'versions'} let go of found again in a new snapshot of pack log ${log.slice(0, 8)}…`);
  }

  /**
   * A version read out of a snapshot (0756, step 8): only the blocks its entry spans, fetched from whoever has them (a
   * carrier) where they are not here, opened by the space's keys, and checked against its id. Null where it cannot be.
   */
  async versionFrom(place: SealedPlace, oid: string): Promise<Buffer | null> {
    const state = await this.load();
    const own = Object.values(state.mine).find((m) => m.binding.core === place.log);
    // A former log of this device's (0859): opened by its key, as another's, its blocks here or with its carriers.
    const former = Object.values(state.mine).flatMap((m) => m.former ?? []).find((f) => f.core === place.log);
    const binding = own?.binding ?? former ?? state.theirs[place.log]?.binding;
    if (!binding) return null;
    // Another's log not read here yet is opened for this alone (a session of its own, closed after).
    const cached = own ? (await this.core(binding, true)).core : this.cores.get(place.log);
    const core = cached ?? (await this.core(binding, false)).core;
    try {
      const [first, last] = blocksOf(place);
      const parts: Buffer[] = [];
      for (let i = first; i <= last; i++) {
        const b = await core.get(i, { timeout: 60_000 }).catch(() => null);
        if (!b) return null;
        parts.push(Buffer.from(b));
      }
      const from = place.entry[0] - (first - place.at - 1) * BLOCK;
      return fileFromEntry(Buffer.concat(parts).subarray(from, from + place.entry[1]), oid);
    } finally {
      if (!cached) await core.close().catch(() => {});
    }
  }

  /**
   * The logs whose blocks a device that let go of past versions (0756, step 8) lends: its own, and others' it reads
   * and has taken in (how far: `to`), each with its log open here. Another's not open now (not read since this device
   * started) is left for a round when it is.
   */
  private async lendable(): Promise<{ log: Lendable; core: Core; to: number }[]> {
    const state = await this.load();
    const out: { log: Lendable; core: Core; to: number }[] = [];
    for (const mine of Object.values(state.mine)) {
      if (!mine.binding.core) continue;
      const { core } = await this.core(mine.binding, true);
      out.push({ log: mine, core, to: core.length });
    }
    for (const theirs of Object.values(state.theirs)) {
      const core = this.cores.get(theirs.binding.core);
      if (core) out.push({ log: theirs, core, to: Math.min(theirs.taken, core.length) });
    }
    return out;
  }

  /**
   * A device that let go of past versions (0756, step 8) keeps none of the blocks of the logs it holds that a carrier
   * holds: of its own, and of others' it has taken in, those their snapshots keep (0073, *Decided* 11), in runs, each
   * asked of the carriers by a challenge about them as sealed (`prove`) and cleared here once one answers rightly; how
   * far each log is cleared so kept (`lent`). Its personal backup keeps its own as they were. A device that keeps its
   * past versions again fetches them back. How many blocks were cleared, or fetched back.
   */
  async lendLogs(prove: (asked: BlocksAsked[]) => Promise<Map<string, string>>): Promise<number> {
    const letGo = isThereFollowing(letGoFile(await this.ctx.git().gitDir()));
    let n = 0;
    for (const { log, core, to: end } of await this.lendable()) {
      if (!letGo) {
        n += await this.fetchLentBack(log, core);
        continue;
      }
      // Runs of blocks held here, from where it was cleared to the end taken in.
      const runs: [number, number][] = [];
      for (let i = log.lent ?? 0; i < end; i++) {
        if (!keptBy(log.snapshots, i) || !(await core.has(i))) continue;
        const run = runs.at(-1);
        if (run && run[1] === i - 1 && i - run[0] < MAX_PROVED_BLOCKS) run[1] = i;
        else runs.push([i, i]);
      }
      if (!runs.length) continue;
      const asked: BlocksAsked[] = [];
      const answers = new Map<string, string>();
      const later = new Map<string, LentCheck[]>();
      for (const [first, last] of runs) {
        // One challenge asked now, and LENT_CHECKS more kept to ask later (auditLent): worked out in one reading.
        const words = Array.from({ length: 1 + LENT_CHECKS }, () => randomBytes(32).toString('hex'));
        const hs = words.map((w) => hashing('sha256').update(Buffer.from(w, 'hex')));
        let whole = true;
        for (let i = first; i <= last && whole; i++) {
          const b = await core.get(i, { raw: true, wait: false }).catch(() => null);
          if (b) for (const h of hs) h.update(b);
          else whole = false;
        }
        if (!whole) break;
        const proofs = hs.map((h) => h.digest('hex'));
        const oid = randomBytes(20).toString('hex');
        asked.push({ oid, log: log.binding.core, first, last, word: words[0]! });
        answers.set(oid, proofs[0]!);
        later.set(oid, words.slice(1).map((word, i) => ({ first, last, word, proof: proofs[i + 1]! })));
      }
      const proofs = await prove(asked);
      // Cleared in order, up to the first run no carrier answered for rightly.
      let to = log.lent ?? 0;
      for (const a of asked) {
        if (proofs.get(a.oid) !== answers.get(a.oid)) break;
        await core.clear(a.first, a.last + 1);
        n += a.last + 1 - a.first;
        to = a.last + 1;
        log.lentChecks = [...(log.lentChecks ?? []), ...later.get(a.oid)!];
      }
      if (to > (log.lent ?? 0)) {
        log.lent = to;
        await this.save();
      }
    }
    return n;
  }

  /**
   * A log's blocks this device cleared once a carrier held them (lendLogs), fetched back from whoever holds them; once
   * all are here, no longer lent. How many came.
   */
  private async fetchLentBack(log: Lendable, core: Core): Promise<number> {
    if (!log.lent) return 0;
    let back = 0;
    for (let i = 0; i < log.lent; i++) {
      if (!keptBy(log.snapshots, i) || (await core.has(i))) continue;
      if (!(await core.get(i, { timeout: 60_000 }).catch(() => null))) break;
      back++;
    }
    if (await this.allHeld(core, log.snapshots, log.lent)) {
      delete log.lent;
      delete log.lentChecks;
      await this.save();
    }
    return back;
  }

  /**
   * The blocks this device cleared once a carrier held them, asked again (0756): a few runs, each by a challenge kept as
   * it was cleared (asked once). A log any of whose runs a carrier answers for wrongly, or none answers for, has its
   * blocks fetched back from whoever still holds them, and is no longer lent (lendLogs lends them again to a carrier
   * that proves them). How many were asked, answered wrongly, and not answered.
   */
  async auditLent(prove: (asked: BlocksAsked[]) => Promise<Map<string, string>>, o: { count?: number } = {}): Promise<{ asked: number; wrong: number; unanswered: number }> {
    const held = await this.lendable();
    const open = held.flatMap((h) => (h.log.lentChecks ?? []).map((c) => ({ h, c })));
    const picked: typeof open = [];
    for (let n = o.count ?? 2; n > 0 && open.length; n--) picked.push(...open.splice(randomBytes(4).readUInt32BE(0) % open.length, 1));
    if (!picked.length) return { asked: 0, wrong: 0, unanswered: 0 };
    for (const { h, c } of picked) h.log.lentChecks = h.log.lentChecks!.filter((x) => x !== c);
    await this.save();
    const asked = picked.map(({ h, c }) => ({ oid: randomBytes(20).toString('hex'), h, c }));
    const proofs = await prove(asked.map(({ oid, h, c }) => ({ oid, log: h.log.binding.core, first: c.first, last: c.last, word: c.word })));
    let wrong = 0;
    let unanswered = 0;
    const failed = new Set<(typeof held)[number]>();
    for (const { oid, h, c } of asked) {
      const p = proofs.get(oid);
      if (p === c.proof) continue;
      if (p === undefined) unanswered++;
      else wrong++;
      failed.add(h);
    }
    for (const { log, core } of failed) {
      const back = await this.fetchLentBack(log, core);
      this.ctx.log(`peers: a carrier did not answer for the blocks of pack log ${log.binding.core.slice(0, 8)}… it holds: ${back} fetched back${log.lent ? ', not all to be had now' : ''}`);
    }
    return { asked: asked.length, wrong, unanswered };
  }

  /** Whether a log holds here every block below `to` its snapshots keep. */
  private async allHeld(core: Core, snapshots: Snapshot[] | undefined, to: number): Promise<boolean> {
    for (let i = 0; i < to; i++) if (keptBy(snapshots, i) && !(await core.has(i))) return false;
    return true;
  }

  /** Whether this device carries others' logs (0073, steps 4 and 6): any device of a sealed workspace, a server's or a person's (0829). */
  carries(): boolean {
    return this.ctx.carrier() || this.ctx.carriesForOthers();
  }

  /** Whether another device is a server that carries (step 4). */
  isCarrier(device: string): boolean {
    return this.ctx.isCarrier(device);
  }

  /** Whether another device may carry: a server, or in a sealed workspace any person's device, by its mode (step 6). */
  mayCarry(device: string): boolean {
    return this.ctx.isCarrier(device) || this.ctx.sealed();
  }

  /**
   * The blocks a place spans, as sealed (0756, step 8), of a log held here: this device's own, or another's it reads.
   * What a challenge to a carrier is worked out over. Null where a block is not here.
   */
  async rawBlocks(place: SealedPlace): Promise<Buffer | null> {
    const core = await this.heldCore(place.log);
    if (!core) return null;
    const [first, last] = blocksOf(place);
    const parts: Buffer[] = [];
    for (let i = first; i <= last; i++) {
      const b = await core.get(i, { raw: true, wait: false }).catch(() => null);
      if (!b) return null;
      parts.push(Buffer.from(b));
    }
    return Buffer.concat(parts);
  }

  /** A log open here by its key: this device's own (opened if it is not), another's it reads, or one it carries. */
  private async heldCore(log: string): Promise<Core | null> {
    const own = Object.values((await this.load()).mine).find((m) => m.binding.core === log);
    if (own) return (await this.core(own.binding, true)).core;
    return this.cores.get(log) ?? this.carriedOpen.get(log)?.core ?? null;
  }

  /**
   * A carrier's answer to a challenge about blocks of a log it keeps (0756, step 8): SHA-256 of the word and the blocks,
   * as sealed, one after another. A log it carries, reads or wrote (every device keeps those it carries whole). Only from
   * blocks held here: null where one is not, or it keeps no such log.
   */
  async proveBlocks(log: string, first: number, last: number, word: string): Promise<string | null> {
    if (!this.carries()) return null;
    const core = await this.heldCore(log);
    if (!core) return null;
    const h = hashing('sha256').update(Buffer.from(word, 'hex'));
    for (let i = first; i <= last; i++) {
      const b = await core.get(i, { raw: true, wait: false }).catch(() => null);
      if (!b) return null;
      h.update(b);
    }
    return h.digest('hex');
  }

  /**
   * The files a sealed pack's snapshots hold that are not here, as a fetched pack's are (0804): those left out (its
   * `away`, listed before it is taken) or let go of here allowed; any other fetched now, from where a log of the space
   * holds it whole, else from a whole copy, and written in. Those none can give, said: the pack is refused.
   */
  private async filesMissing(space: string): Promise<(absent: string[], where: (oid: string) => FoundAt | undefined) => Promise<string[]>> {
    const git = this.ctx.git();
    const allowed = unaccountedFor(await git.gitDir());
    return async (absent, where) => {
      const need = await allowed(absent);
      const got = new Map<string, Buffer>();
      for (const oid of need) {
        const place = await this.whereIs(space, oid);
        const bytes = place ? await this.versionFrom(place, oid) : null;
        if (bytes) got.set(oid, bytes);
      }
      const rest = need.filter((oid) => !got.has(oid));
      const copies = rest.length ? this.ctx.wholeCopies?.() : null;
      if (copies) {
        // A whole copy is asked by where the version is: the space (the workspace's own history, the everyone-space's,
        // as letGo names it: ''), the commit and the path.
        const named = space === everyoneSpace(this.ctx.workspace()) ? '' : space;
        const wanted = rest.flatMap((oid) => {
          const at = where(oid);
          return at ? [{ oid, item: { type: 'blob' as const, size: 0, space: named, commit: at.commit, path: at.path } }] : [];
        });
        for (const [oid, bytes] of wanted.length ? await copies.get(wanted).catch(() => new Map<string, Buffer>()) : []) got.set(oid, bytes);
      }
      for (const [oid, bytes] of got) if ((await git.writeBlob(bytes)) !== oid) got.delete(oid);
      if (got.size) this.ctx.log(`peers: ${got.size} ${got.size === 1 ? 'file' : 'files'} a sealed pack of ${space.slice(0, 8)}… holds, missing here, fetched`);
      return need.filter((oid) => !got.has(oid));
    };
  }

  /**
   * A sealed ref's pack (0868, step 4), taken in as a log's is: its branches set on the refs of the key that signed it.
   */
  takeIn(by: string, space: string, envelope: Pick<Envelope, 'refs' | 'data' | 'builds'>, pack: PackSource): Promise<void> {
    return this.takePack({ by, space }, envelope, pack, true);
  }

  /**
   * A pack taken in as a fetched one is (packs.ts, fetchPack): apart, checked, kept; then its branches set on the log's
   * refs. Not those of a log whose device's chain of the space is read here (0868, step 4: a log it wrote before its
   * workspace switched, older than its chain): its pack kept, its refs left as the chain set them.
   */
  private async takePack(binding: Pick<PackLogBinding, 'by' | 'space'>, envelope: Pick<Envelope, 'refs' | 'data' | 'builds'>, data: Buffer | PackSource, chain = false): Promise<void> {
    const git = this.ctx.git();
    const tips = [...new Set([...Object.values(envelope.refs), ...Object.values(envelope.data ?? {})])];
    // A sealed ref's pack a part at a time, as its parts are opened (1000 S3); a pack log's whole, as it is read.
    const pack: PackSource = Buffer.isBuffer(data) ? { bytes: data.length, chunks: async function* () { yield data; } } : data;
    if (pack.bytes) {
      const held = await git.quarantine();
      try {
        await held.repo.takePack(pack.chunks());
        const problem = await checkReached(held.repo, tips, envelope.builds, { blobs: await this.filesMissing(binding.space) });
        if (problem) throw new Error(`a sealed pack refused: ${problem}`);
        await held.keep();
      } finally {
        await held.drop();
      }
    } else {
      const problem = tips.length ? await checkReached(git, tips, envelope.builds, { blobs: await this.filesMissing(binding.space) }) : null;
      if (problem) throw new Error(`a sealed pack refused: ${problem}`);
    }
    if (!chain && this.ctx.refs?.()?.chainRead(binding.by, binding.space)) return;
    // Its branches under `heads/`, and its shelves (the everyone-space's: 0757) under `data/`, as the pack has them now.
    const updates: { name: string; oid: string | null }[] = [];
    for (const [kind, said] of [['heads', envelope.refs], ['data', envelope.data ?? {}]] as const) {
      const prefix = `${SEALED_SPACES}${binding.by}/${binding.space}/${kind}/`;
      const now = await git.refs(prefix);
      for (const [b, oid] of Object.entries(said)) if (!now.some((r) => r.name === prefix + b && r.oid === oid)) updates.push({ name: prefix + b, oid });
      for (const r of now) if (!(r.name.slice(prefix.length) in said)) updates.push({ name: r.name, oid: null });
    }
    if (updates.length) {
      await git.setRefs(updates);
      this.ctx.taken(binding.by, binding.space);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.carriedCameTimer) clearTimeout(this.carriedCameTimer);
    // Others' logs being read let go of first, their blocks asked for no longer waited for: a block waits for a device
    // that holds it as long as its get's timeout (30 s), an update as long as UPDATE_WAIT, and the device that held it
    // may just have gone (a stop held up 30 s and more, then the next device's too: a test's devices stopped one
    // after another, on CI and here). Their reads end with them (readLog).
    const reading = [...this.cores.values()];
    this.cores.clear();
    await Promise.allSettled(reading.map((c) => c.close()));
    // A pack being appended finished first (those after it do nothing, closed), and the logs being read.
    await Promise.allSettled([this.writing(async () => undefined), ...this.reading.values(), this.opening]);
    const store = this.store;
    this.store = null;
    await store?.close().catch(() => undefined);
  }
}
