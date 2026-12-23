// The log's order settled by checkpoints (0903, 1013): records of kind `checkpoint`, each naming the one before it
// (none: the first) and what it places after it, in order (log.ts: the policy's operations, key revocations and the
// changes of identities by their record's key; each identity's claim on a signing key by the claim,
// claimKey, the first placed on a key standing, 0939). The chain of checkpoints is the settled part of the log; after
// it, what is held and not placed (log.ts, logOrder). Who may write one: a device of the owner's, as the policy stands
// at the end of the checkpoint before it (the first: as it stands over its own places, which begin with the owner's
// identity, their device's claim and the genesis), whose key is theirs as the log stands with the checkpoint's own
// places (so no revocation nor change of their identity placed by then has cut it) and no operation placed before it
// has dropped; one placing what is placed already, or nothing, counts for nothing. At a fork, first the branch with no
// checkpoint by a key the other branch has cut (a stolen device of the owner's, revoked, cannot build a chain of its
// own beside the one that places its revocation), then the longer chain, then the least ID; a branch written by who
// gave the workspace away on the other loses to it. Nothing a branch says of a person's keys, or by their identity,
// counts against a branch where that identity has been recovered since (a rotation, which only its recovery key
// makes): so an owner who recovers their identity has the workspace, whatever a lost device of theirs, with the
// identity's key of before, writes beside it. A checkpoint placing a record this
// device does not hold ends the chain here until it comes. Only the owner's devices write (checkpointing.ts); every
// device reads, and every device holding the same records reads the same order.
import { hashing } from '../base/crypto.js';
import type { Policy } from './policy.js';
import { MOST_PLACED, policyEntry, type MemberRecord } from './records.js';
import { logKey } from './log.js';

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
 * it is cut where another branch ends (revoked or left behind: a branch built by it loses: readChain).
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
  /**
   * Whether the key was an identity's and is no longer (revoked, or left behind) at the end of what a chain places
   * (`keys`): of two branches, one written by a key the other has cut loses (readChain).
   */
  cutAt(keys: readonly string[], key: string): boolean;
  /**
   * How many times this person's identity has been recovered (rotations, each made by its recovery key alone: kel.ts)
   * at the end of what a chain places (`keys`): of two branches, what one says of a person's keys, or by their
   * identity, counts for nothing against the one where their identity has been recovered since (readChain, losesTo).
   */
  recoveries(keys: readonly string[], person: string): number;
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
   * stays read: a branch its giver writes beside it loses (readChain).
   */
  final: string[];
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends before it until it comes. */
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
 * other has cut losing to it (below). A checkpoint counts only where one of its makers was the owner's
 * device as the policy stood at the end of the one before it (the first: over its own places), its signing key theirs
 * as the log stands with its own places (judge.is) and not dropped in that policy, and it places something, nothing
 * placed already. The policy is judged again only after a checkpoint placing what could change the
 * owner, or drops a key. Its makers: the signing keys it was said with (checkpointsOf; whose each is: judge.is;
 * whether cut on another branch: judge.cutAt). A claim it places (0939) waits for no record.
 *
 * A handover is final (0942): an `owner` operation that counts as the policy stands at the end of the checkpoint
 * placing it is the chain's for good (`final`), judged no more by what comes after; a branch its giver writes beside
 * it loses. Every device holding the same records reads the same chain: none keeps a handover it
 * followed, nor reads by one.
 */
