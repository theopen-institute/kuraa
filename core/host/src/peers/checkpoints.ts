// The log's order settled by checkpoints (0903, 1013): records of kind `checkpoint`, each naming the one before it
// (none: the first) and what it places after it, in order (log.ts: the policy's operations, key revocations and the
// changes of identities by their record's key, PLACED_KINDS; each identity's claim on a signing key by the claim,
// claimKey, the first placed on a key standing, 0939). The chain of checkpoints is the settled part of the log; after
// it, what is held and not placed (log.ts, logOrder). Who may write one: a device of the owner's, as the policy stands
// at the end of the checkpoint before it (the first: as it stands over its own places, which begin with the owner's
// identity, their device's claim and the genesis), whose key is theirs as the log stands with the checkpoint's own
// places (so no revocation nor change of their identity placed by then has cut it) and no operation placed before it
// has dropped; one placing what is placed already, or nothing, counts for nothing. At a fork, first the branch with no
// checkpoint by a key the other branch has cut (a stolen device of the owner's, revoked, cannot build a chain of its
// own beside the one that places its revocation), then the longer chain, then the least ID. A checkpoint placing a record this
// device does not hold ends the chain here until it comes. Only the owner's devices write (checkpointing.ts); every
// device reads, and every device holding the same records reads the same order.
import { hashing } from '../base/crypto.js';
import type { Policy } from './policy.js';
import { MOST_PLACED, policyEntry, type MemberRecord, type RecordKind } from './records.js';
import { logKey } from './log.js';

/** The kinds a checkpoint places by their record's key (recordKey): operations, key revocations and the changes of identities (1013); a statement by its claim. */
export const PLACED_KINDS: ReadonlySet<RecordKind> = new Set<RecordKind>(['policy', 'revoke-key', 'key-event']);

export interface Checkpoint {
  /** Its ID: the hash of what it says (checkpointId); the record's `subject`, what the next names as `previous`. */
  id: string;
  previous: string | null;
  /** The records it places after `previous`, in order, each by its key (recordKey). */
  placed: string[];
  /** What it says the log makes up to its last place (log.ts, logState): a device that works out another does not follow it (1013). */
  state: string;
  /** Now and then: all the entries after it are judged by, said in full (judging.ts, stateSaid), which the judging is taken up from. */
  full?: string;
  /**
   * The signing keys one saying this was said with (two devices of the owner's may, alike): each the key a record of it
   * names and is signed by (0940).
   */
  signers: string[];
}

export function checkpointId(previous: string | null, placed: readonly string[], state: string, full?: string): string {
  const said = full === undefined ? '' : `\0full\0${hashing('sha256').update(full).digest('hex')}`;
  return hashing('sha256').update(`checkpoint\0${previous ?? ''}\0${placed.join('\0')}\0state\0${state}${said}`).digest('hex');
}

/** A state said in full that a chain's reading is taken up from: a checkpoint's (`full`), covering the first `count` of what the chain places. */
export interface Base {
  state: string;
  count: number;
}

/**
 * The checkpoints among `records` of this workspace, those saying the same (the same ID) as one, each with the signing
 * keys it was said with. One that says no state, or names no signing key, is none: made before the log began again
 * (1013), it is read by no device.
 */
export function checkpointsOf(records: readonly MemberRecord[], workspace: string): Checkpoint[] {
  const byId = new Map<string, Checkpoint>();
  for (const r of records) {
    if (r.kind !== 'checkpoint' || r.workspace !== workspace || !r.placed || !r.state || !r.signer) continue;
    const previous = r.previous ?? null;
    // One whose ID is not what it says: no checkpoint (made by hand).
    if (r.subject !== checkpointId(previous, r.placed, r.state, r.full)) continue;
    let c = byId.get(r.subject);
    if (!c) byId.set(r.subject, (c = { id: r.subject, previous, placed: r.placed, state: r.state, ...(r.full !== undefined ? { full: r.full } : {}), signers: [] }));
    if (!c.signers.includes(r.signer)) c.signers.push(r.signer);
  }
  return [...byId.values()];
}

/**
 * What a chain is read by (recordOrder gives it; policyOrder.ts, judgeFor): the policy the log makes over what a chain
 * places, as the whole log is read (log.ts, policyByLog: one judge of both); whose a signing key is there; and whether
 * it is cut where another branch ends (revoked or left behind: a branch built by it loses, compare).
 */
