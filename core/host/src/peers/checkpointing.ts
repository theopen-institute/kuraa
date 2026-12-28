// The policy's checkpoints written (0903, 1013): by one device at a time, the writer (checkpoints.ts), when the records
// change and something waits to be placed, after a wait of a second or two at random: the next checkpoint as the order
// reads it (nextCheckpoint). A device of the owner's that is not the writer writes only to become it, in a checkpoint
// that appoints its key, and only where there is no writer to wait for: no checkpoint yet; a handover placed, whose
// new owner's it is; the writer's key no longer the owner's, revoked or left behind by a recovery (the checkpoint that
// appoints places that cut). No one is made the writer over one whose term stands (the review of 24 December: a
// second writer, asked for while the first was away, put out what the first had settled meanwhile): a writer lost
// is signed out by its owner, and another device of theirs goes on where its person says so there (1021: by itself
// only where it is the one device of the owner's left, or made the pinned genesis). The writer itself may end its term
// (endTerm: the owner moves the writing off a device seldom open, or takes the workspace off it): another device of
// theirs goes on then, and the one that ended only where asked (takeTerm). Nothing on a server, nothing on
// any other device; nothing while this device joins or copies. Each says the state the log makes up to its last
// place (log.ts, logState). What Settings and Health say of settling (how far the chain has come, since when
// something has waited, what is read otherwise, where the writer is) is read here too, on every device.
import { handedAt, type Identity } from './identity.js';
import { checkpointId, nextCheckpoint, type CheckpointSaid } from './checkpoints.js';
import { checkpointMessage, sign } from './records.js';
import type { SigningKey } from '../signer.js';
import type { SettledRecords } from './policyOrder.js';
import { HeldBack } from '../selfWrites.js';

/** The wait before writing, at least and at most (ms): a second or two at random. */
export const WRITE_WAIT_MS: readonly [number, number] = [1000, 2500];
/** How long until a checkpoint held back (too many written in the hour) is tried again. */
const AGAIN_MS = 10 * 60_000;

/** How far the policy's order has settled here (0903): what Settings › This workspace and Health say of it. */
export interface Settling {
  /** Of what the order places (operations, key revocations, changes of identities, and whose each signing key is: 0939), how much the chain places, of how much held. */
  settled: number;
  of: number;
  /**
   * Since when (ms) something has waited to be placed; null: nothing waits. By the records' own dates (the earliest
   * of what waits, and not before the chain's last checkpoint was written), so it is the same after a restart: kept
   * in memory, it began again with the host, and a phone seldom ran an hour.
   */
  unmovedSince: number | null;
  /** A checkpoint places a record not held here (its key): the chain waits for it. */
  waitingFor: string | null;
  /** No checkpoint is read yet, in a workspace with changes waiting: its owner has not opened it with a Kuraa that writes them (1013). */
  notBegun?: boolean;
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
  /** The writer (1013): this device, another, or none yet; and whether this device is the owner's and not the writer (it goes on once the writer is signed out). */
  writer: 'here' | 'elsewhere' | 'none';
  /** Where it is another device: its name, as that device says it (How it is kept says which device confirms the changes). */
  writerName?: string;
  ownersOther: boolean;
  /** The writer is this device, and its owner has another device here that could be: the writing can be moved (passTo). */
  canMove?: boolean;
  /** Where it can be moved: the owner's other devices here that could be the writer, each by its signing key, as it names itself. */
  moveTo?: { key: string; name: string }[];
  /** This device ended its own term or passed the writing on, and none has gone on since (hub.ts: not removed while no device can hear so). */
  stoodDown?: boolean;
  /**
   * This device is the owner's, not the writer, and there is no writer to wait for (none yet, its term ended, its key
   * cut): it becomes the writer where its person says so (takeTerm), and by itself only where it is the one device of
   * the owner's in the workspace.
   */
  canTake?: boolean;
  /**
   * The writer is a key of the owner's that no device signs with any more (1044): its device signed in again, and the
   * key of before was never signed out, so nothing can write under it and nothing says its term over. The key, said
   * to the owner's own devices alone: signed out by their identity, the term is vacant and this device may take it.
   */
  writerGone?: string;
  /**
   * The log's last beginning (1020), where there is something to say of it (Identity.begunSaid): changes made on
   * this device were not kept. `missed`: this device cannot
   * follow a beginning it holds, and joins again by a link.
   */
  /**
   * On the writer: a device of the owner's since put out began the log again beside this one, and so many changes were
   * settled under it (1048: Identity.begunBeside); the owner tidies the record here to bring its devices over, undoing those.
   */
  besideBegun?: number;
  begun?: { at: number; mine: number };
  /** People this device knew out of the workspace, in again since the log began again (1047: Identity.begunSaid). */
  back?: string[];
  /** The other lines of the workspace this device knows of (1050: Identity.linesBeside): whose it is there, whether handed on there, or the log gone on from here still written. */
  copies?: { owner: string | null; handed?: true; before?: true }[];
  missed?: true;
  /** The owner's device began the log again from a state this device works out otherwise, and this device does not follow (1020). */
  differs?: true;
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
  /** How many operations the log holds when this device, its writer, tidies it (1020); TIDIED_AT where not said (a test says fewer). */
  tidiedAt?: number;
}

