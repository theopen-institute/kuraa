// The device's list of notifications (1113 §1–§3): what the core keeps of what its person should hear of, raised and
// withdrawn by the core and by any component, each by a key that comes from its fact. The list is the device's: made
// as facts come, never synced (what is read is the person's, carried apart). An event is kept for thirty days, across
// restarts; a condition is true while its source says so, so it is not written down: its source raises it again as it
// starts. A passing one is told and not kept.
//
// And what its person has made of each (1113 §3, 1114 §2, §6), by its key: seen, so no longer new; dismissed, so gone
// (an event) or out of the mark (a condition, while it stays true). Kept with the events, thirty days; what the
// person's other devices say of the same keys is taken in (`takeRead`), the later of each.
//
// It decides nothing of how one is shown: those who listen (`onChange`) do (the page's mark and list, the system's
// notifications).
import { readFile } from 'node:fs/promises';
import { NOTIFICATION_KEY, noticeOf, notificationGivenOf, notificationKey, type NotificationGiven, type NotificationKept, type NotificationListed } from '@kuraa-writer/feature-kit';
import { hashing, randomBytes } from './base/crypto.js';
import { absent, writeAtomic } from './base/files.js';

/**
 * A notice (0391: something said once, heard where Kuraa is not in front) as the list takes it (1113 §2): a passing
 * notification, told and not kept, under its tag where it has one, else under a key of its own, so that it takes no
 * other's place. Null where it is no notice.
 */
export function saidOnce(said: unknown): NotificationGiven | null {
  const n = noticeOf(said);
  if (!n) return null;
  return { key: n.tag ? keyOfTag(n.tag) : `said/${randomBytes(8).toString('hex')}`, kind: n.kind, importance: 'passing', title: n.title, ...(n.body ? { body: n.body } : {}), ...(n.path ? { about: { path: n.path } } : {}) };
}

/** A tag as a key: as it is where it can be one, else (it may be any words) one made from it, the same for the same tag. */
const keyOfTag = (tag: string): string => (NOTIFICATION_KEY.test(tag) ? tag : `tag/${hashing('sha256').update(tag).digest('hex')}`);

/** How long an event is kept (1113 §3), as long as Kuraa keeps a file it puts away. */
export const EVENTS_KEPT_MS = 30 * 24 * 3600_000;
/** The most events kept: past it, the oldest go. */
export const EVENTS_MOST = 500;
/** The most conditions one source has at a time: one more is refused, and logged. */
export const CONDITIONS_MOST = 100;

/** The most keys something is remembered of: past it, the oldest go. */
export const READ_MOST = 5000;
/** The most conditions it is remembered of since when they are true, while they are not in the list: past it, the oldest go. */
export const SINCE_MOST = 1000;

/** What the person has made of a notification, by when: seen, dismissed. */
export interface ReadEntry {
  seen?: number;
  dismissed?: number;
}
/** What they have made of each, by its key in the list. */
export type ReadEntries = Record<string, ReadEntry>;

/**
 * What became of the list. `fresh`: none of its key was there (one raised again with other words is not, nor a
 * condition that says no time of its own and was true here before its part closed). `read`:
 * what its person has made of these changed (seen, dismissed), here or on another device of theirs.
 */
export type ListChange =
  | { kind: 'raised'; notification: NotificationKept; fresh: boolean }
  | { kind: 'withdrawn'; notification: NotificationKept }
  /** `by`: what the person did here (seen, dismissed), or what was taken from another device of theirs. */
  | { kind: 'read'; keys: string[]; by: 'seen' | 'dismissed' | 'taken' };

const when = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const later = (a: number | undefined, b: number | undefined): number | undefined => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
const lastOf = (e: ReadEntry): number => Math.max(e.seen ?? 0, e.dismissed ?? 0);
/** Whether something was made of a fact of this time: at it or after. */
const atOrAfter = (made: number | undefined, at: number): boolean => made !== undefined && made >= at;

export interface NotificationListOptions {
  /** The file its events are kept in, among the device's state; null: kept in memory alone (a test's, a server's). */
  file: string | null;
  now?: () => number;
  /** Whether its person wants a kind at all (1114 §7); absent: every kind. An event of one they do not is not kept. */
  wanted?(kind: string): boolean;
  log(message: string): void;
}

const IMPORTANCE = { urgent: 0, normal: 1, passing: 2 } as const;
/** How far ahead of this device's clock a time given may be and still be taken as it is: clocks differ by a minute or two. */
const AHEAD_MS = 10 * 60 * 1000;

/** What is said of one, apart from when: raised again the same, nothing has changed. */
const said = (n: NotificationKept): string => JSON.stringify({ ...n, at: 0 });

