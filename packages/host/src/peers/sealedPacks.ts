// Sealed pack logs between readers (0073, step 3a): for each space its person reads, this device keeps a Hypercore of
// its own, sealed by the space's keys (spaceKeyring.ts), and appends a pack to it as the space's branches move here:
// an envelope (the branches, the commits it builds on, how many blocks follow) and the thin pack from the tips of the
// pack before (Repository.writePack), in blocks of 1 MiB. Readers' devices learn of each other's logs by the device's
// signed word binding a log to it, replicate them on the link, and take each pack in as a fetched pack is taken
// (quarantined, checked, kept), on refs of their own (SEALED_SPACES). Not yet brought into the space: plain git still
// syncs it (step 3b brings them in). Part of a workspace's node (node.ts), which it reaches through SealedPacksContext.
//
// Each block is sealed in Hypercore's place for it (its `encryption` provider), as 0073's spike had it: in the padding
// Hypercore leaves before each block, the epoch's name (32 bytes), a random nonce (24) and XChaCha20-Poly1305's tag
// (16); the log's key and the block's index its associated data, so a block opens only where it was written. A carrier
// (step 4) keeps the blocks as they are, padding and all, and opens none.
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import Corestore, { type Core, type Encryption } from 'corestore';
import { packLogText } from '@kuraa-writer/kernel/signed';
import { randomBytes } from '../crypto.js';
import { writePrivate, type KeyPair } from '../keys.js';
import type { Repository } from '../repository.js';
import { serialQueue } from '../serial.js';
import { SPACES } from '../spaces.js';
import type { Identity } from './identity.js';
import type { ControlMessage, PeerLink } from './link.js';
import { checkReached } from './objectCheck.js';
import type { SpaceKeyring } from './spaceKeyring.js';

