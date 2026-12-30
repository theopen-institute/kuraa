// Histories whose folder is gone (docs/decisions/1066-the-state-folder-sorted.md): a workspace's git folder is kept
// beside its folder (0700), and stays when that folder is deleted or moved outside Kuraa and nothing lists it any more.
// Settings › Host lists them. Each is put back as a folder (1068), its files as the last version has them, or goes, only
// as its owner asks: to the Trash, else kept thirty days (putAway.ts), as it may be the last copy of what was in it. Never one a listed workspace has (its own way back is Find it…, 0700), nor
// one whose folder is on a disk not connected now.
import { lstat, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, parse, resolve, sep } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { absent, isThereAsync, readIfThere, writeAtomic } from './base/files.js';
import { HttpError } from './base/errors.js';
import { stateDirIn } from './base/stateFolder.js';
import { taken, type Taken } from './diskUse.js';
import { notWhole } from './history-check.js';
import { freeFolder } from './hub-folders.js';
import type { HubWorkspace } from './hub-types.js';
import { lockHolder } from './processLock.js';
import { repositoryAt } from './repositoryAt.js';
import { FOLDER_SETTING, pointBack } from './repositoryHome.js';
import { Spaces } from './spaces.js';
import { WorkspacePaths } from './workspace-paths.js';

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

/** A history put back as a folder (1068): the workspace, and whether it is a copy of your own now, syncing with no one. */
export interface PutBack {
  workspace: HubWorkspace;
  own: boolean;
}

/**
 * The files of a history's last version written in `folder`, empty but for its pointer to it: the workspace's own, and
 * those of the spaces it holds (spaces.ts), in no branch of git's. Every one of them, or thrown: opened with one
 * missing, the workspace would take it for deleted, and say so to every device.
 */
async function layOut(folder: string): Promise<void> {
  const git = repositoryAt(folder);
  try {
    const own = (await git.list('HEAD', { recursive: true })).filter((f) => f.type === 'blob');
    // Read for the branch checked out, and said to be laid out for it: never taken, as it opens, for another's.
    const spaces = await new Spaces(git, folder).refresh(await git.branch());
    const absentHere = await git.missing([...new Set([...own, ...spaces.values()].map((f) => f.oid))]);
    if (absentHere.length) throw new HttpError(409, `That history is not whole: ${absentHere.length} of its files’ contents are not here`);
    // Each at the top, a folder with all in it.
    await git.checkoutFiles('HEAD', (await git.list('HEAD')).filter((f) => f.type !== 'commit').map((f) => f.path));
    const paths = new WorkspacePaths(folder);
    for (const [path, f] of spaces) {
      const abs = paths.resolve(path);
      await mkdir(dirname(abs), { recursive: true });
      await writeAtomic(abs, await git.read(f.oid), { executable: f.executable });
    }
    for (const path of [...own.map((f) => f.path), ...spaces.keys()]) if (!(await isThereAsync(join(folder, path)))) throw new Error(`${path} could not be written`);
  } finally {
    git.close();
  }
}

export class LeftHistories {
  /** Those being put back or away now, by their git folder's name: nothing else done with them meanwhile. */
  private readonly busy = new Set<string>();

  constructor(private readonly o: {
    /** Where the person's git folders are kept (0700). */
    repositories: () => string;
    /** Every workspace listed, one being removed among them. */
    entries: () => readonly { dir: string; repository?: string }[];
    /** Put away: to the Trash, or kept a while. */
    putAway: (dir: string) => Promise<unknown>;
    /** Where new workspaces go. */
    root: () => string;
    /** Its folder, whole and pointing to it, opened as a workspace on the list (HubFolders.openPutBack). */
    open: (dir: string) => Promise<PutBack>;
    log: (m: string) => void;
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

  /** `act` on one of them, by the folder it was of, looked at again first: refused where its folder is back, or something has it. */
  private async withLeft<T>(id: string, act: (folder: string) => Promise<T>): Promise<T> {
    const refused = () => new HttpError(409, 'That history is in use, or no longer here');
    if (this.busy.has(id)) throw refused();
    // Taken before it is looked at: what is seen still holds as it is acted on.
    this.busy.add(id);
    try {
      const folder = await this.goneFrom(id);
      if (!folder) throw refused();
      return await act(folder);
    } finally {
      this.busy.delete(id);
    }
  }

  /** One of them put away. */
  async remove(id: string): Promise<LeftHistory[]> {
    await this.withLeft(id, () => this.o.putAway(join(this.o.repositories(), id)));
    return this.list();
  }

  /**
   * One of them put back as a folder (1068) in `into` (default: where new workspaces go), called as it was, or by that and
   * a number, and opened. Made under a name of its own beside where it goes, and given its name once it is whole; where
   * it cannot be opened, the folder goes again, and the history is as it was.
   */
  async putBack(id: string, into?: string): Promise<PutBack> {
    return this.withLeft(id, async (from) => {
      if (into !== undefined && !isAbsolute(into)) throw new HttpError(400, 'Choose a folder on this computer');
      const parent = resolve(into ?? this.o.root());
      if (into === undefined) await mkdir(parent, { recursive: true });
      if (!(await stat(parent).catch((e) => absent(e, null)))?.isDirectory()) throw new HttpError(400, `There is no folder at ${parent}.`);
      const gitDir = join(this.o.repositories(), id);
      const history = repositoryAt(gitDir);
      if (!(await history.head())) throw new HttpError(409, 'That history holds no version');
      const wrong = await notWhole(history, gitDir);
      if (wrong) throw new HttpError(409, `That history is not whole: ${wrong}`);
      const making = join(parent, `${basename(from)}.kuraa-putting-back-${randomBytes(3).toString('hex')}`);
      await mkdir(making);
      let made = making;
      try {
        await pointBack(making, gitDir);
        await layOut(making);
        const to = freeFolder(parent, basename(from));
        await rename(making, to);
        made = to;
        const back = await this.o.open(to);
        this.o.log(`${to}: put back from the history of ${from}${back.own ? ', as a workspace of your own' : ''}`);
        return back;
      } catch (e) {
        // On the list, though it would not open: said there, and its folder with it.
        if (!this.o.entries().some((x) => resolve(x.dir) === resolve(made))) {
          await rm(made, { recursive: true, force: true }).catch(() => undefined);
          await repositoryAt(gitDir).setSetting(FOLDER_SETTING, from).catch((err: Error) => this.o.log(`${gitDir}: ${err.message}`));
        }
        throw e;
      }
    });
  }
}
