// The workspace's base as the host keeps it (0504, step 3): opened where the workspace names one, made by its owner's
// device where it names none (a workspace from before, moving; or a new one); carried over every link let in; its
// order read as it changes, written down for every process here (Identity's policy is worked out over it), and who is
// in brought to what it says. The base orders and gossip delivers: every record of the base's kinds held here that
// the base lacks is appended, by whichever device here writes, so a device not yet writing reaches it through one.
// One program at a time opens a base (RocksDB's lock): the host's node, never the command line.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hashing, randomBytes } from '../base/crypto.js';
import { serialQueue } from '../base/serial.js';
import type { Identity } from './identity.js';
import type { PeerLink } from './link.js';
import { PolicyBase, baseDir, type BaseEntry } from './policyBase.js';
import { membersOf, movingOrder, recordsIn } from './policyOrder.js';
import { recordKey, type MemberRecord } from './records.js';
import { latestBy } from './recordIndex.js';
import type { BaseOrder } from './recordStore.js';
import { recordsKey } from './who.js';
import type { KeyPair } from '../base/keys.js';

/** How long closing waits for the base before going on (ms). */
const CLOSE_MS = 5000;
/**
 * How many times in an hour (BEGUN_WITHIN_MS) this device begins settling again by itself, at most (0733): more is
 * something wrong (0731's loop began one every few seconds, for hours), so it holds off and says so; the owner may still
 * begin again from Settings.
 */
export const BEGUN_BY_ITSELF_MOST = 3;
export const BEGUN_WITHIN_MS = 60 * 60_000;

/** A base's store: its own folder beside the records, named by its key's hash (every device names it alike). */
const storeFor = (stateDir: string, encryptionKey: string) => join(baseDir(stateDir), hashing('sha256').update(encryptionKey).digest('hex').slice(0, 16));

/** How far settling has come here (0504): what Settings › This workspace says of it. */
export interface Settling {
  /** Of the base's records, how many are settled, of how many. */
  settled: number;
  of: number;
  /** Since when (ms) settling has not moved, some not settled; null: all settled. */
  unmovedSince: number | null;
  /** Stopped for good: most of those it counts on are out (the owner's device begins again by itself). */
  stopped: boolean;
  /**
   * Stopped for good, and not begun again by itself: having begun again too often lately (0733: `often`), the owner's
   * to do; or as the base's own records do not count this device in, so a new base, carrying them, would stop as this
   * one did (0735: `uncounted`).
   */
  heldBack?: 'often' | 'uncounted';
}

export interface BaseKeeperContext {
  identity: Identity;
  stateDir: string;
  /** This device's key, hex. */
  self: () => string;
  /** The signing key this device signs with now: what binds it to its log in the base (0713). */
  signingKeyNow: () => Promise<KeyPair>;
  /** Who is in may have changed (Gossip.changed): `before`, the devices in before; `taken`, the records new here. */
  changed: (before: Set<string>, taken: MemberRecord[]) => Promise<void>;
  /** The links let in, now. */
  links: () => Iterable<PeerLink>;
  log: (message: string) => void;
}

const UNCOUNTED = 'The workspace’s policy, as its base’s records have it, does not count this device in, so a new base would stop too';

export class BaseKeeper {
  private base: PolicyBase | null = null;
  private readonly run = serialQueue();
  /** The links the open base is carried over: forgotten as it closes, so the next one is carried over them too. */
  private carried = new WeakSet<PeerLink>();
  /** Appended here and not yet seen in the order: not appended again meanwhile. */
  private readonly appended = new Set<string>();
  /** The records of the order last read (recordsKey). */
  private read_: string | null = null;
  /** Whether the open base had this device settle when last read; null: not read since it opened. */
  private indexer: boolean | null = null;
  private closed = false;

  constructor(private readonly ctx: BaseKeeperContext) {}

  /** The base, if open. */
  get open(): PolicyBase | null {
    return this.base;
  }

