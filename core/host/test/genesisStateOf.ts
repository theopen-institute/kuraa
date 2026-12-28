// What a genesis would say of a policy, all of it (0915), for tests to hold a policy read against.
import type { Cut } from '../src/peers/cuts.js';
import type { Policy } from '../src/peers/policy.js';
import type { GenesisState } from '../src/peers/policyOps.js';

const byFirst = <T>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const sortedHeads = (list: readonly string[]) => [...new Set(list)].sort();
/** A cut's commits, the spaces' (1000 A1) and their readers' cutoffs (0959) with them, as one list: a genesis's state says one. */
const cutHeads = (c: Cut) => sortedHeads([...(c.commits ?? []), ...(c.inSpaces ?? []), ...[...(c.spaces?.values() ?? [])].flat()]);

/** The policy as a genesis would say it (0915; 0712's start): each list sorted, as it is signed. */
export function genesisStateOf(p: Policy): GenesisState {
  return {
    owner: p.owner ?? '',
    groups: [...p.groups].map(([g, m]) => [g, [...m].sort(byFirst)] as [string, [string, 'admin' | 'member'][]]).sort(byFirst),
    perms: [...p.perms].sort(byFirst),
    spaces: [...p.spaces].map(([id, s]) => [id, { audience: [...s.audience].sort(), by: s.by, ...(p.sealed && s.agreed ? { agreed: [...s.agreed].sort() } : {}), ...(!p.sealed && s.sealed ? { sealed: true as const } : {}) }] as [string, GenesisState['spaces'][number][1]]).sort(byFirst),
    servers: [...p.servers].sort(),
    // With the readers' cutoffs of the spaces their removals left open (0959) folded in; a space still waiting for one,
    // judged as before (0959's Later).
    dropped: [...p.out.keys].map(([k, c]) => [k, cutHeads(c)] as [string, string[]]).sort(byFirst),
    cutoffs: [...p.out.people].map(([k, c]) => [k, cutHeads(c)] as [string, string[]]).sort(byFirst),
    takenOut: [...p.out.people].filter(([, c]) => c.why === 'takenOut').map(([k]) => k).sort(),
    publications: [...p.publications.values()].map((x) => ({ ...x })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    unpublished: [...p.unpublished].sort(),
    // Unsealed by its owner's choice (0914): said again, so the carry leaves it (0778).
    ...(p.sealed ? { sealed: true as const } : p.unsealed ? { sealed: false as const } : {}),
    ...(p.sealed && p.ownerReads ? { ownerReads: true as const } : {}),
    ...(p.sealed && p.sealedRefs ? { sealedRefs: true as const } : {}),
    ...(p.privateSealed ? { privateSealed: true as const } : {}),
  };
}
