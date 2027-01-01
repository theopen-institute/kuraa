// A room as the host keeps it (host.ts): one session of a file (0077), its file as last written or seen, its edits
// and waits; and the table of the rooms open here, by file and branch and by their names in the relay.
import { randomBytes } from './base/crypto.js';
import type { DraftBegun } from '@kuraa-writer/host-kit';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import { covers, type PresenceUser } from '@kuraa-writer/session/server';
import type { Mine } from './features.js';
import { blobId } from './git.js';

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

/**
 * What a new room is made from (newRecord): its file as read, and what it keeps from before the host last stopped (its
 * edits, dirty; whether its file changed meanwhile; its companions), or that it is a draft.
 */
export type RecordInit = Pick<RoomRecord, 'key' | 'path' | 'branch' | 'type' | 'baseCommit' | 'previous' | 'lastHash' | 'state'> & {
  dirty?: boolean;
  needsOutsideCheck?: boolean;
  keptCompanions?: Record<string, string | null> | null;
  draft?: boolean;
  begun?: string | null;
  begunFiles?: RoomRecord['begunFiles'];
};

/**
 * A room as the host keeps it: made by newRecord, the one place a room is constructed. What its fields say of the room
 * changes only through its methods (the transitions below), each saying what it means for the room (0831 R1):
 * - dirty: the room holds what its file does not (edited), until that is taken to be written (editsTaken);
 * - uncommitted: its file holds what no commit does (toCommit, written), until committed (allCommitted);
 * - previous and lastHash: its file as last written or seen (fileSeen, written), against which a change on the disk is
 *   told; flushedSv: how far the room's edits went when its text was last known to be the file's (fileHolds);
 * - committedHash: lastHash, where that is known to be the branch's committed version (knownCommitted); lastCommit,
 *   committedSv, and the commits it holds (baseCommit, bases: commitMade, noteBase);
 * - state: a session's to open, or in no session its edits not yet written (stateOpened, stateLeft, stateWritten, stateKept);
 * - session and leading (0077): startSession, joinSession, takeLead, handOver, leaveSession, moveToSession, forked.
 * Its waits (timers), who touched it (contributors), its companions and what this person did (mine) are its modules' own.
 */
export class RoomRecord {
  /** Its key on this host (recordKey): one room for a file on a branch. */
  readonly key: string;
  readonly path: string;
  readonly branch: string;
  readonly type: DocumentType;
  #room = '';
  #generation = newId();
  #session: string | null = null;
  #leading = true;
  /** Its name in the relay: a new one for each session it is in (0077), so nothing of one is ever opened in another. */
  get room(): string {
    return this.#room;
  }
  /** What makes the name new: random, for each session. */
  get generation(): string {
    return this.#generation;
  }
  /**
   * The session the room is in (0077): one Yjs document, started on one device
   * from its file and joined by others, never kept or used again once it ends.
   * Null: in none yet (asked for, and not opened).
   */
  get session(): string | null {
    return this.#session;
  }
  /**
   * Whether this device leads the session: writes its text to the file, commits
   * it, and brings changes from git into it. Always so of a room in no session.
   */
  get leading(): boolean {
    return this.#leading;
  }
  #baseCommit: string | null;
  #bases: string[];
  readonly #basesAt = new Map<string, Uint8Array>();
  /** The newest commit whose text the room holds (where it started, its last commit, or a merge brought in): commits are made on it. */
  get baseCommit(): string | null {
    return this.#baseCommit;
  }
  /** Commits the room has said it holds, newest last (baseCommit among them): a new leader builds on the newest it has. */
  get bases(): readonly string[] {
    return this.#bases;
  }
  /**
   * Of those another device said its room held (0246): its room's state vector then. The room here holds such a
   * commit only once its own state covers that (heldBase): until the edits that brought it in have come here too.
   */
  get basesAt(): ReadonlyMap<string, Uint8Array> {
    return this.#basesAt;
  }
  #flushedSv: Uint8Array | null = null;
  /** The room's state vector when its text was last known to be the file's. */
  get flushedSv(): Uint8Array | null {
    return this.#flushedSv;
  }
  #committedSv: Uint8Array | null = null;
  /** How far the room's edits went in its last commit (`lastCommit`, on the branch checked out): what it proves it wrote (0246). */
  get committedSv(): Uint8Array | null {
    return this.#committedSv;
  }
  #previous: ParsedDocument;
  #lastHash: string;
  /** The file text as last written or seen, parsed. */
  get previous(): ParsedDocument {
    return this.#previous;
  }
  /** The git blob id of the file's text as last written or seen (blobId): a change on the disk is any other. */
  get lastHash(): string {
    return this.#lastHash;
  }
  #state: Uint8Array | null;
  /**
   * A session's state to open (another device's, joined or moved to); in no
   * session, edits not yet written (their text: a new session starts from it, afresh).
   */
  get state(): Uint8Array | null {
    return this.#state;
  }
  #dirty = false;
  #uncommitted = false;
  /** Client edits not yet serialized to the file. */
  get dirty(): boolean {
    return this.#dirty;
  }
  /** Flushed but not committed. */
  get uncommitted(): boolean {
    return this.#uncommitted;
  }