  /**
   * Open the base the workspace names, or make it on its owner's device where it names none (not where `make` is false:
   * a copy that may not hold the workspace's `base` record yet, nodeMembership.ts's mayMakeBase); then append what it lacks.
   * Called as the node starts, and whenever records are taken or made here.
   */
  ensure(make = true): Promise<void> {
    return this.run(async () => {
      if (this.closed) return;
      // One the workspace no longer names (started afresh; begun again, step 4): closed, and the one it names opened.
      if (this.base) {
        const named = await this.ctx.identity.baseRecord();
        if (named && named.subject !== this.base.key) await this.closeNow(true);
        else if (!named && !(await this.ctx.identity.baseOrder())) await this.closeNow(false);
      }
      if (!this.base) await this.openNow(make);
      if (this.base) await this.relay();
    });
  }

  /** Carry the base over a link let in (its channels beside the link's own). */
  carry(link: PeerLink): void {
    if (!this.base || this.carried.has(link) || link.closed) return;
    this.carried.add(link);
    try {
      this.base.replicate(link.conn);
    } catch (e) {
      this.ctx.log(`peers: the workspace's base not carried to ${link.key.slice(0, 8)}…: ${(e as Error).message}`);
    }
  }

  /**
   * Close the base, not waiting for work under way (an append, a read, which closing it ends), nor long for the base
   * itself: whatever it holds up, the node goes on closing (its links, its share of the DHT node). A base being opened
   * (ensure: not waited for as the node starts) is waited for, and closed once open: else its store went on being made
   * after the node closed, in a folder that may be going (a server's copy removed, its database made again in it).
   */
  async close(): Promise<void> {
    this.closed = true;
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>((resolve) => (timer = setTimeout(() => {
      this.ctx.log('peers: the workspace\'s base took long to close; going on');
      resolve();
    }, CLOSE_MS)));
    try {
      await Promise.race([this.closeNow(false).then(() => this.run(() => this.closeNow(false))), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Close the base; `away`: and take its store away (the workspace names another, or none). */
  private async closeNow(away: boolean): Promise<void> {
    const base = this.base;
    if (!base) return;
    this.base = null;
    this.ctx.identity.baseWriter = null;
    this.read_ = null;
    this.indexer = null;
    this.state = { settled: 0, of: 0, unmovedSince: null, stopped: false };
    this.appended.clear();
    this.carried = new WeakSet();
    await base.close();
    if (away && this.dir) await rm(this.dir, { recursive: true, force: true });
    this.dir = null;
  }

  /** Where the open base is kept: a folder of its own for each base (step 4 begins one beside another). */
  private dir: string | null = null;

  private async openNow(make: boolean): Promise<void> {
    const id = this.ctx.identity;
    const ws = await id.workspace();
    if (!ws) return;
    const members = this.membersFor(ws.id);
    const log = (m: string) => this.ctx.log(`peers: ${m}`);
    const named = await id.baseRecord();
    // Closed meanwhile: no store made.
    if (this.closed) return;
    if (named) {
      this.dir = storeFor(this.ctx.stateDir, named.encryptionKey!);
      this.base = await PolicyBase.open(this.dir, { bootstrap: named.subject, encryptionKey: named.encryptionKey!, members, log });
    } else {
      // None named: made by the owner's device, under a start (0504; one never started, 0712, settles nothing).
      if (!make || !(await id.pin()) || (await id.policy()).waiting || !(await this.ownersDevice())) return;
      await this.makeNow(ws.id, null);
    }
    await this.opened(ws.id);
  }

  /** Whether this is a device of the workspace's owner, as the policy has it. */
  private async ownersDevice(): Promise<boolean> {
    const id = this.ctx.identity;
    const owner = (await id.policy()).owner;
    const key = await id.signingKeyOf(this.ctx.self());
    return !!owner && !!key && (await id.personOfKey(key)) === owner;
  }

  /**
   * Make a base here, the owner's device: the workspace's first (`previous` null: the records held here, in today's
   * order, what counted counting), or one beginning settling again after `previous` (its order as it was, settled and
   * not, carried over first; step 4). Then whatever else relay finds.
   */
  private async makeNow(workspace: string, previous: { key: string; records: MemberRecord[] } | null): Promise<void> {
    const id = this.ctx.identity;
    if (this.closed) return;
    const encryptionKey = randomBytes(32).toString('hex');
    const dir = storeFor(this.ctx.stateDir, encryptionKey);
    const base = await PolicyBase.open(dir, { bootstrap: null, encryptionKey, members: this.membersFor(workspace), log: (m) => this.ctx.log(`peers: ${m}`) });
    await id.decide('base', base.key, { encryptionKey, ...(previous ? { previous: previous.key } : {}) });
    // The one it follows closed, its store taken away: everything of it is carried over, or held here still.
    if (previous) await this.closeNow(true);
    this.base = base;
    this.dir = dir;
    await id.nameWriter(base.writerKey, await this.ctx.signingKeyNow());
    for (const r of previous ? previous.records : movingOrder(await id.records(), workspace)) await this.append(r);
    this.ctx.log(previous
      ? `peers: settling begun again, in a new base (${base.key.slice(0, 8)}…) carrying on from ${previous.key.slice(0, 8)}…`
      : `peers: the workspace's base made (${base.key.slice(0, 8)}…): its policy settled from here on`);
  }

  /** Who writes and who settles, as the order says (policyOrder.ts). */
  private membersFor(workspace: string) {
    return (order: Parameters<typeof recordsIn>[0]) => membersOf(recordsIn(order, workspace), workspace);
  }

  /**
   * Begin settling again (0504, step 4): the owner's word, from Settings › This workspace where settling has not
   * moved for long, or by its device itself where most of those settling counts on are out (`stoppedForGood`).
   */
  beginAgain(): Promise<void> {
    return this.run(async () => {
      if (!this.base) throw new Error('This workspace has no base to settle its policy in yet');
      if (!(await this.ownersDevice())) throw new Error('Only the workspace’s owner begins settling again');
      const ws = await this.ctx.identity.workspace();
      if (ws && !this.counted((await this.orderOf(this.base, ws.id)).records, ws.id)) throw new Error(UNCOUNTED);
      await this.beginAgainNow();
    });
  }

  private async beginAgainNow(): Promise<void> {
    const id = this.ctx.identity;
    const ws = await id.workspace();
    const old = this.base;
    if (!ws || !old || this.beginning) return;
    this.beginning = true;
    try {
      // Its order as it was written down here: every record of it, settled or not, in its place.
      const records = (await this.orderOf(old, ws.id)).records;
      await this.makeNow(ws.id, { key: old.key, records });
      await this.opened(ws.id);
    } finally {
      this.beginning = false;
    }
  }

  private beginning = false;
  private movedAt = Date.now();
  /** Said once that it held back (0733), until it begins again. */
  private heldBackSaid = false;
  /** Said once that the base's records do not count this device in (0735). */
  private uncountedSaid = false;
  /** Said once that the members rule failed while reading the order (0899, B5), until it passes again. */
  private ruleFailedSaid = false;

  /**
   * Whether settling has stopped for good (stoppedForGood), guarded as the base guards the same rule (policyBase.ts,
   * membersAt; 0899, B5): a rule that fails (the policy too large, say) says nothing, and the order read is still
   * written down and its records kept.
   */
  private stoppedForGoodIfKnown(base: PolicyBase, records: MemberRecord[], workspace: string): boolean {
    try {
      const stopped = this.stoppedForGood(base, records, workspace);
      this.ruleFailedSaid = false;
      return stopped;
    } catch (e) {
      if (!this.ruleFailedSaid) this.ctx.log(`peers: the members rule failed while reading the order: ${(e as Error).message}`);
      this.ruleFailedSaid = true;
      return false;
    }
  }

  /**
   * Whether the order counts this device among its writers (policyOrder.ts, membersOf): its policy as the order makes
   * it, from the start every device follows (pinIn), not the start this device may have pinned by itself.
   */
  private counted(records: MemberRecord[], workspace: string): boolean {
    const self = this.ctx.self();
    const mine = new Set(records.flatMap((r) => (r.kind === 'signs' && r.by === self && r.writer ? [r.writer] : [])));
    return membersOf(records, workspace).writers.some((w) => mine.has(w));
  }

  /** How many bases this device began after another in the last hour (BEGUN_WITHIN_MS), by its records. */
  private async begunLately(workspace: string): Promise<number> {
    const since = Date.now() - BEGUN_WITHIN_MS;
    const self = this.ctx.self();
    return (await this.ctx.identity.records()).filter((r) => r.kind === 'base' && r.workspace === workspace && r.previous && r.by === self && r.at >= since).length;
  }

  /** How far settling has come here (Peers.status: Settings › This workspace says where it has not moved for long). */
  get settling(): Settling | null {
    return this.base ? this.state : null;
  }

  private state: Settling = { settled: 0, of: 0, unmovedSince: null, stopped: false };

  /**
   * Whether settling has stopped for good: most of those it counts on now are devices the order no longer has write
   * (taken out, their keys dropped). Only they could sign their way out, and they never will: the only server taken
   * out, cut off before it signed its removal. Devices merely away are not so: they may come back. Nor is a device
   * that writes under another log now (0731): it moved on, to a base the owner's other device began again (which this
   * one follows once it takes its record), and is not out. Counted out, it had this device begin a base of its own
   * from the one left, and each of the owner's devices began one after the other's, every few seconds, for good.
   */
  private stoppedForGood(base: PolicyBase, records: MemberRecord[], workspace: string): boolean {
    const settlers = base.settlers;
    if (!settlers.length) return false;
    // Each log by the device that named it.
    const deviceOf = new Map(records.flatMap((r) => (r.kind === 'signs' && r.writer ? [[r.writer, r.by] as const] : [])));
    const writing = new Set(membersOf(records, workspace).writers);
    const writingDevices = new Set([...deviceOf].flatMap(([log, device]) => (writing.has(log) ? [device] : [])));
    const out = settlers.filter((k) => deviceOf.has(k) && !writing.has(k) && !writingDevices.has(deviceOf.get(k)!));
    return (settlers.length - out.length) * 2 <= settlers.length;
  }

  /** The base just opened, or made: what this device makes and takes goes into it, and its order is read. */
  private async opened(workspace: string): Promise<void> {
    const id = this.ctx.identity;
    const ws = { id: workspace };
    // Closed while it opened: closed again at once.
    if (this.closed) return void (await this.closeNow(false));
    const base = this.base!;
    id.baseWriter = async (list) => {
      if (this.closed || this.base !== base || !base.writable) return null;
      for (const r of movingOrder(list, ws.id)) await this.append(r);
      return this.orderOf(base, ws.id);
    };
    await id.nameWriter(base.writerKey, await this.ctx.signingKeyNow());
    base.onChange(() => void this.run(() => this.readNow()).catch((e: Error) => this.ctx.log(`peers: the workspace's base: ${e.message}`)));
    for (const link of this.ctx.links()) this.carry(link);
    await this.readNow();
  }

  private async append(r: MemberRecord): Promise<void> {
    const k = recordKey(r);
    if (this.appended.has(k)) return;
    this.appended.add(k);
    try {
      await this.base!.append(r as unknown as BaseEntry);
    } catch (e) {
      // Not in the base: tried again at the next relay (0613 L14), not passed over while the base stays open.
      this.appended.delete(k);
      throw e;
    }
  }

  /** Append the records held here that the base lacks (writing only once it is a writer), who is who first. */
  private async relay(): Promise<void> {
    const base = this.base;
    if (!base?.writable) return;
    const ws = await this.ctx.identity.workspace();
    if (!ws) return;
    const have = new Set(recordsIn(await base.order(), ws.id).map(recordKey));
    for (const r of movingOrder(await this.ctx.identity.records(), ws.id)) if (!have.has(recordKey(r))) await this.append(r);
  }

  /** The base's order as it stands: its records, and how many of them are settled. */
  private async orderOf(base: PolicyBase, workspace: string): Promise<BaseOrder> {
    const order = await base.order();
    return { base: base.key, settled: recordsIn(order.slice(0, base.settled), workspace).length, records: recordsIn(order, workspace) };
  }

  /** The order read: written down, its records kept, who is in brought to it. */
  private async readNow(): Promise<void> {
    const base = this.base;
    if (!base || this.closed) return;
    const id = this.ctx.identity;
    const ws = await id.workspace();
    if (!ws) return;
    const before = new Set((await id.members()).map((m) => m.key));
    const { order, kept } = await id.takeFromBase(() => this.orderOf(base, ws.id));
    const records = order.records;
    for (const r of records) this.appended.delete(recordKey(r));
    const key = recordsKey(records);
    if (this.read_ !== key) {
      this.read_ = key;
      await this.ctx.changed(before, kept);
    }
    // How far settling has come, since when it has not moved, and whether it has stopped for good: then, on the
    // owner's device, begun again at once (nothing else could settle again).
    const was = this.state;
    if (order.settled >= records.length || order.settled > was.settled || was.unmovedSince === null) this.movedAt = Date.now();
    const stopped = this.stoppedForGoodIfKnown(base, records, ws.id);
    this.state = { settled: order.settled, of: records.length, unmovedSince: order.settled < records.length ? this.movedAt : null, stopped };
    if (stopped && !this.beginning && (await this.ownersDevice())) {
      // Not where the base's records do not count this device in (0735): a new base carries them, and would stop at
      // once as this one did (its device pinned to a fresh start they do not follow: begun again by turns, on and on).
      // And not more than so often by itself (0733): counted from the bases it began, on record, so a restart counts
      // them too.
      if (!this.counted(records, ws.id)) {
        this.state = { ...this.state, heldBack: 'uncounted' };
        if (!this.uncountedSaid) this.ctx.log(`peers: settling stopped for good, and not begun again: ${UNCOUNTED.toLowerCase()}`);
        this.uncountedSaid = true;
      } else if ((await this.begunLately(ws.id)) < BEGUN_BY_ITSELF_MOST) {
        this.heldBackSaid = false;
        this.ctx.log('peers: settling stopped for good (most of the devices it counts on are out): begun again');
        return this.beginAgainNow();
      } else {
        this.state = { ...this.state, heldBack: 'often' };
        if (!this.heldBackSaid) this.ctx.log(`peers: settling stopped for good, but this device began it again ${BEGUN_BY_ITSELF_MOST} times in the last hour: not again by itself (the owner may, from Settings)`);
        this.heldBackSaid = true;
      }
    }
    // Newly an indexer: something of its own written at once (Autobase leaves one named beside a former one idle
    // until it writes: the spike, step 2). Its own `signs` again: an empty node does not do (a server named the only
    // indexer beside the owner's device never became the one, servers-network.test), and the order read carries the
    // record once (0747). Only where it became one while open here, or opened as one having written nothing yet (0751):
    // its own `signs` again each time the base opened went into the order for good, on every device.
    if (base.isIndexer && (this.indexer === false || (this.indexer === null && base.wrote === 0))) {
      const mine = latestBy('signs', this.ctx.self(), records);
      if (mine) await base.append(mine as unknown as BaseEntry);
      else await base.nudge();
    }
    this.indexer = base.isIndexer;
    await this.relay();
  }
}
