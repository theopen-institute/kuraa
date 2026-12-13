// Who is who, worked out from a workspace's records (0035, 0066, 0072, 0099, 0112, 0174): each identity's log, the
// key each device signs with and the person each key is, the devices in and out under a policy, and the records about
// one device. Pure: the same records give every device the same answer. Identity keeps what it worked out for the
// records it last asked about (its memos).
import { hashing } from '../crypto.js';
import { policyEntry, type MemberRecord, type RecordKind } from './records.js';
import { DEVICE_RULES, type Policy } from './policy.js';
import type { PolicyEntry } from './policyOps.js';
import { evaluateInOrder, type PolicyContext } from './judging.js';
import { eventHash, identityId, resolve, resolveAll, revocationCounts, vouchCounts, type IdentityState, type KeyEvent, type Settle } from './kel.js';
import { add, latestBy, latestEach } from './recordIndex.js';

/** A short key for a list of records, for a memo (0099: the signatures joined, kept for each, ran to megabytes). */
export function recordsKey(list: MemberRecord[]): string {
  const h = hashing('sha256');
  for (const r of list) h.update(r.sig);
  return `${list.length}:${h.digest('hex')}`;
}

/** The ID of the identity whose log this is (its inception's hash). */
export const person0 = (events: KeyEvent[]) => resolve(events)!.id;

/** Who is who, as the records say (whoOf). */
export interface Who {
  signsWith: Map<string, string>;
  /** Each device's name, as it said with the key it signs with. */
  names: Map<string, string>;
  personOf: Map<string, { key: string; name: string }>;
  /** Keys once a person's that no longer are (revoked, or left behind when their identity was recovered): whose, for their past word (0072). */
  formerly: Map<string, { key: string; name: string }>;
  /** Keys revoked or left behind, and the policy operations their revokers had (null: none said, a revocation from before or none yet). */
  cut: Map<string, string[] | null>;
  /** Keys held by a server (0174): the policy operations each of its own marks had ([[]] where only a vouch marks it). */
  held: Map<string, string[][]>;
  /**
   * What a person's key is among their devices, where their identity said so in a vouch for it (a browser's present
   * key: no device signing with it says its name), and the seat it signs in through (its key; null: none said).
   */
  keyNames: Map<string, { name: string; seat: string | null }>;
}

/**
 * Two changes at one place of a person's log, settled by their devices as witnesses (0454; 0453, H2): the one witnessed
 * by more of the signing keys that were theirs before it, a key of the log up to there having vouched for each and
 * none of those keys having revoked it, every one of the changes keeping it, and no server holding it (0473). A key
 * that witnessed both counts for neither; even, or none: a dispute. A thief with the recovery key alone, or one device,
 * cannot outweigh the person's other devices; nor one with a key moved from, whose keys the person's move does not keep,
 * and whose move the person's recovery after their own outweighs (kel.ts, rotatedBelow).
 */
export function witnessSettle(list: MemberRecord[]): Settle {
  const witnesses = new Map<string, string[]>();
  for (const r of list) if (r.kind === 'witness') add(witnesses, r.subject, r.signer!);
  if (!witnesses.size) return () => null;
  const vouches = list.filter((r) => r.kind === 'vouch');
  const revocations = list.filter((r) => r.kind === 'revoke-key');
  // Keys a server holds (0174: a vouch marked so, or the key's own word) change no one, so settle nothing (0473, M1).
  const held = new Set([...vouches.filter((v) => v.held).map((v) => v.subject), ...list.filter((r) => r.kind === 'held').map((r) => r.subject)]);
  return (candidates, chain) => {
    const icp = chain[0]!;
    if (icp.t !== 'icp') return null;
    const id = identityId(icp);
    const keys = new Set(chain.map((e) => e.key));
    const theirs = (k: string) => !held.has(k)
      && vouches.some((v) => v.person === id && v.subject === k && keys.has(v.personKey!))
      && !revocations.some((x) => x.person === id && x.subject === k && keys.has(x.personKey!));
    // Each witness only for a change that keeps its key (0473): the change says the key is still the person's. Between
    // moves, a key every one of them keeps (H1): a key moved from, which a thief may hold too, vouches for keys of their
    // own as if before the place, and those are in the thief's move's `keep`, never in the person's. Between
    // rotations, the one it witnessed: a rotation's key is new, so it vouched for nothing before the place.
    const moves = candidates[0]!.t === 'mov';
    const kept = (c: (typeof candidates)[number], k: string) => (moves ? candidates.every((x) => x.keep.includes(k)) : c.keep.includes(k));
    const each = candidates.map((c) => new Set((witnesses.get(eventHash(c)) ?? []).filter((k) => theirs(k) && kept(c, k))));
    const both = new Set([...each.flatMap((s) => [...s])].filter((k) => each.filter((s) => s.has(k)).length > 1));
    const counts = each.map((s) => [...s].filter((k) => !both.has(k)).length);
    const most = Math.max(...counts);
    return most > 0 && counts.filter((n) => n === most).length === 1 ? candidates[counts.indexOf(most)]! : null;
  };
}

