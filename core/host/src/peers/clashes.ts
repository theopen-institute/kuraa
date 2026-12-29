// Clashes in words (0078): changes to the policy that did not count where they
// fell in the order (0504), each said in plain words with why ("You took Dee out,
// but it didn't go through: they had already left the workspace."), for Settings ›
// Workspace's Health, with whether this person may make the one that lost again,
// and what doing so does (0923).
import { CHANGERS } from './changers.js';
import { WORKSPACE, type Policy, type Refusal } from './policy.js';
import type { PolicyEntry, PolicyOp } from './policyOps.js';
import type { MemberRecord } from './records.js';

/** A clash as the app shows it. */
export interface ClashInfo {
  /** The change that did not count: refused where it fell in the order. */
  lost: string;
  words: string;
  /** Made by this person (1082): said to them, whoever else is told. */
  yours?: true;
  /** Whether this person may make the change that lost again, after both. */
  redo: boolean;
  /** What making it again does, where it is not the same change (a join made again is a grant of its place: 0923). */
  redoWords?: string;
  /** Its place in the workspace's log (1013: what the owner's checkpoints place, from 1); none while it is not placed yet. */
  place?: number;
  /** The entry before it that made it so (causeOf), with its place; none where the refusal turns on a rule alone. */
  cause?: { id: string; place?: number };
  /** Where it fell and what made it so, in words: said under the line. */
  where?: string;
}

/**
 * What was refused in the whole log (Identity.refusals; 1013): the changes refused where they fell, and those passed
 * over, with the order they were judged in, which counted, each entry’s place in the log by its key (log.ts, logKey:
 * what the chain of checkpoints places, from 1; none for what is not placed yet), and the log itself.
 */
export interface Refusals extends Pick<Policy, 'clashes' | 'judged' | 'passedOver' | 'counted'> {
  places: Map<string, number>;
  order: readonly MemberRecord[];
}

/**
 * The entry before a refused change that made it so (1013: "the last entry that touched the person, key or link the
 * refusal turns on"), found one fixed way from the log: the last before it that counted and took out whom it turns on,
 * ended its link, used it, removed its device, or did the same already. `before`: the changes that counted before it,
 * in the log's order. Null where the refusal turns on a rule alone (only the owner may, a server is in no group), or
 * on nothing that ever was (someone never let in).
 */
export function causeOf(lost: PolicyEntry, refused: Refusal | undefined, lostBy: string | null, before: readonly PolicyEntry[]): PolicyEntry | null {
  const op = lost.op;
  const last = (is: (o: PolicyOp, e: PolicyEntry) => boolean) => before.findLast((e) => is(e.op, e)) ?? null;
  const tookOut = (who: string | null, group: string) => last((o) => o.t === 'revoke' && o.who === who && (o.group === group || o.group === WORKSPACE));
  const group = 'group' in op ? op.group : WORKSPACE;
  switch (refused) {
    case 'notIn': case 'takenOut': return tookOut(lostBy, WORKSPACE);
    // Taken out, or made a member where they were an admin.
    case 'notAdmin': return last((o) => (o.t === 'revoke' && o.who === lostBy && (o.group === group || o.group === WORKSPACE)) || (o.t === 'grant' && o.who === lostBy && o.group === group && o.role === 'member'));
    case 'alreadyOut': return op.t === 'revoke' ? tookOut(op.who, op.group) : null;
    case 'notMember': return op.t === 'grant' || op.t === 'revoke' || op.t === 'owner' ? tookOut(op.who, WORKSPACE) : null;
    case 'unlinked': return 'link' in op && op.link ? last((o) => o.t === 'unlink' && o.link === op.link) : null;
    case 'linkUsed': return op.t === 'join' ? last((o) => o.t === 'join' && o.link === op.link) : null;
    case 'droppedKey': return last((o) => o.t === 'drop' && (o.key === lost.signer || (op.t === 'join' && o.key === op.granter)));
    case 'alreadyDone':
      switch (op.t) {
        case 'drop': return last((o) => o.t === 'drop' && o.key === op.key);
        case 'unlink': return last((o) => o.t === 'unlink' && o.link === op.link && o.group === op.group);
        case 'sealed': case 'sealed-refs': return last((o) => o.t === op.t);
        case 'owner-reads': case 'private-sealed': return last((o) => o.t === op.t && o.on === op.on);
        default: return null;
      }
    default: return null;
  }
}

/** How many clashes are listed, the latest first. */
const SHOWN = 20;

/**
 * The policy's clashes in words, the latest first (by where the change that
 * lost is in the one order). `path`: a permission's path in the clear, where
 * this device knows it (null: a private one). `refusals`: what was refused in the log, each with its place in it
 * (Identity.refusals; 1013).
 */
