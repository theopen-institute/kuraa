// Someone who lost their identity, recognised in a new one (docs/decisions/0686-a-new-identity-takes-a-lost-ones-place.md):
// an admin, having made sure in whatever way they trust that the new identity is the same person, gives it the place the
// lost one had (its groups and roles, the permissions and spaces naming it) and takes the lost one out, all by the
// policy's own operations, as an admin could one by one; and says so (`continues`, records.ts), for People to show the
// new identity as continuing the old. The policy knows nothing of it: nothing is given that the operations did not give.
// For people other than the owner: an owner who lost theirs founds the workspace again.
import { WORKSPACE, type Policy, type Role } from './policy.js';
import type { PolicyEntry, PolicyOp } from './policyOps.js';
import { continuesMessage, sign, statementNumber, type MemberRecord } from './records.js';
import { saidLater } from './recordIndex.js';
import type { SigningKey } from '../signer.js';
import type { Places } from './founding.js';

/** What recognising someone reaches of the workspace (Members gives it). */
export interface ContinuityWork {
  workspace(): Promise<string>;
  policy(): Promise<{ policy: Policy; me: string | null }>;
  entries(): Promise<Map<string, PolicyEntry>>;
  /** An admin's operation, checked as Members.adminOp checks it. */
  op(op: Extract<PolicyOp, { t: 'grant' | 'perm' }>): Promise<void>;
  /** A space's readers changed (its maker's or the owner's). */
  space(id: string, audience: string[]): Promise<void>;
  /** The lost identity taken out, as Members.removePerson does (its links closed; the workspace's secret stays, 1056). */
  remove(person: string): Promise<void>;
  signingKey(): Promise<SigningKey>;
  /** The person a signing key is, or was (personOfKey). */
  personOfKey(key: string): Promise<string | null>;
  /** A continues record (0686). */
  decide(subject: string, extra: Pick<MemberRecord, 'person' | 'signer' | 'proof' | 'n'>): Promise<void>;
  records(): Promise<MemberRecord[]>;
}

/** What recognising someone could not carry over: spaces whose readers only their maker or the owner changes. */
export interface Recognised {
  /** Spaces the lost identity read, whose readers you may not change: the owner, or their maker, adds the new one. */
  spacesLeft: number;
}

/** Whether a person was ever made an admin, or the owner (only the owner then changes their place). */
export function everAdmin(policy: Policy, entries: Map<string, PolicyEntry>, person: string): boolean {
  if (policy.isAdmin(person) || policy.isOwner(person)) return true;
  // The genesis's state (0915): its owner and admins, as judging counts them.
  for (const id of policy.geneses) {
    const op = entries.get(id)?.op;
    if (op?.t === 'genesis' && (op.state.owner === person || !!op.state.groups.find(([g]) => g === WORKSPACE)?.[1].some(([w, r]) => w === person && r === 'admin'))) return true;
  }
  for (const id of policy.counted) {
    const e = entries.get(id);
    const op = e?.op;
    if (!op) continue;
    if (op.t === 'grant' && op.group === WORKSPACE && op.role === 'admin' && op.who === person) return true;
    if (op.t === 'owner' && op.who === person) return true;
  }
  return false;
}

/** Why `me` may not recognise `next` as `lost`; null where they may. */
export function mayRecognise(policy: Policy, entries: Map<string, PolicyEntry>, me: string | null, lost: string, next: string): string | null {
  if (!policy.founded || !me || !policy.isAdmin(me)) return mayGivePlace(policy, entries, me, lost);
  if (lost === next) return 'Choose someone else: they cannot take their own place';
  if (!policy.role(next)) return 'Invite them to the workspace first.';
  return mayGivePlace(policy, entries, me, lost);
}

/** Why `me` may not give `lost`'s place to someone (0686), whoever they are (0738: a link to invite them back by); null where they may. */
export function mayGivePlace(policy: Policy, entries: Map<string, PolicyEntry>, me: string | null, lost: string): string | null {
  if (!policy.founded) return 'This workspace has no policy yet';
  if (!me || !policy.isAdmin(me)) return 'Only an admin of this workspace can recognise someone';
  if (!policy.role(lost)) return 'Whoever lost their identity is no longer in the workspace';
  if (policy.isOwner(lost)) return 'The owner’s place is not given this way: a new identity founds the workspace again';
  if (lost === me) return 'You cannot give your own place to someone else here';
  if (everAdmin(policy, entries, lost) && !policy.mayAssignAdmins(me)) return 'Only the owner can give an admin’s place to someone';
  return null;
}

