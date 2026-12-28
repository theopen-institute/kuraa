// Kuraa's folder in a workspace's git folder, had by whatever opens the workspace or reads who is in it: sorted first
// where it is one from before 0.39 (carries/state-sorted.ts, 1066). What only looks at a folder asks workspaceFile.ts.
import stateSorted, { type SortedRepository } from './carries/state-sorted.js';
import { stateDirIn } from './base/stateFolder.js';

export async function stateDirOf(git: SortedRepository, log: (m: string) => void = () => undefined): Promise<string> {
  const ctx = { git, log };
  if (await stateSorted.needed(ctx)) {
    await stateSorted.carry(ctx);
    log(`carried (${stateSorted.record}, ${stateSorted.id}): ${stateSorted.what}`);
  }
  return stateDirIn(await git.gitDir());
}
