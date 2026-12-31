// Devices fetching from each other with packs Kuraa makes and takes itself (0227), over the git streams their
// link already has (`kuraa-pack`, beside `git-upload-pack`): no git started on either side, no helper, no local
// socket. A phone's only way (iOS starts no programs); every device's way since 0283, from a device that serves
// them (since 0.20), and alone since 0804: git's own fetch between devices is gone.
//
//   asking:   a frame { want: ref prefixes, have: commits it has, thin?: false, leaveOut?: bytes }; it keeps its end
//             open until it has read all, then closes the stream (closed first by the serving end, what was not yet
//             read would be lost). `thin: false` (0756): no delta of a version it has, asked again by a device that let
//             go of the one a thin pack named (its indexer refuses the pack, keeping nothing of it). `leaveOut` (0769):
//             it lets past versions of files that large go, and wants none of them
//   serving:  a frame { refs: name → commit, those of the prefixes it may give that person; size; left? }, then the
//             pack. `left` (0769, where `leaveOut` was asked): the past versions the pack leaves out, each with its
//             space, a commit and path that have it, its size and challenges about it, for the asker to ask a device
//             that keeps the whole history before it lists them as let go of (letGo.ts)
//
// To mend this device's own history (0860), a device asks with no `have` and `thin: false`: the whole of what the
// prefixes reach, leaving out nothing it says it has, as it says it has nothing (fetchWhole).
//
// A frame is four bytes of length (big-endian), then that much JSON. The serving device gives only refs its
// person may read (hidden as git's transfer.hideRefs would hide them), a pack of only what those reach, and counts
// as had only commits those reach: what is hidden is neither sent nor answered about. The asking device takes a pack
// no larger than it said it has room for, checks what it reaches as git would (objectCheck.ts), and only then sets
// its refs: those named, and none left that the other no longer has (as a fetch with --prune).
import { randomBytes } from '../base/crypto.js';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { PackLeaving, Quarantine, Ref, RefUpdate, Repository } from '../repository.js';
import { challengesFor, letGoListFor, unaccountedFor, type LetGoItem, type WholeCopies } from './letGo.js';
import { spaceOfRef } from '../base/spaceRefs.js';
import { checkReached } from './objectCheck.js';
import { saidByPeer } from './said.js';
import { inState, stateDirIn } from '../base/stateFolder.js';

export const PACK_SERVICE = 'kuraa-pack';
/** What a pack stream says it is, beside its service (the link passes it as git's protocol, letters and digits). */
export const PACK_VERSION = 'packs=1';

const ID = /^[0-9a-f]{40}$/;
const MAX_FRAME = 4 * 1024 * 1024;
/** The most commits a device says it has: the tips of its refs for what it asks, and its branches. */
const MAX_HAVES = 128;
/** The most ref prefixes it asks for. */
const MAX_WANTS = 16;
/** The most past versions a pack leaves out (0769), each named in its first frame: those past it are sent. */
const MOST_LEFT = 4000;
/** The most challenges a version left out comes with. */
const MOST_CHALLENGES = 8;
const HEX64 = /^[0-9a-f]{64}$/;

/**
 * A stream closed by the other device with nothing said on it (0901): turned away by a release that says no reason, the
 * link it was on replaced by another, or the device gone. Not a fault of what was sent: asked again, once, a moment later.
 */
export const NO_ANSWER = 'the other device closed the stream without answering';

/** A pack read as it is taken in, a piece at a time, never joined into one (1000 S3): its bytes, and its pieces anew each time asked. */
export interface PackSource {
  bytes: number;
  chunks(): AsyncIterable<Uint8Array>;
}

export function frame(value: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(value), 'utf8');
  const head = Buffer.alloc(4);
  head.writeUInt32BE(json.length);
  return Buffer.concat([head, json]);
}

/** How much a Reader takes ahead of what is read of it before it pauses its stream. */
const READ_AHEAD = 1 << 20;

/**
 * A stream read a frame, then the rest, as they come: taken as its pieces come ('data') into a queue of its own, its
 * end as it says it ('end'). Not by its async iterator: under Bare a duplex's goes on until its writable side is done
 * too, and the asking end never ends that (0263); and an iterator raced against 'end' lost the last piece where the
 * stream ended before it was taken (a pack come whole, read slowly: libgit2 on its thread, 0266). Paused while much is
 * waiting, so a fast sender never fills memory.
 */
