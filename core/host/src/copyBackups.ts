// The backups of a workspace that came of another of yours (1077): a fork your copy goes on in (1069), or a copy made or
// joined beside (1070, 1075, 0914). An address keeps one workspace, as a backup is merged from as well as pushed to: two
// at one would each take in the other's work as yours. So where Kuraa made the repository of the one it came from (0466),
// it makes another for this one; and for each where it did not, or can't now, its person is asked for an address, by a
// note here that the page reads with the backups, until as many are added.
import { rm } from 'node:fs/promises';
import { readIfThere, writeAtomic } from './base/files.js';
import { inState, makeStateFolders, stateDirIn } from './base/stateFolder.js';
import { backupToAdd, type BackupStore } from './backups.js';
import type { MadeRepository, StoredBackup } from './you.js';

/** A backup to be given an address: its kind, and where the workspace it came from is backed up. */
export interface BackupWanted {
  kind: string;
  url: string;
  /** Whether the workspace has another backup already: one of several is asked for. */
  another?: true;
}

/** The backups still to be given an address, in the order they are asked for; `have`: how many the workspace had as they were noted. */
export interface BackupsWanted {
  have: number;
  wanted: { kind: string; url: string }[];
}

type Git = { gitDir(): Promise<string> };
const noteIn = async (git: Git) => inState(stateDirIn(await git.gitDir()), 'backup-wanted.json');

const readWanted = (v: unknown): { kind: string; url: string }[] => {
  const w = v as Partial<BackupWanted> | null;
  return typeof w?.kind === 'string' && typeof w.url === 'string' ? [{ kind: w.kind, url: w.url }] : [];
};

/**
 * The backup its person is still to give an address for, of a workspace with `has` backups now: the next of those noted,
 * each one added since taken for the one asked for then; null where none is left.
 */
export async function backupWanted(git: Git, has: number): Promise<BackupWanted | null> {
  try {
    const v = JSON.parse((await readIfThere(await noteIn(git))) ?? 'null') as Partial<BackupsWanted> | null;
    // TRANSITION(1077, until 0.41): one alone, as 0.39.0 noted it, for a workspace with none.
    const { have, wanted } = Array.isArray(v?.wanted) ? { have: Number(v.have) || 0, wanted: v.wanted.flatMap(readWanted) } : { have: 0, wanted: readWanted(v) };
    const next = wanted[Math.max(0, has - have)];
    return next ? { ...next, ...(has ? { another: true } : {}) } : null;
  } catch {
    return null; // Not to be read: a note lost asks for nothing.
  }
}

/** Asked for some, or, with null, no longer. */
export async function askForBackup(git: Git, wanted: BackupsWanted | null): Promise<void> {
  if (!wanted) return rm(await noteIn(git), { force: true });
  await makeStateFolders(stateDirIn(await git.gitDir()));
  await writeAtomic(await noteIn(git), `${JSON.stringify(wanted)}\n`);
}

/**
 * The workspace `to`, which came of `from`, backed up as that one is: a new repository made (`make`) for each of its
 * backups whose repository Kuraa made, and kept in your settings. What to ask its person for: each of them none was made
 * for; null where that is none, where another computer of yours had seen to it, and where `from` has no backup.
 */
export async function backUpCopy(o: {
  store: BackupStore;
  from: string;
  to: string;
  /** Null where none can be made here. */
  make: ((b: StoredBackup & { made: MadeRepository }) => Promise<{ kind: string; url: string; made?: MadeRepository }>) | null;
  log: (m: string) => void;
}): Promise<BackupsWanted | null> {
  const all = (await o.store.backups()) ?? [];
  const theirs = all.filter((b) => b.workspace === o.from);
  if (!theirs.length || all.some((b) => b.workspace === o.to)) return null;
  const wanted: BackupsWanted = { have: 0, wanted: [] };
  for (const b of theirs) {
    try {
      if (!b.made || !o.make) {
        wanted.wanted.push({ kind: b.kind, url: b.url });
        continue;
      }
      const r = await o.make({ ...b, made: b.made });
      await o.store.changeBackups([backupToAdd((await o.store.backups()) ?? [], o.to, r)], `Keep a backup of a copy of a workspace at ${r.url}`);
      wanted.have++;
    } catch (e) {
      wanted.wanted.push({ kind: b.kind, url: b.url });
      o.log(`no repository made for the copy's backup, as for ${b.url}: ${(e as Error).message}`);
    }
  }
  return wanted.wanted.length ? wanted : null;
}