export async function clashWords(policy: Policy, entries: Map<string, PolicyEntry>, personOf: (key: string) => Promise<string | null>, names: Map<string, string>, me: string | null, path: (key: string) => string | null, madeAt: (id: string) => number | undefined = () => undefined, refusals?: Refusals): Promise<ClashInfo[]> {
  const from = refusals ?? policy;
  const at = new Map(from.judged.map((id, i) => [id, i]));
  // With the changes refused where they fell, those a key signed after it was signed out (1013: passed over, `cut`):
  // they had no effect either, and nothing else says so.
  const cut: Policy['clashes'] = [...(refusals?.passedOver ?? [])].filter(([, why]) => why === 'cut').map(([lost]) => ({ lost }));
  // And a join settled before its device had said whose it was (passed over, `maker`: the audit of 24 December): the
  // person holds the workspace and is in no one's People, and nothing else said so. Other changes that are no one's
  // (a stranger's) are not listed.
  const unnamed: Policy['clashes'] = [...(refusals?.passedOver ?? [])].filter(([lost, why]) => why === 'maker' && entries.get(lost)?.op.t === 'join').map(([lost]) => ({ lost }));
  const noOnes = new Set(unnamed.map((c) => c.lost));
  const list = [...from.clashes, ...cut, ...unnamed].sort((a, b) => (at.get(b.lost) ?? 0) - (at.get(a.lost) ?? 0));
  const name = (id: string | null) => (!id ? 'someone' : id === me ? 'you' : names.get(id) ?? 'someone');
  const signedOut = new Set(cut.map((c) => c.lost));
  // The changes that counted, in the log's order, for what made each refusal so.
  const counted = refusals ? refusals.judged.filter((id) => refusals.counted.has(id)).map((id) => entries.get(id)).filter((e) => !!e) : [];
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
    const why = signedOut.has(c.lost) ? 'the device it was made on was no longer theirs by then' : noOnes.has(c.lost) ? 'it was settled before their device had said whose it was' : refusedWhy(c.refused, lost.op, lostBy, me, name);
    const words = `${cap(name(lostBy))} ${doing(lost.op, lostBy, name, path)}${when ? ` on ${day(when)}` : ''}, but it had no effect: ${why}.${first ? ` ${first}` : ''}`;
    const again = redo && lost.op.t === 'join' ? joinAgain(lost.op.group, name(lostBy)) : null;
    const placed = refusals ? await whereOf(refusals, c.lost, lost, c.refused, lostBy, signedOut.has(c.lost), counted, personOf, name, path, madeAt) : {};
    out.push({ lost: c.lost, words, redo, ...(lostBy && lostBy === me ? { yours: true as const } : {}), ...(again ? { redoWords: again } : {}), ...placed });
  }
  return out;
}

/** Where a refused change fell in the log, and the entry before it that made it so (1013), with both in words. */
async function whereOf(r: Refusals, id: string, lost: PolicyEntry, refused: Refusal | undefined, lostBy: string | null, signedOut: boolean, counted: readonly PolicyEntry[], personOf: (key: string) => Promise<string | null>, name: (id: string | null) => string, path: (key: string) => string | null, madeAt: (id: string) => number | undefined): Promise<Pick<ClashInfo, 'place' | 'cause' | 'where'>> {
  const place = r.places.get(`p:${id}`);
  const fell = place === undefined ? 'Not settled in the workspace’s log yet.' : `Entry ${place} in the workspace’s log.`;
  const entry = (n: number | undefined) => (n === undefined ? 'an entry not settled yet' : `entry ${n}`);
  if (signedOut) {
    // The key's sign-out, as its person said it, and where the primary device noted it (1052).
    const i = r.order.findIndex((x) => x.kind === 'policy' && x.subject === id);
    const revoked = r.order.slice(0, i < 0 ? 0 : i).findLast((x) => x.kind === 'revoke-key' && x.subject === lost.signer);
    if (!revoked) return { ...(place === undefined ? {} : { place }), where: fell };
    const at = r.places.get(`o:${lost.signer}`);
    return { ...(place === undefined ? {} : { place }), cause: { id: revoked.subject, ...(at === undefined ? {} : { place: at }) }, where: `${fell} Before it, ${entry(at)}: ${name(lostBy)} signed that device out${revoked.at ? ` on ${day(revoked.at)}` : ''}.` };
  }
  const judged = new Map(r.judged.map((x, i) => [x, i]));
  const mine = judged.get(id) ?? Infinity;
  const cause = causeOf(lost, refused, lostBy, counted.filter((e) => (judged.get(e.id) ?? Infinity) < mine));
  if (!cause) return { ...(place === undefined ? {} : { place }), where: fell };
  const at = r.places.get(`p:${cause.id}`);
  const by = await personOf(cause.signer);
  const when = madeAt(cause.id);
  return { ...(place === undefined ? {} : { place }), cause: { id: cause.id, ...(at === undefined ? {} : { place: at }) }, where: `${fell} Before it, ${entry(at)}: ${name(by)} ${doing(cause.op, by, name, path)}${when ? ` on ${day(when)}` : ''}.` };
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
 * in); a removal, where they are out; a link unlinked; a key dropped; the workspace sealed. Any other change is said.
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
    // Sealed a second time (refused as done already since 1013): it is sealed.
    case 'sealed': return policy.sealed;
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
  switch (op.t) {
    // Signed by its giver's identity as it is made (0979): the owner's alone to make again.
    case 'owner': return policy.isOwner(me);
    // Made again as a grant of the place the link gave.
    case 'join': return op.group === WORKSPACE && op.role === 'admin' ? policy.mayAssignAdmins(me) : !!by && policy.isAdmin(me, op.group);
    // Its maker's to make, and its maker's or the owner's to change (0110): an admin's would be refused again.
    case 'space': return policy.spaces.has(op.id) ? policy.mayChangeSpace(me, op.id) : by === me;
    // By the rules themselves, as the log stands now (Policy.refuses).
    case 'grant': case 'revoke': case 'unlink': case 'drop': case 'perm': return policy.refuses(op, me) === null;
    default: return false;
  }
}