export class Reader {
  private buffered: Buffer = Buffer.alloc(0);
  private readonly queue: Buffer[] = [];
  private queued = 0;
  private ended = false;
  private paused = false;
  private failed: Error | null = null;
  private wake: (() => void) | null = null;
  /** Anything came on it at all (NO_ANSWER where nothing did). */
  private heardAny = false;

  /** `heard`: called as each piece comes (to know the stream is not idle). */
  constructor(private readonly stream: Duplex, private readonly heard: () => void = () => undefined) {
    // Ended or destroyed before this was made to read it: so, not waited on.
    if (stream.destroyed || stream.readableEnded) this.ended = true;
    const woken = () => {
      const w = this.wake;
      this.wake = null;
      w?.();
    };
    stream.on('data', (c: Buffer) => {
      this.queue.push(c);
      this.queued += c.length;
      if (this.queued > READ_AHEAD && !this.paused) {
        this.paused = true;
        stream.pause();
      }
      heard();
      woken();
    });
    stream.once('end', () => {
      this.ended = true;
      woken();
    });
    stream.once('error', (e: Error) => {
      this.failed = e;
      woken();
    });
    // Destroyed with no error and no end said: as ended (what came, came).
    stream.once('close', () => {
      this.ended = true;
      woken();
    });
  }

  private async more(): Promise<boolean> {
    while (!this.queue.length && !this.ended && !this.failed) await new Promise<void>((r) => (this.wake = r));
    const c = this.queue.shift();
    if (c) {
      this.queued -= c.length;
      // Its own record of pausing it: Bare's streams have no isPaused.
      if (this.queued < READ_AHEAD / 4 && this.paused) {
        this.paused = false;
        this.stream.resume();
      }
      this.buffered = this.buffered.length ? Buffer.concat([this.buffered, c]) : c;
      this.heardAny = true;
      return true;
    }
    if (this.failed) throw this.failed;
    return false;
  }

  async frame(): Promise<unknown> {
    while (this.buffered.length < 4) if (!(await this.more())) throw new Error(this.heardAny ? 'the stream ended before its frame' : NO_ANSWER);
    const length = this.buffered.readUInt32BE(0);
    if (length > MAX_FRAME) throw new Error('a frame too large');
    while (this.buffered.length < 4 + length) if (!(await this.more())) throw new Error('the stream ended in its frame');
    const json = this.buffered.subarray(4, 4 + length).toString('utf8');
    this.buffered = this.buffered.subarray(4 + length);
    return JSON.parse(json);
  }

  /** Exactly `size` bytes more, at once, whatever follows them (a frame, as a stream that goes back and forth has). */
  async exactly(size: number, pieces: Buffer[] = []): Promise<Buffer> {
    // A piece at a time, each taken whole from what came: never what came so far joined again with each piece. Given
    // `pieces`, what came of it before (a fetch broken off and taken up again): the rest is added to them as it comes,
    // so whoever gave them has what came where the stream ends short.
    let got = pieces.reduce((n, p) => n + p.length, 0);
    while (got < size) {
      if (!this.buffered.length && !(await this.more())) throw new Error(`the stream ended ${size - got} bytes short`);
      const piece = this.buffered.subarray(0, size - got);
      this.buffered = this.buffered.subarray(piece.length);
      pieces.push(piece);
      got += piece.length;
    }
    return Buffer.concat(pieces, size);
  }

  /** Exactly `size` bytes more, as they come; an error where the stream ends short, or goes on past them. */
  async *bytes(size: number): AsyncGenerator<Buffer> {
    let left = size;
    while (left > 0) {
      if (!this.buffered.length && !(await this.more())) throw new Error(`the pack ended ${left} bytes short`);
      const piece = this.buffered.subarray(0, left);
      this.buffered = this.buffered.subarray(piece.length);
      left -= piece.length;
      yield piece;
    }
    if (this.buffered.length || (await this.more())) throw new Error('more came than the pack');
  }
}

