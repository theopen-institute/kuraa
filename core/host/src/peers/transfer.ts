// Git between this device and the others (0028, 0066, 0112, 0121): letting a paired device fetch (Kuraa's packs,
// packs.ts, 0804: nothing that writes, no space its person may not read, a few at once), fetching from one (its branches and the
// spaces it lets this one read; its device data, beside them), and the room on the disk a fetch leaves: below it,
// nothing fetched; when short, one fetch at a time in the process. A server says to its members how it stands.
// Part of a workspace's node (node.ts), which it reaches through TransferContext.
import { statfs } from 'node:fs/promises';
import { isThereFollowing } from '../base/files.js';
import type { Duplex } from 'node:stream';
import type { Quarantine, Repository } from '../repository.js';
import { fetchPack, fetchWhole, frame, NO_ANSWER, PACK_SERVICE, PACK_VERSION, servePack } from './packs.js';
import type { CopyProgress } from './copyProgress.js';
import { SEALED_PACK_SERVICE, SEALED_VERSION, type SealedRefs } from './sealedRefs.js';
import { SPACES } from '../base/spaceRefs.js';
import type { Capability } from './policy.js';
import type { ControlMessage, PeerLink } from './link.js';
import { dataRefspec } from './data.js';
import { askVersions, MAX_ASKED, MAX_PROVED_BLOCKS, serveVersions, VERSIONS_SERVICE, VERSIONS_VERSION, type BlocksAsked, type VersionAnswer, type VersionAsked, type VersionsKind } from './pastVersions.js';
import { blocksOf, type SealedPlace } from './sealedPacks.js';
import { LARGE_FILE_BYTES, letGoFile, type LetGoItem, type WholeCopies } from './letGo.js';

/** Where another device's spaces are fetched to: `<remote>/<id>/heads/<branch>` (0066). */
export const PEER_SPACES = 'refs/kuraa/peer-spaces/';

/** Space a fetch leaves on the disk (0112): below it, a device's work is not fetched until there is more. */
const MIN_FREE_BYTES = 1024 ** 3;
/** Below this room, fetches go one at a time in the process (0121). */
const LOW_FREE_BYTES = 10 * 1024 ** 3;
/** The most one fetch brings, but a server's first copy (2 GiB). */
const DEFAULT_FETCH_BYTES = 2 * 1024 ** 3;
/** The fetch whose turn it is, while room is short (0121): of branches, of device data, or of sealed refs (1000 R9). */
let fetchTurn: Promise<void> = Promise.resolve();

/** The room free on a disk now; Infinity where it cannot be told. */
const freeOn = (dir: string): Promise<number> => statfs(dir).then((f) => f.bavail * f.bsize, () => Infinity);

/**
 * A fetch given the room free on the disk (0112): while room is short, one fetch at a time in this process (0121), each
 * measuring the room once its turn has come; else several, each seeing the same room, would fill it between them. A
 * fetch of branches and one of sealed refs take the same turns (1000 R9): each writes what it fetches to the disk.
 */
export async function inRoomTurn<T>(measure: () => Promise<number>, fetch: (free: number) => Promise<T>): Promise<T> {
  let free = await measure();
  let release: (() => void) | null = null;
  if (free < LOW_FREE_BYTES) {
    const before = fetchTurn;
    fetchTurn = new Promise<void>((r) => (release = r));
    await before;
    free = await measure();
  }
  try {
    return await fetch(free);
  } finally {
    (release as (() => void) | null)?.();
  }
}

/**
 * The most fetches served here for one device at once (serveGit): a device fetches its branches, its device data and
 * its sealed refs, one fetch of each at a time (queueFetch; sealedRefs.ts, heard), and asks for past versions; any more
 * are refused, not each given its work. Sealed refs counted too since 1000 R9, one more allowed for them.
 */
const MAX_UPLOADS = 5;
/**
 * A fetch from a device is stopped once nothing has come on it for this long (1000 A5): never for how long it takes. The
 * wait counts from the asking too, while the other device makes its pack: a sync's fetch ten minutes, as its whole
 * limit was (so nothing that came within it is cut now); a join's, which says how far it has come, five as ever (0099).
 */
