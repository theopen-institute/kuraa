// What a delete took away, kept a while so it can be undone (0397): the files and folders moved out of the working
// tree into the repository's own folder (`.git/kuraa/work/deleted/<id>/`), which nothing syncs, and moved back on undo.
// Moving keeps everything git does not: files it ignores or was never told of, a space's files with their space's
// history beside them, links as links. A rename on one disk costs nothing however much is held; where the repository's
// folder is on another disk, or a move fails, it is copied aside and then removed (0832), never removed unkept: where
// even a copy cannot be made, the delete stops.
//
// Held until the host next opens the workspace, for a day at most, and the last HOLD_MOST deletes only: an undo is
// for what was just done, the history keeps the rest. What is let go of then is put away (`away`: the system's Trash, or
// kept by Kuraa a while, putAway.ts), never deleted outright (0809): the history keeps only what was committed, and a
// file git ignores, one too large to commit, or one never told of was held nowhere else.
import { lstatSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, rmdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { absent, isThere, renameOver, writeAtomic } from './base/files.js';

/** How many deletes are held at once: the oldest let go of beyond. */
export const HOLD_MOST = 20;
/** How long a delete is held at most. */
export const HOLD_MS = 24 * 60 * 60_000;

/** Where a deleted file stood in its folder's order (0093): after `after` (null: first). */
export interface HeldPlace { folder: string; name: string; after: string | null }

/** What is kept of a delete beside its files. */
interface HeldNote {
  /** When it was deleted (ms). */
  at: number;
  /** What was asked to be deleted, as said in the commit. */
  path: string;
  /** What was moved away, each a file or a folder with everything in it, from the workspace's top. */
  paths: string[];
  place: HeldPlace | null;
  /** The files of spaces among what was moved away, each with its space (0066): put back there, never into the workspace's own. */
  spaces?: Record<string, string>;
}

/** An undo's id: as delete gave it. */
export const HELD_ID = /^[0-9a-f]{16}$/;

// Only "no such file" is none (0832): a file that could not be looked at is never written over, nor its hold removed.
const exists = isThere;
const isFolder = (abs: string) => {
  try {
    return lstatSync(abs).isDirectory();
    // eslint-disable-next-line kuraa/read-not-absent -- errs toward a clash, refused
  } catch {
    return false;
  }
};

export class DeletedFiles {
  /**
   * `dir`: where deletes are held; `resolve`: a workspace path's place on disk, a link itself; `away`: a folder of what
   * a delete took put away for good (the Trash, or kept a while), never deleted.
   */
  constructor(private readonly dir: () => string, private readonly resolve: (path: string) => string, private readonly log: (m: string) => void, private readonly away: (folder: string) => Promise<void>) {}

  /** Everything held let go of (put away): as the host opens the workspace, what an earlier run held is no one's to undo. */
  async clear(): Promise<void> {
    // Each let go of (put away); what could not be read, or put away, stays held, never removed with the rest (0832).
    for (const id of await readdir(this.dir()).catch((e) => absent(e, [] as string[]))) await this.letGo(id);
    await rmdir(this.dir()).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') this.log(`deleted files not all let go of, kept in ${this.dir()}: ${e.message}`);
    });
  }

  /**
   * A held delete let go of: its files put away, in a folder named for what was deleted (as the Trash shows it), with
   * the paths they had in it; then the hold of it removed. One that cannot be put away stays held, said.
   */
  private async letGo(id: string): Promise<void> {
    const at = join(this.dir(), id);
    const files = join(at, 'files');
    if (exists(files) && (await readdir(files).catch((e) => absent(e, [] as string[]))).length) {
      const note = await this.note(id);
      const named = join(at, basename(note?.path ?? '') || 'deleted');
      try {
        await renameOver(files, named);
        await this.away(named);
      } catch (e) {
        this.log(`could not put away what a delete took (${note?.path ?? id}): kept in ${at}: ${(e as Error).message}`);
        return;
      }
    }
    await rm(at, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  }

  /**
   * Begin holding a delete: a place for its files, the oldest let go of beyond what is kept. Then `take` each path
   * (instead of removing it) and `keep` it; or `drop`, removing what was not taken, where one could not be.
   */
  async begin(path: string, place: HeldPlace | null): Promise<Holding> {
    await this.prune();
    const id = randomBytes(8).toString('hex');
    const at = join(this.dir(), id);
    await mkdir(join(at, 'files'), { recursive: true });
    return new Holding(id, at, { at: Date.now(), path, paths: [], place }, this.resolve, () => this.letGo(id));
  }

  /** Let go of what is held beyond HOLD_MOST - 1 (one is about to be added) and what is older than HOLD_MS. */
  private async prune(): Promise<void> {
    const notes: { id: string; at: number }[] = [];
    // eslint-disable-next-line kuraa/read-not-absent -- nothing pruned, kept longer
    for (const id of await readdir(this.dir()).catch(() => [] as string[])) {
      const note = await this.note(id);
      notes.push({ id, at: note?.at ?? 0 });
    }
    notes.sort((a, b) => b.at - a.at);
    const now = Date.now();
    for (const [i, n] of notes.entries()) {
      if (i >= HOLD_MOST - 1 || now - n.at > HOLD_MS || !HELD_ID.test(n.id)) await this.letGo(n.id);
    }
  }

  private async note(id: string): Promise<HeldNote | null> {
    if (!HELD_ID.test(id)) return null;
    try {
      return JSON.parse(await readFile(join(this.dir(), id, 'note.json'), 'utf8')) as HeldNote;
      // eslint-disable-next-line kuraa/read-not-absent -- released sooner, but put in the Trash, never deleted
    } catch {
      return null;
    }
  }

  /** A held delete's hold removed, its files put back already (putBack). */
  async forget(id: string): Promise<void> {
    await rm(join(this.dir(), id), { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  }

  /** What a held delete would put back, or null where it is no longer held. */
  async held(id: string): Promise<{ path: string; paths: string[]; place: HeldPlace | null; spaces: Map<string, string> } | null> {
    const note = await this.note(id);
    if (!note || Date.now() - note.at > HOLD_MS || !note.paths.length) return null;
    return { path: note.path, paths: note.paths, place: note.place, spaces: new Map(Object.entries(note.spaces ?? {})) };
  }

  /**
   * The paths a held delete would put back where something is now (someone made a file of the same name since). A
   * folder there is no clash where nothing in it would be put over: what was held goes in beside what is there. Nor is
   * a file that yields to what is there (`yields`: another person's own, 1120).
   */
  async clashes(id: string, yields: (path: string) => boolean = () => false): Promise<string[]> {
    const note = await this.note(id);
    if (!note) return [];
    const out: string[] = [];
    const look = async (path: string, from: string) => {
      const to = this.resolve(path);
      if (!exists(to)) return;
      if (!isFolder(from) || !isFolder(to)) return void (yields(path) || out.push(path));
      for (const name of await readdir(from)) await look(`${path}/${name}`, join(from, name));
    };
    for (const p of note.paths) await look(p, join(this.dir(), id, 'files', p));
    return out;
  }

  /**
   * Put a held delete's files back where they were (checked first: `clashes`); what was put back, from the top. One that
   * yields to what is there now is let go of: it came by a sync, so the history has it.
   */
  async putBack(id: string, yields: (path: string) => boolean = () => false): Promise<string[]> {
    const note = await this.note(id);
    if (!note) return [];
    const put = async (path: string, from: string) => {
      const to = this.resolve(path);
      if (!exists(to)) {
        await mkdir(dirname(to), { recursive: true });
        await renameOver(from, to);
      } else if (isFolder(from) && isFolder(to)) {
        for (const name of await readdir(from)) await put(`${path}/${name}`, join(from, name));
      } else if (!yields(path)) throw new Error(`${path} is there again`);
    };
    for (const p of note.paths) await put(p, join(this.dir(), id, 'files', p));
    await this.forget(id);
    return note.paths;
  }
}

/** Whether a folder holds any file (or link), however deep: one that cannot be read, taken to (nothing removed for it). */
async function holdsFiles(dir: string): Promise<boolean> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== 'ENOENT';
  }
  for (const name of names) if (!isFolder(join(dir, name)) || (await holdsFiles(join(dir, name)))) return true;
  return false;
}

