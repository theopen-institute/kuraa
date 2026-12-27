// The workspace's one log (1013): everything who is in it is worked out from, in one order, read once from the top.
// Its entries: the policy's operations, each person's changes of their identity (key events), their claims on the keys
// their devices sign with (statements), and their revocations of those keys. The owner's checkpoints fix the order
// (checkpoints.ts: what they place, in the order they place it); what no checkpoint places yet comes after, in an
// order every device works out alike (the tail). Each operation is judged by who was who and what the policy was just
// before it (policyByLog), and by nothing after: what an identity does later, a key revoked later, a statement made
// later, change nothing of what came before them in the log.
//
// Before it, who is who was worked out once from all the records, with where each key's word ended estimated from them.
import { hashing } from '../base/crypto.js';
import { claimKey, claimOf, policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import TinyQueue from 'tinyqueue';
import { canonical, evaluateInOrder, linearOrder, type PolicyContext } from './judging.js';
import { eventHash, keyNow, type IdentityState } from './kel.js';
import { identitiesOf, parentsFirst, personOfKey, whoFact, whoOf, type Who, type WhoFact } from './who.js';
import type { Policy } from './policy.js';

/** The kinds the log holds, each with a place in it. */
export const LOG_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key']);

/**
 * Whether a record is an entry of the log. Of the statements, only one that makes a key a device (0702: it names a box
 * key): a vouch of before makes no key anyone's, and as an entry it shared its claim with a later statement of the same
 * three, which then changed what was placed already, and every state said after it (the review of 23 December, last).
 */
export const isEntry = (r: MemberRecord): boolean => (OWN_DEVICES ? r.kind === 'policy' : LOG_KINDS.has(r.kind) && (r.kind !== 'vouch' || r.box !== undefined));

/**
 * A trial (1052): the log holds people's operations alone. Whose device a key is is read from its person's own
 * records, with no place in the log: an operation placed counts where its key was ever its maker's, one not placed
 * where it is theirs still or was when its maker made it, as far as anyone can tell. The writer, holding a key signed
 * out (or left behind by its identity), notes it in the next checkpoint (`o:` and the key): what it placed of that
 * key's before the note counts, what comes after is passed over. Its word on which came first: nothing is taken from
 * what was made without knowing of the sign-out (1013), and no device need hold the sign-out to read the chain alike.
 */
export const OWN_DEVICES = process.env.KURAA_OWN_DEVICES === '1';
/** A placed key as the record it places is held under (an operation passed over is held as any). */
export const heldKey = (k: string): string => k;
/** The writer's note that a key is out from here on (the trial): placed, and no record's. */
export const isNote = (k: string): boolean => k.startsWith('o:');
/** What a trial's order carries beside its records (logOrder → policyByLog): the operations passed over, and those not placed. */
interface Carried { passed?: Set<string>; unplaced?: Set<string>; noted?: string[] }


/** What a log entry is placed by: a statement by its claim (the identity, the signing key and the identity's key that states it: a later statement of the same is the same claim), another by its record's key. */
export const logKey = (r: MemberRecord): string => (r.kind === 'vouch' ? claimKey(r) : recordKey(r));

export interface Log {
  /** The records in the one order: what has no place of its own (a device's `signs`) first, then what is placed, then the tail. */
  order: MemberRecord[];
  /** What is held and not placed, by key (logKey), in the order the next checkpoint would place it. */
  tail: string[];
  /** How many of the tail may be placed now: those before the first that names a record not held (`waitsFor`). */
  settles: number;
  waitsFor: string | null;
  /** A placed key whose record is not held here: the log is read up to it (`order` holds nothing placed after it). */
  lacks: string | null;
}

/** Which of the tail's entries goes first, of those free to go (logOrder). */
// Nothing is taken away from what was made without knowing of it (1013, the owner, 23 December: these rules keep
// order among people who trust each other; fraud is answered by claiming the workspace again and undoing by hand).
// So of those free to go, the identities that begin, the claims and the operations go first. Then what cuts a key:
// a revocation (after what its maker says it had seen), an identity's change that leaves keys behind (a recovery,
// a move: it says nothing of what its maker had seen, so everything held goes before it). Last a handover, the one
// thing no later entry undoes: beside a cut of its key it falls after it and counts for nothing, made again if it
// was meant. What else was made beside a cut, held and not placed, counts, and is undone by a new entry if it
// should not.
const EVENT = 0, CLAIM = 1, OPERATION = 2, REMOVAL = 3, CUT = 4, HANDOVER = 5;
/** An operation that takes away: someone out, a computer dropped, a link closed. After what was made beside it (as a key's cut is). */
const rankOf = (r: MemberRecord, followed?: ReadonlySet<string>) => (r.op?.t === 'owner' ? (followed?.has(r.subject) ? OPERATION : HANDOVER) : r.op?.t === 'revoke' || r.op?.t === 'drop' || r.op?.t === 'unlink' ? REMOVAL : OPERATION);
const seqOf = (r: MemberRecord) => (r.event!.t === 'icp' ? 0 : r.event!.seq);
const least = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The log: `records` of this workspace in the one order, `placed` the keys the chain of checkpoints places, in its
 * order. The tail, alike on every device holding the same records, has each entry after those it rests on: an
 * operation after those its maker had seen and after the claim on its key; a claim, a revocation or a handover after
 * the change of the identity that brought in the key that signed it; a change of an identity after the one before it; a
 * revocation after the operations its maker had seen that are held (it waits for none that is not). Of those free
 * to go (the ranks above): the identities that begin, the claims and the operations, by ID; then what cuts a key (a
 * revocation, a recovery, a move); last a handover. So nothing is taken away from what was made beside a cut, and
 * what should not have counted is undone by a new entry (1013, the rule for conflicts). Of several
 * identities' claims on one signing key, the first in the log stands for good (0939: what is placed, then by key),
 * and the others' statements for it are not in the order.
 * `withTail` false: what is placed alone, as the chain is read (checkpoints.ts).
 * `followed`: a handover this device followed in the chain of before the log began again (below, at the ranks).
 *
 * One thing is taken away from what was made beside a removal (1039, finding 2): what whoever it takes out made
 * themselves. An operation by someone a `revoke` takes out or a `grant` makes a member only, or signed by a key a
 * `drop` cuts, goes after that removal where the removal's maker had not seen it (not a revocation's key: below). Everything anyone
 * else made beside it keeps its place, and so does what a person made beside their own leaving, and their word that
 * let someone in by a link (not a cut key's). Two removals of each
 * other's makers are a ring: the one that would be refused as the log stands there (`pin`: read so far) is not waited
 * for; of two that would both count (two keys of one person), the lesser key's goes first.
 */
export function logOrder(records: readonly MemberRecord[], workspace: string, placed: readonly string[], withTail = true, followed?: string | null, pin?: string | null): Log {
  const mine = records.filter((r) => r.workspace === workspace);
  const held = new Map<string, MemberRecord>();
  const claims = new Map<string, MemberRecord[]>();
  for (const r of mine) {
    if (!isEntry(r)) continue;
    if (r.kind === 'vouch') claims.set(claimKey(r), [...(claims.get(claimKey(r)) ?? []), r]);
    else if (!held.has(recordKey(r))) held.set(recordKey(r), r);
  }
  const order: MemberRecord[] = mine.filter((r) => !isEntry(r));
  // Whose each signing key is: the first identity's that claims it in the log, for good (0939): what is placed, in its
  // order, then the claims not placed, by key. A claim on a key that is another's already has no place; the same
  // identity's under another of its keys has one of its own.
  const claimant = new Map<string, string>();
  const unclaimed = (key: string) => {
    const claim = claimOf(key)!;
    if (!claimant.has(claim.key)) claimant.set(claim.key, claim.person);
    return claimant.get(claim.key) === claim.person;
  };
  const standing = new Set(placed.filter((k) => claimOf(k) && unclaimed(k)));
  const put = (key: string): boolean => {
    if (claimOf(key)) {
      // Placed, and no statement held that makes it: the log is read up to it, as with any entry not here (1013).
      if (!claims.has(key)) return false;
      if (standing.has(key)) order.push(...claims.get(key)!);
      return true;
    }
    // The writer's note (1052): the key signs nothing that counts from here on.
    if (isNote(key)) {
      noted.add(key.slice(2));
      return true;
    }
    const r = held.get(heldKey(key));
    // Its maker's statement for its key is not here yet (1052): read up to it, as with any entry not held.
    if (OWN_DEVICES && r?.person !== undefined && !vouched.has(`${r.person}\0${r.signer}`)) return false;
    if (r) order.push(r);
    if (r?.kind === 'policy' && ((!!r.signer && noted.has(r.signer)) || (r.op?.t === 'join' && noted.has(r.op.granter)))) passed.add(r.subject);
    return !!r;
  };
  const vouched = new Set(OWN_DEVICES ? mine.filter((r) => r.kind === 'vouch' && r.box !== undefined).map((r) => `${r.person}\0${r.subject}`) : []);
  const passed = new Set<string>();
  const noted = new Set<string>();
  const carry = (o: MemberRecord[], unplaced: Iterable<string> = []) => Object.assign(o, { passed, unplaced: new Set(unplaced), noted: [...noted].sort() } as Carried);
  const done = new Set<string>();
  let lacks: string | null = null;
  for (const key of placed) {
    if (done.has(key)) continue;
    if (!put(key)) {
      lacks = key;
      break;
    }
    done.add(heldKey(key));
  }
  // Only what is placed asked for (a checkpoint's state worked out): no tail made.
  if (!withTail) return { order: carry(order), tail: [], settles: 0, waitsFor: null, lacks };
  // The tail: what is held and not placed, each after what it rests on.
  const settled = new Set(placed.map(heldKey));
  const tail: string[] = [];
  const waits = new Map<string, string>();
  /** `rank`: which goes first of those free to go. */
  interface Node { key: string; r: MemberRecord; rank: number; needs: number; admits?: Set<string> }
  const nodes = new Map<string, Node>();
  const node = (key: string, r: MemberRecord, rank: number) => nodes.set(key, { key, r, rank, needs: 0 });
  // The identities' changes: each after the one before it; which brought in each of an identity's keys.
  const byHash = new Map<string, string>();
  const brought = new Map<string, MemberRecord>();
  for (const [key, r] of held) {
    if (r.kind !== 'key-event' || done.has(key)) continue;
    node(key, r, r.event!.t === 'icp' ? EVENT : CUT);
    byHash.set(eventHash(r.event!), key);
    const k = `${r.subject}\0${r.event!.key}`;
    const other = brought.get(k);
    if (!other || seqOf(r) < seqOf(other) || (seqOf(r) === seqOf(other) && key < recordKey(other))) brought.set(k, r);
  }
  const bringing = (person: string | undefined, key: string | undefined) => {
    const r = person && key ? brought.get(`${person}\0${key}`) : undefined;
    return r && recordKey(r);
  };
  // Every key of each identity that a change held brings in, placed or not.
  const known = new Set<string>();
  for (const r of held.values()) if (r.kind === 'key-event') known.add(`${r.subject}\0${r.event!.key}`);
  // The claims: of several identities' on one signing key, the first by key. One stated by a key of its identity
  // that no change held brings in waits for that change (the review of 24 December: placed before it, the claim
  // counted for nothing for good, and what its device had made with it).
  const early: string[] = [];
  for (const key of [...claims.keys()].sort()) {
    if (settled.has(key) || !unclaimed(key)) continue;
    standing.add(key);
    const c = claims.get(key)![0]!;
    if (c.personKey && !known.has(`${c.person}\0${c.personKey}`)) {
      early.push(key);
      waits.set(key, `e:${c.person}`);
    } else node(key, c, CLAIM);
  }
  // Every claim not placed on a signing key by the identity whose it is: what the key signs comes after them all.
  const claimsOn = (signing: string | undefined, n = 0): string[] => {
    const prefix = signing && claimant.has(signing) ? `c:${claimant.get(signing)}${signing}` : undefined;
    const all = prefix ? [...nodes.keys()].filter((k) => k.startsWith(prefix)) : [];
    const least0 = (k: string) => Math.min(...claims.get(k)!.map((r) => r.n ?? 0));
    const then = all.filter((k) => least0(k) <= n);
    return then.length ? then : all.sort((a, b) => least0(a) - least0(b) || least(a, b)).slice(0, 1);
  };
  // The operations whose every parent is held, back to the first; the rest wait for one.
  const ops = new Map([...held.values()].filter((r) => r.kind === 'policy').map((r) => [r.subject, r]));
  const linear = linearOrder([...ops.values()].map(policyEntry)).map((e) => e.id);
  const whole = new Set(linear);
  // Nor is one placed that names its maker (0918) where no statement of theirs for its key is here yet: placed before
  // it, it would count for nothing for good.
  for (const id of linear) {
    const r = ops.get(id)!;
    if (done.has(`p:${id}`)) continue;
    const stated = r.person === undefined || (OWN_DEVICES ? vouched.has(`${r.person}\0${r.signer}`) : [...claims.keys()].some((k) => k.startsWith(`c:${r.person}${r.signer}`) && !waits.has(k)));
    if (stated && policyEntry(r).parents.every((p) => whole.has(p))) continue;
    whole.delete(id);
    if (!stated) waits.set(`p:${id}`, `s:${r.signer}`);
  }
  const left = [...ops.keys()].filter((id) => !whole.has(id) && !done.has(`p:${id}`)).sort();
  // Each waits for the first operation before it that is not held.
  const lacking = (id: string): string => {
    const seen = new Set<string>();
    for (const todo = [id]; todo.length;) {
      const at = todo.pop()!;
      if (seen.has(at)) continue;
      seen.add(at);
      const r = ops.get(at);
      if (!r) return at;
      todo.push(...[...(r.parents ?? [])].reverse());
    }
    return id;
  };
  for (const id of left) if (!waits.has(`p:${id}`)) waits.set(`p:${id}`, lacking(id));
  // TRANSITION(1013, until 0.39): a handover made final by the chain of before the log began again, and those before it, go as operations do.
  // An earlier version had settled them (0942), and this device kept the last it followed. Read from the top with no
  // chain, a handover goes after everything that cuts a key, so one long settled fell after a later move or recovery
  // of its giver's identity and counted no more, with all the new owner had done (the review of 24 December). The
  // device that followed it places it as it was settled, before those cuts, in the first checkpoint of the new form.
  const final = new Set<string>();
  for (const todo = followed ? [followed] : []; todo.length;) {
    const r = ops.get(todo.pop()!);
    if (!r || final.has(r.subject)) continue;
    final.add(r.subject);
    todo.push(...(r.parents ?? []));
  }
  for (const id of linear) if (whole.has(id) && !done.has(`p:${id}`)) node(`p:${id}`, ops.get(id)!, rankOf(ops.get(id)!, final));
  // The revocations: each after the operations its maker had seen that are held (one naming an operation not held
  // waits for nothing: it would wait for good where that operation was let go of).
  for (const [key, r] of held) if (r.kind === 'revoke-key' && !done.has(key)) node(key, r, CUT);
  // Who let each key in by each link (admit), of the tail.
  const admits = new Map<string, string[]>();
  for (const [id, r] of ops) {
    if (r.op?.t !== 'admit') continue;
    const of = `${r.op.link}\0${r.op.key}`;
    admits.set(of, [...(admits.get(of) ?? []), `p:${id}`]);
  }
  /**
   * The operations that rest on one, through the parents held and not placed: walked once for each join asked about
   * (the third full audit: asked of each admit of a join's link and key apart, a stranger's 2,000 admits and 200
   * joins took every device 14 seconds to order).
   */
  let kids: Map<string, string[]> | undefined;
  const restingOn = (on: string): Set<string> => {
    if (!kids) {
      kids = new Map();
      for (const [id, r] of ops) {
        if (done.has(`p:${id}`)) continue;
        for (const p of r.parents ?? []) {
          const list = kids.get(p);
          if (list) list.push(id);
          else kids.set(p, [id]);
        }
      }
    }
    const seen = new Set<string>();
    for (const todo = [on]; todo.length;) {
      for (const c of kids.get(todo.pop()!) ?? []) {
        if (seen.has(c)) continue;
        seen.add(c);
        todo.push(c);
      }
    }
    return seen;
  };
  // What each rests on, of the tail; and the joins that wait for each admit.
  const next = new Map<string, Node[]>();
  const letting = new Map<string, Node[]>();
  for (const n of nodes.values()) {
    const r = n.r;
    const on: (string | undefined)[] = [];
    if (r.kind === 'key-event') on.push(r.event!.t === 'icp' ? undefined : byHash.get(r.event!.prior));
    // A claim: after the change that brought in the identity's key that states it.
    else if (r.kind === 'vouch') on.push(bringing(r.person, r.personKey));
    else if (r.kind === 'revoke-key') on.push(...(r.policyHeads ?? []).map((h) => `p:${h}`), bringing(r.person, r.personKey));
    else {
      on.push(...(r.parents ?? []).map((p) => `p:${p}`), ...claimsOn(r.signer, r.n));
      // A join after the word that let it in, where held: made beside it by a device whose clock was behind, the
      // admit (dated ahead, and held back as it came) was not among what the join had seen, and the join, falling
      // before it, was no one's letting in (the audit of 24 December: 0.36.4 had such people in).
      // Not an admit that itself rests on the join (someone left and tried the same link again): the two were a ring.
      // Waited for apart (below): two such joins, each with an admit that rests on the other, are a ring too.
      if (r.op?.t === 'join') {
        on.push(...claimsOn(r.op.granter, r.n));
        const said = admits.get(`${r.op.link}\0${r.signer}`);
        const after = said ? restingOn(r.subject) : undefined;
        const rests = new Set(on);
        for (const a of new Set(said ?? [])) {
          if (!nodes.has(a) || rests.has(a) || after!.has(a.slice(2))) continue;
          (n.admits ??= new Set()).add(a);
          n.needs++;
          letting.set(a, [...(letting.get(a) ?? []), n]);
        }
      }
      // A key dropped: after the claims on it, or an admin's drop of the owner's new key, falling before its claim,
      // found it no one's and counted.
      if (r.op?.t === 'drop') on.push(...claimsOn(r.op.key, r.n));
      // A handover, its giver's identity's own act (0979): after the change that brought in the key that gave it.
      if (r.op?.t === 'owner') on.push(bringing(r.person, r.op.personKey));
    }
    for (const k of new Set(on)) {
      if (!k || k === n.key || !nodes.has(k)) continue;
      n.needs++;
      next.set(k, [...(next.get(k) ?? []), n]);
    }
  }
  // What whoever a removal takes out made beside it: after the removal (1039, finding 2). Waited for apart, as a join
  // for its admit: two removals of each other's makers are a ring.
  const removals = new Set<string>();
  const makerOf = (r: MemberRecord) => r.person ?? (r.signer ? claimant.get(r.signer) : undefined);
  const pastOf = (heads: readonly string[]): Set<string> => {
    const seen = new Set<string>();
    for (const todo = [...heads]; todo.length;) {
      const id = todo.pop()!;
      if (seen.has(id) || done.has(`p:${id}`)) continue;
      seen.add(id);
      todo.push(...(ops.get(id)?.parents ?? []));
    }
    return seen;
  };
  for (const n of [...nodes.values()]) {
    const r = n.r;
    const op = r.kind === 'policy' ? r.op : undefined;
    const by = op ? makerOf(r) : undefined;
    const person = (op?.t === 'revoke' || (op?.t === 'grant' && op.role === 'member' && op.group === 'workspace')) && op.who !== by ? op.who : undefined;
    // Not a revocation: what its maker had seen is whoever passes it on's to say (0708), not under the identity's
    // signature, so it keeps nothing back, as before (1013).
    const key = op?.t === 'drop' && op.key !== r.signer ? op.key : undefined;
    if (!person && !key) continue;
    let past: Set<string> | undefined;
    let after: Set<string> | undefined;
    for (const o of nodes.values()) {
      if (o === n || o.r.kind !== 'policy' || !(key ? o.r.signer === key : makerOf(o.r) === person)) continue;
      // Not their word that let someone in by a link (the owner, 23 December: those they let in, not knowing, stay in,
      // to be taken out by a new entry). A key cut lets no one in beside its cut.
      if (person && o.r.op?.t === 'admit') continue;
      past ??= pastOf(r.parents ?? []);
      if (past.has(o.r.subject)) continue;
      // Made knowing of it: after it already.
      if ((after ??= restingOn(r.subject)).has(o.r.subject)) continue;
      if (o.admits?.has(n.key)) continue;
      (o.admits ??= new Set()).add(n.key);
      o.needs++;
      letting.set(n.key, [...(letting.get(n.key) ?? []), o]);
      removals.add(n.key);
    }
  }
  // Whether a removal would be refused as the log stands so far: for a ring of them (below).
  const refusedNow = (so: readonly string[]): ((key: string) => boolean) => {
    if (!pin) return () => false;
    const list = [...order];
    for (const k of so) list.push(...(claimOf(k) ? (standing.has(k) ? claims.get(k) ?? [] : []) : held.has(k) ? [held.get(k)!] : []));
    const policy = policyByLog(list, workspace, pin);
    const who = whoOf(list, identitiesOf(list), true);
    return (key) => {
      const r = nodes.get(key)!.r;
      if (r.kind !== 'policy' || !r.op || !r.signer) return false;
      const by = personOfKey(who, r.signer);
      return !by || policy.refuses(policyEntry(r).op, by, r.signer) !== null;
    };
  };
  // A change of an identity goes just before the first operation that rests on it (in the operations' own order), and
  // one that nothing rests on after them all: before it, what its keys had made would be by a key cut.
  const at = new Map(linear.map((id, i) => [`p:${id}`, i]));
  const when = new Map<string, number>();
  // Not by calling itself: under a cut the operations rest on one another as deep as the log is long.
  const first0 = (root: Node): number => {
    if (when.has(root.key)) return when.get(root.key)!;
    when.set(root.key, at.get(root.key) ?? Infinity);
    for (const stack = [{ n: root, i: 0 }]; stack.length;) {
      const top = stack.at(-1)!;
      const c = (next.get(top.n.key) ?? [])[top.i++];
      if (!c) {
        stack.pop();
        const under = stack.at(-1);
        if (under) when.set(under.n.key, Math.min(when.get(under.n.key)!, when.get(top.n.key)!));
      } else if (when.has(c.key)) when.set(top.n.key, Math.min(when.get(top.n.key)!, when.get(c.key)!));
      else {
        when.set(c.key, at.get(c.key) ?? Infinity);
        stack.push({ n: c, i: 0 });
      }
    }
    return when.get(root.key)!;
  };
  const cutAt = (n: Node) => (n.rank === CUT ? first0(n) : 0);
  const by = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);
  const ready = new TinyQueue<Node>([], (a, b) => a.rank - b.rank || by(cutAt(a), cutAt(b)) || least(a.key, b.key));
  for (const n of nodes.values()) if (!n.needs) ready.push(n);
  // No ring is meant: an operation rests on operations and claims, a claim on an identity's change, a change on the
  // one before it, a revocation on operations and a change, and nothing rests on a revocation. A join waits for its
  // admit too, unless that rests on it, and only while something else is free to go.
  const gone = new Set<string>();
  for (;;) {
    for (let n = ready.pop(); n; n = ready.pop()) {
      tail.push(n.key);
      gone.add(n.key);
      for (const c of next.get(n.key) ?? []) if (--c.needs === 0) ready.push(c);
      for (const c of letting.get(n.key) ?? []) if (c.admits?.delete(n.key) && --c.needs === 0) ready.push(c);
    }
    // Nothing free, and joins that wait only for their admits (a ring through them: the second full audit): the
    // least of them goes without, and what rests on it after. It then falls before its admit, as it would have
    // with no such wait, and counts or not as the log has it there.
    const all = [...nodes.values()].filter((n) => !gone.has(n.key) && !!n.admits?.size && n.needs === n.admits.size).sort((a, b) => least(a.key, b.key));
    const stuck = all[0];
    if (!stuck) break;
    // A ring through removals: those that would be refused here are waited for no longer; then, if none was, the least.
    const waited = all.flatMap((n) => [...n.admits!].filter((a) => removals.has(a) && !gone.has(a)).map((a) => [n, a] as const));
    if (waited.length) {
      const refused = refusedNow(tail);
      let freed = false;
      for (const [n, a] of waited) {
        if (!refused(a)) continue;
        n.admits!.delete(a);
        if (--n.needs === 0) {
          ready.push(n);
          freed = true;
        }
      }
      if (freed) continue;
    }
    stuck.admits!.clear();
    stuck.needs = 0;
    ready.push(stuck);
  }
  // Were there one all the same, its entries go last, in one order, not lost.
  if (tail.length < nodes.size) tail.push(...[...nodes.keys()].filter((k) => !gone.has(k)).sort());
  tail.push(...early, ...left.map((id) => `p:${id}`));
  const first = tail.findIndex((k) => waits.has(k));
  // The keys signed out or left behind, as the records held say, that the chain has no note of yet (1052): noted
  // after all that is held, so what was made beside the sign-out counts.
  let tailSaid = tail;
  if (OWN_DEVICES && first < 0) {
    const w = whoOf(mine as MemberRecord[], identitiesOf(mine as MemberRecord[]), true);
    tailSaid = [...tail, ...[...w.cut.keys()].filter((k) => !w.personOf.has(k) && !noted.has(k)).sort().map((k) => `o:${k}`)];
  }
  if (!lacks) for (const key of tail) put(key);
  return { order: carry(order, tail.filter((k) => k.startsWith('p:')).map((k) => k.slice(2))), tail: tailSaid, settles: lacks ? 0 : first < 0 ? tail.length : first, waitsFor: first < 0 ? null : waits.get(tail[first]!)!, lacks };
}

