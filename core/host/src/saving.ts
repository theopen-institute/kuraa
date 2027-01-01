// Saving (0037, 0066, 0069, 0077, 0082, 0097, 0136): a room's text written to its file by the device that leads it,
// committed with its people as co-authors (onto its own branch by its ref, where another is checked out), tried again
// with a growing wait when it fails, kept for the next start while it cannot be written, and committed by the next
// host where one stopped between the two.
import { isUtf8 } from 'node:buffer';
import { lstat, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type FeatureView, type Relay, type RoomMessage } from '@kuraa-writer/session/server';
import { workspacePath, type ParsedDocument } from '@kuraa-writer/kernel';
import type { Committer } from './committer.js';
import { withTrailers } from './committer.js';
import { HttpError } from './base/errors.js';
import { isThereAsync, isFolder, readNoFollow, writeAtomic, writeAtomicOver } from './base/files.js';
import { blobId } from './git.js';
import { pausedBecause, type GitState } from './git-state.js';
import type { Turn } from './base/serial.js';
import { FOLDER_AWAY } from './workspace-folder.js';
import type { HostPorts } from './host-ports.js';
import { AUTOSAVE_TRAILER, VERSION_OF_TRAILER, describeEdit, oneLine } from './messages.js';
import { nothingWritten } from './nothing-written.js';
import type { RoomCache, Unsaved } from './room-cache.js';
import { leads, stopTimers, type RoomRecord, type RoomTable } from './room-records.js';

/** How soon a room's file is written once more where git was writing the folder (flushNow). */
const WRITING_RETRY_MS = 100;

/** What saving is given of the host's own: its rooms and relay, what they hold, and the parts it asks to close, merge and commit. */
export interface SavingPort {
  closed(): boolean;
  rooms(): RoomTable;
  relay(): Relay;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  broadcast(rec: RoomRecord, message: RoomMessage): void;
  featureView(rec: RoomRecord): FeatureView | null;
  parsedOf(rec: RoomRecord, doc: ReturnType<RoomRecord['type']['parse']>['doc']): ParsedDocument;
  widened(rec: RoomRecord): string | null;
  keepAside(turn: Turn, rec: RoomRecord, space: string): Promise<void>;
  folderGone(turn: Turn, rec: RoomRecord): Promise<void>;
  /** Where a room's file went in the file browser, where that can be told (room-closing.ts, 0800). */
  movedOutside(rec: RoomRecord): Promise<string | null>;
  branchGone(turn: Turn, rec: RoomRecord, text: string): Promise<void>;
  /** A room looked at against its file, here gone (outside.ts). */
  checkOutside(turn: Turn, rec: RoomRecord): Promise<void>;
  saveBeside(rec: RoomRecord, content: string | Buffer): Promise<string>;
  applyOutside(turn: Turn, rec: RoomRecord, text: string, quiet?: boolean): Promise<void>;
  roomCache(): RoomCache;
  commits(): Committer;
  /** Where git was when last looked at (follow-git.ts). */
  gitState(): GitState;
}

/** Rooms saved. */
export class Saving {
  constructor(private readonly host: Pick<HostPorts, 'resolvePath' | 'log' | 'readGitState' | 'folder' | 'peers' | 'spaceForNewFile' | 'peerRooms' | 'textAt' | 'refFor' | 'commitPaths' | 'flushNow' | 'features' | 'commitSoon' | 'commitRoom' | 'commitNow' | 'commitIntoSpace' | 'typeFor' | 'timings' | 'serial' | 'relPath' | 'git' | 'filesChanged' | 'checkGit' | 'placeNew' | 'createFiles' | 'readPathBytes'>, private readonly port: SavingPort) {}