  #handedOnUncommitted = false;
  /**
   * The lead handed on while its file held what this device wrote of it and no commit did (0851: git busy here): the
   * session's, which its next holder commits; not to be committed here beside that (Integrator.integrate).
   */
  get handedOnUncommitted(): boolean {
    return this.#handedOnUncommitted;
  }
  #committedHash: string | null = null;
  /**
   * The hash of the file's text (as `lastHash`) when it was known to be the
   * branch's committed version: committing then has nothing to do. Null: not known.
   */
  get committedHash(): string | null {
    return this.#committedHash;
  }
  contributors = new Map<string, PresenceUser>();
  #editingSince: number | null = null;
  /** Since when it has been edited with no commit taken up (editingStarted): it is committed at most maxCommitMs after. */
  get editingSince(): number | null {
    return this.#editingSince;
  }
  #lastFlushAt: string | null = null;
  /** When it was last written to its file (written). */
  get lastFlushAt(): string | null {
    return this.#lastFlushAt;
  }
  #lastCommitAt: string | null = null;
  #lastCommit: string | null = null;
  /** When its last commit was made here (commitMade). */
  get lastCommitAt(): string | null {
    return this.#lastCommitAt;
  }
  /** Its last commit made here (commitMade). */
  get lastCommit(): string | null {
    return this.#lastCommit;
  }
  #needsOutsideCheck: boolean;
  #failures = 0;
  #usedAt = Date.now();
  #releasing = false;
  /** Its file changed while the host was away, against edits kept from before: looked at as an outside change (outsideChecked). */
  get needsOutsideCheck(): boolean {
    return this.#needsOutsideCheck;
  }
  /** Writes or commits that failed in a row; retried with a growing wait. */
  get failures(): number {
    return this.#failures;
  }
  /** When it was last asked for (Date.now()): the idle rooms used longest ago are closed first. */
  get usedAt(): number {
    return this.#usedAt;
  }
  /** Being let go of: no longer kept open by the relay with no one in it. */
  get releasing(): boolean {
    return this.#releasing;
  }
  #waitingSince: number | null = null;
  /** Since when this device waits to lead it (takeOver): for the commit the room holds to come. */
  get waitingSince(): number | null {
    return this.#waitingSince;
  }
  /** Companions written or removed from the room's state since its last commit (0082): committed with it. */
  companions = new Set<string>();
  #keptCompanions: Record<string, string | null> | null;
  #draft: boolean | undefined;
  /** What a draft's text began with, as a feature gave it (0211: its folder's template, filled in): null where not known (edits kept from before a restart). */
  readonly begun: string | null;
  /** The files that text names, each beside the document and the one it is a copy of (1143): copied as its file is made. */
  readonly begunFiles: DraftBegun['files'];
  #madeInSpace: string | null | undefined;
  #openedIn: string | null;
  #gone: boolean | undefined;
  #marked: boolean | undefined;
  #editedHere = false;
  #handedOn = false;
  /** Companions' text kept with edits not written when the host last stopped: the room's features start from these. */
  get keptCompanions(): Record<string, string | null> | null {
    return this.#keptCompanions;
  }
  /** A new document with no file yet (0097): its file made when there is first something in it. */
  get draft(): boolean | undefined {
    return this.#draft;
  }
  /** Its file just made, in a folder fewer read: committed into that space, not the workspace's own branch (0069). */
  get madeInSpace(): string | null | undefined {
    return this.#madeInSpace;
  }
  /**
   * The space whose readers the room was opened for (null: the workspace's own): it never writes or commits what it
   * holds for more, or other, readers (0066: keepAside).
   */
  get openedIn(): string | null {
    return this.#openedIn;
  }
  /** Closed for good, its file renamed or deleted (closeGone): never written or committed again. */
  get gone(): boolean | undefined {
    return this.#gone;
  }
  /** The lead of its session handed on to another device as the host stops. */
  get handedOn(): boolean {
    return this.#handedOn;
  }
  /** What it holds and its file does not is all other devices', the lead handed on to one of them: nothing for this one to keep. */
  get othersToWrite(): boolean {
    return this.#handedOn && !this.#editedHere;
  }
  /** Noted in the room cache as written and not yet committed (markWritten), for a host that stops before its commit. */
  get marked(): boolean | undefined {
    return this.#marked;
  }
  /** What this host's person did in the room's session (features.ts, Mine): their file is written with this alone. */
  mine: Mine = new Map();
  timers: RoomTimers = {};

