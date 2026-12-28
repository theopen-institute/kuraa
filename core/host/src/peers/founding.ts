// Claiming ownership (docs/decisions/0753-recovery-made-simple.md): a fork, and the layers on it. The fork itself is
// a workspace of its own (1069): an ID and a secret of its own, this person its owner, whose beginning says which
// workspaces it came from; begun beside the copy, which then goes on in it (going-on.ts, beginForkAside). The layers,
// each a convenience that can be left out: reclaiming (the claimant says they are the owner, under a new identity: the
// owner's place theirs), the notice (a founded record, 0689, made before the copy leaves, so those who stay see the
// claim), the places offered (each other one's groups and roles, given back as they join), and joining in place (a copy
// here goes on in a claim by its link, saying so in a joined record). No rule says which claim is the workspace: each
// person joins one, or stays.
import { everAdmin } from './continuity.js';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import type { Cut } from './cuts.js';
import { randomBytes } from '../base/crypto.js';
import { firstState, type GenesisState, type PolicyEntry, type PolicyOp } from './policyOps.js';
import type { MemberRecord } from './records.js';
import type { ForkKnown } from './forksKnown.js';
import { saidLater } from './recordIndex.js';

/** A claim of ownership as made here: whose ownership it claims, whether it reclaims it, and the places offered. */
export interface Founding {
  /** The fork's own ID (1069), drawn as the claim is made: what its notice names, before the copy goes on in it. */
  workspace: string;
  /** The owner the claim is made in place of; null where there is none to name (no policy). */
  owner: string | null;
  /** The claimant says they are the owner (layer 1): each permission and space naming them names the claimant. */
  reclaims: boolean;
  /** The places offered (layer 3): each group's people (and groups) as they were, but the claimant: [group, who, role]. */
  roles: [string, string, Role][];
  /** The state the claim's genesis carries (0915: foundedState). */
  state: GenesisState;
  /** The forks the workspace knew of as this one was made (forksKnown.ts), said in it as it begins. */
  known?: ForkKnown[];
}

/** A claim's places (what a notice holds of a Founding): whose ownership, whether reclaimed, and the places offered. */
export type Places = Pick<Founding, 'owner' | 'reclaims' | 'roles'>;

/** A claim of ownership made in this workspace, as its notice says (0753). */
export interface Claim {
  /** Who made it. */
  claimant: string;
  /** Whose ownership it claims: the owner here (the claimant too, where the owner forked it themselves). */
  owner: string;
  /** Whether the claimant says they are the owner, under a new identity; else they contest the owner's place. */
  reclaims: boolean;
  /** The fork's ID (1069); of a claim made before forks had one of their own, its genesis. */
  fork: string;
  /** When it was made, as the claimant's device says. */
  at: number;
  /** Who has joined it, as they said before leaving. */
  joined: string[];
}

/**
 * The claim `me` would make of the workspace (`policy`): reclaiming where they say they are its owner (and there is
 * one; the owner themselves reclaims what is theirs), and the places offered unless `offer` is false. `beside`: a fork
 * made beside the workspace, which goes on as it was (HubFolders.fork): no one's ownership is claimed, so it is made in
 * its maker's own place, and the places are still offered.
 */
export function founding(policy: Policy, me: string, o: { reclaims?: boolean; offer?: boolean; beside?: boolean } = {}): Founding {
  const owner = policy.founded ? (o.beside ? me : policy.owner) : null;
  const reclaims = !!owner && (owner === me || !!o.reclaims);
  // No one's place taken by themselves: whoever read a sealed space reads it still.
  const state = foundedState(policy, me, reclaims && owner !== me ? owner : null);
  if (o.beside) state.forks!.at(-1)!.beside = true;
  const workspace = randomBytes(16).toString('hex');
  if (!owner || o.offer === false) return { workspace, owner, reclaims, roles: [], state };
  // By group and whom: reclaiming, the owner's place and the claimant's own are one, the higher role of the two.
  const places = new Map<string, [string, string, Role]>();
  const groups = [...policy.groups].sort(([a], [b]) => (a === WORKSPACE ? -1 : b === WORKSPACE ? 1 : a < b ? -1 : a > b ? 1 : 0));
  for (const [group, g] of groups) {
    for (const [who, role] of [...g].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const now = reclaims && who === owner ? me : who;
      // The claimant is its owner, in the workspace as an admin already.
      if (now === me && group === WORKSPACE) continue;
      const key = `${group}\0${now}`;
      if (places.get(key)?.[2] !== 'admin') places.set(key, [group, now, role]);
    }
  }
  return { workspace, owner, reclaims, roles: [...places.values()], state };
}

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

/**
 * A workspace founded again (0688, 0740) by `person`, its owner, as `old` stands: its permissions and spaces as they
 * were, `swap` (the owner who lost their identity, if they take that place) named this person wherever they were named,
 * each space made again by this person. Sealed, it stays so: whom the genesis names in the lost one's place is added as
 * someone who did not read it adds (0073, step 2b), reading it, and sealed for, only once one of its readers who follows
 * agrees. Nothing but its owner where `old` has no policy. And which workspaces it came from (1069): those `old` came
 * from, then `old` itself, forked by this person at `at`.
 */