  /**
   * Serialize the room to its file if the text changed. Only onto the branch the
   * room is for, and not while git is in the middle of an operation: then the
   * edits wait in the room. Before writing, the file is read: if someone changed
   * it since it was last seen (and the watcher missed it), that change is merged
   * in first, or kept beside it. Only by the device that leads the room's
   * session (0077): the others never write the file from the room.
   */
  async flushNow(turn: Turn, rec: RoomRecord, at?: GitState): Promise<void> {
    stopTimers(rec, ['flush']);
    if (!rec.dirty || !leads(rec) || rec.gone) return;
    // The workspace's folder not there (its disk taken away, 0821): nothing written into what is in its place, nor its
    // room taken for one whose folder was deleted; kept (its journal, or the room cache), tried again, and said. Asked
    // before git's state, which a folder gone leaves unread or paused, and so unsaid.
    if (!(await this.host.folder.here())) {
      const e = new HttpError(503, FOLDER_AWAY);
      this.saveFailed(rec, e);
      throw e;
    }
    const st = at ?? (await this.host.readGitState());
    if (pausedBecause(st) || st.branch !== rec.branch) {
      // Kept for later: committed onto its own branch (commitNow), or written when git is done.
      if (!rec.session) await this.saveUnsaved(rec);
      if (st.branch !== this.port.gitState().branch || st.operation !== this.port.gitState().operation || st.format !== this.port.gitState().format) void this.host.checkGit();
      return;
    }
    // Opened for a space's readers, its file read by others now: what it holds is kept in that space, never written here.
    const space = this.port.widened(rec);
    if (space) return this.port.keepAside(turn, rec, space);
    let abs: string;
    let disk: Buffer | null;
    try {
      abs = this.host.resolvePath(rec.path);
      disk = (await isThereAsync(abs)) ? await readNoFollow(abs) : null;
    } catch (e) {
      this.saveFailed(rec, e);
      throw e;
    }
    // Gone while git writes the folder (a branch switched outside the app): looked at again in a moment.
    const deleted = !disk && !rec.draft;
    if (deleted && st.writing) return this.flushAgain(rec);
    // Its folder renamed or deleted outside the app, or the file moved in the file browser to where it is found (0800):
    // gone, not to be made again there (folderGone).
    if (deleted && (!isFolder(dirname(abs)) || (await this.port.movedOutside(rec)))) return this.port.folderGone(turn, rec);
    // Deleted, its folder still there (1000 A3): what the room holds and its files do not is written, and the file with
    // it, and said.
    const restored = deleted && (await this.holdsUnwritten(rec));
    const notText = !!disk && !isUtf8(disk);
    if (disk && !notText && blobId(disk.toString('utf8')) !== rec.lastHash) {
      // Changed by git, writing the folder now (a branch switched outside the app, HEAD not moved with the file yet):
      // not an edit made outside, nor to be written over; looked at again in a moment (outside.ts, checkOutside).
      if (st.writing) return this.flushAgain(rec);
      // Changed outside the app since it was last seen: merged in first (applyOutside writes the result).
      return this.port.applyOutside(turn, rec, disk.toString('utf8'));
    }
    // Made something that is not text outside the app: keep that beside it, and write the room.
    if (notText) await this.port.saveBeside(rec, disk!);
    // The room as written: its text, and how far its edits go (for devices moving to another session: rooms.ts).
    const sv = this.port.relay().stateVector(rec.room);
    const doc = this.port.current(rec);
    // What features keep in the room, as it is with this document (0082).
    const view = this.port.featureView(rec);
    const text = rec.type.serialize(doc, rec.previous);
    rec.editsTaken();
    if (text !== rec.previous.text || notText || restored) {
      // A draft's file is made now (0097): in its folder's space where that is one (as POST /api/files makes one).
      const making = rec.draft && !(await isThereAsync(abs));
      // Nothing written in it yet (0682): its id (0182) and a title typed and taken away again are not, nor its folder's
      // template untouched; it stays a draft, no file made, until something is.
      if (making && !notText && nothingWritten(rec.type, text, rec.begun ?? (await this.host.features.draftText(rec.path))?.text ?? '')) return;
      if (making) rec.madeIn(this.host.peers ? await this.host.peers.spaceForNew(rec.path) : null);
      try {
        if (making) await mkdir(dirname(abs), { recursive: true });
        // Noted first: a host stopped between this write and its commit leaves the file for the next to commit (0136).
        await this.port.roomCache().markWritten(rec);
        // What it wrote over, the moment before: where that is not what was read above, something wrote the file
        // meanwhile (an editor, a sync program), between the look and the write. Kept beside, never lost (0809).
        const over = await writeAtomicOver(abs, text);
        if (over && !(disk && over.equals(disk))) await this.port.saveBeside(rec, over);
        if (making) {
          rec.fileMade();
          this.host.filesChanged([rec.path], { rooms: true });
          // Named at the top of an arranged folder (0306), so it stays there when it is given a title. Not waited for:
          // this runs in the workspace's turn, where the order's commit takes its turn after.
          void this.host.placeNew([rec.path]);
          // So are the files its text began with, copied (1142): shown as those they are copies of until then.
          void this.copyBegun(rec, text).catch((e: unknown) => this.host.log(`could not copy the files ${rec.path} began with: ${(e as Error).message}`));
        }
      } catch (e) {
        // Not written (on Windows another program may hold the file): the edits wait, and it is tried again.
        rec.edited();
        this.saveFailed(rec, e);
        throw e;
      }
      const flushedAt = rec.written(text);
      this.port.broadcast(rec, { type: 'flushed', at: flushedAt, hash: rec.lastHash });
      if (restored) {
        this.port.broadcast(rec, { type: 'outside-change', at: flushedAt, merged: false, restored: true });
        this.host.filesChanged([rec.path], { rooms: true });
        this.host.log(`${rec.path} was deleted outside the app with edits not yet written: written again, with them`);
      }
      // Committed after the usual wait, even if a commit made meanwhile let go of the one set for it.
      if (!rec.timers.commit) this.host.commitSoon(rec.room);
      void this.host.features.emit('save', { path: rec.path, text });
    }
    // This person's own files kept with edits not written when the host last stopped, where no feature seeded the room from
    // them (one off now): written as they were, never lost (0082).
    if (rec.keptCompanions) {
      const me = this.host.features.person();
      for (const [c, kept] of Object.entries(rec.keptCompanions)) {
        if (!me || !c.includes(`/@${me}`)) continue;
        if (kept === null) await this.host.features.removeOwn(c);
        else {
          await mkdir(dirname(this.host.resolvePath(c)), { recursive: true });
          await writeAtomic(this.host.resolvePath(c), kept);
        }
        rec.companions.add(c);
        rec.toCommit();
      }
      rec.keptCompanionsUsed();
    }
    // What features keep in the room, beside the document (0082): from the same document, into the same commit.
    if (view) {
      try {
        const written = await this.host.features.writeRoom(turn, rec.path, rec.type, doc, rec.previous, view, rec.mine);
        for (const c of written) rec.companions.add(c);
        if (written.length) {
          rec.toCommit();
          await this.port.roomCache().markWritten(rec);
          if (!rec.timers.commit) this.host.commitSoon(rec.room);
        }
      } catch (e) {
        // Tried again at the next save: the document's own text is written.
        rec.edited();
        this.host.log(`could not write what features keep beside ${rec.path}: ${(e as Error).message}`);
      }
    }
    rec.fileHolds(sv);
    if (!rec.session) rec.stateWritten();
    // The file holds the room as it was read; what came since (it is dirty again) kept from here, on what was written (0809).
    const again = rec.dirty && rec.session ? {
      head: { key: rec.key, path: rec.path, branch: rec.branch, typeId: rec.type.id, typeVersion: rec.type.version, text: rec.previous.text, lastHash: rec.lastHash, baseCommit: rec.baseCommit },
      state: () => this.port.relay().diff(rec.room, new Uint8Array()),
    } : undefined;
    await this.port.roomCache().removeUnsaved(rec.key, again);
  }

