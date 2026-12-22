// What a push by libgit2 says of each ref it was given (1000 A9): run by bare.test.ts under Node, where libgit2 says it
// ref by ref, and under Bare, where it takes no callbacks (0383) and the answer is read afterwards; each saying on one
// line, as JSON, what it saw, to be the same. KURAA_PROBE_DIR holds `work` (a repository whose branches are `main` and
// `orphan`, sharing no commit) and `copy.git` (a bare repository, empty), made by git.
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import type { NetworkResult } from '../../host/src/repository.js';
import { LibgitRepository } from '../../host/src/repositoryLibgit.js';

const DIR = process.env.KURAA_PROBE_DIR!;

/** Each ref's line as `git push --porcelain` says it, its source left out: `<flag> <destination> <what>`. */
const said = (r: NetworkResult) => ({
  ok: r.ok,
  refs: r.out.split('\n').filter((l) => /^[ !*+-]\t/.test(l)).map((l) => {
    const [flag, spec, what] = l.split('\t') as [string, string, string];
    return `${flag.trim() || 'ok'} ${spec.slice(spec.lastIndexOf(':') + 1)} ${what}`;
  }),
});

// (Bundled as CommonJS for Bare: no await at the top.)
async function main(): Promise<void> {
  const lg = libgit();
  if (!lg) throw new Error('libgit2 is not built for this computer');
  const repo = new LibgitRepository(lg, join(DIR, 'work'));
  await repo.addRemote('copy', join(DIR, 'copy.git'));
  const at = Object.fromEntries((await repo.refs('refs/heads/')).map((r) => [r.name.slice('refs/heads/'.length), r.oid]));
  // A branch and a space's (refs/spaces/<id>/heads/<branch>, 0757), as a personal backup pushes them (backups.ts).
  const both = await repo.push('copy', [`${at.main}:refs/heads/main`, `${at.main}:refs/spaces/s1/heads/main`]);
  // The space's moved to a commit that does not follow from the one there: refused, as a branch's would be.
  const back = await repo.push('copy', [`${at.orphan}:refs/spaces/s1/heads/main`]);
  repo.close();
  console.log(`PROBE ${JSON.stringify({ both: said(both), back: said(back) })}`);
  // Left as the host leaves (start-main.ts), not by running out of work: Bare then unloads libgit2's addon itself, and on
  // Windows ends with an access violation once it has pushed (0xC0000005, seen on CI, its answer already said).
  process.exit(0);
}

main().catch((e: Error) => {
  console.error(e.stack ?? e.message);
  process.exit(1);
});
