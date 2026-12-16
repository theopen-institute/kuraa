// Claiming ownership (docs/decisions/0753-recovery-made-simple.md): a fork, and the layers on it. The fork itself is
// Identity.forkUnder (under a new genesis, the workspace ID kept; Identity.fork makes a new ID): this copy goes its own
// way, this person its owner. The layers, each a convenience that can be left out: reclaiming (the claimant says they
// are the owner, under a new identity: the owner's place theirs), the notice (a founded record, 0689, made before the
// copy leaves, so those who stay see the claim), the places offered (each other one's groups and roles, given back as
// they join), and joining in place (a copy here goes on in a claim by its link, saying so in a joined record). No rule
// says which claim is the workspace: each person joins one, or stays.
import { everAdmin } from './continuity.js';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import { opHash, type PolicyEntry, type PolicyOp } from './policyOps.js';
import type { MemberRecord } from './records.js';

/** A claim of ownership as made here: whose ownership it claims, whether it reclaims it, and the places offered. */
export interface Founding {
  /** The owner the claim is made in place of; null where there is none to name (never started, 0712: judged no more). */
  owner: string | null;
  /** The claimant says they are the owner (layer 1): each permission and space naming them names the claimant. */
  reclaims: boolean;
  /** The places offered (layer 3): each group's people (and groups) as they were, but the claimant: [group, who, role]. */
  roles: [string, string, Role][];
}

/** A claim of ownership made in this workspace, as its notice says (0753). */
export interface Claim {
  /** Who made it. */
  claimant: string;
  /** Whose ownership it claims: the owner here (the claimant too, where the owner forked it themselves). */
  owner: string;
  /** Whether the claimant says they are the owner, under a new identity; else they contest the owner's place. */
  reclaims: boolean;
  /** Its genesis: what its links name. */
  genesis: string;
  /** When it was made, as the claimant's device says. */
  at: number;
  /** Who has joined it, as they said before leaving. */
  joined: string[];
}

/**
 * The claim `me` would make of the workspace (`policy`): reclaiming where they say they are its owner (and there is
 * one; the owner themselves reclaims what is theirs), and the places offered unless `offer` is false.
 */
export function founding(policy: Policy, me: string, o: { reclaims?: boolean; offer?: boolean } = {}): Founding {
  const owner = policy.founded && !policy.waiting ? policy.owner : null;
  const reclaims = !!owner && (owner === me || !!o.reclaims);
  if (!owner || o.offer === false) return { owner, reclaims, roles: [] };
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
  return { owner, reclaims, roles: [...places.values()] };
}

/** The genesis a claim is made under by `person`, signing with `signer` (as Identity.forkUnder makes it). */
export const genesisOf = (workspace: string, person: string, signer: string) => opHash(workspace, { t: 'genesis', admins: [person], legacy: false }, [], signer);

/**
 * The claims of ownership the records say (0753): `here`, the one this copy is (the places to give back), by the key
 * that signed its genesis; `claims`, every other one made in this workspace by someone whose key counts here, in the
 * place of its owner now, the latest of each, with who joined it. The newest first.
 */
export function foundedRecords(records: MemberRecord[], entries: Map<string, PolicyEntry>, policy: Policy, pin: string | null, personOfKey: (key: string) => string | null): { here: Founding | null; claims: Claim[] } {
  let here: MemberRecord | null = null;
  const made = new Map<string, MemberRecord>();
  const joined = new Map<string, Set<string>>();
  // Pinned to a fresh start (0712): the genesis it goes on from, which the founded record names.
  const root = pin ? entries.get(pin)?.op : undefined;
  const genesis = root?.t === 'start' ? root.from : pin;
  for (const r of records) {
    if (r.kind === 'joined') {
      if (personOfKey(r.signer!) === r.person) joined.set(r.subject, (joined.get(r.subject) ?? new Set()).add(r.person!));
      continue;
    }
    if (r.kind !== 'founded') continue;
    if (r.subject === genesis) {
      // Signed by the key that signed the genesis: its claimant's word, no one else's.
      if (entries.get(genesis)?.signer === r.signer && (!here || r.at > here.at)) here = r;
      continue;
    }
    const was = made.get(r.subject);
    if (personOfKey(r.signer!) && policy.owner === r.person && (!was || r.at > was.at)) made.set(r.subject, r);
  }
  const claims = [...made.values()].map((r) => ({
    claimant: personOfKey(r.signer!)!, owner: r.person!, reclaims: !r.contests, genesis: r.subject, at: r.at,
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
