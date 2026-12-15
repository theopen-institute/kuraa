// A workspace's folder put away (0545), as it is deleted, or taken off this computer with its folder: to the system's
// Trash where the device's app offers it (the platform's `trash`), for the person to take back as they take back
// anything else; else kept by the hub itself, in a folder beside its list of workspaces (`Deleted workspaces`), for
// thirty days, then deleted (sweepKept). Never deleted outright: a mistake is undone from the Trash, or from there.
import { cp, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { isThereFollowing } from './base/files.js';
import { basename, dirname, join } from 'node:path';
import type { TrashService } from '@kuraa-writer/platform-kit';

/** How long a folder the hub keeps itself is kept, in days. */
export const KEPT_DAYS = 30;

/** Where a hub keeps what it puts away itself: beside its list of workspaces. */
export const keptFolderOf = (registry: string): string => join(dirname(registry), 'Deleted workspaces');

/** Where a folder went: the system's Trash, kept by the hub (its path), or nowhere, as it was not there. */
export type PutAway = { trash: true } | { kept: string } | { gone: true };

const KEPT_NAME = / \(deleted (\d{4}-\d{2}-\d{2})\)(?: \d+)?$/;
const day = (d: Date) => d.toISOString().slice(0, 10);

/** The folder at `dir` put away: to the Trash where one is given and takes it, else into `kept`. */
export async function putAway(dir: string, o: { trash?: TrashService | null; kept: string; now?: Date; log: (m: string) => void }): Promise<PutAway> {
  if (!isThereFollowing(dir)) return { gone: true };
  if (o.trash) {
    try {
      await o.trash.put(dir);
      return { trash: true };
    } catch (e) {
      o.log(`the system's Trash did not take ${dir} (${(e as Error).message}): kept by Kuraa instead`);
    }
  }
  await mkdir(o.kept, { recursive: true });
  const base = `${basename(dir)} (deleted ${day(o.now ?? new Date())})`;
  let to = join(o.kept, base);
  for (let i = 2; isThereFollowing(to); i++) to = join(o.kept, `${base} ${i}`);
  try {
    await rename(dir, to);
  } catch (e) {
    // Another volume (a workspace opened from a folder elsewhere): copied, then the original deleted.
    if ((e as NodeJS.ErrnoException).code !== 'EXDEV') throw e;
    await cp(dir, to, { recursive: true, preserveTimestamps: true, verbatimSymlinks: true });
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  return { kept: to };
}

/** What the hub kept itself for longer than KEPT_DAYS, deleted: by the day its name says it was put away. */
export async function sweepKept(kept: string, o: { now?: Date; log: (m: string) => void }): Promise<void> {
  // eslint-disable-next-line kuraa/read-not-absent -- nothing deleted
  const names = await readdir(kept).catch(() => [] as string[]);
  const now = (o.now ?? new Date()).getTime();
  for (const name of names) {
    const m = KEPT_NAME.exec(name);
    const at = m ? Date.parse(`${m[1]}T00:00:00Z`) : NaN;
    if (Number.isNaN(at) || now - at < KEPT_DAYS * 24 * 60 * 60 * 1000) continue;
    await rm(join(kept, name), { recursive: true, force: true, maxRetries: 3 }).then(
      () => o.log(`deleted ${name}, kept ${KEPT_DAYS} days since its workspace was deleted`),
      (e: Error) => o.log(`could not delete ${name}: ${e.message}`),
    );
  }
}