export function readChain(held: ReadonlyMap<string, MemberRecord>, checkpoints: readonly Checkpoint[], judge: ChainJudge): Chain {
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
  // `writers`: of its signing keys, those it counts by (the owner's, cut and dropped by nothing before it); `by`: that owner.
  // `final`: the handovers it places that count at its end; `givers`: who gave each (the owner just before it).
  // `base`: the last state said in full on the path up to it, its own where it says one: what those after are judged from.
  interface Step { c: Checkpoint | null; records: MemberRecord[]; writers: string[]; by: string; final: string[]; givers: string[]; before: Step | null; after: Policy | null; base: Base | null }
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
  const root: Step = { c: null, records: [], writers: [], by: '', final: [], givers: [], before: null, after: null, base: null };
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
    const next: Step = { c, records: placed, writers: [], by: '', final: [], givers: [], before: step, after: null, base: step.base };
    // Judged by the policy at the end of the one before it; the first by the policy over its own places.
    const policy = step.c ? judged(step) : judged(next);
    next.writers = writersOf(next, policy);
    next.by = policy.owner ?? '';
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
  /**
   * Which chain is read, of the branches held: a function of the set of them, whatever order the records came in. Two
   * reasons put a branch out, each asked of the part of it after what it shares with another, and each the same way: a
   * branch that loses to one it does not also beat is out; where every branch would be, none is.
   *
   * First, a handover (0942, 0979): a branch loses to another where a checkpoint of it was written by who gave the
   * workspace away on the other, in a handover it does not itself make final (a former owner building on from before
   * their handover). A handover is its giver's identity's own act, so no revocation of a device's key undoes it: this
   * is asked first, and of every branch.
   *
   * Then, of those left, a key cut: a branch loses to another where a checkpoint of it was written with keys the other
   * has cut by its end (revoked or left behind: a stolen device of the owner's building on from before its
   * revocation). By the keys a checkpoint counts by alone (0940): someone else's key saying the same beside a cut key
   * of the owner's makes it no less a cut key's.
   *
   * Neither counts against a branch that has that person's identity recovered since the other (a rotation, made by the
   * recovery key alone, which no device holds): what the other says of their keys, or by their identity, may be a lost
   * device's. Of the branches left, the longest, then the least ID where they first differ.
   */
  const sharedOf = (x: Step[], y: Step[]) => {
    let shared = 0;
    while (shared < x.length && shared < y.length && x[shared]!.c!.id === y[shared]!.c!.id) shared++;
    return shared;
  };
  // Whether this person's identity has been recovered more times at the end of `a` than at the end of `b`.
  const recoveries = new Map<string, number>();
  const recoveredAt = (s: Step, person: string) => {
    const k = `${s.c!.id}\0${person}`;
    let n = recoveries.get(k);
    if (n === undefined) recoveries.set(k, (n = judge.recoveries(keysOf(s), person)));
    return n;
  };
  const recoveredSince = (a: Step, b: Step, person: string) => recoveredAt(a, person) > recoveredAt(b, person);
  const cuts = new Map<string, boolean>();
  const cutAt = (s: Step, key: string) => {
    const k = `${s.c!.id}\0${key}`;
    let cut = cuts.get(k);
    if (cut === undefined) cuts.set(k, (cut = judge.cutAt(keysOf(s), key)));
    return cut;
  };
  const paths = new Map(ends.map((e) => [e, stepsOf(e.step)]));
  type End = (typeof ends)[number];
  /** Whether a branch (its own part `x`) wrote, by someone not recovered there since, what the other (`y`) puts out. */
  const wrote = (x: Step[], y: Step[], out: (st: Step) => boolean) => {
    if (!x.length || !y.length) return false;
    const [a, b] = [x.at(-1)!, y.at(-1)!];
    return x.some((st) => !!st.by && out(st) && !recoveredSince(a, b, st.by));
  };
  const givenAway = (x: Step[], y: Step[]) => {
    const own = new Set(x.flatMap((st) => st.final));
    const gave = new Set(y.flatMap((st) => st.givers.filter((_, i) => !own.has(st.final[i]!))));
    return wrote(x, y, (st) => gave.has(st.by));
  };
  const cut = (x: Step[], y: Step[]) => wrote(x, y, (st) => st.writers.every((k) => cutAt(y.at(-1)!, k)));
  /** The branches of `among` not put out by `losesTo`: all of them where each would be. */
  const leftBy = (among: End[], losesTo: (x: Step[], y: Step[]) => boolean) => {
    const left = among.filter((e) => !among.some((w) => {
      if (w === e) return false;
      const [p, q] = [paths.get(e)!, paths.get(w)!];
      const shared = sharedOf(p, q);
      const [x, y] = [p.slice(shared), q.slice(shared)];
      return losesTo(x, y) && !losesTo(y, x);
    }));
    return left.length ? left : among;
  };
  const left = leftBy(leftBy([...ends], givenAway), cut);
  left.sort((a, b) => {
    const [x, y] = [paths.get(a)!, paths.get(b)!];
    return y.length - x.length || compareIds(x.map((st) => st.c!.id), y.map((st) => st.c!.id));
  });
  const best = left[0] ?? { step: root, waitingFor: null };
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
  const placed = read.tail.slice(0, settles).map(logKey);
  const full = read.fullAfter?.(placed);
  return { previous: last?.id ?? null, placed, state: read.stateAfter?.(placed) ?? NO_STATE, ...(full !== undefined ? { full } : {}) };
}

/** A state that says nothing, where none is asked for (a test's judge). */
export const NO_STATE = '0'.repeat(64);
