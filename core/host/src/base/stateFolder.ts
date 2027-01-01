// Where each thing Kuraa keeps in a workspace's git folder is (docs/decisions/1066-the-state-folder-sorted.md): in its
// `kuraa` folder there, sorted by what may be done with it. In the sync core's leaf (src/base, 0792 R2).
//
//   kuraa/
//   ├── host.lock  held by the Kuraa that has the workspace open (processLock.ts)
//   ├── shared/    who is in the workspace, as its devices tell one another, and what this device read from it
//   ├── device/    this device's own: its key, the workspace's secret, the links it made (never another device's)
//   ├── history/   what is kept of the history beside git's own: sealed copies, and which versions are not here
//   ├── work/      what nothing makes again: edits not yet written, what was deleted, results of runs
//   └── cache/     safe to delete while the workspace is closed: made again when needed
//
// Every file goes through `inState`, by a name listed here, so that a new one is given its folder as it is first
// written, and what copies, measures or clears the state goes by folder, not by a list of names kept elsewhere.
import { join } from 'node:path';
import { makeFolderIn } from './files.js';

/** What is in each folder: files, and folders of their own. */
const CONTENTS = {
  shared: [
    'records.json', 'logs-before', 'log-from-before', 'met-since.json', 'beginnings.json', 'written-before.json',
    'readers-withheld.json', 'readers-before.json', 'policy-reading.json', 'policy-reread.json', 'names-seen.json', 'hints.json',
  ],
  device: ['workspace.json', 'device.json', 'device-before.json', 'space-keys.json', 'links.json', 'joined-link', 'join-waiting.json', 'made-again.json', 'going-on', 'waiting-runs.json', 'backup-wanted.json'],
  history: [
    'pack-logs', 'pack-logs.json', 'sealed.git', 'sealed-refs.json', 'sealed-copies.json', 'sealed-refused.json', 'sealed-read.json', 'sealed-collected.json', 'sealed-damaged.json',
    'let-go.json', 'opened.json', 'history-awaited', 'fetch-checking', 'mending', 'damaged-packs', 'returned.json', 'allowed_signers',
  ],
  work: ['rooms', 'features', 'outputs', 'deleted', 'deleted-elsewhere', 'deleted-kept', 'spaces-laying-out.json'],
  cache: ['headers.json', 'text', 'drawings', 'renders', 'publications', 'run', 'hooks', 'outgoing', 'history-checked.json', 'hashed.json'],
} as const;

export type StateFolder = keyof typeof CONTENTS;
/** A file or folder Kuraa keeps in a workspace's state. */
export type StateName = (typeof CONTENTS)[StateFolder][number];

export const STATE_FOLDERS = Object.keys(CONTENTS) as StateFolder[];

const FOLDER_OF = new Map<string, StateFolder>(STATE_FOLDERS.flatMap((f) => CONTENTS[f].map((name) => [name, f] as const)));

/** The folder a name of the state's is in; null where it is none of them. */
export const stateFolderOf = (name: string): StateFolder | null => FOLDER_OF.get(name) ?? null;

/** Kuraa's folder in a git folder. What opens a workspace asks stateDirOf (stateDir.ts), which sorts one from before. */
export const stateDirIn = (gitDir: string): string => join(gitDir, 'kuraa');

/** Where a file of the state is (`stateDir`: Kuraa's folder in the git folder), or one in a folder of it (`rest`). */
export const inState = (stateDir: string, name: StateName, ...rest: string[]): string => join(stateDir, FOLDER_OF.get(name)!, name, ...rest);

/** The state's folders made, only where the git folder they go in is there (makeFolderIn, 0151). */
export async function makeStateFolders(stateDir: string): Promise<void> {
  await makeFolderIn(stateDir);
  for (const f of STATE_FOLDERS) await makeFolderIn(join(stateDir, f));
}
