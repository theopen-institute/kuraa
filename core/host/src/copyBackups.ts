// The backups of a workspace that came of another of yours (1077): a fork your copy goes on in (1069), or a copy made or
// joined beside (1070, 1075, 0914). An address keeps one workspace, as a backup is merged from as well as pushed to: two
// at one would each take in the other's work as yours. So where Kuraa made the repository of the one it came from (0466),
// it makes another for this one; and where it did not, or can't now, its person is asked for an address, by a note here
// that the page reads with the backups, until one is added.
import { rm } from 'node:fs/promises';
import { readIfThere, writeAtomic } from './base/files.js';
import { inState, makeStateFolders, stateDirIn } from './base/stateFolder.js';
import { backupToAdd, type BackupStore } from './backups.js';
import type { MadeRepository, StoredBackup } from './you.js';

/** A backup to be given an address: its kind, and where the workspace it came from is backed up. */
export interface BackupWanted {
  kind: string;
  url: string;
}

type Git = { gitDir(): Promise<string> };
const noteIn = async (git: Git) => inState(stateDirIn(await git.gitDir()), 'backup-wanted.json');

/** The backup its person is still to give an address for; null where none is. */
export async function backupWanted(git: Git): Promise<BackupWanted | null> {
  try {
    const v = JSON.parse((await readIfThere(await noteIn(git))) ?? 'null') as Partial<BackupWanted> | null;
    return typeof v?.kind === 'string' && typeof v.url === 'string' ? { kind: v.kind, url: v.url } : null;
  } catch {
    return null; // Not to be read: a note lost asks for nothing.
  }
}

/** Asked for one, or, with null, no longer. */
export async function askForBackup(git: Git, wanted: BackupWanted | null): Promise<void> {
  if (!wanted) return rm(await noteIn(git), { force: true });
  await makeStateFolders(stateDirIn(await git.gitDir()));
  await writeAtomic(await noteIn(git), `${JSON.stringify(wanted)}\n`);
}

/**
 * The workspace `to`, which came of `from`, backed up as that one is: a new repository made (`make`) for each of its
 * backups whose repository Kuraa made, and kept in your settings. What to ask its person for, where none was made; null
 * where one was, where another computer of yours had seen to it, and where `from` has no backup.
 */
export async function backUpCopy(o: {
  store: BackupStore;
  from: string;
  to: string;
  /** Null where none can be made here. */
  make: ((b: StoredBackup & { made: MadeRepository }) => Promise<{ kind: string; url: string; made?: MadeRepository }>) | null;
  log: (m: string) => void;
}): Promise<BackupWanted | null> {
  const all = (await o.store.backups()) ?? [];
  const theirs = all.filter((b) => b.workspace === o.from);
  if (!theirs.length || all.some((b) => b.workspace === o.to)) return null;
  let made = false;
  for (const b of theirs) {
    if (!b.made || !o.make) continue;
    try {
      const r = await o.make({ ...b, made: b.made });
      await o.store.changeBackups([backupToAdd((await o.store.backups()) ?? [], o.to, r)], `Keep a backup of a copy of a workspace at ${r.url}`);
      made = true;
    } catch (e) {
      o.log(`no repository made for the copy's backup, as for ${b.url}: ${(e as Error).message}`);
    }
  }
  return made ? null : { kind: theirs[0]!.kind, url: theirs[0]!.url };
}