/** The kinds who is who is worked out from. */
const WHO_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['key-event', 'vouch', 'revoke-key']);

/**
 * The policy as the log makes it, read once from the top (`order`: logOrder's): each operation judged by the policy
 * all before it makes, and by who was who as the entries before it say. Its maker is the person whose statement for
 * its signing key it names, where that statement is before it and counts by their identity's log as far as it had come.
 * A key revoked, or left behind by a change of its identity, signs nothing that counts from there on; what it signed
 * before stands. A handover is its giver's identity's key's as that identity stood at the handover. Nothing after an
 * entry is asked about it: the same log read again, with more after it, judges it the same.
 */
export function policyByLog(order: readonly MemberRecord[], workspace: string, pin: string | null): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  interface Then { w: Who; ids: Map<string, IdentityState> }
  const before: MemberRecord[] = [];
  const at = new Map<string, () => Then>();
  // Who was who after the first `n` entries: worked out only where an operation asks, once for all between two changes.
  const thenAt = (n: number) => {
    let made: Then | undefined;
    return () => {
      if (made) return made;
      const list = before.slice(0, n);
      const ids = identitiesOf(list);
      return (made = { w: whoOf(list, ids, true), ids });
    };
  };
  let now: (() => Then) | null = null;
  const entries = [];
  for (const r of parentsFirst(order.filter((x) => x.workspace === workspace), workspace)) {
    if (r.kind === 'policy') {
      const e = policyEntry(r);
      if (!at.has(e.id)) {
        at.set(e.id, (now ??= thenAt(before.length)));
        entries.push(e);
      }
      // A server's key is no person's from its join on (whoOf).
      if (r.op?.t === 'join' && r.op.role === 'server') now = null;
    } else if (WHO_KINDS.has(r.kind)) now = null;
    before.push(r);
  }
  // Who was who just before an operation; for one that is not of the log (asked of the policy as it stands:
  // Policy.refuses), at its end.
  const end = thenAt(before.length);
  const then = (e: { id: string }) => (at.get(e.id) ?? end)();
  if (OWN_DEVICES) {
    const { passed, unplaced, noted } = order as Carried;
    const all = end();
    const byId = new Map(order.filter((r) => r.kind === 'policy').map((r) => [r.subject, r]));
    // A key was ever a person's: their identity, by a key any of its changes held names, stated it as a device's.
    const keysOf = (person: string) => new Set([...(all.ids.get(person)?.events ?? []), ...(all.ids.get(person)?.contested ?? [])].map((e) => e.key));
    const ever = new Set(order.filter((r) => r.kind === 'vouch' && r.box !== undefined && keysOf(r.person!).has(r.personKey!)).map((r) => `${r.person}\0${r.subject}`));
    const everBy = new Map<string, Set<string>>();
    for (const k of ever) {
      const [person, key] = k.split('\0') as [string, string];
      everBy.set(key, (everBy.get(key) ?? new Set()).add(person));
    }
    const placed = (e: { id: string }) => byId.has(e.id) && !unplaced?.has(e.id);
    return evaluateInOrder(entries, {
      workspace,
      pin,
      personOf: (key, e) => {
        const r = byId.get(e.id);
        // Not placed: its maker's still, or theirs once (what it made beside its signing out counts until noted).
        if (!placed(e)) return personOfKey(all.w, key);
        // Its maker's, as it says; another key it names (who granted a link) by the one identity that ever stated it.
        if (r?.signer === key && r.person !== undefined) return ever.has(`${r.person}\0${key}`) ? r.person : null;
        const by = everBy.get(key);
        return by?.size === 1 ? [...by][0]! : personOfKey(all.w, key);
      },
      // Passed over by the writer's note before it; one not placed, where the chain notes its key already.
      ended: (key, e) => !!passed?.has(e.id) || (!placed(e) && !!noted?.includes(key)),
      identityKey: (person, key, e) => (placed(e) ? keysOf(person).has(key) : !!all.ids.get(person) && keyNow(all.ids.get(person)!, key)),
    });
  }
  const ctx: PolicyContext = {
    workspace,
    pin,
    personOf: (key, e) => personOfKey(then(e).w, key),
    ended: (key, e) => {
      const { w } = then(e);
      return !w.personOf.has(key) && w.cut.has(key);
    },
    identityKey: (person, key, e) => {
      const state = then(e).ids.get(person);
      return !!state && keyNow(state, key);
    },
  };
  return evaluateInOrder(entries, ctx);
}

