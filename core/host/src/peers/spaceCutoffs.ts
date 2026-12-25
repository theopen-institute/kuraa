// Cutoffs for spaces the remover cannot read (0959; 0066's *Cutoffs*). A removal names the commits its maker's device
// has as its cutoff (tips.ts); of a space it holds nothing of, that says nothing, so the removal says the space is left
// open, and the first device of a reader of it to take the removal in says its cutoff: the space's tips as it holds
// them. Until one has, the removed person's work there waits (gate.ts); several count together (judging.ts).
import type { Repository } from '../repository.js';
import { SPACES, spaceOfRef } from '../base/spaceRefs.js';
import type { Policy } from './policy.js';
import { tipsApart } from './tips.js';

/** The spaces this device holds, each with the commits its branches of it are at, sorted. */
export async function heldSpaces(git: Repository): Promise<Map<string, string[]>> {
  const held = new Map<string, Set<string>>();
  for (const r of await git.refs(SPACES)) {
    const space = spaceOfRef(r.name);
    if (!space || !/^[0-9a-f]{40,64}$/.test(r.oid)) continue;
    held.set(space, (held.get(space) ?? new Set()).add(r.oid));
  }
  return new Map([...held].map(([space, tips]) => [space, [...tips].sort()]));
}

/** The spaces a removal of `person` leaves open where this device holds `held`: those they read of which it holds nothing, sorted. */
export function openSpaces(policy: Policy, person: string | null, held: ReadonlyMap<string, unknown>): string[] {
  if (!person) return [];
  return [...policy.spaces.keys()].filter((space) => space !== policy.everyone && !held.has(space) && policy.mayRead(person, space)).sort();
}

/**
 * A removal's cutoff, made on this device (0066, 0959): the commits it has, of the workspace's own history and of the
 * spaces' apart (1000 A1), and the spaces of `person`'s it leaves open, if any.
 */
export async function cutoffHere(git: Repository, policy: Policy, person: string | null): Promise<{ cutoff: string[]; inSpaces: string[]; open?: string[] }> {
  const tips = await tipsApart(git);
  const open = openSpaces(policy, person, await heldSpaces(git));
  return open.length ? { ...tips, open } : tips;
}

/**
 * The cutoffs this device's person (`me`) is to say (0959): for each space a removal left open that no reader has said a
 * cutoff of yet, which they read and this device holds, its tips here.
 */
export function cutoffsToSay(policy: Policy, me: string | null, held: ReadonlyMap<string, string[]>): { of: string; space: string; heads: string[] }[] {
  if (!me || !policy.founded || !policy.role(me)) return [];
  return policy.cutoffsOwed.flatMap(({ of, space }) => {
    const heads = held.get(space);
    return heads?.length && policy.mayRead(me, space) ? [{ of, space, heads }] : [];
  });
}
