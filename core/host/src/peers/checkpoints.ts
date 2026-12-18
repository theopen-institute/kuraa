// SPIKE (0899, R6): the policy's order settled by checkpoints in the records instead of Autobase. Over policy entries
// alone, as the judging tests work: what a record kind `checkpoint` would carry, and the rule every device reads the
// chain by. Not wired to anything; the record of the spike says what it found.
//
// A checkpoint names the one before it (none: the first) and the operations it places after it, in order. The chain
// of checkpoints is the settled order; after it, what is held and not placed, parents first then by ID (linearOrder).
// Who may write one: a device of the owner's, as the policy stands at the end of the checkpoint before it (the first:
// as it stands over its own places, which begin with the genesis). At a fork, the longer chain; of two as long, the
// least ID. A checkpoint placing an operation this device does not hold ends the chain here until it comes.
import { hashing } from '../base/crypto.js';
import { evaluateInOrder, linearOrder, type PolicyContext } from './judging.js';
import type { Policy } from './policy.js';
import type { PolicyEntry } from './policyOps.js';

export interface Checkpoint {
  /** Its ID: the hash of what it says (checkpointId), what the next names as `previous`. */
  id: string;
  previous: string | null;
  /** The operations it places after `previous`, in order. */
  places: string[];
  /** The signing key of the device that made it (whose person must own the workspace then). */
  signer: string;
}

export function checkpointId(previous: string | null, places: string[]): string {
  return hashing('sha256').update(`checkpoint\0${previous ?? ''}\0${places.join('\0')}`).digest('hex');
}

export function checkpoint(previous: string | null, places: string[], signer: string): Checkpoint {
  return { id: checkpointId(previous, places), previous, places, signer };
}

export interface SettledOrder {
  /** The chain read, first to last. */
  chain: Checkpoint[];
  /** The operations in the settled order, then the tail: what evaluateInOrder judges. */
  order: PolicyEntry[];
  /** How many of `order` are settled. */
  settled: number;
  /** A checkpoint of the chain places an operation not held here: the chain ends before it until it comes. */
  waitingFor: string | null;
}

/**
 * The order as the checkpoints held say it, for the entries held: the longest valid chain from the start, then the
 * rest parents first and by ID. Every device holding the same entries and checkpoints reads the same order.
 */
export function settledOrder(entries: Map<string, PolicyEntry>, checkpoints: Checkpoint[], ctx: PolicyContext): SettledOrder {
  const byPrevious = new Map<string | null, Checkpoint[]>();
  for (const c of checkpoints) byPrevious.set(c.previous, [...(byPrevious.get(c.previous) ?? []), c]);
  const personOf = (k: string) => ctx.personOf(k);
  const mayWrite = (c: Checkpoint, policy: Policy) => !!policy.owner && personOf(c.signer) === policy.owner;
  // Every chain from the start, depth first; a checkpoint counts only where its signer may write it as the policy stood.
  type Walk = { chain: Checkpoint[]; placed: PolicyEntry[]; waitingFor: string | null };
  const walks: Walk[] = [];
  const walk = (chain: Checkpoint[], placed: PolicyEntry[], policy: Policy | null) => {
    const last = chain.length ? chain[chain.length - 1]!.id : null;
    let went = false;
    for (const c of byPrevious.get(last) ?? []) {
      const more = c.places.map((id) => entries.get(id));
      const missing = c.places.find((id, i) => !more[i]);
      if (missing) {
        walks.push({ chain, placed, waitingFor: missing });
        went = true;
        continue;
      }
      const next = [...placed, ...(more as PolicyEntry[])];
      const before = policy ?? evaluateInOrder(more as PolicyEntry[], ctx);
      if (!mayWrite(c, before)) continue;
      went = true;
      walk([...chain, c], next, evaluateInOrder(next, ctx));
    }
    if (!went) walks.push({ chain, placed, waitingFor: null });
  };
  walk([], [], null);
  // The longest chain; of two as long, the one whose first differing checkpoint has the least ID.
  walks.sort((a, b) => b.chain.length - a.chain.length || compareChains(a.chain, b.chain));
  const best = walks[0] ?? { chain: [], placed: [], waitingFor: null };
  const placedIds = new Set(best.placed.map((e) => e.id));
  // The rest parents first, then by ID, with the settled ones counting as before them (an operation whose parents are
  // not held at all waits, left out, as linearOrder has it).
  const tail = linearOrder([...best.placed, ...[...entries.values()].filter((e) => !placedIds.has(e.id))]).filter((e) => !placedIds.has(e.id));
  return { chain: best.chain, order: [...best.placed, ...tail], settled: best.placed.length, waitingFor: best.waitingFor };
}

function compareChains(a: Checkpoint[], b: Checkpoint[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.id !== b[i]!.id) return a[i]!.id < b[i]!.id ? -1 : 1;
  }
  return 0;
}

/** What a settling device would write next: the tail as it reads it, after the last checkpoint of the chain; null, nothing to place. */
export function nextCheckpoint(read: SettledOrder, signer: string): Checkpoint | null {
  if (read.waitingFor) return null;
  const places = read.order.slice(read.settled).map((e) => e.id);
  if (!places.length) return null;
  return checkpoint(read.chain.length ? read.chain[read.chain.length - 1]!.id : null, places, signer);
}
