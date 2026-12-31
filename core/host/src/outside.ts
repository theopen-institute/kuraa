// Changes made outside the app (0037, 0077, 0136, 0154, 0204): the folder watched, a change taken into the room of its
// file (merged, or kept beside), committed for a room another device leads, and a room whose file went closed.
import { isUtf8 } from 'node:buffer';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { mergeLines, type DocumentType, type MergeSide } from '@kuraa-writer/kernel';
import type { Relay, RoomMessage } from '@kuraa-writer/session/server';
import { encodeDoc, roomContent } from '@kuraa-writer/session-prosemirror/server';
import { COMPANIONS_FILE, FEATURES_FILE } from '@kuraa-writer/host-kit';
import { isThereAsync, isFolder, present, readNoFollow, TEMPORARY_NAME, writeAtomic } from './base/files.js';
import type { Turn } from './base/serial.js';
import { blobId } from './git.js';
import { pausedBecause } from './git-state.js';
import type { HostPorts } from './host-ports.js';
import { describeEdit, oneLine } from './messages.js';
import { leads, type RoomRecord, type RoomTable } from './room-records.js';
import { watchTree, type TreeWatcher } from './watch.js';
import { FORMAT_FILE } from './workspaceFormat.js';

/** How often git writing the folder is looked at again (checkOutside, afterGit). */
const AFTER_GIT_MS = 50;

/** What taking outside changes is given of the host's own: its rooms and relay, and closing a room whose file went. */
export interface OutsidePort {
  rooms(): RoomTable;
  relay(): Relay;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  broadcast(rec: RoomRecord, message: RoomMessage): void;
  roomHere(path: string): Promise<RoomRecord | undefined>;
  folderGone(turn: Turn, rec: RoomRecord): Promise<void>;
  /** Where a room's file went in the file browser, where that can be told (room-closing.ts, 0800). */
  movedOutside(rec: RoomRecord): Promise<string | null>;
  closeGone(rec: RoomRecord, to: string | null): void;
  /** A room another device leads, its file renamed by a commit (room-closing.ts, 1125). */
  followedTo(turn: Turn, rec: RoomRecord, to: string): Promise<void>;
  /** A room another device leads led here, where what it reads is not held there (room-sessions.ts, 1125). */
  leadUnheld(rec: RoomRecord): Promise<boolean>;
  /** Whether a room this device leads holds edits its files do not: its text, or what features keep beside it (saving.ts). */
  holdsUnwritten(rec: RoomRecord): Promise<boolean>;
  takenByCommit(path: string, space: string | null): Promise<string | null | undefined>;
  /** A path changed outside the app: committed once it settles, where no room holds it (outside-files.ts, 0373). */
  commitSoon(path: string): void;
}

/** Changes made outside the app, taken in. */
export class OutsideChanges {
  constructor(private readonly host: Pick<HostPorts, 'log' | 'dir' | 'git' | 'folder' | 'features' | 'filesChanged' | 'heardOnDisk' | 'checkGit' | 'checkPath' | 'seedOpenRooms' | 'serial' | 'resolvePath' | 'readGitState' | 'flushNow' | 'textAt' | 'refFor' | 'commitPaths' | 'commitSoon' | 'documentIds'>, private readonly port: OutsidePort) {}

  /** The folder's watcher, while it watches (watch.ts). */
  watcher: TreeWatcher | null = null;

  /** A file's change said once it settles (50 ms), by path. */
  readonly watchTimers = new Map<string, NodeJS.Timeout>();

