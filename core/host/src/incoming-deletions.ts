// Files another device's work deletes, put away on this one, never removed outright (0822): to the system's Trash, or
// kept by Kuraa a while where the device gives none (putAway.ts), as a delete made in the app is let go of (0814). Each
// is linked aside (no copy, on the same disk) before the change that removes it, so that a change that fails leaves
// the folder as it was; once the change is made, what was linked aside is put away, in a folder named for the
// workspace. Many at once (as many as 0821 asks of deletions made outside the app) are told to the person, once.
import { copyFile, link, lstat, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { manyGone } from './outside-files.js';
import { absent, readIfThere, writeAtomic } from './base/files.js';

/** Many files deleted on other devices, put away here, told to the person once (0822). */
export interface DeletedElsewhere {
  id: string;
  at: string;
  /** How many files were put away. */
  count: number;
  /** Which, from the workspace's top. */
  paths: string[];
  /** The commit that still had them, from which they are put back for everyone (0824). */
  from: string;
  /** The space they were in, if one (0066). */
  space?: string;
  /** Who made the commits that deleted them, as they signed them. */
  by: string[];
  /** Where they went: the system's Trash, or kept by Kuraa (its folder). */
  where: { trash: true } | { kept: string };
}

export interface IncomingDeletionsOptions {
  /** Where files are linked aside: on the workspace's disk, beside its history (`.git/kuraa`). */
  dir(): string;
  /** A workspace path's place on disk, a link itself. */
  resolve(path: string): string;
  /** A folder put away for good: where it went. */
  away(folder: string): Promise<{ trash: true } | { kept: string } | { gone: true }>;
  /** The workspace's name, for the folder put away. */
  name(): string;
  /** Many put away at once: told (0822), as it is. */
  told?(notice: DeletedElsewhere): void;
  log(message: string): void;
}

/** Files linked aside before a change that removes them (keep): put away once it is made (done), or forgotten (drop). */
export interface KeptAside {
  readonly paths: readonly string[];
  /**
   * The change was made: what was linked aside put away; told where many (of `files` the workspace had), with the commit
   * that still had them (`from`) and their space, if one, to put them back from.
   */
  done(o: { by: string[]; files: number; from: string; space?: string }): Promise<void>;
  /** The change was not made: nothing put away. */
  drop(): Promise<void>;
}

/** A name a folder may have on every system, from the workspace's. */
const folderName = (name: string, why: string) => `${name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'Workspace'} (${why})`;

export class IncomingDeletions {
  private told: DeletedElsewhere[] = [];

  constructor(private readonly o: IncomingDeletionsOptions) {}

  /**
   * Link aside the files of `paths` this folder has (each a file: links and folders are git's to take as they are),
   * before what removes them. Null where none is here. `o.why`: what takes them away, in the name of the folder they
   * are put away in and the log (another device's deletion, else).
   */
  async keep(paths: readonly string[], o: { why?: string } = {}): Promise<KeptAside | null> {
    const why = o.why ?? 'deleted on another device';
    const hold = join(this.o.dir(), randomBytes(8).toString('hex'));
    const top = join(hold, folderName(this.o.name(), why));
    const kept: string[] = [];
    for (const p of paths) {
      const abs = this.o.resolve(p);
      // Not there only where there is no such file (0832): one that could not be looked at stops the change, never
      // removed unkept.
      const st = await lstat(abs).catch((e) => absent(e, null));
      if (!st?.isFile()) continue;
      const to = join(top, ...p.split('/'));
      try {
        await mkdir(dirname(to), { recursive: true });
        // Linked: no copy, and the file's bytes stay once the change unlinks its name. Copied where the disk keeps no links.
        await link(abs, to).catch(() => copyFile(abs, to));
        kept.push(p);
      } catch (e) {
        this.o.log(`could not keep ${p} aside before another device's deletion of it: ${(e as Error).message}`);
      }
    }
    if (!kept.length) {
      await rm(hold, { recursive: true, force: true });
      return null;
    }
    return {
      paths: kept,
      done: async ({ by, files, from, space }) => {
        const went = await this.o.away(top);
        await rm(hold, { recursive: true, force: true });
        if ('gone' in went) return;
        this.o.log(`${kept.length} files ${why} put ${'trash' in went ? 'in the Trash' : `away in ${went.kept}`}`);
        if (manyGone(kept.length, files)) {
          const notice: DeletedElsewhere = { id: randomBytes(8).toString('hex'), at: new Date().toISOString(), count: kept.length, paths: kept, from, ...(space ? { space } : {}), by, where: went };
          this.told = [...this.told.slice(-9), notice];
          await this.write();
          this.o.told?.(notice);
        }
      },
      drop: () => rm(hold, { recursive: true, force: true }),
    };
  }

  /** Many files deleted on other devices and put away here, not yet seen by the person. */
  notices(): DeletedElsewhere[] {
    return [...this.told];
  }

  /** One seen, or put back. */
  dismiss(id: string): void {
    this.told = this.told.filter((t) => t.id !== id);
    void this.write();
  }

  /** Those told, kept beside what is linked aside: so that one told before the host last closed can still be put back (1113 §5). */
  private file(): string {
    return join(this.o.dir(), TOLD_FILE);
  }

  /** Those told before the host last closed, read as it opens. */
  async load(): Promise<void> {
    try {
      const text = await readIfThere(this.file());
      const was = text === null ? [] : (JSON.parse(text) as unknown);
      if (Array.isArray(was)) this.told = (was as DeletedElsewhere[]).filter((t) => typeof t?.id === 'string' && Array.isArray(t.paths) && typeof t.from === 'string').slice(-10);
    } catch (e) {
      // Not to be read, or not as written: none told of from before, and the files are where they were put away.
      this.o.log(`could not read which files deleted on another device were told of: ${(e as Error).message}`);
    }
  }

  /** The last write, each after the one before. */
  private writing: Promise<void> = Promise.resolve();

  private write(): Promise<void> {
    this.writing = this.writing.then(async () => {
      try {
        await mkdir(this.o.dir(), { recursive: true });
        await writeAtomic(this.file(), JSON.stringify(this.told));
      } catch (e) {
        this.o.log(`could not keep which files deleted on another device were told of: ${(e as Error).message}`);
      }
    });
    return this.writing;
  }

  /** Once those told are written as they are now (as the host closes). */
  written(): Promise<void> {
    return this.writing;
  }
}

/** The file those told are kept in, in the folder files are linked aside in. */
const TOLD_FILE = 'told.json';