export class Checkpointing {
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  /** The checkpoint last written here, and whether it was said that it does not count (written again no more). */
  private written: string | null = null;
  private notCountedSaid = false;
  constructor(private readonly ctx: CheckpointingContext) {}

  /** How far the order has settled here, read now (Settings › This workspace, Health). */
  async settling(): Promise<Settling> {
    const { read, settling } = this.note(await this.ctx.identity.settled());
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    const here = !!key && read.writer === key && !read.open;
    const ownersOther = !here && !!key && (await this.ownersDevice(read, key));
    const moveTo = here ? await this.others(read, key!) : [];
    const canMove = moveTo.length > 0;
    const elsewhere = !here && !!read.writer && !read.open;
    const writerName = elsewhere ? (await this.ctx.identity.namesSigningWith(read.writer!))[0] : undefined;
    const canTake = ownersOther && (!!read.writer || !read.waitingFor) && (await this.vacant(read));
    // The writer's key is the owner's still, and no device signs with it (1044): each that did says another key since,
    // signed in again without the one before signed out. Said only to the owner's own device, which may sign it out.
    const writerGone = ownersOther && elsewhere && !canTake && !(await this.ctx.identity.devicesSigningWith(read.writer!)).length ? read.writer! : null;
    return { ...settling, writer: here ? 'here' : elsewhere ? 'elsewhere' : 'none', ...(writerName ? { writerName } : {}), ownersOther, ...(canMove ? { canMove, moveTo } : {}), ...(ownersOther && (await this.stoodDown(read, key!)) ? { stoodDown: true } : {}), ...(canTake ? { canTake: true } : {}), ...(writerGone ? { writerGone } : {}), ...(await this.ctx.identity.begunSaid()), ...(here ? await this.besideBegun() : {}), ...(await this.copies()) };
  }

