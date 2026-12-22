// Who is who, worked out from a workspace's records (0035, 0066, 0072, 0099, 0112, 0702): each identity's log, the
// key each device signs with and the person each key is, the devices in and out under a policy, and the records about
// one device. Pure: the same records give every device the same answer. Identity keeps what it worked out for the
// records it last asked about (its memos).
import { hashing } from '../base/crypto.js';
import { claimOf, policyEntry, type MemberRecord } from './records.js';
import type { Policy } from './policy.js';
import type { PolicyEntry } from './policyOps.js';
import { evaluateInOrder, type PolicyContext } from './judging.js';
import { keyUntilRecovered, resolve, resolveAll, revocationCounts, vouchCounts, type IdentityState, type KeyEvent } from './kel.js';
import { withCutoff, type Cut } from './cuts.js';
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
  /**
   * What a person's key is among their devices, where their identity said so in a vouch for it (a browser's present
   * key: no device signing with it says its name), and the server device it signs in through (its key; null: none said).
   */
  keyNames: Map<string, { name: string; server: string | null }>;
  /** The box key a person's identity named for each of their keys (0702: its statement as a device), the latest; where it named one (0708). */
  boxes: Map<string, string>;
  /**
   * The X-Wing key a person's identity named for each of their keys (0755), the latest under its latest key that counts
   * for it (as a vouch's); where it named one. Never one the device says alone (0708).
   */
  xwings: Map<string, string>;
}

/**
 * Whether a revocation was said by a device of the revoked key's own person (0708): one that signs with a key their
 * identity vouched for, now or before, other than the key revoked. Only such a device's view of the policy and commits
 * (its heads) is the person's word on what the key did; one passed on by someone else's device (an admin's: records.ts,
 * judge) cuts by the order alone. Never the revoked key's own device's: the identity signs the key alone, so whoever
 * holds the device (a thief) could pass the person's revocation on with heads naming all they did, and every cutoff
 * said is taken together (0792, A2).
 */