export class NotificationList {
  private readonly kept = new Map<string, NotificationKept>();
  /** What the person has made of each, by its key: kept past the notification itself, so that one dismissed stays so. */
  private readonly read = new Map<string, ReadEntry>();
  /**
   * Since when each condition is true, by its key, where its source did not say: when this device first raised it,
   * kept until its source withdraws it. So one raised again as its part starts (the hub restarted, the workspace
   * opened again) is the one that was true before, and stays dismissed where it was.
   */
  private readonly since = new Map<string, number>();
  private readonly listeners = new Set<(change: ListChange) => void>();
  /** The writes, one after another; `queued`: one waits its turn, and writes the list as it stands then. */
  private writing: Promise<void> = Promise.resolve();
  private queued = false;
  private readonly now: () => number;

  constructor(private readonly o: NotificationListOptions) {
    this.now = o.now ?? Date.now;
  }

  /**
   * The events kept from before, and what was made of them, read once as the hub starts: those not yet thirty days
   * old. A file that cannot be read is begun again.
   */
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
      const { events, read, since: trueSince } = JSON.parse(text) as { events?: unknown; read?: unknown; since?: unknown };
      const since = this.now() - EVENTS_KEPT_MS;
      this.mergeRead(read);
      for (const [key, at] of Object.entries(trueSince && typeof trueSince === 'object' && !Array.isArray(trueSince) ? trueSince : {})) {
        if (typeof at === 'number' && Number.isFinite(at) && !this.since.has(key)) this.since.set(key, Math.min(at, this.now()));
      }
      for (const e of Array.isArray(events) ? events : []) {
        const n = e as NotificationKept;
        // Raised since the hub started: what is newer stays.
        if (typeof n?.key !== 'string' || typeof n.at !== 'number' || n.nature !== 'event' || n.at < since || this.kept.has(n.key)) continue;
        if (atOrAfter(this.read.get(n.key)?.dismissed, n.at)) continue;
        // TRANSITION(1114, until 0.42): one kept before each said its key as given, which is what follows its source and workspace.
        this.kept.set(n.key, typeof n.id === 'string' ? n : { ...n, id: n.key.split(':').slice(2).join(':') });
      }
    } catch (e) {
      this.o.log(`the notifications kept were not as written, and are begun again: ${(e as Error).message}`);
    }
  }

  /**
   * One raised by a source (a feature's id, or `core`), of a workspace (by its id) or of none. With a key the list has,
   * it takes that one's place, and one raised again the same changes nothing. Its time is its fact's, as given, never
   * later than now; a condition that gives none is true since it was first raised here, until withdrawn. `me`: whose
   * the device's list is, by identity ID, where known: one for named persons (`for`) is listed only where they are
   * among them. Null where it is no notification, is for others alone, is an event thirty days old or one its person
   * dismissed (here or on another device of theirs: the key and the time are the fact, and the fact was answered),
   * or its source has too many conditions.
   */
  raise(source: string, workspace: string | null, given: unknown, o: { me?: string | null } = {}): NotificationKept | null {
    const g: NotificationGiven | null = notificationGivenOf(given);
    if (!g) {
      this.o.log(`${source} raised what is no notification (a key, a kind, a title, and for an event when it happened)`);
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
      id: g.key,
      source,
      nature,
      importance: g.importance ?? 'normal',
      ...(workspace || about ? { about: { ...(workspace ? { workspace } : {}), ...about } } : {}),
      // An event's time is its fact's, the same on every device of its person's (what they made of it there is told
      // by it): as given, though its maker's clock run a little ahead of this one. A condition's is this device's.
      at: nature === 'event' && g.at !== undefined ? this.notFarAhead(g.at) : Math.min(g.at ?? (nature === 'condition' ? ((was?.nature === 'condition' ? was.at : undefined) ?? this.since.get(key)) : undefined) ?? this.now(), this.now()),
    };
    // News again: none of its key was there, or its fact is a later one. Not a condition known to be true since
    // before (its part closed and opened again, the hub started again): the one it was.
    const fresh = was ? nature === 'event' && n.at > was.at : !(nature === 'condition' && g.at === undefined && this.since.has(key));
    if (n.importance === 'passing') {
      // Told, not kept; one kept under its key before goes.
      if (was) {
        this.kept.delete(key);
        this.tell({ kind: 'withdrawn', notification: was });
      }
      this.tell({ kind: 'raised', notification: n, fresh: !was });
      if (was?.nature === 'event') this.write();
      return n;
    }
    if (was && was.at === n.at && said(was) === said(n)) return was;
    // An event of a kind its person turned off is none at all (1114 §7): not kept, so that none is new on the day
    // the kind is turned on again. A condition is kept while true, and not given while its kind is off (the hub).
    if (nature === 'event' && this.o.wanted && !this.o.wanted(n.kind)) return null;
    if (nature === 'event' && (n.at < this.now() - EVENTS_KEPT_MS || atOrAfter(this.read.get(key)?.dismissed, n.at))) return null;
    if (!was && nature === 'condition' && [...this.kept.values()].filter((x) => x.source === source && x.nature === 'condition').length >= CONDITIONS_MOST) {
      this.o.log(`${source} has ${CONDITIONS_MOST} conditions raised: one more is not kept (${g.key})`);
      return null;
    }
    this.kept.set(key, n);
    // Since when it is true, where its source does not say: remembered past the part that raised it.
    const sinceWas = this.since.get(key);
    if (nature === 'condition' && g.at === undefined) this.since.set(key, n.at);
    else this.since.delete(key);
    this.prune();
    // Older than the most kept: let go of as it came, and not said.
    if (!this.kept.has(key)) return null;
    this.tell({ kind: 'raised', notification: n, fresh });
    if (nature === 'event' || was?.nature === 'event' || this.since.get(key) !== sinceWas) this.write();
    return n;
  }

  /**
   * One taken away by its source, its fact over: false where the list has none of that key, raised in that workspace
   * (null: in none). A condition true again later is another, said anew.
   */
  withdraw(source: string, workspace: string | null, key: string): boolean {
    return this.remove(notificationKey(source, workspace, key));
  }

  /**
   * Several taken away at once: a source's (its component turned off), a workspace's (by its id; null: those of none),
   * of one nature (a workspace closed, a part closed: what was true there is no longer known to be), or any of these
   * together. With nothing said, none: the whole list is never emptied by a slip. `unknown`: they are not over, only
   * no longer known to be true (a part closed): raised again, a condition is the one it was.
   */
  withdrawAll(o: { source?: string; workspace?: string | null; nature?: NotificationKept['nature']; unknown?: boolean }): number {
    if (o.source === undefined && o.workspace === undefined) return 0;
    const gone = [...this.kept.values()].filter((n) => (o.source === undefined || n.source === o.source) && (o.workspace === undefined || (n.about?.workspace ?? null) === o.workspace) && (o.nature === undefined || n.nature === o.nature));
    for (const n of gone) this.remove(n.key, { unknown: o.unknown });
    return gone.length;
  }

  /**
   * One taken out of the list by its key there: false where it has none. `unknown`: not over, only no longer known
   * to be true, so that since when it was is remembered.
   */
  remove(key: string, o: { unknown?: boolean } = {}): boolean {
    const forgot = !o.unknown && this.since.delete(key);
    const was = this.kept.get(key);
    if (!was) {
      if (forgot) this.write();
      return false;
    }
    this.kept.delete(key);
    this.tell({ kind: 'withdrawn', notification: was });
    if (was.nature === 'event' || forgot) this.write();
    return true;
  }

  /** A workspace taken off the device: all that was raised in it, and what was made of it, forgotten. */
  forgetWorkspace(workspace: string): void {
    this.withdrawAll({ workspace });
    let changed = false;
    for (const key of [...this.read.keys(), ...this.since.keys()]) {
      if (key.split(':', 2)[1] !== workspace) continue;
      if (this.read.delete(key)) changed = true;
      if (this.since.delete(key)) changed = true;
    }
    if (changed) this.write();
  }

  /**
   * Seen by the person (1114 §2, §4: the list opened, the thing itself looked at): these events are no longer new.
   * Returns those that were.
   */
  seen(keys: readonly string[]): string[] {
    const now_ = this.now();
    const now: string[] = [];
    for (const key of new Set(keys)) {
      const was = this.read.get(key);
      const n = this.kept.get(key);
      if (n?.nature !== 'event' || atOrAfter(was?.seen, n.at)) continue;
      // Never before its fact, whose time may be a little ahead of this clock.
      this.read.set(key, { ...was, seen: Math.max(now_, n.at) });
      now.push(key);
    }
    if (now.length) this.readChanged(now, 'seen');
    return now;
  }

  /**
   * Dismissed by the person (1114 §6): an event is gone, and not raised again; a condition leaves the mark and the
   * bar and stays in the list while it is true (one true again later is said anew). False where the list has none of
   * that key.
   */
  dismiss(key: string): boolean {
    const n = this.kept.get(key);
    if (!n) return false;
    const at = Math.max(this.now(), n.at);
    const was = this.read.get(key);
    this.read.set(key, n.nature === 'event' ? { seen: was?.seen ?? at, dismissed: at } : { ...was, dismissed: at });
    if (n.nature === 'event') {
      this.kept.delete(key);
      this.tell({ kind: 'withdrawn', notification: n });
    }
    this.readChanged([key], 'dismissed');
    return true;
  }

  /**
   * What another device of the person's says they made of these keys (1113 §3), taken in: the later of each, so an
   * event dismissed there is gone here. Returns the keys it changed anything of.
   */
  takeRead(entries: unknown): string[] {
    const changed = this.mergeRead(entries);
    if (changed.length) this.readChanged(changed, 'taken');
    return changed;
  }

  /** What the person has made of each key, as this device has it: for their other devices to take. */
  readState(): ReadEntries {
    this.prune();
    return Object.fromEntries([...this.read].map(([key, e]) => [key, { ...e }]));
  }

  /** The list as who shows it is given it (1114): each with whether it is new, or was dismissed while true. */
  listed(): NotificationListed[] {
    return this.current().map((n) => {
      const r = this.read.get(n.key);
      // Seen, or dismissed, is the fact of that time: a later one under its key is news again.
      if (n.nature === 'event') return atOrAfter(r?.seen, n.at) ? n : { ...n, unseen: true as const };
      // The one that was true when it was dismissed: true again later, it is said anew.
      return atOrAfter(r?.dismissed, n.at) ? { ...n, dismissed: true as const } : n;
    });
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

  private readChanged(keys: string[], by: 'seen' | 'dismissed' | 'taken'): void {
    this.tell({ kind: 'read', keys, by });
    this.write();
  }

  /**
   * Entries taken into what is remembered, the later of each, those not yet thirty days old, none far ahead of now
   * (a time long to come would dismiss what is not yet true; a clock a little ahead is another device's); an event here
   * that they say was dismissed goes. Returns the keys changed; writes and tells nothing of them itself.
   */
  private mergeRead(entries: unknown): string[] {
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return [];
    const now = this.now();
    const since = now - EVENTS_KEPT_MS;
    const notAfterNow = (t: number | undefined) => (t === undefined ? undefined : this.notFarAhead(t));
    const changed: string[] = [];
    for (const [key, given] of Object.entries(entries as Record<string, unknown>)) {
      const e = (given ?? {}) as ReadEntry;
      const was = this.read.get(key);
      const seen = later(was?.seen, notAfterNow(when(e.seen)));
      const dismissed = later(was?.dismissed, notAfterNow(when(e.dismissed)));
      if (seen === was?.seen && dismissed === was?.dismissed) continue;
      const next: ReadEntry = { ...(seen !== undefined ? { seen } : {}), ...(dismissed !== undefined ? { dismissed } : {}) };
      if (lastOf(next) < since) continue;
      this.read.set(key, next);
      changed.push(key);
      const n = this.kept.get(key);
      if (n?.nature === 'event' && atOrAfter(dismissed, n.at)) {
        this.kept.delete(key);
        this.tell({ kind: 'withdrawn', notification: n });
      }
    }
    return changed;
  }

  /** A time as given, unless more than ten minutes ahead of this device's clock: then now. */
  private notFarAhead(t: number): number {
    const now = this.now();
    return t > now + AHEAD_MS ? now : t;
  }

  /**
   * Events past thirty days, and the oldest past the most kept, let go of without a word: they were said. And what
   * was made of a key, as long after, or past the most remembered; and since when conditions no longer in the list
   * were true, past the most remembered.
   */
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
    [...this.read].sort((a, b) => lastOf(b[1]) - lastOf(a[1])).forEach(([key, e], i) => {
      if (lastOf(e) < since || i >= READ_MOST) {
        this.read.delete(key);
        changed = true;
      }
    });
    const idle = [...this.since].filter(([key]) => !this.kept.has(key)).sort((a, b) => b[1] - a[1]);
    for (const [key] of idle.slice(SINCE_MOST)) {
      this.since.delete(key);
      changed = true;
    }
    if (changed) this.write();
  }

  /** The events and what was made of them written, after the write before it: as they stand then. */
  private write(): void {
    const file = this.o.file;
    if (!file || this.queued) return;
    this.queued = true;
    this.writing = this.writing.then(async () => {
      this.queued = false;
      const events = [...this.kept.values()].filter((n) => n.nature === 'event').sort((a, b) => a.at - b.at);
      try {
        await writeAtomic(file, `${JSON.stringify({ format: 1, events, read: Object.fromEntries(this.read), since: Object.fromEntries(this.since) })}\n`);
      } catch (e) {
        this.o.log(`the notifications could not be kept: ${(e as Error).message}`);
      }
    });
  }
}
