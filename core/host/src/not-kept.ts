// Changes to a file that were not kept (0072): made by someone who may not change it, kept out by a merge, which says so
// (`Kuraa-Refused: <commit> <path>`). Read from the history by every host (space-reads.ts, the notes host: 0601).
import { REFUSED_TRAILER, trailers } from './peers/index.js';
import type { Repository } from './repository.js';

/** Each the commit proposing the file's text, and the merge that kept it out, in the history up to `tip`; newest first. */
export async function notKeptAt(git: Repository, tip: string, path: string): Promise<{ commit: string; merge: string }[]> {
  const log = await git.log({ from: [tip], merges: 'only', max: 500, grep: `^${REFUSED_TRAILER}: ` });
  const out: { commit: string; merge: string }[] = [];
  const seen = new Set<string>();
  for (const { oid: merge, message: body } of log) {
    for (const v of trailers(body, REFUSED_TRAILER)) {
      const m = /^([0-9a-f]{40,64}) (.+)$/.exec(v);
      if (m && m[2] === path && !seen.has(m[1]!)) {
        seen.add(m[1]!);
        out.push({ commit: m[1]!, merge });
      }
    }
  }
  return out;
}
