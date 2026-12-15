// Git as others use it in this folder (0037, 0154, 0208): a branch switched or an operation under way outside the app,
// followed: saving paused while git is busy and taken up after, rooms moved to the branch checked out, and what the
// workspace requires of a Kuraa written where this host may write more. And a commit made outside the app on the branch
// checked out, told of (0613 M2), as one made in it is: to the other devices, the backups, the hub.
import { mkdir, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Relay, RoomMessage } from '@kuraa-writer/session/server';
import { readIfThere, writeAtomic } from './base/files.js';
import { pausedBecause, type GitState } from './git-state.js';
import type { HostPorts } from './host-ports.js';
import type { RoomRecord, RoomTable } from './room-records.js';
import type { Turn } from './base/serial.js';
import type { SpaceFile } from './spaces.js';
import { FORMAT_FILE, formatText, requiredBy } from './workspaceFormat.js';

/** What following git is given of the host's own: whether it is stopping, its rooms and relay, and a file's room on a branch. */
export interface FollowGitPort {
  closed(): boolean;
  rooms(): RoomTable;
  relay(): Relay;
  broadcast(rec: RoomRecord, message: RoomMessage): void;
  checkOutside(rec: RoomRecord): Promise<void>;
  ensureRecord(path: string): Promise<RoomRecord>;
  /** Commit files of a space as the folder has them onto a branch's history of it (Committer.commitSpaceOn). */
  commitSpaceOn(id: string, branch: string, paths: string[], message: string): Promise<string | null>;
}

/** Git followed as others move it. */
export class FollowGit {
  constructor(private readonly host: Pick<HostPorts, 'serial' | 'log' | 'readGitState' | 'spaces' | 'features' | 'git' | 'flushNow' | 'commitSoon' | 'filesChanged' | 'commitNow' | 'resolvePath' | 'peers' | 'commitPaths' | 'refsChanged'>, private readonly port: FollowGitPort) {}

  /** The commit the branch checked out was at when last looked at, or told of (undefined: neither yet). */
  tip: string | null | undefined = undefined;

  /**
   * The refs were told of (Host.refsChanged): a commit the host made or brought in, told as made. Where the branch is
   * now is taken for seen, so that its move is not told again (read at once: the host tells as soon as a ref moved).
   */
  refsTold(): void {
    void this.host.git.head().then((tip) => {
      this.tip = tip;
    }, () => undefined);
  }

  /** Where git was when last looked at. */
  gitState: GitState = { branch: null, operation: null };

  /** The branch rooms are written to: the one checked out when saving last could. */
  onBranch: string | null = null;

  private gitCheck: Promise<void> | null = null;