/** Whether git would hide a ref by these (transfer.hideRefs): the last that names it, or a folder of it, decides; `!` shows. */
export function isHidden(name: string, hidden: string[]): boolean {
  for (let i = hidden.length - 1; i >= 0; i--) {
    const h = hidden[i]!;
    const shown = h.startsWith('!');
    const prefix = shown ? h.slice(1) : h;
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
    if (name === base || name.startsWith(`${base}/`)) return !shown;
  }
  return false;
}

/**
 * Whether git takes this as a ref's name (git check-ref-format's rules): none of its parts empty, nor starting with a
 * dot or ending `.lock`; no `..` anywhere; no control character, space, `~^:?*[\`, `@{`, nor a dot at its end. A name
 * it would refuse, left out, not the whole fetch failed when its refs are set.
 */
export function refNameOk(name: string): boolean {
  if (!name.startsWith('refs/') || name.length > 1024 || name.endsWith('.') || name.endsWith('/') || name.includes('@{') || name.includes('..')) return false;
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(name)) return false;
  return name.split('/').every((part) => part !== '' && !part.startsWith('.') && !part.endsWith('.lock'));
}

/**
 * The largest object a delta in a pack taken in may make, or be (0804): libgit2's pack builder makes none of an object
 * larger than 512 MiB (its big-file threshold), nor git's (core.bigFileThreshold); Kuraa's thin packs fewer (thinpack.rs).
 */
const MAX_DELTA_BYTES = 512 * 1024 ** 2;

/** A refspec as fetch takes it (`+refs/heads/*:refs/remotes/laptop/*`), as two prefixes. */
export function prefixesOf(refspec: string): { from: string; to: string } {
  const m = /^\+?(refs\/[^:*]*)\*:(refs\/[^:*]*)\*$/.exec(refspec);
  if (!m) throw new Error(`A refspec packs do not take: ${refspec}`);
  return { from: m[1]!, to: m[2]! };
}

/**
 * A stream's end said, once all written on it is sent, or it is gone: closed before this too, its link replaced while
 * what to answer was read. It says so once, so waited for after, a serve never ended, and counted as one running for good
 * (transfer.ts: a round in the background never done, and after a few every fetch of that device refused).
 */
export async function endSent(stream: Duplex): Promise<void> {
  if (stream.destroyed) return;
  await new Promise<void>((done) => {
    stream.once('finish', done).once('close', done);
    stream.end();
  });
}

/**
 * Serve a device's fetch (it asked on `stream`): the refs of the prefixes it wants that `hidden` does not hide, and
 * a pack of what they reach less what it has (as far as this device can tell from them). Settles when it is done.
 */
export async function servePack(repo: Repository, stream: Duplex, o: { hidden: string[] }): Promise<void> {
  const reader = new Reader(stream);
  let file: string | null = null;
  try {
    const ask = (await reader.frame()) as { want?: unknown; have?: unknown; thin?: unknown; leaveOut?: unknown };
    const want = Array.isArray(ask.want) ? ask.want.filter((w): w is string => typeof w === 'string' && /^refs\/[A-Za-z0-9._/-]*\/$/.test(w) && refNameOk(`${w}x`)).slice(0, MAX_WANTS) : [];
    const have = Array.isArray(ask.have) ? [...new Set(ask.have.filter((h): h is string => typeof h === 'string' && ID.test(h)))].slice(0, MAX_HAVES) : [];
    const refs: Ref[] = want.length ? (await repo.refs(...want)).filter((r) => !isHidden(r.name, o.hidden)) : [];
    const tips = [...new Set(refs.map((r) => r.oid))];
    // A have counts only where it is one of these commits or reached by one (its merge base with them is itself):
    // the device learns nothing of commits hidden from it, and the pack is never cut by them.
    const counted: string[] = [];
    for (const h of have) {
      if (tips.includes(h) || (tips.length && (await repo.mergeBases(h, tips)).includes(h))) counted.push(h);
    }
    const fresh = tips.filter((t) => !counted.includes(t));
    // The pack written to a file as it is made, then sent from it: never whole in memory, however large (a first
    // copy of a workspace). Its size is said first, as the asking end reads it.
    file = fresh.length ? await outgoing(repo) : null;
    // Past versions left out for a device that lets them go (0769), each named; else the pack as ever.
    const leaveOut = typeof ask.leaveOut === 'number' && Number.isSafeInteger(ask.leaveOut) && ask.leaveOut > 0 ? ask.leaveOut : null;
    let left: LeftOut[] = [];
    let size = 0;
    if (file && leaveOut !== null) {
      const p = await repo.writePackLeaving(fresh, counted, file, { minBytes: leaveOut, most: MOST_LEFT });
      left = await sayLeft(repo, refs, p.left);
      size = p.bytes;
    } else if (file) size = await repo.writePack(fresh, counted, file, ask.thin === false ? { thin: false } : {});
    stream.write(frame({ refs: Object.fromEntries(refs.map((r) => [r.name, r.oid])), size, ...(left.length ? { left } : {}) }));
    // Done once sent (the asking end closes the stream once it has read it all).
    if (file && size) {
      // A device that stops reading, and holds its link open, is let go of after a while: the file is not kept for it.
      const source = createReadStream(file);
      let stalled: NodeJS.Timeout | undefined;
      const going = () => {
        clearTimeout(stalled);
        stalled = setTimeout(() => stream.destroy(new Error('the other device stopped reading')), SEND_STALL_MS);
      };
      source.on('data', going);
      going();
      try {
        await pipeline(source, stream);
      } finally {
        clearTimeout(stalled);
      }
    }
    else await endSent(stream);
  } catch (e) {
    if (!stream.destroyed && !stream.writableEnded) stream.end(frame({ error: (e as Error).message.slice(0, 500) }));
  } finally {
    if (file) await rm(file, { force: true }).catch(() => undefined);
  }
}

