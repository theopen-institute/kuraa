// What is said of a workspace's copies to whoever is in it, wherever they are on the device (1074; 1114 §3): each claim
// of ownership made in it, and that it goes on as two. Worked out by the workspace's host from what it knows of its
// people and its record, and raised as the core's conditions (host-conditions.ts), so that the system says it and it
// is dismissed on all of a person's devices at once. People says the same in its own words, with what can be done.
import type { PeersStatus } from './peers/index.js';

/** One thing to say: `key`, its fact (a claim's fork; for two copies, whose the others are); `claim`, which it is. */
export interface CopiesSaid {
  key: string;
  claim: boolean;
  text: string;
}

type Named = { id: string; name: string | null };
const nameOf = (p: Named) => p.name || 'Someone';
/** A fact as part of a notification's key: its letters where they are a key's, else a number worked out from them (FNV-1a) with their length, which tells facts apart well enough for what is said of one workspace. */
function keyOf(fact: string): string {
  if (/^[A-Za-z0-9._@-]{1,120}$/.test(fact)) return fact;
  let h = 0x811c9dc5;
  for (let i = 0; i < fact.length; i++) h = Math.imul(h ^ fact.charCodeAt(i), 0x01000193) >>> 0;
  return `${h.toString(16)}.${fact.length}`;
}

/** What a claim is: reclaiming the owner's place under a new identity, the owner starting anew, or contesting it (0753). */
function claimWords(c: { claimant: Named; owner: Named; reclaims: boolean }): string {
  if (c.claimant.id === c.owner.id) return `${nameOf(c.owner)}, its owner, started this workspace anew.`;
  return c.reclaims
    ? `${nameOf(c.claimant)} says they are ${nameOf(c.owner)}, its owner, with a new identity key, and reclaims this workspace.`
    : `${nameOf(c.claimant)} claims ownership of this workspace, in place of ${nameOf(c.owner)}.`;
}

/** That the workspace goes on as two copies, and whose the other is (1050); null where it does not, or where its owner is told how to bring the other's changes back instead (1048). */
function twoCopies(p: Pick<PeersStatus, 'settling' | 'people'>): { owners: string[]; text: string } | null {
  const copies = p.settling?.besideBegun ? [] : (p.settling?.copies ?? []);
  if (!copies.length) return null;
  const names = [...new Set(copies.map((c) => p.people?.people.find((x) => x.id === c.owner)?.name ?? 'Someone'))].join(', ');
  const how = copies.some((c) => c.handed) ? 'This workspace was handed on, and some devices went on without hearing of it. It now continues' : 'This workspace now continues';
  return { owners: copies.map((c) => c.owner ?? '').sort(), text: `${how} as two copies: this one, and one owned by ${names}. What is changed in one, in its files or in who is in it, does not reach the other.` };
}

/** What is to be said of a workspace's copies now. */
export function copiesSaid(p: Pick<PeersStatus, 'settling' | 'people' | 'removed'>): CopiesSaid[] {
  const two = p.removed ? null : twoCopies(p);
  return [
    ...(two ? [{ key: `two.${keyOf(two.owners.join(','))}`, claim: false, text: two.text }] : []),
    ...(p.people?.claims ?? []).map((c) => ({ key: keyOf(c.fork), claim: true, text: claimWords(c) })),
  ];
}
