// This device's own copy of a workspace's history, checked whole, and mended where it can be (0826). What another device
// sends is checked as it comes (objectCheck.ts); what is here could still be damaged after (a disk's fault, a file cut
// short by a stop before 0809's syncing, a pack broken by another program), and was found only when something read it,
// failing then, and every sync after. Now each history this device holds (the workspace's own branches, and each space's)
// is walked as a pack from another device is, every commit and tree read:
// - lightly as the host starts, each file looked for;
// - in full once a week, each file read too, libgit2 checking it against its id.
// A file not here or damaged, and not let go of on purpose (0756), is fetched again from a device that keeps a whole
// copy (the way past versions let go of are), a damaged one taken out first: libgit2 writes no object it takes itself
// to have. What cannot be mended (a commit or tree damaged, or no whole copy to ask) is said: the log, and the page.
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writeAtomic } from './files.js';
import { checkReached } from './peers/objectCheck.js';
import { unaccountedFor, type LetGoItem, type WholeCopies } from './peers/letGo.js';
import { SPACES } from './peers/base/spaceRefs.js';
import type { Repository } from './repository.js';

/** How long between full checks, every file read: a week. */
export const FULL_EVERY_MS = 7 * 24 * 60 * 60_000;

/** How a check went: when, in full or not, what it mended, and what it could not (null: nothing). */
export interface HistoryChecked {
  at: string;
  full: boolean;
  /** When it was last checked in full. */
  fullAt?: string;
  mended: number;
  problem: string | null;
}

export interface HistoryCheckHost {
  readonly git: Pick<Repository, 'refs' | 'typesOf' | 'walk' | 'readMany' | 'missing' | 'writeBlob' | 'dropVersions' | 'gitDir'>;
  /** The devices keeping whole copies it can reach now; null where none. */
  wholeCopies(): WholeCopies | null;
  /** Its turn to change the repository (the host's serial). */
  turn<T>(fn: () => Promise<T>): Promise<T>;
  log(message: string): void;
}

/** Where the last check's outcome is kept, beside the history. */
const checkedFile = async (git: HistoryCheckHost['git']) => join(await git.gitDir(), 'kuraa', 'history-checked.json');

/** The last check, as kept; null where none was. */
export async function lastChecked(git: HistoryCheckHost['git']): Promise<HistoryChecked | null> {
  try {
    return JSON.parse(await readFile(await checkedFile(git), 'utf8')) as HistoryChecked;
    // eslint-disable-next-line kuraa/read-not-absent -- runs one check more
  } catch {
    return null;
  }
}

/** Whether the next check is to be in full: none in full yet, or not for a week. */
export async function fullDue(git: HistoryCheckHost['git'], now = Date.now()): Promise<boolean> {
  const fullAt = (await lastChecked(git))?.fullAt;
  return !fullAt || now - Date.parse(fullAt) >= FULL_EVERY_MS;
}

/** The histories this device holds, by space ('' for the workspace's own): their tips. */
async function histories(git: HistoryCheckHost['git']): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const r of await git.refs('refs/heads/', SPACES)) {
    const space = r.name.startsWith(SPACES) ? r.name.slice(SPACES.length).split('/')[0]! : '';
    out.set(space, [...new Set([...(out.get(space) ?? []), r.oid])]);
  }
  return out;
}

/**
 * Check this device's history (`full`: every file read too), mending what can be: its outcome, kept for the next start
 * and the page. Never throws: what went wrong is its problem.
 */
export async function checkHistory(h: HistoryCheckHost, o: { full: boolean }): Promise<HistoryChecked> {
  const gitDir = await h.git.gitDir();
  const letGo = unaccountedFor(gitDir);
  let mended = 0;
  let problem: string | null = null;
  try {
    for (const [space, tips] of await histories(h.git)) {
      const which = space ? `a space's history (${space})` : "the workspace's history";
      const types = await h.git.typesOf(tips);
      const commits = tips.filter((t) => types.get(t) === 'commit');
      if (!commits.length) continue;
      // A commit gone from the middle of it stops the walk itself (libgit2's own words then).
      const said = await checkReached(h.git as Repository, commits, [], {
        readBlobs: o.full,
        blobs: async (absent, where) => {
          // Let go of on purpose (0756): fetched when opened, not mended.
          const lost = await letGo(absent);
          if (!lost.length) return [];
          const fixed = await mend(h, space, lost, where);
          mended += fixed.size;
          return lost.filter((id) => !fixed.has(id));
        },
      }).catch((e: Error) => e.message);
      if (said) {
        problem = `${which}: ${said}`;
        break;
      }
    }
  } catch (e) {
    problem = (e as Error).message;
  }
  const at = new Date().toISOString();
  const fullAt = o.full ? at : (await lastChecked(h.git))?.fullAt;
  const checked: HistoryChecked = { at, full: o.full, ...(fullAt ? { fullAt } : {}), mended, problem };
  if (mended) h.log(`history checked: ${mended} file${mended > 1 ? 's' : ''} damaged or missing, mended from a whole copy`);
  if (problem) h.log(`history checked: ${problem}${h.wholeCopies() ? '' : ' (no device keeping a whole copy could be reached to mend it)'}`);
  const file = await checkedFile(h.git);
  await mkdir(dirname(file), { recursive: true });
  await writeAtomic(file, JSON.stringify(checked)).catch(() => undefined);
  return checked;
}

/**
 * Files not here or damaged, fetched again from a whole copy, each where it was found (its commit and path): those
 * mended. A damaged one is taken out first (libgit2 takes itself to have it, and writes no copy over it).
 */
async function mend(h: HistoryCheckHost, space: string, ids: string[], where: (oid: string) => { commit: string; path: string } | undefined): Promise<Set<string>> {
  const copies = h.wholeCopies();
  if (!copies) return new Set();
  const wanted = ids.flatMap((oid) => {
    const at = where(oid);
    return at ? [{ oid, item: { type: 'blob', size: 0, space, commit: at.commit, path: at.path } satisfies LetGoItem }] : [];
  });
  if (!wanted.length) return new Set();
  const got = await copies.get(wanted).catch(() => new Map<string, Buffer>());
  if (!got.size) return new Set();
  return h.turn(async () => {
    const absent = new Set(await h.git.missing([...got.keys()]));
    const damaged = [...got.keys()].filter((id) => !absent.has(id));
    if (damaged.length) await h.git.dropVersions(damaged);
    const fixed = new Set<string>();
    for (const [id, bytes] of got) if ((await h.git.writeBlob(bytes)) === id) fixed.add(id);
    return fixed;
  });
}
