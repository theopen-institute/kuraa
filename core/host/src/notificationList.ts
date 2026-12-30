// The device's list of notifications (1113 §1–§3): what the core keeps of what its person should hear of, raised and
// withdrawn by the core and by any component, each by a key that comes from its fact. The list is the device's: made
// as facts come, never synced (what is read is the person's, carried apart). An event is kept for thirty days, across
// restarts; a condition is true while its source says so, so it is not written down: its source raises it again as it
// starts. A passing one is told and not kept.
//
// It decides nothing of how one is shown: those who listen (`onChange`) do (the page's mark and list, the system's
// notifications).
import { readFile } from 'node:fs/promises';
import { notificationGivenOf, notificationKey, type NotificationGiven, type NotificationKept } from '@kuraa-writer/feature-kit';
import { absent, writeAtomic } from './base/files.js';

/** How long an event is kept (1113 §3), as long as Kuraa keeps a file it puts away. */
export const EVENTS_KEPT_MS = 30 * 24 * 3600_000;
/** The most events kept: past it, the oldest go. */
export const EVENTS_MOST = 500;
/** The most conditions one source has at a time: one more is refused, and logged. */
export const CONDITIONS_MOST = 100;

/** What became of the list. `fresh`: none of its key was there (one raised again with other words is not). */
export type ListChange = { kind: 'raised'; notification: NotificationKept; fresh: boolean } | { kind: 'withdrawn'; notification: NotificationKept };

export interface NotificationListOptions {
  /** The file its events are kept in, among the device's state; null: kept in memory alone (a test's, a server's). */
  file: string | null;
  now?: () => number;
  log(message: string): void;
}

const IMPORTANCE = { urgent: 0, normal: 1, passing: 2 } as const;

/** What is said of one, apart from when: raised again the same, nothing has changed. */
const said = (n: NotificationKept): string => JSON.stringify({ ...n, at: 0 });

export class NotificationList {
  private readonly kept = new Map<string, NotificationKept>();
  private readonly listeners = new Set<(change: ListChange) => void>();
  /** The writes, one after another; `queued`: one waits its turn, and writes the list as it stands then. */
  private writing: Promise<void> = Promise.resolve();
  private queued = false;
  private readonly now: () => number;

  constructor(private readonly o: NotificationListOptions) {
    this.now = o.now ?? Date.now;
  }

  /** The events kept from before, read once as the hub starts: those not yet thirty days old. A file that cannot be read is begun again. */
  async load(): Promise<void> {
    if (!this.o.file) return;
    let text: string | null;
    try {
      text = await readFile(this.o.file, 'utf8').catch((e) => absent(e, null));
    } catch (e) {
      this.o.log(`the notifications kept could not be read: ${(e as Error).message}`);
      return;
    }
    if (text === null) return;
    try {
      const events = (JSON.parse(text) as { events?: unknown }).events;
      const since = this.now() - EVENTS_KEPT_MS;
      for (const e of Array.isArray(events) ? events : []) {
        const n = e as NotificationKept;
        // Raised since the hub started: what is newer stays.
        if (typeof n?.key !== 'string' || typeof n.at !== 'number' || n.nature !== 'event' || n.at < since || this.kept.has(n.key)) continue;
        this.kept.set(n.key, n);
      }
    } catch (e) {
      this.o.log(`the notifications kept were not as written, and are begun again: ${(e as Error).message}`);
    }
  }

  /**
   * One raised by a source (a feature's id, or `core`), of a workspace (by its id) or of none. With a key the list has,
   * it takes that one's place: a condition keeps when it was first raised, and one raised again the same changes
   * nothing. `me`: whose the device's list is, by identity ID, where known: one for named persons (`for`) is listed
   * only where they are among them. Null where it is no notification, is for others alone, or its source has too many
   * conditions.
   */
  raise(source: string, workspace: string | null, given: unknown, o: { me?: string | null } = {}): NotificationKept | null {
    const g: NotificationGiven | null = notificationGivenOf(given);
    if (!g) {
      this.o.log(`${source} raised what is no notification (a key, a kind and a title)`);
      return null;
    }
    if (g.for && (!o.me || !g.for.includes(o.me))) return null;
    const key = notificationKey(source, workspace, g.key);
    const was = this.kept.get(key);
    const nature = g.nature ?? 'event';
    const { about, nature: _nature, importance: _importance, ...rest } = g;
    const n: NotificationKept = {
      ...rest,
      key,
      source,
      nature,
      importance: g.importance ?? 'normal',
      ...(workspace || about ? { about: { ...(workspace ? { workspace } : {}), ...about } } : {}),
      at: was && nature === 'condition' && was.nature === 'condition' ? was.at : this.now(),
    };
    if (n.importance === 'passing') {
      // Told, not kept; one kept under its key before goes.
      if (was) this.kept.delete(key);
      this.tell({ kind: 'raised', notification: n, fresh: !was });
      if (was?.nature === 'event') this.write();
      return n;
    }
    if (was && said(was) === said(n)) return was;
    if (!was && nature === 'condition' && [...this.kept.values()].filter((x) => x.source === source && x.nature === 'condition').length >= CONDITIONS_MOST) {
      this.o.log(`${source} has ${CONDITIONS_MOST} conditions raised: one more is not kept (${g.key})`);
      return null;
    }
    this.kept.set(key, n);
    this.prune();
    this.tell({ kind: 'raised', notification: n, fresh: !was });
    if (nature === 'event' || was?.nature === 'event') this.write();
    return n;
  }

