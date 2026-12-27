// The workspace's one log (1013, 1052): everything who is in it is worked out from, in one order, read once from the
// top. Its entries are the policy's operations, what people do, and nothing else: whose device a key is, is its
// person's own to say, in records with no place in any log (their identity's changes, its statements for its devices'
// keys, its signing them out). The primary device's checkpoints fix the order (checkpoints.ts: what they place, in the
// order they place it); what no checkpoint places yet comes after, in an order every device works out alike (the
// tail). Each operation is judged by the policy all before it makes (policyByLog). One placed is its maker's where
// their identity ever stated its key, signed out since or not: that has no "when" in it, so every device answers
// alike. The primary device, holding a key signed out (or left behind by its identity), notes it in the next
// checkpoint (`o:` and the key), after all it holds: what it placed of that key's before the note counts, what comes
// after is passed over. So nothing is taken from what was made without knowing of the sign-out (1013, the owner,
// 23 December), and no device need hold the sign-out to read the chain alike.
//
// Before 1052 the log held the claims on keys, the identities' changes and the sign-outs too, each with a place, and
// an operation was judged by who was who as the log stood just before it.
import { hashing } from '../base/crypto.js';
import { policyEntry, recordKey, type MemberRecord } from './records.js';
import TinyQueue from 'tinyqueue';
import { canonical, evaluateInOrder, linearOrder, type PolicyContext } from './judging.js';
import { keyNow } from './kel.js';
import { identitiesOf, parentsFirst, personOfKey, whoFact, whoOf, type Who, type WhoFact } from './who.js';
import type { Policy } from './policy.js';

/** Whether a record is an entry of the log: an operation of the policy. */
export const isEntry = (r: MemberRecord): boolean => r.kind === 'policy';

/** The primary device's note that a key signs nothing from here on (1052): placed, and no record's. */
export const isNote = (k: string): boolean => k.startsWith('o:');
// TRANSITION(1052, until 0.41): what a log of before 1052 places beside operations, read at its edge until its
// primary device begins it again (checkpointing.ts): a claim on a key or an identity's change placed says nothing; a
// sign-out placed is the note of its key, where it was placed.
/** A placed key of a log of before 1052 that says nothing now: a claim on a key, an identity's change. */
export const saysNothing = (k: string): boolean => /^[ce]:/.test(k);
/** A placed key of a log of before 1052 for a sign-out: read as the note of its key. */
export const isSignOutPlaced = (k: string): boolean => k.startsWith('s:');
/** Whether what a log places is of before 1052 (it places something of a device). */
export const placesDevices = (keys: readonly string[]): boolean => keys.some((k) => saysNothing(k) || isSignOutPlaced(k));

/**
 * What an order carries beside its records (logOrder → policyByLog): the operations passed over, each with the keys
 * whose note came before it; those not placed; the keys noted, and where each note stands (`notedAt`: how many of the
 * order's records come before it).
 */
export interface Carried { passed?: ReadonlyMap<string, readonly string[]>; unplaced?: ReadonlySet<string>; noted?: readonly string[]; notedAt?: ReadonlyMap<string, number> }
/** Where the primary device's note of a key stands in an order (logOrder's): how many of its records come before it; undefined where it has none. */
export const notedAt = (order: readonly MemberRecord[], key: string): number | undefined => (order as Carried).notedAt?.get(key);

/** What an operation is placed by: its record's key. */
export const logKey = (r: MemberRecord): string => recordKey(r);

/**
 * The keys each identity ever stated as a device's (1052), by signing key: a statement (0702: a vouch naming a box
 * key) under a key any change of that identity held brings in, one of a disputed place too. What an operation placed
 * is its maker's by. Out of the records alone, in no order.
 */
export function statedEver(records: readonly MemberRecord[]): Map<string, Set<string>> {
  const list = records as MemberRecord[];
  const ids = identitiesOf(list);
  const keys = new Map<string, Set<string>>();
  const keysOf = (person: string) => {
    let k = keys.get(person);
    if (!k) keys.set(person, (k = new Set([...(ids.get(person)?.events ?? []), ...(ids.get(person)?.contested ?? [])].map((e) => e.key))));
    return k;
  };
  const out = new Map<string, Set<string>>();
  for (const r of list) {
    if (r.kind !== 'vouch' || r.box === undefined || !keysOf(r.person!).has(r.personKey!)) continue;
    const by = out.get(r.subject);
    if (by) by.add(r.person!);
    else out.set(r.subject, new Set([r.person!]));
  }
  return out;
}

export interface Log {
  /** The records in the one order: what has no place (all that is no operation) first, then what is placed, then the tail. */
  order: MemberRecord[];
  /** What is held and not placed, by key (logKey), in the order the next checkpoint would place it; then the keys it would note (`o:`). */
  tail: string[];
  /** How many of the tail may be placed now: those before the first that names a record not held (`waitsFor`). */
  settles: number;
  waitsFor: string | null;
  /** A placed key whose record is not held here: the log is read up to it (`order` holds nothing placed after it). */
  lacks: string | null;
}

