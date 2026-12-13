// Who is who, worked out from a workspace's records (0035, 0066, 0072, 0099, 0112, 0174): each identity's log, the
// key each device signs with and the person each key is, the devices in and out under a policy, and the records about
// one device. Pure: the same records give every device the same answer. Identity keeps what it worked out for the
// records it last asked about (its memos).
import { hashing } from '../crypto.js';
import { policyEntry, type MemberRecord, type RecordKind } from './records.js';
import { DEVICE_RULES, REVOCATION_RULES, type Policy } from './policy.js';
import type { PolicyEntry } from './policyOps.js';
import { evaluateInOrder, type PolicyContext } from './judging.js';
import { resolve, resolveAll, revocationCounts, vouchCounts, type IdentityState, type KeyEvent } from './kel.js';
import type { Cut } from './cuts.js';
import { add, latestBy, latestEach, saidLater } from './recordIndex.js';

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
  /**
   * Keys once a person's that no longer are (revoked, or left behind when their identity was recovered), each its cut
   * (0712, 4.2: cuts.ts): whose it was, for its past word (0072); and the policy operations its revokers had seen, those
   * said by a device of the key's own person (0708: ownWrapped), together, null where none said (a revocation from
   * before, one passed on by someone else's device, or none yet). The commits are not said here: Identity.cutKeys.
   */
  cut: Map<string, Cut>;
  /** Keys held by a server (0174): the policy operations each of its own marks had ([[]] where only a vouch marks it). */
  held: Map<string, string[][]>;
  /**
   * What a person's key is among their devices, where their identity said so in a vouch for it (a browser's present
   * key: no device signing with it says its name), and the server device it signs in through (its key; null: none said).
   */
  keyNames: Map<string, { name: string; server: string | null }>;
  /** The box key a person's identity named for each of their keys (0702: its statement as a device), the latest; where it named one (0708). */
  boxes: Map<string, string>;
}

/**
 * Whether a revocation was said by a device of the revoked key's own person (0708): one that signs with a key their
 * identity vouched for, now or before. Only such a device's view of the policy and commits (its heads) is the person's
 * word on what the key did; one passed on by someone else's device (an admin's: records.ts, judge) cuts by the order alone.
 */
export function ownWrapped(r: MemberRecord, w: Pick<Who, 'signsWith' | 'personOf' | 'cut'>): boolean {
  const key = w.signsWith.get(r.by);
  return !!key && personOfKey(w, key) === r.person;
}

/** Whose a key's word is, now or before (its cut: 0072); null, no one's. */
export function personOfKey(w: Pick<Who, 'personOf' | 'cut'>, key: string): string | null {
  return w.personOf.get(key)?.key ?? w.cut.get(key)?.person ?? null;
}