const FETCH_IDLE_MS = 10 * 60_000;
const JOIN_IDLE_MS = 5 * 60_000;
/** A fetch closed unanswered is asked again after this (0901): a link replaced has its successor by then. */
const AGAIN_MS = 3_000;

/** What git serving and fetching reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface TransferContext {
  git(): Repository;
  /**
   * A copy waiting for its history (0846): what a fetch from this device brings counted (0927); null while none waits,
   * and for a device that offers none of the history in the clear (a sealed workspace's server).
   */
  progress?(device: string): CopyProgress | null;
  /** This device's sealed refs, where the workspace chose them (0868): served under their own service; else null. */
  sealedRefs?(): SealedRefs | null;
  /** The repository's working tree: the disk whose room is looked at. */
  dir(): string;
  log(m: string): void;
  closing(): boolean;
  links(): Map<string, PeerLink>;
  myKey(): string;
  isOut(device: string): boolean;
  can(device: string, cap: Capability): boolean;
  hintsFrom(device: string): boolean;
  hiddenRefs(device: string): string[];
  /** A server's web side (0170), where its pages published are (0268): said to the members with how it stands. */
  webOrigin(): string | null;
  /** The link to a paired device, by its remote's name. */
  linkTo(remote: string): Promise<PeerLink | undefined>;
  /** Spaces passed by sealed packs alone, not fetched (0073 step 3b, PeerNodeOptions.spacesSealedOnly). */
  spacesSealedOnly(): boolean;
  /** The workspace's sealed pack logs (0073), where they are open: past versions held in them (0756, step 8). */
  sealed?(): SealedVersions | null;
  /** Where the workspace chose sealed refs (0868, step 4): the commit of each device's chain of its history held here, by the device's key. */
  heldChains?(): Promise<Record<string, string>>;
  /** Whether this device keeps the full history (0073 step 6, 0756's setting): a whole copy of what it reads. */
  fullHistory?(): boolean;
  /** Whether another device may be a whole copy: a server that reads, or a person's device, whose mode it alone knows. */
  mayBeWholeCopy?(device: string): boolean;
  /** Whether this device is withheld the workspace's branches (0757: a server of a sealed workspace), and fetches none. */
  branchesWithheld(): boolean;
  /** Whether this device reads no space (0073, step 4: a server of a sealed workspace), and fetches none. */
  readsNoSpace(): boolean;
  /** Every space held here let go of, as a server of a sealed workspace does (peers.ts, dropSpaces). */
  letGoOfSpaces(): void;
  /** The spaces sealed on their own it fetched, let go of (0938): a server of a workspace not sealed. */
  letGoOfSealedSpaces?(): void;
}

/** What past versions need of the sealed pack logs (0756, step 8; sealedPacks.ts). */
export interface SealedVersions {
  /** Whether this device carries others' logs: any device of a sealed workspace, a server's or a person's (0829). */
  carries(): boolean;
  /** Whether a server carries (step 4), asked first. */
  isCarrier(device: string): boolean;
  /** Whether another device may carry: any in a sealed workspace (step 6), each by its mode. */
  mayCarry(device: string): boolean;
  /** Where a version is held whole in this device's own log, newest first; null where it is not. */
  whereIs(space: string, oid: string): Promise<SealedPlace | null>;
  /** The blocks a place spans, as sealed, here; null where one is not. */
  rawBlocks(place: SealedPlace): Promise<Buffer | null>;
  lendLogs(prove: (asked: BlocksAsked[]) => Promise<Map<string, string>>): Promise<number>;
  auditLent(prove: (asked: BlocksAsked[]) => Promise<Map<string, string>>): Promise<{ asked: number; wrong: number; unanswered: number }>;
  versionFrom(place: SealedPlace, oid: string): Promise<Buffer | null>;
  proveBlocks(log: string, first: number, last: number, word: string): Promise<string | null>;
  /** How far this carrier holds each log of the workspace's own history (0849): said with how it stands. */
  heldLogs(): Promise<Record<string, number>>;
}

