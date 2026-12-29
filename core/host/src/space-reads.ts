// What each audience reads (0066): the space a file is in and the ref it is read from, what code run for a document
// may read (0081, 0107), and the changes to a file a merge kept out (0072).
import { lstat, readFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import { HttpError } from './base/errors.js';
import { madeFrom, missingFrom, putTogether, zipOf, type MadeFrom } from './madefrom.js';
import type { Peers } from './peers/index.js';
import { notKeptAt, NotKeptLately, notTaken, type NotKept, type NotKeptLate } from './not-kept.js';
import type { Repository } from './repository.js';
import type { RoomRecord } from './room-records.js';
import type { Spaces } from './spaces.js';
import { isHiddenPath } from './workspace-paths.js';

/** What reading by audience is given of the host (host.ts, which passes itself). */
export interface SpaceReadsHost {
  readonly git: Repository;
  readonly dir: string;
  readonly spaces: Spaces;
  readonly peers: Peers | null;
  resolvePath(path: string, o?: { link?: 'self' }): string;
}

/** The workspace as each audience reads it. */
export class SpaceReads {
  constructor(private readonly host: SpaceReadsHost) {}

  /** The space a file is in (null: the workspace's own). */
  spaceOf(path: string): string | null {
    return this.host.spaces?.spaceOf(path) ?? null;
  }

  /** The ref a file is committed on and read from: its space's (spaces.ts), or HEAD for the workspace's own. */
  refFor(path: string): string {
    const space = this.host.spaces?.spaceOf(path);
    return (space && this.host.spaces.refOf(space)) || 'HEAD';
  }

  /**
   * The space a room was opened for, where its file is now read by others (0066): a commit on the workspace's own
   * branch took its path (where both have one, the wider shows: spaces.ts), or it went to other readers, or out of
   * the space, on another device. Null where it is read as it was.
   */
  widened(rec: RoomRecord): string | null {
    if (!rec.openedIn || !this.host.spaces) return null;
    const now = rec.madeInSpace ?? this.host.spaces.spaceOf(rec.path);
    return now === rec.openedIn ? null : rec.openedIn;
  }

  /**
   * The files code run for a document must not see (0066): those of spaces
   * whose readers are not everyone who reads the document. Data flows from
   * wider to narrower audiences, never back.
   */
  async hiddenFrom(path: string): Promise<string[]> {
    const entries = this.host.spaces?.entries() ?? [];
    if (!entries.length || !this.host.peers) return [];
    const holds = await this.wideEnough(path);
    // In the order of their paths: the index's own is the order they came in (a file added to a space here goes last,
    // until the spaces are next read whole: Spaces.took, refresh), which would make the same files a different list.
    return entries.filter(([, space]) => !holds(space)).map(([p]) => p).sort();
  }

  /** Whether code run for a document may read a space: everyone who reads the document reads it (0066). */
  private async wideEnough(path: string): Promise<(space: string) => boolean> {
    if (!this.host.peers) return () => false;
    const policy = await this.host.peers.node.identity.policy();
    const readers = policy.readers(this.spaceOf(path));
    const wide = new Map<string, boolean>();
    return (space: string) => {
      if (!wide.has(space)) {
        const theirs = policy.readers(space);
        wide.set(space, [...readers].every((r) => theirs.has(r)));
      }
      return wide.get(space)!;
    };
  }

  /** What code run for a document reads now (0081): the commit of each history it may read, and the files that differ. */
  async madeFrom(path: string): Promise<MadeFrom> {
    const ids = this.host.spaces?.ids() ?? [];
    const holds = ids.length ? await this.wideEnough(path) : () => false;
    const entries = this.host.spaces?.entries() ?? [];
    const spaces = ids.filter(holds).map((id) => ({ id, ref: this.host.spaces.refOf(id)!, files: entries.filter(([, s]) => s === id).map(([p]) => p) }));
    return madeFrom(this.host.git, this.host.dir, spaces);
  }

  /**
   * The files an output was made from, as a zip, or why they cannot be had: a commit no longer here (a
   * space this device no longer holds, say).
   */
  async madeFromZip(made: MadeFrom, name: string): Promise<Buffer> {
    const missing = await missingFrom(this.host.git, made);
    if (missing) throw new HttpError(410, `The files it was made from are no longer all here (${missing.slice(0, 7)} is missing).`);
    return zipOf(this.host.git, await putTogether(this.host.git, made), name);
  }

  /**
   * A workspace file a renderer with no environment reads for a document
   * (0107: an image, a bibliography), as a render in Podman would see it: inside
   * the workspace, not .git, through no link, not in a space hidden from the
   * document's readers (0066), a plain file of a sensible size; null if not.
   */
  async readForRender(path: string, file: string): Promise<Buffer | null> {
    let abs: string;
    try {
      abs = this.host.resolvePath(file);
    } catch {
      return null;
    }
    const rel = relative(this.host.dir, abs).split(sep).join('/');
    if (!rel || isHiddenPath(this.host.dir, rel, await this.hiddenFrom(path))) return null;
    // eslint-disable-next-line kuraa/read-not-absent -- null render
    const st = await lstat(abs).catch(() => null);
    if (!st?.isFile() || st.size > 256 * 1024 * 1024) return null;
    // eslint-disable-next-line kuraa/read-not-absent -- null render
    return readFile(abs).catch(() => null);
  }

  private notKeptMemo = new Map<string, NotKept[]>();

  /**
   * Changes to a file that were not kept (0072): made by someone who may not
   * change it, kept out by a merge, which says so (`Kuraa-Refused: <commit>
   * <path>`). Each the commit proposing its text, and the merge; newest first.
   * Before them, those no other device took live, kept here alone (not-kept.ts).
   * Never the file's text: they stay in its history, to read and take up.
   */
  async notKept(path: string): Promise<NotKept[]> {
    return [...(await notTaken(this.host.git, path)), ...(await this.keptOut(path))];
  }

  private lately: NotKeptLately | null = null;

  /** Every file's changes not kept lately (1084), whoever made them, the latest first (not-kept.ts, NotKeptLately). */
  notKeptLately(): Promise<NotKeptLate[]> {
    this.lately ??= new NotKeptLately(this.host.git);
    return this.lately.in(['HEAD', ...(this.host.spaces?.ids() ?? []).flatMap((id) => this.host.spaces.refOf(id) ?? [])]);
  }

  private async keptOut(path: string): Promise<NotKept[]> {
    const ref = this.refFor(path);
    const tip = await this.host.git.commitAt(ref);
    if (!tip) return [];
    const key = `${tip}\0${path}`;
    const had = this.notKeptMemo.get(key);
    if (had) return had;
    const out = await notKeptAt(this.host.git, tip, path);
    if (this.notKeptMemo.size > 200) this.notKeptMemo.clear();
    this.notKeptMemo.set(key, out);
    return out;
  }
}
