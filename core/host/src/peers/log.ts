// The workspace's one log (1013): everything who is in it is worked out from, in one order, read once from the top.
// Its entries: the policy's operations, each person's changes of their identity (key events), their claims on the keys
// their devices sign with (statements), and their revocations of those keys. The owner's checkpoints fix the order
// (checkpoints.ts: what they place, in the order they place it); what no checkpoint places yet comes after, in an
// order every device works out alike (the tail). Each operation is judged by who was who and what the policy was just
// before it (policyByLog), and by nothing after: what an identity does later, a key revoked later, a statement made
// later, change nothing of what came before them in the log.
//
// What this takes the place of (who.ts, policyInOrder; policyOrder.ts, arrange): who is who worked out once from all
// the records, with where each key's word ended estimated from them.
import { hashing } from '../base/crypto.js';
import { claimKey, claimOf, policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import TinyQueue from 'tinyqueue';
import { canonical, evaluateFrom, evaluateInOrder, judgingAt, linearOrder, type PolicyContext } from './judging.js';
import { eventHash, keyNow, type IdentityState } from './kel.js';
import { factRecords, identitiesOf, ownWrapped, parentsFirst, personOfKey, revocationsCounting, whoFact, whoOf, type Who, type WhoFact } from './who.js';
import type { Policy } from './policy.js';

/** The kinds the log holds, each with a place in it. */
export const LOG_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key']);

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
const REVOCATION = 0, OPERATION = 1, CLAIM = 2, EVENT = 3, UNSEEING = 4;
const seqOf = (r: MemberRecord) => (r.event!.t === 'icp' ? 0 : r.event!.seq);
const least = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The log: `records` of this workspace in the one order, `placed` the keys the chain of checkpoints places, in its
 * order. The tail, alike on every device holding the same records, has each entry after those it rests on: an
 * operation after those its maker had seen and after the claim on its key; a claim, a revocation or a handover after
 * the change of the identity that brought in the key that signed it; a change of an identity after the one before it; a
 * revocation after the operations its maker had seen; and a handover after every recovery of its giver's identity not
 * placed (it is for good, and whoever took the identity's key could have made it). Of those free to go: a revocation first (it takes effect where
 * its maker stood), then the operations by ID, then the claims, then the identities' changes (as late as what rests on
 * them lets them be, so that what a device did before its person recovered their identity without it stands), then a
 * revocation that says nothing of what it had seen. What a key signed that its own person's revocation of it had not
 * seen comes after that revocation, and so counts for nothing (the careful one of the two: made again, if it was
 * meant); where the revocation names an operation not held here, what the key signed waits with it. Of several
 * identities' claims on one signing key, the first in the log stands for good (0939: what is placed, then by key),
 * and the others' statements for it are not in the order.
 * `withTail` false: what is placed alone, as the chain is read (checkpoints.ts).
 */