/** A stream turned away, saying why (0901): its first frame, `error`, as each service's asking end reads it. */
function refuse(stream: Duplex, why: string): void {
  if (!stream.destroyed && !stream.writableEnded) stream.end(frame({ error: why }));
}

export class GitTransfer {
  /** The `git upload-pack`s running for each device now (serveGit). */
  private readonly uploads = new Map<string, number>();

  constructor(private readonly ctx: TransferContext, maxFetchBytes = DEFAULT_FETCH_BYTES) {
    this.maxFetchBytes = maxFetchBytes;
  }

  /** As much as a fetch may bring, but never past the room on the disk less what is kept free (0121). */
  maxBytes(): number {
    return Math.max(0, Math.min(this.maxFetchBytes, this.freeBytes - MIN_FREE_BYTES));
  }

  /** The disk all but full at the last fetch, of branches or of chains (less than MIN_FREE_BYTES free): nothing fetched. */
  get roomShort(): boolean {
    return this.freeBytes < MIN_FREE_BYTES;
  }

  /**
   * A fetch of sealed refs (0868) given maxBytes, with the room on the disk measured once its turn has come, in the turns
   * fetches of branches take while room is short (inRoomTurn, 1000 R9). Measured each time: a sealed workspace's server
   * may be the only one to answer, so no fetch of branches measures it again after a moment the disk was all but full
   * (the trial, 2026-12-18: an iPhone, a minute under 1 GB free, refused every chain while the app ran).
   */
  inRoomTurn<T>(fetch: (room: number) => Promise<T>): Promise<T> {
    return inRoomTurn(() => freeOn(this.ctx.dir()), (free) => {
      this.freeBytes = free;
      return fetch(this.maxBytes());
    });
  }

  /**
   * Let a paired device fetch: a pack of Kuraa's own (packs.ts, 0227), or past versions (0756); nothing that writes; no
   * space its person may not read (0066). Git's own fetch (`git-upload-pack`) refused at once since 0804, as every
   * device a link is made with fetches by packs, so the asking git ends.
   */
  serveGit(link: PeerLink, service: string, protocol: string, stream: Duplex): void {
    if (service !== PACK_SERVICE && service !== VERSIONS_SERVICE && service !== SEALED_PACK_SERVICE) return void stream.destroy();
    // Each refused below says why (0901), in the first frame each of these services reads: the asking end logs it, where
    // a stream closed unanswered said nothing of whether this device was busy, had not let it in, or kept nothing of it.
    // Not for a device out since it was let in (isOut), while it is let go of.
    if (!link.accepted) return refuse(stream, 'this device has not let yours in yet');
    if (this.ctx.isOut(link.key)) return refuse(stream, 'your device is out of the workspace');
    // The sealed repository (0868, step 3), to every device let in: each carries every space, unread (0073, step 6).
    const chains = service === SEALED_PACK_SERVICE ? this.ctx.sealedRefs?.() : undefined;
    if (service === SEALED_PACK_SERVICE) {
      if (!chains) return refuse(stream, 'this device keeps no sealed refs of the workspace');
      if (protocol !== SEALED_VERSION) return refuse(stream, `this device speaks ${SEALED_VERSION} of sealed refs, not ${protocol || 'none'}`);
    }
    // Past versions only from a whole copy (0756): a server that reads, or a device of full history (0073 step 6) for
    // what it reads, with nothing let go of (it would fetch them for another). A carrier answers for the blocks of the
    // logs it keeps (step 8), and nothing else. Asked only of a stream for versions: a fetch needs none of it.
    const versions = service === VERSIONS_SERVICE;
    const whole = versions && (this.ctx.can(this.ctx.myKey(), 'wholeCopy') || !!this.ctx.fullHistory?.());
    const carried = versions ? this.ctx.sealed?.() : undefined;
    if (versions && !whole && !carried?.carries()) return refuse(stream, 'this device keeps no whole copy of past versions');
    // So many running for it already (MAX_UPLOADS), sealed refs as plain packs (1000 R9): refused, its fetch tried again
    // at its next sync (sealed refs: as it next says them).
    const running = this.uploads.get(link.key) ?? 0;
    if (running >= MAX_UPLOADS) return refuse(stream, `this device is busy: ${MAX_UPLOADS} fetches of yours are going already`);
    // The version asked of each (PACK_VERSION, VERSIONS_VERSION) is the one each speaks.
    void protocol;
    this.uploads.set(link.key, running + 1);
    // The refs it may not fetch hidden as git hides them, nothing they alone reach sent (sealed refs: every space, unread).
    const hidden = chains ? [] : this.ctx.hiddenRefs(link.key);
    const serving = chains
      ? chains.serve(stream)
      : service === PACK_SERVICE
        ? servePack(this.ctx.git(), stream, { hidden })
        : this.serveVersionsNow(stream, hidden, whole, carried?.carries() ? carried : null);
    void serving.catch((e: Error) => {
      if (!this.ctx.closing()) this.ctx.log(`peers: ${e.message}`);
      // Whatever went wrong, the asking end is told by the stream's end, never left waiting for what will not come.
      stream.destroy();
    }).finally(() => {
      const left = (this.uploads.get(link.key) ?? 1) - 1;
      if (left > 0) this.uploads.set(link.key, left);
      else this.uploads.delete(link.key);
    });
  }

