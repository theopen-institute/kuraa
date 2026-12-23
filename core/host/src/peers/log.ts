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
import { claimKey, claimOf, policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import { evaluateInOrder, linearOrder, type PolicyContext } from './judging.js';
import { eventHash, keyNow, type IdentityState } from './kel.js';
import { identitiesOf, parentsFirst, personOfKey, statementsOn, whoOf, type Who } from './who.js';
import type { Policy } from './policy.js';

/** The kinds the log holds, each with a place in it. */
export const LOG_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key']);

/** What a log entry is placed by: a statement by its claim (the identity and the key: a later statement of the same is the same claim), another by its record's key. */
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

const seqOf = (r: MemberRecord) => (r.event!.t === 'icp' ? 0 : r.event!.seq);
const least = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The log: `records` of this workspace in the one order, `placed` the keys the chain of checkpoints places, in its
 * order. The tail, alike on every device holding the same records: first the identities' changes not placed (each
 * identity's in its log's order, the identities by ID) and the claims not placed (by key), as who someone is is theirs
 * to say and needs no one's leave; then the operations, parents first then by ID (linearOrder), each revocation after
 * the last operation its maker had seen (one that says none, after them all). Of several identities' claims on one
 * signing key, the first in the log stands for good (0939), and the others' statements for it are not in the order.
 */
export function logOrder(records: readonly MemberRecord[], workspace: string, placed: readonly string[]): Log {
  const mine = records.filter((r) => r.workspace === workspace);
  const held = new Map<string, MemberRecord>();
  const claims = new Map<string, MemberRecord[]>();
  for (const r of mine) {
    if (!LOG_KINDS.has(r.kind)) continue;
    if (r.kind === 'vouch') claims.set(claimKey(r), [...(claims.get(claimKey(r)) ?? []), r]);
    else if (!held.has(recordKey(r))) held.set(recordKey(r), r);
  }
  const order: MemberRecord[] = mine.filter((r) => !LOG_KINDS.has(r.kind));
  // Whose each signing key is claimed as, by the first claim on it in the log.
  const claimed = new Map<string, string>();
  const put = (key: string): boolean => {
    const claim = claimOf(key);
    if (claim) {
      if (!claimed.has(claim.key)) claimed.set(claim.key, claim.person);
      if (claimed.get(claim.key) === claim.person) order.push(...(claims.get(key) ?? []));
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
  // The tail. Identities' changes and claims first.
  const events = [...held].filter(([k, r]) => r.kind === 'key-event' && !done.has(k)).map(([, r]) => r)
    .sort((a, b) => least(a.subject, b.subject) || seqOf(a) - seqOf(b) || least(eventHash(a.event!), eventHash(b.event!)));
  const tail = [...events.map(recordKey), ...[...claims.keys()].filter((k) => !done.has(k)).sort()];
  // Then the operations, and the revocations among them.
  const ops = [...held.values()].filter((r) => r.kind === 'policy');
  const linear = linearOrder(ops.map(policyEntry)).map((e) => e.id);
  const place = new Map(linear.map((id, i) => [id, i]));
  const left = ops.filter((r) => !place.has(r.subject)).map((r) => r.subject).sort();
  const waits = new Map<string, string>();
  for (const id of left) {
    const r = held.get(`p:${id}`)!;
    waits.set(`p:${id}`, (r.parents ?? []).find((p) => !held.has(`p:${p}`)) ?? id);
  }
  const after = new Map<number, string[]>();
  const last: string[] = [];
  const waiting: string[] = [];
  for (const [key, r] of held) {
    if (r.kind !== 'revoke-key' || done.has(key)) continue;
    if (r.policyHeads === undefined) {
      last.push(key);
      continue;
    }
    const missing = r.policyHeads.find((h) => !place.has(h));
    if (missing !== undefined) {
      waiting.push(key);
      waits.set(key, missing);
      continue;
    }
    // After the last it had seen: where that is placed already, before the tail's first operation.
    const seen = r.policyHeads.filter((h) => !done.has(`p:${h}`)).map((h) => place.get(h)!);
    const at = seen.length ? Math.max(...seen) : -1;
    after.set(at, [...(after.get(at) ?? []), key].sort());
  }
  tail.push(...(after.get(-1) ?? []));
  linear.forEach((id, i) => {
    if (!done.has(`p:${id}`)) tail.push(`p:${id}`);
    tail.push(...(after.get(i) ?? []));
  });
  tail.push(...last.sort(), ...left.map((id) => `p:${id}`), ...waiting.sort());
  const first = tail.findIndex((k) => waits.has(k));
  if (!lacks) for (const key of tail) put(key);
  return { order, tail, settles: lacks ? 0 : first < 0 ? tail.length : first, waitsFor: first < 0 ? null : waits.get(tail[first]!)!, lacks };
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
  interface Then { w: Who; ids: Map<string, IdentityState>; numbers: Map<string, number> }
  const before: MemberRecord[] = [];
  const at = new Map<string, () => Then>();
  // Who was who after the first `n` entries: worked out only where an operation asks, once for all between two changes.
  const thenAt = (n: number) => {
    let made: Then | undefined;
    return () => {
      if (made) return made;
      const list = before.slice(0, n);
      const ids = identitiesOf(list);
      return (made = { w: whoOf(list, ids), ids, numbers: statementsOn(list, ids).numbers });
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
  const then = (e: { id: string }) => at.get(e.id)!();
  const cut = (key: string, e: { id: string }) => {
    const { w } = then(e);
    return w.personOf.has(key) ? undefined : w.cut.get(key);
  };
  return evaluateInOrder(entries, {
    workspace,
    pin,
    personOf: (key, e) => {
      if (!e) return null;
      const t = then(e);
      const p = personOfKey(t.w, key);
      if (e.person === undefined) return p;
      return p === e.person && (t.numbers.get(`${e.person}\0${key}`) ?? 0) >= e.n! ? p : null;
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
  });
}
