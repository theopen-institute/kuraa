// A room as the host keeps it (host.ts): one session of a file (0077), its file as last written or seen, its edits
// and waits; and the table of the rooms open here, by file and branch and by their names in the relay.
import { randomBytes } from 'node:crypto';
import type { DocumentType, ParsedDocument } from '@kuraa/kernel';
import type { PresenceUser } from '@kuraa/session/server';
import type { Mine } from './features.js';

/** What a room waits to do: write (flush), commit (commit, max), close (drop), try again (retry), lead (lead), write this person's own (own). */
export interface RoomTimers {
  flush?: NodeJS.Timeout;
  commit?: NodeJS.Timeout;
  max?: NodeJS.Timeout;
  drop?: NodeJS.Timeout;
  retry?: NodeJS.Timeout;
  lead?: NodeJS.Timeout;
  own?: NodeJS.Timeout;
}

export interface RoomRecord {
  /** Its key on this host (recordKey): one room for a file on a branch. */
  readonly key: string;
  readonly path: string;
  readonly branch: string;
  readonly type: DocumentType;
  /** Its name in the relay: a new one for each session it is in (0077), so nothing of one is ever opened in another. */
  room: string;
  /** What makes the name new: random, for each session. */
  generation: string;
  /**
   * The session the room is in (0077): one Yjs document, started on one device
   * from its file and joined by others, never kept or used again once it ends.
   * Null: in none yet (asked for, and not opened).
   */
  session: string | null;
  /**
   * Whether this device leads the session: writes its text to the file, commits
   * it, and brings changes from git into it. Always so of a room in no session.
   */
  leading: boolean;
  /** The newest commit whose text the room holds (where it started, its last commit, or a merge brought in): commits are made on it. */
  baseCommit: string | null;
  /** Commits the room has said it holds, newest last (baseCommit among them): a new leader builds on the newest it has. */
  bases: string[];
  /** The room's state vector when its text was last known to be the file's. */
  flushedSv: Uint8Array | null;
  /** The file text as last written or seen, parsed. */
  previous: ParsedDocument;
  /** The git blob id of the file's text as last written or seen (blobId): a change on the disk is any other. */
  lastHash: string;
  /**
   * A session's state to open (another device's, joined or moved to); in no
   * session, edits not yet written (their text: a new session starts from it, afresh).
   */
  state: Uint8Array | null;
  /** Client edits not yet serialized to the file. */
  dirty: boolean;
  /** Flushed but not committed. */
  uncommitted: boolean;
  /**
   * The hash of the file's text (as `lastHash`) when it was known to be the
   * branch's committed version: committing then has nothing to do. Null: not known.
   */
  committedHash: string | null;
  contributors: Map<string, PresenceUser>;
  editingSince: number | null;
  lastFlushAt: string | null;
  lastCommitAt: string | null;
  lastCommit: string | null;
  needsOutsideCheck: boolean;
  /** Writes or commits that failed in a row; retried with a growing wait. */
  failures: number;
  /** When it was last asked for (Date.now()): the idle rooms used longest ago are closed first. */
  usedAt: number;
  /** Being let go of: no longer kept open by the relay with no one in it. */
  releasing: boolean;
  /** Since when this device waits to lead it (takeOver): for the commit the room holds to come. */
  waitingSince: number | null;
  /** Companions written or removed from the room's state since its last commit (0082): committed with it. */
  companions: Set<string>;
  /** Companions' text kept with edits not written when the host last stopped: the room's features start from these. */
  keptCompanions: Record<string, string | null> | null;
  /** A new document with no file yet (0097): its file made when there is first something in it. */
  draft?: boolean;
  /** Its file just made, in a folder fewer read: committed into that space, not the workspace's own branch (0069). */
  madeInSpace?: string | null;
  /**
   * The space whose readers the room was opened for (null: the workspace's own): it never writes or commits what it
   * holds for more, or other, readers (0066: keepAside).
   */
  openedIn: string | null;
  /** Closed for good, its file renamed or deleted (closeGone): never written or committed again. */
  gone?: boolean;
  /** Noted in the room cache as written and not yet committed (markWritten), for a host that stops before its commit. */
  marked?: boolean;
  /** What this host's person did in the room's session (features.ts, Mine): their file is written with this alone. */
  mine: Mine;
  timers: RoomTimers;
}

/** What a new room starts from, read apart from the queue (Host.prepareRecord). */
export interface PreparedRecord extends Pick<RoomRecord, 'key' | 'path' | 'branch' | 'type' | 'previous' | 'state' | 'baseCommit' | 'lastHash' | 'dirty' | 'needsOutsideCheck' | 'keptCompanions' | 'draft'> {
  /** The file's text as read. */
  text: string;
}

/** A room's key on this host: the branch it is for and its file's path. */
export function recordKey(branch: string, path: string): string {
  return `${branch}:${path}`;
}