  /** Past versions served (0756): whole only where nothing is let go of here, blocks where this device carries. */
  private async serveVersionsNow(stream: Duplex, hidden: string[], whole: boolean, carried: SealedVersions | null): Promise<void> {
    const git = this.ctx.git();
    const letGo = isThereFollowing(letGoFile(await git.gitDir()));
    return serveVersions(git, stream, { hidden, whole: whole && !letGo, ...(carried ? { blocks: (log, first, last, word) => carried.proveBlocks(log, first, last, word) } : {}) });
  }

  /**
   * Ask the whole copies this device is linked to about versions (0756), each in turn, until every one is answered
   * `has`: the answer for each, and for `get` its bytes. A whole copy that cannot be reached, or refuses, is passed
   * over. Empty where none is linked now.
   */
  async askWholeCopies(kind: VersionsKind, items: VersionAsked[]): Promise<{ answers: Map<string, VersionAnswer & { from: string }>; bytes: Map<string, Buffer> }> {
    // Servers that read first; then people's devices, each a whole copy by its mode (one that is not refuses, quietly).
    const server = (key: string) => this.ctx.can(key, 'wholeCopy');
    return this.askOf((key) => server(key) || !!this.ctx.mayBeWholeCopy?.(key), kind, items, server);
  }

  /** Ask the carriers this device is linked to about blocks of its sealed logs (0756, step 8), as askWholeCopies asks. */
  async askCarriers(items: BlocksAsked[]): Promise<Map<string, VersionAnswer & { from: string }>> {
    const sealed = this.ctx.sealed?.();
    if (!sealed) return new Map();
    return (await this.askOf((key) => sealed.mayCarry(key), 'blocks', items, (key) => sealed.isCarrier(key))).answers;
  }

  private linked(key: string): boolean {
    const l = this.ctx.links().get(key);
    return !!l && l.accepted && !l.closed && !this.ctx.isOut(key);
  }

  /** Asked of each device `which` takes, those `first` takes before the rest; a refusal said only of those. */
  private async askOf(which: (key: string) => boolean, kind: VersionsKind, items: (VersionAsked | BlocksAsked)[], first: (key: string) => boolean): Promise<{ answers: Map<string, VersionAnswer & { from: string }>; bytes: Map<string, Buffer> }> {
    const answers = new Map<string, VersionAnswer & { from: string }>();
    const bytes = new Map<string, Buffer>();
    const copies = [...this.ctx.links().values()].filter((l) => this.linked(l.key) && which(l.key)).sort((x, y) => Number(first(y.key)) - Number(first(x.key)));
    for (const link of copies) {
      const left = items.filter((i) => !answers.get(i.oid)?.has);
      for (let at = 0; at < left.length; at += MAX_ASKED) {
        const some = left.slice(at, at + MAX_ASKED);
        try {
          const got = await askVersions(link.openGit(VERSIONS_SERVICE, VERSIONS_VERSION), kind, some, { maxBytes: this.maxBytes(), timeoutMs: 10 * 60_000 });
          for (const a of got.answers) if (a.has || !answers.has(a.oid)) answers.set(a.oid, { ...a, from: link.key });
          for (const [o, b] of got.bytes) bytes.set(o, b);
        } catch (e) {
          if (!this.ctx.closing() && first(link.key)) this.ctx.log(`peers: versions from ${link.key.slice(0, 8)}: ${(e as Error).message}`);
          break;
        }
      }
    }
    return { answers, bytes };
  }

