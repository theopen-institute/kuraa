// Sealed refs, the write side (0868, step 2): in a workspace that chose them, each device's sealed packs of a space are a
// chain of signed commits on a ref of its own, `refs/sealed/<space>/<device key>`, in a bare repository kept for them
// alone, `kuraa/sealed.git` in the workspace's git folder. Nothing in it names an object of the history people read, nor
// the other way round, so each is collected, packed and counted on its own (item 1).
//
// A sealed commit (item 3) is a commit as git writes it: its tree an `envelope` (the branches, the commits its pack builds
// on, how many parts follow) and `pack/0001`, `pack/0002`, …, the pack in parts of at most 8 MiB, each sealed by the
// space's epoch key; its parent the ref's last commit; its author the device's key, at time zero; signed by the
// device's signing key now (git's SSH `gpgsig`, signing.ts), so a carrier checks whose it is without opening it.
//
// A **whole pack** (item 7) is a commit with no parent (`Kuraa-Sealed: whole`) holding the whole history: a chain's first,
// and the next once the packs since come to as much as it. The previous whole pack is kept on
// `refs/sealed-before/<space>/<device key>` until the next, that commit alone, as a pack log keeps its older snapshot
// (step 1); what nothing reaches then, git's collection clears.
//
// Until the steps after this are built (offering and taking refs, step 3; reading them, step 4), the chains are written
// beside the pack logs, which still carry the work: nothing reads a chain yet.
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hashing, randomBytes } from '../base/crypto.js';
import { readIfThere } from '../base/files.js';
import { writePrivate, type KeyPair } from '../base/keys.js';
import { serialQueue } from '../base/serial.js';
import type { Repository } from '../repository.js';
import { repositoryAt } from '../repositoryAt.js';
import { signCommitObject } from '../signing.js';
import { sealBlock, type EpochKey } from '../signer.js';

/** Each device's chain of a space: `<space>/<device key>`. */
export const SEALED_REFS = 'refs/sealed/';
/** Each chain's previous whole pack, kept until its next (item 7). */
export const SEALED_BEFORE = 'refs/sealed-before/';
/** The most a pack's part holds (item 3): a link that breaks loses no more than one (step 1: no push came near it). */
export const PART_MOST = 8 * 1024 * 1024;
/** What a part begins with: the epoch's name, the nonce and the tag. */
const HEAD_BYTES = 32 + 24 + 16;
/** The sealed repository's folder, in the workspace's git folder's `kuraa`. */
export const SEALED_REPOSITORY = 'sealed.git';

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
}

/** What a sealed commit's envelope says, sealed as its parts are. */
export interface RefEnvelope {
  v: 1;
  kind: 'pack' | 'whole';
  /** The space's branches as this pack leaves them. */
  refs: Record<string, string>;
  /** This device's shelves of components' data (the everyone-space's, 0757), as it leaves them. */
  data?: Record<string, string>;
  /** The commits its pack builds on, held by those that read it: none in a whole pack. */
  builds: string[];
  /** How many parts follow (`pack/0001` …), and the pack's bytes. */
  parts: number;
  bytes: number;
}

/** This device's chain of a space, as it last wrote it. */
interface Chain {
  /** Its last commit: what the ref is at. */
  commit: string;
  refs: Record<string, string>;
  data?: Record<string, string>;
  /** The bytes of the packs since its last whole pack. */
  since: number;
  /** Its last whole pack: its commit, and its pack's bytes. */
  whole: { commit: string; bytes: number };
}

type State = Record<string, Chain>;

/** Where a part or envelope is in its commit's tree, bound into its seal with whose chain it is of which space. */
export function placeOf(workspace: string, space: string, device: string, path: string): Buffer {
  return hashing('sha256').update(`kuraa-sealed-ref\0${workspace}\0${space}\0${device}\0${path}`).digest();
}