  /** The records changed (taken or made here): after a short wait, the next checkpoint written where this is the owner's device. */
  changed(wait?: number): void {
    if (this.closed || this.timer) return;
    const [least, most] = WRITE_WAIT_MS;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.writeNow().catch((e: Error) => {
        this.ctx.log(`peers: the policy's checkpoint: ${e.message}`);
        // Too many written in the hour (selfWrites.ts): tried again after a while, not left until the next change.
        if (e instanceof HeldBack) this.changed(AGAIN_MS);
      });
    }, wait ?? least + Math.random() * (most - least));
    this.timer.unref?.();
  }

  /**
   * Read how far the order has settled, and write the next checkpoint where this device may. What was written, if
   * anything. One at a time: the timer's and placeAll's, each reading before it writes, would else write two
   * checkpoints after the same one, a fork of this device's own making.
   */
  writeNow(asked = false): Promise<CheckpointSaid | null> {
    const next = this.writing.then(() => this.writeNext(asked));
    this.writing = next.catch(() => null);
    return next;
  }

  private writing: Promise<unknown> = Promise.resolve();

  /**
   * The writer ends its own term (1013, the review of 24 December: the writer was whichever of the owner's devices
   * opened first, a phone perhaps, and could not be moved): everything that waits placed, then a checkpoint that
   * places nothing. Another device of the owner's goes on once its person says so there (takeTerm). Whether it was said.
   */
  endTerm(): Promise<boolean> {
    const next = this.writing.then(async () => {
      if (this.closed || !this.ctx.mayWrite()) return false;
      await this.writeNext(false);
      const read = await this.ctx.identity.settled();
      const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
      const last = read.chain[read.chain.length - 1];
      if (!key || !last || read.writer !== key || read.open || read.waitingFor) return false;
      await this.write({ previous: last.id, placed: [], state: read.stateAfter([]) });
      return true;
    });
    this.writing = next.catch(() => null);
    return next;
  }

  /**
   * The writer passes the writing on to another device of its owner's, `to` (its signing key): everything that waits
   * placed, then a checkpoint that names it the next writer (checkpoints.ts). That device goes on from exactly there
   * once it holds the checkpoint; no term is open between, and no other device can take it up meanwhile. Whether it
   * was said: not where this device is not the writer, something it must place first is not here, or `to` is not a
   * device of the owner's in the workspace.
   */
  passTo(to: string): Promise<boolean> {
    const next = this.writing.then(async () => {
      if (this.closed || !this.ctx.mayWrite()) return false;
      await this.writeNext(false);
      const read = await this.ctx.identity.settled();
      const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
      const last = read.chain[read.chain.length - 1];
      if (!key || !last || read.writer !== key || read.open || read.waitingFor || read.settles) return false;
      if (!(await this.others(read, key)).some((o) => o.key === to)) return false;
      await this.write({ previous: last.id, placed: [], state: read.stateAfter([]), passes: to });
      return (await this.ctx.identity.settled()).writer === to;
    });
    this.writing = next.catch(() => null);
    return next;
  }

  /**
   * The writing moved off this device, the writer: passed on to the device its owner chose (`to`), or to the one
   * other device of theirs here; with several and none chosen (the workspace taken off this device), its term ended,
   * and the owner chooses one of them there (takeTerm). Whether it was said.
   */
  async moveOff(to?: string): Promise<boolean> {
    if (to) return this.passTo(to);
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    const others = key ? await this.others(await this.ctx.identity.settled(), key) : [];
    // Passed where it can be; else its term ended, as with several: never left the writer of a workspace it has not.
    return (others.length === 1 && (await this.passTo(others[0]!.key))) || this.endTerm();
  }

  /**
   * The log begun again by hand (1020), as the workspace's owner asks on this device, the writer: all it holds placed
   * first, then begun again from the state as it stands (Identity.beginInPlace), which refuses where something is
   * still not placed. The new genesis.
   */
  beginAgain(): Promise<string> {
    const next = this.writing.then(async () => {
      if (this.closed || !this.ctx.mayWrite()) throw new Error('This device could not do that now. Try again once it has finished syncing.');
      const pin = await this.ctx.identity.pin();
      await this.writeNext(true);
      // Begun again already by that (the log had grown): not a second time.
      const now = await this.ctx.identity.pin();
      if (now && now !== pin) return now;
      const genesis = await this.ctx.identity.beginInPlace(await this.ctx.signing());
      await this.ctx.told();
      return genesis;
    });
    this.writing = next.catch(() => null);
    return next;
  }

  private async copies(): Promise<{ copies?: { owner: string | null; handed?: true; before?: true }[] }> {
    const lines = (await this.ctx.identity.linesBeside()).map(({ genesis: _genesis, ...line }) => line);
    return lines.length ? { copies: lines } : {};
  }

  private async besideBegun(): Promise<{ besideBegun?: number }> {
    const beside = await this.ctx.identity.begunBeside();
    return beside?.settled ? { besideBegun: beside.settled } : {};
  }

  /** This device made the writer, as its person says (Confirm changes on this device), where there is none to wait for. Whether it is the writer now. */
  async takeTerm(): Promise<boolean> {
    await this.writeNow(true);
    return (await this.settling()).writer === 'here';
  }

  private async writeNext(asked: boolean): Promise<CheckpointSaid | null> {
    if (this.closed) return null;
    const { read } = this.note(await this.ctx.identity.settled());
    if (!this.ctx.mayWrite()) return null;
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    if (!key) return null;
    // Tidied (1020): the writer, with nothing left to place and nothing waited for, begins the log again by itself once
    // it has grown, or once where it is a log from before protocol 34 (Identity.fromBefore); every device goes on under
    // the new genesis as it reads it, and nothing changes for anyone.
    // With nothing left that may be placed: what waits for a record no one holds (a maker with no claim held, a parent
    // never sent) may never be, and would stop every tidying (the full audit, 3). A log from before only once every
    // device in has been met since (Identity.metAll): what one still on the version before made is placed first.
    if (read.writer === key && !read.open && !read.waitingFor && !read.dispute && !read.settles && ((await this.ctx.identity.grown(this.ctx.tidiedAt)) || ((await this.ctx.identity.fromBefore()) && (await this.ctx.identity.metAll())))) {
      await this.ctx.identity.beginInPlace(await this.ctx.signing());
      await this.ctx.told();
      return null;
    }
    // TRANSITION(1052, until 0.41): a handover made as an operation and placed (1050; since 1052 a handover is its
    // beginning, made at once: identity.ts, handOver). The log is begun again from it, the new owner's. By the writer
    // that placed it, in the step it is placed in (below); here where that was cut short, and on a device of whoever
    // took the workspace, asked or their one device, where the giver's never began it. No one is made the writer
    // after a handover.
    if (handedAt(read)) {
      if (read.waitingFor || read.dispute) return null;
      if (read.writer !== key && !((await this.ownersDevice(read, key)) && !(await this.ctx.identity.handedByLink(read)) && (asked || !(await this.another(read, key))))) return null;
      await this.ctx.identity.beginInPlace(await this.ctx.signing(), true);
      await this.ctx.told();
      return null;
    }
    // A beginning beside this one, made by a key of the owner's since put out and not followed here (1048): the
    // devices that went on under it stay there, two workspaces for good. With nothing settled under it that this
    // device holds, the writer begins the log again by itself, and they cross to that; else it is the owner's to
    // say (settling, `besideBegun`: Tidy the record of changes), as what was settled there is undone by it.
    if (read.writer === key && !read.open && !read.waitingFor && !read.dispute && !read.settles) {
      const beside = await this.ctx.identity.begunBeside();
      if (beside && !beside.settled) {
        this.ctx.log(`peers: a device of the owner's since signed out began the log again (${beside.genesis.slice(0, 8)}…), with nothing settled under it held here: begun again here, for the devices under that one to cross to`);
        await this.ctx.identity.beginInPlace(await this.ctx.signing());
        await this.ctx.told();
        return null;
      }
    }
    // Made the writer while behind (it signed the lost writer out before it had heard all that one settled): where
    // the chain of before is held longer now, this device goes on from its end, appointed there, and what it placed
    // meanwhile is placed after. Else the longer branch, with one appointment fewer, was not read, and what its
    // writer had settled (people let in, a handover) fell after its key's removal and counted for nothing (the audit
    // of 24 December).
    if (read.writer === key && read.appointed > 1 && !read.open) {
      const before = await this.ctx.identity.settledWithout(key, read.appointed);
      const mine = new Set(read.chain.map((c) => c.id));
      if (before.appointed === read.appointed - 1 && !before.waitingFor && before.chain.length + 1 > read.chain.length && before.chain.some((c) => !mine.has(c.id))) {
        const on = nextCheckpoint(before, key);
        if (on && checkpointId(on.previous, on.placed, on.state, on.appoints) !== this.written) {
          await this.write(on);
          return on;
        }
      }
    }
    // The writer writes on. Another device of the owner's becomes it only where its person says so (`asked`: Confirm
    // changes on this device, or a handover made here), with no writer to wait for; by itself only where it is the
    // one device of the owner's in the workspace, so that an owner with one device never chooses. Which of several
    // So too the device that made the genesis, with no chain under it yet: the one that founded the workspace, or
    // began its log again as its writer (1020), goes on. Which of several
    // confirms the changes is the owner's to say (the owner, 24 December): two that each took it up by themselves,
    // apart, began two chains, and every rule for who goes first found another case. With none read yet and a record
    // waited for, not: its first checkpoint's records are on their way (a device that has just joined). With one
    // whose key is cut, also past a checkpoint of its that waits for a record that never comes.
    const writer = read.writer === key && !read.open;
    const takes = !writer && (!!read.writer || !read.waitingFor) && (await this.vacant(read)) && (await this.ownersDevice(read, key)) && (asked || (!read.chain.length && (await this.ctx.identity.begunBy()) === key) || !(await this.another(read, key)));
    if (!takes && (!writer || read.waitingFor)) return null;
    // A sign-out is no entry (1052), so the device that takes over from a writer signed out may have nothing to
    // place, and writes all the same.
    if (!read.tail.length && !read.notes.length && !(takes && (asked || !!read.writer))) return null;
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
    // TRANSITION(1052, until 0.41): a handover made as an operation, placed by it (1050): the log begun again from it
    // at once, the new owner's, so that no device is left under a chain no one writes.
    if (handedAt(await this.ctx.identity.settled())) {
      await this.ctx.identity.beginInPlace(await this.ctx.signing(), true);
      await this.ctx.told();
      return next;
    }
    // What came while it was written: the next after another wait. Or the log to tidy, with all of it placed now.
    if ((await this.ctx.identity.settled()).settles || (await this.ctx.identity.grown(this.ctx.tidiedAt)) || ((await this.ctx.identity.fromBefore()) && (await this.ctx.identity.metAll()))) this.changed();
    return next;
  }

  /**
   * Everything held that may be placed, placed by this device now, where it is the writer: before it hands the
   * workspace on, as the handover's beginning carries the state on (members.ts). Whether nothing waits any more:
   * something does where a record placed before it is not here yet, or this device may write none now (another of its
   * person's is the writer).
   */
  async placeAll(): Promise<boolean> {
    for (;;) {
      if (!(await this.ctx.identity.settled()).settles) return true;
      if (!(await this.writeNow())) return !(await this.ctx.identity.settled()).settles;
    }
  }

  /**
   * Whether this device may place what is made here now: it is the writer, or would be made it at its next
   * checkpoint (none yet, or the writer's term over, and this a device of the owner's). Asked before a handover is
   * made (members.ts, makeOwner): one made elsewhere waits for the writer, and with the writer gone and its giver
   * out since, no device of the new owner's could ever be appointed (the audit of 24 December).
   */
  async mayPlace(): Promise<boolean> {
    const read = await this.ctx.identity.settled();
    const key = await this.ctx.identity.signingKeyOf(this.ctx.self());
    if (!key || !this.ctx.mayWrite() || read.waitingFor) return false;
    if (read.writer === key && !read.open) return true;
    return (await this.vacant(read)) && (await this.ownersDevice(read, key));
  }

  /**
   * This device made the writer where it may place (mayPlace), before a handover is made here: after it the owner is
   * another, and a device that had written no checkpoint yet could write none to place it (the first is the owner's).
   */
  async placesHere(): Promise<boolean> {
    return (await this.mayPlace()) && (await this.takeTerm());
  }

  /** A checkpoint said by this device: named and signed by the key it signs with (0940), and by the device as any record. */
  private async sign(said: CheckpointSaid): Promise<string> {
    const id = checkpointId(said.previous, said.placed, said.state, said.appoints, said.passes);
    const key = await this.ctx.signing();
    const ws = await this.ctx.identity.workspace();
    await this.ctx.identity.decide('checkpoint', id, { placed: said.placed, state: said.state, ...(said.previous ? { previous: said.previous } : {}), ...(said.appoints ? { n: said.appoints.n } : {}), ...(said.passes ? { writer: said.passes } : {}), signer: key.publicKey.toString('hex'), proof: sign(checkpointMessage(ws!.id, id), key, 'device') });
    return id;
  }

  private async write(said: CheckpointSaid): Promise<void> {
    const id = await this.sign(said);
    this.written = id;
    this.notCountedSaid = false;
    if (said.passes) this.ctx.log(`peers: this device has passed the writing of the policy’s order on to ${said.passes.slice(0, 8)}`);
    else if (!said.placed.length && !said.appoints) this.ctx.log('peers: this device has ended its term as the writer of the policy’s order: another of its owner’s goes on');
    else this.ctx.log(`peers: the policy's order settled here: ${said.placed.length} placed${said.previous ? '' : ' in its first checkpoint'}${said.appoints ? `, this device its writer now (the ${said.appoints.n}${said.appoints.n === 1 ? 'st' : said.appoints.n === 2 ? 'nd' : said.appoints.n === 3 ? 'rd' : 'th'})` : ''}`);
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

  /** Whether the owner has another device in the workspace than this one, by its signing key: one that could be the writer. */
  private async another(read: SettledRecords, key: string): Promise<boolean> {
    return (await this.others(read, key)).length > 0;
  }

  /** The owner's other devices in the workspace than this one, each by its signing key and as it names itself: those that could be the writer. */
  private async others(read: SettledRecords, key: string): Promise<{ key: string; name: string }[]> {
    const id = this.ctx.identity;
    const owner = read.chain.length ? read.owner : (await id.policy()).owner;
    if (!owner) return [];
    // By a key that is the owner's now, as `vacant` asks of the writer's: one revoked, left behind or dropped, placed or not yet, is no device to choose.
    const [{ keys }, { in: inside, out }, cut] = [await id.keysOf(owner), await id.devices(), (await id.policy()).out.keys];
    const found: { key: string; name: string }[] = [];
    for (const k of keys) {
      if (k.key === key || !k.stated || cut.has(k.key) || !k.devices.some((d) => inside.has(d.key) && !out.has(d.key))) continue;
      if ((await id.personOf(k.key))?.key === owner) found.push({ key: k.key, name: (await id.namesSigningWith(k.key))[0] ?? '' });
    }
    return found.sort((a, b) => (a.key < b.key ? -1 : 1));
  }

  /**
   * Whether this device ended its own term and leaves the writing to another: only while the owner has another device
   * in. With that one signed out since, it goes on by itself; it settled nothing until asked (the audit of 24 December).
   * So too where it passed the writing on (1053) and the device it named has written nothing since: that word too may
   * have been heard by none (the reviews of 27 December: the workspace taken off this device then, the other waited
   * for a writer that no longer had it).
   */
  private async stoodDown(read: SettledRecords, key: string): Promise<boolean> {
    const last = read.chain[read.chain.length - 1];
    if (last?.passes !== undefined && last.passes === read.writer && last.signers.includes(key)) return true;
    return read.ended && read.writer === key && (await this.another(read, key));
  }

  /**
   * Whether there is no writer to wait for: none yet, its term ended (a handover; its own key's drop, placed by
   * itself), or its key no longer the owner's by their identity's word (revoked, or left behind by a recovery). Not
   * where its key is dropped and the drop not placed by it: no checkpoint appoints over it for that (checkpoints.ts;
   * the second full audit), and one written would count for nothing.
   */
  private async vacant(read: SettledRecords): Promise<boolean> {
    if (!read.writer || read.open) return true;
    const owner = read.owner ?? (await this.ctx.identity.policy()).owner;
    // Whose the key is now: one revoked or left behind is no one's (personOfKey answers for those too).
    return (await this.ctx.identity.personOf(read.writer))?.key !== owner;
  }

  /** What was read, and what Settings and Health say of it. */
  private note(read: SettledRecords): { read: SettledRecords; settling: Omit<Settling, 'writer' | 'ownersOther'> } {
    // Of what may be placed alone: what names a record no one holds never can be, and would be said for good.
    const may = read.waitingFor ? read.tail : read.tail.slice(0, read.settles);
    const since = may.length ? Math.min(Date.now(), Math.max(read.chainAt ?? 0, Math.min(...may.map((r) => r.at)))) : null;
    return { read, settling: { settled: read.keys.length, of: read.keys.length + read.tail.length, unmovedSince: since, waitingFor: read.waitingFor ?? read.tailWaitsFor, ...(since !== null && !read.chain.length ? { notBegun: true } : {}), ...(read.disagrees.length ? { disagrees: read.disagrees.length } : {}), ...(read.dispute ? { dispute: true } : {}) } };
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