  /**
   * The whole copies this device's past versions let go of are fetched from and proved by: those it is linked to; and
   * in a sealed workspace (0756, step 8), its carriers, which prove the blocks of its own log, from which a version is
   * fetched and opened here. None linked now, null.
   */
  versionSource(): WholeCopies | null {
    const keys = [...this.ctx.links().keys()].filter((k) => this.linked(k));
    const whole = keys.some((k) => this.ctx.can(k, 'wholeCopy') || !!this.ctx.mayBeWholeCopy?.(k));
    const sealed = this.ctx.sealed?.() ?? null;
    const carriers = !!sealed && keys.some((k) => sealed.mayCarry(k));
    if (!whole && !carriers) return null;
    const where = ({ oid, item }: { oid: string; item: LetGoItem }) => ({ space: item.space, commit: item.commit, path: item.path, oid });
    const proved = (answers: Map<string, VersionAnswer>) => [...answers].flatMap(([oid, a]) => (a.has && a.proof ? [[oid, a.proof] as [string, string]] : []));
    return {
      get: async (wanted) => {
        const got = new Map<string, Buffer>();
        const plain: typeof wanted = [];
        for (const w of wanted) {
          if (!w.item.sealed || !sealed) {
            plain.push(w);
            continue;
          }
          // Where it is now (this device's log, or a snapshot of a reader's here), else where it was let go of.
          const place: SealedPlace = (await sealed.whereIs(w.item.space, w.oid)) ?? w.item.sealed;
          const bytes = await sealed.versionFrom(place, w.oid);
          if (bytes) got.set(w.oid, bytes);
        }
        if (plain.length && whole) for (const [oid, b] of (await this.askWholeCopies('get', plain.map(where))).bytes) got.set(oid, b);
        return got;
      },
      ...(whole ? { history: (space: string) => this.wholeHistory(space) } : {}),
      prove: async (asked) => {
        const plain = asked.filter((a) => !a.item.sealed);
        const blocks = asked.flatMap((a): BlocksAsked[] => {
          if (!a.item.sealed) return [];
          const [first, last] = blocksOf(a.item.sealed);
          return [{ oid: a.oid, log: a.item.sealed.log, first, last, word: a.word }];
        });
        return new Map([
          ...(plain.length && whole ? proved((await this.askWholeCopies('prove', plain.map((a) => ({ ...where(a), word: a.word })))).answers) : []),
          ...(blocks.length && carriers ? proved(await this.askCarriers(blocks)) : []),
        ]);
      },
      ...(sealed && carriers
        ? {
            lend: () => sealed.lendLogs(async (asked) => new Map(proved(await this.askCarriers(asked)))),
            auditLent: () => sealed.auditLent(async (asked) => new Map(proved(await this.askCarriers(asked)))),
            sealed: async (space: string, oid: string) => {
              // Where it is held, in this device's own log or another reader's it holds (repointed as that one rolls).
              const place = await sealed.whereIs(space, oid);
              if (!place) return null;
              const [first, last] = blocksOf(place);
              if (last - first >= MAX_PROVED_BLOCKS) return null;
              const raw = await sealed.rawBlocks(place);
              return raw ? { place, raw } : null;
            },
          }
        : {}),
    };
  }