/** Each identity's log, as the events on record show it (kel.ts), by ID. */
export function identitiesOf(list: MemberRecord[]): Map<string, IdentityState> {
  const events = list.filter((r) => r.kind === 'key-event').map((r) => r.event!);
  // Every log at once, each event hashed once (kel.ts, resolveAll); in the order the records name them. Two changes at
  // one place settled by the person's devices as witnesses (0453, H2).
  const all = resolveAll(events, witnessSettle(list));
  const out = new Map<string, IdentityState>();
  for (const id of new Set(list.filter((r) => r.kind === 'key-event').map((r) => r.subject))) {
    const state = all.get(id);
    if (state) out.set(id, state);
  }
  return out;
}

/**
 * The revocations among the records that count (kel.ts, revocationCounts): each by a key of its person's identity, and
 * by an earlier one only for a key vouched for by it or a key before it (0453, H1); or by the key itself (0454: a
 * browser signed out revokes its present key, by that key), which gives no one anything.
 */
export function revocationsCounting(list: MemberRecord[], ids: Map<string, IdentityState>): MemberRecord[] {
  const vouchedBy = new Map<string, string[]>();
  for (const r of list) if (r.kind === 'vouch') add(vouchedBy, `${r.person}\0${r.subject}`, r.personKey!);
  return list.filter((r) => {
    if (r.kind !== 'revoke-key') return false;
    if (r.personKey === r.subject) return true;
    const state = ids.get(r.person!);
    return !!state && revocationCounts(state, r.personKey!, r.subject, vouchedBy.get(`${r.person}\0${r.subject}`) ?? []);
  });
}

/**
 * Who is who, from the records (0035, 0066): the signing key each device signs
 * with, and the person whose each signing key is: the one identity that
 * vouched for it (with a key that counts for it, by its log), with the key's
 * own signature too. A key more than one identity vouched for (only whoever
 * holds it could make that so) is no one's, as is one its person revoked; a
 * key that signed a server's join, no person's at all (0112).
 *
 * `devices` (from rules 17 on, the break: 0702): a key is a person's only by their statement for it as a device (a
 * vouch naming its box key), and none is held. A key vouched for before, and for nothing since, was theirs
 * (`formerly`): its past word counts as theirs, and nothing it signs from then on changes the workspace (its cut).
 */