/**
 * Give `next` the place `lost` had, and take `lost` out (0686): `next` put in each group `lost` was in, with the same role
 * (never less than its own), named wherever a permission or space you may change names `lost`; then `lost` taken out, and
 * the removal said to be `next`'s continuing (`continues`). In that order, so a step refused leaves `lost` still in.
 */
export async function recognise(w: ContinuityWork, lost: string, next: string): Promise<Recognised> {
  const { policy, me } = await w.policy();
  const why = mayRecognise(policy, await w.entries(), me, lost, next);
  if (why) throw new Error(why);
  await giveRoles(w, [...policy.groups].flatMap(([group, g]) => (g.has(lost) ? [[group, g.get(lost)!] as [string, Role]] : [])), next);
  const spacesLeft = await nameIn(w, lost, next);
  await w.remove(lost);
  // The removal just made: the latest that counted taking `lost` out of the workspace, made by you.
  const now = await w.policy();
  const entries = await w.entries();
  const removal = [...now.policy.applied].reverse().find((id) => {
    const op = entries.get(id)?.op;
    return op?.t === 'revoke' && op.group === WORKSPACE && op.who === lost;
  });
  if (removal) await sayContinues(w, removal, next);
  return { spacesLeft };
}

const rank = (r: Role | undefined) => (r === 'admin' ? 2 : r === 'member' ? 1 : 0);

/** Each role of `places` (a group, the role in it) given to `next`, never less than their own: the workspace's first, as another group takes only someone in it. */
async function giveRoles(w: ContinuityWork, places: [string, Role][], next: string): Promise<void> {
  for (const [group, role] of places.sort(([a], [b]) => (a === WORKSPACE ? -1 : b === WORKSPACE ? 1 : a < b ? -1 : 1))) {
    if (rank((await w.policy()).policy.groups.get(group)?.get(next)) >= rank(role)) continue;
    await w.op({ t: 'grant', group, who: next, role });
  }
}

/** `next` named, in the place of `was`, wherever a permission or space you may change names `was`. How many spaces named `was` that you may not change. */
async function nameIn(w: ContinuityWork, was: string, next: string): Promise<number> {
  const { policy, me } = await w.policy();
  const named = (list: string[] | undefined) => (list?.includes(was) ? [...new Set(list.map((x) => (x === was ? next : x)))].sort() : list);
  for (const [path, p] of policy.isAdmin(me) ? policy.perms : []) {
    const write = named(p.write);
    const read = named(p.read);
    if (write === p.write && read === p.read) continue;
    await w.op({ t: 'perm', path, ...(write ? { write } : {}), ...(read ? { read } : {}), ...(p.space ? { space: p.space } : {}) });
  }
  let left = 0;
  for (const [id, s] of policy.spaces) {
    const audience = named(s.audience)!;
    if (audience === s.audience) continue;
    if (policy.mayChangeSpace(me, id)) await w.space(id, audience);
    else left++;
  }
  return left;
}

/** Said on record that `next` has the place of someone: `subject`, the removal that took them out. */
async function sayContinues(w: ContinuityWork, subject: string, next: string): Promise<void> {
  const key = await w.signingKey();
  const signer = key.publicKey.toString('hex');
  const said = (await w.records()).filter((r) => r.kind === 'continues' && r.person === next);
  if (said.some((r) => r.subject === subject && r.signer === signer)) return;
  // Numbered past every word held for this identity (1013): of several the higher says whose place it takes.
  const n = statementNumber(Math.max(0, ...said.map((r) => r.n ?? 0)));
  await w.decide(subject, { person: next, signer, n, proof: sign(continuesMessage(await w.workspace(), subject, next, n), key, 'device') });
}

/**
 * Whom each person in the workspace continues (0686), as `continues` records say: a removal that counted, taking someone
 * out, made by the same person as whoever signed the record. New identity → the lost one, the latest said.
 */