/** Each identity's log, as the events on record show it (kel.ts), by ID. */
export function identitiesOf(list: MemberRecord[]): Map<string, IdentityState> {
  const events = list.filter((r) => r.kind === 'key-event').map((r) => r.event!);
  // Every log at once, each event hashed once (kel.ts, resolveAll); in the order the records name them. Two changes at
  // one place are a dispute, but where a recovery follows one of two moves (0702: no witnesses).
  const all = resolveAll(events);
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
 * (`cut`): its past word counts as theirs, and nothing it signs from then on changes the workspace.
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
  // Their latest name: said with the identity's latest key, then the latest said, by the statement's number (0713:
  // saidLater; by its maker's clock only between two from before).
  const latestOf = (vs: MemberRecord[]) => {
    const place = (v: MemberRecord) => ids.get(v.person!)!.events.findIndex((e) => e.key === v.personKey);
    return vs.reduce((a, b) => (place(b) > place(a) || (place(b) === place(a) && saidLater(b, a)) ? b : a));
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
  const keyNames = new Map<string, { name: string; server: string | null }>();
  const boxes = new Map<string, string>();
  for (const [key, vs] of vouches) {
    if (new Set(vs.map((v) => v.person)).size !== 1) continue;
    const v = latestOf(vs);
    if (revoked.has(`${v.person}\0${key}`)) continue;
    personOf.set(key, { key: v.person!, name: nameOf(v) });
    // Where to seal to it (0708): the box key its identity's latest statement for it named, never one the device says.
    const stated = vs.filter((x) => x.box !== undefined);
    if (stated.length) boxes.set(key, latestOf(stated).box!);
    // What it is, as the latest of those saying so says (0550); where the latest is a numbered statement (0713), as it
    // says, or nothing: what the key is is part of the statement, not a word of its own.
    const named = v.n !== undefined ? (v.keyName ? [v] : []) : vs.filter((x) => x.keyName);
    if (named.length) {
      const n = latestOf(named);
      keyNames.set(key, { name: n.keyName!, server: n.server ?? null });
    }
  }
  const cut = new Map<string, Cut>();
  for (const [key, vs] of once) {
    if (personOf.has(key) || new Set(vs.map((v) => v.person)).size !== 1) continue;
    cut.set(key, { person: vs[0]!.person!, commits: null, ops: null, why: 'revoked' });
  }
  for (const [key, c] of cut) {
    // What its revokers had seen of the policy, together, where a device of its own person said so (0708); none: null.
    let heads: string[] | null = null;
    for (const r of revocations) {
      if (r.subject !== key || r.person !== c.person || !r.policyHeads || !ownWrapped(r, { signsWith, personOf, cut })) continue;
      heads = [...new Set([...(heads ?? []), ...r.policyHeads])].sort();
    }
    c.ops = heads;
  }
  // Held by a server (0174): marked in a vouch (which the key signed too) or in its own word, whoever's identity
  // signed: only whoever holds the key could make either, and a mark is only ever more restrictive.
  // None from rules 17 on (0702): a key held by a server was never vouched for as a device.
  const held = new Map<string, string[][]>();
  for (const r of devices ? [] : list) if (r.kind === 'held') add(held, r.subject, r.policyHeads ?? []);
  for (const r of devices ? [] : list) if (r.kind === 'vouch' && r.held && !held.has(r.subject)) held.set(r.subject, [[]]);
  return { signsWith, names, personOf, cut, held, keyNames, boxes };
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
  /** Of those out, the devices of people who left the workspace by themselves (0702, M15): where it went on, they say. */
  left?: Set<string>;
}

/** Which devices are in, and which out, by who is who (`w`) and the policy (Identity.devices); `removedBefore`: out (0072). */
export function devicesFrom(w: Who, policy: Policy, removedBefore: Set<string>): DevicesInOut {
  const inside = new Map<string, { person: string; name: string }>();
  const out = new Set(removedBefore);
  const back = new Set<string>();
  const left = new Set<string>();
  for (const [device, key] of w.signsWith) {
    if (out.has(device)) continue;
    // Its key out (0712, 4.2): dropped here, or no longer its person's.
    const was = w.cut.get(key);
    if (was || policy.out.keys.has(key)) {
      out.add(device);
      // Its person's own doing, and its person still in (or no policy yet): it may come back (0433).
      if (!policy.out.keys.has(key) && was && (!policy.founded || policy.role(was.person!))) back.add(device);
      continue;
    }
    const p = w.personOf.get(key);
    if (!p) {
      // A server (0099): in as itself, its key where a person's device has its person; out once taken out.
      if (policy.isServer(key)) inside.set(device, { person: key, name: w.names.get(device) ?? '' });
      else if (policy.out.people.has(key)) out.add(device);
      continue;
    }
    if (!policy.founded || policy.role(p.key)) inside.set(device, { person: p.key, name: w.names.get(device) ?? '' });
    else {
      // Its person out (0712, 4.2): taken out, or gone by themselves (0702, M15).
      const gone = policy.out.people.get(p.key);
      if (!gone) continue;
      out.add(device);
      if (gone.why !== 'takenOut') left.add(device);
    }
  }
  return { in: inside, out, back, left };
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
const WHO_KINDS = new Set<RecordKind>(['key-event', 'vouch', 'revoke-key', 'held']);

/**
 * Who is who for the policy, as `list` (the records before an operation in the order) says; `devices`: from rules 17 on
 * (whoOf). `later`: who is who as every record in the order says (from rules 21 on, 0708), for the revocations that
 * came after the operation.
 */
function contextOf(list: MemberRecord[], workspace: string, pin: string, devices: boolean, later?: Who): PolicyContext {
  const w = whoOf(list, identitiesOf(list), devices);
  return {
    workspace,
    pin,
    personOf: (key) => personOfKey(w, key),
    cutKey: (key) => {
      // A key revoked or left behind before it: nothing it signs from here on counts, as a dropped key's (0504).
      const before = w.personOf.has(key) ? undefined : w.cut.get(key);
      if (before) return { ...before, ops: [] };
      // Revoked after it, by a device of its own person (0708): it counts only where the revoker had seen it, wherever
      // it fell in the order, so what a stolen device did before its revocation reached the order is cut too. Where no
      // device of the person said what it had seen (one passed on by an admin's device), the order alone says.
      const after = later && !later.personOf.has(key) ? later.cut.get(key) : undefined;
      return after?.ops ? after : undefined;
    },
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
 * only what comes after it. From rules 21 on (0708) a key's revocation by its own person reaches back too: what the key
 * did that the revoker had not seen counts for nothing, wherever it fell. Who is who is worked out again only where a
 * record bearing on it came in between.
 */
export function policyInOrder(order: MemberRecord[], workspace: string, pin: string | null): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  const entries: PolicyEntry[] = [];
  /** Who is who at a place in the order, as the records before it say: worked out only as judging asks, by the rules then. */
  type At = (devices: boolean, revoking: boolean) => PolicyContext;
  const at = new Map<string, At>();
  const before: MemberRecord[] = [];
  let now: At | null = null;
  // Who is who as the whole order says (every record in `before` once judging begins), by the rules then.
  const whole: [Who?, Who?] = [];
  const later = (devices: boolean) => (whole[devices ? 1 : 0] ??= whoOf(before, identitiesOf(before), devices));
  const contextAt = (n: number): At => {
    const made: PolicyContext[] = [];
    return (devices, revoking) => (made[(devices ? 1 : 0) + (revoking ? 2 : 0)] ??= contextOf(before.slice(0, n), workspace, pin, devices, revoking ? later(devices) : undefined));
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
  return evaluateInOrder(entries, none, (e, rules) => at.get(e.id)!(rules >= DEVICE_RULES, rules >= REVOCATION_RULES));
}
