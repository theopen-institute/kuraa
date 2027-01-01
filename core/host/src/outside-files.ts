// Files changed outside the app with no room open, committed (0373): a file copied in with the computer's file browser,
// one edited in another program and never opened here, one renamed or deleted there. Each is committed as it is once
// it settles, so it reaches the other devices; before, only a room's file was, and the rest stayed on this device until
// someone edited it in the app (or work that came in changed it too: integrate.ts, commitInTheWay).
import { isUtf8 } from 'node:buffer';
import { lstat, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Stats } from 'node:fs';
import type { DocumentType } from '@kuraa-writer/kernel';
import { pausedBecause, type GitState } from './git-state.js';
import { exists, MAX_FILE_BYTES, readNoFollow, TREE_READ_MOST, unnameable, unportablePath, writeAtomic } from './base/files.js';
import { describeEdit } from './messages.js';
import type { Peers } from './peers/index.js';
import type { OutsideMove } from './outside-moves.js';
import type { Repository } from './repository.js';
import type { Turn } from './base/serial.js';
import type { Spaces } from './spaces.js';

/**
 * Files the computer or a program makes for itself, never committed: Finder's folder settings and its copies of a
 * file's details on other disks, Windows' thumbnails and folder settings, the lock files Office, LibreOffice and
 * Emacs keep while a file is open, editors' swap and backup files, downloads not finished, and iCloud Drive's
 * placeholders for files it keeps only in the cloud (`.name.icloud`, 0832).
 */