  /**
   * `.kuraa/format.json` made to require what this host may write (0208), where it does not yet: before it writes
   * anything an older Kuraa would misread, so that one pauses saving rather than misread it. As the host opens a
   * workspace, and when saving starts again there or another branch is checked out; not while saving is paused, nor
   * where this host's person may not change the file. One commit of its own, the same bytes from any device.
   */
  async ensureFormat(_turn: Turn): Promise<void> {
    if (pausedBecause(this.gitState)) return;
    // Not in a copy whose history has not come yet (0757: a server device's of a sealed workspace, from the sealed
    // packs): a commit of its own would be a root apart from the workspace's, merged with it as it comes. The history
    // brings the file its devices wrote; where it still lacks something, written as the host next opens.
    if (!(await this.host.git.head())) return;
    const want = this.host.features.formatWritten();
    if (!want.length) return;
    let was: string;
    try {
      was = (await readIfThere(this.host.resolvePath(FORMAT_FILE))) ?? '';
    } catch (e) {
      // None only where there is none (0832): one that cannot be read is never written over, which would drop what a
      // newer Kuraa requires, on every device.
      return void this.host.log(`could not read ${FORMAT_FILE}: ${(e as Error).message}`);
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
    // Looked at first outside the workspace’s queue: where nothing moved, as nearly always, followGit would do
    // nothing, and the queue is not held for the look (on a phone 1–2 s while the app starts, every request waiting).
    this.gitCheck ??= this.moved()
      .then((moved) => (moved ? this.host.serial((turn) => this.followGit(turn)) : undefined))
      .catch((e) => this.host.log(`following git failed: ${e}`))
      .finally(() => {
        this.gitCheck = null;
      });
    return this.gitCheck;
  }

  /**
   * Whether git may have moved since it was last followed: where it is, what the workspace requires (0208) or the tip
   * of its branch differs from what followGit last saw. Where none does, followGit would change nothing.
   */
  private async moved(): Promise<boolean> {
    if (this.port.closed()) return false;
    const was = this.gitState;
    const st = await this.host.readGitState();
    if (st.branch !== was.branch || st.operation !== was.operation || (st.format ?? null) !== (was.format ?? null) || st.branch !== this.onBranch) return true;
    return (await this.host.git.head()) !== this.tip;
  }

  /**
   * Follow git as someone else moved it. In the middle of an operation, or with
   * no branch checked out, pause: edits wait in their rooms, and people are told.
   * When it is done, resume: bring in what it changed, and write what waited.
   * When the branch changed, the old branch's rooms are committed onto it by its
   * ref, and people move to the new branch's version of their file.
   */
  private async followGit(turn: Turn): Promise<void> {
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
    await this.followTip(turn, this.onBranch === st.branch);
    if (resumed) {
      this.host.log('saving again');
      for (const rec of this.port.rooms().values()) this.port.broadcast(rec, { type: 'save-status', at, state: 'ok', message: 'Saving again.' });
    }
    const from = this.onBranch;
    this.onBranch = st.branch;
    // Spaces follow the branch by name, and their files in the folder with them (0066).
    const leftForRooms = from !== st.branch ? await this.switchSpaces(turn, from, st.branch) : null;
    // Another branch, or a git operation over: any file may differ (0154).
    if ((from && from !== st.branch) || resumed) {
      void this.host.features.emit('disk', { paths: [], all: true });
      // What is on may differ too (0189): a host that does not watch its files (a server) heard of it nowhere else.
      void this.host.features.refresh();
    }
    if ((from && from !== st.branch) || resumed) await this.ensureFormat(turn);
    if (from && from !== st.branch) {
      await this.branchMoved(turn, from, st.branch!);
      // The files of spaces the old branch's rooms kept beside them (0082), committed onto it from the folder now.
      if (leftForRooms?.size) await this.layOutSpaces(turn, (await this.host.spaces.filesAt(st.branch)).files, new Set(), leftForRooms);
    } else if (resumed) {
      // The operation may have changed files: bring that into the rooms, then write and commit what waited.
      const head = await this.host.git.head();
      for (const rec of [...this.port.rooms().values()]) {
        if (rec.branch !== st.branch) continue;
        rec.basedOn(head);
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
   * The tip of the branch checked out, moved since last looked at and not told of: a commit made outside the app
   * (`git commit` in a terminal, another program's), or an operation's that has ended. Told, as the host's own are
   * (0613 M2), on the branch it was looked at on; a branch switched alone tells nothing.
   */
  private async followTip(_turn: Turn, sameBranch: boolean): Promise<void> {
    const was = this.tip;
    const tip = await this.host.git.head();
    // Told meanwhile (refsTold): the host's own.
    if (this.tip !== was) return;
    this.tip = tip;
    if (was === undefined || tip === was || !sameBranch) return;
    this.host.log(`the branch checked out moved outside the app, to ${tip?.slice(0, 7) ?? 'nothing'}: told`);
    this.host.refsChanged();
  }

  /**
   * A host starting, its spaces read for the branch their files in the folder were laid out for (Spaces.laidOutFor):
   * where another branch was checked out while no host ran, followed as a switch is (switchSpaces). Where that fails,
   * read for the branch checked out all the same, as before 0613.
   */
  async followSpacesLaidOutFor(turn: Turn, laidOut: string | null): Promise<void> {
    if (laidOut === this.onBranch) return;
    this.host.log(`the branch checked out changed from ${laidOut} to ${this.onBranch} while the app was not running: the files of spaces follow it`);
    try {
      await this.switchSpaces(turn, laidOut, this.onBranch);
    } catch (e) {
      this.host.log(`could not lay out the files of spaces for ${this.onBranch}: ${(e as Error).message}`);
      await this.host.spaces.refresh(this.onBranch);
    }
  }

  /**
   * The branch checked out switched outside the app (0066: "switching to `draft` switches each space that has one"). Git
   * switches the workspace's own files, never a space's (they are in no branch: spaces.ts); so each space is read for
   * the new branch here, and its files in the folder made what it has there, as bringSpace writes them, those it lacks
   * there taken away. Else the old branch's stay: one the new branch's spaces lack is no longer kept from plain git and
   * the outside sweep takes it for a new file of everyone's; one they have is committed with the old branch's bytes onto
   * the new one (0613 H2). A file of a space changed here and in no commit of it is first committed onto the branch it
   * was changed on, as that branch's rooms are (branchMoved), which commit their own files themselves. Returns what those
   * rooms keep beside them (0082), which they commit from the folder: laid out after (layOutSpaces).
   */
  private async switchSpaces(turn: Turn, from: string | null, to: string | null): Promise<Set<string>> {
    const spaces = this.host.spaces;
    if (!spaces.ids().length) {
      await spaces.refresh(to);
      return new Set();
    }
    const before = (await spaces.filesAt(from)).files;
    // What git put in the folder for the workspace's own now: its, never a space's to commit, write over or take away.
    const own = new Set((await this.host.git.list('HEAD', { recursive: true, mayFail: true })).map((e) => e.path));
    // The old branch's rooms commit their files from their text, and what they keep beside them from the folder.
    const inRooms = new Set<string>();
    const keptByRooms = new Set<string>();
    for (const rec of this.port.rooms().values()) {
      if (rec.branch !== from) continue;
      inRooms.add(rec.path);
      for (const c of rec.companions) keptByRooms.add(c);
    }
    const was = [...before.keys()].filter((p) => !own.has(p) && !inRooms.has(p) && !keptByRooms.has(p));
    const hashes = await this.host.git.hashFiles(was);
    const changed = new Map<string, string[]>();
    was.forEach((p, i) => {
      const f = before.get(p)!;
      if (hashes[i] !== f.oid) changed.set(f.space, [...(changed.get(f.space) ?? []), p]);
    });
    const carried = new Set<string>();
    for (const [id, paths] of changed) {
      try {
        if (!from) throw new Error('no branch was checked out');
        const what = paths.length === 1 ? paths[0] : `${paths.length} files`;
        await this.port.commitSpaceOn(id, from, paths, `Keep ${what} as changed here, on ${from}`);
      } catch (e) {
        // Left as they are, changed here: taken to the branch checked out, as git takes a change it can.
        for (const p of paths) carried.add(p);
        this.host.log(`could not commit ${paths.join(', ')} onto ${from} before following the switch to ${to}: ${(e as Error).message}`);
      }
    }
    const after = await spaces.refresh(to);
    await this.layOutSpaces(turn, after, new Set([...carried, ...keptByRooms]), null);
    // Taken away: what the spaces have for the old branch and not for the new one, nor the workspace's own there.
    for (const p of before.keys()) {
      if (after.has(p) || own.has(p) || carried.has(p) || keptByRooms.has(p)) continue;
      try {
        await rm(this.host.resolvePath(p, { link: 'self' }), { force: true });
      } catch (e) {
        this.host.log(`could not take ${p} away, which its space has not on ${to}: ${(e as Error).message}`);
      }
    }
    return keptByRooms;
  }

  /**
   * The folder's files of spaces made those of `want` (the spaces' files for the branch checked out: Spaces.filesAt)
   * where its bytes differ, as bringSpace writes them: but those of `skip`; and those of `only` alone, where given.
   */
  private async layOutSpaces(_turn: Turn, want: Map<string, SpaceFile>, skip: Set<string>, only: Set<string> | null): Promise<void> {
    const paths = [...want.keys()].filter((p) => !skip.has(p) && (!only || only.has(p)));
    const hashes = await this.host.git.hashFiles(paths);
    for (const [i, p] of paths.entries()) {
      const f = want.get(p)!;
      if (hashes[i] === f.oid) continue;
      try {
        const abs = this.host.resolvePath(p);
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, await this.host.git.read(f.oid), { executable: f.executable });
      } catch (e) {
        this.host.log(`could not write ${p} as its space has it on the branch checked out: ${(e as Error).message}`);
      }
    }
  }

  /**
   * The branch checked out changed, outside the app. Rooms are per branch: the
   * old branch's edits are committed onto it (by its ref: the working tree now
   * holds the other branch), and whoever has a file open moves to the new
   * branch's room for it.
   */
  private async branchMoved(_turn: Turn, from: string, to: string): Promise<void> {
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