/** Bytes sealed by an epoch's key, as a sealed repository holds them: the epoch's name, the nonce, the tag, then the body. */
export function sealedBytes(epoch: { epoch: string; key: EpochKey }, place: Buffer, plain: Buffer): Buffer {
  const name = Buffer.from(epoch.epoch, 'hex');
  if (name.length !== 32) throw new Error('An epoch’s name is 32 bytes');
  const body = Buffer.from(plain);
  const { nonce, tag } = sealBlock(epoch.key, place, body);
  return Buffer.concat([name, nonce, tag, body]);
}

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
  private readonly writing = serialQueue();
  private state: State | null = null;

  constructor(private readonly ctx: SealedRefsContext) {}

  private get file(): string {
    return join(this.ctx.stateDir(), 'sealed-refs.json');
  }

  /** The sealed repository, made bare where it is not yet (item 1). */
  async sealed(): Promise<Repository> {
    if (this.repo) return this.repo;
    const dir = join(this.ctx.stateDir(), SEALED_REPOSITORY);
    await mkdir(dir, { recursive: true });
    const repo = repositoryAt(dir);
    await repo.init(undefined, { bare: true });
    this.repo = repo;
    return repo;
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
   * last commit left them: a pack of what is new since, or a whole pack where the chain has none, or the packs since
   * its last come to as much as it. Its commit, or null where nothing moved or the space's key is not ready here.
   */
  append(space: string, refs: Record<string, string>, data: Record<string, string> = {}): Promise<string | null> {
    return this.writing(async () => {
      const state = await this.load();
      const sealed = await this.sealed();
      const ref = this.refOf(space);
      const at = await sealed.resolve(ref);
      // Its own state and its ref agree, or the state is set aside: the next is whole (a device brought back from a
      // backup, or that lost its state).
      const before = state[space] && state[space].commit === at ? state[space] : undefined;
      if (before && same(before.refs, refs) && same(before.data, data)) return null;
      const epoch = await this.ctx.epoch(space);
      if (!epoch) return null;
      const git = this.ctx.git();
      const want = [...new Set([...Object.values(refs), ...Object.values(data)])];
      const whole = !before || before.since >= before.whole.bytes;
      const builds: string[] = [];
      if (!whole) for (const oid of new Set([...Object.values(before.refs), ...Object.values(before.data ?? {})])) if (await git.has(oid)) builds.push(oid);
      const tmp = join(this.ctx.stateDir(), `sealed-ref-${randomBytes(6).toString('hex')}.pack`);
      let pack: Buffer;
      try {
        await git.writePack(want, builds, tmp);
        pack = await readFile(tmp);
      } finally {
        await rm(tmp, { force: true });
      }
      const device = this.ctx.myKey();
      const workspace = this.ctx.workspace();
      const parts: { name: string; oid: string }[] = [];
      for (let i = 0, from = 0; from < pack.length || i === 0; i++, from += PART_MOST) {
        const name = String(i + 1).padStart(4, '0');
        const body = pack.subarray(from, from + PART_MOST);
        parts.push({ name, oid: await sealed.writeObject('blob', sealedBytes(epoch, placeOf(workspace, space, device, `pack/${name}`), body)) });
      }
      const envelope: RefEnvelope = { v: 1, kind: whole ? 'whole' : 'pack', refs, ...(Object.keys(data).length ? { data } : {}), builds, parts: parts.length, bytes: pack.length };
      const env = await sealed.writeObject('blob', sealedBytes(epoch, placeOf(workspace, space, device, 'envelope'), Buffer.from(JSON.stringify(envelope))));
      const packTree = await sealed.writeObject('tree', treeObject(parts));
      const tree = await sealed.writeObject('tree', treeObject([{ name: 'envelope', oid: env }, { name: 'pack', oid: packTree, tree: true }]));
      const parents = whole ? [] : [before.commit];
      const who = `${device} <sealed@kuraa> 0 +0000`;
      const raw = Buffer.from(`tree ${tree}\n${parents.map((p) => `parent ${p}\n`).join('')}author ${who}\ncommitter ${who}\n\nKuraa-Sealed: ${whole ? 'whole' : 'pack'}\n`);
      const commit = await sealed.writeRawCommit(signCommitObject(raw, await this.ctx.signingKeyNow()));
      // A whole pack replaces the chain (item 7): the one move that is not a fast-forward, its previous whole pack kept.
      if (whole && before) await sealed.setRef(`${SEALED_BEFORE}${space}/${device}`, before.whole.commit);
      if (!(await sealed.setRef(ref, commit, { expect: at ?? null, mayFail: true }))) throw new Error('this device’s sealed ref moved while it was written');
      state[space] = {
        commit, refs, ...(Object.keys(data).length ? { data } : {}),
        since: whole ? 0 : before.since + pack.length,
        whole: whole ? { commit, bytes: Math.max(pack.length, 1) } : before.whole,
      };
      await writePrivate(this.file, JSON.stringify(state));
      // Housekeeping as git's own where it is due: loose objects packed, what nothing reaches cleared in time (item 1).
      await sealed.tidy().catch((e: Error) => this.ctx.log(`peers: the sealed repository not tidied: ${e.message}`));
      return commit;
    });
  }

  close(): void {
    this.repo?.close();
    this.repo = null;
  }
}

/** A sealed part or envelope as stored: its epoch's name, nonce, tag and sealed body; null where too short (step 4 opens it). */
export function sealedHead(bytes: Buffer): { epoch: string; nonce: Buffer; tag: Buffer; body: Buffer } | null {
  if (bytes.length < HEAD_BYTES) return null;
  return { epoch: bytes.subarray(0, 32).toString('hex'), nonce: bytes.subarray(32, 56), tag: bytes.subarray(56, 72), body: bytes.subarray(72) };
}