  /**
   * The whole of a space's history ('' for the workspace's own) from a whole copy (0860), each linked in turn (servers
   * that read first) until one gives it: by a pack asked with nothing said to be had here, so that it leaves out nothing
   * this device's damaged copy lacks. Bounded by the room on the disk; past versions of large files left out where this
   * device lets them go (0769). Null where none gave it.
   */
  async wholeHistory(space: string): Promise<Quarantine | null> {
    const server = (key: string) => this.ctx.can(key, 'wholeCopy');
    const copies = [...this.ctx.links().values()]
      .filter((l) => this.linked(l.key) && (server(l.key) || !!this.ctx.mayBeWholeCopy?.(l.key)))
      .sort((x, y) => Number(server(y.key)) - Number(server(x.key)));
    if (!copies.length) return null;
    const free = await statfs(this.ctx.dir()).then((f) => f.bavail * f.bsize, () => Infinity);
    const room = Math.max(0, free - MIN_FREE_BYTES);
    const want = space ? `${SPACES}${space}/heads/` : 'refs/heads/';
    const leaveOut = this.ctx.fullHistory?.() === false ? LARGE_FILE_BYTES : undefined;
    for (const link of copies) {
      try {
        const held = await fetchWhole(this.ctx.git(), link.openGit(PACK_SERVICE, PACK_VERSION), {
          want, maxBytes: Math.min(this.maxFetchBytes, room), maxObjectBytes: room, timeoutMs: 30 * 60_000, ...(leaveOut ? { leaveOut } : {}),
        });
        if (held) return held;
      } catch (e) {
        if (!this.ctx.closing()) this.ctx.log(`peers: the whole history from ${link.key.slice(0, 8)}: ${(e as Error).message}`);
      }
    }
    return null;
  }

  private readonly fetches = new Map<string, Promise<boolean>>();
  /** The packs counted for a copy waiting for its history (0927), each fetch's by a number of its own. */
  private packsCounted = 0;
  /** The disk was found all but full at the last fetch: said once, until there is room again. */
  private lowOnSpace = false;

  /** When this device last took in work (a fetch that went through, ms since 1970). */
  private lastFetch: number | null = null;

  private healthTimer: NodeJS.Timeout | undefined;

  /**
   * How this server stands, said to a member (0121), or to all it is connected
   * to; after each fetch that goes through (0459); and every five minutes after, once begun.
   */
  async sayHealth(to?: PeerLink): Promise<void> {
    if (!this.healthTimer) {
      this.healthTimer = setInterval(() => {
        if (!this.ctx.closing() && this.ctx.can(this.ctx.myKey(), 'exposed')) void this.sayHealth().catch(() => undefined);
      }, 5 * 60_000);
      this.healthTimer.unref();
    }
    const free = await statfs(this.ctx.dir()).then((f) => f.bavail * f.bsize, () => null);
    const web = this.ctx.webOrigin();
    // A server of a sealed workspace (0849): how far it holds each member's device's log of the workspace's history, as
    // it holds no branch to say (0757): each member's device holds its latest work held by it from there.
    const logs = (await this.ctx.sealed?.()?.heldLogs().catch(() => null)) ?? {};
    // And where it chose sealed refs (0868, step 4), each device's chain of the history it holds, as a log's length.
    const chains = (await this.ctx.heldChains?.().catch(() => null)) ?? {};
    const m: ControlMessage = {
      type: 'health', ...(free !== null ? { freeBytes: free } : {}), ...(this.lastFetch ? { lastFetch: this.lastFetch } : {}), lowOnSpace: this.lowOnSpace, ...(web ? { web } : {}),
      ...(Object.keys(logs).length ? { logs } : {}), ...(Object.keys(chains).length ? { chains } : {}),
    };
    for (const l of to ? [to] : this.ctx.links().values()) if (l.accepted && !l.closed && this.ctx.hintsFrom(l.key)) l.send(m);
  }
  /** Room on the disk, as last looked at before a fetch (0121). */
  private freeBytes = Infinity;
  /** The most one fetch may bring (a server's first copy of a workspace more; each after, the usual). */
  private maxFetchBytes: number;

  /** The most one fetch brings from now on (0121: a server's node, its first copy made, back to the usual). */
  setMaxFetchBytes(bytes: number): void {
    this.maxFetchBytes = bytes;
  }

