// The commits a repository's branches and spaces are at (0066): what a revocation, a removal or a dropped key says
// still counts of what was signed (its cutoff). The refs are listed by the repository (Repository.refs, one
// for-each-ref, 0224); this reads them the one way every caller did.
import type { Repository } from '../repository.js';
import { SPACES } from '../base/spaceRefs.js';

/** The commits a device had, as a cutoff says them (1000 A1): of the workspace's own branches, and of the spaces', together. */
export interface TipsApart {
  cutoff: string[];
  inSpaces: string[];
}

const tipsUnder = async (git: Repository, ...prefixes: string[]) =>
  [...new Set((await git.refs(...prefixes)).map((r) => r.oid).filter((oid) => /^[0-9a-f]{40,64}$/.test(oid)))].sort();

/** The commits the branches, and the spaces held, are at, in one list: a cutoff's heads (0066), each once, sorted. */
export const branchTips = (git: Repository): Promise<string[]> => tipsUnder(git, 'refs/heads/', SPACES);

/**
 * The same, the workspace's own branches' and the spaces' apart (1000 A1): a device that does not read a space never
 * holds its tips, so what is judged in the workspace's own history must not wait for them. The spaces' together: which is
 * whose would tell everyone in the workspace what a space's history holds, and when it moves.
 */
export const tipsApart = async (git: Repository): Promise<TipsApart> =>
  ({ cutoff: await tipsUnder(git, 'refs/heads/'), inSpaces: await tipsUnder(git, SPACES) });