  startWatcher(): void {
    // A history kept beside the folder (0700): watched by a watcher of its own, closed with the folder's.
    let history: TreeWatcher | null = null;
    let closed = false;
    try {
      const heard = (rel: string) => {
        // A branch switched, a commit made (a branch's ref, packed or not: 0613 M2), or an operation begun or ended,
        // outside the app: follow it (and the poll does, if this is missed). Not git's locks, gone a moment after.
        const gitFile = /^\.git\/(HEAD|MERGE_HEAD|CHERRY_PICK_HEAD|REVERT_HEAD|BISECT_LOG|rebase-merge|rebase-apply|packed-refs|refs\/heads\/.+)$/.test(rel) && !rel.endsWith('.lock');
        if (!gitFile && (rel.startsWith('.git/') || rel === '.git' || rel.includes('.kuraa-tmp-'))) return;
        // When, for a run to wait on (a file replaced just after the last run may not be found in its session yet).
        if (!gitFile) this.host.heardOnDisk(rel);
        const prev = this.watchTimers.get(rel);
        if (prev) clearTimeout(prev);
        this.watchTimers.set(rel, setTimeout(() => {
          this.watchTimers.delete(rel);
          // Features are told of a file's change on the disk (0154: Search keeps its index by it).
          if (!gitFile) void this.host.features.emit('disk', { paths: [rel], all: false });
          // A copy made outside the app (Finder, an editor's Save As), given an id of its own (1000 M6). Not a room's
          // file, which the host writes itself as people type.
          if (!gitFile && !this.port.rooms().hasPath(rel)) void this.host.documentIds.copiedOnDisk(rel);
          // And the pages (0204): a file made, changed, renamed or deleted outside the app. Not a room's file, which
          // the host itself writes as people type: an edit made to it outside reaches the room, and is told when committed.
          if (!gitFile && !this.port.rooms().hasPath(rel)) this.host.filesChanged([rel]);
          // And committed, so it reaches the other devices (0373): a file no room holds, which nothing else commits.
          if (!gitFile) this.port.commitSoon(rel);
          (gitFile ? this.host.checkGit() : this.host.checkPath(rel)).catch((e) => this.host.log(`checking ${rel} failed: ${e}`));
        }, 50));
      };
      const folder = watchTree(this.host.dir, heard, (err) => {
        // Watches run out (Linux, a large folder): said once, the watching given up, rather than an error nothing catches
        // each time a file is made.
        this.host.log(`file watching stopped: ${err.message} (edits made outside the app are taken up when the app next saves the file, and committed when it next starts)`);
        closed = true;
        history?.close();
        this.watcher = null;
      }, {
        // Where folders are watched one by one (Linux): git's own folder, not the thousands inside it (objects, other
        // refs); what matters there (HEAD, an operation's files and folders) is in .git itself, and the branches' refs.
        skip: (rel) => rel.startsWith('.git/') && rel !== '.git/refs' && rel !== '.git/refs/heads' && !rel.startsWith('.git/refs/heads/'),
        // The host's own temporary files, gone (renamed over their file) before the watcher can look: each would have it
        // read the whole folder again, to learn what became of a name it never knew (chokidar 6).
        ignore: (rel) => TEMPORARY_NAME.test(rel),
        // A commit or a switch made while the folders were still being watched (a large folder takes a while on Linux,
        // where each is watched by itself) is heard nowhere: git looked at once they all are (0613 M2).
        ready: () => void this.host.checkGit(),
      });
      // Git's own files watched there, heard as they would be in the folder.
      this.watcher = {
        close: () => {
          closed = true;
          folder.close();
          history?.close();
        },
      };
      void this.host.git.gitDir().then((gitDir) => {
        const inside = relative(this.host.dir, gitDir);
        if (closed || (!inside.startsWith('..') && !isAbsolute(inside))) return;
        history = watchTree(gitDir, (rel) => heard(`.git/${rel}`), (err) => this.host.log(`watching its history stopped: ${err.message} (changes made there outside the app are found by looking every so often)`), {
          skip: (rel) => rel !== 'refs' && rel !== 'refs/heads' && !rel.startsWith('refs/heads/'),
          ignore: (rel) => rel.endsWith('.lock'),
        });
      }).catch((e: Error) => this.host.log(`watching its history unavailable: ${e.message}`));
    } catch (err) {
      this.host.log(`file watching unavailable: ${err}`);
    }
  }

  async checkPath(path: string): Promise<void> {
    // What a Kuraa must know to change the workspace (0208), changed outside the app: saving may pause, or start again.
    if (path === FORMAT_FILE) await this.host.checkGit();
    // Which features are on, changed outside the app (0082).
    if (path === FEATURES_FILE || path === COMPANIONS_FILE) {
      await this.host.features.refresh();
      await this.host.seedOpenRooms();
    }
    // A folder renamed or deleted (the watcher, on macOS, says the folder alone): each room in it looks at its file.
    if (!present(join(this.host.dir, path))) {
      const inFolder = this.port.rooms().under(path);
      const branch = inFolder.length ? await this.host.git.branch() : null;
      for (const r of inFolder) if (r.branch === branch) await this.host.serial((turn) => this.checkOutside(turn, r));
    }
    // Most changes are to files no one has open (a build, an install): don't ask git which branch this is for those.
    if (!this.port.rooms().hasPath(path)) return;
    const rec = await this.port.roomHere(path);
    if (!rec) return;
    await this.host.serial((turn) => this.checkOutside(turn, rec));
  }