/** A past version a pack left out (0769), as its first frame names it: what a device that lets it go lists. */
type LeftOut = { oid: string } & Omit<LetGoItem, 'type' | 'sealed'>;

/**
 * What a pack left out, said for the asker: each version's space (the one whose branch sent reaches its commit), a
 * commit and path, its size, and challenges, worked out afresh from it here; one this device let go of too, as its
 * list says it, with half the challenges it keeps (given up here, each asked once only), or none.
 */
async function sayLeft(repo: Repository, refs: Ref[], left: PackLeaving['left']): Promise<LeftOut[]> {
  const list = letGoListFor(await repo.gitDir());
  const bySpace = new Map<string, string[]>();
  for (const r of refs) {
    const space = spaceOfRef(r.name);
    if (space !== undefined) bySpace.set(space, [...(bySpace.get(space) ?? []), r.oid]);
  }
  const spaceOf = new Map<string, string>();
  const out: LeftOut[] = [];
  for (const [oid, at] of left) {
    const mine = at.size === null ? await list.get(oid) : undefined;
    if (mine) {
      out.push({ oid, space: mine.space, commit: mine.commit, path: mine.path, size: mine.size, challenges: await list.giveChallenges(oid) });
      continue;
    }
    if (at.size === null) throw new Error(`git has no object ${oid} (${at.path})`);
    let space = spaceOf.get(at.commit);
    if (space === undefined) {
      space = '';
      for (const [s, tips] of bySpace) if ((await repo.mergeBases(at.commit, tips)).includes(at.commit)) space = s;
      spaceOf.set(at.commit, space);
    }
    out.push({ oid, space, commit: at.commit, path: at.path, size: at.size, challenges: challengesFor(await repo.read(oid)) });
  }
  return out;
}

/** What a pack's first frame says it left out, as far as it reads as such; null where it does not. */
function readLeft(v: unknown): LeftOut[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > MOST_LEFT * 2) return null;
  const out: LeftOut[] = [];
  for (const x of v as Record<string, unknown>[]) {
    const { oid, space, commit, path, size, challenges } = x ?? {};
    if (typeof oid !== 'string' || !ID.test(oid) || typeof commit !== 'string' || !ID.test(commit)) return null;
    if (typeof space !== 'string' || !(space === '' || /^[0-9a-f]{32}$/.test(space)) || typeof path !== 'string' || !path || path.length > 4096) return null;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) return null;
    if (!Array.isArray(challenges) || challenges.length > MOST_CHALLENGES) return null;
    const c = challenges as { word?: unknown; proof?: unknown }[];
    if (!c.every((w) => typeof w?.word === 'string' && HEX64.test(w.word) && typeof w.proof === 'string' && HEX64.test(w.proof))) return null;
    out.push({ oid, space, commit, path, size, challenges: c.map((w) => ({ word: w.word as string, proof: w.proof as string })) });
  }
  return out;
}

