// The policy's checkpoints written (0903): on each of the owner's devices, when the records change and something waits
// to be placed, after a wait of a second or two at random (two devices of the owner's seldom write at once), the next
// checkpoint as the order reads it (checkpoints.ts, nextCheckpoint), unless one placing it came meanwhile. Nothing on a
// server, nothing on any other device; nothing while this device joins or copies, nor while the base's order is still
// here to carry into the first checkpoint (carries/checkpoint-from-base.ts). What Settings and Health say of settling
// (how far the chain has come, since when something has waited) is read here too, on every device.
import { isThere } from '../base/files.js';
import { join } from 'node:path';
import type { Identity } from './identity.js';
import { PLACED_KINDS, checkpointId, nextCheckpoint, type Checkpoint, type CheckpointSaid } from './checkpoints.js';
import { MOST_PLACED, checkpointMessage, recordKey, sign, type MemberRecord } from './records.js';
import type { SigningKey } from '../signer.js';
import type { SettledRecords } from './policyOrder.js';

/** The wait before writing, at least and at most (ms): a second or two at random. */
export const WRITE_WAIT_MS: readonly [number, number] = [1000, 2500];

/** How many checkpoints from before the owner's device says again at once (signAgain). */
export const SIGN_AGAIN_MOST = 30;

/** How far the policy's order has settled here (0903): what Settings › This workspace and Health say of it. */
export interface Settling {
  /** Of what the order places (operations, key revocations, secrets' marks, and whose each signing key is: 0939), how much the chain places, of how much held. */
  settled: number;
  of: number;
  /** Since when (ms) something has waited to be placed; null: nothing waits. */
  unmovedSince: number | null;
  /** A checkpoint places a record not held here (its key): the chain waits for it. */
  waitingFor: string | null;
  /** What it waits for is the handover this device followed, which no chain held here includes (0945): joining again by a link mends it. */
  lacksHandover?: boolean;
}

export interface CheckpointingContext {
  identity: Identity;
  /** The workspace's state folder (its git folder's kuraa/), where the base's order was written until its carry drops it. */
  stateDir: string;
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

  /** Read how far the order has settled, and write the next checkpoint where this device may. What was written, if anything. */
  async writeNow(): Promise<CheckpointSaid | null> {
    if (this.closed) return null;
    const { read } = this.note(await this.ctx.identity.settled());
    if (!read.tail.length || read.waitingFor || !this.ctx.mayWrite()) return null;
    // TRANSITION(0903, until 0.36): the base's order not carried into the first checkpoint yet (its carry): nothing written over it.
    if (isThere(join(this.ctx.stateDir, 'base-order.json'))) return null;
    if (!(await this.ownersDevice(read))) return null;
    const next = nextCheckpoint(read);
    if (!next) return null;
    const id = checkpointId(next.previous, next.placed);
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

  /**
   * The first checkpoint from the base's order (0903, step 3; carries/checkpoint-from-base.ts): what the base had settled,
   * placed in its order, so what was settled stays settled. On the owner's device, where no checkpoint is on record;
   * of the base's records, those held here, in as many checkpoints as it takes. `written`; `nothing`, surely, to write
   * (not the owner's device, a checkpoint on record already, nothing held to place); or `not now`, as it is closed, or
   * the policy names no owner yet (its records still to come), so whether this is their device cannot be told: the
   * base's order is to be kept for a later try (1000 A2).
   */
  async fromBase(order: { settled: number; records: readonly MemberRecord[] }): Promise<'written' | 'nothing' | 'not now'> {
    if (this.closed) return 'not now';
    const read = await this.ctx.identity.settled();
    if (read.chain.length || !order.records.length) return 'nothing';
    if (!(await this.ctx.identity.policy()).owner) return 'not now';
    if (!(await this.ownersDevice(read))) return 'nothing';
    const held = new Set((await this.ctx.identity.records()).map(recordKey));
    // At least through the genesis the policy is judged from (0915: a start from before, read as one): the first
    // checkpoint counts only where its own places say who owns the workspace.
    const pin = await this.ctx.identity.pin();
    const genesis = order.records.findIndex((r) => r.kind === 'policy' && r.subject === pin);
    const settled = Math.max(order.settled, genesis + 1);
    const keys = order.records.slice(0, settled).filter((r) => PLACED_KINDS.has(r.kind)).map(recordKey).filter((k) => held.has(k));
    if (!keys.length) return 'nothing';
    let previous: string | null = null;
    for (let at = 0; at < keys.length; at += MOST_PLACED) {
      const said: CheckpointSaid = { previous, placed: keys.slice(at, at + MOST_PLACED) };
      await this.write(said);
      previous = checkpointId(said.previous, said.placed);
    }
    this.ctx.log(`peers: the policy's order carried from the base into its first checkpoint: ${keys.length} placed as the base had them`);
    return 'written';
  }

  /**
   * TRANSITION(0940, until 0.37): the chain's checkpoints said again by the owner's device, each as it is, with the
   * signing key it names and is signed by, where none of the owner's keys that count has said it so yet: one from
   * before names no key, and was its device's by whatever key the device last said it signs with, so a later `signs`
   * (a stolen device's, revoked) took every checkpoint the device wrote out of the chain. How many were said again.
   */
  async signAgain(): Promise<number> {
    if (this.closed || !this.ctx.mayWrite()) return 0;
    // At most so many at once (0745: a device writes 60 checkpoints an hour at most); the rest the next time it starts.
    const unsigned = (await this.unsigned()).slice(0, SIGN_AGAIN_MOST);
    for (const c of unsigned) await this.sign({ previous: c.previous, placed: c.placed });
    if (unsigned.length) {
      this.ctx.log(`peers: ${unsigned.length} of the policy's checkpoints from before said again here, signed by this device's signing key`);
      await this.ctx.told();
    }
    return unsigned.length;
  }

  /** Of the chain's checkpoints, those no record on record here names a signing key for, where this is the owner's device (signAgain). */
  async unsigned(): Promise<Checkpoint[]> {
    const read = await this.ctx.identity.settled();
    if (!read.chain.length || !(await this.ownersDevice(read))) return [];
    const signed = new Set((await this.ctx.identity.records()).filter((r) => r.kind === 'checkpoint' && r.signer !== undefined).map((r) => r.subject));
    return read.chain.filter((c) => !signed.has(c.id));
  }

  /** A checkpoint said by this device: named and signed by the key it signs with (0940), and by the device as any record. */
  private async sign(said: CheckpointSaid): Promise<string> {
    const id = checkpointId(said.previous, said.placed);
    const key = await this.ctx.signing();
    const ws = await this.ctx.identity.workspace();
    await this.ctx.identity.decide('checkpoint', id, { placed: said.placed, ...(said.previous ? { previous: said.previous } : {}), signer: key.publicKey.toString('hex'), proof: sign(checkpointMessage(ws!.id, id), key, 'device') });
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
   * places, who is who first), which is who may write the next checkpoint (checkpoints.ts): so the old owner's device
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
    return { read, settling: { settled: read.placed.length + read.claims.length, of: read.placed.length + read.claims.length + read.tail.length, unmovedSince: this.tailSince, waitingFor: read.waitingFor ?? read.tailWaitsFor, ...(read.lacksHandover ? { lacksHandover: true } : {}) } };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
