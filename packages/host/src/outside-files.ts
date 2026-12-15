// Files changed outside the app with no room open, committed (0373): a file copied in with the computer's file browser,
// one edited in another program and never opened here, one renamed or deleted there. Each is committed as it is once
// it settles, so it reaches the other devices; before, only a room's file was, and the rest stayed on this device until
// someone edited it in the app (or work that came in changed it too: integrate.ts, commitInTheWay).
import { isUtf8 } from 'node:buffer';
import { lstat } from 'node:fs/promises';
import type { Stats } from 'node:fs';
import type { DocumentType } from '@kuraa-writer/kernel';
import { pausedBecause, type GitState } from './git-state.js';
import { MAX_FILE_BYTES, readNoFollow, TREE_READ_MOST, unportablePath } from './files.js';
import { describeEdit } from './messages.js';
import { FORMAT_FILE } from './workspaceFormat.js';
import type { Peers } from './peers/peers.js';
import type { OutsideMove } from './outside-moves.js';
import type { Repository } from './repository.js';
import type { Spaces } from './spaces.js';

/**
 * Files the computer or a program makes for itself, never committed: Finder's folder settings and its copies of a
 * file's details on other disks, Windows' thumbnails and folder settings, the lock files Office, LibreOffice and
 * Emacs keep while a file is open, editors' swap and backup files, and downloads not finished.
 */
