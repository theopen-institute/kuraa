// The policy as its rules read plainly, slow: a reference for policyInOrder's one pass (who.ts) to be checked against.
//
// policyInOrder works out, once, where each key's word ends in the order, and judges every operation in one pass (0918).
// That is a second writing of the rule whoOf states for the records as a whole, and 0.34.0 shipped with the two
// disagreeing: a key stated by a later key of its identity ended at the identity's first event, so a key revoked since
// lost all it had signed. Here the rule is asked again for each operation, from scratch: a key's word has ended at an
// operation where a revocation of it by its person that counts comes before it in the order, or where, by its
// identity's changes before it in the order (statements counting wherever they fall, 0918), whoOf says the key is cut.
// Whether a revocation counts is its identity's whole log's to say, not the part of it the order has come to: an
// inception placed after a revocation by its key does not undo the revocation. Everything else is as policyInOrder has
// it, so a difference is a difference in where a key's word ends. Quadratic: for tests alone.
import { evaluateInOrder, type PolicyContext } from '../src/peers/judging.js';
import type { Policy } from '../src/peers/policy.js';
import type { PolicyEntry } from '../src/peers/policyOps.js';
import { policyEntry, type MemberRecord } from '../src/peers/records.js';
import { identitiesOf, parentsFirst, personOfKey, revocationsCounting, statementsOn, whoOf, type Who } from '../src/peers/who.js';

/** What happens at a place in the order: an identity's change, or a key's revocation. */
const POSITIONAL = new Set(['key-event', 'revoke-key']);

export function policyPlain(order: readonly MemberRecord[], workspace: string, pin: string | null): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  const list = order.filter((r) => r.workspace === workspace);
  const ids = identitiesOf(list);
  const w = whoOf(list, ids);
  // The statement an operation names (0918), as policyInOrder reads it: not what is checked here.
  const statements = statementsOn(list, ids).numbers;
  // Who is who as the order has come to each operation, by its identities' changes: every record that is no place's,
  // and the key events before it. And the revocations that count before it, each person's of a key.
  const timeless = list.filter((r) => !POSITIONAL.has(r.kind));
  const counting = new Set(revocationsCounting(list, ids));
  const before = new Map<string, { who: Who; revoked: Set<string> }>();
  const events: MemberRecord[] = [];
  const revoked = new Set<string>();
  const entries: PolicyEntry[] = [];
  for (const r of parentsFirst(list, workspace)) {
    if (r.kind === 'policy') {
      const e = policyEntry(r);
      if (before.has(e.id)) continue;
      const upTo = [...timeless, ...events];
      before.set(e.id, { who: whoOf(upTo, identitiesOf(upTo)), revoked: new Set(revoked) });
      entries.push(e);
    } else if (r.kind === 'key-event') events.push(r);
    else if (r.kind === 'revoke-key' && counting.has(r)) revoked.add(`${r.person}\0${r.subject}`);
  }
  return evaluateInOrder(entries, {
    workspace,
    pin,
    personOf: (key, e) => {
      if (e?.person === undefined) return personOfKey(w, key);
      return (statements.get(`${e.person}\0${key}`) ?? 0) >= e.n! && personOfKey(w, key) === e.person ? e.person : null;
    },
    ended: (key, e) => {
      const c = w.personOf.has(key) ? undefined : w.cut.get(key);
      const then = before.get(e.id);
      return !!c && !!then && (then.revoked.has(`${c.person}\0${key}`) || (!then.who.personOf.has(key) && then.who.cut.has(key)));
    },
    cutKey: (key, e) => {
      const c = w.personOf.has(key) ? undefined : w.cut.get(key);
      if (!c) return undefined;
      const then = e ? before.get(e.id) : undefined;
      // Revoked by its person before it, or cut already by its identity's changes as the order had come to it: nothing
      // it signs from there on counts.
      if (then && (then.revoked.has(`${c.person}\0${key}`) || (!then.who.personOf.has(key) && then.who.cut.has(key)))) return { ...c, ops: [] };
      return c.ops ? c : undefined;
    },
  });
}