export interface ChainJudge {
  /**
   * The policy as the log makes it over what a chain places (`keys`, in its order) and nothing after (log.ts,
   * policyByLog); taken up from `base`, a state said in full by a checkpoint before, where there is one.
   */
  policy(keys: readonly string[], base?: Base | null): Policy;
  /**
   * Whether a signing key is this person's at the end of what a chain places (`keys`): stated by their identity as it
   * stands there, and not revoked nor left behind by then. What a checkpoint is written by: the owner's device as the
   * log stands with the checkpoint's own places, so an owner who recovers their identity settles it themselves.
   */
  is(keys: readonly string[], key: string, person: string): boolean;
  /** Whether a signing key is this person's, or was, as all the records held say: who wrote a branch (a handover given away on another). */
  holds(key: string, person: string): boolean;
  /**
   * Whether the key was an identity's and is no longer (revoked, or left behind) at the end of what a chain places
   * (`keys`): of two branches, one written by a key the other has cut loses (compare).
   */
  cutAt(keys: readonly string[], key: string): boolean;
  /**
   * Whether this device works out the state a checkpoint says, over what the chain places up to its last place
   * (`keys`; log.ts, logState). One it reads otherwise is not followed, and is said (Chain.disagrees). None: every
   * checkpoint's is taken (a test's judge).
   */
  agrees?(c: Checkpoint, keys: readonly string[], base?: Base | null): boolean;
  /** Whether a claim placed (its key, claimKey) could change anything: some statement held is for the signing key it names. None: every claim could. */
  matters?(claim: string): boolean;
  /**
   * Whether a signing key could be any owner's at all (P-3 of the audit of 20 December): the genesis's owner's, or that
   * of someone a handover on record names, made by a key of one who could be (possibleOwners). A checkpoint said by no
   * such key is passed over before anything is judged for it. None: every key could be (a test's judge).
   */
  mayWrite?(key: string): boolean;
}

export interface Chain {
  /** The chain read, first to last. */
  chain: Checkpoint[];
  /** Who owns the workspace as the policy stands at the chain's end: whose device may write the next (checkpointing.ts). */
  owner: string | null;
  /** What it places, by key (log.ts, logKey), in its order: the settled part of the log. */
  keys: string[];
  /** The last state said in full on it, by a checkpoint this device agreed with: what the log after it is judged from; none said yet, null. */
  base: Base | null;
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
  /**
   * Checkpoints by the owner's device whose state this device works out otherwise (1013), next after the chain's
   * last: not followed, nor anything after them: the two read the log differently. One the chain has gone on beside
   * (the owner's device writes from the last it agrees with, checkpointing.ts) is past, and not said.
   */
  disagrees: string[];
}

/**
 * Whether an operation placed could change who may write the next checkpoint (the policy judged again after it:
 * readChain): who owns the workspace, or a key dropped (0931).
 */
const changesWriter = (r: MemberRecord) => r.kind === 'policy' && (policyEntry(r).op.t === 'genesis' || r.op?.t === 'owner' || r.op?.t === 'drop');