/** A room's name in the relay, for this session of it (its generation). */
export function roomName(workspace: string, rec: Pick<RoomRecord, 'branch' | 'path' | 'type' | 'generation'>): string {
  return [workspace, rec.branch, rec.path, `${rec.type.id}@${rec.type.version}`, rec.generation].map(encodeURIComponent).join('|');
}

/** A room's key among devices: branch, path and type version (its session is told apart). */
export function roomKey(rec: RoomRecord): string {
  return `${rec.branch}\0${rec.path}\0${rec.type.id}@${rec.type.version}`;
}

/** A new room, in no session yet: `openedIn`, the space whose readers it is opened for (null: the workspace's own). */
export function newRecord(init: Pick<RoomRecord, 'key' | 'path' | 'branch' | 'type' | 'baseCommit' | 'previous' | 'lastHash' | 'state'>, workspace: string, openedIn: string | null): RoomRecord {
  const rec: RoomRecord = {
    ...init,
    room: '',
    generation: newId(),
    session: null,
    leading: true,
    bases: init.baseCommit ? [init.baseCommit] : [],
    flushedSv: null,
    dirty: false,
    uncommitted: false,
    committedHash: null,
    contributors: new Map(),
    editingSince: null,
    lastFlushAt: null,
    lastCommitAt: null,
    lastCommit: null,
    needsOutsideCheck: false,
    failures: 0,
    usedAt: Date.now(),
    releasing: false,
    waitingSince: null,
    companions: new Set(),
    keptCompanions: null,
    openedIn,
    mine: new Map(),
    timers: {},
  };
  rec.room = roomName(workspace, rec);
  return rec;
}

/** Whether this device writes and commits a room: it leads its session, or it is in none (0077). */
export function leads(rec: RoomRecord): boolean {
  return !rec.session || rec.leading;
}

/** A commit the room holds now: what it is based on, and among those a new leader may build on. */
export function noteBase(rec: RoomRecord, commit: string | null): void {
  if (!commit) return;
  rec.baseCommit = commit;
  if (rec.bases.at(-1) !== commit) rec.bases = [...rec.bases.filter((b) => b !== commit), commit].slice(-8);
}

/** These of a room's waits stopped. */
export function stopTimers(rec: RoomRecord, kinds: readonly (keyof RoomTimers)[]): void {
  for (const k of kinds) {
    if (rec.timers[k]) clearTimeout(rec.timers[k]);
    rec.timers[k] = undefined;
  }
}

/** Every wait of a room's stopped. */
export function clearTimers(rec: RoomRecord): void {
  for (const t of Object.values(rec.timers)) if (t) clearTimeout(t);
  rec.timers = {};
}

/** A new session's id, or a room's generation (0077): random. */
export function newId(): string {
  return randomBytes(8).toString('hex');
}

/**
 * The rooms open (or kept warm) here: by key (recordKey: one for a file on a branch), and by their names in the
 * relay, which change with each session a room is in (renamed). Gone through in the order they were opened.
 */
export class RoomTable {
  private readonly byKey = new Map<string, RoomRecord>();
  private readonly byName = new Map<string, RoomRecord>();

  get size(): number {
    return this.byKey.size;
  }

  /** Every room: as the table changes while they are gone through, as a Map's values are. */
  values(): IterableIterator<RoomRecord> {
    return this.byKey.values();
  }

  get(key: string): RoomRecord | undefined {
    return this.byKey.get(key);
  }

  has(key: string): boolean {
    return this.byKey.has(key);
  }

  /** The room for a file on a branch, if it has one here. */
  at(branch: string, path: string): RoomRecord | undefined {
    return this.byKey.get(recordKey(branch, path));
  }

  /** The room of this name in the relay. */
  named(name: string): RoomRecord | undefined {
    return this.byName.get(name);
  }

  /** Whether a file has a room here, on any branch. */
  hasPath(path: string): boolean {
    for (const rec of this.byKey.values()) if (rec.path === path) return true;
    return false;
  }

  /** The rooms of a file here, on every branch. */
  ofPath(path: string): RoomRecord[] {
    return [...this.byKey.values()].filter((rec) => rec.path === path);
  }

  /** A room taken as its file's (on its branch), by its key and its name. */
  add(rec: RoomRecord): void {
    this.byKey.set(rec.key, rec);
    this.byName.set(rec.room, rec);
  }

  /** A room's name in the relay is new (`rec.room`, which was `from`): a session left, or moved to another. */
  renamed(rec: RoomRecord, from: string): void {
    this.byName.delete(from);
    this.byName.set(rec.room, rec);
  }

  /** A room forgotten here (Host.forget): by its key, if it is still the room there, and by its name. */
  forget(rec: RoomRecord): void {
    if (this.byKey.get(rec.key) === rec) this.byKey.delete(rec.key);
    this.byName.delete(rec.room);
  }

  /** A room closed for good, its file gone (Host.closeGone): whatever room is at its key, and its name. */
  remove(rec: RoomRecord): void {
    this.byKey.delete(rec.key);
    this.byName.delete(rec.room);
  }
}
