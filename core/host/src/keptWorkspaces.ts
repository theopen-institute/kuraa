// Workspaces deleted, or taken off this device with their folders, that the hub keeps itself for thirty days where there
// is no Trash (putAway.ts, 0545), each put back (1131): its folder, whole with its history in it, moved to where its
// owner says, and opened as a history put back is (1068). What else is kept there (a history without its folder, a
// folder that never was a workspace) is not listed.
import { mkdir, readdir, stat } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { absent, isThereAsync, moveFolder } from './base/files.js';
import { HttpError } from './base/errors.js';
import { taken, type Taken } from './diskUse.js';
import { freeFolder } from './hub-folders.js';
import type { PutBack } from './leftHistories.js';
import { keptAs } from './putAway.js';

export interface KeptWorkspace extends Taken {
  /** Its folder's name where it is kept: `Novel (deleted 2026-12-31)`. */
  id: string;
  /** Its folder's name before, and the day it was put away. */
  name: string;
  day: string;
}

export class KeptWorkspaces {
  /** Those being put back now. */
  private readonly busy = new Set<string>();

  constructor(private readonly o: {
    /** Where they are kept. */
    kept: () => string;
    entries: () => readonly { dir: string }[];
    /** Where new workspaces go. */
    root: () => string;
    /** Its folder, whole, opened as a workspace on the list (HubFolders.openPutBack). */
    open: (dir: string) => Promise<PutBack>;
    log: (m: string) => void;
  }) {}

  /** One kept there under that name, a workspace: what it was called, and the day it was put away; else null. */
  private async one(id: string): Promise<{ name: string; day: string } | null> {
    const as = basename(id) === id ? keptAs(id) : null;
    return as && !this.busy.has(id) && (await isThereAsync(join(this.o.kept(), id, '.git'))) ? as : null;
  }

  /** Each of them, the last put away first. */
  async list(): Promise<KeptWorkspace[]> {
    const out: KeptWorkspace[] = [];
    for (const id of await readdir(this.o.kept()).catch((e) => absent(e, [] as string[]))) {
      const as = await this.one(id);
      const size = as && (await taken(join(this.o.kept(), id)));
      if (size) out.push({ id, ...as, ...size });
    }
    return out.sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
  }

  /**
   * One of them put back in `into` (default: where new workspaces go), called as it was, or by that and a number, and
   * opened; where it cannot be opened, kept again as it was.
   */
  async putBack(id: string, into?: string): Promise<PutBack> {
    if (into !== undefined && !isAbsolute(into)) throw new HttpError(400, 'Choose a folder on this computer');
    const as = await this.one(id);
    if (!as) throw new HttpError(409, 'That workspace is no longer kept here');
    this.busy.add(id);
    try {
      const parent = resolve(into ?? this.o.root());
      if (into === undefined) await mkdir(parent, { recursive: true });
      if (!(await stat(parent).catch((e) => absent(e, null)))?.isDirectory()) throw new HttpError(400, `There is no folder at ${parent}.`);
      const from = join(this.o.kept(), id);
      const to = freeFolder(parent, as.name);
      await moveFolder(from, to);
      try {
        const back = await this.o.open(to);
        this.o.log(`${to}: put back, deleted on ${as.day}${back.own ? ', as a workspace of your own' : ''}`);
        return back;
      } catch (e) {
        // On the list, though it would not open: said there, and its folder with it.
        if (!this.o.entries().some((x) => resolve(x.dir) === resolve(to))) await moveFolder(to, from);
        throw e;
      }
    } finally {
      this.busy.delete(id);
    }
  }
}