export async function continuing(w: Pick<ContinuityWork, 'policy' | 'entries' | 'personOfKey' | 'records'>): Promise<Map<string, string>> {
  const records = (await w.records()).filter((r) => r.kind === 'continues');
  if (!records.length) return new Map();
  const { policy } = await w.policy();
  const entries = await w.entries();
  const out = new Map<string, { lost: string; r: MemberRecord }>();
  for (const r of records) {
    if (!r.person || !r.signer || !policy.role(r.person)) continue;
    const e = entries.get(r.subject);
    if (e?.op.t !== 'revoke' || e.op.group !== WORKSPACE || !policy.counted.has(e.id) || policy.role(e.op.who)) continue;
    const by = await w.personOfKey(r.signer);
    if (!by || by !== (await w.personOfKey(e.signer))) continue;
    const lost = e.op.who;
    const had = out.get(r.person);
    if (!had || saidLater(r, had.r)) out.set(r.person, { lost, r });
  }
  return new Map([...out].map(([next, v]) => [next, v.lost]));
}

/**
 * The spaces a recognising admin could not change (0689: recognise's spacesLeft), to carry over where this person may
 * change them: each lost identity in a space's readers given its new one's place. Proposed, never done by itself
 * (0702, H5): an admin's word that someone goes on as another would otherwise make them a reader of others' spaces.
 */
export async function spacesToCarry(w: Pick<ContinuityWork, 'policy' | 'entries' | 'personOfKey' | 'records'>): Promise<{ id: string; audience: string[] }[]> {
  const continues = await continuing(w);
  if (!continues.size) return [];
  const { policy, me } = await w.policy();
  if (!me || !policy.role(me)) return [];
  const out: { id: string; audience: string[] }[] = [];
  for (const [id, s] of policy.spaces) {
    let audience = s.audience;
    for (const [next, lost] of continues) if (audience.includes(lost)) audience = [...new Set(audience.map((x) => (x === lost ? next : x)))].sort();
    if (audience === s.audience || !policy.mayChangeSpace(me, id)) continue;
    out.push({ id, audience });
  }
  return out;
}

/** The spaces to carry over (spacesToCarry) carried over, as this person chose to: their number. */
export async function carryOverSpaces(w: Pick<ContinuityWork, 'policy' | 'entries' | 'personOfKey' | 'records' | 'space'>): Promise<number> {
  const carry = await spacesToCarry(w);
  for (const s of carry) await w.space(s.id, s.audience);
  return carry.length;
}

/**
 * Why `me` may not hand this workspace's ownership on to its claimed owner's new identity (0862); null where they may:
 * they own a claim made in the place of an owner who is not them and was not reclaimed (`here`, founding.ts), which no
 * hand-back has passed on yet (they own it still).
 */
export function mayHandBack(policy: Policy, me: string | null, here: Places | null): string | null {
  if (!policy.founded || !me || !policy.isOwner(me)) return 'Only the owner of this claim hands it on';
  if (!here?.owner || here.reclaims || here.owner === me) return 'This workspace was not claimed in the place of someone else';
  return null;
}

/**
 * Hand a claim made in the place of an owner who lost every device back to their new identity, `next`, once in it (0862):
 * the places the claim kept for the owner given to `next` (each group they were in, with the same role), named
 * wherever a permission or space you may change names the owner, then the owner's role given to `next` (you stay an
 * admin). As recognise does for anyone else (0686), by the policy's own operations; the owner is in no group of the
 * claim, so no one is taken out.
 */
export async function handBack(w: ContinuityWork, owner: (next: string) => Promise<void>, here: Places, next: string): Promise<Recognised> {
  const { policy, me } = await w.policy();
  const why = mayHandBack(policy, me, here);
  if (why) throw new Error(why);
  const lost = here.owner!;
  if (next === me || next === lost) throw new Error('Choose someone else: the claim is handed to the owner’s new identity');
  if (!policy.role(next)) throw new Error('Whoever takes it must be in the workspace: invite them first');
  await giveRoles(w, here.roles.flatMap(([group, who, role]) => (who === lost ? [[group, role] as [string, Role]] : [])), next);
  const spacesLeft = await nameIn(w, lost, next);
  await owner(next);
  return { spacesLeft };
}
