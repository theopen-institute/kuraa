// Clashes in words (0078): changes to the policy that did not count where they
// fell in the order (0504), each said with why ("You took Dee out: it did not
// count, as they were already out"), for Settings › Workspace, with whether this
// person may make the one that lost again.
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
}

/** How many clashes are listed, the latest first. */
const SHOWN = 20;

/**
 * The policy's clashes in words, the latest first (by where the change that
 * lost is in the one order). `path`: a permission's path in the clear, where
 * this device knows it (null: a private one).
 */
export async function clashWords(policy: Policy, entries: Map<string, PolicyEntry>, personOf: (key: string) => Promise<string | null>, names: Map<string, string>, me: string | null, path: (key: string) => string | null): Promise<ClashInfo[]> {
  const at = new Map(policy.judged.map((id, i) => [id, i]));
  const list = [...policy.clashes].sort((a, b) => (at.get(b.lost) ?? 0) - (at.get(a.lost) ?? 0));
  const name = (id: string | null) => (!id ? 'someone' : id === me ? 'you' : names.get(id) ?? `${id.slice(0, 8)}…`);
  const out: ClashInfo[] = [];
  for (const c of list) {
    if (out.length >= SHOWN) break;
    const lost = entries.get(c.lost);
    if (!lost) continue;
    const lostBy = await personOf(lost.signer);
    // What it would have done holds now anyway (0883): nothing to say, nor to make again.
    if (holdsNow(policy, lost.op, lostBy)) continue;
    // Refused where it fell in the one order (0504): said with why, as nothing else explains it.
    const words = `${cap(name(lostBy))} ${doing(lost.op, lostBy, name, path)}: it did not count, as ${refusedWhy(c.refused, lost.op, lostBy, me, name)}`;
    out.push({ lost: c.lost, won: c.won, why: c.why, words, redo: mayRedo(policy, lost.op, lostBy, me, c.refused) });
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
    case 'unlink': return !!policy.unlinked?.has(op.link);
    case 'drop': return policy.out.keys.has(op.key);
    default: return false;
  }
}

/** The group the app makes for who may change the workspace (0729: can-change, or can-change-2 where that was taken). */
const isChangers = (g: string) => g === CHANGERS || (g.startsWith(`${CHANGERS}-`) && /^\d+$/.test(g.slice(CHANGERS.length + 1)));

/** A group as people read it: the one the app makes for who may change the workspace (0729) by what it is, not its id. */
const groupWord = (g: string) => (isChangers(g) ? 'those who may change it' : g);
const inGroup = (g: string) => (g === WORKSPACE ? '' : ` of ${groupWord(g)}`);

/** What a change did, after its maker's name: "took Bo out of team". */
function doing(op: PolicyOp, by: string | null, name: (id: string | null) => string, path: (key: string) => string | null): string {
  const who = (w: string) => (w.startsWith('group:') ? `the group ${w.slice(6)}` : name(w));
  const at = (p: string) => (p === '' ? 'everything' : path(p) ?? 'a private file');
  switch (op.t) {
    case 'grant': return op.role === 'admin' ? `made ${who(op.who)} an admin${inGroup(op.group)}` : op.group === WORKSPACE ? `made ${who(op.who)} a member` : `put ${who(op.who)} in ${groupWord(op.group)}`;
    case 'revoke': return op.who === by ? `left${op.group === WORKSPACE ? ' the workspace' : ` ${groupWord(op.group)}`}` : `took ${who(op.who)} out${op.group === WORKSPACE ? '' : ` of ${groupWord(op.group)}`}`;
    case 'join': return isChangers(op.group) ? 'joined by an invite link to change it' : `joined${op.group === WORKSPACE ? '' : ` ${op.group}`} by an invite link`;
    case 'owner': return `gave the owner’s role to ${who(op.who)}`;
    case 'rule': return `said who may change ${at(op.path)}`;
    case 'perm': return op.read && !op.write ? `said who reads ${at(op.path)}` : `said who may change ${at(op.path)}`;
    case 'space': return 'said who reads some files';
    case 'sealed': return 'sealed the workspace';
    case 'sealed-refs': return 'switched the workspace to sealed refs';
    case 'owner-reads': return op.on ? 'made the owner read everything, as the workspace’s rule' : 'let the owner read only what names them';
    case 'drop': return 'removed a computer';
    case 'unlink': return 'revoked an invite link';
    case 'admit': return 'let someone in by an invite link';
    default: return 'made a change';
  }
}