  /** The files a draft began with (1142: its folder's template's pictures) made its own, now it has a file: those its text still names. */
  private async copyBegun(rec: RoomRecord, text: string): Promise<void> {
    const named = new Set((rec.type.references?.(text) ?? []).map((r) => workspacePath(rec.path, r.target)));
    const copies: { path: string; bytes: Uint8Array }[] = [];
    for (const f of rec.begunFiles) if (named.has(f.path) && !(await isThereAsync(this.host.resolvePath(f.path)))) copies.push({ path: f.path, bytes: await this.host.readPathBytes(f.from) });
    if (copies.length) await this.host.createFiles(copies, { message: `Copy the files ${rec.path} began with` });
  }

  /** A room's file written in a moment, git writing the folder now. */
  private flushAgain(rec: RoomRecord): void {
    rec.timers.flush = setTimeout(() => void this.host.serial((turn) => this.host.flushNow(turn, rec)).catch((e) => this.host.log(`flush failed: ${e}`)), WRITING_RETRY_MS);
  }

  async commitRoom(rec: RoomRecord, message?: string): Promise<string | null> {
    // A named version of a room another device leads: made there, where its text is written (0077).
    if (message !== undefined && !leads(rec) && this.host.peerRooms) return this.host.peerRooms.askVersion(rec.room, message);
    return this.host.serial(async (turn) => {
      // Where git is, read once for the write and the commit (0613 2H): nothing here moves it between the two.
      const at = await this.host.readGitState();
      await this.host.flushNow(turn, rec, at);
      return this.host.commitNow(turn, rec, message, at);
    });
  }

