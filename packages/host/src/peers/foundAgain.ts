// A workspace founded again (docs/decisions/0688-a-workspace-founded-again.md): its owner lost their identity, so a member
// founds it again from their copy, taking the owner's place. Their device leaves it first, so its devices hold this one
// out and take nothing of the new workspace; then it begins again here (Identity.foundAgain): its permissions and spaces
// as they were, the owner's place this person's. Who else was in it, in which groups and as what, is said in a record
// made before it leaves (founded, 0689: those who stay told where it went on), and given back to each as they come by
// a link, each deciding for themselves (Identity.leaveFor, joinWorkspace's `inPlace`), by whoever there may give it;
// until then no one else is in it, so nothing passes between the two.
import { everAdmin } from './continuity.js';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import { opHash, type PolicyEntry, type PolicyOp } from './policyOps.js';
import type { MemberRecord } from './records.js';

/** What founding the workspace again starts from: whose place is taken, and the places to give back. */
export interface Founding {
  /** The owner who lost their identity. */
  owner: string;
  /** Each group's people (and groups) as they were, but the one founding it: [group, who, role]. */
  roles: [string, string, Role][];
}

/**
 * Why `me` may not found the workspace again; null where they may: anyone with a copy but its owner (0738), whether in
 * it or not (the owner's new identity, who lost theirs). A workspace never started (0712, step 5) is judged no more, so
 * who is in it is not known: founded again from nothing, for those who choose to follow them by their link.
 */
export function mayFoundAgain(policy: Policy, me: string | null): string | null {
  if (!policy.founded) return 'This workspace has no policy yet';
  if (!me) return 'This computer has no identity';
  if (policy.waiting) return policy.isOwner(me) ? 'You are its owner: begin it again instead' : null;
  // Anyone with a copy but its owner (0738): someone in it, or a new identity of the owner who lost theirs.
  if (!policy.owner) return 'This workspace has no owner to take the place of';
  if (policy.isOwner(me)) return 'You are its owner: there is nothing to found again';
  return null;
}

/** The places to give back once the workspace is founded again by `me`, as `policy` has them: the owner's, `me`'s. */
export function founding(policy: Policy, me: string): Founding {
  const owner = policy.owner!;
  // By group and whom: the owner's place and the founder's own are one, the higher role of the two.
  const places = new Map<string, [string, string, Role]>();
  const groups = [...policy.groups].sort(([a], [b]) => (a === WORKSPACE ? -1 : b === WORKSPACE ? 1 : a < b ? -1 : a > b ? 1 : 0));
  for (const [group, g] of groups) {
    for (const [who, role] of [...g].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const now = who === owner ? me : who;
      // The one founding it is its owner, in the workspace as an admin already.
      if (now === me && group === WORKSPACE) continue;
      const key = `${group}\0${now}`;
      if (places.get(key)?.[2] !== 'admin') places.set(key, [group, now, role]);
    }
  }
  return { owner, roles: [...places.values()] };
}

/** The genesis the workspace is founded again under by `person`, signing with `signer` (as Identity.foundAgain makes it). */
export const genesisOf = (workspace: string, person: string, signer: string) => opHash(workspace, { t: 'genesis', admins: [person], legacy: false }, [], signer);

/**
 * Where the workspace was founded again (0689), as the founded records say: under `pin` (this one: the places to give
 * back here), or, where this is the workspace before, by someone who has left it in the place of its owner still (those
 * who stay told where it went on). Each the latest of its kind; signed, as records.ts checks, by its signer.
 */
export function foundedRecords(records: MemberRecord[], entries: Map<string, PolicyEntry>, policy: Policy, pin: string | null, personOfKey: (key: string) => string | null): { here: Founding | null; elsewhere: { founder: string; owner: string; genesis: string } | null } {
  let here: MemberRecord | null = null;
  let elsewhere: MemberRecord | null = null;
  // Pinned to a fresh start (0712): the genesis it goes on from, which the founded record names.
  const root = pin ? entries.get(pin)?.op : undefined;
  const genesis = root?.t === 'start' ? root.from : pin;
  for (const r of records) {
    if (r.kind !== 'founded') continue;
    if (r.subject === genesis) {
      // Signed by the key that signed the genesis: its founder's word, no one else's.
      if (entries.get(genesis)?.signer === r.signer && (!here || r.at > here.at)) here = r;
      continue;
    }
    const founder = personOfKey(r.signer!);
    if (founder && !policy.role(founder) && policy.owner === r.person && (!elsewhere || r.at > elsewhere.at)) elsewhere = r;
  }
  return {
    here: here ? { owner: here.person!, roles: here.places! } : null,
    elsewhere: elsewhere ? { founder: personOfKey(elsewhere.signer!)!, owner: elsewhere.person!, genesis: elsewhere.subject } : null,
  };
}

const rank = (r: Role | null | undefined) => (r === 'admin' ? 2 : r === 'member' ? 1 : 0);

/**
 * The operations that give back the places of those who have come (`policy`, as it is now), as far as `me` may give
 * them: each person in the workspace their groups and roles as they were (never less than they are), each group in a
 * group. Each once: none where the place was given or taken since it was founded again (someone chose otherwise).
 * Admins give what admins may, the owner the rest (admins are theirs to make), so those who come need no one device.
 */
export function placesToGive(policy: Policy, entries: Map<string, PolicyEntry>, me: string | null, f: Founding): Extract<PolicyOp, { t: 'grant' }>[] {
  if (!me || !policy.isAdmin(me)) return [];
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