  /** Re-check every open room against its file, e.g. after a git operation: each of them, even if one fails. */
  async checkAll(turn: Turn): Promise<void> {
    for (const rec of [...this.port.rooms().values()]) {
      await this.checkOutside(turn, rec).catch((e) => this.host.log(`could not check ${rec.path} against its file: ${(e as Error).message}`));
    }
  }

  /**
   * Take a change made to a room's file outside the app into the room. Only for
   * rooms of the branch checked out, and not while git is in the middle of an
   * operation (its half-done files are taken once it is done). A file become a
   * link, or not text, is not read: the room's next write keeps it beside.
   * A room another device leads (0077) is never changed here: an edit made
   * outside the app on this device's disk is committed as it is, and reaches
   * the room through the device that leads it, by git.
   */
  async checkOutside(turn: Turn, rec: RoomRecord): Promise<void> {
    const st = await this.host.readGitState();
    if (pausedBecause(st) || st.branch !== rec.branch) return;
    const abs = this.host.resolvePath(rec.path);
    // Changed while git writes the folder (a branch switched outside the app): the file may be the other branch's
    // already, HEAD not moved with it yet. Taken into this branch's room, the other branch's text would be committed onto
    // this one, and the room's edits written into the other's file. Looked at again once git is done, where git went
    // followed first.
    if (st.writing) {
      const bytes = (await isThereAsync(abs)) ? await readNoFollow(abs).catch(() => null) : null;
      if (!bytes || !isUtf8(bytes) || blobId(bytes.toString('utf8')) !== rec.lastHash) return this.afterGit(rec);
      return;
    }
    if (!(await isThereAsync(abs))) {
      // Gone with its folder (renamed or deleted, in another program or by a commit): where it went, or kept beside.
      if (leads(rec) && !rec.draft && !isFolder(dirname(abs))) return this.port.folderGone(turn, rec);
      // Moved or renamed in the file browser, its folder still there (0800): followed, where it is found.
      if (leads(rec) && !rec.draft && (await this.port.movedOutside(rec))) return this.port.folderGone(turn, rec);
      return this.fileGone(turn, rec);
    }
    const bytes = await readNoFollow(abs);
    if (!isUtf8(bytes)) {
      if (!leads(rec)) return;
      rec.edited();
      return this.host.flushNow(turn, rec);
    }
    const text = bytes.toString('utf8');
    if (blobId(text) === rec.lastHash) return;
    if (!leads(rec)) return this.commitOutside(turn, rec, text);
    await this.applyOutside(turn, rec, text);
  }

  /**
   * A room's file gone, its folder still there: deleted outside the app (the file browser, another program), or renamed
   * or deleted by a commit (another device's, a push, git outside the app). Edits are never lost with it (1000 A3):
   * - in a room another device leads, what was typed here and that one does not hold makes it led here (1125);
   * - renamed by a commit, edits not yet written go with it, merged with what the file says there (folderGone, 1125);
   * - else edits not yet written (told by what the room holds, not by `dirty`: edits that came to nothing are none) are
   *   written, and the file with them, its people told so (flushNow);
   * - edits written and in no commit are kept beside where the file was, the room closed and its people sent there;
   * - else the room is closed, so it never writes the old path again, its people told it is gone, or where it went.
   * A deletion no commit made is handed to what commits changes made outside the app, as any file's is, which passes
   * over a file a room holds; and the pages told, as the watcher tells them of a file no room holds. A draft has no file
   * yet; and nothing is judged deleted while the workspace's folder is not there (0821).
   */
  private async fileGone(turn: Turn, rec: RoomRecord): Promise<void> {
    if (rec.draft || !(await this.host.folder.here())) return;
    if (!leads(rec) && rec.uncommitted) return;
    const to = await this.port.takenByCommit(rec.path, rec.openedIn);
    // This person's own files written from the room (0082): committed once it is closed, as they are.
    const beside = [...rec.companions];
    const taken = await this.port.leadUnheld(rec);
    if (!leads(rec)) {
      if (to) await this.port.followedTo(turn, rec, to);
      else this.port.closeGone(rec, null);
    } else if (to && (await this.port.holdsUnwritten(rec))) await this.port.folderGone(turn, rec);
    else {
      if (await this.port.holdsUnwritten(rec)) {
        rec.edited();
        if (to === undefined) return this.host.flushNow(turn, rec);
        // Deleted by a commit just brought in: written with the room's next save.
        if (taken) this.host.commitSoon(rec.room, 0);
        return;
      }
      rec.editsTaken();
      // Written as committed, but for what is beside it: nothing of its own to keep.
      if (rec.uncommitted && (await this.host.textAt(this.host.refFor(rec.path), rec.path)) === rec.previous.text) rec.allCommitted();
      await this.port.folderGone(turn, rec);
    }
    this.host.log(`${rec.path} was ${to ? `renamed to ${to} by a commit` : to === null ? 'deleted by a commit' : 'deleted outside the app'}: its room is closed`);
    for (const c of beside) this.port.commitSoon(c);
    if (to !== undefined) return;
    this.host.filesChanged([rec.path]);
    this.port.commitSoon(rec.path);
  }