/** A delete being held: its files taken one by one, then kept (with its note) or dropped. */
export class Holding {
  constructor(readonly id: string, private readonly at: string, private readonly note: HeldNote, private readonly resolve: (path: string) => string, private readonly letGo: () => Promise<void>) {}

  /**
   * Take a file or folder away from the working tree into the hold (where the delete would have removed it). Where it
   * cannot be moved (another disk, a file held open), copied there whole, then removed (0832): never removed unkept, as
   * a file git ignores or was never told of is held nowhere else. Thrown where it cannot be copied either (the delete
   * stops, and what it took is given back), or removed once copied (given back too, the copy with it).
   */
  async take(path: string): Promise<void> {
    const from = this.resolve(path);
    if (!exists(from)) return;
    const to = join(this.at, 'files', path);
    await mkdir(dirname(to), { recursive: true });
    try {
      await renameOver(from, to);
      this.note.paths.push(path);
      return;
    } catch { /* copied instead, below */ }
    try {
      await cp(from, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true, errorOnExist: true, force: false });
    } catch (e) {
      await rm(to, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
      throw new Error(`${path} could not be kept aside (${(e as Error).message}), so it was not deleted`, { cause: e });
    }
    this.note.paths.push(path);
    await rm(from, { recursive: true, force: true, maxRetries: 5 });
  }

  /** Which space each file of a space being taken is in (Spaces.spacesOf), for an undo to put it back there. */
  inSpaces(files: ReadonlyMap<string, string>): void {
    if (files.size) this.note.spaces = { ...this.note.spaces, ...Object.fromEntries(files) };
  }

  /** The folder above a path taken, removed if that left it empty (as a companion's removal does). */
  async tidyAbove(path: string): Promise<void> {
    await rmdir(dirname(this.resolve(path))).catch(() => undefined);
  }

  /** Done: its id, to undo it by; null where nothing was taken. */
  async keep(): Promise<string | null> {
    if (!this.note.paths.length) {
      await rm(this.at, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
      return null;
    }
    await writeAtomic(join(this.at, 'note.json'), JSON.stringify(this.note));
    return this.id;
  }

  /**
   * The delete failed before it was done: what was taken goes back where it was, and nothing is held. Into a folder
   * there again (one only partly removed), what of it is not there; what cannot go back is put away (0832: the Trash),
   * never removed.
   */
  async giveBack(): Promise<void> {
    const back = async (from: string, to: string) => {
      if (!exists(to)) {
        await mkdir(dirname(to), { recursive: true }).catch(() => undefined);
        await renameOver(from, to).catch(() => undefined);
      } else if (isFolder(from) && isFolder(to)) {
        // eslint-disable-next-line kuraa/read-not-absent -- none put back: what stays in the hold is put away, never removed
        for (const name of await readdir(from).catch(() => [] as string[])) await back(join(from, name), join(to, name));
      }
    };
    for (const p of [...this.note.paths].reverse()) await back(join(this.at, 'files', p), this.resolve(p));
    if (await holdsFiles(join(this.at, 'files'))) await this.letGo();
    else await rm(this.at, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
  }
}
