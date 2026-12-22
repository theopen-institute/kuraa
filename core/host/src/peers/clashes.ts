// Clashes in words (0078): changes to the policy that did not count where they
// fell in the order (0504), each said in plain words with why ("You took Dee out,
// but it didn't go through: they had already left the workspace."), for Settings ›
// Workspace's Health, with whether this person may make the one that lost again,
// and what doing so does (0923).
import { CHANGERS } from './changers.js';
import { WORKSPACE, type ClashWhy, type Policy, type Refusal } from './policy.js';
import type { PolicyEntry, PolicyOp } from './policyOps.js';

/** A clash as the app shows it. */
export interface ClashInfo {
  /** The change that did not count, and the one it lost to (none: it was refused where it fell in the order). */
  lost: string;
  won: string | null;
  why: ClashWhy;
  words: string;
  /** Whether this person may make the change that lost again, after both. */
  redo: boolean;
  /** What making it again does, where it is not the same change (a join made again is a grant of its place: 0923). */
  redoWords?: string;
}

/** How many clashes are listed, the latest first. */
const SHOWN = 20;

/**
 * The policy's clashes in words, the latest first (by where the change that
 * lost is in the one order). `path`: a permission's path in the clear, where
 * this device knows it (null: a private one).
 */
export async function clashWords(policy: Policy, entries: Map<string, PolicyEntry>, personOf: (key: string) => Promise<string | null>, names: Map<string, string>, me: string | null, path: (key: string) => string | null, madeAt: (id: string) => number | undefined = () => undefined): Promise<ClashInfo[]> {
  const at = new Map(policy.judged.map((id, i) => [id, i]));
  const list = [...policy.clashes].sort((a, b) => (at.get(b.lost) ?? 0) - (at.get(a.lost) ?? 0));
  const name = (id: string | null) => (!id ? 'someone' : id === me ? 'you' : names.get(id) ?? 'someone');
  const out: ClashInfo[] = [];
  for (const c of list) {
    if (out.length >= SHOWN) break;
    const lost = entries.get(c.lost);
    if (!lost) continue;
    const lostBy = await personOf(lost.signer);
    // What it would have done holds now anyway (0883): nothing to say, nor to make again.
    if (holdsNow(policy, lost.op, lostBy)) continue;
    // Refused where it fell in the one order (0504): said with when, that it changed nothing, and why, as nothing else
    // explains it (0937); and what to do first, where making it again would change nothing yet.
    const redo = mayRedo(policy, lost.op, lostBy, me, c.refused);
    const when = madeAt(c.lost);
    const first = redo ? null : firstDo(policy, c.refused, lost.op, me);
    const words = `${cap(name(lostBy))} ${doing(lost.op, lostBy, name, path)}${when ? ` on ${day(when)}` : ''}, but it had no effect: ${refusedWhy(c.refused, lost.op, lostBy, me, name)}.${first ? ` ${first}` : ''}`;
    const again = redo && lost.op.t === 'join' ? joinAgain(lost.op.group, name(lostBy)) : null;
    out.push({ lost: c.lost, won: c.won, why: c.why, words, redo, ...(again ? { redoWords: again } : {}) });
  }
  return out;
}