/**
 * The chain as the checkpoints held say it, over the records held (`held`, by recordKey): the longest valid chain from
 * the start, of two as long the one whose first differing checkpoint has the least ID, a branch built by a key the
 * other has cut losing to it (compare). A checkpoint counts only where one of its makers was the owner's
 * device as the policy stood at the end of the one before it (the first: over its own places), its signing key theirs
 * as the log stands with its own places (judge.is) and not dropped in that policy, and it places something, nothing
 * placed already. The policy is judged again only after a checkpoint placing what could change the
 * owner, or drops a key. Its makers: the signing keys it was said with (checkpointsOf; whose each is: judge.holds;
 * whether cut on another branch: judge.cutAt). A claim it places (0939) waits for no record.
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
  // `final`: the handovers it places that count at its end; `givers`: who gave each (the owner just before it).
  // `base`: the last state said in full on the path up to it, its own where it says one: what those after are judged from.
  interface Step { c: Checkpoint | null; records: MemberRecord[]; writers: string[]; final: string[]; givers: string[]; before: Step | null; depth: number; after: Policy | null; base: Base | null }
  const along = <T>(s: Step | null, of: (s: Step) => T[]): T[] => {
    const parts: T[][] = [];
    for (let at = s; at; at = at.before) parts.push(of(at));
    return parts.reverse().flat();
  };
  const keysOf = (s: Step | null) => along(s, (at) => at.c?.placed ?? []);
  const finalOf = (s: Step | null) => along(s, (at) => at.final);
  // A first checkpoint's policy is over its own places alone: judged once for each set of places, however many say them (P-3).
  const firsts = new Map<string, Policy>();
  const judged = (s: Step) => {
    if (s.after) return s.after;
    const keys = keysOf(s);
    if (s.before?.c) return (s.after = judge.policy(keys, s.before.base));
    const key = keys.filter((k) => !k.startsWith('c:') || (judge.matters?.(k) ?? true)).join('\0');
    let p = firsts.get(key);
    if (!p) firsts.set(key, (p = judge.policy(keys)));
    return (s.after = p);
  };
  // What the path walked so far has placed.
  const onPath = new Set<string>();
  const writersOf = (next: Step, policy: Policy) => {
    if (!policy.owner) return [];
    const keys = keysOf(next);
    return next.c!.signers.filter((k) => judge.is(keys, k, policy.owner!) && !policy.out.keys.has(k));
  };
  const ends: { step: Step; waitingFor: string | null }[] = [];
  const disagrees: string[] = [];
  // Depth first, with a stack of its own (a chain may be long), each step's places on the path while it is walked.
  interface Frame { step: Step; children: Checkpoint[]; i: number; went: boolean }
  const root: Step = { c: null, records: [], writers: [], final: [], givers: [], before: null, depth: 0, after: null, base: null };
  const frames: Frame[] = [{ step: root, children: byPrevious.get(null) ?? [], i: 0, went: false }];
  while (frames.length) {
    const top = frames[frames.length - 1]!;
    if (top.i >= top.children.length) {
      if (!top.went) ends.push({ step: top.step, waitingFor: null });
      frames.pop();
      for (const k of top.step.c?.placed ?? []) onPath.delete(k);
      continue;
    }
    const c = top.children[top.i++]!;
    const step = top.step;
    // Nothing placed, or a record placed already on this path: no checkpoint.
    if (!c.placed.length || c.placed.some((k) => onPath.has(k))) continue;
    // A claim placed waits for a statement that makes it, whichever (1013; 0939 let it count with none held): every
    // device reads the same entries, or the states they work out would differ by what each happens to hold.
    const keys = c.placed.filter((k) => !k.startsWith('c:'));
    const records = keys.map((k) => held.get(k));
    const missing = c.placed.find((k) => !held.has(k));
    if (missing !== undefined) {
      ends.push({ step, waitingFor: missing });
      top.went = true;
      continue;
    }
    const placed = records as MemberRecord[];
    const next: Step = { c, records: placed, writers: [], final: [], givers: [], before: step, depth: step.depth + 1, after: null, base: step.base };
    // Judged by the policy at the end of the one before it; the first by the policy over its own places.
    next.writers = writersOf(next, step.c ? judged(step) : judged(next));
    if (!next.writers.length) continue;
    // The state it says is the state this device works out, or it is not followed (1013).
    if (judge.agrees && !judge.agrees(c, keysOf(next), step.base)) {
      if (!disagrees.includes(c.id)) disagrees.push(c.id);
      continue;
    }
    // A state it says in full, agreed with: what comes after is judged from here (1013).
    if (c.full !== undefined) next.base = { state: c.full, count: keysOf(next).length };
    // The same policy after it as before, unless it places what could change who may write, or whose a key is.
    if (step.c && !next.records.some(changesWriter)) next.after = step.after;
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
        if (!next.givers.length) owner = step.c ? judged(step).owner : judge.policy(c.placed.slice(0, c.placed.indexOf(`p:${id}`))).owner;
        next.givers.push(owner ?? '');
        const op = placed[i]!.op;
        owner = op?.t === 'owner' ? op.who : null;
      }
    }
    top.went = true;
    for (const k of c.placed) onPath.add(k);
    frames.push({ step: next, children: byPrevious.get(c.id) ?? [], i: 0, went: false });
  }
  const stepsOf = (s: Step) => {
    const steps: Step[] = [];
    for (let at: Step | null = s; at?.c; at = at.before) steps.push(at);
    return steps.reverse();
  };
  // Of two branches, the part of each after what they share: the one with a checkpoint written by keys the other has
  // cut by its end loses (a stolen device of the owner's building on from before its revocation, however long: the
  // audit of 22 December, 2; asked of all the records held, as before it, the honest chain's own past was a cut key's
  // too where the owner had one device, and the longer won), then the longer, then the least ID where they first differ.
  // By the keys it counts by alone (0940): a key that is no one's, or someone else's, saying the same beside a cut
  // key of the owner's, makes its checkpoint no less a cut key's.
  const sharedOf = (x: Step[], y: Step[]) => {
    let shared = 0;
    while (shared < x.length && shared < y.length && x[shared]!.c!.id === y[shared]!.c!.id) shared++;
    return shared;
  };
  const compare = (a: Step, b: Step) => {
    const [x, y] = [stepsOf(a), stepsOf(b)];
    const shared = sharedOf(x, y);
    const tainted = (steps: Step[], other: Step) => {
      const keys = keysOf(other);
      return steps.slice(shared).some((st) => st.writers.every((k) => judge.cutAt(keys, k)));
    };
    const [tx, ty] = [tainted(x, b), tainted(y, a)];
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
   * A handover is its giver's identity's own act (0979; one by a device's key alone counts for nothing since 0.37), so
   * it counts for it whatever is said since of the device keys that made it or the checkpoint placing it: a revocation
   * of one is no undoing of it, and a giver who revokes the key that handed over and forks from before it loses. `ends`:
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
    // Whether the branch whose own part is `x` loses to the one whose own part is `y`.
    const losesTo = (x: Step[], y: Step[]) => {
      const own = new Set(x.flatMap((st) => st.final));
      return y.some((st) => st.final.some((h, i) => !own.has(h) && writes(x, st.givers[i]!)));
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
  return { chain: stepsOf(best.step).map((st) => st.c!), owner: best.step.c ? judged(best.step).owner : null, keys: keysOf(best.step), base: best.step.base, final: finalOf(best.step), waitingFor: best.waitingFor, disagrees: disagrees.filter((id) => (checkpoints.find((c) => c.id === id)?.previous ?? null) === (best.step.c?.id ?? null)) };
}

function compareIds(a: string[], b: string[]): number {
  for (let i = 0; i < a.length && i < b.length; i++) {
    if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  }
  return 0;
}

/** What a checkpoint says (what the owner's device writes next, checkpointing.ts): after which, what it places, and the state the log makes up to there. */
export interface CheckpointSaid {
  previous: string | null;
  placed: string[];
  state: string;
  /** Now and then (recordOrder, `fullAfter`): the state in full. */
  full?: string;
}