  /**
   * Commit the room's file, with each contributor since the last commit as
   * co-author. A room for a branch that is no longer checked out is committed
   * onto that branch by its ref alone (commitToBranch), never onto another's.
   * Nothing is committed while git is in the middle of an operation. `at`: where git is, as its caller has just read it.
   */
  async commitNow(turn: Turn, rec: RoomRecord, message?: string, at?: GitState): Promise<string | null> {
    // Committed by the device that leads the room's session (0077); a named version is asked of it (commitRoom).
    if (!leads(rec) || rec.gone) return null;
    const st = at ?? (await this.host.readGitState());
    if (pausedBecause(st)) return null;
    // Opened for a space's readers, its file read by others now: never committed for them (keepAside).
    const space = st.branch === rec.branch ? this.port.widened(rec) : null;
    if (space) {
      await this.port.keepAside(turn, rec, space);
      return null;
    }
    stopTimers(rec, ['commit', 'max', 'retry']);
    rec.editingTaken();
    // Nothing written since the file was last known to be committed: nothing to commit (and no git to run for it). Those
    // who touched the room changed nothing (an edit undone, an update sent as it opened): no longer credited with a change.
    if (message === undefined && st.branch === rec.branch && !rec.dirty && !rec.uncommitted && rec.committedHash === rec.lastHash && !rec.companions.size) {
      rec.contributors.clear();
      return null;
    }
    // Another branch's room with nothing new in it since it was committed onto that branch: nothing to commit, even
    // where the branch has since been deleted (its commit would fail, and with it every sync: commitAll).
    if (st.branch !== rec.branch && !rec.dirty && !rec.uncommitted && !rec.companions.size) return null;
    // Companions written from the room's state go into the same commit (0082).
    const companions = [...rec.companions];
    // Who is credited with it, as it is taken (1000 A16): one whose first edit comes while it is made is the next's.
    const taken = [...rec.contributors];
    const people = taken.map(([, u]) => u);
    // A named version names its document, so History finds it where its commit is empty (0922).
    const extra = message === undefined ? [AUTOSAVE_TRAILER] : [`${VERSION_OF_TRAILER}: ${oneLine(rec.path)}`];
    // A named version is a commit of its own, even where the autosave took every edit before it (0922): History shows
    // it by its name, at the state it names, and nothing already made is rewritten (0026).
    const always = message !== undefined;
    let committed: string | null;
    let text = message;
    try {
      // Its file, or its folder, since renamed or deleted outside the app: no commit of its file taken away as an edit;
      // what it wrote is kept (1000 A3). Still open after (git writing the folder, the folder away): tried again.
      if (st.branch === rec.branch && !rec.draft && !(await isThereAsync(this.host.resolvePath(rec.path)))) {
        await this.port.checkOutside(turn, rec);
        if (!rec.gone && !rec.timers.commit) this.host.commitSoon(rec.room);
        return null;
      }
      if (st.branch === rec.branch) {
        // A named version says what it is; otherwise say what changed, and mark it as a save the host made.
        if (text === undefined) {
          const before = await this.host.textAt(this.host.refFor(rec.path), rec.path);
          const beside = this.host.features.describe(await Promise.all(companions.map(async (c) => {
            const abs = this.host.resolvePath(c);
            return { path: c, before: await this.host.textAt(this.host.refFor(c), c), after: (await isThereAsync(abs)) ? await readFile(abs, 'utf8') : null };
          })));
          text = describeEdit(rec.type, rec.path, before, rec.previous.text, people.map((u) => u.name), beside);
        }
        // Made just now in a folder fewer read: committed into its space (0069), never onto the workspace's own branch, with
        // what features keep beside it, new with it (0082). Known so until that commit is made: one tried again after a
        // failure (git's index locked, the disk full) goes there too, not where a file in no space goes.
        const space = rec.madeInSpace;
        committed = space ? await this.host.commitIntoSpace(turn, space, [rec.path, ...companions], withTrailers(text, people, extra), [], [], { at: st, always }) : await this.host.commitPaths(turn, [rec.path, ...companions], text, people, extra, { at: st, always });
        rec.madeCommitted();
        for (const c of companions) rec.companions.delete(c);
      } else {
        const now = rec.type.serialize(this.port.current(rec), rec.previous);
        // Its branch deleted outside the app (git branch -D): nothing to commit onto. What is new in it is kept on the
        // branch checked out, beside where the file was, and the room closed, its people sent there (branchGone).
        if (!(await this.host.git.commitAt(`refs/heads/${rec.branch}`))) {
          if (now === rec.previous.text && !rec.uncommitted && !companions.length) {
            rec.editsTaken();
            return null;
          }
          await this.port.branchGone(turn, rec, now);
          return null;
        }
        if (text === undefined) {
          const before = await this.host.textAt(`refs/heads/${rec.branch}`, rec.path);
          text = describeEdit(rec.type, rec.path, before, now, people.map((u) => u.name));
        }
        // Never for more readers than it was opened for, or made for (0066): its space's, whatever its branch has now.
        const opened = { space: rec.madeInSpace ?? rec.openedIn, at: st, always };
        committed = await this.port.commits().commitToBranch(rec.branch, rec.path, now, withTrailers(text, people, [...extra, ...(await this.port.commits().trailersHere())]), opened);
        rec.fileSeen(now);
        rec.editsTaken();
        // This person's own files written from the room before the branch was switched (0082): onto its branch too, and
        // put back as the branch checked out has them.
        for (const c of companions) {
          const abs = this.host.resolvePath(c);
          const own = (await isThereAsync(abs)) ? await readFile(abs, 'utf8') : null;
          if (own !== null) committed = (await this.port.commits().commitToBranch(rec.branch, c, own, withTrailers(text, people, [...extra, ...(await this.port.commits().trailersHere())]), { ...opened, always: false })) ?? committed;
          if (await this.host.git.has(`HEAD:${c}`)) await this.host.git.checkoutFiles('HEAD', [c]);
          else await this.host.features.removeOwn(c);
          rec.companions.delete(c);
        }
      }
    } catch (e) {
      this.saveFailed(rec, e);
      throw e;
    }
    this.saveRecovered(rec);
    rec.allCommitted();
    await this.port.roomCache().unmarkWritten(rec);
    // On the branch checked out, the file is now as committed (a commit, or nothing to commit).
    if (st.branch === rec.branch) rec.knownCommitted();
    if (!committed) {
      // Written and found as committed, and nothing new since: nobody changed it, so nobody is credited with the next change.
      if (st.branch === rec.branch && !rec.dirty) rec.contributors.clear();
      if (rec.session) this.host.peerRooms?.committed(rec.room);
      return null;
    }
    for (const [k] of taken) rec.contributors.delete(k);
    // The text written last, as the room was then: what the commit holds (0246, said with it to the others).
    const committedAt = rec.commitMade(committed, st.branch === rec.branch);
    this.port.broadcast(rec, { type: 'committed', at: committedAt, commit: committed, message: text });
    // The devices in the session (and any other with the file open) hear of it: the next to lead builds on it.
    if (rec.session) this.host.peerRooms?.committed(rec.room);
    return committed;
  }

