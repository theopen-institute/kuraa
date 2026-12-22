// The policy's order settled by checkpoints (0903): records of kind `checkpoint`, each naming the one before it (none:
// the first) and the records it places after it, in order: the policy's operations, key revocations and the marks that
// a secret was made (PLACED_KINDS), and each identity's claim on a signing key (0939: claimKey; of several identities'
// on one key, the first placed stands). The chain of checkpoints is the settled order; after it, what is held and not
// placed (policyOrder.ts, recordOrder). Who may write one: a device of the owner's, as the policy stands at the end of
// the checkpoint before it (the first: as it stands over its own places, which begin with the genesis), whose key no
// revocation placed before it has cut (one that is the key's own person's and counts: any identity can sign one naming
// any key, 0931) and no operation placed before it has dropped; one placing a record placed already, or none, counts
// for nothing. At a fork,
// first the branch with no checkpoint by a key since revoked (a stolen device of the owner's, revoked, cannot build a
// chain of its own beside the one that places its revocation), then the longer chain, then the least ID. A checkpoint
// placing a record this device does not hold ends the chain here until it comes. Only the owner's devices write
// (checkpointing.ts); every device reads, and every device holding the same records reads the same order.
import { hashing } from '../base/crypto.js';
import type { Policy } from './policy.js';
import { MOST_PLACED, claimKey, policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import { byIdentity } from './policyOps.js';

/** The kinds a checkpoint places (by recordKey): operations and key revocations. TRANSITION(0916, until 0.36): secrets' marks from before (0517), placed still. */
export const PLACED_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['policy', 'revoke-key', 'rekey']);

export interface Checkpoint {
  /** Its ID: the hash of what it says (checkpointId); the record's `subject`, what the next names as `previous`. */
  id: string;
  previous: string | null;
  /** The records it places after `previous`, in order, each by its key (recordKey). */
  placed: string[];
  /**
   * The signing keys one saying this was said with (two devices of the owner's may, alike): each the key a record of it
   * names and is signed by (0940). TRANSITION(0940, until 0.37): for a record from before, naming none, the key its
   * device's latest `signs` names; the owner's device says each of the chain again with its key (checkpointing.ts,
   * signAgain), as a later `signs` of a device, naming another key, took every checkpoint it wrote out of the chain.
   */
  signers: string[];
}

export function checkpointId(previous: string | null, placed: readonly string[]): string {
  return hashing('sha256').update(`checkpoint\0${previous ?? ''}\0${placed.join('\0')}`).digest('hex');
}

/**
 * The checkpoints among `records` of this workspace, those saying the same (the same ID) as one, each with the signing
 * keys it was said with. `signingKeyOf`: a device's signing key as its latest `signs` says, for a record from before.
 */
export function checkpointsOf(records: readonly MemberRecord[], workspace: string, signingKeyOf: (device: string) => string | null): Checkpoint[] {
  const byId = new Map<string, Checkpoint>();
  for (const r of records) {
    if (r.kind !== 'checkpoint' || r.workspace !== workspace || !r.placed) continue;
    const previous = r.previous ?? null;
    // One whose ID is not what it says: no checkpoint (made by hand).
    if (r.subject !== checkpointId(previous, r.placed)) continue;
    let c = byId.get(r.subject);
    if (!c) byId.set(r.subject, (c = { id: r.subject, previous, placed: r.placed, signers: [] }));
    const key = r.signer ?? signingKeyOf(r.by);
    if (key && !c.signers.includes(key)) c.signers.push(key);
  }
  return [...byId.values()];
}

/**
 * What a chain is read by (recordOrder gives it): the policy over what a chain places, judged as the whole order is
 * (who.ts, policyInOrder: one judge of the order, 0.34.2; before, the chain had a judge of its own, its keys' word
 * never ending by its place, and could read another owner than the device writing the checkpoints); whose a signing
 * key is; and whether the records say it is cut (revoked or left behind: a branch built by it loses, compare).
 */