  /**
   * Fetch a paired device's branches into `<its remote>/…`, and the spaces it
   * lets this one fetch (0066) into `refs/kuraa/peer-spaces/<its remote>/…`; one
   * fetch per device at a time. Returns whether it worked.
   */
  fetch(remote: string, o: { progress?: (said: string) => void } = {}): Promise<boolean> {
    const spaces = this.ctx.spacesSealedOnly() || this.ctx.readsNoSpace() ? [] : [`+${SPACES}*:${PEER_SPACES}${remote}/*`];
    const heads = this.ctx.branchesWithheld() ? [] : [`+refs/heads/*:refs/remotes/${remote}/*`];
    if (!heads.length && !spaces.length) return Promise.resolve(true);
    return this.queueFetch(remote, [...heads, ...spaces], o.progress);
  }

  /**
   * Fetch the device data a paired device has (deviceData.ts: run outputs, 0319): not branches, and
   * going nowhere else. In a queue of its own, beside its branches' (0062):
   * other refs, so the two never touch the same ones.
   */
  fetchData(remote: string): Promise<boolean> {
    // None on a server of a sealed workspace, which carries them sealed (0757).
    if (this.ctx.branchesWithheld()) return Promise.resolve(true);
    return this.queueFetch(remote, [dataRefspec(remote)]);
  }

  private queueFetch(remote: string, refspecs: string[], progress?: (said: string) => void): Promise<boolean> {
    const queue = `${remote}\0${refspecs.join('\0')}`;
    const before = this.fetches.get(queue) ?? Promise.resolve(true);
    const run = before.catch(() => false).then(() => this.fetchNow(remote, refspecs, progress));
    this.fetches.set(queue, run);
    // Its failure is the caller's to handle (run is returned): not this bookkeeping's, which would leave it unhandled.
    const forget = () => {
      if (this.fetches.get(queue) === run) this.fetches.delete(queue);
    };
    void run.then(forget, forget);
    return run;
  }

  /**
   * One fetch, stopped only once nothing has come for FETCH_IDLE_MS, however long it takes (1000 A5). With `progress`
   * (a whole workspace copied on joining, 0099): how far it has come said as it goes.
   */
  private async fetchNow(remote: string, refspecs: string[], progress?: (said: string) => void): Promise<boolean> {
    if (this.ctx.closing()) return false;
    // Not where the disk is all but full (0112): a device sending more and more would fill it, refused or not. While
    // room is short, one fetch at a time in this process (0121), each limited to the room left (inRoomTurn).
    return inRoomTurn(() => freeOn(this.ctx.dir()), (free) => this.fetchWithin(remote, refspecs, free, progress));
  }