  /**
   * Flush and commit every open room: each of them, even if one fails (the first failure is thrown after). Not that
   * of a room for another branch: what is brought in or synced is not held up by it (said, and tried again: saveFailed).
   */
  async commitAll(turn: Turn, message?: string): Promise<void> {
    const branch = (await this.host.readGitState()).branch;
    let failed: unknown = null;
    for (const rec of [...this.port.rooms().values()]) {
      try {
        // Read once for each room's write and commit (0613 2H): afresh for the next, as git may be busy by then.
        const at = await this.host.readGitState();
        await this.host.flushNow(turn, rec, at);
        await this.host.commitNow(turn, rec, message, at);
      } catch (e) {
        if (rec.branch !== branch) continue;
        failed ??= e;
      }
    }
    if (failed) throw failed;
  }

  /** Commit a room after a wait (the usual one, or `ms`). */
  commitSoon(name: string, ms = this.host.timings.idleCommitMs): void {
    const rec = this.port.rooms().named(name);
    if (!rec || (!rec.uncommitted && !rec.dirty) || this.port.closed()) return;
    if (rec.timers.commit) clearTimeout(rec.timers.commit);
    rec.timers.commit = setTimeout(() => void this.host.commitRoom(rec).catch((e) => this.host.log(`commit failed: ${e}`)), ms);
  }