export function logOrder(records: readonly MemberRecord[], workspace: string, placed: readonly string[], withTail = true): Log {
  const mine = records.filter((r) => r.workspace === workspace);
  const held = new Map<string, MemberRecord>();
  const claims = new Map<string, MemberRecord[]>();
  for (const r of mine) {
    if (!LOG_KINDS.has(r.kind)) continue;
    if (r.kind === 'vouch') claims.set(claimKey(r), [...(claims.get(claimKey(r)) ?? []), r]);
    else if (!held.has(recordKey(r))) held.set(recordKey(r), r);
  }
  const order: MemberRecord[] = mine.filter((r) => !LOG_KINDS.has(r.kind));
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
    const r = held.get(key);
    if (r) order.push(r);
    return !!r;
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
  // The tail: what is held and not placed, each after what it rests on.
  const settled = new Set(placed);
  const tail: string[] = [];
  const waits = new Map<string, string>();
  /** `rank`: which goes first of those free to go. */
  interface Node { key: string; r: MemberRecord; rank: number; needs: number }
  const nodes = new Map<string, Node>();
  const node = (key: string, r: MemberRecord, rank: number) => nodes.set(key, { key, r, rank, needs: 0 });
  // The identities' changes: each after the one before it; which brought in each of an identity's keys.
  const byHash = new Map<string, string>();
  const brought = new Map<string, MemberRecord>();
  for (const [key, r] of held) {
    if (r.kind !== 'key-event' || done.has(key)) continue;
    node(key, r, EVENT);
    byHash.set(eventHash(r.event!), key);
    const k = `${r.subject}\0${r.event!.key}`;
    const other = brought.get(k);
    if (!other || seqOf(r) < seqOf(other) || (seqOf(r) === seqOf(other) && key < recordKey(other))) brought.set(k, r);
  }
  const bringing = (person: string | undefined, key: string | undefined) => {
    const r = person && key ? brought.get(`${person}\0${key}`) : undefined;
    return r && recordKey(r);
  };
  // The claims: of several identities' on one signing key, the first by key.
  for (const key of [...claims.keys()].sort()) {
    if (settled.has(key) || !unclaimed(key)) continue;
    standing.add(key);
    node(key, claims.get(key)![0]!, CLAIM);
  }
  // Every claim not placed on a signing key by the identity whose it is: what the key signs comes after them all.
  const claimsOn = (signing: string | undefined): string[] => {
    const prefix = signing && claimant.has(signing) ? `c:${claimant.get(signing)}${signing}` : undefined;
    return prefix ? [...nodes.keys()].filter((k) => k.startsWith(prefix)) : [];
  };
  // The operations whose every parent is held, back to the first; the rest wait for one.
  const ops = new Map([...held.values()].filter((r) => r.kind === 'policy').map((r) => [r.subject, r]));
  const linear = linearOrder([...ops.values()].map(policyEntry)).map((e) => e.id);
  const whole = new Set(linear);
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
  for (const id of left) waits.set(`p:${id}`, lacking(id));
  for (const id of linear) if (!done.has(`p:${id}`)) node(`p:${id}`, ops.get(id)!, OPERATION);
  // The revocations; a key's own person's, of it, that say what they had seen: what the key signed that they had not
  // comes after them.
  const cutting = new Map<string, { key: string; seen: Set<string> | null; waits: boolean }[]>();
  const waiting: string[] = [];
  // Only a revocation that counts by its identity's log, passed on by a device of the key's own person (who.ts,
  // ownWrapped), keeps anything back: its proof covers the key alone, so anyone's device could wrap one naming another
  // person, or the person's own with other operations seen, and so keep all a key signs from ever being placed (the
  // audit of 22 December, 1). Worked out only where a revocation says what it had seen.
  let words: Set<MemberRecord> | undefined;
  const itsPersonsWord = (r: MemberRecord) => {
    if (!words) {
      const ids = identitiesOf(mine);
      const w = whoOf(mine, ids);
      words = new Set(revocationsCounting(mine, ids).filter((x) => ownWrapped(x, w)));
    }
    return words.has(r);
  };
  for (const [key, r] of held) {
    if (r.kind !== 'revoke-key' || done.has(key)) continue;
    const missing = r.policyHeads?.find((h) => !whole.has(h));
    if (missing === undefined) node(key, r, r.policyHeads ? REVOCATION : UNSEEING);
    else {
      waiting.push(key);
      waits.set(key, missing);
    }
    if (r.policyHeads && claimant.get(r.subject) === r.person && itsPersonsWord(r)) cutting.set(r.subject, [...(cutting.get(r.subject) ?? []), { key, seen: null, waits: missing !== undefined }]);
  }
  // What each rests on, of the tail.
  const next = new Map<string, Node[]>();
  for (const n of nodes.values()) {
    const r = n.r;
    const on: (string | undefined)[] = [];
    if (r.kind === 'key-event') on.push(r.event!.t === 'icp' ? undefined : byHash.get(r.event!.prior));
    else if (r.kind === 'vouch') {
      // After the change that brought in the identity's key that signed it: the earliest, of its statements' that make
      // the key a device (0702: one naming a box key; a vouch of before makes none, whenever it was signed).
      const by = claims.get(n.key)!.filter((x) => x.box !== undefined).map((x) => (x.personKey ? brought.get(`${x.person}\0${x.personKey}`) : undefined));
      if (by.length && by.every((x) => x)) on.push(recordKey(by.reduce((x, y) => (seqOf(y!) < seqOf(x!) ? y : x))!));
    } else if (r.kind === 'revoke-key') on.push(...(r.policyHeads ?? []).map((h) => `p:${h}`), bringing(r.person, r.personKey));
    else {
      on.push(...(r.parents ?? []).map((p) => `p:${p}`), ...claimsOn(r.signer));
      if (r.op?.t === 'owner' && r.op.personKey) {
        // A handover is its giver's identity's own act, and for good: after the change that brought in the key that
        // signed it, and after every recovery of that identity not placed, which makes it count for nothing (the
        // careful one: whoever took the identity's key could have made it).
        const giver = claimant.get(r.signer ?? '');
        on.push(bringing(giver, r.op.personKey), ...[...nodes.values()].filter((x) => x.r.kind === 'key-event' && x.r.subject === giver && x.r.event!.t === 'rot').map((x) => x.key));
      }
      if (r.op?.t === 'join') on.push(...claimsOn(r.op.granter));
    }
    for (const k of new Set(on)) {
      if (!k || k === n.key || !nodes.has(k)) continue;
      n.needs++;
      next.set(k, [...(next.get(k) ?? []), n]);
    }
  }
  const seenBy = (c: { key: string; seen: Set<string> | null }) => {
    if (c.seen) return c.seen;
    const seen = new Set<string>();
    for (const todo = [...(held.get(c.key)!.policyHeads ?? [])]; todo.length;) {
      const id = todo.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      todo.push(...(ops.get(id)?.parents ?? []));
    }
    return (c.seen = seen);
  };
  const out = new Set<string>();
  /** The revocations an operation is kept back for: of its key, not in the order yet, that had not seen it. */
  const keptFor = (n: Node) => (n.r.kind === 'policy' ? (cutting.get(n.r.signer ?? '') ?? []).filter((c) => !out.has(c.key) && !seenBy(c).has(n.r.subject)) : []);
  const ready = new TinyQueue<Node>([], (a, b) => a.rank - b.rank || least(a.key, b.key));
  let kept: Node[] = [];
  const free = (n: Node) => (keptFor(n).length ? kept.push(n) : ready.push(n));
  for (const n of nodes.values()) if (!n.needs) free(n);
  for (;;) {
    let n = ready.pop();
    if (!n) {
      // Two keys' revocations each naming what the other's key did: the least of those kept back goes on.
      const loose = kept.filter((k) => !keptFor(k).some((c) => c.waits)).sort((x, y) => least(x.key, y.key));
      if (!(n = loose[0])) break;
      kept = kept.filter((k) => k !== n);
    }
    out.add(n.key);
    tail.push(n.key);
    for (const c of next.get(n.key) ?? []) if (--c.needs === 0) free(c);
    if (n.r.kind === 'revoke-key') {
      const again = kept;
      kept = [];
      for (const k of again) free(k);
    }
  }
  // What waits: a revocation that names an operation not held, and all its key did that it is not known to have seen.
  for (const n of kept) waits.set(n.key, waits.get(keptFor(n).find((c) => c.waits)!.key)!);
  const stuck = [...nodes.keys()].filter((k) => !out.has(k));
  for (const k of stuck) if (!waits.has(k)) waits.set(k, [...waits.values()][0] ?? k);
  const stuckOps = linear.map((id) => `p:${id}`).filter((k) => nodes.has(k) && !out.has(k));
  tail.push(...stuckOps, ...left.map((id) => `p:${id}`), ...[...stuck.filter((k) => !k.startsWith('p:')), ...waiting].sort());
  const first = tail.findIndex((k) => waits.has(k));
  if (!lacks && withTail) for (const key of tail) put(key);
  return { order, tail, settles: lacks ? 0 : first < 0 ? tail.length : first, waitsFor: first < 0 ? null : waits.get(tail[first]!)!, lacks };
}