  /** Rooms whose file is looked at again once git is done writing the folder (checkOutside, afterGit). */
  private readonly afterGitFor = new Set<RoomRecord>();

  /** A room's file looked at again once git is done writing the folder: its index lock gone a moment, as git moves HEAD just after. */
  private afterGit(rec: RoomRecord): void {
    if (this.afterGitFor.has(rec)) return;
    this.afterGitFor.add(rec);
    const wait = () => new Promise<void>((r) => setTimeout(r, AFTER_GIT_MS).unref());
    void (async () => {
      // Twice in a row not writing (a lock left by a git that stopped counts as none: readGitState).
      for (let done = 0; done < 2;) {
        await wait();
        done = (await this.host.readGitState()).writing ? 0 : done + 1;
      }
      this.afterGitFor.delete(rec);
      if (![...this.port.rooms().values()].includes(rec)) return;
      await this.host.checkGit();
      await this.host.serial((turn) => this.checkOutside(turn, rec));
    })().catch((e: Error) => {
      this.afterGitFor.delete(rec);
      this.host.log(`could not check ${rec.path} against its file once git was done: ${e.message}`);
    });
  }

  /** An edit made outside the app to a file whose room another device leads: an ordinary commit here (0077). */
  private async commitOutside(turn: Turn, rec: RoomRecord, text: string): Promise<void> {
    const was = await this.host.textAt(this.host.refFor(rec.path), rec.path);
    rec.fileSeen(text);
    if (was === text) return;
    await this.host.commitPaths(turn, [rec.path], describeEdit(rec.type, rec.path, was, text, []));
    this.host.log(`outside change to ${rec.path} committed, for the device that leads its room`);
  }

  /** Keep a version of a room's file made outside the app beside it (name.outside-<time>), and say so. */
  async saveBeside(rec: RoomRecord, content: string | Buffer): Promise<string> {
    const at = new Date().toISOString();
    const savedAs = `${rec.path}.outside-${at.replace(/[:.]/g, '-')}`;
    await writeAtomic(this.host.resolvePath(savedAs), content);
    this.port.broadcast(rec, { type: 'conflict', at, savedAs });
    this.host.log(`outside change to ${rec.path} kept beside it as ${savedAs}`);
    return savedAs;
  }