  /**
   * A write or commit did not go through (another program has git's index
   * locked, a file cannot be written): the edits stay in the room, it is tried
   * again after a wait that grows, and people are told.
   */
  private saveFailed(rec: RoomRecord, e: unknown): void {
    const wait = Math.min(1000 * 2 ** (rec.saveFailed() - 1), 60_000);
    const msg = e instanceof Error ? e.message : String(e);
    this.host.log(`saving ${rec.path} failed (${msg.split('\n')[0]}); trying again in ${Math.round(wait / 1000)}s`);
    if (this.port.closed()) return;
    if (rec.timers.retry) clearTimeout(rec.timers.retry);
    rec.timers.retry = setTimeout(() => void this.host.commitRoom(rec).catch(() => undefined), wait);
    const why = /index\.lock|\.lock'?: File exists/i.test(msg) ? 'another program is using git in this folder'
      : e instanceof HttpError ? msg
        : /EACCES|EPERM|EBUSY|EROFS|ENOSPC/.test(msg) ? 'the file could not be written'
          : 'something went wrong';
    const file = rec.path.slice(rec.path.lastIndexOf('/') + 1);
    this.port.broadcast(rec, { type: 'save-status', at: new Date().toISOString(), state: 'failing', message: `Could not save ${file} just now (${why}). Your edits are kept, and Kuraa will try again.` });
  }

  private saveRecovered(rec: RoomRecord): void {
    if (!rec.failures) return;
    rec.saveRecovered();
    this.port.broadcast(rec, { type: 'save-status', at: new Date().toISOString(), state: 'ok', message: 'Saving again: everything is saved.' });
  }