/**
 * A state said in full that the log is read from (1013; a checkpoint's: checkpoints.ts), and the entries it stands for,
 * by key (logKey): those the chain had placed by then. Nothing of them is read again, nor needed.
 */
export interface SaidState {
  state: string;
  covered: ReadonlySet<string>;
}

/** A state in full, as its text holds it: the judging's (judging.ts, stateSaid), and what its entries said of who is who (who.ts). */
interface Full { judging: string; who: WhoFact[] }
/** Null: not a state in full (a text taken at another's word that is none): the log is then read from the top. */
function readFull(state: string): Full | null {
  try {
    const v = JSON.parse(state) as { judging?: unknown; who?: unknown } | null;
    if (!v || typeof v.judging !== 'object' || !v.judging || !Array.isArray(v.who)) return null;
    return { judging: JSON.stringify(v.judging), who: v.who as WhoFact[] };
  } catch {
    return null;
  }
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
export function policyByLog(order: readonly MemberRecord[], workspace: string, pin: string | null, from?: SaidState): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  interface Then { w: Who; ids: Map<string, IdentityState> }
  // From a state said in full: who is who begins from what it says of the entries it stands for, which are passed by.
  const base = from ? readFull(from.state) : null;
  const stood = base ? factRecords(base.who, workspace) : null;
  const before: MemberRecord[] = stood ? [...stood.records] : [];
  const at = new Map<string, () => Then>();
  // Who was who after the first `n` entries: worked out only where an operation asks, once for all between two changes.
  const thenAt = (n: number) => {
    let made: Then | undefined;
    return () => {
      if (made) return made;
      const list = before.slice(0, n);
      const ids = identitiesOf(list);
      return (made = { w: whoOf(list, ids, true, stood?.servers), ids });
    };
  };
  let now: (() => Then) | null = null;
  const entries = [];
  const after = order.filter((x) => x.workspace === workspace && !(base && from!.covered.has(logKey(x))));
  for (const r of parentsFirst(after, workspace, base ? judgingAt(pin, base.judging, none).s.known : [])) {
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
  const then = (e: { id: string }) => at.get(e.id)!();
  const cut = (key: string, e: { id: string }) => {
    const { w } = then(e);
    return w.personOf.has(key) ? undefined : w.cut.get(key);
  };
  const ctx: PolicyContext = {
    workspace,
    pin,
    personOf: (key, e) => {
      if (!e) return null;
      // The person it names (0918), where the key is theirs by the entries before it. Not the number of the statement
      // it names: a statement is an entry before it, or the key is not theirs yet; and a later statement of the same
      // claim, which replaces the one held, must change nothing placed (the review of 22 December).
      const p = personOfKey(then(e).w, key);
      return e.person === undefined || p === e.person ? p : null;
    },
    whose: (key, e) => personOfKey(then(e).w, key),
    cutKey: (key, e) => {
      const c = e && cut(key, e);
      return c ? { ...c, ops: [] } : undefined;
    },
    ended: (key, e) => !!cut(key, e),
    identityKey: (person, key, _n, e) => {
      const state = e && then(e).ids.get(person);
      return !!state && keyNow(state, key);
    },
  };
  // Taken up from a state said in full (a checkpoint's), where one is given: what it covers is not judged again.
  return base ? evaluateFrom(entries, ctx, base.judging) : evaluateInOrder(entries, ctx);
}

/**
 * What the log makes, said one way and hashed (1013): what a checkpoint says of the log up to its last place
 * (`order`: what it and those before it place, logOrder's), and every device works out again before following it. In
 * it: all the entries after are judged by (judging.ts, stateSaid: who owns the workspace, who is in each group and as
 * what, what each may read and change, the spaces, the servers, who and which keys are out and what of theirs still
 * counts, the links used and ended, what is published, how it is sealed, each maker's share), and whose each signing
 * key is, or was. Not in it: names and box keys (a later statement of the same claim changes them, and nothing of who
 * is in), what a device alone knows (what it waits for), and which entries were refused and why. The same whether read
 * from the genesis or taken up from a state said in full on the way (`from`). A change to what this says is a change
 * of protocol: a device reading otherwise follows no checkpoint.
 */
export const logState = (order: readonly MemberRecord[], workspace: string, pin: string | null, from?: SaidState): string => logStateOf(order, workspace, pin, from).state;

/** logState, with what it is the hash of on the judging's side: the state in full (`said`), which a checkpoint may carry. */
export function logStateOf(order: readonly MemberRecord[], workspace: string, pin: string | null, from?: SaidState): { state: string; said: string } {
  const p = policyByLog(order, workspace, pin, from);
  const base = from ? readFull(from.state) : null;
  const after = order.filter((r) => r.workspace === workspace && !(base && from!.covered.has(logKey(r))));
  // What the entries say of who is who, each once, in the log's order: with the judging's state, all the next entry
  // is judged by, and all a device beginning here needs of what came before.
  const facts = new Map<string, WhoFact>();
  for (const f of [...(base?.who ?? []), ...after.map(whoFact)]) if (f) facts.set(JSON.stringify(canonical(f)), canonical(f) as WhoFact);
  const who = [...facts.values()];
  // One text: the judging's own (said one way already; null where the log holds no policy yet), then the facts.
  const said = `{"judging":${p.said() || 'null'},"who":${JSON.stringify(who)}}`;
  const stood = factRecords(who, workspace);
  const w = whoOf(stood.records, identitiesOf(stood.records), true, stood.servers);
  const pairs = <V>(m: Map<string, V>, of: (v: V) => unknown) => [...m].sort(([a], [b]) => least(a, b)).map(([k, v]) => [k, of(v)]);
  return { said, state: hashing('sha256').update(JSON.stringify(['kuraa-log-state-3', workspace, pin, said, pairs(w.personOf, (x) => x.key), pairs(w.cut, (c) => c.person)])).digest('hex') };
}