  /** A new room, in no session yet (newRecord). */
  constructor(init: RecordInit, workspace: string, openedIn: string | null) {
    this.key = init.key;
    this.path = init.path;
    this.branch = init.branch;
    this.type = init.type;
    this.#baseCommit = init.baseCommit;
    this.#previous = init.previous;
    this.#lastHash = init.lastHash;
    this.#state = init.state;
    this.#dirty = this.#editedHere = init.dirty ?? false;
    this.#needsOutsideCheck = init.needsOutsideCheck ?? false;
    this.#keptCompanions = init.keptCompanions ?? null;
    this.#draft = init.draft;
    this.begun = init.begun ?? null;
    this.begunFiles = init.begunFiles ?? [];
    this.#bases = init.baseCommit ? [init.baseCommit] : [];
    this.#openedIn = openedIn;
    this.#room = roomName(workspace, this);
  }

  /**
   * A commit the room holds now: what it is based on, and among those a new leader may build on. Said by another
   * device (`at`: its room's state vector when it held it), held here only once this room's state covers that (0246):
   * noted, and not yet what the room is based on.
   */
  noteBase(commit: string | null, at: Uint8Array | null = null): void {
    if (!commit) return;
    if (at && this.bases.includes(commit) && !this.basesAt.has(commit)) return;
    if (at) this.#basesAt.set(commit, at);
    else {
      this.#basesAt.delete(commit);
      this.#baseCommit = commit;
    }
    if (this.bases.at(-1) !== commit) this.#bases = [...this.bases.filter((b) => b !== commit), commit].slice(-8);
    for (const b of this.basesAt.keys()) if (!this.bases.includes(b)) this.#basesAt.delete(b);
  }

  /**
   * Taken to be on this commit, as git has it now (a git operation resumed: what it changed in the file is brought in
   * as an outside change). Not noted among the commits it said it holds: nothing was said.
   */
  basedOn(commit: string | null): void {
    this.#baseCommit = commit;
  }