/**
 * The past versions a pack left out (0769), not here (in `held`, the quarantine, which sees `repo`'s objects too):
 * each with challenges asked of a whole copy by its first, and those answered rightly to be listed as let go of (with
 * the rest of their challenges); the others fetched whole from the whole copies into `repo` itself (a quarantine keeps
 * only its packs), each checked against its id. Null where one cannot be had.
 */
async function takeLeft(held: Repository, repo: Repository, left: LeftOut[], copies: WholeCopies): Promise<Map<string, LetGoItem> | null> {
  const missing: LeftOut[] = [];
  for (const l of left) if (!(await held.has(l.oid))) missing.push(l);
  const item = (l: LeftOut): LetGoItem => ({ type: 'blob', size: l.size, space: l.space, commit: l.commit, path: l.path });
  const asked = missing.filter((l) => l.challenges?.length).map((l) => ({ oid: l.oid, item: item(l), word: l.challenges![0]!.word }));
  const proofs = asked.length ? await copies.prove(asked) : new Map<string, string>();
  const listed = new Map<string, LetGoItem>();
  for (const l of missing) {
    const [first, ...rest] = l.challenges ?? [];
    if (first && proofs.get(l.oid) === first.proof) listed.set(l.oid, { ...item(l), challenges: rest });
  }
  const wanted = missing.filter((l) => !listed.has(l.oid)).map((l) => ({ oid: l.oid, item: item(l) }));
  if (!wanted.length) return listed;
  const got = await copies.get(wanted);
  for (const w of wanted) {
    const bytes = got.get(w.oid);
    if (!bytes || (await repo.writeBlob(bytes)) !== w.oid) return null;
  }
  return listed;
}

/** How long a device may stop reading a pack being sent to it before its link is let go of. */
const SEND_STALL_MS = 5 * 60_000;

/** How long a pack being sent may be left by a process that stopped before taking it away. */
const OUTGOING_KEPT_MS = 24 * 60 * 60_000;

/**
 * A file for a pack about to be sent, in the repository's own folder of them; any there from a process that stopped
 * midway long ago taken away.
 */
export async function outgoing(repo: Pick<Repository, 'gitDir'>): Promise<string> {
  const dir = inState(stateDirIn(await repo.gitDir()), 'outgoing');
  await mkdir(dir, { recursive: true });
  const old = Date.now() - OUTGOING_KEPT_MS;
  // eslint-disable-next-line kuraa/read-not-absent -- nothing removed
  for (const f of await readdir(dir).catch(() => [])) {
    const at = join(dir, f);
    // eslint-disable-next-line kuraa/read-not-absent -- kept, not removed
    const when = (await stat(at).catch(() => null))?.mtimeMs ?? Infinity;
    if (when < old) await rm(at, { force: true }).catch(() => undefined);
  }
  return join(dir, `${process.pid}-${randomBytes(6).toString('hex')}.pack`);
}

export interface PackFetch {
  /** As fetch's refspecs: `+<theirs>*:<mine>*`, each forced, each pruned. */
  refspecs: string[];
  /** The most it may bring, in bytes (0121: never past the room on the disk). */
  maxBytes: number;
  /** The most one object it brings may be once inflated (0804: the room on the disk), where said. */
  maxObjectBytes?: number;
  /** Stopped after this long, whatever it is doing; or once nothing has come for `idleMs`. */
  timeoutMs?: number;
  idleMs?: number;
  /** How it goes, said as it goes. */
  onProgress?(said: string): void;
  /** How much of the pack has come, of its size, in bytes: said as it starts and as it goes (0927). */
  onBytes?(got: number, size: number): void;
  /** No delta of a version this device has (0756: asked again where it let go of the one a thin pack named). */
  thin?: false;
  /**
   * This device lets past versions of files `minBytes` or larger go (0769): asked left out of the pack. Each the
   * pack names is asked of `copies` by one of its challenges, and listed as let go of where answered rightly; else
   * fetched whole from them before the refs are set, the fetch failing where one cannot be had.
   */
  leaveOut?: { minBytes: number; copies: WholeCopies };
}