export function whoOf(list: MemberRecord[], ids: Map<string, IdentityState>, devices = false): Who {
  const signsWith = new Map<string, string>();
  const names = new Map<string, string>();
  // Each device's latest, in one pass (anyone may send a device's: not every record looked at again for each).
  for (const [by, latest] of latestEach('signs', list)) {
    signsWith.set(by, latest.subject);
    if (latest.name) names.set(by, latest.name);
  }
  const counts = (r: MemberRecord, test: typeof vouchCounts) => {
    const state = ids.get(r.person!);
    return !!state && test(state, r.personKey!, r.subject);
  };
  const revocations = revocationsCounting(list, ids);
  const revoked = new Set(revocations.map((r) => `${r.person}\0${r.subject}`));
  // Vouched for by a key that was ever the identity's: the person's once, if not now.
  const ever = (r: MemberRecord) => {
    const state = ids.get(r.person!);
    return !!state && !state.disputed && state.events.some((e) => e.key === r.personKey);
  };
  const vouches = new Map<string, MemberRecord[]>();
  const once = new Map<string, MemberRecord[]>();
  // A key that signed a server's join is a server's, never a person's (0112): a vouch for it, which only whoever holds
  // it could make, would make its join and every admit it made count for nothing, and so take out everyone it let in.
  const serverKeys = new Set(list.filter((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.role === 'server').map((r) => r.signer));
  for (const r of list) {
    if (r.kind !== 'vouch' || serverKeys.has(r.subject)) continue;
    if ((!devices || (r.box !== undefined && !r.held)) && counts(r, vouchCounts)) add(vouches, r.subject, r);
    if (ever(r)) add(once, r.subject, r);
  }
  // Their latest name: said with the identity's latest key, then the latest said.
  const latestOf = (vs: MemberRecord[]) => {
    const place = (v: MemberRecord) => ids.get(v.person!)!.events.findIndex((e) => e.key === v.personKey);
    return vs.reduce((a, b) => (place(b) > place(a) || (place(b) === place(a) && (b.at > a.at || (b.at === a.at && b.sig > a.sig))) ? b : a));
  };
  // A person's name is the latest their identity said for any of their keys (0292): renamed on one computer, every
  // key of theirs goes by it, not each by the name it was last vouched for with.
  const said = new Map<string, MemberRecord[]>();
  for (const vs of vouches.values()) if (new Set(vs.map((v) => v.person)).size === 1) for (const v of vs) add(said, v.person!, v);
  const nameOf = (v: MemberRecord) => {
    const all = said.get(v.person!);
    return (all ? latestOf(all) : v).name ?? '';
  };
  const personOf = new Map<string, { key: string; name: string }>();
  const keyNames = new Map<string, { name: string; seat: string | null }>();
  for (const [key, vs] of vouches) {
    if (new Set(vs.map((v) => v.person)).size !== 1) continue;
    const v = latestOf(vs);
    if (revoked.has(`${v.person}\0${key}`)) continue;
    personOf.set(key, { key: v.person!, name: nameOf(v) });
    // What it is, as the latest of those saying so says (0550).
    const named = vs.filter((x) => x.keyName);
    if (named.length) {
      const n = latestOf(named);
      keyNames.set(key, { name: n.keyName!, seat: n.seat ?? null });
    }
  }
  const formerly = new Map<string, { key: string; name: string }>();
  const cut = new Map<string, string[] | null>();
  for (const [key, vs] of once) {
    if (personOf.has(key) || new Set(vs.map((v) => v.person)).size !== 1) continue;
    const v = latestOf(vs);
    formerly.set(key, { key: v.person!, name: nameOf(v) });
    // What its revokers had seen of the policy, together; none said: null.
    let heads: string[] | null = null;
    for (const r of revocations) if (r.subject === key && r.person === v.person && r.policyHeads) heads = [...new Set([...(heads ?? []), ...r.policyHeads])].sort();
    cut.set(key, heads);
  }
  // Held by a server (0174): marked in a vouch (which the key signed too) or in its own word, whoever's identity
  // signed: only whoever holds the key could make either, and a mark is only ever more restrictive.
  // None from rules 17 on (0702): a key held by a server was never vouched for as a device.
  const held = new Map<string, string[][]>();
  for (const r of devices ? [] : list) if (r.kind === 'held') add(held, r.subject, r.policyHeads ?? []);
  for (const r of devices ? [] : list) if (r.kind === 'vouch' && r.held && !held.has(r.subject)) held.set(r.subject, [[]]);
  return { signsWith, names, personOf, formerly, cut, held, keyNames };
}

/** Which devices are in, and which out (devicesFrom). */
export interface DevicesInOut {
  in: Map<string, { person: string; name: string }>;
  out: Set<string>;
  /**
   * Of those out, the devices out only because the key they last said they sign with was revoked by its own person
   * (0433), or left behind when their identity was recovered: not dropped here, not removed before, their person
   * still in. Such a device may come back as itself once it says it signs with a new key its person vouched for
   * (Identity.proven), so the others do not turn it away before it can show one.
   */
  back: Set<string>;
}

/** Which devices are in, and which out, by who is who (`w`) and the policy (Identity.devices); `removedBefore`: out (0072). */
export function devicesFrom(w: Who, policy: Policy, removedBefore: Set<string>): DevicesInOut {
  const inside = new Map<string, { person: string; name: string }>();
  const out = new Set(removedBefore);
  const back = new Set<string>();
  for (const [device, key] of w.signsWith) {
    if (out.has(device)) continue;
    if (w.cut.has(key) || policy.dropped.has(key)) {
      out.add(device);
      // Its person's own doing, and its person still in (or no policy yet): it may come back (0433).
      const was = w.formerly.get(key);
      if (!policy.dropped.has(key) && was && (!policy.founded || policy.role(was.key))) back.add(device);
      continue;
    }
    const p = w.personOf.get(key);
    if (!p) {
      // A server (0099): in as itself, its key where a person's device has its person; out once taken out.
      if (policy.isServer(key)) inside.set(device, { person: key, name: w.names.get(device) ?? '' });
      else if (policy.cutoffs.has(key)) out.add(device);
      continue;
    }
    if (!policy.founded || policy.role(p.key)) inside.set(device, { person: p.key, name: w.names.get(device) ?? '' });
    else if (policy.cutoffs.has(p.key)) out.add(device);
  }
  return { in: inside, out, back };
}

/**
 * The records about one device (0072): the key it signs with, that key
 * vouched for, its person's key events, and the policy
 * operations that key signed. What a device not known to be in shows, and all
 * that is taken of it.
 */
export function recordsAbout(device: string, list: MemberRecord[]): MemberRecord[] {
  const signs = latestBy('signs', device, list);
  if (!signs) return [];
  const key = signs.subject;
  const vouches = list.filter((r) => r.kind === 'vouch' && r.subject === key);
  const persons = new Set(vouches.map((r) => r.person));
  const events = list.filter((r) => r.kind === 'key-event' && persons.has(r.subject));
  const ops = list.filter((r) => r.kind === 'policy' && r.signer === key);
  const held = list.filter((r) => r.kind === 'held' && r.subject === key);
  return [signs, ...vouches, ...events, ...ops, ...held];
}

/** The records who is who is worked out from, for the policy (with a server's join: its key no person's, 0112). */
const WHO_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'revoke-key', 'held', 'witness']);