  /** A commit made of it (`onBranch`: on the branch checked out, so of the text it last wrote): built on now. When (lastCommitAt). */
  commitMade(commit: string, onBranch: boolean): string {
    this.noteBase(commit);
    this.#lastCommit = commit;
    this.#committedSv = onBranch ? this.flushedSv : null;
    return (this.#lastCommitAt = new Date().toISOString());
  }

  /** Its file as last written or seen known to be the branch's committed version: committing it has nothing to do. */
  knownCommitted(): void {
    this.#committedHash = this.lastHash;
  }

  /** Whether its file is the branch's committed version no longer known (git moved under it, or this device took its lead). */
  notKnownCommitted(): void {
    this.#committedHash = null;
  }

  // A room's session, and whether this device leads it (0077), change only through these: a room in no session is always
  // led here; one joined or moved to is led by another device, until this one takes it over (takeLead).

  /** A session started here, from the room's file (or edits kept from before): this device leads it. */
  startSession(): void {
    this.#session = newId();
    this.#leading = true;
  }

  /** Another device's session joined: led there, on the commit it holds; the room's text no longer known to be the file's. */
  joinSession(session: string, base: string | null): void {
    this.#session = session;
    this.#leading = false;
    this.#flushedSv = null;
    this.noteBase(base);
  }

  /** This device leads the room's session now (takeOver): waiting for nothing more. */
  takeLead(): void {
    this.#leading = true;
    this.#handedOnUncommitted = false;
    this.#waitingSince = null;
  }

  /** The lead of the room's session handed on (0246): nothing more to write or commit here. */
  handOver(): void {
    this.#leading = false;
    this.#handedOnUncommitted = this.#uncommitted;
    stopTimers(this, ['flush', 'commit', 'max', 'retry']);
    this.#editingSince = null;
  }

  /** The room's session left here (the relay let it go): in none, this device leads the room, its text no longer known to be the file's. */
  leaveSession(): void {
    this.#session = null;
    this.#leading = true;
    this.#handedOnUncommitted = false;
    this.#flushedSv = null;
    this.#waitingSince = null;
    stopTimers(this, ['lead']);
  }

  /**
   * Moved to another device's session of the file (switchRoom): its state to open, led there, on the commit it holds
   * (and only that: the commits held before are this session's no more); nothing here waits to write or commit it. What
   * this person did in the session before is written by now (switchRoom), and nothing they did in this one yet (1125):
   * counted on, what is not in this one would be taken for theirs taken away.
   */
  moveToSession(session: string, state: Uint8Array, base: string | null): void {
    this.#session = session;
    this.#state = state;
    this.#leading = false;
    this.#dirty = false;
    this.#flushedSv = null;
    this.#waitingSince = null;
    stopTimers(this, ['flush', 'commit', 'max', 'lead']);
    this.#editingSince = null;
    this.mine = new Map();
    this.#bases = [];
    this.#basesAt.clear();
    this.noteBase(base);
  }

  /** Its session is now another (a fork: the same document, apart from those this device no longer hears). */
  forked(session: string): void {
    this.#session = session;
  }

  /** Waiting to lead its session (takeOver), since the first time it was asked to. */
  waitToLead(): void {
    this.#waitingSince ??= Date.now();
  }

  /**
   * Waiting to lead its session from now on, whenever it began (0851): what it waits for could not come meanwhile (git
   * busy here, bringing nothing in), so the wait is counted from when it can.
   */
  waitFromNow(): void {
    if (this.#waitingSince !== null) this.#waitingSince = Date.now();
  }

  /** No longer waiting to lead its session (the lead not this device's to take now). */
  notWaitingToLead(): void {
    this.#waitingSince = null;
  }

  /**
   * Its next session given a name of its own (0077: a new generation), as a session is left or moved to another
   * (RoomTable.renew, which keeps the table's names with it).
   */
  renamed(workspace: string): void {
    this.#generation = newId();
    this.#room = roomName(workspace, this);
  }

  /** The room's file as last written or seen is now this text (`parsed`, where it is parsed already): a change on the disk is any other. */
  fileSeen(text: string, parsed: ParsedDocument = this.type.parse(text)): void {
    this.#previous = parsed;
    this.#lastHash = blobId(text);
  }

  /** Its text written to its file (flushNow): the file as last seen, and to be committed. When (lastFlushAt). */
  written(text: string): string {
    this.fileSeen(text);
    this.#uncommitted = true;
    return (this.#lastFlushAt = new Date().toISOString());
  }

  /** The room's text, as of this state vector, is its file's (written, or the file brought into it); null: not known. */
  fileHolds(sv: Uint8Array | null): void {
    this.#flushedSv = sv;
  }

  // The state it keeps (state): a session's to open, or, in no session, its edits not yet written.

  /** Its state given to the relay, a session opened from it (loadRoom): held there now, not kept here. */
  stateOpened(): void {
    this.#state = null;
  }

  /** Its session's state as the relay let it go (onRoomUnloaded): kept for whatever writes it now. */
  stateLeft(state: Uint8Array): void {
    this.#state = state;
  }

  /** What its state held is in its file now (written, or nothing of it to write): let go of. */
  stateWritten(): void {
    this.#state = null;
  }

  /** In no session, a text to keep as its state, to write and to start its next session from (null: its file's own). */
  stateKept(state: Uint8Array | null): void {
    this.#state = state;
  }

  // What the room holds that its file does not (dirty), and what its file holds that no commit does (uncommitted).

  /** Edited (by someone in it, a change merged in, an edit made from outside it): the room holds what its file does not, to be written. */
  edited(): void {
    this.#dirty = true;
    this.#editedHere = true;
  }

  /** Edited on another device, which holds the edit: to be written, by whoever leads the session. */
  editedElsewhere(): void {
    this.#dirty = true;
  }

  /** The lead of its session handed on as the host stops: what other devices type is no longer this one's to write, or to keep. */
  handOn(): void {
    this.#handedOn = true;
  }

  /**
   * What the room holds taken to be written to its file (flushNow, as it serializes it), or found in its file or a
   * commit already: dirty again only by what comes after.
   */
  editsTaken(): void {
    this.#dirty = false;
    this.#editedHere = false;
  }

  /** Left, in a session another device led: what it held is that device's to write, not this one's. */
  editsLeftToLeader(): void {
    this.#dirty = false;
    this.#editedHere = false;
  }

  /** Its file (or a companion of it, 0082) holds what no commit does: to be committed. */
  toCommit(): void {
    this.#uncommitted = true;
  }

  /** What its file holds is in a commit now (one made, or nothing to commit). */
  allCommitted(): void {
    this.#uncommitted = false;
    this.#handedOnUncommitted = false;
  }

  /**
   * Its file put back as committed (`text`), for the branch to move (integrate): what it held, written and not
   * committed, is held in the room as edits to write again, merged with what comes.
   */
  fileRestored(text: string): void {
    this.fileSeen(text);
    this.#dirty = true;
    this.#uncommitted = false;
  }

  /** Closed for good (its file gone, or its branch): nothing of it left to write, commit or keep for a next start. */
  nothingToKeep(): void {
    this.#dirty = false;
    this.#uncommitted = false;
  }

  /** Closed for good, its file renamed or deleted (closeGone): whatever was set going for it finds it so, and writes nothing. */
  closedForGood(): void {
    this.#gone = true;
  }

  // Its file made, and for whose readers (0066, 0069, 0097).

  /** A draft's file made now (0097), in this space (null: the workspace's own): the room is for that space's readers, and its first commit goes there. */
  madeIn(space: string | null): void {
    this.#madeInSpace = this.#openedIn = space;
  }

  /** A draft's file written: a draft no more. */
  fileMade(): void {
    this.#draft = false;
  }

  /** Its file's first commit made (into its space, where it was made in one): new there no more. */
  madeCommitted(): void {
    this.#madeInSpace = null;
  }

  /** Its file moved to another space's readers (null: the workspace's own), by this person: the room is for them now. */
  openedFor(space: string | null): void {
    this.#openedIn = space;
  }

  // Edits kept from before the host last stopped (0082, 0136).

  /** The file as it is now looked at against edits kept from before (applyOutside): not again. */
  outsideChecked(): void {
    this.#needsOutsideCheck = false;
  }

  /** The companions kept from before seeded into its session, or written: not kept apart any more. */
  keptCompanionsUsed(): void {
    this.#keptCompanions = null;
  }

  /** Noted in the room cache (markWritten) as written and not yet committed, or that note taken away (false). */
  noteMarked(marked: boolean): void {
    this.#marked = marked;
  }

  // How long it has been edited, used, and whether its saves fail.

  /** Its first edit since a commit was taken up: committed at most maxCommitMs from now. */
  editingStarted(): void {
    this.#editingSince = Date.now();
  }

  /** A commit taken up (commitNow): the next edit starts the wait for the most a commit waits again. */
  editingTaken(): void {
    this.#editingSince = null;
  }

  /** Asked for again (keepRecord): not let go of, and used now. */
  keptOpen(): void {
    this.#releasing = false;
    this.#usedAt = Date.now();
  }

  /** Used now (its last client gone, or kept for its edits a while): the idle rooms used longest ago close first. */
  used(): void {
    this.#usedAt = Date.now();
  }

  /** Let go of: the relay asked to release its session, with no one in it; closed once that is done. */
  letGo(): void {
    this.#releasing = true;
  }

  /** A write or commit failed again: how many in a row now. */
  saveFailed(): number {
    return ++this.#failures;
  }

  /** A write or commit went through after some failed: none in a row now. */
  saveRecovered(): void {
    this.#failures = 0;
  }
}

/** What a new room starts from, read apart from the queue (Host.prepareRecord). */
export interface PreparedRecord extends Pick<RoomRecord, 'key' | 'path' | 'branch' | 'type' | 'previous' | 'state' | 'baseCommit' | 'lastHash' | 'dirty' | 'needsOutsideCheck' | 'keptCompanions'> {
  draft?: boolean;
  begun?: string | null;
  begunFiles?: RoomRecord['begunFiles'];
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
export function newRecord(init: RecordInit, workspace: string, openedIn: string | null): RoomRecord {
  return new RoomRecord(init, workspace, openedIn);
}

/** Whether this device writes and commits a room: it leads its session, or it is in none (0077). */
export function leads(rec: RoomRecord): boolean {
  return !rec.session || rec.leading;
}

/** Whether the room holds a commit it noted, its state being `vector` (null: not known, so only those noted as held here). */
export function holdsBase(rec: RoomRecord, commit: string, vector: Uint8Array | null): boolean {
  const at = rec.basesAt.get(commit);
  return !at || (!!vector && covers(vector, at));
}

/** The newest commit the room holds (its state being what `vector` gives): what it says it is based on. */
export function heldBase(rec: RoomRecord, vector: () => Uint8Array | null): string | null {
  let v: Uint8Array | null | undefined;
  for (let i = rec.bases.length - 1; i >= 0; i--) {
    const b = rec.bases[i]!;
    if (!rec.basesAt.has(b)) return b;
    if (holdsBase(rec, b, (v ??= vector()))) return b;
  }
  return rec.baseCommit;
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
 *
 * Looked up by a path, as the disk takes it (1000 R4): `fold` is the one function from a path to the room it names, two
 * spellings the disk takes for one file folding the same (namesFoldedBy: case, the form of accents). A room is opened
 * under the disk's spelling (RoomOpening.room); git, the file list, a page or the watcher may give another, and find it.
 */
export class RoomTable {
  private readonly byKey = new Map<string, RoomRecord>();
  private readonly byName = new Map<string, RoomRecord>();
  /** By branch and folded path. */
  private readonly byPath = new Map<string, RoomRecord>();

  /** `fold`: the workspace's disk's (namesFoldedBy); by default, a path is one spelling. */
  constructor(private readonly fold: (path: string) => string = (path) => path) {}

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

  /** The room for a file on a branch, if it has one here: by any spelling the disk takes for it. */
  at(branch: string, path: string): RoomRecord | undefined {
    return this.byKey.get(recordKey(branch, path)) ?? this.byPath.get(recordKey(branch, this.fold(path)));
  }

  /** The room of this name in the relay. */
  named(name: string): RoomRecord | undefined {
    return this.byName.get(name);
  }

  /** Whether a file has a room here, on any branch: by any spelling the disk takes for it. */
  hasPath(path: string): boolean {
    const folded = this.fold(path);
    for (const rec of this.byKey.values()) if (rec.path === path || this.fold(rec.path) === folded) return true;
    return false;
  }

  /** The rooms of a file here, on every branch: by any spelling the disk takes for it. */
  ofPath(path: string): RoomRecord[] {
    const folded = this.fold(path);
    return [...this.byKey.values()].filter((rec) => rec.path === path || this.fold(rec.path) === folded);
  }

  /** The file one beside a draft is to be a copy of, while it is not copied yet (1143: its template's picture); undefined for any other. */
  begunFrom(path: string): string | undefined {
    for (const rec of this.byKey.values()) for (const f of rec.begunFiles) if (f.path === path) return f.from;
    return undefined;
  }

  /** The rooms of the files in a folder (at any depth), on every branch: the folder by any spelling the disk takes for it. */
  under(folder: string): RoomRecord[] {
    const prefix = `${folder.replace(/\/+$/, '')}/`;
    const folded = this.fold(prefix);
    return [...this.byKey.values()].filter((rec) => rec.path.startsWith(prefix) || this.fold(rec.path).startsWith(folded));
  }

  /** A room taken as its file's (on its branch), by its key, its name and its path as the disk takes it. */
  add(rec: RoomRecord): void {
    this.byKey.set(rec.key, rec);
    this.byName.set(rec.room, rec);
    this.byPath.set(recordKey(rec.branch, this.fold(rec.path)), rec);
  }

  /** A room's next session given a name of its own (0077: a new generation), as a session is left or moved to another: its name until now. */
  renew(rec: RoomRecord, workspace: string): string {
    const from = rec.room;
    rec.renamed(workspace);
    this.byName.delete(from);
    this.byName.set(rec.room, rec);
    return from;
  }

  /**
   * A room forgotten here (Host.forget), or closed for good, its file gone (closeGone): by its key and by its name,
   * each only where it is still the room there. A room opened since at the same file (one made again under its
   * name, while this one's closing waited) is another room, and stays.
   */
  forget(rec: RoomRecord): void {
    if (this.byKey.get(rec.key) === rec) this.byKey.delete(rec.key);
    if (this.byName.get(rec.room) === rec) this.byName.delete(rec.room);
    const folded = recordKey(rec.branch, this.fold(rec.path));
    if (this.byPath.get(folded) === rec) this.byPath.delete(folded);
  }
}
