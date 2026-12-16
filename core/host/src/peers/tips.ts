// The commits a repository's branches and spaces are at (0066): what a revocation, a removal or a dropped key says
// still counts of what was signed (its cutoff). The refs are listed by the repository (Repository.refs, one
// for-each-ref, 0224); this reads them the one way every caller did.
import type { Repository } from '../repository.js';
import { SPACES } from '../base/spaceRefs.js';

/** The commits the branches, and the spaces held, are at: a cutoff's heads (0066), each once, sorted. */
export async function branchTips(git: Repository): Promise<string[]> {
  const refs = await git.refs('refs/heads', SPACES);
  return [...new Set(refs.map((r) => r.oid).filter((oid) => /^[0-9a-f]{40,64}$/.test(oid)))].sort();
}