/** Why a change was refused where it fell in the one order (0504), after "it did not count, as". */
function refusedWhy(r: Refusal | undefined, op: PolicyOp, lostBy: string | null, me: string | null, name: (id: string | null) => string): string {
  const maker = name(lostBy);
  const was = (n: string) => (n === 'you' ? 'were' : 'was');
  // Whom it was about, said once already in the change's own words: "you" or "they".
  const about = op.t === 'grant' || op.t === 'revoke' || op.t === 'owner' ? (op.who === me ? 'you' : 'they') : null;
  const group = (op.t === 'grant' || op.t === 'revoke' || op.t === 'unlink') && op.group !== WORKSPACE ? groupWord(op.group) : null;
  switch (r) {
    case 'droppedKey': return op.t === 'join' ? 'the computer the invite link was made on had been removed' : 'the computer it was made on had been removed';
    case 'notIn': return `${maker} ${was(maker)} not in the workspace by then`;
    case 'notAdmin': return `${maker} ${was(maker)} not an admin${group ? ` of ${group}` : ''} by then`;
    case 'ownersOnly':
      switch (op.t) {
        case 'owner': return 'only the owner hands on the owner’s role';
        case 'sealed': return 'only the owner seals the workspace';
        case 'sealed-refs': return 'only the owner switches the workspace to sealed refs';
        case 'owner-reads': return 'only the owner says whether the owner reads everything';
        case 'drop': return 'only the owner removes an admin’s computer, or a server’s';
        case 'grant': case 'revoke': return 'only the owner makes and unmakes admins, and takes out a server';
        default: return 'only the owner can make it';
      }
    case 'wasAdmin': return about === 'you' ? 'you had been an admin, so only the owner, or you yourself, could make it' : `${about ? 'they' : 'whoever it was about'} had been an admin, so only the owner, or they themselves, could make it`;
    case 'theOwner': return op.t === 'grant' ? 'the owner stays an admin' : op.t === 'revoke' && op.who === lostBy ? 'the owner hands on the role before leaving' : 'the owner is not taken out';
    case 'alreadyOut': return op.t === 'revoke' && op.who === lostBy ? `${maker} had already left` : `${about ?? 'they'} were already ${group ? `not in ${group}` : 'out'}`;
    case 'notMember': return `${about ?? 'they'} were not in the workspace`;
    case 'aServer': return 'a server is in no group';
    case 'unlinked': return 'the invite link had been revoked';
    case 'linkUsed': return 'the invite link was for one person, and had been used';
    case 'notLetIn': return 'no one in the workspace had let them in by the link';
    case 'badLink': return 'the invite link was not a valid one';
    case 'linkMaker': return op.t === 'join' && op.role === 'admin' ? 'only the owner’s invite links make admins' : 'whoever made the invite link was not an admin by then';
    case 'takenOut': return 'they had been taken out, and come back by an invite link for them alone, or by an admin’s adding them';
    case 'groupLink': return 'a group’s invite link lets in to the group only someone already in the workspace';
    case 'alreadyDone': return op.t === 'drop' ? 'that computer had already been removed' : 'it had already been done';
    case 'notTheirs': return `it was not ${maker === 'you' ? 'yours' : 'theirs'} to change`;
    default: return `${maker} could not make it at that point, after the changes before it`;
  }
}

/** Whether a person may make a change again now (the host checks again as it does); not where it would change nothing. */
function mayRedo(policy: Policy, op: PolicyOp, by: string | null, me: string | null, refused?: Refusal): boolean {
  if (!me || !policy.founded) return false;
  // What was not to be made at all, or is already so.
  if (refused === 'theOwner' || refused === 'aServer' || refused === 'alreadyDone' || refused === 'badLink' || refused === 'other') return false;
  if (op.t === 'revoke' && !policy.role(op.who, op.group)) return false;
  if (op.t === 'grant' && policy.role(op.who, op.group) === op.role) return false;
  const admin = policy.isAdmin(me);
  switch (op.t) {
    case 'owner': return policy.isOwner(me);
    case 'grant': return op.group === WORKSPACE && (op.role === 'admin' || policy.role(op.who) === 'admin') ? policy.mayAssignAdmins(me) : policy.isAdmin(me, op.group);
    case 'join': return op.group === WORKSPACE && op.role === 'admin' ? policy.mayAssignAdmins(me) : !!by && policy.isAdmin(me, op.group);
    case 'revoke': return op.who === me || (op.group === WORKSPACE && policy.role(op.who) === 'admin' ? policy.mayAssignAdmins(me) : policy.isAdmin(me, op.group));
    case 'unlink': return policy.isAdmin(me, op.group);
    case 'space': return admin || policy.spaces.get(op.id)?.by === me;
    case 'drop': case 'rule': case 'perm': return admin;
    default: return false;
  }
}