/** Which of the tail's entries goes first, of those free to go (logOrder). */
// Nothing is taken away from what was made without knowing of it (1013, the owner, 23 December: these rules keep
// order among people who trust each other; fraud is answered by a fork and undoing by hand). So of those free to go,
// the operations go first, then those that take away, and last a handover, the one thing no later entry undoes.
const OPERATION = 0, REMOVAL = 1, HANDOVER = 2;
/** An operation that takes away: someone out, a computer dropped, a link closed. After what was made beside it. */
const rankOf = (r: MemberRecord) => (r.op?.t === 'owner' ? HANDOVER : r.op?.t === 'revoke' || r.op?.t === 'drop' || r.op?.t === 'unlink' ? REMOVAL : OPERATION);
const least = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The log: `records` of this workspace in the one order, `placed` the keys the chain of checkpoints places, in its
 * order. The tail, alike on every device holding the same records, has each operation after those its maker had seen.
 * Of those free to go (the ranks above): the operations, by ID; then those that take away; last a handover. One that
 * names its maker (0918) and has no statement of theirs for its key held waits for one, placed or not: placed before
 * it, it would count for nothing for good. After all the tail, where nothing in it waits: a note for each key the
 * records held say is signed out or left behind that the chain has none for yet (above).
 * `withTail` false: what is placed alone, as the chain is read (checkpoints.ts).
 *
 * One thing is taken away from what was made beside a removal (1039, finding 2): what whoever it takes out made
 * themselves. An operation by someone a `revoke` takes out or a `grant` makes a member only, or signed by a key a
 * `drop` cuts, goes after that removal where the removal's maker had not seen it. Everything anyone
 * else made beside it keeps its place, and so does what a person made beside their own leaving, and their word that
 * let someone in by a link (not a cut key's). Two removals of each
 * other's makers are a ring: the one that would be refused as the log stands there (`pin`: read so far) is not waited
 * for; of two that would both count (two keys of one person), the lesser key's goes first.
 */
export function logOrder(records: readonly MemberRecord[], workspace: string, placed: readonly string[], withTail = true, pin?: string | null): Log {
  const mine = records.filter((r) => r.workspace === workspace);
  const held = new Map<string, MemberRecord>();
  for (const r of mine) if (isEntry(r) && !held.has(recordKey(r))) held.set(recordKey(r), r);
  const order: MemberRecord[] = mine.filter((r) => !isEntry(r));
  const stated = statedEver(mine);
  const states = (r: MemberRecord) => r.person === undefined || !!stated.get(r.signer ?? '')?.has(r.person);
  const signedOut = new Map(mine.filter((r) => r.kind === 'revoke-key').map((r) => [recordKey(r), r.subject]));
  const passed = new Map<string, string[]>();
  // After the note of its key, or of the key that granted the link it joins by: passed over.
  const pass = (r: MemberRecord) => {
    const keys = [r.signer, r.op?.t === 'join' ? r.op.granter : undefined].filter((k): k is string => !!k && noted.has(k));
    if (keys.length) passed.set(r.subject, keys);
  };
  const noted = new Map<string, number>();
  const carry = (o: MemberRecord[], unplaced: Iterable<string> = []) => Object.assign(o, { passed, unplaced: new Set(unplaced), noted: [...noted.keys()].sort(), notedAt: noted } satisfies Carried);
  /** One placed read: false where what it places is not held here. */
  const put = (key: string): boolean => {
    if (isNote(key)) {
      if (!noted.has(key.slice(2))) noted.set(key.slice(2), order.length);
      return true;
    }
    if (saysNothing(key)) return true;
    if (isSignOutPlaced(key)) {
      const out = signedOut.get(key);
      if (out && !noted.has(out)) noted.set(out, order.length);
      return !!out;
    }
    const r = held.get(key);
    // Nor where its maker's statement for its key is not here yet: read up to it, as with any entry not held.
    if (!r || !states(r)) return false;
    order.push(r);
    pass(r);
    return true;
  };
  const done = new Set<string>();
  let lacks: string | null = null;
  for (const key of placed) {
    if (done.has(key)) continue;
    if (!put(key)) {
      lacks = key;
      break;
    }
    done.add(key);
  }
  // Only what is placed asked for (a checkpoint's state worked out): no tail made.
  if (!withTail) return { order: carry(order), tail: [], settles: 0, waitsFor: null, lacks };
  // The tail: what is held and not placed, each after what it rests on.
  const tail: string[] = [];
  const waits = new Map<string, string>();
  /** `rank`: which goes first of those free to go. */
  interface Node { key: string; r: MemberRecord; rank: number; needs: number; admits?: Set<string> }
  const nodes = new Map<string, Node>();
  // The operations whose every parent is held, back to the first; the rest wait for one.
  const ops = new Map([...held.values()].map((r) => [r.subject, r]));
  const linear = linearOrder([...ops.values()].map(policyEntry)).map((e) => e.id);
  const whole = new Set(linear);
  for (const id of linear) {
    const r = ops.get(id)!;
    if (done.has(`p:${id}`)) continue;
    if (states(r) && policyEntry(r).parents.every((p) => whole.has(p))) continue;
    whole.delete(id);
    if (!states(r)) waits.set(`p:${id}`, `s:${r.signer}`);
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
  for (const id of linear) if (whole.has(id) && !done.has(`p:${id}`)) nodes.set(`p:${id}`, { key: `p:${id}`, r: ops.get(id)!, rank: rankOf(ops.get(id)!), needs: 0 });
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
    const on = (r.parents ?? []).map((p) => `p:${p}`);
    // A join after the word that let it in, where held: made beside it by a device whose clock was behind, the
    // admit (dated ahead, and held back as it came) was not among what the join had seen, and the join, falling
    // before it, was no one's letting in (the audit of 24 December: 0.36.4 had such people in).
    // Not an admit that itself rests on the join (someone left and tried the same link again): the two were a ring.
    // Waited for apart (below): two such joins, each with an admit that rests on the other, are a ring too.
    if (r.op?.t === 'join') {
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
    for (const k of new Set(on)) {
      if (k === n.key || !nodes.has(k)) continue;
      n.needs++;
      next.set(k, [...(next.get(k) ?? []), n]);
    }
  }
  // What whoever a removal takes out made beside it: after the removal (1039, finding 2). Waited for apart, as a join
  // for its admit: two removals of each other's makers are a ring.
  const removals = new Set<string>();
  // Its maker, as it says; one that names none (0918), by the one identity that ever stated its key.
  const only = (key: string | undefined) => {
    const by = stated.get(key ?? '');
    return by?.size === 1 ? [...by][0] : undefined;
  };
  const makerOf = (r: MemberRecord) => r.person ?? only(r.signer);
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
    const op = r.op;
    const by = op ? makerOf(r) : undefined;
    const person = (op?.t === 'revoke' || (op?.t === 'grant' && op.role === 'member' && op.group === 'workspace')) && op.who !== by ? op.who : undefined;
    const key = op?.t === 'drop' && op.key !== r.signer ? op.key : undefined;
    if (!person && !key) continue;
    let past: Set<string> | undefined;
    let after: Set<string> | undefined;
    for (const o of nodes.values()) {
      if (o === n || !(key ? o.r.signer === key : makerOf(o.r) === person)) continue;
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
    const list = carry([...order, ...so.map((k) => held.get(k)!)], so.map((k) => k.slice(2)));
    const policy = policyByLog(list, workspace, pin);
    const who = whoOf(list, identitiesOf(list), true);
    return (key) => {
      const r = nodes.get(key)!.r;
      if (!r.op || !r.signer) return false;
      const by = personOfKey(who, r.signer);
      return !by || policy.refuses(policyEntry(r).op, by, r.signer) !== null;
    };
  };
  const ready = new TinyQueue<Node>([], (a, b) => a.rank - b.rank || least(a.key, b.key));
  for (const n of nodes.values()) if (!n.needs) ready.push(n);
  // No ring is meant: an operation rests on operations. A join waits for its admit too, unless that rests on it, and
  // only while something else is free to go.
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
  tail.push(...left.map((id) => `p:${id}`));
  const first = tail.findIndex((k) => waits.has(k));
  // What is not placed is judged all the same (one whose maker states no key for it is no one's, and refused).
  if (!lacks) {
    for (const key of tail) {
      const r = held.get(key)!;
      order.push(r);
      pass(r);
    }
  }
  // The keys signed out or left behind, as the records held say, that the chain has no note of yet: noted after all
  // that is held, so what was made beside the sign-out counts.
  const notes: string[] = [];
  if (!lacks && first < 0) {
    const w = whoOf(mine, identitiesOf(mine), true);
    notes.push(...[...w.cut.keys()].filter((k) => !w.personOf.has(k) && !noted.has(k)).sort().map((k) => `o:${k}`));
  }
  return { order: carry(order, tail.map((k) => k.slice(2))), tail: [...tail, ...notes], settles: lacks ? 0 : first < 0 ? tail.length : first, waitsFor: first < 0 ? null : waits.get(tail[first]!)!, lacks };
}

/**
 * The policy as the log makes it, read once from the top (`order`: logOrder's): each operation judged by the policy
 * all before it makes. Its maker is the person it names, where their identity ever stated its signing key (placed),
 * or where the key is theirs still, or was, as the records held say (not placed). One placed after the note of its
 * key is passed over; so is one not placed whose key the chain notes already. A handover is its giver's identity's
 * key's, one that identity ever had (placed) or has now (not placed). Nothing after an entry is asked about it: the
 * same log read again, with more after it, judges what is placed the same.
 */
export function policyByLog(order: readonly MemberRecord[], workspace: string, pin: string | null): Policy {
  if (!pin) return evaluateInOrder([], { workspace, pin, personOf: () => null });
  const mine = order.filter((r) => r.workspace === workspace);
  const { passed, unplaced, noted } = order as Carried;
  const byId = new Map<string, MemberRecord>();
  const entries = [];
  for (const r of parentsFirst(mine, workspace)) {
    if (r.kind !== 'policy' || byId.has(r.subject)) continue;
    byId.set(r.subject, r);
    entries.push(policyEntry(r));
  }
  const ids = identitiesOf(mine);
  const w = whoOf(mine, ids, true);
  const stated = statedEver(mine);
  const keysOf = (person: string) => [...(ids.get(person)?.events ?? []), ...(ids.get(person)?.contested ?? [])];
  const placed = (e: { id: string }) => byId.has(e.id) && !unplaced?.has(e.id);
  // Who is who by one identity's word on a key alone, where several state it (only whoever holds it can make that so).
  const views = new Map<string, Who>();
  const view = (key: string, person: string): Who => {
    if ((stated.get(key)?.size ?? 0) < 2) return w;
    const k = `${person}\0${key}`;
    let v = views.get(k);
    if (!v) views.set(k, (v = whoOf(mine.filter((r) => ((r.kind === 'vouch' || r.kind === 'revoke-key') && r.subject === key ? r.person === person : true)), ids, true)));
    return v;
  };
  const ctx: PolicyContext = {
    workspace,
    pin,
    personOf: (key, e) => {
      const r = byId.get(e.id);
      // Its maker: the person it names (0918). Placed, where their identity ever stated its key; not placed (or asked
      // of the policy as it stands: Policy.refuses), where the key is theirs still, or was.
      const by = stated.get(key);
      if (r?.signer === key) {
        // TRANSITION(1052, until 0.41): one made before 0918 names no one, and is read as naming the one identity
        // that ever stated its key, so that a workspace not opened since keeps who its log let in until that log is
        // begun again. From then: no one's.
        const named = r.person ?? (by?.size === 1 ? [...by][0]! : undefined);
        if (named === undefined) return null;
        return (placed(e) ? by?.has(named) : personOfKey(view(key, named), key) === named) ? named : null;
      }
      // Another key it names (who granted a link), or one asked of the policy as it stands: by the one identity that
      // ever stated it.
      return by?.size === 1 ? [...by][0]! : personOfKey(w, key);
    },
    ended: (key, e) => !!passed?.get(e.id)?.includes(key) || (!placed(e) && !!noted?.includes(key)),
    identityKey: (person, key, e) => (placed(e) ? keysOf(person).some((k) => k.key === key) : !!ids.get(person) && keyNow(ids.get(person)!, key)),
  };
  return evaluateInOrder(entries, ctx);
}

/**
 * What the log makes, said one way and hashed (1013): what a checkpoint says of the log up to its last place
 * (`order`: what it and those before it place, logOrder's), and every device works out again before following it. In
 * it: all the entries after are judged by (judging.ts, stateSaid: who owns the workspace, who is in each group and as
 * what, what each may read and change, the spaces, the servers, who and which keys are out and what of theirs still
 * counts, the links used and ended, what is published, how it is sealed, which operations a later
 * one may name), the keys that signed a server's join (who.ts, WhoFact), and the keys noted as signing nothing more
 * (1052). Not in it: whose device a key is (its person's own to say, in no log), what a device alone knows (what it
 * waits for), and which entries were refused and why. A change to what this says is a change of protocol: a device
 * reading otherwise says so, and follows the chain all the same.
 */
export function logState(order: readonly MemberRecord[], workspace: string, pin: string | null): string {
  const p = policyByLog(order, workspace, pin);
  const facts = new Map<string, WhoFact>();
  for (const f of order.filter((r) => r.workspace === workspace && r.kind === 'policy').map(whoFact)) if (f) facts.set(JSON.stringify(canonical(f)), canonical(f) as WhoFact);
  const said = `{"judging":${p.said() || 'null'},"who":${JSON.stringify([...facts.values()])},"out":${JSON.stringify((order as Carried).noted ?? [])}}`;
  // The hash is of that text, with the workspace and the genesis it is read from: nothing beside it.
  return hashing('sha256').update(JSON.stringify(['kuraa-log-state-4', workspace, pin, said])).digest('hex');
}
