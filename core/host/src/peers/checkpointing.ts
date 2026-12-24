// The policy's checkpoints written (0903, 1013): by one device at a time, the writer (checkpoints.ts), when the records
// change and something waits to be placed, after a wait of a second or two at random: the next checkpoint as the order
// reads it (nextCheckpoint). A device of the owner's that is not the writer writes only to become it, in a checkpoint
// that appoints its key: by itself where there is no writer to wait for (no checkpoint yet; a handover placed, whose
// new owner's it is; the writer's key no longer the owner's, revoked or left behind by a recovery) and the chain
// waits for no record, and where its person asks (takeOver: Settings, on a device of theirs, where the writer is away
// or its last checkpoint names a record that does not come). Nothing on a server, nothing on
// any other device; nothing while this device joins or copies. Each says the state the log makes up to its last
// place (log.ts, logState). What Settings and Health say of settling (how far the chain has come, since when
// something has waited, what is read otherwise, where the writer is) is read here too, on every device.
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
  /**
   * Since when (ms) something has waited to be placed; null: nothing waits. By the records' own dates (the earliest
   * of what waits, and not before the chain's last checkpoint was written), so it is the same after a restart: kept
   * in memory, the hour after which the owner's other device is offered to become the writer began again with the
   * host, and a phone seldom ran that long.
   */
  unmovedSince: number | null;
  /** A checkpoint places a record not held here (its key): the chain waits for it. */
  waitingFor: string | null;
  /**
   * This device works out another state than the chain's last checkpoint says, from the same records (1013): it and
   * the owner's read the log differently, as two versions might. It follows the chain all the same.
   */
  disagrees?: number;
  /**
   * Another branch of checkpoints held has as many writers and ends with another owner (1013: a dispute). Every
   * device reads the same one; the people settle it.
   */
  dispute?: boolean;
  /** The writer (1013): this device, another, or none yet; and whether this device, the owner's and not the writer, may become it. */
  writer: 'here' | 'elsewhere' | 'none';
  mayTake: boolean;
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
  /** The checkpoint last written here, and whether it was said that it does not count (written again no more). */
  private written: string | null = null;
  private notCountedSaid = false;
  /** Its person asked for this device to be the writer (takeOver): the next checkpoint appoints it, placing nothing if nothing waits. */
  private asked = 0;

  constructor(private readonly ctx: CheckpointingContext) {}

  /** How far the order has settled here, read now (Settings › This workspace, Health). */
  async settling(): Promise<Settling> {
    const { read, settling } = this.note(await this.ctx.identity.settled());
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    const here = !!key && read.writer === key && !read.open;
    return { ...settling, writer: here ? 'here' : read.writer ? 'elsewhere' : 'none', mayTake: !here && !!key && (await this.ownersDevice(read, key)) };
  }

  /**
   * This device made the writer, as its person asks (Settings): whether it is now. Only a device of the owner's can
   * be, and not one still joining or copying (`mayWrite`); one that is not is told so (http.ts).
   */
  async takeOver(): Promise<boolean> {
    this.asked++;
    try {
      await this.writeNow();
    } finally {
      this.asked--;
    }
    return (await this.settling()).writer === 'here';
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
    if (!this.ctx.mayWrite()) return null;
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    if (!key) return null;
    // The writer writes on. Another device of the owner's writes only to become it: asked to, or with no writer to wait
    // for. Where the chain waits for a record, only asked to: by itself it would write beside a checkpoint whose
    // records are on their way (a first one, on a device that has just joined).
    const writer = read.writer === key && !read.open;
    const asked = this.asked > 0;
    const takes = !writer && (asked || (!read.waitingFor && (await this.vacant(read)))) && (await this.ownersDevice(read, key));
    if (!takes && (!writer || read.waitingFor)) return null;
    if (!read.tail.length && !(takes && asked)) return null;
    const next = nextCheckpoint(read, takes ? key : undefined);
    if (!next) return null;
    const id = checkpointId(next.previous, next.placed, next.state, next.appoints);
    // Written already, and not counted (the chain reads another branch): said once, not again.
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
   * their handover is in. Whether no handover waits any more: one does where a record placed before it is
   * not here yet, or this device may write none now.
   */
  async placeAll(): Promise<boolean> {
    // Its person's own act: where another device of theirs is the writer, this one becomes it to place it.
    this.asked++;
    try {
      for (;;) {
        const read = await this.ctx.identity.settled();
        if (!read.tail.length) return true;
        if (await this.writeNow()) continue;
        return (await this.ctx.identity.settled()).tail.every((r) => r.op?.t !== 'owner');
      }
    } finally {
      this.asked--;
    }
  }

  /** A checkpoint said by this device: named and signed by the key it signs with (0940), and by the device as any record. */
  private async sign(said: CheckpointSaid): Promise<string> {
    const id = checkpointId(said.previous, said.placed, said.state, said.appoints);
    const key = await this.ctx.signing();
    const ws = await this.ctx.identity.workspace();
    await this.ctx.identity.decide('checkpoint', id, { placed: said.placed, state: said.state, ...(said.previous ? { previous: said.previous } : {}), ...(said.appoints ? { n: said.appoints.n } : {}), signer: key.publicKey.toString('hex'), proof: sign(checkpointMessage(ws!.id, id), key, 'device') });
    return id;
  }

  private async write(said: CheckpointSaid): Promise<void> {
    const id = await this.sign(said);
    this.written = id;
    this.notCountedSaid = false;
    this.ctx.log(`peers: the policy's order settled here: ${said.placed.length} placed${said.previous ? '' : ' in its first checkpoint'}${said.appoints ? `, this device its writer now (the ${said.appoints.n}${said.appoints.n === 1 ? 'st' : said.appoints.n === 2 ? 'nd' : said.appoints.n === 3 ? 'rd' : 'th'})` : ''}`);
    await this.ctx.told();
  }

  /**
   * Whether this is a device of the workspace's owner as the policy stands at the end of the chain (what the chain
   * places), which is who may be appointed the next writer (checkpoints.ts): so the old owner's device places a
   * handover, its last, and the new owner's goes on. With no checkpoint yet, as the policy stands over everything
   * held (the first's own places).
   */
  private async ownersDevice(read: SettledRecords, key: string): Promise<boolean> {
    const id = this.ctx.identity;
    const owner = read.chain.length ? read.owner : (await id.policy()).owner;
    return !!owner && (await id.personOf(key))?.key === owner;
  }

  /** Whether there is no writer to wait for: none yet, its term ended by a handover, or its key no longer the owner's (revoked, or left behind by a recovery). */
  private async vacant(read: SettledRecords): Promise<boolean> {
    if (!read.writer || read.open) return true;
    const owner = read.owner ?? (await this.ctx.identity.policy()).owner;
    // Whose the key is now: one revoked or left behind is no one's (personOfKey answers for those too).
    return (await this.ctx.identity.personOf(read.writer))?.key !== owner;
  }

  /** What was read, and what Settings and Health say of it. */
  private note(read: SettledRecords): { read: SettledRecords; settling: Omit<Settling, 'writer' | 'mayTake'> } {
    const since = read.tail.length ? Math.min(Date.now(), Math.max(read.chainAt ?? 0, Math.min(...read.tail.map((r) => r.at)))) : null;
    return { read, settling: { settled: read.keys.length, of: read.keys.length + read.tail.length, unmovedSince: since, waitingFor: read.waitingFor ?? read.tailWaitsFor, ...(read.disagrees.length ? { disagrees: read.disagrees.length } : {}), ...(read.dispute ? { dispute: true } : {}) } };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
