// What is out of a workspace, as one record (0712, 4.2): a signing key no longer its person's, or someone no longer in
// the workspace, out from a point, with what of theirs still counts. A key dropped (0072), revoked by its person (0066,
// 0708) or left behind when their identity was recovered (0702), and someone taken out or gone (0702, M13, M15), alike.
// The one place that says whether a commit, or a policy operation, still counts for whoever made it.
import type { Repository } from '../repository.js';

/** How it came to be out. */
export type CutWhy =
  /** A signing key dropped here (0072): the policy's. */
  | 'dropped'
  /** A signing key revoked by its person, or left behind when their identity was recovered (who is who: who.ts). */
  | 'revoked'
  /** Someone taken out of the workspace by someone else, not put back since (0702, M13): back by a link for them alone. */
  | 'takenOut'
  /** Someone who left the workspace by themselves (0702, M15). */
  | 'left';

/** A key, or someone, out from a point (0712, 4.2). */
export interface Cut {
  /** Whose its past word is: the person (or a server, its key); null where it is not said here (the policy's drops). */
  person: string | null;
  /** The commits that still count as theirs, and their past: what whoever cut it had, every cutoff said together; null: not said (all count). */
  commits: string[] | null;
  /**
   * The policy operations that still count as theirs, and their past: what the key's revokers had seen, where a device
   * of its own person said so (0708); null: not said (those before it in the order count, and none after).
   */
  ops: string[] | null;
  why: CutWhy;
  /**
   * The spaces its removal left to their readers (0959), each with the commits of it that still count: every reader's
   * cutoff of it, together. Beside `commits`, which count in every space.
   */
  spaces?: Map<string, string[]>;
  /** Spaces its removal left open that no reader has said a cutoff of yet (0959): its commits there wait. */
  waiting?: string[];
}

/** What is out: signing keys, and people (or servers taken out, by their key). */
export interface Cuts {
  keys: Map<string, Cut>;
  people: Map<string, Cut>;
}

export const noCuts = (): Cuts => ({ keys: new Map(), people: new Map() });

/** Every cutoff said together, sorted: what still counts after several (0066: each revoker's, a drop's). */
export const together = (...lists: (readonly string[] | null | undefined)[]): string[] => [...new Set(lists.flatMap((l) => l ?? []))].sort();

/** The cut that bears on what `signer` made, whose person is `by`: its key's, else its person's (none: not cut). */
export function cutOf(keys: ReadonlyMap<string, Cut> | undefined, people: ReadonlyMap<string, Cut>, signer: string | null, by: string | null): Cut | undefined {
  return (signer ? keys?.get(signer) : undefined) ?? (by ? people.get(by) : undefined);
}

/**
 * What becomes of a commit in a history (`space`, null: the workspace's own) under a cut: it counts where it is one of
 * the commits the cut keeps, or in their history, there (its readers' cutoff of the space too, 0959); else it waits
 * where the space is one no reader has said a cutoff of yet, and is cut otherwise.
 */
export async function commitUnder(git: Repository, c: string, cut: Cut, space: string | null = null): Promise<'counts' | 'waits' | 'cut'> {
  if (!cut.commits) return 'counts';
  const heads = space ? together(cut.commits, cut.spaces?.get(space)) : cut.commits;
  for (const h of heads) if (h === c || (await git.isAncestor(c, h))) return 'counts';
  return space && cut.waiting?.includes(space) ? 'waits' : 'cut';
}

/** Whether a policy operation still counts under a cut, by what is in each one's past (`past`: judging.ts's). */
export function opCounts(cut: Cut | undefined, id: string, past: (head: string) => { has(id: string): boolean } | undefined): boolean {
  return !cut?.ops || cut.ops.some((h) => h === id || !!past(h)?.has(id));
}
