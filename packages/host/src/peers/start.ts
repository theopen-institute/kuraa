// A workspace's fresh start (0712): the owner's word for its policy as it stands, judged from then on by one set of
// rules, as a genesis is. Made by the owner's device (PolicyMaking.makeStart); followed by every other device that
// checks it (Identity.followStart): signed by the owner as its policy says, going on from the genesis it is pinned to,
// and keeping every key a drop in its past took out. What came before is not judged again once it is pinned.
import { WORKSPACE, type Policy } from './policy.js';
import type { PolicyEntry, StartState } from './policyOps.js';

const byFirst = <T>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const sortedHeads = (list: readonly string[]) => [...new Set(list)].sort();

/** The policy as a fresh start says it: each list sorted, as it is signed. `base`: the base its order goes on in. */
export function startStateOf(p: Policy, base?: string | null): StartState {
  return {
    owner: p.owner ?? '',
    groups: [...p.groups].map(([g, m]) => [g, [...m].sort(byFirst)] as [string, [string, 'admin' | 'member'][]]).sort(byFirst),
    perms: [...p.perms].sort(byFirst),
    spaces: [...p.spaces].map(([id, s]) => [id, { audience: [...s.audience].sort(), by: s.by }] as [string, { audience: string[]; by: string }]).sort(byFirst),
    servers: [...p.servers].sort(),
    dropped: [...p.out.keys].map(([k, c]) => [k, sortedHeads(c.commits ?? [])] as [string, string[]]).sort(byFirst),
    cutoffs: [...p.out.people].map(([k, c]) => [k, sortedHeads(c.commits ?? [])] as [string, string[]]).sort(byFirst),
    takenOut: [...p.out.people].filter(([, c]) => c.why === 'takenOut').map(([k]) => k).sort(),
    publications: [...p.publications.values()].map((x) => ({ ...x })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    unpublished: [...p.unpublished].sort(),
    ...(base ? { base } : {}),
  };
}

/** The operations an entry has in its past, by their parents (itself not among them). */
export function pastOf(entries: readonly PolicyEntry[], id: string): Set<string> {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out = new Set<string>();
  const waiting = [...(byId.get(id)?.parents ?? [])];
  while (waiting.length) {
    const next = waiting.pop()!;
    if (out.has(next)) continue;
    out.add(next);
    waiting.push(...(byId.get(next)?.parents ?? []));
  }
  return out;
}

/**
 * Why this device does not follow a fresh start, or null where it does (0712): it goes on from the genesis this device
 * is pinned to; its signer is the owner, as this device's policy has it now; it says an owner, its workspace group
 * holding them as an admin; and every key a drop in its past took out (one that counted here) is still out in it, so
 * no start lifts a drop. `signer`: whose the start's signing key is, as the records say.
 */
export function whyNotFollow(policy: Policy, entries: readonly PolicyEntry[], e: PolicyEntry, signer: string | null, pin: string | null): string | null {
  if (e.op.t !== 'start') return 'not a fresh start';
  if (!pin || e.op.from !== pin) return 'it goes on from another history of this workspace';
  if (!policy.founded || !signer || !policy.isOwner(signer)) return 'it is not the owner’s';
  const st = e.op.state;
  if (st.owner !== policy.owner || st.groups.find(([g]) => g === WORKSPACE)?.[1].find(([w]) => w === st.owner)?.[1] !== 'admin') return 'it names no owner in the workspace';
  const past = pastOf(entries, e.id);
  const applied = new Set(policy.applied);
  const out = new Set(st.dropped.map(([k]) => k));
  for (const x of entries) if (x.op.t === 'drop' && past.has(x.id) && applied.has(x.id) && !out.has(x.op.key)) return 'it lets a dropped key back in';
  return null;
}