export function ownWrapped(r: MemberRecord, w: Pick<Who, 'signsWith' | 'personOf' | 'cut'>): boolean {
  const key = w.signsWith.get(r.by);
  return !!key && key !== r.subject && personOfKey(w, key) === r.person;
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

/** The identities that claim each signing key: those a vouch for it on record names. */
export function claimants(list: readonly MemberRecord[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of list) {
    if (r.kind !== 'vouch') continue;
    const by = out.get(r.subject);
    if (by) by.add(r.person!);
    else out.set(r.subject, new Set([r.person!]));
  }
  return out;
}

/**
 * The records with, for each signing key more than one identity claims (a vouch each), only the claim that stands
 * (0939): the first of them the chain of checkpoints places (`claims`, in its order: policyOrder.ts), the others'
 * vouches for the key left out, so the key is that identity's, or was, whatever anyone states for it later. Only
 * whoever holds a key can state it under a second identity, and by doing so made it no one's, from the start: all it
 * ever signed counted for nothing, the founding and everyone it let in among it. Where the chain places none of them,
 * all stay, and the key is no one's as before (whoOf), until the owner's device places them as they came to it.
 * The same list where nothing is left out.
 */
export function standing(list: MemberRecord[], claims: readonly string[]): MemberRecord[] {
  if (!claims.length) return list;
  const claimed = claimants(list);
  const stands = new Map<string, string>();
  for (const c of claims) {
    const claim = claimOf(c);
    if (!claim || stands.has(claim.key)) continue;
    const by = claimed.get(claim.key);
    if (by && by.size > 1 && by.has(claim.person)) stands.set(claim.key, claim.person);
  }
  return stands.size ? list.filter((r) => r.kind !== 'vouch' || (stands.get(r.subject) ?? r.person) === r.person) : list;
}

/**
 * Who is who, from the records (0035, 0066): the signing key each device signs
 * with, and the person whose each signing key is: the one identity that
 * vouched for it (with a key that counts for it, by its log), with the key's
 * own signature too. A key more than one identity vouched for (only whoever
 * holds it could make that so) is no one's (among the records the readers give it, where the chain places one of
 * those claims, only that one is: standing, 0939), as is one its person revoked; a
 * key that signed a server's join, no person's at all (0112).
 *
 * A key is a person's only by their statement for it as a device (0702: a vouch naming its box key). A key vouched for
 * before, and for nothing since, was theirs (`cut`): its past word counts as theirs, and nothing it signs from then on
 * changes the workspace. `devices` false: by every vouch, a statement or not, as before 0702 (Identity.keysOf, to list
 * the keys their person is yet to confirm, 0712), never for the policy.
 */
export function whoOf(list: MemberRecord[], ids: Map<string, IdentityState>, devices = true): Who {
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
  const xwingSaid = new Map<string, MemberRecord[]>();
  // A key that signed a server's join is a server's, never a person's (0112): a vouch for it, which only whoever holds
  // it could make, would make its join and every admit it made count for nothing, and so take out everyone it let in.
  const serverKeys = new Set(list.filter((r) => r.kind === 'policy' && r.op?.t === 'join' && r.op.role === 'server').map((r) => r.signer));
  for (const r of list) {
    if (r.kind !== 'vouch' || serverKeys.has(r.subject)) continue;
    if ((!devices || r.box !== undefined) && counts(r, vouchCounts)) add(vouches, r.subject, r);
    if (ever(r)) add(once, r.subject, r);
  }
  for (const r of list) if (r.kind === 'xwing' && counts(r, vouchCounts)) add(xwingSaid, r.subject, r);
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
  const xwings = new Map<string, string>();
  for (const [key, vs] of vouches) {
    if (new Set(vs.map((v) => v.person)).size !== 1) continue;
    const v = latestOf(vs);
    if (revoked.has(`${v.person}\0${key}`)) continue;
    personOf.set(key, { key: v.person!, name: nameOf(v) });
    // Where to seal to it (0708): the box key its identity's latest statement for it named, never one the device says.
    const stated = vs.filter((x) => x.box !== undefined);
    if (stated.length) boxes.set(key, latestOf(stated).box!);
    // Its X-Wing key (0755), as the same person's identity named it.
    const xs = xwingSaid.get(key)?.filter((x) => x.person === v.person);
    if (xs?.length) xwings.set(key, latestOf(xs).xwing!);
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
  return { signsWith, names, personOf, cut, keyNames, boxes, xwings };
}

/**
 * Signing keys whose word no longer counts (Identity.cutKeys): dropped by the policy, revoked by their person, or no
 * longer theirs since their identity was recovered, each its cut (0712, 4.2: cuts.ts): whose it was, and the commits
 * that still count as theirs (every cutoff said of them, together; none said yet, all); for judging commits (gate.ts). A
 * key dropped that was no one's is not among them: a server's is judged as a server's. Pure, for the same records.
 */
export function cutKeysOf(list: MemberRecord[], ids: Map<string, IdentityState>, w: Who, policy: Policy): Map<string, Cut> {
  const out = new Map<string, Cut>();
  // Dropped here (0072): its cutoff the commits the dropper had.
  for (const [key, dropped] of policy.out.keys) {
    const person = personOfKey(w, key);
    if (person) out.set(key, { ...dropped, person, ...withCutoff(undefined, dropped.commits ?? undefined, dropped.inSpaces) });
  }
  // Revoked: the commits its revokers had, together. Where a device of its own person said so, theirs alone (0708): a
  // revocation passed on by someone else's device (an admin's, where the person has none in) cuts as an admin's drop
  // does, by that device's commits, only where no device of the person's said otherwise.
  const own = new Map<string, MemberRecord[]>();
  const others = new Map<string, MemberRecord[]>();
  for (const r of revocationsCounting(list, ids)) {
    if (w.personOf.has(r.subject)) continue;
    // Only its own person's word on a key that was someone's (0792, A2): any identity's key now "revokes" any key, and
    // another member's, wrapped by a device of theirs, named commits of their choosing as the key's.
    const whose = personOfKey(w, r.subject);
    if (whose && whose !== r.person) continue;
    add(ownWrapped(r, w) ? own : others, r.subject, r);
  }
  for (const [key, rs] of [...others].filter(([k]) => !own.has(k)).concat([...own])) {
    const had = out.get(key);
    // A dropped key's spaces left to their readers (0959) kept beside.
    out.set(key, { ...had, person: rs[0]!.person!, ...rs.reduce<Pick<Cut, 'commits' | 'inSpaces'> | undefined>((all, r) => withCutoff(all, r.heads, r.inSpaces), had)!, ops: w.cut.get(key)?.ops ?? null, why: had?.why ?? 'revoked' });
  }
  // Left behind when its identity was recovered, and not revoked yet (0830): its person's past word, all of it, until a
  // device of theirs says a cutoff (self.ts, droppedKeys). Not among them before, its commits were no one's meanwhile,
  // refused: a recovery on a computer with nothing of yours, whose history came from a carrier, lost what the devices it
  // let go of wrote. Its device is out meanwhile (devicesFrom): what it wrote comes only by
  // others, a carrier's copy of its packs or a member's history.
  // Its person out of the workspace: to their cutoff, where one is said, as what their other keys signed is, or whoever was
  // taken out would go on writing with it (1000 A1).
  for (const [key, c] of w.cut) {
    if (out.has(key)) continue;
    const gone = policy.out.people.get(c.person!);
    out.set(key, gone?.commits ? { ...gone, ops: c.ops, why: c.why } : c);
  }
  return out;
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

/** Which devices are in, and which out, by who is who (`w`) and the policy (Identity.devices). */
export function devicesFrom(w: Who, policy: Policy): DevicesInOut {
  const inside = new Map<string, { person: string; name: string }>();
  const out = new Set<string>();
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
  return [signs, ...vouches, ...events, ...ops];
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

/** Whether `test` holds of the identity as it stood at an earlier point of its log than `state` (its events before the last). */
function countedEarlier(state: IdentityState, id: string, test: (st: IdentityState) => boolean): boolean {
  for (let k = state.events.length - 1; k >= 1; k--) {
    const st = resolve(state.events.slice(0, k), id);
    if (st && test(st)) return true;
  }
  return false;
}

/**
 * The statements on record (0702, 0713), by a key ever their identity's, each person's (`of`); and the highest number
 * held of each person's for a key (`numbers`, by person and key), as an operation names the one it was made under or
 * an earlier (0918): a later statement of the same key by the same person replaces it in the store (recordStore.ts,
 * saidLater), so the one named may be gone, and a higher number than any held is a statement not yet here. An identity
 * in dispute too: its log stops before the fork, so what was said under it still is, and whether its key is still the
 * person's is whoOf's to say (0712, 3.3); 0.34.0 and 0.34.1 left a disputed person's numbered operations no one's.
 * A statement from before 0713 has no number: an operation can name none of it, but it states its key as a device all
 * the same, so a recovery leaving that key behind ends its word there (policyInOrder), not from the start.
 */
export function statementsOn(list: readonly MemberRecord[], ids: Map<string, IdentityState>): { numbers: Map<string, number>; of: Map<string, MemberRecord[]> } {
  const numbers = new Map<string, number>();
  const of = new Map<string, MemberRecord[]>();
  for (const r of list) {
    if (r.kind !== 'vouch' || r.box === undefined) continue;
    const state = ids.get(r.person!);
    if (!state || !state.events.some((e) => e.key === r.personKey)) continue;
    add(of, r.person!, r);
    if (r.n === undefined) continue;
    const k = `${r.person}\0${r.subject}`;
    numbers.set(k, Math.max(numbers.get(k) ?? 0, r.n));
  }
  return { numbers, of };
}

/**
 * The policy from records in one order (0504, 0903, 0918): each operation judged by everything before it, in one pass.
 * Its maker is the person whose statement for the signing key it names (0918: `person`, `n`, a statement on record by a
 * key ever that identity's; one naming none, from before, is its key's person as the whole order says). A key revoked,
 * or left behind when its identity was recovered, cuts what it signs after the revocation or the change in the order,
 * and nothing before it; where its revocation by a device of its own person reaches back (0708), what the revoker had
 * not seen counts for nothing wherever it fell. A revocation from before 0903, which said no `policyHeads`, falls last
 * in the order (policyOrder.ts) and so cuts nothing. `final`: the handovers the order's chain made final (0942;
 * recordOrder's `final`), which count whatever is said since of the keys that signed them. `followed`: how many handovers
 * this device knows to have counted, having followed the last of them (1012): theirs may be by a key recovered from since.
 */
export function policyInOrder(order: readonly MemberRecord[], workspace: string, pin: string | null, final: readonly string[] = [], followed = 0): Policy {
  const none: PolicyContext = { workspace, pin, personOf: () => null };
  if (!pin) return evaluateInOrder([], none);
  const list = order.filter((r) => r.workspace === workspace);
  const ids = identitiesOf(list);
  const w = whoOf(list, ids);
  const { numbers: statements, of: statementsOf } = statementsOn(list, ids);
  // Where each key's word ends in the order: its first revocation that counts; and where its identity's changes stop it
  // and start it again (`off`, alternating: 0702, a recovery or a move listing fewer stops it; 0801, a later recovery
  // keeping it starts it again); and where each operation falls.
  const ends = new Map<string, number>();
  const off = new Map<string, number[]>();
  const counting = new Set(revocationsCounting(list, ids));
  const logs = new Map<string, KeyEvent[]>();
  const entries: PolicyEntry[] = [];
  const place = new Map<string, number>();
  let i = 0;
  for (const r of parentsFirst(list, workspace)) {
    i++;
    if (r.kind === 'policy') {
      const e = policyEntry(r);
      if (place.has(e.id)) continue;
      place.set(e.id, i);
      entries.push(e);
    } else if (r.kind === 'revoke-key') {
      const key = `${r.person}\0${r.subject}`;
      if (counting.has(r) && !ends.has(key)) ends.set(key, i);
    } else if (r.kind === 'key-event' && r.event) {
      const log = [...(logs.get(r.subject) ?? []), r.event];
      logs.set(r.subject, log);
      const state = resolve(log, r.subject);
      if (!state) continue;
      // Only a key a statement counted for at an earlier point of the log itself, and counts for no longer: one stated
      // by a key further on in the log counts for nothing yet, and its word has not ended (0.34.0 ended every such key
      // at its identity's first event, so a key revoked since lost all it had signed, 0918). The log's own points, not
      // the order its events came in: a move placed before the inception it follows still left behind what it left.
      const counts = (st: IdentityState, subject: string) => statementsOf.get(r.subject)!.some((x) => x.subject === subject && vouchCounts(st, x.personKey!, x.subject));
      for (const subject of new Set((statementsOf.get(r.subject) ?? []).map((v) => v.subject))) {
        const key = `${r.subject}\0${subject}`;
        const marks = off.get(key) ?? [];
        const stopped = marks.length % 2 === 1;
        const now = counts(state, subject);
        if (now === stopped && (now || countedEarlier(state, r.subject, (st) => counts(st, subject)))) off.set(key, [...marks, i]);
      }
    }
  }
  const ctx: PolicyContext = {
    workspace,
    pin,
    ...(final.length ? { final: new Set(final) } : {}),
    identityKey: (person, key, n) => {
      const state = ids.get(person);
      return !!state && keyUntilRecovered(state, key, n <= followed);
    },
    ended: (key, e) => {
      const c = w.personOf.has(key) ? undefined : w.cut.get(key);
      const here = place.get(e.id);
      if (!c || here === undefined) return false;
      const end = ends.get(`${c.person}\0${key}`);
      return (end !== undefined && end < here) || (off.get(`${c.person}\0${key}`) ?? []).filter((m) => m < here).length % 2 === 1;
    },
    personOf: (key, e) => {
      if (e?.person === undefined) return personOfKey(w, key);
      return (statements.get(`${e.person}\0${key}`) ?? 0) >= e.n! && personOfKey(w, key) === e.person ? e.person : null;
    },
    cutKey: (key, e) => {
      const c = w.personOf.has(key) ? undefined : w.cut.get(key);
      if (!c) return undefined;
      // Revoked before it, left behind and not kept again, or never stated as a device (a vouch from before 0702
      // alone): nothing it signs there counts, as a dropped key's (0504).
      const here = e ? place.get(e.id) : undefined;
      const end = ends.get(`${c.person}\0${key}`);
      const marks = off.get(`${c.person}\0${key}`);
      const stopped = end === undefined && !marks ? true : (end !== undefined && end < here!) || (marks ?? []).filter((m) => m < here!).length % 2 === 1;
      if (here !== undefined && stopped) return { ...c, ops: [] };
      // After it, by a device of its own person (0708): it counts only where the revoker had seen it, wherever it fell
      // in the order, so what a stolen device did before its revocation reached the order is cut too. Where no device
      // of the person said what it had seen (one passed on by an admin's device), the order alone says.
      return c.ops ? c : undefined;
    },
  };
  return evaluateInOrder(entries, ctx);
}