/** Fetch from a device over `stream` (opened for PACK_SERVICE): its refs of the refspecs, and what they reach that is not here. */
export async function fetchPack(repo: Repository, stream: Duplex, o: PackFetch): Promise<{ ok: boolean; said: string; thinRefused?: true }> {
  const specs = o.refspecs.map(prefixesOf);
  let timer: NodeJS.Timeout | undefined;
  let idle: NodeJS.Timeout | undefined;
  const stop = (why: string) => stream.destroy(new Error(why));
  if (o.timeoutMs) timer = setTimeout(() => stop(`no pack within ${Math.round(o.timeoutMs! / 1000)} s`), o.timeoutMs);
  const quiet = () => {
    if (!o.idleMs) return;
    clearTimeout(idle);
    idle = setTimeout(() => stop(`nothing came for ${Math.round(o.idleMs! / 1000)} s`), o.idleMs);
  };
  quiet();
  // Heard from the first: a device that refuses closes the stream at once, before this one has asked (its refs read
  // first, on libgit2's thread a moment longer, 0266), and a close not listened for was waited past for ever.
  const reader = new Reader(stream, quiet);
  try {
    // What this device has of theirs already, then its own branches: the commits it says it has.
    const mine = await repo.refs(...specs.map((s) => s.to), 'refs/heads/');
    const have = [...new Set(mine.map((r) => r.oid))].slice(0, MAX_HAVES);
    stream.write(frame({ want: specs.map((s) => s.from), have, ...(o.thin === false ? { thin: false } : {}), ...(o.leaveOut ? { leaveOut: o.leaveOut.minBytes } : {}) }));
    const said = (await reader.frame()) as { refs?: unknown; size?: unknown; error?: unknown; left?: unknown };
    if (typeof said.error === 'string') return { ok: false, said: `the other device said: ${saidByPeer(said.error)}` };
    const left = o.leaveOut ? readLeft(said.left) : said.left === undefined ? [] : null;
    if (!left) return { ok: false, said: 'the other device named what it left out wrongly' };
    const size = typeof said.size === 'number' && Number.isSafeInteger(said.size) && said.size >= 0 ? said.size : -1;
    if (size < 0 || !said.refs || typeof said.refs !== 'object') return { ok: false, said: 'the other device answered with no pack' };
    // Only refs of what was asked, each to a commit.
    const theirs = Object.entries(said.refs as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string' && ID.test(e[1]) && specs.some((s) => e[0].startsWith(s.from)) && refNameOk(e[0]));
    if (size > o.maxBytes) {
      stream.destroy();
      return { ok: false, said: `the pack is ${size} bytes, more than the ${o.maxBytes} there is room for` };
    }
    const tips = [...new Set(theirs.map(([, oid]) => oid))];
    const known = have.filter((h) => !tips.includes(h));
    const gitDir = await repo.gitDir();
    if (size) {
      let got = 0;
      o.onBytes?.(0, size);
      const progress = async function* (chunks: AsyncIterable<Buffer>) {
        for await (const c of chunks) {
          got += c.length;
          o.onBytes?.(got, size);
          o.onProgress?.(`Receiving objects: ${Math.floor((got / size) * 100)}% (${(got / 1024 / 1024).toFixed(1)} MiB)`);
          yield c;
        }
      };
      // Taken in apart, and checked there (what the new tips reach that this device had no ref to): kept only if
      // sound, else nothing of it is (quarantine.ts).
      const held = await repo.quarantine();
      try {
        try {
          // Each object no larger once inflated than there is room for, and each delta no larger than a pack builder
          // makes one (0804): a pack of a few bytes that says it makes gigabytes is refused as it comes.
          await held.repo.takePack(progress(reader.bytes(size)), { maxDeltaBytes: MAX_DELTA_BYTES, ...(o.maxObjectBytes !== undefined && Number.isFinite(o.maxObjectBytes) ? { maxInflatedBytes: o.maxObjectBytes } : {}) });
        } catch (e) {
          // A thin pack whose delta names a version this device let go of (0756): refused whole, and to be asked again
          // with none (fetchPack's caller does, once).
          if (have.length && o.thin !== false && /delta|base/i.test((e as Error).message)) return { ok: false, said: (e as Error).message, thinRefused: true };
          throw e;
        }
        // Each file there, but those left out (had below) and those let go of here; nothing sent that nothing reaches.
        const problem = await checkReached(held.repo, tips, known, {
          blobs: unaccountedFor(gitDir, new Set(left.map((l) => l.oid))),
          sent: { ids: await held.ids(), here: repo },
        });
        if (problem) return { ok: false, said: `refused what the other device sent: ${problem}` };
        const listed = left.length ? await takeLeft(held.repo, repo, left, o.leaveOut!.copies) : new Map<string, LetGoItem>();
        if (!listed) return { ok: false, said: 'past versions the other device left out could not be had from a device that keeps the whole history' };
        await held.keep();
        // Listed only once the commits that have them are kept (one listed and never come would be fetched for nothing).
        if (listed.size) await letGoListFor(gitDir).add(listed);
      } finally {
        await held.drop();
      }
    } else {
      // Nothing new came: what they name is here already, and checked as anything new would be.
      const problem = tips.length ? await checkReached(repo, tips, known, { blobs: unaccountedFor(gitDir) }) : null;
      if (problem) return { ok: false, said: `refused what the other device sent: ${problem}` };
    }
    // Each of theirs where it goes here, and none left there that they no longer have.
    const next = new Map<string, string>();
    for (const [name, oid] of theirs) {
      const s = specs.find((x) => name.startsWith(x.from))!;
      next.set(s.to + name.slice(s.from.length), oid);
    }
    const now = await repo.refs(...specs.map((s) => s.to));
    const updates: RefUpdate[] = [];
    for (const [name, oid] of next) if (!now.some((r) => r.name === name && r.oid === oid)) updates.push({ name, oid });
    for (const r of now) if (!next.has(r.name)) updates.push({ name: r.name, oid: null });
    await repo.setRefs(updates);
    // git's housekeeping where due, as git's fetch does when it is done: else nothing here would gather the packs
    // that fetches bring, and the next git that does would do it unasked, at any time.
    if (size) await repo.tidy();
    return { ok: true, said: '' };
  } catch (e) {
    return { ok: false, said: (e as Error).message };
  } finally {
    clearTimeout(timer);
    clearTimeout(idle);
    if (!stream.destroyed) stream.destroy();
  }
}

/**
 * The whole of a history, as another device has it (0860): a pack of everything its refs of `want` (one prefix) reach,
 * asked with nothing said to be had here and no delta against anything here, taken into a quarantine that sees none of
 * this repository's objects. Nothing of it is kept: what is read from it is checked by its id, and the quarantine
 * dropped by the caller. Null where the other device gave no refs (none of that history, or none for this person).
 * `leaveOut` (0769): past versions of files that large left out, for a device that lets them go.
 */
export async function fetchWhole(repo: Repository, stream: Duplex, o: { want: string; maxBytes: number; maxObjectBytes?: number; leaveOut?: number; timeoutMs?: number }): Promise<Quarantine | null> {
  const timer = o.timeoutMs ? setTimeout(() => stream.destroy(new Error(`no pack within ${Math.round(o.timeoutMs! / 1000)} s`)), o.timeoutMs) : undefined;
  const reader = new Reader(stream);
  try {
    stream.write(frame({ want: [o.want], have: [], thin: false, ...(o.leaveOut ? { leaveOut: o.leaveOut } : {}) }));
    const said = (await reader.frame()) as { refs?: unknown; size?: unknown; error?: unknown };
    if (typeof said.error === 'string') throw new Error(`the other device said: ${saidByPeer(said.error)}`);
    const size = typeof said.size === 'number' && Number.isSafeInteger(said.size) && said.size >= 0 ? said.size : -1;
    if (size < 0) throw new Error('the other device answered with no pack');
    if (!size) return null;
    if (size > o.maxBytes) throw new Error(`the pack is ${size} bytes, more than the ${o.maxBytes} there is room for`);
    const held = await repo.quarantine({ alone: true });
    try {
      await held.repo.takePack(reader.bytes(size), { maxDeltaBytes: MAX_DELTA_BYTES, ...(o.maxObjectBytes !== undefined && Number.isFinite(o.maxObjectBytes) ? { maxInflatedBytes: o.maxObjectBytes } : {}) });
      return held;
    } catch (e) {
      await held.drop();
      throw e;
    }
  } finally {
    clearTimeout(timer);
    if (!stream.destroyed) stream.destroy();
  }
}