export const SYSTEM_FILE = /(^|\/)(\.DS_Store|Thumbs\.db|ehthumbs\.db|desktop\.ini|Icon\r|\._[^/]*|~\$[^/]*|\.~lock\.[^/]*#|\.#[^/]*|[^/]*\.(swp|swo|crdownload|part|download)|[^/]*~)$/i;

/** How long, at most, a sweep waits for git to finish an operation run outside the app before it looks again. */
const PAUSED_RETRY_MS = 5000;

/** How long files gone from a folder emptied by no one's choice wait before they are looked at again (0816). */
const HELD_GONE_MS = 30_000;

/** Why a new file is not committed where a space keeps one at its path on another branch (0613 H2). */
const KEPT_ELSEWHERE = 'Not synced: fewer people read a file of this name on another branch. Rename it to sync it';

/**
 * What committing outside changes asks of the host it commits for: Kuraa's (host.ts), and the notes app's
 * (notes-host.ts, 0601), whose every change is made outside it, by the app.
 */
export interface OutsideFilesHost {
  log(msg: string): void;
  readonly git: Pick<Repository, 'status' | 'list' | 'hashFiles'>;
  readonly spaces: Pick<Spaces, 'spaceOf' | 'entries' | 'refOf' | 'ids' | 'readFor' | 'historyOf' | 'keptElsewhere'>;
  readonly peers: Pick<Peers, 'spaceForNew' | 'access'> | null;
  readonly serial: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly timings: { readonly outsideCommitMs: number };
  readGitState(): Promise<GitState>;
  resolvePath(path: string, o?: { link?: 'self' }): string;
  typeFor(path: string): DocumentType | undefined;
  textAt(rev: string, path: string): Promise<string | null>;
  refFor(path: string): string;
  commitPaths(paths: string[], message: string, coAuthors: [], extra: string[], o: { told?: boolean }): Promise<string | null>;
  commitIntoSpace(id: string, paths: string[], message: string): Promise<string | null>;
  filesChanged(paths: readonly string[] | null): void;
  placeNew(paths: readonly string[]): Promise<void>;
}

/**
 * What committing outside changes is given of the host's own: whether a room holds a file (its room commits it); and,
 * Kuraa's alone, moves made in the file browser found among what changed and done as the app does one (0800,
 * outside-moves.ts): `commit` returns what is to follow once the turn is done.
 */
export interface OutsideFilesPort {
  held(path: string): boolean;
  moves?: {
    find(changed: readonly Found[]): Promise<OutsideMove[]>;
    commit(moves: readonly OutsideMove[]): Promise<() => Promise<void>>;
  };
}

/** A file to commit: its path, and whether it is new (in no commit), changed or gone. */
export interface Found {
  path: string;
  kind: 'new' | 'changed' | 'gone';
}

/** Files changed outside the app, committed. */
export class OutsideFiles {
  /** Why a file here is not committed, by path (the file list shows it: TreeEntry.notSynced). */
  readonly notSynced = new Map<string, string>();

  private readonly pending = new Set<string>();
  private everything = false;
  private timer: NodeJS.Timeout | null = null;
  private closed = false;
  /** What a turn's moves left to follow once it is done (0800): permissions, folders' orders, components told. */
  private afterTurn: (() => Promise<void>)[] = [];
  /** Whether files gone are held now (the folder emptied: 0816), said once for as long as they are. */
  private heldGone = false;

  constructor(private readonly host: OutsideFilesHost, private readonly port: OutsideFilesPort) {}

  /** Commit what changed at `path` (a file, or a folder's files), or everywhere (null), once it settles. */
  soon(path: string | null, ms = this.host.timings.outsideCommitMs): void {
    if (this.closed) return;
    if (path === null) this.everything = true;
    else this.pending.add(path);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), ms);
    this.timer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private run(): void {
    this.timer = null;
    const scope = this.everything ? null : [...this.pending];
    this.everything = false;
    this.pending.clear();
    void this.host.serial(() => this.commit(scope))
      // At the top of an arranged folder (0306), as a file added in the app is: after, in a turn of its own.
      .then((made) => (made.length ? this.host.placeNew(made) : undefined))
      // And what moves leave to follow (0800), each in turns of its own.
      .then(async () => {
        const after = this.afterTurn.splice(0);
        for (const fn of after) await fn();
      })
      .catch((e) => this.host.log(`could not commit what changed outside the app: ${(e as Error).message}`));
  }

  /** Put these back to be looked at again after `ms`. */
  private again(scope: string[] | null, ms: number): void {
    if (scope === null) this.soon(null, ms);
    else for (const p of scope) this.soon(p, ms);
  }

  /**
   * Commit the files in `scope` (each path a file, or a folder's files; null: the whole workspace) that differ from
   * what is committed and that no room holds: as they are, the workspace's own in one commit, a space's in its own
   * (0066), a new one in the space of who reads its folder (0069). Left, and said in the file list: a file larger than
   * 50 MB (0297's limit), a new one named so another computer could not keep it, one this person may not change.
   * Never what the computer makes for itself (SYSTEM_FILE), a link (0037), or a file still being written. Call inside
   * serial(). Returns the files it added.
   */
  async commit(scope: string[] | null): Promise<string[]> {
    if (this.closed) return [];
    // Not into the middle of someone's rebase or merge, nor with no branch checked out: looked at again once it is done.
    const at = await this.host.readGitState();
    if (pausedBecause(at)) {
      this.again(scope, PAUSED_RETRY_MS);
      return [];
    }
    // Nor while the files of spaces are still the branch's switched from (FollowGit lays them out): looked at again then.
    const spaces = this.host.spaces?.ids().length ? this.host.spaces : null;
    if (spaces && spaces.readFor() !== at.branch) {
      this.again(scope, PAUSED_RETRY_MS);
      return [];
    }
    const inScope = (p: string) => !scope || scope.some((s) => p === s || p.startsWith(`${s}/`));
    const found = await this.changed(scope, inScope);
    // A new file at a path a space keeps on another branch: one of its files left here, never everyone's (0613 H2).
    const elsewhere = spaces ? await spaces.keptElsewhere(found.filter((f) => f.kind === 'new').map((f) => f.path)) : new Set<string>();
    const was = new Map([...this.notSynced].filter(([p]) => inScope(p)));
    for (const p of was.keys()) this.notSynced.delete(p);
    const settleMs = this.host.timings.outsideCommitMs;
    const own: Found[] = [];
    const intoSpace = new Map<string, Found[]>();
    const unsettled: string[] = [];
    const settled: { f: Found; st: Stats | null }[] = [];
    for (const f of found) {
      if (SYSTEM_FILE.test(f.path) || this.port.held(f.path)) continue;
      let st: Stats | null = null;
      try {
        st = await lstat(this.host.resolvePath(f.path, { link: 'self' }));
      } catch (e) {
        // Gone, or not to be reached (a folder in its path become a link): as git has it. Not where the disk could not
        // say (a disk's error, a network drive dropped, too many files open): looked at again, never taken for deleted
        // (0816).
        const code = (e as NodeJS.ErrnoException).code;
        if (code && code !== 'ENOENT' && code !== 'ENOTDIR') {
          unsettled.push(f.path);
          continue;
        }
      }
      if (st && !st.isFile()) continue;
      if (!st && f.kind === 'new') continue;
      // Still being written (a large copy): looked at again once it has settled.
      if (st && Date.now() - st.mtimeMs < settleMs) {
        unsettled.push(f.path);
        continue;
      }
      settled.push({ f, st });
    }
    // A folder emptied by no one's choice (0816): its disk taken away (a Linux mount point left empty), a sync program
    // clearing it a moment, the folder itself gone. Every file reads as deleted, and a commit of that would delete them
    // on every device. Told by the file every workspace has (0208) gone with the rest: no deletion committed, looked at
    // again until the files are back, or the folder is put away (0700).
    const gone = settled.filter(({ f }) => f.kind === 'gone');
    if (gone.length > 1 && (await this.emptied())) {
      if (!this.heldGone) this.host.log(`${gone.length} files are gone from the workspace's folder, ${FORMAT_FILE} with them: not committed as deleted (a disk taken away, or a folder emptied by another program); looked at again`);
      this.heldGone = true;
      this.again(gone.map(({ f }) => f.path), HELD_GONE_MS);
      settled.splice(0, settled.length, ...settled.filter(({ f }) => f.kind !== 'gone'));
    } else this.heldGone = false;
    // Moves made in the file browser (0800): done as the app does one, what is kept beside a document with it; the rest
    // as before. Only where something went and something came.
    const moves = this.port.moves && settled.some(({ f }) => f.kind === 'gone') && settled.some(({ f }) => f.kind === 'new') ? await this.port.moves.find(settled.map(({ f }) => f)) : [];
    const moved = new Set(moves.flatMap((m) => [m.from, m.to, ...m.files]));
    if (moves.length) this.afterTurn.push(await this.port.moves!.commit(moves));
    for (const { f, st } of settled) {
      if (moved.has(f.path)) continue;
      const why = await this.whyNot(f, st);
      if (why) {
        this.notSynced.set(f.path, why);
        continue;
      }
      if (f.kind === 'new' && elsewhere.has(f.path)) {
        this.notSynced.set(f.path, KEPT_ELSEWHERE);
        continue;
      }
      // In no history on this branch: where its folder's readers say (0069), as a file made there in the app.
      const space = f.kind === 'new' && this.host.peers && !(spaces && (await spaces.historyOf(f.path, at.branch)).space) ? await this.host.peers.spaceForNew(f.path) : null;
      if (space) intoSpace.set(space, [...(intoSpace.get(space) ?? []), f]);
      else own.push(f);
    }
    if (unsettled.length) this.again(unsettled, settleMs);
    const made: string[] = [];
    if (own.length) {
      const message = await this.message(own);
      // The pages were told of them as the watcher saw them change (outside.ts).
      if (await this.host.commitPaths(own.map((f) => f.path), message, [], [], { told: true })) this.host.log(`committed what changed outside the app: ${message}`);
      made.push(...own.filter((f) => f.kind === 'new').map((f) => f.path));
    }
    for (const [space, files] of intoSpace) {
      const message = await this.message(files);
      if (await this.host.commitIntoSpace(space, files.map((f) => f.path), message)) this.host.log(`committed what was made outside the app, into its space: ${message}`);
      made.push(...files.map((f) => f.path));
    }
    // The file list told of files whose reason changed (their commits told it of the rest).
    const told = new Set([...was.keys(), ...this.notSynced.keys()].filter((p) => was.get(p) !== this.notSynced.get(p)));
    if (told.size) this.host.filesChanged([...told]);
    for (const [p, why] of this.notSynced) if (inScope(p) && was.get(p) !== why) this.host.log(`${p} is not committed: ${why}`);
    return made;
  }

  /**
   * The files in scope that differ from what is committed: the workspace's own as git sees them (what .gitignore
   * leaves), and those of the spaces this device holds, which plain git is kept off (spaces.ts).
   */
  private async changed(scope: string[] | null, inScope: (p: string) => boolean): Promise<Found[]> {
    const out: Found[] = [];
    // Git asked of the scope's paths alone (0613 2H): a file saved is not a walk of the whole workspace.
    for (const { code, path } of await this.host.git.status(scope ? { paths: scope } : {})) {
      // A repository inside the workspace is said as its folder: never committed (0136).
      if (!path || path.endsWith('/') || !inScope(path)) continue;
      out.push({ path, kind: code === '??' || code.startsWith('A') ? 'new' : code.includes('D') ? 'gone' : 'changed' });
    }
    const bySpace = new Map<string, string[]>();
    for (const [p, id] of this.host.spaces?.entries() ?? []) if (inScope(p)) bySpace.set(id, [...(bySpace.get(id) ?? []), p]);
    for (const [id, paths] of bySpace) {
      const ref = this.host.spaces.refOf(id);
      if (!ref) continue;
      const blobs = new Map((await this.host.git.list(ref, { recursive: true, paths, mayFail: true })).map((e) => [e.path, e.oid]));
      const hashes = await this.host.git.hashFiles(paths);
      paths.forEach((p, i) => {
        if (hashes[i] !== blobs.get(p)) out.push({ path: p, kind: hashes[i] === null ? 'gone' : 'changed' });
      });
    }
    return out;
  }

  /** Whether the workspace's folder has lost the file every workspace has (0208), which its last commit holds. */
  private async emptied(): Promise<boolean> {
    try {
      await lstat(this.host.resolvePath(FORMAT_FILE));
      return false;
    } catch {
      return (await this.host.textAt('HEAD', FORMAT_FILE).catch(() => null)) !== null;
    }
  }

  /** Why a file is not committed, in words for the file list; null where it is. */
  private async whyNot(f: Found, st: Stats | null): Promise<string | null> {
    if (st && st.size > MAX_FILE_BYTES) return 'Larger than 50 MB, the most a file in a workspace may be: it stays on this computer, not synced';
    if (f.kind === 'new') {
      const why = unportablePath(f.path);
      if (why) return `Not synced: ${why}. Rename it to sync it`;
    }
    if (this.host.peers && !(await this.host.peers.access(f.path)).canWrite) return 'You may not change this file: what was changed here stays on this computer, not synced';
    return null;
  }

  /** What to call the commit: a file's change as the app says one (Create, Edit, Delete), a rename, or how many. */
  private async message(files: Found[]): Promise<string> {
    const name = (p: string) => p.slice(p.lastIndexOf('/') + 1);
    if (files.length === 1) {
      const { path, kind } = files[0]!;
      if (kind === 'gone') return `Delete ${name(path)}`;
      const abs = this.host.resolvePath(path, { link: 'self' });
      const st = await lstat(abs).catch(() => null);
      const bytes = st && st.size <= TREE_READ_MOST ? await readNoFollow(abs).catch(() => null) : null;
      const text = bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
      const was = kind === 'new' ? null : await this.host.textAt(this.host.refFor(path), path).catch(() => null);
      return text !== null ? describeEdit(this.host.typeFor(path), path, was, text, []) : `${kind === 'new' ? 'Create' : 'Edit'} ${name(path)}`;
    }
    const gone = files.filter((f) => f.kind === 'gone');
    const added = files.filter((f) => f.kind === 'new');
    // Renamed or moved in the file browser: the old name gone, the same bytes under the new one.
    if (files.length === 2 && gone.length === 1 && added.length === 1) {
      const [from, to] = [gone[0]!.path, added[0]!.path];
      const [blob] = (await this.host.git.list('HEAD', { paths: [from], mayFail: true })).map((e) => e.oid);
      const [hash] = await this.host.git.hashFiles([to]);
      if (blob && blob === hash) return `Rename ${from} to ${to}`;
    }
    const listed = (fs: Found[]) => (fs.length <= 3 ? fs.map((f) => name(f.path)).join(', ') : `${fs.slice(0, 2).map((f) => name(f.path)).join(', ')} and ${fs.length - 2} more`);
    if (added.length === files.length) return `Add ${listed(files)}`;
    if (gone.length === files.length) return `Delete ${listed(files)}`;
    return `Change ${files.length} files outside the app: ${listed(files)}`;
  }
}