/**
 * What the log makes, said one way and hashed (1013): what a checkpoint says of the log up to its last place
 * (`order`: what it and those before it place, logOrder's), and every device works out again before following it. In
 * it: all the entries after are judged by (judging.ts, stateSaid: who owns the workspace, who is in each group and as
 * what, what each may read and change, the spaces, the servers, who and which keys are out and what of theirs still
 * counts, the links used and ended, what is published, how it is sealed, which operations a later
 * one may name), and what each entry said of who is who (who.ts, WhoFact). Not in it: names and box keys (a later statement of the same claim changes them, and nothing of who
 * is in), what a device alone knows (what it waits for), and which entries were refused and why. A change to what
 * this says is a change of protocol: a device reading otherwise says so, and follows the chain all the same.
 */
export function logState(order: readonly MemberRecord[], workspace: string, pin: string | null): string {
  const p = policyByLog(order, workspace, pin);
  // What the entries say of who is who, each once, in the log's order: with the judging's state, all the next entry
  // is judged by.
  const facts = new Map<string, WhoFact>();
  for (const f of order.filter((r) => r.workspace === workspace && (!OWN_DEVICES || r.kind === 'policy')).map(whoFact)) if (f) facts.set(JSON.stringify(canonical(f)), canonical(f) as WhoFact);
  const who = [...facts.values()];
  // One text: the judging's own (said one way already; null where the log holds no policy yet), then the facts.
  const said = `{"judging":${p.said() || 'null'},"who":${JSON.stringify(who)}${OWN_DEVICES ? `,"out":${JSON.stringify((order as Carried).noted ?? [])}` : ''}}`;
  // The hash is of that text, with the workspace and the genesis it is read from: nothing beside it.
  return hashing('sha256').update(JSON.stringify(['kuraa-log-state-3', workspace, pin, said])).digest('hex');
}
