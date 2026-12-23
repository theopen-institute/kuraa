// The policy's checkpoints written (0903): on each of the owner's devices, when the records change and something waits
// to be placed, after a wait of a second or two at random (two devices of the owner's seldom write at once), the next
// checkpoint as the order reads it (checkpoints.ts, nextCheckpoint), unless one placing it came meanwhile. Nothing on a
// server, nothing on any other device; nothing while this device joins or copies. Where a checkpoint of the owner's says a state
// this device works out otherwise, it writes on from the last it agrees with, beside that one (1013). Each
// says the state the log makes up to its last place (log.ts, logState). What Settings and Health say of settling (how
// far the chain has come, since when something has waited, what is read otherwise) is read here too, on every device.
import type { Identity } from './identity.js';
import { checkpointId, nextCheckpoint, type CheckpointSaid } from './checkpoints.js';
import { checkpointMessage, sign } from './records.js';
import type { SigningKey } from '../signer.js';
import type { SettledRecords } from './policyOrder.js';

/** The wait before writing, at least and at most (ms): a second or two at random. */
export const WRITE_WAIT_MS: readonly [number, number] = [1000, 2500];

/** How far the policy's order has settled here (0903): what Settings › This workspace and Health say of it. */
export interface Settling {
  /** Of what the order places (operations, key revocations, changes of identities, and whose each signing key is: 0939), how much the chain places, of how much held. */
  settled: number;
  of: number;
  /** Since when (ms) something has waited to be placed; null: nothing waits. */
  unmovedSince: number | null;
  /** A checkpoint places a record not held here (its key): the chain waits for it. */
  waitingFor: string | null;
  /**
   * How many checkpoints of the owner's this device does not follow, as it works out another state than they say
   * from the same records (1013): this device and the owner's read the log differently, as two versions might.
   */
  disagrees?: number;
}

export interface CheckpointingContext {
  identity: Identity;
  /** This device's key, hex. */
  self: () => string;
  /** The key this device signs with for its person (node.ts, signingKey): a checkpoint names it and is signed by it (0940). */
  signing: () => Promise<SigningKey>;
  /** Whether this device may write now: not closing, joining or copying, and holding what the devices it came from hold (nodeMembership.ts). */
  mayWrite: () => boolean;
  /** A checkpoint written here: the devices connected told of it, as of any record made here (node.ts, membersChanged). */
  told: () => Promise<void>;
  log: (message: string) => void;
}

export class Checkpointing {
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  /** Since when something has waited to be placed, as read here. */
  private tailSince: number | null = null;
  /** The checkpoint last written here, and whether it was said that it does not count (written again no more). */
  private written: string | null = null;
  private notCountedSaid = false;

  constructor(private readonly ctx: CheckpointingContext) {}

  /** How far the order has settled here, read now (Settings › This workspace, Health). */
  async settling(): Promise<Settling> {
    return this.note(await this.ctx.identity.settled()).settling;
  }

  /** The records changed (taken or made here): after a short wait, the next checkpoint written where this is the owner's device. */
  changed(): void {
    if (this.closed || this.timer) return;
    const [least, most] = WRITE_WAIT_MS;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.writeNow().catch((e: Error) => this.ctx.log(`peers: the policy's checkpoint: ${e.message}`));
    }, least + Math.random() * (most - least));
    this.timer.unref?.();
  }

  /**
   * Read how far the order has settled, and write the next checkpoint where this device may. What was written, if
   * anything. One at a time: the timer's and placeAll's, each reading before it writes, would else write two
   * checkpoints after the same one, a fork of this device's own making.
   */
  writeNow(): Promise<CheckpointSaid | null> {
    const next = this.writing.then(() => this.writeNext());
    this.writing = next.catch(() => null);
    return next;
  }

  private writing: Promise<unknown> = Promise.resolve();

  private async writeNext(): Promise<CheckpointSaid | null> {
    if (this.closed) return null;
    const { read } = this.note(await this.ctx.identity.settled());
    // A checkpoint this device reads otherwise is no reason to write nothing: it writes from the last it agrees
    // with, beside it, and the devices that read as it does follow that (the review of 22 December, 3).
    if (!read.tail.length || read.waitingFor || !this.ctx.mayWrite()) return null;
    if (!(await this.ownersDevice(read))) return null;
    const next = nextCheckpoint(read);
    if (!next) return null;
    const id = checkpointId(next.previous, next.placed, next.state);
    // Written already, and not counted (the chain reads this device as no owner's where it would go): said once, not again.
    if (id === this.written) {
      if (!this.notCountedSaid) this.ctx.log(`peers: the policy's checkpoint ${id.slice(0, 8)}… written here does not count in the chain as read; not written again`);
      this.notCountedSaid = true;
      return null;
    }
    await this.write(next);
    // More than one checkpoint's worth waited: the next after another wait.
    if (this.note(await this.ctx.identity.settled()).read.tail.length) this.changed();
    return next;
  }

  /**
   * Everything held placed by this device, the owner's, now (1010): one who hands the workspace on writes the checkpoint
   * their handover is in, as no other may. Whether no handover waits any more: one does where a record placed before it is
   * not here yet, or this device may write none now.
   */
  async placeAll(): Promise<boolean> {
    for (;;) {
      const read = await this.ctx.identity.settled();
      if (!read.tail.length) return true;
      if (await this.writeNow()) continue;
      return (await this.ctx.identity.settled()).tail.every((r) => r.op?.t !== 'owner');
    }
  }

  /** A checkpoint said by this device: named and signed by the key it signs with (0940), and by the device as any record. */
  private async sign(said: CheckpointSaid): Promise<string> {
    const id = checkpointId(said.previous, said.placed, said.state);
    const key = await this.ctx.signing();
    const ws = await this.ctx.identity.workspace();
    await this.ctx.identity.decide('checkpoint', id, { placed: said.placed, state: said.state, ...(said.previous ? { previous: said.previous } : {}), signer: key.publicKey.toString('hex'), proof: sign(checkpointMessage(ws!.id, id), key, 'device') });
    return id;
  }

  private async write(said: CheckpointSaid): Promise<void> {
    const id = await this.sign(said);
    this.written = id;
    this.notCountedSaid = false;
    this.ctx.log(`peers: the policy's order settled here: ${said.placed.length} placed${said.previous ? '' : ' in its first checkpoint'}`);
    await this.ctx.told();
  }

  /**
   * Whether this is a device of the workspace's owner as the policy stands at the end of the chain (what the chain
   * places), which is who may write the next checkpoint (checkpoints.ts): so the old owner's device
   * places a handover, its last, and the new owner's write from the next. With no checkpoint yet, as the policy stands
   * over everything held (the first's own places).
   */
  private async ownersDevice(read: SettledRecords): Promise<boolean> {
    const id = this.ctx.identity;
    // The chain's own judge's word (readChain), so the device writing and the chain reading never disagree on whose turn it is.
    const owner = read.chain.length ? read.owner : (await id.policy()).owner;
    if (!owner) return false;
    const key = await id.signingKeyOf(this.ctx.self());
    return !!key && (await id.personOfKey(key)) === owner;
  }

  /** What was read, and what Settings and Health say of it. */
  private note(read: SettledRecords): { read: SettledRecords; settling: Settling } {
    if (read.tail.length) this.tailSince ??= Date.now();
    else this.tailSince = null;
    return { read, settling: { settled: read.keys.length, of: read.keys.length + read.tail.length, unmovedSince: this.tailSince, waitingFor: read.waitingFor ?? read.tailWaitsFor, ...(read.disagrees.length ? { disagrees: read.disagrees.length } : {}) } };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