  /**
   * Merge an outside version of the file into the room. Where the room holds
   * what the file as last seen does, apply it as a minimal difference. Otherwise merge three ways, by
   * its type (blocks, then words) or by line. Where that conflicts: a version another program wrote is saved beside
   * the file, and the live session wins (0037); one that came in a commit (a
   * merge, a push, git outside the app) is merged as commits are (0025), both
   * versions of what met kept in the document (0136).
   * Quiet: the change was made in the app (a new title), so no one is told of
   * an outside change.
   */
  async applyOutside(turn: Turn, rec: RoomRecord, text: string, quiet = false): Promise<void> {
    rec.outsideChecked();
    const at = new Date().toISOString();
    const theirs = rec.type.parse(text);
    // Told by the room's text, not by `dirty` alone: edits a moment before they are said to the host, and, in a room
    // another device leads (0077), others' that this device's file has not (just joined, nothing said since), would
    // be taken back by a minimal difference from the room to the file's new text.
    const ours = rec.type.serialize(this.port.current(rec), rec.previous);
    if (!rec.dirty && ours === rec.previous.text) {
      rec.fileSeen(text, theirs);
      this.applyDoc(rec, theirs.doc, text);
      if (!quiet) this.port.broadcast(rec, { type: 'outside-change', at, merged: false });
      this.host.log(`outside change applied to ${rec.path}`);
      // The room is the file again.
      rec.fileHolds(this.port.relay().stateVector(rec.room));
      // The file, changed outside the app, committed as a flush's would be, where this device leads the room (0077):
      // nothing else may come to commit it while no one types (the edit made outside reached the other devices live).
      if (leads(rec)) {
        rec.toCommit();
        this.host.commitSoon(rec.room);
      }
      return;
    }
    const base = rec.previous.text;
    // As commits are merged (0222): by the document's type (blocks, then words), else by lines.
    const plain: [MergeSide, MergeSide] = [{ by: 'Being written' }, { by: 'Changed outside' }];
    const merged = rec.type.merge ? rec.type.merge(base, ours, text, plain) : mergeLines(base, ours, text, plain);
    rec.fileSeen(text, theirs);
    if (merged.conflicts === 0) {
      this.applyDoc(rec, rec.type.parse(merged.text).doc, merged.text);
      if (!quiet) this.port.broadcast(rec, { type: 'outside-change', at, merged: true });
      this.host.log(`outside change merged into ${rec.path}`);
    } else {
      const from = await this.committedBy(rec.path, text);
      if (from) {
        // The file as committed: set aside, the room's next commit would take out of the file everything that
        // commit changed in it, with nobody having chosen to. Merged as two commits are, what met kept to choose from.
        const names = [...rec.contributors.values()].map((u) => oneLine(u.name)).filter(Boolean);
        const sides: [MergeSide, MergeSide] = [{ by: names.join(', ') || 'Not yet committed' }, from];
        // The room's text as it is by now: what was typed while the commit was looked up is in it (1125), and what is
        // made of the text before would take it back.
        const now = rec.type.serialize(this.port.current(rec), rec.previous);
        const kept = rec.type.merge ? rec.type.merge(base, now, text, sides) : mergeLines(base, now, text, sides);
        this.applyDoc(rec, rec.type.parse(kept.text).doc, kept.text);
        if (!quiet) this.port.broadcast(rec, { type: 'outside-change', at, merged: true });
        this.host.log(`change to ${rec.path} from ${from.commit!.slice(0, 7)} merged into what is being written${kept.conflicts ? ` (${kept.conflicts} conflict${kept.conflicts === 1 ? '' : 's'} kept in it)` : ''}`);
      } else await this.saveBeside(rec, text);
    }
    // The room now differs from the file: write it back soon.
    rec.edited();
    await this.host.flushNow(turn, rec);
  }

  /**
   * Whether a file's text is what is committed for it on the branch checked out (it came in a commit, not
   * from another program's save): then who last changed the file there, and in which commit; else null.
   */
  private async committedBy(path: string, text: string): Promise<MergeSide | null> {
    const ref = this.host.refFor(path);
    if ((await this.host.git.objectAt(ref, path)) !== blobId(text)) return null;
    const [last] = await this.host.git.log({ from: [ref], paths: [path], max: 1 });
    if (last) return { by: oneLine(last.author.name) || 'A commit', commit: last.oid };
    const head = await this.host.git.commitAt(ref);
    return head ? { by: 'A commit', commit: head } : null;
  }

  /**
   * Make a document (`text`, parsed) the room's. Open: as a minimal difference,
   * which reaches everyone in its session; only the device that leads it does
   * this (0077), so a change from git is made in the session once. In no
   * session: the text is kept to write, and to start the next session from.
   */
  applyDoc(rec: RoomRecord, doc: ReturnType<DocumentType['parse']>['doc'], text: string): void {
    if (this.port.relay().isOpen(rec.room) && this.port.relay().apply(rec.room, roomContent(rec.type.schema), doc)) return;
    rec.stateKept(text === rec.previous.text ? null : encodeDoc(doc));
  }
}