  /**
   * Write this host's person's own files from a room another device leads
   * (0082): the leader writes the document, and its own person's files; each
   * person's are their own device's to write, and to commit, as their own.
   */
  async writeOwn(turn: Turn, rec: RoomRecord, leaving = false): Promise<void> {
    stopTimers(rec, ['own']);
    // (Leaving a session another device led: this device no longer in it, so it "leads" its room, but wrote nothing of it.)
    if ((leads(rec) && !leaving) || !this.host.features.keepsRoomState()) return;
    const st = await this.host.readGitState();
    if (pausedBecause(st) || st.branch !== rec.branch) return;
    const doc = this.port.current(rec);
    const view = this.port.featureView(rec);
    if (!view) return;
    const parsed = this.port.parsedOf(rec, doc);
    const before = new Map<string, string | null>();
    // eslint-disable-next-line kuraa/read-not-absent -- commit message only
    for (const c of await this.host.features.ownFilesOf(rec.path)) before.set(c, await readFile(this.host.resolvePath(c), 'utf8').catch(() => null));
    const written = await this.host.features.writeRoom(turn, rec.path, rec.type, doc, parsed, view, rec.mine);
    if (!written.length) return;
    const beside = this.host.features.describe(await Promise.all(written.map(async (c) => ({ path: c, before: before.get(c) ?? null, after: (await isThereAsync(this.host.resolvePath(c))) ? await readFile(this.host.resolvePath(c), 'utf8') : null }))));
    await this.host.commitPaths(turn, written, describeEdit(rec.type, rec.path, parsed.text, parsed.text, [], beside.length ? beside : this.host.features.labelsOf(written)));
  }

  /** Whether a room holds edits its files do not: in its text, or in what features keep beside it (0082). Not told by `dirty`: edits may come to nothing. */
  async holdsUnwritten(rec: RoomRecord): Promise<boolean> {
    return !!(await this.unwritten(rec)) || !!rec.keptCompanions;
  }

  /** What a room holds that its files do not: its text, and its companions' where they differ (0082); null where nothing. */
  private async unwritten(rec: RoomRecord): Promise<{ pending: string; companions?: Record<string, string | null> } | null> {
    const doc = this.port.current(rec);
    const pending = rec.type.serialize(doc, rec.previous);
    // What features keep beside it (0082), as their companions would be written: kept where it differs from the files.
    const view = this.port.featureView(rec);
    let companions: Record<string, string | null> | undefined;
    if (view) {
      const current = new Map<string, string | null>();
      // eslint-disable-next-line kuraa/read-not-absent -- keeps more
      for (const c of await this.host.features.ownFilesOf(rec.path)) current.set(c, await readFile(this.host.resolvePath(c), 'utf8').catch(() => null));
      for (const [c, { text }] of this.host.features.companionTexts(rec.path, rec.type, doc, this.port.parsedOf(rec, doc), view, current, rec.mine)) {
        const now = current.get(c) ?? null;
        // Gone with its document, by a commit (1120): as it was there, it is no edit of anyone's still to be written.
        if (now !== text && !(now === null && text === (await this.lastCommitted(c)))) (companions ??= {})[c] = text;
      }
    }
    return pending === rec.previous.text && !companions ? null : { pending, ...(companions ? { companions } : {}) };
  }

  /** A file's text as the branch last had it, where a commit took it away since; else null. */
  private async lastCommitted(path: string): Promise<string | null> {
    if (await this.host.git.has(`HEAD:${path}`)) return null;
    const last = (await this.host.git.log({ from: ['HEAD'], paths: [path], max: 1 }))[0];
    const before = last && (await this.host.git.commit(last.oid))?.parents[0];
    return before ? this.host.textAt(before, path) : null;
  }