/** Who is who for the policy, as `list` (the records before an operation in the order) says; `devices`: from rules 17 on (whoOf). */
function contextOf(list: MemberRecord[], workspace: string, pin: string, devices: boolean): PolicyContext {
  const w = whoOf(list, identitiesOf(list), devices);
  return {
    workspace,
    pin,
    personOf: (key) => (w.personOf.get(key) ?? w.formerly.get(key))?.key ?? null,
    // A key revoked or left behind before it: nothing it signs from here on counts, as a dropped key's (0504). What it
    // signed before counts, its revoker's view of the policy no longer asked: the order says what came before.
    cutKey: (key) => (w.personOf.has(key) || !w.cut.has(key) ? undefined : []),
    // A key marked held by a server before it: from here on it changes nothing about the workspace (0174), the same.
    heldKey: (key) => (w.held.has(key) ? [[]] : undefined),
  };
}

/**
 * The order with each of the workspace's operations after the operations it names as its parents (0504). The base
 * orders what devices append as they append it, and an operation can reach it before one it was made after (made
 * while the base was still opening, its parent appended later; taken from a device before its parent was). Such an
 * operation waits until right after the last of its parents, and those waiting on it after it: the same on every
 * device, as it follows from the order alone, and nothing before it is judged otherwise. One whose parents never come
 * stays last, where judging leaves it out (evaluateInOrder). Every other record keeps its place.
 */
export function parentsFirst(order: readonly MemberRecord[], workspace: string): MemberRecord[] {
  const ours = (r: MemberRecord) => r.kind === 'policy' && r.workspace === workspace;
  const out: MemberRecord[] = [];
  const placed = new Set<string>();
  /** Operations waiting, by the parent they wait on. */
  const waiting = new Map<string, MemberRecord[]>();
  const left = new Set<MemberRecord>();
  for (const first of order) {
    const todo = [first];
    while (todo.length) {
      const r = todo.pop()!;
      if (ours(r)) {
        const e = policyEntry(r);
        const missing = e.parents.find((p) => !placed.has(p));
        if (missing !== undefined) {
          const list = waiting.get(missing);
          if (list) list.push(r);
          else waiting.set(missing, [r]);
          left.add(r);
          continue;
        }
        left.delete(r);
        out.push(r);
        if (!placed.has(e.id)) {
          placed.add(e.id);
          // Those it frees, in the order they came (popped last first).
          const freed = waiting.get(e.id);
          waiting.delete(e.id);
          if (freed) todo.push(...freed.reverse());
        }
      } else out.push(r);
    }
  }
  return left.size ? [...out, ...order.filter((r) => left.has(r))] : out;
}

/**
 * The policy from records in one order (0504: the workspace's base): each operation judged by everything before it,
 * and with who is who as the records before it say, not as all of them do; so a key revoked, or marked held, cuts
 * only what comes after it, and nothing later changes how one before it was judged. Who is who is worked out again
 * only where a record bearing on it came in between.
 */
export function policyInOrder(order: MemberRecord[], workspace: string, pin: string | null): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  const entries: PolicyEntry[] = [];
  /** Who is who at a place in the order, as the records before it say: worked out only as judging asks, by the rules then. */
  type At = (devices: boolean) => PolicyContext;
  const at = new Map<string, At>();
  const before: MemberRecord[] = [];
  let now: At | null = null;
  const contextAt = (n: number): At => {
    const made: [PolicyContext?, PolicyContext?] = [];
    return (devices) => (made[devices ? 1 : 0] ??= contextOf(before.slice(0, n), workspace, pin, devices));
  };
  for (const r of parentsFirst(order, workspace)) {
    if (r.kind === 'policy' && r.workspace === workspace) {
      now ??= contextAt(before.length);
      const e = policyEntry(r);
      if (!at.has(e.id)) {
        at.set(e.id, now);
        entries.push(e);
      }
      if (r.op?.t === 'join' && r.op.role === 'server') now = null;
    } else if (WHO_KINDS.has(r.kind)) now = null;
    before.push(r);
  }
  // From rules 17 on (0702, the break), as judged up to each: a key counts only by a statement for it as a device.
  return evaluateInOrder(entries, none, (e, rules) => at.get(e.id)!(rules >= DEVICE_RULES));
}
