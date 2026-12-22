// A file given to fewer readers while this device's own history still has it (1000 A17). The move is two commits, one in
// each history (space-moves.ts): into the space, then out of the workspace's own; and they can come apart, the space
// first. Between the two a path is in both, and which of them it is in is told here from history alone: a move under way
// is the space's, and a path in both by collision (two files made at one name, 0066) stays the workspace's own.
import type { Repository } from './repository.js';

/**
 * The trailer the commit that puts a file into a space carries where the workspace's own history has the file: the commit
 * of that history the move began from, the file, and the branch (the last two as JSON: one line, whatever the name). The
 * commit that takes the file out of the workspace's own history is made on that commit, so a history that holds a
 * removal of the file made on it has the whole move, and whatever it has at the path after that is another file, or the
 * file given back. A path in both by collision has no such commit.
 *
 * Anyone who may write in the space can write the trailer. It counts only where the person who signed the commit may
 * change the file in the workspace's own history (`mayTakeOut`), so could have taken it out themselves; and it says only
 * which history this device's own edits go to, never what is in either.
 */
export const LIMITED_TRAILER = 'Kuraa-Moved-From';
export const limitedTrailer = (from: string, path: string, branch: string): string => `${LIMITED_TRAILER}: ${from} ${JSON.stringify(path)} ${JSON.stringify(branch)}`;

const STRING = String.raw`"(?:[^"\\]|\\.)*"`;
const LIMITED = new RegExp(String.raw`^${LIMITED_TRAILER}: ([0-9a-f]{40,64}) (${STRING}) (${STRING})$`, 'gm');

/** A move into a space, as its commit there says it. */
export interface Limited {
  /** The commit that put the file into the space. */
  commit: string;
  /** The commit of the workspace's own history it was moved from. */
  from: string;
  path: string;
  branch: string;
}

/** The moves a commit says it makes (one that is not as the host writes it: none). */
export function limitedIn(commit: string, message: string): Limited[] {
  const out: Limited[] = [];
  for (const m of message.matchAll(LIMITED)) {
    try {
      const [path, branch] = [JSON.parse(m[2]!) as unknown, JSON.parse(m[3]!) as unknown];
      if (typeof path === 'string' && path && typeof branch === 'string' && branch) out.push({ commit, from: m[1]!, path, branch });
    } catch {
      // Not one the host wrote: none.
    }
  }
  return out;
}

/** How many answers are kept (LimitedMoves), each of commits that never change. */
const KEPT = 64;

/** Which moves into spaces are still under way, for a device's own history as it is. */
export class LimitedMoves {
  private readonly said = new Map<string, Limited[]>();
  private readonly completed = new Map<string, boolean>();

  constructor(private readonly git: Pick<Repository, 'log' | 'commitAt' | 'objectAt' | 'isAncestor'>, private readonly mayTakeOut: (commit: string, path: string) => Promise<boolean>) {}

  private keep<T>(kept: Map<string, T>, key: string, value: T): T {
    if (kept.size >= KEPT) kept.delete(kept.keys().next().value!);
    kept.set(key, value);
    return value;
  }

  /**
   * The move of `path` into a space (its history's `tip`, on `branch`) that the workspace's own history at `own` has not
   * the whole of; null where there is none: never moved there, or the move complete.
   */
  async underWay(tip: string, own: string, branch: string, path: string): Promise<Limited | null> {
    const moves = this.said.get(tip) ?? this.keep(this.said, tip, (await this.git.log({ from: [tip], grep: `^${LIMITED_TRAILER}: ` })).flatMap((c) => limitedIn(c.oid, c.message)));
    for (const m of moves) {
      if (m.path !== path || m.branch !== branch) continue;
      if (await this.done(m, own)) continue;
      if (!(await this.git.objectAt(m.commit, path)) || !(await this.mayTakeOut(m.commit, path))) continue;
      return m;
    }
    return null;
  }

  /** Whether the workspace's own history at `own` holds the removal the move ends with: one made on the commit it was moved from. */
  private async done(m: Limited, own: string): Promise<boolean> {
    const key = `${own} ${m.commit} ${m.path}`;
    const known = this.completed.get(key);
    if (known !== undefined) return known;
    // Where the commit it was moved from has not come, neither has what was made on it.
    let done = false;
    if ((await this.git.commitAt(m.from)) && (await this.git.isAncestor(m.from, own))) {
      // Every commit since looked at: a log of the path alone walks past a removal that was merged with a change made
      // apart from it, which leaves the file as that change had it.
      for (const c of await this.git.log({ from: [own], not: [m.from], merges: 'none' })) {
        const [parent] = c.parents;
        if (!parent || (await this.git.objectAt(c.oid, m.path)) || !(await this.git.objectAt(parent, m.path)) || !(await this.git.isAncestor(m.from, c.oid))) continue;
        done = true;
        break;
      }
    }
    return this.keep(this.completed, key, done);
  }
}