  /** Keep a room's edits not yet written, for the next time the host starts (only while they cannot be written). */
  async saveUnsaved(rec: RoomRecord): Promise<void> {
    if (!rec.dirty || rec.othersToWrite) return;
    const held = await this.unwritten(rec);
    if (!held) return;
    const { pending, companions } = held;
    const entry: Unsaved = { key: rec.key, path: rec.path, branch: rec.branch, typeId: rec.type.id, typeVersion: rec.type.version, lastHash: rec.lastHash, text: rec.previous.text, pending, baseCommit: rec.baseCommit, ...(companions ? { companions } : {}), ...(rec.draft ? { draft: true } : {}), space: rec.openedIn };
    await this.port.roomCache().writeUnsaved(entry);
  }

  /**
   * Commit the files a host before this one wrote from their rooms and did not commit (markWritten), as
   * its rooms' saves are committed: with this person's own beside each (1125), which nothing else would commit once the
   * document is open again. Only on the branch they were written on, and only what is there now
   * as text; a file since deleted is left to whoever deleted it.
   */
  async commitWrittenBefore(turn: Turn): Promise<void> {
    const marks = await this.port.roomCache().writtenMarks();
    if (!marks.length) return;
    const st = await this.host.readGitState();
    // Not in the middle of a git operation: at the next start.
    if (pausedBecause(st)) return;
    for (const mark of marks) {
      let path: string;
      try {
        const raw = JSON.parse(await readFile(mark, 'utf8')) as { path?: unknown; branch?: unknown };
        if (typeof raw.path !== 'string' || typeof raw.branch !== 'string') throw new Error('not a note of a file written');
        // Another branch's: its file is not here to commit. Kept for a start on that branch.
        if (raw.branch !== st.branch) continue;
        path = this.host.relPath(raw.path);
        // Open again already: its room commits it.
        if (this.port.rooms().at(raw.branch, path)) continue;
        const abs = this.host.resolvePath(path);
        const bytes = (await isThereAsync(abs)) && (await lstat(abs)).isFile() ? await readNoFollow(abs) : null;
        if (bytes && isUtf8(bytes)) {
          const text = bytes.toString('utf8');
          const was = await this.host.textAt(this.host.refFor(path), path);
          const own = await this.ownNotCommitted(path);
          if (was !== text || own.length) {
            const message = describeEdit(this.host.typeFor(path), path, was, text, [], this.host.features.describe(own));
            const paths = [path, ...own.map((c) => c.path)];
            // A file made and never committed, in a folder fewer read: into its space, as its room would have (0069).
            const space = was === null ? await this.host.spaceForNewFile(path) : null;
            const commit = space ? await this.host.commitIntoSpace(turn, space, paths, withTrailers(message, [], [AUTOSAVE_TRAILER])) : await this.host.commitPaths(turn, paths, message, [], [AUTOSAVE_TRAILER]);
            if (commit) this.host.log(`${path} was written and not committed when the host last stopped: committed now`);
          }
        }
      } catch (e) {
        // Kept, to try at the next start, unless it is no note at all.
        if (e instanceof SyntaxError || /not a note/.test((e as Error).message)) await rm(mark, { force: true }).catch(() => undefined);
        else this.host.log(`could not commit a file written before the host last stopped: ${(e as Error).message.split('\n')[0]}`);
        continue;
      }
      await rm(mark, { force: true }).catch(() => undefined);
    }
  }
  /** This person's own files beside a document (0082) that are not as they are committed: written, or taken away. */
  private async ownNotCommitted(path: string): Promise<{ path: string; before: string | null; after: string | null }[]> {
    const here = await this.host.features.ownFilesOf(path);
    const me = this.host.features.person();
    const folders = this.host.features.foldersOf(path);
    const committed = me && folders.length ? (await this.host.git.list('HEAD', { recursive: true, paths: folders, mayFail: true })).map((e) => e.path).filter((c) => c.includes(`/@${me}`)) : [];
    const all = await Promise.all([...new Set([...here, ...committed])].map(async (c) => {
      const abs = this.host.resolvePath(c);
      return { path: c, before: await this.host.textAt(this.host.refFor(c), c), after: (await isThereAsync(abs)) ? await readFile(abs, 'utf8') : null };
    }));
    return all.filter((c) => c.before !== c.after);
  }
}
