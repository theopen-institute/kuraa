// A workspace's fresh start (0712): the owner's word for its policy as it stands, judged from then on by one set of
// rules, as a genesis was. Made by the owner's device of the release that brought it, for every workspace it synced;
// since step 5 made by this one only for a workspace just made, or begun again, right after its genesis
// (PolicyMaking.ensureGenesis). Followed by every device that has not pinned it yet, by what its copy says without
// judging what came before (whyNotFollow); what came before is not judged again once it is pinned.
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
    spaces: [...p.spaces].map(([id, s]) => [id, { audience: [...s.audience].sort(), by: s.by, ...(p.sealed && s.agreed ? { agreed: [...s.agreed].sort() } : {}) }] as [string, StartState['spaces'][number][1]]).sort(byFirst),
    servers: [...p.servers].sort(),
    dropped: [...p.out.keys].map(([k, c]) => [k, sortedHeads(c.commits ?? [])] as [string, string[]]).sort(byFirst),
    cutoffs: [...p.out.people].map(([k, c]) => [k, sortedHeads(c.commits ?? [])] as [string, string[]]).sort(byFirst),
    takenOut: [...p.out.people].filter(([, c]) => c.why === 'takenOut').map(([k]) => k).sort(),
    publications: [...p.publications.values()].map((x) => ({ ...x })).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
    unpublished: [...p.unpublished].sort(),
    ...(base ? { base } : {}),
    ...(p.sealed ? { sealed: true as const } : {}),
    ...(p.sealed && p.ownerReads ? { ownerReads: true as const } : {}),
    ...(p.sealed && p.sealedRefs ? { sealedRefs: true as const } : {}),
  };
}

/** A workspace's first start (0712, step 5), right after its genesis: its owner its one admin, nothing else said yet. */
export const firstState = (owner: string): StartState => ({
  owner, groups: [[WORKSPACE, [[owner, 'admin']]]], perms: [], spaces: [], servers: [], dropped: [], cutoffs: [], takenOut: [], publications: [], unpublished: [],
});

/**
 * A workspace founded again (0688, 0740) by `person`, its owner, as `old` stands: its permissions and spaces as they
 * were, `swap` (the owner who lost their identity, if they take that place) named this person wherever they were named,
 * each space made again by this person. Sealed, it stays so: whom the start names in the lost one's place is added as
 * someone who did not read it adds (0073, step 2b), reading it, and sealed for, only once one of its readers who follows
 * agrees. Nothing but its owner where `old` waits (0712, step 5), as who was in it could only be known by old rules.
 */
export function foundedState(old: Policy, person: string, swap: string | null): StartState {
  const state = firstState(person);
  if (old.waiting) return state;
  const named = (list: string[]) => (swap && list.includes(swap) ? [...new Set(list.map((x) => (x === swap ? person : x)))].sort() : list);
  state.perms = [...old.perms].sort(byFirst).map(([path, p]) =>
    [path, { ...(p.write ? { write: named(p.write) } : {}), ...(p.read ? { read: named(p.read) } : {}), ...(p.space ? { space: p.space } : {}) }]);
  // The owner as an audience (`owner`, 0073 step 5) names whoever founds it now: someone else, it waits for a reader's yes too.
  const newOwner = person !== old.owner;
  state.spaces = [...old.spaces].sort(byFirst).map(([id, s]) => {
    const audience = named(s.audience);
    const agreed = old.sealed ? (s.agreed ?? s.audience).filter((x) => x !== swap && !(newOwner && x === 'owner')).sort() : audience;
    return [id, { audience, by: person, ...(agreed.join() !== audience.join() ? { agreed } : {}) }];
  });
  if (old.sealed) state.sealed = true;
  if (old.sealed && old.ownerReads) state.ownerReads = true;
  // Carried as it was (0868): a workspace founded again is not switched to the other way.
  if (old.sealed && old.sealedRefs) state.sealedRefs = true;
  return state;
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

/** The operations that have an entry in their past (itself not among them). */
function futureOf(entries: readonly PolicyEntry[], id: string): Set<string> {
  const children = new Map<string, string[]>();
  for (const e of entries) for (const p of e.parents) children.set(p, [...(children.get(p) ?? []), e.id]);
  const out = new Set<string>();
  const waiting = [...(children.get(id) ?? [])];
  while (waiting.length) {
    const next = waiting.pop()!;
    if (out.has(next)) continue;
    out.add(next);
    waiting.push(...(children.get(next) ?? []));
  }
  return out;
}

/**
 * The keys a workspace's owner dropped, each with its cutoff (0072), as its operations say without judging them (0712,
 * step 5): those signed by a key of the owner's (`personOf`: whose a drop's signer is), or by the dropped key itself (a
 * server's, 0112). For a workspace judged no more, or a start checked without judging what came before: a drop only
 * shuts out, so taking it as it says lets no one in.
 */
export function droppedByOwner(entries: readonly PolicyEntry[], owner: string, personOf: (e: PolicyEntry) => string | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of entries) if (e.op.t === 'drop' && !!owner && (e.signer === e.op.key || personOf(e) === owner)) out.set(e.op.key, [...new Set([...(out.get(e.op.key) ?? []), ...(e.op.cutoff ?? [])])].sort());
  return out;
}

/**
 * Why this device does not follow a fresh start, or null where it does (0712, step 5). Its copy's history before the
 * start is judged no more, so it follows one only where its copy alone says the start is the owner's: it goes on from
 * the genesis this device is pinned to; its signer is, by who is who (`signer`, by the statements on record), the
 * person that genesis names as owner, who signs as its owner and keeps the place in it; nothing in the copy could have
 * changed the owner (no `owner` operation but after the start); its signing key is neither dropped by them nor by
 * itself (droppedByOwner), nor revoked (no person's then); and every key they dropped before it is still out in it, so
 * no start lifts a drop. Else the device is let in again only by a link made under the start, as anyone new
 * (Identity.leaveFor). `entries`: every operation of the workspace on record here.
 */
export function whyNotFollow(entries: readonly PolicyEntry[], e: PolicyEntry, signer: string | null, pin: string | null, personOf: (e: PolicyEntry) => string | null): string | null {
  if (e.op.t !== 'start') return 'not a fresh start';
  const genesis = pin ? entries.find((x) => x.id === pin) : undefined;
  if (!genesis || genesis.op.t !== 'genesis' || e.op.from !== pin) return 'it goes on from another history of this workspace';
  const owner = genesis.op.admins[0] ?? '';
  if (!owner || signer !== owner) return 'it is not signed by the owner its genesis names';
  const st = e.op.state;
  if (st.owner !== owner || st.groups.find(([g]) => g === WORKSPACE)?.[1].find(([w]) => w === owner)?.[1] !== 'admin') return 'it names another owner';
  const after = futureOf(entries, e.id);
  if (entries.some((x) => x.op.t === 'owner' && !after.has(x.id))) return 'the owner may have changed before it, which only the old rules could tell';
  const dropped = droppedByOwner(entries.filter((x) => !after.has(x.id) && x.id !== e.id), owner, personOf);
  if (dropped.has(e.signer)) return 'it is signed by a key its owner dropped';
  const out = new Set(st.dropped.map(([k]) => k));
  const past = pastOf(entries, e.id);
  for (const x of entries) if (x.op.t === 'drop' && past.has(x.id) && dropped.has(x.op.key) && !out.has(x.op.key)) return 'it lets a dropped key back in';
  return null;
}
