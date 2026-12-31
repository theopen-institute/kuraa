// What the workspaces on this computer take on its disk (docs/decisions/0742-disk-use-in-settings-host.md), for
// Settings › Host: each workspace's folder (its files), its history (its git folder, beside it since 0700, without
// Kuraa's own folder in it, but with the sealed copy of the history kept there, 0895) and Kuraa's records (the rest of
// that folder, `kuraa/`: the records of who is in it, the base putting them in order, and what this device keeps for
// it), each in bytes on the disk and a count (files, versions, records);
// what is kept of workspaces deleted or taken off where there is no Trash (0900); the packages, tools and caches Kuraa
// keeps beside them; and what is free on the disk new workspaces go to. Read from the disk as asked, never kept: the
// owner's alone (0047).
import { lstat, opendir, readFile, stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { inState, stateDirIn, type StateFolder } from './base/stateFolder.js';
import type { KeptWorkspace } from './keptWorkspaces.js';
import type { LeftHistory } from './leftHistories.js';
import { pointerOf } from './repositoryHome.js';
import { repositoryAt } from './repositoryAt.js';

/** What a folder takes: bytes on the disk (as `du` counts them), and how many files. */
export interface Taken {
  bytes: number;
  files: number;
}

/** What one workspace takes; a part null where it is not to be found (a folder gone, a history not here). */
export interface WorkspaceDiskUse {
  id: string;
  name: string;
  /** Its folder, without its git folder (or the pointer to it). */
  folder: Taken | null;
  /**
   * Its git folder without Kuraa's own folder in it, but with the sealed copy of the history kept there (0895);
   * `versions`: the commits its HEAD holds (null: none, or unread).
   */
  history: (Taken & { versions: number | null }) | null;
  /** Kuraa's own folder in its git folder, less the sealed history; `records`: how many records this device holds (records.json). */
  records: (Taken & { records: number | null }) | null;
}

export interface DiskUse {
  workspaces: WorkspaceDiskUse[];
  /**
   * What is kept of workspaces deleted or taken off with their folders, where the device gives no Trash (a phone):
   * `Deleted workspaces`, kept thirty days (putAway.ts, 0545); null where there is none (0900).
   */
  kept: Taken | null;
  /** The workspaces among it, each put back from there (1131: keptWorkspaces.ts). */
  deleted: KeptWorkspace[];
  /** Histories whose folder is gone, kept for no workspace listed (1066: leftHistories.ts). */
  left: LeftHistory[];
  /** The packages and tools Kuraa fetched, and what it can make or fetch again (this computer's cache); null where there are none. */
  tools: Taken | null;
  /** The disk new workspaces go to: bytes free on it and its size (null where the system does not say). */
  disk: { free: number; size: number } | null;
}

/** The folder Kuraa keeps in a git folder: its records, and what this device keeps of its own (0700, 1066). */
const KURAA = 'kuraa';
/**
 * What is in it of the history itself: its sealed copy, the packs sealed for others (0073) and, since 0868, the sealed
 * refs' repository. History, not records (0895): counted with them they took Records to hundreds of MB, and a person
 * asked how keys could take that.
 */
const HISTORY: StateFolder = 'history';

/** Bytes a file takes on the disk: its blocks where the system counts them (not Windows), else its length. */
const onDisk = (s: { blocks?: number; size: number }): number => (s.blocks ? s.blocks * 512 : s.size);

/**
 * What a folder takes, all it holds walked without following links (a link counted as itself), what cannot be read
 * left out; `skip`: names in the folder itself not counted. Null where the folder is not there.
 */
export async function taken(dir: string, skip: readonly string[] = []): Promise<Taken | null> {
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  if (!(await stat(dir).catch(() => null))?.isDirectory()) return null;
  const sum: Taken = { bytes: 0, files: 0 };
  const folders = [dir];
  for (let here = folders.pop(); here !== undefined; here = folders.pop()) {
    const top = here === dir;
    let d;
    try {
      d = await opendir(here);
    } catch {
      continue;
    }
    for await (const e of d) {
      if (top && skip.includes(e.name)) continue;
      const path = join(here, e.name);
      // eslint-disable-next-line kuraa/read-not-absent -- only shown
      const s = await lstat(path).catch(() => null);
      if (!s) continue;
      sum.bytes += onDisk(s);
      if (s.isDirectory()) folders.push(path);
      else sum.files++;
    }
  }
  return sum;
}

/** A workspace's git folder, wherever it is: beside it (the pointer's), in it, or where the list last had it (gone). */
async function gitFolderOf(dir: string, noted?: string): Promise<string | null> {
  const pointed = await pointerOf(dir);
  if (pointed) return pointed;
  const inside = join(dir, '.git');
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  if ((await stat(inside).catch(() => null))?.isDirectory()) return inside;
  return noted ?? null;
}

/** The length of the JSON array in a file; null where there is none to read. */
async function lengthIn(file: string): Promise<number | null> {
  try {
    const list = JSON.parse(await readFile(file, 'utf8')) as unknown;
    return Array.isArray(list) ? list.length : null;
    // eslint-disable-next-line kuraa/read-not-absent -- only shown
  } catch {
    return null;
  }
}

/** A git folder's history: all of it but Kuraa's folder, and what is kept of the history in that. */
async function historyIn(gitDir: string): Promise<Taken | null> {
  const own = await taken(gitDir, [KURAA]);
  if (!own) return null;
  const beside = await taken(join(stateDirIn(gitDir), HISTORY));
  if (beside) {
    own.bytes += beside.bytes;
    own.files += beside.files;
  }
  return own;
}

/** What one workspace takes, its folder at `dir`. */
export async function workspaceDiskUse(w: { id: string; name: string; dir: string; repository?: string }): Promise<WorkspaceDiskUse> {
  const folder = await taken(w.dir, ['.git']);
  const gitDir = await gitFolderOf(w.dir, w.repository);
  const history = gitDir ? await historyIn(gitDir) : null;
  const records = gitDir ? await taken(stateDirIn(gitDir), [HISTORY]) : null;
  const versions = folder && history ? await repositoryAt(w.dir).count({ from: ['HEAD'] }).catch(() => null) : null;
  return {
    id: w.id,
    name: w.name,
    folder,
    history: history && { ...history, versions },
    records: records && { ...records, records: await lengthIn(inState(stateDirIn(gitDir!), 'records.json')) },
  };
}

/** What the disk `dir` is on holds and has free; null where the system does not say. */
async function diskOf(dir: string): Promise<DiskUse['disk']> {
  try {
    const s = await statfs(dir);
    return { free: s.bavail * s.bsize, size: s.blocks * s.bsize };
  } catch {
    return null;
  }
}

/**
 * What the workspaces take, one after another (a disk read by one walk at a time), and the disk `root` (where new
 * workspaces go) is on. Asked again while it is being worked out, the same answer.
 */
export class DiskUseReader {
  private running: Promise<DiskUse> | null = null;

  constructor(private readonly o: { root: () => string; entries: () => readonly { id: string; name: string; dir: string; repository?: string }[]; removed?: (id: string) => boolean; left?: () => Promise<LeftHistory[]>; kept?: () => string; deleted?: () => Promise<KeptWorkspace[]>; tools?: () => string[] }) {}

  read(): Promise<DiskUse> {
    this.running ??= this.work().finally(() => (this.running = null));
    return this.running;
  }

  private async work(): Promise<DiskUse> {
    const workspaces: WorkspaceDiskUse[] = [];
    for (const e of this.o.entries().filter((e) => !this.o.removed?.(e.id))) workspaces.push(await workspaceDiskUse(e));
    const kept = this.o.kept ? await taken(this.o.kept()) : null;
    const tools: Taken = { bytes: 0, files: 0 };
    for (const dir of this.o.tools?.() ?? []) {
      const t = await taken(dir);
      tools.bytes += t?.bytes ?? 0;
      tools.files += t?.files ?? 0;
    }
    return { workspaces, tools: tools.files ? tools : null, left: (await this.o.left?.()) ?? [], deleted: (await this.o.deleted?.()) ?? [], kept: kept?.files ? kept : null, disk: await diskOf(this.o.root()) };
  }
}