export interface ChainJudge {
  /**
   * The policy over the records a chain places, its keys' claims standing as it places them (`claims`, in its order),
   * and the handovers its checkpoints before made final counting (`final`, 0942).
   */
  policy(placed: MemberRecord[], claims: string[], final: string[]): Policy;
  /**
   * Whether a signing key is this person's, or was, by their own identity's statement for it, whatever other identity
   * claims it too (0939): the owner's device writes for the owner, and only the owner's identity makes it one.
   */
  holds(key: string, person: string): boolean;
  /** Whether the key was an identity's and is no longer (revoked, or left behind), by that identity's word. */
  cut(key: string): boolean;
  /** Whether more than one identity claims the key a claim names (its key, claimKey): placed, it may change the policy. */
  contested(claim: string): boolean;
  /**
   * Whether a revocation is its key's own person's word and counts (0931): only such a one, placed, stops the key
   * writing checkpoints. Any identity's key signs a revocation naming any key, and a member's device passes it on.
   */
  revokes(r: MemberRecord): boolean;
  /**
   * Whether a signing key could be any owner's at all (P-3 of the audit of 20 December): the genesis's owner's, or that
   * of someone a handover on record names, made by a key of one who could be (possibleOwners). A checkpoint said by no
   * such key is passed over before anything is judged for it; the exact check (writersOf) still follows. None: every
   * key could be (a test's judge).
   */
  mayWrite?(key: string): boolean;
}

export interface Chain {
  /** The chain read, first to last. */
  chain: Checkpoint[];
  /** Who owns the workspace as the policy stands at the chain's end: whose device may write the next (checkpointing.ts). */
  owner: string | null;
  /** The records it places, in its order. */
  placed: MemberRecord[];
  /** The claims on signing keys it places (claimKey), in its order: of several identities' on one key, the first stands (who.ts, standing). */
  claims: string[];
  /**
   * The handovers it makes final (0942), in its order: each an `owner` operation that counted as the policy stood at
   * the end of the checkpoint that placed it, over what the chain had placed till then and nothing after. Such a one
   * counts for good (judging.ts), and a device that followed it reads no chain without it (`handover`, readChain).
   */
  final: string[];
  /**
   * A checkpoint after the chain's last places a record not held here (its key): the chain ends before it until it
   * comes. With no chain making final the handover this device followed: that handover's key, until one comes.
   */
  waitingFor: string | null;
}

/**
 * Whether an operation placed could change who may write the next checkpoint (the policy judged again after it:
 * readChain): who owns the workspace, or a key dropped (0931).
 */
const changesWriter = (r: MemberRecord) => r.kind === 'policy' && (policyEntry(r).op.t === 'genesis' || r.op?.t === 'owner' || r.op?.t === 'drop');

/**
 * The chain as the checkpoints held say it, over the records held (`held`, by recordKey): the longest valid chain from
 * the start, of two as long the one whose first differing checkpoint has the least ID, a branch built by a device
 * since revoked losing to one that is not (compare). A checkpoint counts only where one of its makers was the owner's
 * device as the policy stood at the end of the one before it (the first: over its own places), its signing key cut by
 * no revocation of its own person's placed before it (judge.revokes) nor dropped in that policy, and it places
 * something, nothing placed already. The policy is judged again only after a checkpoint placing what could change the
 * owner, or drops a key. Its makers: the signing keys it was said with (checkpointsOf; whose each is: judge.holds;
 * whether revoked: judge.cut). A claim it places (0939) waits for no record.
 *
 * A handover is final (0942): an `owner` operation that counts as the policy stands at the end of the checkpoint
 * placing it is the chain's for good (`final`), judged no more by what comes after. `handover`: the latest this device
 * followed (it keeps it as it keeps the genesis, and an invite link names it); only a chain that makes it final is
 * read, so a former owner's chain from before it, however long, and whatever revocation it places first, is no chain
 * here. With none such held, no chain is read, and it waits for the handover (`waitingFor`).
 */
