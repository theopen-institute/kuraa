// Histories whose folder is gone (docs/decisions/1066-the-state-folder-sorted.md): a workspace's git folder is kept
// beside its folder (0700), and stays when that folder is deleted or moved outside Kuraa and nothing lists it any more.
// Settings › Host lists them, and each goes only as its owner asks: to the Trash, else kept thirty days (putAway.ts), as
// it may be the last copy of what was in it. Never one a listed workspace has (its own way back is Find it…, 0700), nor
// one whose folder is on a disk not connected now.
import { lstat, readdir } from 'node:fs/promises';
import { basename, join, parse, resolve, sep } from 'node:path';
import { absent, isThereAsync, readIfThere } from './base/files.js';
import { HttpError } from './base/errors.js';
import { stateDirIn } from './base/stateFolder.js';
import { taken, type Taken } from './diskUse.js';
import { lockHolder } from './processLock.js';
import { repositoryAt } from './repositoryAt.js';
import { FOLDER_SETTING } from './repositoryHome.js';

export interface LeftHistory extends Taken {
  /** Its git folder's name: `Novel-3f9a2c.git`. */
  id: string;
  /** The folder it was of: its name, and where it was. */
  name: string;
  folder: string;
  /** How many versions it holds, and when the last was made (ms since 1970); null where it holds none, or cannot be read. */
  versions: number | null;
  last: number | null;
}

/** Where a system puts the disks connected to it, each by its name: a Mac's, and Linux's (by the account, or not). */
const DISKS = [/^\/Volumes\/[^/]+/, /^\/media\/[^/]+(\/[^/]+)?/, /^\/run\/media\/[^/]+\/[^/]+/, /^\/mnt\/[^/]+/];

/** Whether a path is on a disk not connected now, as far as can be told: what is there is away, not gone. */
export async function onDiskAway(path: string): Promise<boolean> {
  const root = parse(path).root;
  if (root && root !== '/' && !(await isThereAsync(root))) return true;
  const disk = DISKS.map((d) => d.exec(path.split(sep).join('/'))?.[0]).find(Boolean);
  return !!disk && !(await isThereAsync(disk));
}

export class LeftHistories {
  constructor(private readonly o: {
    /** Where the person's git folders are kept (0700). */
    repositories: () => string;
    /** Every workspace listed, one being removed among them. */
    entries: () => readonly { dir: string; repository?: string }[];
    /** Put away: to the Trash, or kept a while. */
    putAway: (dir: string) => Promise<unknown>;
  }) {}

  /** The folder a history here was of, where that is gone for good and nothing has it; else null. */
  private async goneFrom(id: string): Promise<string | null> {
    const dir = join(this.o.repositories(), id);
    if (!id.endsWith('.git') || basename(id) !== id || !(await lstat(dir).catch((e) => absent(e, null)))?.isDirectory()) return null;
    const folder = await repositoryAt(dir).setting(FOLDER_SETTING);
    if (!folder || (await isThereAsync(folder)) || (await onDiskAway(folder))) return null;
    if (this.o.entries().some((e) => resolve(e.dir) === resolve(folder) || (!!e.repository && resolve(e.repository) === resolve(dir)))) return null;
    // Open in another Kuraa (a folder moved by hand, opened there).
    if (lockHolder((await readIfThere(join(stateDirIn(dir), 'host.lock'))) ?? '')) return null;
    return folder;
  }

  /** Each history here whose folder is gone, the largest first. */
  async list(): Promise<LeftHistory[]> {
    const names = await readdir(this.o.repositories()).catch((e) => absent(e, [] as string[]));
    const out: LeftHistory[] = [];
    for (const id of names) {
      // One that cannot be looked at now is not said to be left.
      const folder = await this.goneFrom(id).catch(() => null);
      const dir = join(this.o.repositories(), id);
      const size = folder && (await taken(dir));
      if (!size) continue;
      const git = repositoryAt(dir);
      const [versions, last] = await Promise.all([
        git.count({ from: ['HEAD'] }).catch(() => null),
        git.commits(['HEAD']).then((c) => (c[0] ? c[0].committer.time * 1000 : null), () => null),
      ]);
      out.push({ id, name: basename(folder), folder, ...size, versions, last });
    }
    return out.sort((a, b) => b.bytes - a.bytes);
  }

  /** One of them put away, looked at again first: refused where its folder is back, or something has it. */
  async remove(id: string): Promise<LeftHistory[]> {
    if (!(await this.goneFrom(id))) throw new HttpError(409, 'That history is in use, or no longer here');
    await this.o.putAway(join(this.o.repositories(), id));
    return this.list();
  }
}