  /** One taken away by its source, its fact over: false where the list has none of that key, raised in that workspace (null: in none). */
  withdraw(source: string, workspace: string | null, key: string): boolean {
    return this.remove(notificationKey(source, workspace, key));
  }

  /**
   * Several taken away at once: a source's (its component turned off), a workspace's (by its id; null: those of none),
   * of one nature (a workspace closed, a part closed: what was true there is no longer known to be), or any of these
   * together. With nothing said, none: the whole list is never emptied by a slip.
   */
  withdrawAll(o: { source?: string; workspace?: string | null; nature?: NotificationKept['nature'] }): number {
    if (o.source === undefined && o.workspace === undefined) return 0;
    const gone = [...this.kept.values()].filter((n) => (o.source === undefined || n.source === o.source) && (o.workspace === undefined || (n.about?.workspace ?? null) === o.workspace) && (o.nature === undefined || n.nature === o.nature));
    for (const n of gone) this.remove(n.key);
    return gone.length;
  }

  /** One taken out of the list by its key there: false where it has none. */
  remove(key: string): boolean {
    const was = this.kept.get(key);
    if (!was) return false;
    this.kept.delete(key);
    this.tell({ kind: 'withdrawn', notification: was });
    if (was.nature === 'event') this.write();
    return true;
  }

  /** The list as it stands: conditions first, the most urgent and then the longest true; then events, the newest first. */
  current(): NotificationKept[] {
    this.prune();
    const all = [...this.kept.values()];
    const conditions = all.filter((n) => n.nature === 'condition').sort((a, b) => IMPORTANCE[a.importance] - IMPORTANCE[b.importance] || a.at - b.at || a.key.localeCompare(b.key));
    const events = all.filter((n) => n.nature === 'event').sort((a, b) => b.at - a.at || a.key.localeCompare(b.key));
    return [...conditions, ...events];
  }

  /** Told of each change, in order; returns how to stop. What a listener throws is logged. */
  onChange(fn: (change: ListChange) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** Once what was raised so far is written. */
  flush(): Promise<void> {
    return this.writing;
  }

  private tell(change: ListChange): void {
    for (const fn of [...this.listeners]) {
      try {
        fn(change);
      } catch (e) {
        this.o.log(`a listener to the notifications threw: ${(e as Error).message}`);
      }
    }
  }

  /** Events past thirty days, and the oldest past the most kept, let go of without a word: they were said. */
  private prune(): void {
    const since = this.now() - EVENTS_KEPT_MS;
    const events = [...this.kept.values()].filter((n) => n.nature === 'event').sort((a, b) => b.at - a.at);
    let changed = false;
    events.forEach((n, i) => {
      if (n.at < since || i >= EVENTS_MOST) {
        this.kept.delete(n.key);
        changed = true;
      }
    });
    if (changed) this.write();
  }

  /** The events written, after the write before it: the list as it stands then. */
  private write(): void {
    const file = this.o.file;
    if (!file || this.queued) return;
    this.queued = true;
    this.writing = this.writing.then(async () => {
      this.queued = false;
      const events = [...this.kept.values()].filter((n) => n.nature === 'event').sort((a, b) => a.at - b.at);
      try {
        await writeAtomic(file, `${JSON.stringify({ format: 1, events })}\n`);
      } catch (e) {
        this.o.log(`the notifications could not be kept: ${(e as Error).message}`);
      }
    });
  }
}
