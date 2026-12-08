// The workspace's base as the host keeps it (0504, step 3): opened where the workspace names one, made by its owner's
// device where it names none (a workspace from before, moving; or a new one); carried over every link let in; its
// order read as it changes, written down for every process here (Identity's policy is worked out over it), and who is
// in brought to what it says. The base orders and gossip delivers: every record of the base's kinds held here that
// the base lacks is appended, by whichever device here writes, so a device not yet writing reaches it through one.
// One program at a time opens a base (RocksDB's lock): the host's node, never the command line.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hashing, randomBytes } from '../crypto.js';
import { serialQueue } from '../serial.js';
import type { Identity } from './identity.js';
import type { PeerLink } from './link.js';
import { PolicyBase, baseDir, type BaseEntry } from './policyBase.js';
import { membersOf, movingOrder, recordsIn } from './policyOrder.js';
import { recordKey, type MemberRecord } from './records.js';
import { latestBy } from './recordIndex.js';
import type { BaseOrder } from './recordStore.js';
import { recordsKey } from './who.js';

/** How long closing waits for the base before going on (ms). */
const CLOSE_MS = 5000;

/** A base's store: its own folder beside the records, named by its key's hash (every device names it alike). */
const storeFor = (stateDir: string, encryptionKey: string) => join(baseDir(stateDir), hashing('sha256').update(encryptionKey).digest('hex').slice(0, 16));

export interface BaseKeeperContext {
  identity: Identity;
  stateDir: string;
  /** This device's key, hex. */
  self: () => string;
  /** Who is in may have changed (Gossip.changed): `before`, the devices in before; `taken`, the records new here. */
  changed: (before: Set<string>, taken: MemberRecord[]) => Promise<void>;
  /** The links let in, now. */
  links: () => Iterable<PeerLink>;
  log: (message: string) => void;
}

export class BaseKeeper {
  private base: PolicyBase | null = null;
  private readonly run = serialQueue();
  private readonly carried = new WeakSet<PeerLink>();
  /** Appended here and not yet seen in the order: not appended again meanwhile. */
  private readonly appended = new Set<string>();
  /** The records of the order last read (recordsKey). */
  private read_: string | null = null;
  private indexer = false;
  private closed = false;

  constructor(private readonly ctx: BaseKeeperContext) {}

  /** The base, if open. */
  get open(): PolicyBase | null {
    return this.base;
  }

  /**
   * Open the base the workspace names, or make it on its owner's device where it names none; then append what it
   * lacks. Called as the node starts, and whenever records are taken or made here.
   */
  ensure(): Promise<void> {
    return this.run(async () => {
      if (this.closed) return;
      // One the workspace no longer names (started afresh; begun again, step 4): closed, and the one it names opened.
      if (this.base) {
        const named = await this.ctx.identity.baseRecord();
        if (named && named.subject !== this.base.key) await this.closeNow(true);
        else if (!named && !(await this.ctx.identity.baseOrder())) await this.closeNow(false);
      }
      if (!this.base) await this.openNow();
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
   * itself: whatever it holds up, the node goes on closing (its links, its share of the DHT node).
   */
  async close(): Promise<void> {
    this.closed = true;
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<void>((resolve) => (timer = setTimeout(() => {
      this.ctx.log('peers: the workspace\'s base took long to close; going on');
      resolve();
    }, CLOSE_MS)));
    try {
      await Promise.race([this.closeNow(false), late]);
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
    this.indexer = false;
    this.appended.clear();
    await base.close();
    if (away && this.dir) await rm(this.dir, { recursive: true, force: true });
    this.dir = null;
  }

  /** Where the open base is kept: a folder of its own for each base (step 4 begins one beside another). */
  private dir: string | null = null;

  private async openNow(): Promise<void> {
    const id = this.ctx.identity;
    const ws = await id.workspace();
    if (!ws) return;
    const members = (order: Parameters<typeof recordsIn>[0]) => membersOf(recordsIn(order, ws.id), ws.id);
    const log = (m: string) => this.ctx.log(`peers: ${m}`);
    const named = await id.baseRecord();
    if (named) {
      this.dir = storeFor(this.ctx.stateDir, named.encryptionKey!);
      this.base = await PolicyBase.open(this.dir, { bootstrap: named.subject, encryptionKey: named.encryptionKey!, members, log });
    } else {
      // None named: made by the owner's device, under a genesis (0504).
      if (!(await id.pin())) return;
      const policy = await id.policy();
      const key = await id.signingKeyOf(this.ctx.self());
      if (!policy.owner || !key || (await id.personOfKey(key)) !== policy.owner) return;
      const encryptionKey = randomBytes(32).toString('hex');
      const dir = storeFor(this.ctx.stateDir, encryptionKey);
      const base = await PolicyBase.open(dir, { bootstrap: null, encryptionKey, members, log });
      this.dir = dir;
      await id.decide('base', base.key, { encryptionKey });
      this.base = base;
      await id.nameWriter(base.writerKey);
      // The records held here, in today's order (what counted counts), then whatever else relay finds.
      for (const r of movingOrder(await id.records(), ws.id)) await this.append(r);
      this.ctx.log(`peers: the workspace's base made (${base.key.slice(0, 8)}…): its policy settled from here on`);
    }
    // Closed while it opened: closed again at once.
    if (this.closed) return void (await this.closeNow(false));
    const base = this.base!;
    id.baseWriter = async (list) => {
      if (this.closed || this.base !== base || !base.writable) return null;
      for (const r of movingOrder(list, ws.id)) await this.append(r);
      return this.orderOf(base, ws.id);
    };
    await id.nameWriter(base.writerKey);
    base.onChange(() => void this.run(() => this.readNow()).catch((e: Error) => this.ctx.log(`peers: the workspace's base: ${e.message}`)));
    for (const link of this.ctx.links()) this.carry(link);
    await this.readNow();
  }

  private async append(r: MemberRecord): Promise<void> {
    const k = recordKey(r);
    if (this.appended.has(k)) return;
    this.appended.add(k);
    await this.base!.append(r as unknown as BaseEntry);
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
    // Newly an indexer: something of its own written at once (Autobase leaves one named beside a former one idle
    // until it writes: the spike, step 2). Its own `signs` again: the same record twice counts once.
    if (base.isIndexer && !this.indexer) {
      const mine = latestBy('signs', this.ctx.self(), records);
      if (mine) await base.append(mine as unknown as BaseEntry);
    }
    this.indexer = base.isIndexer;
    await this.relay();
  }
}