  private async fetchWithin(remote: string, refspecs: string[], free: number, progress?: (said: string) => void): Promise<boolean> {
    this.freeBytes = free;
    if (free < MIN_FREE_BYTES) {
      if (!this.lowOnSpace) this.ctx.log(`peers: not fetching from ${remote}: less than 1 GB is free on this disk`);
      this.lowOnSpace = true;
      return false;
    }
    this.lowOnSpace = false;
    // Stopped only once nothing has come for a while, however long the pack takes (1000 A5): one stopped is asked whole
    // again, so a whole limit cut a large pack on a slow link at the same place every time. None is needed: what it may
    // bring is bounded (maxBytes), and a device that stops sending is stopped by the idle limit.
    const timing = progress ? { idleMs: JOIN_IDLE_MS, onProgress: progress } : { idleMs: FETCH_IDLE_MS };
    // By Kuraa's packs (packs.ts), from a device let in: every object checked as git checks what it is handed where
    // asked (0136), by Kuraa as it takes the pack (objectCheck.ts).
    const link = await this.ctx.linkTo(remote);
    if (!link?.accepted) {
      if (!this.ctx.closing()) this.ctx.log(`peers: not fetching from ${remote}: not connected`);
      return false;
    }
    // A device that lets past versions go asks for them left out (0769), where a whole copy can be reached to ask of them.
    const copies = this.ctx.fullHistory?.() === false ? this.versionSource() : null;
    // A copy waiting for its history (0927): the pack counted as it comes, where it may bring the history (branches or
    // spaces, not device data); a pack asked again comes whole again, what came of the last not kept.
    const history = refspecs.some((r) => r.includes('refs/heads/') || r.includes(SPACES));
    const counted = history ? this.ctx.progress?.(link.key) ?? null : null;
    const id = `pack:${remote}:${++this.packsCounted}`;
    const packs = {
      refspecs, maxBytes: Math.max(0, Math.min(this.maxFetchBytes, free - MIN_FREE_BYTES)), maxObjectBytes: Math.max(0, free - MIN_FREE_BYTES), ...timing,
      ...(copies ? { leaveOut: { minBytes: LARGE_FILE_BYTES, copies } } : {}),
      ...(counted ? { onBytes: (got: number, size: number) => (got ? counted.got(id, got) : counted.expect(id, size, 0, true)) } : {}),
    };
    let r = await fetchPack(this.ctx.git(), link.openGit(PACK_SERVICE, PACK_VERSION), packs);
    // Closed unanswered (0901): its link replaced by another meanwhile, or a release that turns a fetch away saying
    // nothing; asked again, once, a moment later, on the link it has then.
    if (!r.ok && r.said === NO_ANSWER && !this.ctx.closing()) {
      await new Promise((done) => setTimeout(done, AGAIN_MS));
      const again = await this.ctx.linkTo(remote);
      if (again?.accepted && !this.ctx.closing()) r = await fetchPack(this.ctx.git(), again.openGit(PACK_SERVICE, PACK_VERSION), packs);
    }
    // A thin pack naming a version this device let go of (0756): asked again, once, for one that names none; on the link
    // the device has now (1000 A16), the first perhaps replaced or closed meanwhile; none, not asked, as for a link closed.
    if (r.thinRefused && !this.ctx.closing()) {
      const now = await this.ctx.linkTo(remote);
      r = now?.accepted && !now.closed ? await fetchPack(this.ctx.git(), now.openGit(PACK_SERVICE, PACK_VERSION), { ...packs, thin: false }) : { ok: false, said: 'not connected' };
    }
    if (!r.ok && !this.ctx.closing()) this.ctx.log(`peers: fetching from ${remote} failed: ${r.said}`);
    // Not kept: not counted as come either (the next fetch counts its own pack).
    if (!r.ok) counted?.drop(id);
    // A fetch asked before the workspace was sealed, or under way as it was: what it brought of spaces let go of too.
    if (refspecs.some((s) => s.includes(PEER_SPACES)) && this.ctx.readsNoSpace()) this.ctx.letGoOfSpaces();
    // What a fetch under way as a space was sealed brought of it (0938), let go of once it lands.
    else if (refspecs.some((s) => s.includes(PEER_SPACES))) this.ctx.letGoOfSealedSpaces?.();
    if (r.ok) {
      this.lastFetch = Date.now();
      // A server says so at once (0459), not at its next five-minute word: members show when it last took in work.
      if (!this.ctx.closing() && this.ctx.can(this.ctx.myKey(), 'exposed')) void this.sayHealth().catch(() => undefined);
    }
    return r.ok;
  }

  /**
   * Blocks of a log this server carries came (0849): work taken in, as a fetch that went through is, though sealed;
   * said at once to the members, with how far it holds their logs now.
   */
  carriedTaken(): void {
    this.lastFetch = Date.now();
    if (!this.ctx.closing() && this.ctx.can(this.ctx.myKey(), 'exposed')) void this.sayHealth().catch(() => undefined);
  }

  /** The node is closing: no more saying how it stands. */
  close(): void {
    clearInterval(this.healthTimer);
  }

  /** Whether anything is being fetched from a device, or served to one, now (a round in the background, 0327). */
  busy(): boolean {
    return this.fetches.size > 0 || this.uploads.size > 0;
  }

  /** Once every fetch under way has ended (the node closing waits for them, its links closed). */
  async settled(): Promise<void> {
    await Promise.allSettled([...this.fetches.values()]);
  }
}