export const SYSTEM_FILE = /(^|\/)(\.DS_Store|Thumbs\.db|ehthumbs\.db|desktop\.ini|Icon\r|\._[^/]*|~\$[^/]*|\.~lock\.[^/]*#|\.#[^/]*|\.[^/]+\.icloud|[^/]*\.(swp|swo|crdownload|part|download)|[^/]*~)$/i;

/**
 * iCloud Drive's placeholder for a file it keeps in the cloud alone (0832), which it puts in the file's place when it
 * makes room on the disk ("Optimize Mac Storage"): `.name.icloud` beside where `name` was. The file is not deleted.
 */
export const cloudPlaceholderOf = (path: string): string => {
  const at = path.lastIndexOf('/') + 1;
  return `${path.slice(0, at)}.${path.slice(at)}.icloud`;
};

/** How long, at most, a sweep waits for git to finish an operation run outside the app before it looks again. */
const PAUSED_RETRY_MS = 5000;

/** How long a sweep waits, the workspace's folder not there (its disk taken away: 0821), before it looks again. */
const AWAY_RETRY_MS = 30_000;

/**
 * Deletions made outside the app many enough to be asked of the person before they are everyone's (0821): more than
 * this many files at once, or (three or more) half of the workspace's files.
 */
const MANY_GONE = 10;

/** Whether `n` files deleted at once, of `files` the workspace had, are many (0821, 0822): asked first, or told. */
export function manyGone(n: number, files: number): boolean {
  return n > MANY_GONE || (n >= 3 && n * 2 >= files);
}

/**
 * How long a file deleted outside the app is gone before its deletion is taken (0821): deletions made in a burst (a
 * folder emptied, which the watcher tells a few at a time) are judged together, never a few committed before the rest.
 */
const GONE_SETTLE_MS = 2000;

/**
 * How long deletions made outside the app are counted together, to tell many (0832): a script or a sync program taking
 * files away a few at a time, slower than GONE_SETTLE_MS, is many all the same.
 */
const GONE_WINDOW_MS = 10 * 60 * 1000;

/** Why a new file is not committed where a space keeps one at its path on another branch (0613 H2). */
const KEPT_ELSEWHERE = 'Not synced: fewer people can read a file with this name on another branch. Rename it to sync it.';

/**
 * What committing outside changes asks of the host it commits for: Kuraa's (host.ts), and the notes app's
 * (notes-host.ts, 0601), whose every change is made outside it, by the app.
 */
export interface OutsideFilesHost {
  log(msg: string): void;
  readonly git: Pick<Repository, 'status' | 'list' | 'hashFiles' | 'fileAt'>;
  /** Whether its folder is the workspace's now (0821: not where its disk was taken away). */
  readonly folder: { here(): Promise<boolean> };
  readonly spaces: Pick<Spaces, 'spaceOf' | 'entries' | 'refOf' | 'ids' | 'readFor' | 'historyOf' | 'keptElsewhere'>;
  readonly peers: Pick<Peers, 'spaceForNew' | 'access'> | null;
  readonly serial: <T>(fn: (turn: Turn) => Promise<T>) => Promise<T>;
  readonly timings: { readonly outsideCommitMs: number };
  readGitState(): Promise<GitState>;
  resolvePath(path: string, o?: { link?: 'self' }): string;
  typeFor(path: string): DocumentType | undefined;
  textAt(rev: string, path: string): Promise<string | null>;
  refFor(path: string): string;
  commitPaths(turn: Turn, paths: string[], message: string, coAuthors: [], extra: string[], o: { told?: boolean }): Promise<string | null>;
  commitIntoSpace(turn: Turn, id: string, paths: string[], message: string): Promise<string | null>;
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
  /** Every file of its spaces hashed, those as they were at the last look not read again (hashedFiles.ts, 1158). Absent: each read. */
  hashedAll?(paths: readonly string[]): Promise<(string | null)[]>;
  /**
   * Whether deletions made outside the app, many at once, are asked of the person before they are committed (0821);
   * not where there is no one to ask (the notes app's host): committed as any.
   */
  asks?: boolean;
  /** Told the deletions held (0821) each time they change: those held now, in order. */
  heldNow?(paths: string[]): void;
  moves?: {
    find(turn: Turn, changed: readonly Found[]): Promise<OutsideMove[]>;
    commit(turn: Turn, moves: readonly OutsideMove[]): Promise<() => Promise<void>>;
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
  /** Whether the workspace's folder was not there at the last sweep (0821), said once for as long as it is not. */
  private away = false;
  /** Files deleted outside the app, many at once, held until the person says whether they go for everyone (0821). */
  private readonly heldGone = new Set<string>();
  /** Those of them the person said go for everyone: committed as any, from now on. */
  private readonly confirmed = new Set<string>();
  /** When each file found gone was first found so (GONE_SETTLE_MS). */
  private readonly goneSince = new Map<string, number>();
  /** When each deletion made outside the app and not asked of the person was committed (GONE_WINDOW_MS). */
  private readonly goneLately: number[] = [];
  /**
   * Files just put back (answerHeld; host.ts, putBackDeletedElsewhere), looked at with whatever else is, and by themselves after GONE_SETTLE_MS. One
   * deleted again before the watcher looked at it is told of by nothing: gone it was, and gone it is.
   */
  private readonly putBack = new Set<string>();
  private putBackTimer: NodeJS.Timeout | null = null;

  constructor(private readonly host: OutsideFilesHost, private readonly port: OutsideFilesPort) {}

  /** Commit what changed at `path` (a file, or a folder's files), or everywhere (null), once it settles. */
  soon(path: string | null, ms = this.host.timings.outsideCommitMs): void {
    if (this.closed) return;
    if (path === null) this.everything = true;
    else this.pending.add(path);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), ms);
    this.timer.unref?.();
  }

  /**
   * Commit what changed everywhere now, with whatever was waiting to be (0986: the start's look, held back by the hub):
   * done once it is committed, or could not be.
   */
  sweep(): Promise<void> {
    if (this.closed) return Promise.resolve();
    this.everything = true;
    if (this.timer) clearTimeout(this.timer);
    return this.run();
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.putBackTimer) clearTimeout(this.putBackTimer);
    this.putBackTimer = null;
  }

  private run(): Promise<void> {
    this.timer = null;
    const scope = this.everything ? null : [...new Set([...this.pending, ...this.putBack])];
    this.everything = false;
    this.pending.clear();
    return this.host.serial((turn) => this.commit(turn, scope))
      // At the top of an arranged folder (0306), as a file added in the app is: after, in a turn of its own.
      .then((made) => (made.length ? this.host.placeNew(made) : undefined))
      // And what moves leave to follow (0800), each in turns of its own.
      .then(async () => {
        const after = this.afterTurn.splice(0);
        for (const fn of after) await fn();
      })
      .catch((e) => this.host.log(`could not commit what changed outside the app: ${(e as Error).message}`));
  }

  /** Look again at files just put back, once the watcher has had time to see them there. */
  lookAgainAt(paths: readonly string[]): void {
    if (this.closed) return;
    for (const p of paths) this.putBack.add(p);
    if (this.putBackTimer) clearTimeout(this.putBackTimer);
    this.putBackTimer = setTimeout(() => {
      this.putBackTimer = null;
      for (const p of this.putBack) this.soon(p);
      this.putBack.clear();
    }, GONE_SETTLE_MS);
    this.putBackTimer.unref?.();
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
   * Never what the computer makes for itself (SYSTEM_FILE), a link (0037), or a file still being written. Returns the
   * files it added.
   */
  async commit(turn: Turn, scope: string[] | null): Promise<string[]> {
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
    // Nor from a folder that is not the workspace's now (0821): its disk taken away leaves it gone, or an empty folder in
    // its place, where every file would read as deleted.
    if (!(await this.host.folder.here())) {
      if (!this.away) this.host.log('the workspace’s folder is not there (its disk taken away, or the folder moved): nothing changed outside the app is committed until it is back');
      this.away = true;
      this.again(scope, AWAY_RETRY_MS);
      return [];
    }
    this.away = false;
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
    const goneUnsettled: string[] = [];
    const goneFound = new Set(found.filter((f) => f.kind === 'gone').map((f) => f.path));
    for (const p of [...this.goneSince.keys()]) if (inScope(p) && !goneFound.has(p)) this.goneSince.delete(p);
    const settled: { f: Found; st: Stats | null }[] = [];
    for (const f of found) {
      if (SYSTEM_FILE.test(f.path) || this.port.held(f.path)) continue;
      // A name with a backslash or a control character, made outside the app (a Mac's or Linux's file browser, git): no
      // path of the workspace's (workspace-paths.ts, 0966), neither committed nor taken for deleted; said, as any name
      // other computers could not have.
      if (unnameable(f.path)) {
        this.notSynced.set(f.path, `Not synced: ${unportablePath(f.path)}. Rename it to sync it`);
        continue;
      }
      let st: Stats | null = null;
      try {
        st = await lstat(this.host.resolvePath(f.path, { link: 'self' }));
      } catch (e) {
        // Gone, or not to be reached (a folder in its path become a link): as git has it. Not where the disk could not
        // say (a disk's error, a network drive dropped, too many files open): looked at again, never taken for deleted
        // (0818).
        const code = (e as NodeJS.ErrnoException).code;
        if (code && code !== 'ENOENT' && code !== 'ENOTDIR') {
          unsettled.push(f.path);
          continue;
        }
      }
      if (st && !st.isFile()) continue;
      if (!st && f.kind === 'new') continue;
      // Kept in the cloud alone, its placeholder in its place (iCloud Drive): not deleted (0832). Committed as it is once
      // it is back on the disk.
      if (!st && f.kind === 'gone' && (await exists(this.host.resolvePath(cloudPlaceholderOf(f.path), { link: 'self' })))) continue;
      // When it was first found gone: deletions are judged once none has come for a while (GONE_SETTLE_MS, below).
      if (!st && f.kind === 'gone' && !this.confirmed.has(f.path) && !this.goneSince.has(f.path)) this.goneSince.set(f.path, Date.now());
      // Still being written (a large copy): looked at again once it has settled.
      if (st && Date.now() - st.mtimeMs < settleMs) {
        unsettled.push(f.path);
        continue;
      }
      settled.push({ f, st });
    }
    // A burst of deletions judged whole (0821): none taken until none has come for GONE_SETTLE_MS, as the watcher tells of
    // a folder emptied a few files at a time; and new files wait with them, as a move made in the file browser is one
    // of each (0800), found together.
    const lastGone = Math.max(0, ...this.goneSince.values());
    if (Date.now() - lastGone < GONE_SETTLE_MS) {
      for (const { f } of settled) if (f.kind === 'new' || (f.kind === 'gone' && !this.confirmed.has(f.path))) goneUnsettled.push(f.path);
      settled.splice(0, settled.length, ...settled.filter(({ f }) => !goneUnsettled.includes(f.path)));
    }
    // Moves made in the file browser (0800): done as the app does one, what is kept beside a document with it; the rest
    // as before. Only where something went and something came.
    const moves = this.port.moves && settled.some(({ f }) => f.kind === 'gone') && settled.some(({ f }) => f.kind === 'new') ? await this.port.moves.find(turn, settled.map(({ f }) => f)) : [];
    const moved = new Set(moves.flatMap((m) => [m.from, m.to, ...m.files]));
    if (moves.length) this.afterTurn.push(await this.port.moves!.commit(turn, moves));
    await this.holdMany(settled.filter(({ f }) => f.kind === 'gone' && !moved.has(f.path)).map(({ f }) => f.path), inScope);
    for (const { f, st } of settled) {
      if (moved.has(f.path) || this.heldGone.has(f.path)) continue;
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
    if (goneUnsettled.length) this.again(goneUnsettled, GONE_SETTLE_MS);
    const made: string[] = [];
    if (own.length) {
      const message = await this.message(own);
      // The pages were told of them as the watcher saw them change (outside.ts).
      if (await this.host.commitPaths(turn, own.map((f) => f.path), message, [], [], { told: true })) {
        this.host.log(`committed what changed outside the app: ${message}`);
        // Counted with those to come (GONE_WINDOW_MS); not those the person said go.
        for (const f of own) if (f.kind === 'gone' && !this.confirmed.has(f.path)) this.goneLately.push(Date.now());
      }
      for (const f of own) this.goneSince.delete(f.path);
      made.push(...own.filter((f) => f.kind === 'new').map((f) => f.path));
    }
    for (const [space, files] of intoSpace) {
      const message = await this.message(files);
      if (await this.host.commitIntoSpace(turn, space, files.map((f) => f.path), message)) this.host.log(`committed what was made outside the app, into its space: ${message}`);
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
      // A space's, which the workspace's own branch has still (1000 A17): looked at with the spaces', below.
      if (this.host.spaces?.spaceOf(path)) continue;
      out.push({ path, kind: code === '??' || code.startsWith('A') ? 'new' : code.includes('D') ? 'gone' : 'changed' });
    }
    const bySpace = new Map<string, string[]>();
    for (const [p, id] of this.host.spaces?.entries() ?? []) if (inScope(p)) bySpace.set(id, [...(bySpace.get(id) ?? []), p]);
    // Looked at whole (a start), those not changed since the last look are not read again.
    const all = [...bySpace.values()].flat();
    const hashed = scope === null && this.port.hashedAll && all.length ? new Map((await this.port.hashedAll(all)).map((h, i) => [all[i]!, h])) : null;
    for (const [id, paths] of bySpace) {
      const ref = this.host.spaces.refOf(id);
      if (!ref) continue;
      const blobs = new Map((await this.host.git.list(ref, { recursive: true, paths, mayFail: true })).map((e) => [e.path, e.oid]));
      const hashes = hashed ? paths.map((p) => hashed.get(p) ?? null) : await this.host.git.hashFiles(paths);
      paths.forEach((p, i) => {
        if (hashes[i] !== blobs.get(p)) out.push({ path: p, kind: hashes[i] === null ? 'gone' : 'changed' });
      });
    }
    return out;
  }

  /**
   * Hold deletions made outside the app where they are many (0821): a folder emptied by no one's choice (a sync program
   * clearing it a moment, a script, a folder deleted by mistake) would otherwise be deleted on every device. Held, not
   * committed, until the person says (answerHeld); those gone while some are held join them. Those back are let go.
   */
  private async holdMany(gone: string[], inScope: (p: string) => boolean): Promise<void> {
    const now = new Set(gone);
    for (const p of [...this.heldGone]) {
      if (!inScope(p) || now.has(p)) continue;
      this.heldGone.delete(p);
      this.goneSince.delete(p);
    }
    for (const p of [...this.confirmed]) if (inScope(p) && !now.has(p)) this.confirmed.delete(p);
    const asked = gone.filter((p) => !this.confirmed.has(p) && !this.heldGone.has(p));
    // With those deleted outside the app in the last minutes (0832): taken away a few at a time, many are many.
    while (this.goneLately.length && Date.now() - this.goneLately[0]! > GONE_WINDOW_MS) this.goneLately.shift();
    if (this.port.asks && asked.length && (this.heldGone.size || (await this.many(asked.length, this.goneLately.length)))) {
      for (const p of asked) this.heldGone.add(p);
      this.host.log(`${asked.length} files deleted outside the app: held, not deleted for anyone else, until you say whether they go (${this.heldGone.size} held)`);
    }
    this.sayHeld();
  }

  /** Those held as last told (heldNow). */
  private heldSaid = '';

  /** The deletions held told where they changed. */
  private sayHeld(): void {
    const paths = this.held();
    const now = paths.join('\n');
    if (now === this.heldSaid) return;
    this.heldSaid = now;
    this.port.heldNow?.(paths);
  }

  /**
   * Whether `n` files gone now, with `before` deleted outside the app in the last minutes, are many (MANY_GONE), of the
   * workspace's files as they were before those.
   */
  private async many(n: number, before = 0): Promise<boolean> {
    const all = n + before;
    if (all > MANY_GONE) return true;
    if (all < 3) return false;
    return manyGone(all, (await this.host.git.list('HEAD', { recursive: true, mayFail: true })).filter((e) => e.type === 'blob').length + before);
  }

  /** The files deleted outside the app held for the person's answer (0821), in order. */
  held(): string[] {
    return [...this.heldGone].sort();
  }

  /**
   * The person's answer to the deletions held (0821): `delete`, they go for everyone, committed as any deletion made
   * outside the app; `restore`, each put back as its last commit has it. What it did it to.
   */
  async answerHeld(turn: Turn, answer: 'delete' | 'restore'): Promise<string[]> {
    const paths = this.held();
    this.heldGone.clear();
    this.sayHeld();
    // Gone no longer, or gone for good: a later deletion of the same file is a burst of its own.
    for (const p of paths) this.goneSince.delete(p);
    if (answer === 'delete') {
      for (const p of paths) this.confirmed.add(p);
      await this.commit(turn, paths);
    } else {
      for (const p of paths) {
        const abs = this.host.resolvePath(p);
        if (await exists(abs)) continue;
        const ref = this.host.refFor(p);
        const bytes = await this.host.git.fileAt(ref, p);
        if (!bytes) continue;
        const entry = (await this.host.git.list(ref, { paths: [p], mayFail: true }))[0];
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, bytes, { executable: entry?.mode === '100755' });
      }
      this.lookAgainAt(paths);
      this.host.log(`put back ${paths.length} files deleted outside the app, as last committed`);
    }
    return paths;
  }

  /** Why a file is not committed, in words for the file list; null where it is. */
  private async whyNot(f: Found, st: Stats | null): Promise<string | null> {
    if (st && st.size > MAX_FILE_BYTES) return 'Larger than 50 MB, so it stays on this computer and is not synced';
    if (f.kind === 'new') {
      const why = unportablePath(f.path);
      if (why) return `Not synced: ${why}. Rename it to sync it`;
    }
    if (this.host.peers && !(await this.host.peers.access(f.path)).canWrite) return 'You can’t change this file. Your changes stay on this computer, not synced.';
    return null;
  }

  /** What to call the commit: a file's change as the app says one (Create, Edit, Delete), a rename, or how many. */
  private async message(files: Found[]): Promise<string> {
    const name = (p: string) => p.slice(p.lastIndexOf('/') + 1);
    if (files.length === 1) {
      const { path, kind } = files[0]!;
      if (kind === 'gone') return `Delete ${name(path)}`;
      const abs = this.host.resolvePath(path, { link: 'self' });
      // eslint-disable-next-line kuraa/read-not-absent -- commit message only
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