/**
 * What a settling device would write next: the first of the tail (at most MOST_PLACED entries, and none from the first
 * naming a record not held: `settles`), after the last checkpoint of the chain; null where nothing may be placed, or the
 * chain waits for a record not held. `stateAfter`: the state the log makes with these placed too (recordOrder gives
 * it); none: a test's reading, whose judge asks for none.
 */
export function nextCheckpoint(read: { chain: readonly Checkpoint[]; tail: readonly MemberRecord[]; settles?: number; waitingFor: string | null; stateAfter?: (placed: readonly string[]) => string; fullAfter?: (placed: readonly string[]) => string | undefined }): CheckpointSaid | null {
  const settles = Math.min(read.settles ?? read.tail.length, MOST_PLACED);
  if (read.waitingFor || !settles) return null;
  const last = read.chain.length ? read.chain[read.chain.length - 1]! : null;
  const placed = read.tail.slice(0, settles).map(placeKey);
  const full = read.fullAfter?.(placed);
  return { previous: last?.id ?? null, placed, state: read.stateAfter?.(placed) ?? NO_STATE, ...(full !== undefined ? { full } : {}) };
}

/** A state that says nothing, where none is asked for (a test's judge). */
export const NO_STATE = '0'.repeat(64);

/** What a checkpoint places an entry of the tail by (log.ts, logKey). */
export const placeKey = logKey;
