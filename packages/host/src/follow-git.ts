// Git as others use it in this folder (0037, 0154, 0208): a branch switched or an operation under way outside the app,
// followed: saving paused while git is busy and taken up after, rooms moved to the branch checked out, and what the
// workspace requires of a Kuraa written where this host may write more.
import { mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Relay, RoomMessage } from '@kuraa-writer/session/server';
import { writeAtomic } from './files.js';
import { pausedBecause, type GitState } from './git-state.js';
import type { Host } from './host.js';
import type { RoomRecord, RoomTable } from './room-records.js';
import { FORMAT_FILE, formatText, requiredBy } from './workspaceFormat.js';

/** What following git is given of the host's own: whether it is stopping, its rooms and relay, and a file's room on a branch. */
export interface FollowGitPort {
  closed(): boolean;
  rooms(): RoomTable;
  relay(): Relay;
  broadcast(rec: RoomRecord, message: RoomMessage): void;
  checkOutside(rec: RoomRecord): Promise<void>;
  ensureRecord(path: string): Promise<RoomRecord>;
}

/** Git followed as others move it. */
export class FollowGit {
  constructor(private readonly host: Pick<Host, 'serial' | 'log' | 'readGitState' | 'spaces' | 'features' | 'git' | 'flushNow' | 'commitSoon' | 'filesChanged' | 'commitNow' | 'resolvePath' | 'peers' | 'commitPaths'>, private readonly port: FollowGitPort) {}

  /** Where git was when last looked at. */
  gitState: GitState = { branch: null, operation: null };

  /** The branch rooms are written to: the one checked out when saving last could. */
  onBranch: string | null = null;

  private gitCheck: Promise<void> | null = null;

  /**
   * `.kuraa/format.json` made to require what this host may write (0208), where it does not yet: before it writes
   * anything an older Kuraa would misread, so that one pauses saving rather than misread it. As the host opens a
   * workspace, and when saving starts again there or another branch is checked out; not while saving is paused, nor
   * where this host's person may not change the file. One commit of its own, the same bytes from any device. Call
   * inside serial().
   */
  async ensureFormat(): Promise<void> {
    if (pausedBecause(this.gitState)) return;
    const want = this.host.features.formatWritten();
    if (!want.length) return;
    let was = '';
    try {
      was = await readFile(this.host.resolvePath(FORMAT_FILE), 'utf8');
    } catch {
      // None yet.
    }
    const has = requiredBy(was);
    // One that cannot be read pauses saving (readGitState): never written over.
    if (has === null || want.every((n) => has.includes(n))) return;
    if (this.host.peers && !(await this.host.peers.access(FORMAT_FILE)).canWrite) return;
    try {
      await mkdir(dirname(this.host.resolvePath(FORMAT_FILE)), { recursive: true });
      await writeAtomic(this.host.resolvePath(FORMAT_FILE), formatText([...has, ...want], was));
      await this.host.commitPaths([FORMAT_FILE], `Say what a Kuraa must know to change this workspace: ${want.filter((n) => !has.includes(n)).join(', ')}`);
    } catch (e) {
      this.host.log(`could not write ${FORMAT_FILE}: ${(e as Error).message}`);
    }
  }

  /** Look at where git is, and follow it (followGit). One look at a time; asked again meanwhile, the queued one serves. */
  checkGit(): Promise<void> {
    this.gitCheck ??= this.host.serial(() => this.followGit())
      .catch((e) => this.host.log(`following git failed: ${e}`))
      .finally(() => {
        this.gitCheck = null;
      });
    return this.gitCheck;
  }

  /**
   * Follow git as someone else moved it. In the middle of an operation, or with
   * no branch checked out, pause: edits wait in their rooms, and people are told.
   * When it is done, resume: bring in what it changed, and write what waited.
   * When the branch changed, the old branch's rooms are committed onto it by its
   * ref, and people move to the new branch's version of their file.
   * Call inside serial().
   */
  private async followGit(): Promise<void> {
    if (this.port.closed()) return;
    const was = this.gitState;
    const st = await this.host.readGitState();
    this.gitState = st;
    const paused = pausedBecause(st);
    const at = new Date().toISOString();
    if (paused) {
      if (paused !== pausedBecause(was)) {
        this.host.log(st.operation ? `git is in the middle of an operation (${st.operation}): saving paused` : !st.branch ? 'no branch checked out: saving paused' : `saving paused: ${paused}`);
        for (const rec of this.port.rooms().values()) this.port.broadcast(rec, { type: 'save-status', at, state: 'paused', message: paused });
      }
      return;
    }
    const resumed = !!pausedBecause(was);
    if (resumed) {
      this.host.log('saving again');
      for (const rec of this.port.rooms().values()) this.port.broadcast(rec, { type: 'save-status', at, state: 'ok', message: 'Saving again.' });
    }
    const from = this.onBranch;
    this.onBranch = st.branch;
    // Spaces follow the branch by name.
    if (from !== st.branch) await this.host.spaces.refresh(st.branch);
    // Another branch, or a git operation over: any file may differ (0154).
    if ((from && from !== st.branch) || resumed) {
      void this.host.features.emit('disk', { paths: [], all: true });
      // What is on may differ too (0189): a host that does not watch its files (a server) heard of it nowhere else.
      void this.host.features.refresh();
    }
    if ((from && from !== st.branch) || resumed) await this.ensureFormat();
    if (from && from !== st.branch) await this.branchMoved(from, st.branch!);
    else if (resumed) {
      // The operation may have changed files: bring that into the rooms, then write and commit what waited.
      const head = await this.host.git.head();
      for (const rec of [...this.port.rooms().values()]) {
        if (rec.branch !== st.branch) continue;
        rec.baseCommit = head;
        try {
          await this.port.checkOutside(rec);
          await this.host.flushNow(rec);
          if (rec.uncommitted) this.host.commitSoon(rec.room);
        } catch (e) {
          this.host.log(`could not bring ${rec.path} up to date: ${e}`);
        }
      }
      this.host.filesChanged(null, { rooms: true });
    }
  }

  /**
   * The branch checked out changed, outside the app. Rooms are per branch: the
   * old branch's edits are committed onto it (by its ref: the working tree now
   * holds the other branch), and whoever has a file open moves to the new
   * branch's room for it. Call inside serial().
   */
  private async branchMoved(from: string, to: string): Promise<void> {
    this.host.log(`the branch checked out changed from ${from} to ${to}`);
    const at = new Date().toISOString();
    for (const rec of [...this.port.rooms().values()]) {
      if (rec.branch === to) {
        // Back on a branch whose rooms are still here: the files may have moved on meanwhile.
        await this.port.checkOutside(rec).catch((e) => this.host.log(`could not bring ${rec.path} up to date: ${e}`));
        continue;
      }
      if (rec.dirty || rec.uncommitted) await this.host.commitNow(rec).catch(() => undefined); // failures are retried, and said
      if (!this.port.relay().isOpen(rec.room)) continue;
      let next: RoomRecord | null = null;
      try {
        next = await this.port.ensureRecord(rec.path);
      } catch {
        // Not on the new branch (or not openable there): the room stays, its edits on its own branch.
      }
      if (next) this.port.relay().broadcast(rec.room, { type: 'reseeded', at, room: next.room, why: `This folder was switched to the branch ${to}: showing its version of the file. Edits made on ${from} are saved there.` });
      else this.port.broadcast(rec, { type: 'save-status', at, state: 'paused', message: `This folder was switched to the branch ${to}, which does not have this file. Your edits are saved on ${from}.` });
    }
    this.host.filesChanged(null, { rooms: true });
  }
}