export function readChain(held: ReadonlyMap<string, MemberRecord>, checkpoints: readonly Checkpoint[], judge: ChainJudge, handover: string | null = null): Chain {
  // A checkpoint no key that could be an owner's said is passed over before anything is judged for it (P-3): a member
  // writing thousands of first checkpoints made every device work the whole policy out once for each.
  const mayWrite = new Map<string, boolean>();
  const couldWrite = (k: string) => {
    let may = mayWrite.get(k);
    if (may === undefined) mayWrite.set(k, (may = !judge.mayWrite || judge.mayWrite(k)));
    return may;
  };
  const byPrevious = new Map<string | null, Checkpoint[]>();
  for (const c of checkpoints) {
    if (!c.signers.some(couldWrite)) continue;
    const list = byPrevious.get(c.previous);
    if (list) list.push(c);
    else byPrevious.set(c.previous, [c]);
  }
  // Each step of a chain: its checkpoint and records, the step before it, and the policy at its end (null: judged when asked).
  // `writers`: of its signing keys, those it counts by (the owner's, cut and dropped by nothing before it).
  // `final`: the handovers it places that count at its end; `givers`: who gave each (the owner just before it);
  // `handedBy`: the signing key each was made with; `byIdentity`: whether each is its giver's identity's own act (0979).
  interface Step { c: Checkpoint | null; records: MemberRecord[]; claims: string[]; cuts: MemberRecord[]; writers: string[]; final: string[]; givers: string[]; handedBy: string[]; byIdentity: boolean[]; before: Step | null; depth: number; after: Policy | null }
  const along = <T>(s: Step | null, of: (s: Step) => T[]): T[] => {
    const parts: T[][] = [];
    for (let at = s; at; at = at.before) parts.push(of(at));
    return parts.reverse().flat();
  };
  const placedOf = (s: Step | null) => along(s, (at) => at.records);
  const claimsOf = (s: Step | null) => along(s, (at) => at.claims);
  const finalOf = (s: Step | null) => along(s, (at) => at.final);
  // A first checkpoint's policy is over its own places alone: one judged for each set of records placed and of claims
  // that could change it (contested; a claim no other identity makes changes nothing), however many say them (P-3).
  const firsts = new Map<string, Policy>();
  const judged = (s: Step) => {
    if (s.after) return s.after;
    if (s.before?.c) return (s.after = judge.policy(placedOf(s), claimsOf(s), finalOf(s.before)));
    const key = `${s.records.map((r) => recordKey(r)).join('\0')}\n${s.claims.filter((k) => judge.contested(k)).join('\0')}`;
    let p = firsts.get(key);
    if (!p) firsts.set(key, (p = judge.policy(placedOf(s), claimsOf(s), finalOf(s.before))));
    return (s.after = p);
  };
  // What the path walked so far has placed, and the signing keys its revocations have cut (each as often as cut).
  const onPath = new Set<string>();
  const cutOnPath = new Map<string, number>();
  const writersOf = (c: Checkpoint, policy: Policy) => (policy.owner ? c.signers.filter((k) => judge.holds(k, policy.owner!) && !cutOnPath.has(k) && !policy.out.keys.has(k)) : []);
  const ends: { step: Step; waitingFor: string | null }[] = [];
  // Depth first, with a stack of its own (a chain may be long), each step's places on the path while it is walked.
  interface Frame { step: Step; children: Checkpoint[]; i: number; went: boolean }
  const root: Step = { c: null, records: [], claims: [], cuts: [], writers: [], final: [], givers: [], handedBy: [], byIdentity: [], before: null, depth: 0, after: null };
  const frames: Frame[] = [{ step: root, children: byPrevious.get(null) ?? [], i: 0, went: false }];
  while (frames.length) {
    const top = frames[frames.length - 1]!;
    if (top.i >= top.children.length) {
      if (!top.went) ends.push({ step: top.step, waitingFor: null });
      frames.pop();
      for (const k of top.step.c?.placed ?? []) onPath.delete(k);
      for (const r of top.step.cuts) {
        const n = (cutOnPath.get(r.subject) ?? 1) - 1;
        if (n) cutOnPath.set(r.subject, n);
        else cutOnPath.delete(r.subject);
      }
      continue;
    }
    const c = top.children[top.i++]!;
    const step = top.step;
    // Nothing placed, or a record placed already on this path: no checkpoint.
    if (!c.placed.length || c.placed.some((k) => onPath.has(k))) continue;
    // A claim waits for no record (0939): it places the claim, whichever statement makes it here, now or later.
    const claims = c.placed.filter((k) => k.startsWith('c:'));
    const keys = c.placed.filter((k) => !k.startsWith('c:'));
    const records = keys.map((k) => held.get(k));
    const missing = keys.find((k, i) => !records[i]);
    if (missing !== undefined) {
      ends.push({ step, waitingFor: missing });
      top.went = true;
      continue;
    }
    const placed = records as MemberRecord[];
    const next: Step = { c, records: placed, claims, cuts: placed.filter((r) => r.kind === 'revoke-key' && judge.revokes(r)), writers: [], final: [], givers: [], handedBy: [], byIdentity: [], before: step, depth: step.depth + 1, after: null };
    // Judged by the policy at the end of the one before it; the first by the policy over its own places.
    next.writers = writersOf(c, step.c ? judged(step) : judged(next));
    if (!next.writers.length) continue;
    // The same policy after it as before, unless it places what could change who may write, or whose a key is.
    if (step.c && !next.records.some(changesWriter) && !claims.some((k) => judge.contested(k))) next.after = step.after;
    // The handovers it places that count at its end: final from here on (0942).
    const handovers = placed.filter((r) => r.kind === 'policy' && r.op?.t === 'owner');
    if (handovers.length) {
      const counted = judged(next).counted;
      next.final = handovers.map((r) => r.subject).filter((id) => counted.has(id));
      // Who gave each: the owner just before it, as the chain stood at the end of the one before (the first: over its
      // own places before it); a second in the same checkpoint, by whom the first gave it to.
      let owner: string | null = null;
      for (const id of next.final) {
        const i = placed.findIndex((r) => r.kind === 'policy' && r.subject === id);
        if (!next.givers.length) owner = step.c ? judged(step).owner : judge.policy(placed.slice(0, i), claims, []).owner;
        next.givers.push(owner ?? '');
        next.handedBy.push(placed[i]!.signer ?? '');
        const op = placed[i]!.op;
        next.byIdentity.push(!!op && byIdentity(op));
        owner = op?.t === 'owner' ? op.who : null;
      }
    }
    top.went = true;
    for (const k of c.placed) onPath.add(k);
    for (const r of next.cuts) cutOnPath.set(r.subject, (cutOnPath.get(r.subject) ?? 0) + 1);
    frames.push({ step: next, children: byPrevious.get(c.id) ?? [], i: 0, went: false });
  }
  const stepsOf = (s: Step) => {
    const steps: Step[] = [];
    for (let at: Step | null = s; at?.c; at = at.before) steps.push(at);
    return steps.reverse();
  };
  // Of two branches, the part of each after what they share: the one with no checkpoint by a key since revoked (as the
  // records held say: a stolen device of the owner's building on from before its revocation), then the longer, then
  // the least ID where they first differ.
  // By the keys it counts by alone (0940): a key that is no one's, or someone else's, saying the same beside a revoked
  // key of the owner's, makes its checkpoint no less a revoked key's.
  const revoked = (st: Step) => st.writers.every((k) => judge.cut(k));
  const sharedOf = (x: Step[], y: Step[]) => {
    let shared = 0;
    while (shared < x.length && shared < y.length && x[shared]!.c!.id === y[shared]!.c!.id) shared++;
    return shared;
  };
  const compare = (a: Step, b: Step) => {
    const [x, y] = [stepsOf(a), stepsOf(b)];
    const shared = sharedOf(x, y);
    const tainted = (steps: Step[]) => steps.slice(shared).some(revoked);
    const [tx, ty] = [tainted(x), tainted(y)];
    if (tx !== ty) return tx ? 1 : -1;
    return y.length - x.length || compareIds(x.map((st) => st.c!.id), y.map((st) => st.c!.id));
  };
  // Only the chains that make final the handover this device followed (0942); none held: no chain, until one comes.
  const following = handover === null ? ends : ends.filter((e) => finalOf(e.step).includes(handover));
  /**
   * Two branches may make the same handover final, from before which its giver can always write another, longer, placing
   * what they like first (1012). Whoever it was given to knows which they took up: a branch ending at a handover with
   * nothing settled after it loses to one where they wrote on after it. Those left, in any order: a function of the set.
   */
  const takenUp = new Set<string>();
  const sinceHandover = new Map(following.map((e) => {
    const steps = stepsOf(e.step);
    let last = steps.length - 1;
    while (last >= 0 && !steps[last]!.final.length) last--;
    steps.slice(0, -1).forEach((st) => st.final.forEach((h) => takenUp.add(h)));
    return [e, last >= 0 && last === steps.length - 1 ? steps[last]!.final.at(-1)! : null] as const;
  }));
  const left = following.filter((e) => !takenUp.has(sinceHandover.get(e) ?? ''));
  const carriedOn = left.length ? left : [...following];
  carriedOn.sort((a, b) => compare(a.step, b.step));
  /**
   * A handover is final, whoever reads (P-2 of the audit of 20 December, 0974): of two branches, the part of each after
   * what they share, one written by someone who gave the workspace away on the other (a checkpoint of it said by a key
   * of theirs: one they had at the fork, or stated since), and not making that handover final, loses to it, whatever
   * their lengths, and whether or not this device followed a handover. Where each loses to the other (the giver gave it
   * away on both, to two people), the rule says nothing: the rest of the order decides, as before.
   *
   * A handover by its giver's identity's own act (0979) counts for it whatever is said since of the device keys that
   * made it or the checkpoint placing it: no device's key alone makes one, so a revocation of one is no undoing of it,
   * and a giver who revokes the key that handed over and forks from before it loses. One by a device's key alone, made
   * before 0979 (`counted`, a transition), counts as 0974 had it: not where its key's own person has revoked that key
   * (judge.cut), or the checkpoint making it final is a revoked key's (`revoked`), as a stolen device's; and, since
   * 0979, not against a branch making final a handover by an identity's act, which no device made before it. `ends`:
   * sorted (compare); those that lose to another so, and win against it by nothing, left out, the order kept. A
   * function of the records alone: what a branch places, who wrote it, whose each key is.
   */
  const givenAway = (ends: { step: Step; waitingFor: string | null }[]) => {
    const paths = new Map(ends.map((e) => [e, stepsOf(e.step)]));
    // Only a branch making final a handover that not every branch makes final can win so.
    const finals = ends.map((e) => new Set(paths.get(e)!.flatMap((st) => st.final)));
    const everywhere = new Set(finals.length ? [...finals[0]!].filter((h) => finals.every((f) => f.has(h))) : []);
    const winners = ends.filter((_, i) => [...finals[i]!].some((h) => !everywhere.has(h)));
    if (!winners.length) return ends;
    const writes = (steps: Step[], person: string) => !!person && steps.some((st) => st.writers.some((k) => judge.holds(k, person)));
    // Whether the handover `i` that step `st` makes final counts against a branch whose own part is `x`.
    const counted = (st: Step, i: number, x: Step[]) => st.byIdentity[i]
      // TRANSITION(0979, until 0.37): a handover by a device's key alone, made before 0979, read as 0974 read it.
      || (!revoked(st) && !(st.handedBy[i] && judge.cut(st.handedBy[i]!)) && !x.some((o) => o.byIdentity.some(Boolean)));
    // Whether the branch whose own part is `x` loses to the one whose own part is `y`.
    const losesTo = (x: Step[], y: Step[]) => {
      const own = new Set(x.flatMap((st) => st.final));
      return y.some((st) => st.final.some((h, i) => !own.has(h) && counted(st, i, x) && writes(x, st.givers[i]!)));
    };
    const lose = new Set<{ step: Step; waitingFor: string | null }>();
    for (const e of ends) {
      for (const w of winners) {
        if (w === e) continue;
        const [a, b] = [paths.get(e)!, paths.get(w)!];
        const shared = sharedOf(a, b);
        const [x, y] = [a.slice(shared), b.slice(shared)];
        if (losesTo(x, y) && !losesTo(y, x)) {
          lose.add(e);
          break;
        }
      }
    }
    const left = ends.filter((e) => !lose.has(e));
    return left.length ? left : ends;
  };
  const best = givenAway(carriedOn)[0] ?? { step: root, waitingFor: handover === null ? null : `p:${handover}` };
  return { chain: stepsOf(best.step).map((st) => st.c!), owner: best.step.c ? judged(best.step).owner : null, placed: placedOf(best.step), claims: claimsOf(best.step), final: finalOf(best.step), waitingFor: best.waitingFor };
}

