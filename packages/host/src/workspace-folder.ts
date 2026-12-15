// Whether a workspace's folder is still the one it opened (0821): there, a folder, and on the disk it was on, or, on
// another, holding its history's pointer (a network drive mounted again). A disk taken away leaves the folder gone,
// or, on Linux, an empty folder in its place (the mount point) on the computer's own disk: neither is the workspace, and
// nothing is saved into it or taken from it as deleted until it is back.
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';

export class WorkspaceFolder {
  /** The disk it was on when last seen to be the workspace. */
  private dev: number | null = null;

  constructor(private readonly dir: string) {}

  /** Whether it is the workspace's folder now. */
  async here(): Promise<boolean> {
    // eslint-disable-next-line kuraa/read-not-absent -- taken as away: saving pauses, nothing taken as deleted
    const st = await stat(this.dir).catch(() => null);
    if (!st?.isDirectory()) return false;
    if (this.dev === st.dev) return true;
    // First seen, or on another disk: the workspace where its history's pointer (or history) is in it.
    // eslint-disable-next-line kuraa/read-not-absent -- not here: nothing committed from it, the safe way
    if (this.dev !== null && !existsSync(join(this.dir, '.git'))) return false;
    this.dev = st.dev;
    return true;
  }
}

/** Why nothing is saved into, or committed from, a folder that is not the workspace's now (0821). */
export const FOLDER_AWAY = 'the workspace’s folder is not there: its disk may have been taken away, or the folder moved';
