// A copy that began with none of the workspace's history waits for it (0846): nothing is written in it until its branch
// has a commit, so that what is written there never begins a history of its own beside the workspace's. Its join or copy
// says so by a file in the repository's kuraa folder; its branch with a commit, it waits no more.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isThereAsync, writeAtomic } from './files.js';
import { inState, makeStateFolders, stateDirIn } from './stateFolder.js';

/** The file (in the repository's kuraa folder) that says a copy began with none of its history, to wait for it. */
export const HISTORY_AWAITED = 'history-awaited';

/** A copy made to wait for its history, in its kuraa folder (`stateDir`): written in once its branch has a commit. */
export async function awaitHistory(stateDir: string): Promise<void> {
  await makeStateFolders(stateDir);
  await writeAtomic(inState(stateDir, HISTORY_AWAITED), '');
}

/**
 * Whether a copy waits for its history: made to (HISTORY_AWAITED), and its branch has no commit yet, neither as a file
 * of its own nor among the packed refs. Once the branch has one, never again: the file is left, and costs a look.
 */
export async function awaitingHistory(gitDir: string, branch: string): Promise<boolean> {
  if (!(await isThereAsync(inState(stateDirIn(gitDir), HISTORY_AWAITED)))) return false;
  if (await isThereAsync(join(gitDir, 'refs', 'heads', ...branch.split('/')))) return false;
  // eslint-disable-next-line kuraa/read-not-absent -- no packed refs: the branch is in none
  const packed = await readFile(join(gitDir, 'packed-refs'), 'utf8').catch(() => '');
  return !packed.split('\n').some((l) => l.endsWith(` refs/heads/${branch}`));
}