/** Where the packs of another device's log are taken to: `<signing key>/<space>/heads/<branch>`. Hidden from every fetch. */
export const SEALED_SPACES = 'refs/kuraa/sealed-spaces/';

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
  current: { epoch: string; key: Buffer } | null = null;

  constructor(private readonly open: (epoch: string) => Promise<Buffer | null>) {}

  padding(): number {
    return EPOCH + NONCE() + TAG();
  }

  encrypt(index: number, block: Buffer, _fork: number, core: { key: Buffer | null }): void {
    if (!this.current) throw new Error('no epoch to seal under');
    const head = block.subarray(0, this.padding());
    const body = block.subarray(this.padding());
    Buffer.from(this.current.epoch, 'hex').copy(head, 0);
    const nonce = head.subarray(EPOCH, EPOCH + NONCE());
    sodium.randombytes_buf(nonce);
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt_detached(body, head.subarray(EPOCH + NONCE()), body, placeOf(core, index), null, nonce, this.current.key);
  }

  async decrypt(index: number, block: Buffer, core: { key: Buffer | null }): Promise<void> {
    const head = block.subarray(0, this.padding());
    const body = block.subarray(this.padding());
    const epoch = head.subarray(0, EPOCH).toString('hex');
    const key = await this.open(epoch);
    if (!key) throw new NoKey(`no key here for epoch ${epoch.slice(0, 8)}…`);
    // sodium-native throws where it does not open; a binding that answers false instead is taken as well.
    let ok: boolean | undefined;
    try {
      ok = sodium.crypto_aead_xchacha20poly1305_ietf_decrypt_detached(body, null, body, head.subarray(EPOCH + NONCE()), placeOf(core, index), head.subarray(EPOCH, EPOCH + NONCE()), key);
    } catch {
      ok = false;
    }
    if (ok === false) throw new Error(`block ${index} does not open under its epoch`);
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
  return { space, core, by, sig: crypto.sign(Buffer.from(packLogText(workspace, space, core, by)), signer.secretKey).toString('hex') };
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

/** A pack's envelope: its first block. The branches it carries, the commits it builds on, its data blocks and bytes. */
export interface Envelope {
  v: 1;
  kind: 'pack';
  refs: Record<string, string>;
  builds: string[];
  blocks: number;
  bytes: number;
}

export function readEnvelope(block: Buffer): Envelope | null {
  let e: Record<string, unknown>;
  try {
    e = JSON.parse(block.toString('utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (e.v !== 1 || e.kind !== 'pack' || !e.refs || typeof e.refs !== 'object' || !Array.isArray(e.builds)) return null;
  const refs = Object.entries(e.refs as Record<string, unknown>);
  if (refs.length > 10_000 || !refs.every(([b, o]) => typeof o === 'string' && OID.test(o) && !!b && b.length <= 1000 && !/(^|\/)\.\.?(\/|$)|\/\/|[\x00-\x20\x7f~^:?*[\\]/.test(b))) return null;
  if (e.builds.length > 10_000 || !e.builds.every((o) => typeof o === 'string' && OID.test(o))) return null;
  if (!Number.isSafeInteger(e.blocks) || !Number.isSafeInteger(e.bytes) || (e.bytes as number) < 0 || (e.bytes as number) > MOST_BYTES) return null;
  if ((e.blocks as number) !== Math.ceil((e.bytes as number) / BLOCK)) return null;
  return { v: 1, kind: 'pack', refs: Object.fromEntries(refs) as Record<string, string>, builds: e.builds as string[], blocks: e.blocks as number, bytes: e.bytes as number };
}

/** What the sealed packs reach of the node they are part of (node.ts builds it): each read as it is when asked. */
export interface SealedPacksContext {
  stateDir(): string;
  workspace(): string;
  git(): Repository;
  readonly identity: Identity;
  readonly keyring: SpaceKeyring;
  personOfDevice(device: string): string | null;
  links(): Iterable<PeerLink>;
  signingKeyNow(): Promise<KeyPair>;
  closing(): boolean;
  log(m: string): void;
  /** A pack taken in moved a device's refs of a space (`by`: the signing key its log is bound to): brought in (0073 step 3b). */
  taken(by: string, space: string): void;
}

type LogsMessage = Extract<ControlMessage, { type: 'pack-logs' }>;

/** What is kept of the logs, in pack-logs.json: this device's own (and the branches its last pack carried), and others' (how far taken). */
interface State {
  mine: Record<string, { binding: PackLogBinding; refs: Record<string, string> }>;
  theirs: Record<string, { binding: PackLogBinding; taken: number }>;
}

export class SealedPacks {
  private store: Corestore | null = null;
  private state: State | null = null;
  private readonly cores = new Map<string, Core>();
  private readonly carried = new WeakSet<PeerLink>();
  private readonly writing = serialQueue();
  private readonly reading = new Map<string, Promise<void>>();
  private readonly again = new Set<string>();
  private closed = false;

  constructor(private readonly ctx: SealedPacksContext) {}

  private get dir(): string {
    return join(this.ctx.stateDir(), 'pack-logs');
  }

  private get file(): string {
    return join(this.ctx.stateDir(), 'pack-logs.json');
  }

  private async load(): Promise<State> {
    if (this.state) return this.state;
    let state: State = { mine: {}, theirs: {} };
    try {
      const raw = JSON.parse(await readFile(this.file, 'utf8')) as Partial<State>;
      state = { mine: raw.mine ?? {}, theirs: raw.theirs ?? {} };
    } catch {
      // None yet.
    }
    return (this.state ??= state);
  }

  private save(): Promise<void> {
    return writePrivate(this.file, JSON.stringify(this.state));
  }

  private async open(): Promise<Corestore> {
    if (this.store) return this.store;
    await mkdir(this.dir, { recursive: true });
    const store = new Corestore(this.dir);
    await store.ready();
    if (this.store) {
      await store.close();
      return this.store;
    }
    this.store = store;
    for (const link of this.ctx.links()) this.carry(link);
    return store;
  }

  /** This device's own logs, opened: one session each, its sealing set before each append. */
  private readonly mineOpen = new Map<string, { core: Core; sealing: SpaceSealing }>();

  /** A log's core, opened (this device's by its name, another's by its key), sealed by the space's keys. */
  private async core(binding: PackLogBinding, mine: boolean): Promise<{ core: Core; sealing: SpaceSealing }> {
    const open = mine ? this.mineOpen.get(binding.space) : undefined;
    if (open) return open;
    const store = await this.open();
    const sealing = new SpaceSealing((epoch) => this.ctx.keyring.open(binding.space, epoch));
    const core = mine ? store.get({ name: `packs/${binding.space}`, encryption: sealing }) : store.get({ key: Buffer.from(binding.core, 'hex'), encryption: sealing });
    await core.ready();
    if (mine) this.mineOpen.set(binding.space, { core, sealing });
    return { core, sealing };
  }

  /** Who reads a space for sealing (its audience alone, as step 2's keys), and whose each signing key is. */
  private async readers(): Promise<{ reads(person: string | null | undefined, space: string): boolean; personOfKey: Map<string, string> }> {
    const [policy, sealing] = await Promise.all([this.ctx.identity.policy(), this.ctx.identity.sealing()]);
    return { reads: (person, space) => !!person && policy.audienceReaders(space).has(person), personOfKey: sealing.personOfKey };
  }

  /** Carry the logs over a link let in (Corestore's replication on the link members already have), once the store is open. */
  carry(link: PeerLink): void {
    if (!this.store || this.carried.has(link) || link.closed || !link.accepted) return;
    this.carried.add(link);
    try {
      this.store.replicate(link.conn);
    } catch (e) {
      this.ctx.log(`peers: pack logs not carried to ${link.key.slice(0, 8)}…: ${(e as Error).message}`);
    }
  }

  /**
   * The spaces' branches may have moved here: a pack appended to this device's log of each space its person reads,
   * where its branches are not where its last pack left them. Where the space's key is not ready here (prepare: no
   * epoch opens yet), not now.
   */
  spacesMoved(): Promise<void> {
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
      for (const [space, refs] of bySpace) {
        if (!r.reads(mine, space)) continue;
        try {
          await this.pack(space, refs, me);
        } catch (e) {
          this.ctx.log(`peers: a space's pack not sealed: ${(e as Error).message}`);
        }
      }
    });
  }

  private async pack(space: string, refs: Record<string, string>, me: KeyPair): Promise<void> {
    const state = await this.load();
    const before = state.mine[space];
    if (before && JSON.stringify(Object.entries(before.refs).sort()) === JSON.stringify(Object.entries(refs).sort())) return;
    const ready = await this.ctx.keyring.prepare(space);
    if (!ready) return;
    const git = this.ctx.git();
    const binding = before?.binding ?? { space, core: '', by: '', sig: '' };
    const { core, sealing } = await this.core(binding, true);
    if (!before) Object.assign(binding, bindLog(this.ctx.workspace(), space, core.key!.toString('hex'), me));
    // Built on what the last pack carried, of it what is still here (a branch taken away and its commits gone: not).
    const builds: string[] = [];
    for (const oid of new Set(Object.values(before?.refs ?? {}))) if (await git.has(oid)) builds.push(oid);
    const want = [...new Set(Object.values(refs))];
    const tmp = join(this.ctx.stateDir(), `pack-${randomBytes(6).toString('hex')}.pack`);
    let data: Buffer;
    try {
      await git.writePack(want, builds, tmp);
      data = await readFile(tmp);
    } finally {
      await rm(tmp, { force: true });
    }
    const blocks: Buffer[] = [];
    for (let at = 0; at < data.length; at += BLOCK) blocks.push(data.subarray(at, at + BLOCK));
    const envelope: Envelope = { v: 1, kind: 'pack', refs, builds, blocks: blocks.length, bytes: data.length };
    sealing.current = ready;
    await core.append([Buffer.from(JSON.stringify(envelope)), ...blocks]);
    state.mine[space] = { binding, refs };
    await this.save();
    if (!before) this.sayAll();
  }

  /** Say to a device let in the logs of each space its person reads (this device's and others' it knows). */
  async say(link: PeerLink): Promise<void> {
    if (!link.accepted || link.closed) return;
    const state = await this.load();
    const r = await this.readers();
    const person = this.ctx.personOfDevice(link.key);
    const logs = [...Object.values(state.mine), ...Object.values(state.theirs)].map((x) => x.binding).filter((b) => r.reads(person, b.space));
    if (logs.length) {
      await this.open();
      this.carry(link);
      link.send({ type: 'pack-logs', logs });
    }
  }

  sayAll(): void {
    for (const link of this.ctx.links()) void this.say(link).catch((e: Error) => this.ctx.log(`peers: could not say pack logs: ${e.message}`));
    // Logs said before this device could judge them, judged again now (take).
    for (const [core, { link, binding }] of this.unjudged) {
      this.unjudged.delete(core);
      if (!link.closed) void this.take(link, { type: 'pack-logs', logs: [binding] }).catch(() => undefined);
    }
  }

  /** Logs said that this device could not judge yet, by their key: judged again as the members change. */
  private readonly unjudged = new Map<string, { link: PeerLink; binding: PackLogBinding }>();

  /**
   * Logs a device said: each kept and followed where it is bound to a reader's signing key, of a space this device's
   * person and the sender's read; taken only from such a device, so passed on among readers alone.
   */
  async take(link: PeerLink, m: LogsMessage): Promise<void> {
    const r = await this.readers();
    const sender = this.ctx.personOfDevice(link.key);
    const me = (await this.ctx.signingKeyNow()).publicKey.toString('hex');
    const mine = r.personOfKey.get(me);
    const state = await this.load();
    let added = false;
    for (const v of m.logs.slice(0, 10_000)) {
      const b = readBinding(this.ctx.workspace(), v);
      if (!b || b.by === me || state.theirs[b.core] || Object.values(state.mine).some((x) => x.binding.core === b.core)) continue;
      if (!r.reads(sender, b.space) || !r.reads(mine, b.space) || !r.reads(r.personOfKey.get(b.by), b.space)) {
        // Not judged yet where this device does not know the space, or the log's device, yet (its policy operation, or
        // its person's statement, not come): kept aside, and judged again as the members change (sayAll).
        if (this.unjudged.size < 1000) this.unjudged.set(b.core, { link, binding: b });
        continue;
      }
      this.unjudged.delete(b.core);
      state.theirs[b.core] = { binding: b, taken: 0 };
      added = true;
    }
    if (!added) return;
    await this.save();
    await this.open();
    this.carry(link);
    this.retry();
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
      .catch((e: Error) => {
        if (!(e instanceof NoKey) && !this.closed) this.ctx.log(`peers: a sealed pack log not read: ${e.message}`);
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
    let core = this.cores.get(coreKey);
    if (!core) {
      core = (await this.core(entry.binding, false)).core;
      this.cores.set(coreKey, core);
      core.on('append', () => this.read(coreKey));
    }
    await core.update({ wait: true }).catch(() => false);
    const git = this.ctx.git();
    while (!this.closed && entry.taken < core.length) {
      const head = await core.get(entry.taken, { timeout: 30_000 });
      if (!head) return;
      const envelope = readEnvelope(head);
      if (!envelope) throw new Error(`block ${entry.taken} of a log is no pack's envelope`);
      if (entry.taken + 1 + envelope.blocks > core.length) return;
      // It waits until the commits it builds on have come, from its own log or another's.
      for (const oid of envelope.builds) if (!(await git.has(oid))) return;
      const parts: Buffer[] = [];
      for (let i = 1; i <= envelope.blocks; i++) {
        const b = await core.get(entry.taken + i, { timeout: 30_000 });
        if (!b) return;
        parts.push(b);
      }
      const data = Buffer.concat(parts);
      if (data.length !== envelope.bytes) throw new Error('a pack is not the size its envelope says');
      await this.takePack(entry.binding, envelope, data);
      entry.taken += 1 + envelope.blocks;
      await this.save();
    }
  }

  /** A pack taken in as a fetched one is (packs.ts, fetchPack): apart, checked, kept; then its branches set on the log's refs. */
  private async takePack(binding: PackLogBinding, envelope: Envelope, data: Buffer): Promise<void> {
    const git = this.ctx.git();
    const tips = [...new Set(Object.values(envelope.refs))];
    if (data.length) {
      const held = await git.quarantine();
      try {
        await held.repo.takePack((async function* () {
          yield data;
        })());
        const problem = await checkReached(held.repo, tips, envelope.builds);
        if (problem) throw new Error(`a sealed pack refused: ${problem}`);
        await held.keep();
      } finally {
        await held.drop();
      }
    } else {
      const problem = tips.length ? await checkReached(git, tips, envelope.builds) : null;
      if (problem) throw new Error(`a sealed pack refused: ${problem}`);
    }
    const prefix = `${SEALED_SPACES}${binding.by}/${binding.space}/heads/`;
    const now = await git.refs(prefix);
    const updates = Object.entries(envelope.refs).filter(([b, oid]) => !now.some((r) => r.name === prefix + b && r.oid === oid)).map(([b, oid]) => ({ name: prefix + b, oid: oid as string | null }));
    for (const r of now) if (!(r.name.slice(prefix.length) in envelope.refs)) updates.push({ name: r.name, oid: null });
    if (updates.length) {
      await git.setRefs(updates);
      this.ctx.taken(binding.by, binding.space);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    await Promise.allSettled([...this.reading.values()]);
    const store = this.store;
    this.store = null;
    await store?.close().catch(() => undefined);
  }
}
