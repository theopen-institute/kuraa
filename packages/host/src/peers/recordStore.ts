// The records this device has made or accepted (records.ts), kept in .git/kuraa/records.json, readable only by this
// computer's user: read again only when another process changed the file, kept many at once and written down once
// (batch), and what they hold looked up (recordIndex.ts) as each is kept. Which records Identity takes is its own
// (records.ts, judge); this keeps them, and keeps only the latest of what says the same.
import { readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { makeFolderIn, readIfThere } from './base/files.js';
import { writePrivate } from './base/keys.js';
import { aboutItself, byPerson, readRecord, type MemberRecord } from './records.js';
import { eventHash } from './kel.js';
import { heldAdd, heldDrop, latestBy, saidKey, saidLater, type Held } from './recordIndex.js';
import { fileStamp } from './config.js';

/**
 * The workspace's base as the host keeping it last read it (0504): its key, how many of its records are settled, and
 * the records in its order, all of them (the store keeps only the latest of what says the same; the order needs each
 * where it fell).
 */
export interface BaseOrder {
  base: string;
  settled: number;
  records: MemberRecord[];
}

/** The records this device has made or accepted, as a file and what is cached of it (Identity's). */
export class RecordStore {
  constructor(private readonly stateDir: string) {}

  private get recordsFile(): string {
    return join(this.stateDir, 'records.json');
  }

  private recordsCache: { stamp: string; value: MemberRecord[] } | null = null;

  private get orderFile(): string {
    return join(this.stateDir, 'base-order.json');
  }

  private orderCache: { stamp: string; value: BaseOrder | null } | null = null;

  /** The base's order as last written here (writeOrder); null: none (no base yet, or a workspace from before). */
  async order(): Promise<BaseOrder | null> {
    const cached = await this.fresh(this.orderFile, this.orderCache);
    if (cached) return cached.value;
    const stamp = await fileStamp(this.orderFile);
    let value: BaseOrder | null = null;
    // None only where none is written (0832): one that cannot be read now is thrown, never the policy judged in another
    // order. One read but not an order (damaged) is none: the host keeping the base writes it again at its next change.
    const text = await readIfThere(this.orderFile);
    try {
      const raw = (text === null ? null : JSON.parse(text)) as Partial<BaseOrder> | null;
      // Read again as any record is: checked for shape and signature.
      if (raw && typeof raw.base === 'string' && typeof raw.settled === 'number' && Array.isArray(raw.records)) {
        value = { base: raw.base, settled: raw.settled, records: raw.records.map(readRecord).filter((r): r is MemberRecord => !!r) };
      }
    } catch {
      // Not an order: none.
    }
    this.orderCache = stamp ? { stamp, value } : null;
    return value;
  }

  /** Forget the base's order (a workspace started afresh, 0138): none until a base is kept again. */
  async forgetOrder(): Promise<void> {
    await rm(this.orderFile, { force: true });
    this.orderCache = null;
  }

  /** Write the base's order down (the host keeping the base, as it changes), for every process here to read. */
  async writeOrder(o: BaseOrder): Promise<void> {
    await makeFolderIn(this.stateDir);
    await writePrivate(this.orderFile, JSON.stringify(o));
    const stamp = await fileStamp(this.orderFile);
    this.orderCache = stamp ? { stamp, value: o } : null;
  }

  /** A cached value, if the file it was read from has not changed since (another process may change it: the CLI). */
  private async fresh<T>(file: string, cache: { stamp: string; value: T } | null): Promise<{ value: T } | null> {
    return cache && cache.stamp && cache.stamp === (await fileStamp(file)) ? cache : null;
  }

  /** Records kept while others are being taken (batch): written once, after, not the whole file again for each. */
  private pending: { list: MemberRecord[]; changed: boolean } | null = null;

  /**
   * Keep the records `fn` keeps, and write them down once, after it. They stay
   * the records read (pending) until they are written: a read while the file is
   * being written would find it as it was, without them. Records kept while it
   * is written are written after.
   */
  async batch<T>(fn: () => Promise<T>): Promise<T> {
    if (this.pending) return fn();
    this.pending = { list: await this.records(), changed: false };
    try {
      return await fn();
    } finally {
      try {
        while (this.pending.changed) {
          // Written as it is now; those kept while it is written, to a copy (keepRecord adds to the list where it is).
          const list: MemberRecord[] = this.pending.list;
          this.pending = { list: [...list], changed: false };
          await this.writeRecords(list);
        }
      } finally {
        this.pending = null;
      }
    }
  }

  async writeRecords(list: MemberRecord[]): Promise<void> {
    await makeFolderIn(this.stateDir);
    // Readable only by this computer's user: they hold the workspace's secret (records.ts, secret).
    await writePrivate(this.recordsFile, JSON.stringify(list, null, 1));
    // As written: not read again (each record's signatures checked) until another process changes the file.
    const stamp = await fileStamp(this.recordsFile);
    this.recordsCache = stamp ? { stamp, value: list } : null;
  }

  /** The records this device has made or accepted. */
  async records(): Promise<MemberRecord[]> {
    if (this.pending) return [...this.pending.list];
    const cached = await this.fresh(this.recordsFile, this.recordsCache);
    if (cached) return [...cached.value];
    // None yet: none. Not readable for another reason (too many files open, the disk): said, never taken for none, as
    // the next record kept would write over them all (0099). Damaged: set aside, beside it, and none.
    const stamp = await fileStamp(this.recordsFile);
    let text: string;
    try {
      text = await readFile(this.recordsFile, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw new Error(`Could not read this workspace's records (${this.recordsFile}): ${(e as Error).message}`, { cause: e });
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
      if (!Array.isArray(raw)) throw new Error('not a list');
    } catch (e) {
      const aside = `${this.recordsFile}.damaged-${Date.now()}`;
      await rename(this.recordsFile, aside).catch(() => undefined);
      return [];
      void e;
    }
    const list = (raw as unknown[]).map(readRecord).filter((r): r is MemberRecord => !!r);
    this.recordsCache = { stamp, value: list };
    return [...list];
  }

  /**
   * What the records kept to (keepRecord) hold, looked up rather than each looked at again for every
   * record kept (thousands come at once, from anyone, and each event would be hashed again): by
   * signature, event and operation; what each device last said of itself; what each person said of
   * each key. For the list it was made from (`of`), kept up to date as keepRecord changes it.
   */
  private held: Held | null = null;

  private heldIn(list: MemberRecord[]): Held {
    if (this.held?.of === list) return this.held;
    const held: Held = { of: list, sigs: new Set(), events: new Set(), ops: new Set(), about: new Map(), said: new Map() };
    for (const r of list) heldAdd(held, r);
    this.held = held;
    return held;
  }

  /**
   * The list records are kept to, changed where it is: the records being taken (batch); else those read, as cached,
   * so that what they hold (heldIn) is looked up again, not worked out again for each record kept.
   */
  private async keptList(): Promise<MemberRecord[]> {
    if (this.pending) return this.pending.list;
    const cached = await this.fresh(this.recordsFile, this.recordsCache);
    if (cached) return cached.value;
    const read = await this.records();
    return this.recordsCache?.value ?? read;
  }

  /** Keep a record; false if it is not kept (had already, or one that says the same is newer). */
  async keepRecord(r: MemberRecord): Promise<boolean> {
    const list = await this.keptList();
    const held = this.heldIn(list);
    if (held.sigs.has(r.sig)) return false;
    let drop: MemberRecord[] = [];
    if (aboutItself(r.kind)) {
      // Only the latest of what a device says about itself is kept.
      const said = held.about.get(`${r.kind}\0${r.by}`) ?? [];
      const now = latestBy(r.kind, r.by, said);
      if (now && saidLater(now, r)) return false;
      drop = said;
    }
    // An event of a person's identity, or a policy operation, once, whoever passed it on.
    if (r.kind === 'key-event' && held.events.has(eventHash(r.event!))) return false;
    if (r.kind === 'policy' && held.ops.has(r.subject)) return false;
    // A backup key's word for its X-Wing half (0806), once, whichever device made the record (its proof is the same).
    if (r.kind === 'backup-xwing' && list.some((x) => x.kind === 'backup-xwing' && x.subject === r.subject && x.proof === r.proof)) return false;
    // What a person says about a key, once, whoever passed it on (a vouch: the latest): once for
    // each of their identity's keys, so what a key no longer theirs signs never pushes out what theirs did.
    if (byPerson(r.kind)) {
      const same = held.said.get(saidKey(r)) ?? [];
      // A revocation, once from each of the person's devices (0071): each says the commits it had, and every
      // device keeps them all (cutKeys takes them together), so all judge the key's commits alike.
      if (r.kind === 'revoke-key') {
        if (same.some((x) => x.by === r.by)) return false;
      } else {
        // By the statement's number (0713), not by when whoever passed it on says it was made.
        if (same.some((x) => saidLater(x, r))) return false;
        drop = same;
      }
    }
    if (drop.length) {
      const gone = new Set(drop);
      let at = 0;
      for (const x of list) if (!gone.has(x)) list[at++] = x;
      list.length = at;
      for (const x of gone) heldDrop(held, x);
    }
    list.push(r);
    heldAdd(held, r);
    if (this.pending) this.pending.changed = true;
    else {
      try {
        await this.writeRecords(list);
      } catch (e) {
        // The cached list was changed, the file not: read again next time, not taken as written.
        this.recordsCache = null;
        this.held = null;
        throw e;
      }
    }
    return true;
  }

  /** Let go of records kept (intake.ts: past their maker's share, 0793): kept as the records being taken, if they are (batch), else written down. */
  async drop(gone: ReadonlySet<MemberRecord>): Promise<void> {
    const list = await this.keptList();
    const held = this.heldIn(list);
    let at = 0;
    for (const x of list) if (!gone.has(x)) list[at++] = x;
    if (at === list.length) return;
    list.length = at;
    for (const x of gone) heldDrop(held, x);
    if (this.pending) this.pending.changed = true;
    else {
      try {
        await this.writeRecords(list);
      } catch (e) {
        this.recordsCache = null;
        this.held = null;
        throw e;
      }
    }
  }

  /**
   * The records as they were (intake.ts, setBack: some taken made the policy too large to work out, or people's
   * records too many): kept as the records being taken, if they are (batch), else written down.
   */
  async restore(was: MemberRecord[]): Promise<void> {
    if (this.pending) this.pending = { list: was, changed: true };
    else await this.writeRecords(was);
  }

  /** The records being taken (batch), as they are, not copied; null if none are. */
  get batchList(): MemberRecord[] | null {
    return this.pending?.list ?? null;
  }
}