/** A sentence's first word capitalised where it is one of ours ("you", "someone"), never a person's name as they wrote it. */
const cap = (s: string) => (s === 'you' || s.startsWith('someone') ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** A day as the lines say it: "19 Dec", with its year where it is not this one's. */
function day(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

/**
 * What to do before a change that had no effect can be made (0937), where what stopped it holds still: someone put in a
 * group, or made an admin, who is not in the workspace is invited first. Null where there is nothing to do first.
 */
function firstDo(policy: Policy, r: Refusal | undefined, op: PolicyOp, me: string | null): string | null {
  if (r === 'notMember' && op.t === 'grant' && policy.role(op.who) === null) return op.who === me ? 'You need to be in the workspace first.' : 'They need to be invited to the workspace first.';
  return null;
}

/**
 * Why a change asked for now would have no effect, so it was not made (0937: tried before it is made): as the line for
 * a change that did not count says it, of now rather than of then.
 */
export function notCountedWords(r: Refusal | undefined, op: PolicyOp, names: Map<string, string>, me: string | null): string {
  const name = (id: string | null) => (!id ? 'someone' : id === me ? 'you' : names.get(id) ?? 'someone');
  if (r === 'notMember' && (op.t === 'grant' || op.t === 'revoke')) {
    return op.who === me ? 'That would have no effect: you aren’t in the workspace.' : `That would have no effect: ${name(op.who)} isn’t in the workspace. Invite them first.`;
  }
  const why = refusedWhy(r, op, me, me, name).replace(/ at the time$/, '');
  return `That would have no effect: ${why}.`;
}

/** A join made again (0923): a grant of its place to whoever joined, said as what it gives them. */
function joinAgain(group: string, who: string): string {
  if (isChangers(group)) return who === 'you' ? 'Let yourself change things' : `Let ${who} change things`;
  return group === WORKSPACE ? `Let ${who} in` : `Put ${who} in ${group}`;
}

/**
 * Whether what a refused change would have done holds now anyway (0883): made again, or by another (a join that
 * counted for nothing, its person put in the group by an admin since), so there is nothing to say, nor to make again.
 * Someone's join or grant, where they are in the group (an admin of it, where it made one; a server, where it let one
 * in); a removal, where they are out; a link unlinked; a key dropped. Any other change is said.
 */
function holdsNow(policy: Policy, op: PolicyOp, by: string | null): boolean {
  const has = (who: string, group: string, role: string) => (role === 'admin' ? policy.isAdmin(who, group) : policy.role(who, group) !== null);
  switch (op.t) {
    // Into those who may change it (0729), by an admin (the owner is one): whatever who may change it comes to, the
    // admins may (changers.ts), so it would have given them nothing (0890). Not a member's, which counts once only those
    // in the group may.
    case 'join': return !!by && (op.role === 'server' ? policy.isServer(by) : has(by, op.group, op.role) || (isChangers(op.group) && op.role === 'member' && policy.isAdmin(by)));
    case 'grant': return has(op.who, op.group, op.role);
    case 'revoke': return policy.role(op.who, op.group) === null;
    case 'unlink': return policy.unlinks(op.link, op.group);
    case 'drop': return policy.out.keys.has(op.key);
    default: return false;
  }
}

/** The group the app makes for who may change the workspace (0729: can-change, or can-change-2 where that was taken). */
const isChangers = (g: string) => g === CHANGERS || (g.startsWith(`${CHANGERS}-`) && /^\d+$/.test(g.slice(CHANGERS.length + 1)));

/** A group as people read it: the one the app makes for who may change the workspace (0729) by what it is, not its id. */
const groupWord = (g: string) => (isChangers(g) ? 'those who can change things' : g);
const inGroup = (g: string) => (g === WORKSPACE ? '' : ` of ${groupWord(g)}`);

/** What a change did, after its maker's name: "took Bo out of team". */
function doing(op: PolicyOp, by: string | null, name: (id: string | null) => string, path: (key: string) => string | null): string {
  const who = (w: string) => (w.startsWith('group:') ? `the group ${w.slice(6)}` : name(w));
  const at = (p: string) => (p === '' ? 'everything' : path(p) ?? 'a private file');
  switch (op.t) {
    case 'grant': return op.role === 'admin' ? `made ${who(op.who)} an admin${inGroup(op.group)}` : op.group === WORKSPACE ? `made ${who(op.who)} a member` : isChangers(op.group) ? `let ${who(op.who)} change things` : `put ${who(op.who)} in ${op.group}`;
    case 'revoke': return isChangers(op.group) ? (op.who === by ? 'stopped changing things' : `stopped ${who(op.who)} changing things`) : op.who === by ? `left${op.group === WORKSPACE ? ' the workspace' : ` ${op.group}`}` : `took ${who(op.who)} out${op.group === WORKSPACE ? '' : ` of ${op.group}`}`;
    // A join by a link that lets its people change things (0729) is not a joining of anything they see: said by what it gives.
    case 'join': return isChangers(op.group) ? `used an invite link that lets ${by && name(by) === 'you' ? 'you' : 'them'} change things` : op.group === WORKSPACE ? 'used an invite link to join the workspace' : `used an invite link to join ${op.group}`;
    case 'owner': return `gave the owner’s role to ${who(op.who)}`;
    case 'rule': return `said who may change ${at(op.path)}`;
    case 'perm': return op.read && !op.write ? `said who reads ${at(op.path)}` : `said who may change ${at(op.path)}`;
    case 'space': return 'said who reads some files';
    case 'sealed': return 'sealed the workspace';
    case 'sealed-refs': return 'switched the workspace to sealed refs';
    case 'owner-reads': return op.on ? 'made the owner read everything, as the workspace’s rule' : 'let the owner read only what names them';
    case 'private-sealed': return op.on ? 'had private files end-to-end encrypted' : 'stopped encrypting new private files end to end';
    case 'drop': return 'removed a computer';
    case 'cutoff': return 'said what of someone removed still counts in some files';
    case 'unlink': return 'revoked an invite link';
    case 'admit': return 'let someone in by an invite link';
    default: return 'made a change';
  }
}

/** Why a change was refused where it fell in the one order (0504), after "but it had no effect:", in plain words (0923, 0937). */
function refusedWhy(r: Refusal | undefined, op: PolicyOp, lostBy: string | null, me: string | null, name: (id: string | null) => string): string {
  const maker = name(lostBy);
  const was = (n: string) => (n === 'you' ? 'were' : 'was');
  // Whom it was about, said once already in the change's own words: "you" or "they".
  const about = op.t === 'grant' || op.t === 'revoke' || op.t === 'owner' ? (op.who === me ? 'you' : 'they') : null;
  const group = (op.t === 'grant' || op.t === 'revoke' || op.t === 'unlink' || op.t === 'join') && op.group !== WORKSPACE ? groupWord(op.group) : null;
  switch (r) {
    case 'droppedKey': return op.t === 'join' ? 'the device the invite link was made on had been removed from the workspace' : 'the device it was made on had been removed from the workspace';
    case 'notIn': return `${maker} ${was(maker)} not in the workspace at the time`;
    case 'notAdmin': return `${maker} ${was(maker)} not an admin${group ? ` of ${group}` : ''} at the time`;
    case 'ownersOnly':
      switch (op.t) {
        case 'owner': return 'only the owner can hand on the owner’s role';
        case 'sealed': return 'only the owner can seal the workspace';
        case 'sealed-refs': return 'only the owner can switch the workspace to sealed refs';
        case 'owner-reads': return 'only the owner can say whether the owner reads everything';
        case 'private-sealed': return 'only the owner can say whether private files are end-to-end encrypted';
        case 'drop': return 'only the owner can remove an admin’s device, or a server';
        case 'grant': case 'revoke': return 'only the owner can make or unmake admins, or take out a server';
        default: return 'only the owner can make that change';
      }
    case 'wasAdmin': return about === 'you' ? 'you have been an admin, so only the owner, or you yourself, can change that' : `${about ? 'they have' : 'whoever it was about has'} been an admin, so only the owner, or they themselves, can change that`;
    case 'theOwner': return op.t === 'grant' ? 'the owner is always an admin' : op.t === 'revoke' && op.who === lostBy ? 'the owner has to hand on the role before leaving' : 'the owner can’t be taken out';
    case 'alreadyOut': return op.t === 'revoke' && op.who === lostBy ? `${maker} had already left` : `${about ?? 'they'} ${group ? `were already not in ${group}` : 'had already left the workspace'}`;
    case 'notMember': return `${about ?? 'they'} weren’t in the workspace at that point`;
    case 'aServer': return 'a server can’t be put in a group';
    case 'unlinked': return 'the invite link had been revoked';
    case 'linkUsed': return 'the invite link was for one person, and had already been used';
    case 'notLetIn': return 'no device already in the workspace had accepted the link from them';
    case 'badLink': return 'the invite link wasn’t a valid one';
    case 'linkMaker': return op.t === 'join' && op.role === 'admin' ? 'only the owner’s invite links can make admins' : 'whoever made the invite link was no longer an admin';
    case 'takenOut': return 'they had been taken out of the workspace, and can come back only by an invite link made for them alone, or by an admin adding them';
    case 'groupLink': return 'a group’s invite link only adds people who are already in the workspace';
    case 'noGroup': return group && op.t === 'join' && isChangers(op.group) ? 'it arrived before the workspace had its list of who can change things' : `it arrived before ${group ?? 'that group'} existed`;
    case 'alreadyDone': return op.t === 'drop' ? 'that device had already been removed' : 'it had already been done';
    case 'notTheirs': return `it wasn’t ${maker === 'you' ? 'yours' : 'theirs'} to change`;
    default: return 'Kuraa couldn’t apply it at the point it arrived, after the changes made before it';
  }
}

/** Whether a person may make a change again now (the host checks again as it does); not where it would change nothing. */
function mayRedo(policy: Policy, op: PolicyOp, by: string | null, me: string | null, refused?: Refusal): boolean {
  if (!me || !policy.founded) return false;
  // What was not to be made at all, or is already so.
  if (refused === 'theOwner' || refused === 'aServer' || refused === 'alreadyDone' || refused === 'badLink' || refused === 'other') return false;
  if (op.t === 'revoke' && !policy.role(op.who, op.group)) return false;
  if (op.t === 'grant' && policy.role(op.who, op.group) === op.role) return false;
  // Refused as whom it put in was not in the workspace (0937): made again, it would be refused again while they are not.
  if (refused === 'notMember' && op.t === 'grant' && policy.role(op.who) === null) return false;
  const admin = policy.isAdmin(me);
  switch (op.t) {
    case 'owner': return policy.isOwner(me);
    case 'grant': return op.group === WORKSPACE && (op.role === 'admin' || policy.role(op.who) === 'admin') ? policy.mayAssignAdmins(me) : policy.isAdmin(me, op.group);
    case 'join': return op.group === WORKSPACE && op.role === 'admin' ? policy.mayAssignAdmins(me) : !!by && policy.isAdmin(me, op.group);
    case 'revoke': return op.who === me || (op.group === WORKSPACE && policy.role(op.who) === 'admin' ? policy.mayAssignAdmins(me) : policy.isAdmin(me, op.group));
    case 'unlink': return policy.isAdmin(me, op.group);
    // Its maker's to make, and its maker's or the owner's to change (0110): an admin's would be refused again.
    case 'space': return policy.spaces.has(op.id) ? policy.mayChangeSpace(me, op.id) : by === me;
    case 'drop': case 'rule': case 'perm': return admin;
    default: return false;
  }
}
