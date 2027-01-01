// Which forks a workspace knows of (docs/decisions/1070): its own line, as its beginning says it (1069); those made of it
// by people who said so as they left (a `founded` record, 0689); and those someone in it told it of (a `fork` record).
// With each, whether it was handed back to the owner it was made in the place of (a `handed` record, 1152).
// Nothing passes between a workspace and its forks but by a person who is in both: their own device, having the two,
// tells each of the forks the other knows (hub-forks.ts). What is told is that a fork exists, which workspace it is of,
// who made it (their ID, no name) and when: never its files, its permissions, who is in it, or a way in.
import { WORKSPACE_ID } from './policyOps.js';
import type { Policy } from './policy.js';
import type { MemberRecord } from './records.js';

/** A fork, as a workspace of its family knows it. */
export interface ForkKnown {
  /** Its ID. */
  fork: string;
  /** The workspace it was forked from, by its ID. */
  from: string;
  /** Who made it: their identity's ID. */
  by: string;
  /** When, by their device's clock. */
  at: number;
  /** Handed back to the owner it was made in the place of (1152): their new identity's ID. */
  handed?: string;
}

/**
 * The forks a workspace knows of, itself among them where it is one, the oldest first; each once, by the word nearest
 * its maker's: its own beginning's, then its maker's as they left, then what someone in both told.
 */
export function forksKnown(policy: Policy, records: readonly MemberRecord[], personOfKey: (key: string) => string | null): ForkKnown[] {
  const known = new Map<string, ForkKnown>();
  const add = (f: ForkKnown) => {
    if (WORKSPACE_ID.test(f.fork) && WORKSPACE_ID.test(f.from) && f.fork !== f.from && !known.has(f.fork)) known.set(f.fork, f);
  };
  policy.forks.forEach((f, i) => add({ fork: policy.forks[i + 1]?.workspace ?? policy.workspace, from: f.workspace, by: f.by, at: f.at }));
  // The first said of several, whichever order they are held in.
  const said = [...records].sort((a, b) => a.at - b.at || (a.sig < b.sig ? -1 : 1));
  for (const r of said) {
    const by = r.kind === 'founded' ? personOfKey(r.signer!) : null;
    // One naming this workspace is its own beginning's notice, carried in it: its line says it.
    if (by && r.subject !== policy.workspace) add({ fork: r.subject, from: policy.workspace, by, at: r.at });
  }
  for (const r of said) if (r.kind === 'fork') add({ fork: r.subject, from: r.from!, by: r.person!, at: r.made! });
  for (const r of said) {
    const f = r.kind === 'handed' ? known.get(r.subject) : undefined;
    if (f) f.handed = r.person!;
  }
  return [...known.values()].sort((a, b) => a.at - b.at || (a.fork < b.fork ? -1 : 1));
}

/** Of the forks `known` elsewhere, those a workspace (`here`, its ID) that knows of `has` is to be told of. */
export function forksToTell(here: string, has: readonly ForkKnown[], known: readonly ForkKnown[]): ForkKnown[] {
  const held = new Set([here, ...has.map((f) => f.fork)]);
  return known.filter((f) => !held.has(f.fork) && held.add(f.fork));
}

/** Of the forks `known` elsewhere, those handed back (1152) that a workspace that knows of `has` has not heard were. */
export function handedToTell(has: readonly ForkKnown[], known: readonly ForkKnown[]): { fork: string; to: string }[] {
  const heard = new Set(has.flatMap((f) => (f.handed ? [f.fork] : [])));
  return known.flatMap((f) => (f.handed && !heard.has(f.fork) && heard.add(f.fork) ? [{ fork: f.fork, to: f.handed }] : []));
}