function compareIds(a: string[], b: string[]): number {
  for (let i = 0; i < a.length && i < b.length; i++) {
    if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  }
  return 0;
}

/** What a checkpoint says: what the owner's device writes next (checkpointing.ts), or the first from the base (its carry). */
export interface CheckpointSaid {
  previous: string | null;
  placed: string[];
}

/**
 * What a settling device would write next: the first of the tail (at most MOST_PLACED records, and none from the first
 * naming a record not held: `settles`), after the last checkpoint of the chain; null where nothing may be placed, or the
 * chain waits for a record not held.
 */
export function nextCheckpoint(read: { chain: readonly Checkpoint[]; tail: readonly MemberRecord[]; settles?: number; waitingFor: string | null }): CheckpointSaid | null {
  const settles = Math.min(read.settles ?? read.tail.length, MOST_PLACED);
  if (read.waitingFor || !settles) return null;
  const last = read.chain.length ? read.chain[read.chain.length - 1]! : null;
  return { previous: last?.id ?? null, placed: read.tail.slice(0, settles).map(placeKey) };
}

/** What a checkpoint places a record of the tail by: an identity's statement for a key by its claim (claimKey, 0939), another by its key. */
export const placeKey = (r: MemberRecord): string => (r.kind === 'vouch' ? claimKey(r) : recordKey(r));