export function foundedState(old: Policy, person: string, swap: string | null, at = Date.now()): GenesisState {
  const state = firstState(person);
  const genesis = old.geneses[0];
  state.forks = [...old.forks, { workspace: old.workspace, ...(genesis ? { genesis } : {}), by: person, at }];
  if (!old.founded) return state;
  const named = (list: string[]) => (swap && list.includes(swap) ? [...new Set(list.map((x) => (x === swap ? person : x)))].sort() : list);
  state.perms = [...old.perms].sort(byFirst).map(([path, p]) =>
    [path, { ...(p.write ? { write: named(p.write) } : {}), ...(p.read ? { read: named(p.read) } : {}), ...(p.space ? { space: p.space } : {}) }]);
  // The owner as an audience (`owner`, 0073 step 5) names whoever founds it now: someone else, it waits for a reader's yes too.
  const newOwner = person !== old.owner;
  state.spaces = [...old.spaces].sort(byFirst).map(([id, s]) => {
    const audience = named(s.audience);
    const agreed = old.sealed ? (s.agreed ?? s.audience).filter((x) => x !== swap && !(newOwner && x === 'owner')).sort() : audience;
    // Sealed on its own (0938): founded again, it stays so.
    return [id, { audience, by: person, ...(agreed.join() !== audience.join() ? { agreed } : {}), ...(!old.sealed && s.sealed ? { sealed: true as const } : {}) }];
  });
  if (old.sealed) state.sealed = true;
  // Unsealed by its owner's choice (0914): founded again, it stays so.
  else if (old.unsealed) state.sealed = false;
  if (old.sealed && old.ownerReads) state.ownerReads = true;
  // Carried as it was (0868): a workspace founded again is not switched to the other way.
  if (old.sealed && old.sealedRefs) state.sealedRefs = true;
  if (old.privateSealed) state.privateSealed = true;
  return state;
}

/**
 * The claims of ownership the records say (0753): `here`, the one this copy is (the places to give back), by whoever
 * its beginning says forked it; `claims`, every other one made in this workspace by someone whose key counts here, the
 * latest word of each, with who joined it. The newest first. Whoever owns the workspace now: a claim is where its
 * people went (1069), and was hidden from everyone who stayed once the owner it named gave the role to someone else.
 */
export function foundedRecords(records: MemberRecord[], entries: Map<string, PolicyEntry>, policy: Policy, pin: string | null, personOfKey: (key: string) => string | null): { here: Places | null; claims: Claim[] } {
  let here: MemberRecord | null = null;
  const made = new Map<string, MemberRecord>();
  const joined = new Map<string, Set<string>>();
  const forkedBy = policy.forks.at(-1)?.by;
  // TRANSITION(1069, until 0.41): a claim made before forks had an ID of their own goes by its genesis, in the workspace it was made in.
  const before = pin !== null ? entries.get(pin)?.signer : undefined;
  for (const r of records) {
    if (r.kind === 'joined') {
      if (personOfKey(r.signer!) === r.person) joined.set(r.subject, (joined.get(r.subject) ?? new Set()).add(r.person!));
      continue;
    }
    if (r.kind !== 'founded') continue;
    if (r.subject === policy.workspace || r.subject === pin) {
      // Its claimant's word, no one else's.
      if ((r.subject === pin ? before === r.signer : !!forkedBy && personOfKey(r.signer!) === forkedBy) && (!here || saidLater(r, here))) here = r;
      continue;
    }
    const was = made.get(r.subject);
    if (personOfKey(r.signer!) && (!was || saidLater(r, was))) made.set(r.subject, r);
  }
  const claims = [...made.values()].map((r) => ({
    claimant: personOfKey(r.signer!)!, owner: r.person!, reclaims: !r.contests, fork: r.subject, at: r.at,
    joined: [...(joined.get(r.subject) ?? [])].sort(),
  }));
  return {
    here: here ? { owner: here.person!, reclaims: !here.contests, roles: here.places! } : null,
    claims: claims.sort((a, b) => b.at - a.at),
  };
}

const rank = (r: Role | null | undefined) => (r === 'admin' ? 2 : r === 'member' ? 1 : 0);

/**
 * The operations that give back the places of those who have come (`policy`, as it is now), as far as `me` may give
 * them: each person in the workspace their groups and roles as they were (never less than they are), each group in a
 * group. Each once: none where the place was given or taken since it was founded again (someone chose otherwise), nor
 * once the log has begun again since, which no longer says which were.
 * Admins give what admins may, the owner the rest (admins are theirs to make), so those who come need no one device.
 */
export function placesToGive(policy: Policy, entries: Map<string, PolicyEntry>, me: string | null, f: Places): Extract<PolicyOp, { t: 'grant' }>[] {
  if (!me || !policy.isAdmin(me)) return [];
  const genesis = entries.get(policy.geneses[0] ?? '')?.op;
  if (genesis?.t === 'genesis' && genesis.state.after) return [];
  const changed = new Set<string>();
  for (const id of policy.counted) {
    const op = entries.get(id)?.op;
    if (op && (op.t === 'grant' || op.t === 'revoke')) changed.add(`${op.group}\0${op.who}`);
  }
  const owner = policy.isOwner(me);
  const ops: Extract<PolicyOp, { t: 'grant' }>[] = [];
  for (const [group, who, role] of f.roles) {
    const nested = who.startsWith('group:');
    // A person, once they have come; a group, once the workspace is founded (it names no one until they come).
    if (!nested && !policy.role(who)) continue;
    if (changed.has(`${group}\0${who}`)) continue;
    const has = policy.groups.get(group)?.get(who);
    if (rank(has) >= rank(role)) continue;
    // As judging.ts has it: admins of the workspace the owner's to make; a group's places its admins', a new group the workspace's.
    if (group === WORKSPACE && (role === 'admin' || has === 'admin') && !owner) continue;
    if (!(policy.groups.has(group) ? policy.isAdmin(me, group) : policy.isAdmin(me))) continue;
    if (group === WORKSPACE && !owner && everAdmin(policy, entries, who)) continue;
    ops.push({ t: 'grant', group, who, role });
  }
  // The workspace's first, so a person is in it before another group takes them.
  ops.sort((a, b) => (a.group === WORKSPACE ? -1 : b.group === WORKSPACE ? 1 : 0));
  return ops;
}
