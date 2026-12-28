// The log's order settled by checkpoints (0903, 1013): records of kind `checkpoint`, each naming the one before it
// (none: the first) and what it places after it, in order (log.ts: the policy's operations by their record's key,
// and its notes of keys that sign nothing from there on, 1052). The chain of checkpoints is the settled part of the
// log; after it, what is held and not placed (log.ts, logOrder).
//
// One device writes them at a time: the writer, a signing key (1013, the owner, 23 December: two chains are a fork,
// and among people who trust each other a fork is theirs to settle). A checkpoint that says so (`appoints`: "the
// chain's n-th writer is the key I am signed with") makes its key the writer, where there is no writer to go on (none
// yet; its term ended; its key signed out or left behind by its identity's own word, as the records held say, 1052; not by a drop), n is one more than the chain has
// had and the key is a device's of the owner's: the owner as the policy stands at the end of the checkpoint before it
// (the first: over its own places), the key one their identity ever stated (so an owner who has recovered their
// identity appoints the device they recovered on). Any other
// checkpoint counts only by the writer's key. A handover placed that counts ends its writer's term: only a
// checkpoint that appoints goes on after it (the new owner's device's). So does a drop of the writer's own key
// placed, and its own key noted by it: nothing its key writes after counts. And the writer ends its term
// itself by a checkpoint that places nothing and appoints no one (`ended`: the owner moves the writing to another
// device of theirs, or takes the workspace off this one): any device of the owner's is appointed next, this one
// too; but its own key going on is no new writer, and its number stays as it was. One placing what is placed already
// counts for nothing.
//
// The writer passes the writing on itself (`passes`): a checkpoint of its that names another signing key makes that
// key the chain's next writer from there, where the key is a device's of the owner's as the policy stands at its end.
// It may place what the writer holds too. Nothing is appointed after it and no term is open between: one device
// writes before it and one after, so two of the owner's devices never each take the writing up apart.
//
// At a fork (readChain, its end): a branch whose writer's key its owner has signed out since (by their identity's
// word, anywhere on record) after every other; then the branch with the most writers appointed, then the longest,
// then the least ID. A recovery, a handover, a term the writer ended are each followed by the next
// appointment, which goes on over a branch the writer of before writes beside it (and that writer's key alone
// cannot outnumber it: ending its term and taking it again adds nothing to its number; two keys that were both the
// owner's can, each appointed after the other, which is fraud and a fork's to answer). A key signed out that writes a
// branch of its own from the top, however long, is read after the writer's (the third full audit). Two branches with as many, that end
// with two owners, are a dispute (`dispute`): every device reads the same one, and the people settle it, by the next
// appointment (or the workspace claimed again, if need be). Two with as many and one owner are none: two devices of
// theirs each became the writer while apart (each opening after an update, or left after a lost writer), one is read,
// and what the other placed is placed again. A checkpoint placing a record this device does not hold ends the chain
// here until it comes, or until another device of the owner's is made the writer beside it. The state a checkpoint
// says is a check and no more: one this device works out otherwise is followed all the same, and said (`disagrees`).
// Every device reads, and every device holding the same records reads the same order.
import type { Policy } from './policy.js';
import { checkpointId, policyEntry, type MemberRecord } from './records.js';
import { isEntry, isNote, logKey, saysNothing } from './log.js';

export interface Checkpoint {
  /** Its ID: the hash of what it says (checkpointId); the record's `subject`, what the next names as `previous`. */
  id: string;
  previous: string | null;
  /** The records it places after `previous`, in order, each by its key (recordKey). */
  placed: string[];
  /**
   * What it says the log makes up to its last place (log.ts, logState): a device that works out another says so (1013).
   * A check and no part of what a checkpoint must say: one that says none is read all the same, so a later version
   * may say another kind of state, or none, with no change of protocol.
   */
  state?: string;
  /** The signing key it was said with: the key a record of it names and is signed by (0940). */
  signers: string[];
  /** It makes its signing key the chain's n-th writer (its ID says so, and the key). */
  appoints?: number;
  /** Said by the writer: the signing key it makes the next writer (its ID says so). */
  passes?: string;
}

export { checkpointId };

/**
 * The checkpoints among `records` of this workspace, those saying the same (the same ID) as one, each with the signing
 * keys it was said with. One that names no signing key is none. One made before the log began again (1013) appoints
 * no writer, and a chain begins only with a checkpoint that does (readChain): none of before is read.
 */
export function checkpointsOf(records: readonly MemberRecord[], workspace: string): Checkpoint[] {
  const byId = new Map<string, Checkpoint>();
  for (const r of records) {
    if (r.kind !== 'checkpoint' || r.workspace !== workspace || !r.placed || !r.signer) continue;
    const previous = r.previous ?? null;
    // One whose ID is not what it says: no checkpoint (made by hand).
    if (r.subject !== checkpointId(previous, r.placed, r.state, r.n !== undefined ? { n: r.n, key: r.signer } : undefined, r.writer)) continue;
    // One that both appoints its own key and passes the writing on says neither.
    if (r.n !== undefined && r.writer !== undefined) continue;
    let c = byId.get(r.subject);
    if (!c) byId.set(r.subject, (c = { id: r.subject, previous, placed: r.placed, ...(r.state ? { state: r.state } : {}), signers: [], ...(r.n !== undefined ? { appoints: r.n } : {}), ...(r.writer !== undefined ? { passes: r.writer } : {}) }));
    if (!c.signers.includes(r.signer)) c.signers.push(r.signer);
  }
  return [...byId.values()];
}

/**
 * What a chain is read by (recordOrder gives it; policyOrder.ts, judgeFor): the policy the log makes over what a chain
 * places, as the whole log is read (log.ts, policyByLog: one judge of both); and whose a signing key is there.
 */
export interface ChainJudge {
  /**
   * The policy as the log makes it over what a chain places (`keys`, in its order) and nothing after (log.ts,
   * policyByLog).
   */
  policy(keys: readonly string[]): Policy;
  /**
   * Whether a signing key is, or ever was, this person's: stated by their identity as a device's (1052; no place in
   * the chain is asked, so every device answers alike). Who a checkpoint may appoint the writer: a device of the
   * owner's, where its key is not signed out as the records held say (`cut`).
   */
  is(key: string, person: string): boolean;
  /**
   * Whether this device works out the state a checkpoint says, over what the chain places up to its last place
   * (`keys`; log.ts, logState). Asked of the last checkpoint of the chain read alone; one it reads otherwise is
   * followed and said (Chain.disagrees). None: nothing is asked (a test's judge).
   */
  agrees?(c: Checkpoint, keys: readonly string[]): boolean;
  /**
   * Whether a signing key could be any owner's at all (P-3 of the audit of 20 December): the genesis's owner's, or that
   * of someone a handover on record names, made by a key of one who could be (possibleOwners). A checkpoint said by no
   * such key is passed over before anything is judged for it. None: every key could be (a test's judge).
   */
  mayWrite?(key: string): boolean;
  /**
   * Whether a signing key is no longer anyone's who could own the workspace, by their identity's word over all the
   * records held, placed by this chain or not (revoked, or left behind by a recovery): a branch whose writer's key is
   * so is read after every other (readChain, its end). None: no key is (a test's judge).
   */
  cut?(key: string): boolean;
}

export interface Chain {
  /** The chain read, first to last. */
  chain: Checkpoint[];
  /** Who owns the workspace as the policy stands at the chain's end: whose device may be appointed the next writer (checkpointing.ts). */
  owner: string | null;
  /** The writer at the chain's end, a signing key; none with no chain. */
  writer: string | null;
  /** How many writers the chain has had, one after another: the next appointed is one more, but the writer's own key going on after its term ended, which keeps the number. */
  appointed: number;
  /** The writer's term has ended, by a handover placed, its own key placed as cut, or its own word: only a checkpoint that appoints goes on. */
  open: boolean;
  /** It ended by the writer's own word (a checkpoint of its that places nothing): that device takes no term again unless asked (checkpointing.ts). */
  ended: boolean;
  /** Another branch held has as many writers appointed and ends with another owner: read the same by every device, the people's to settle. Only in a log of before 1052 (below). */
  dispute: boolean;
  /** What it places, by key (log.ts, logKey), in its order: the settled part of the log. */
  keys: string[];
  /**
   * The handovers it makes final (0942), in its order: each an `owner` operation that counted as the policy stood at
   * the end of the checkpoint that placed it, over what the chain had placed till then and nothing after. Each ended
   * its writer's term.
   */
  final: string[];
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends before it until it comes. */
  waitingFor: string | null;
  /**
   * The chain's last checkpoint, where this device works out another state than it says (1013): the two read the log
   * differently, as two versions might. Followed all the same: a device that stopped there read its own order of
   * everything after, further from the others' than the chain's.
   */
  disagrees: string[];
}

/**
 * Whether an operation placed could change who may write the next checkpoint (the policy judged again after it:
 * readChain): who owns the workspace, or a key dropped (0931).
 */
// TRANSITION(1052, until 0.41): a handover as an operation (`owner`) among them, read for a log of before.
const changesWriter = (r: MemberRecord) => r.kind === 'policy' && (policyEntry(r).op.t === 'genesis' || r.op?.t === 'owner' || r.op?.t === 'drop');

/** Whether an operation placed drops the writer's key. */
const cutsKey = (r: MemberRecord, writer: string) => r.kind === 'policy' && r.op?.t === 'drop' && r.op.key === writer;

/**
 * The chain as the checkpoints held say it, over the records held (`held`, by recordKey): of the valid chains from the
 * start, one whose writer's key is not signed out before one whose is, then the one with the most writers appointed, then the longest, then the one whose first differing checkpoint has
 * the least ID. Which checkpoints count is said at the top of this file. The policy is judged for it only where a
 * checkpoint appoints, or places a handover.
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
  // `writer`: the writer at its end, and `n` how many the chain has had; `final`: the handovers it places that count
  // at its end, and `open`: one has ended the writer's term.
  interface Step { c: Checkpoint | null; records: MemberRecord[]; writer: string | null; n: number; open: boolean; ended: boolean; final: string[]; before: Step | null; after: Policy | null }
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
    if (s.before?.c) return (s.after = judge.policy(keys));
    // What a log of before 1052 placed of devices says nothing (log.ts): the same policy with it or without.
    const key = keys.filter((k) => !saysNothing(k)).join('\0');
    let p = firsts.get(key);
    if (!p) firsts.set(key, (p = judge.policy(keys)));
    return (s.after = p);
  };
  // What the path walked so far has placed.
  const onPath = new Set<string>();
  const ends: { step: Step; waitingFor: string | null }[] = [];
  // Depth first, with a stack of its own (a chain may be long), each step's places on the path while it is walked.
  interface Frame { step: Step; children: Checkpoint[]; i: number; went: boolean }
  const root: Step = { c: null, records: [], writer: null, n: 0, open: false, ended: false, final: [], before: null, after: null };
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
    // A record placed already on this path: no checkpoint.
    if (c.placed.some((k) => onPath.has(k))) continue;
    // By the writer's key; or it appoints the next, another key than a writer's whose term stands. The writer's own
    // key going on after its term ended is no new writer and keeps its number (the audit of 24 December: a key alone
    // ended its term and appointed itself again, as often as it took to outnumber the branch that had cut it).
    if (c.appoints === undefined ? step.open || !step.writer || !c.signers.includes(step.writer) : c.appoints !== (c.signers[0] === step.writer ? step.n : step.n + 1) || (c.signers[0] === step.writer && !step.open)) continue;
    // The operations it places (a note is no record's; nor what a log of before 1052 placed of devices: log.ts).
    const records = c.placed.filter((k) => !isNote(k) && !saysNothing(k)).map((k) => held.get(k));
    const missing = c.placed.find((k) => !isNote(k) && !saysNothing(k) && !held.has(k));
    if (missing !== undefined) {
      // Waited for only where it could count once the record comes: the writer's; or one that appoints a key that is
      // the owner's as the chain stands before it and not signed out as the records held say, and the first always. Else it is passed over: a key of the owner's since revoked, or of an owner of before,
      // naming a record no one holds after the chain's last, stopped the writer for good.
      const before = step.c ? judged(step) : null;
      const could = c.appoints === undefined || !before || c.signers.some((k) => !!before.owner && judge.is(k, before.owner) && !before.out.keys.has(k) && !judge.cut?.(k));
      if (could) {
        ends.push({ step, waitingFor: missing });
        top.went = true;
      }
      continue;
    }
    const placed = (records as MemberRecord[]).filter(isEntry);
    const next: Step = { c, records: placed, writer: step.writer, n: step.n, open: false, ended: false, final: [], before: step, after: null };
    if (c.appoints !== undefined) {
      // Whom it may appoint: a device of the owner's, by the policy at the end of the one before it (the first: over
      // its own places), its key one their identity ever stated, and dropped by nothing before it.
      const policy = step.c ? judged(step) : judged(next);
      const key = c.signers[0]!;
      if (!policy.owner || !judge.is(key, policy.owner) || policy.out.keys.has(key)) continue;
      // And only where there is no writer to go on: its term ended before this, or its key is signed out or left
      // behind by its identity's own word, as the records held say (1052). Else a second writer, appointed while
      // the first was away, put out what the first had settled meanwhile (the review of 24 December). Not by a drop
      // of the writer's key this places: any key of the owner's can make one, and a key signed out dropped the
      // writer's and appointed itself (the second full audit). A drop ends a writer's term where the writer places it.
      if (step.writer && !step.open && !judge.cut?.(step.writer)) continue;
      next.writer = key;
      next.n = c.appoints;
    }
    // The same policy after it as before, unless it places what could change who owns the workspace (changesWriter).
    if (step.c && !next.records.some(changesWriter)) next.after = step.after;
    // The handovers it places that count at its end (0942): each ends its writer's term.
    // TRANSITION(1052, until 0.41): a handover made as an operation, in a log of before: since 1050 the owner is fixed for a log.
    const handovers = placed.filter((r) => r.kind === 'policy' && r.op?.t === 'owner');
    if (handovers.length) {
      const counted = judged(next).counted;
      next.final = handovers.map((r) => r.subject).filter((id) => counted.has(id));
    }
    // Its writer's term ends where its key is no longer a device's of the owner's: the workspace handed on, its key dropped.
    if (next.writer && (handovers.length || placed.some((r) => cutsKey(r, next.writer!)))) {
      const policy = judged(next);
      next.open = !policy.owner || policy.out.keys.has(next.writer) || !judge.is(next.writer, policy.owner);
    }
    // Its own key noted by it (1052: the device told it is signed out says so itself): nothing more of its counts.
    if (next.writer && c.placed.includes(`o:${next.writer}`)) next.open = true;
    // The writer's own word: nothing placed, no one appointed.
    if (!c.placed.length && c.appoints === undefined && c.passes === undefined) next.open = next.ended = true;
    // The writing passed on by the writer, its term standing: the key it names is the writer from here, where it is
    // a device's of the owner's as the policy stands at this checkpoint's end, and dropped by nothing. Else it is no
    // checkpoint. Whether that key is signed out since is not asked here (each device would answer by what it has
    // heard): its term is one a device of the owner's may be appointed over, as any signed-out writer's.
    if (c.passes !== undefined) {
      const policy = judged(next);
      if (next.open || !next.writer || c.passes === next.writer || !policy.owner || !judge.is(c.passes, policy.owner) || policy.out.keys.has(c.passes)) continue;
      next.writer = c.passes;
      next.n = step.n + 1;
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
  // Which chain is read, of the branches held: a function of the set of them, whatever order the records came in.
  const paths = new Map(ends.map((e) => [e, stepsOf(e.step)]));
  // First, a branch whose writer's key its owner has signed out goes last, wherever that is on record (the third full
  // audit: a key signed out that was never the writer wrote a first checkpoint of its own, over places from before
  // its cut, and as many after as made its branch the longer; with one writer each, the longer was read). The one
  // thing asked of records a branch does not place: the owner's word on their own key, which no branch can unsay.
  const gone = new Map<string, boolean>();
  const cut = (e: { step: Step }): number => {
    const k = e.step.writer;
    if (!k || !judge.cut) return 0;
    let is = gone.get(k);
    if (is === undefined) gone.set(k, (is = judge.cut(k)));
    return is ? 1 : 0;
  };
  const left = [...ends].sort((a, b) => {
    const [x, y] = [paths.get(a)!, paths.get(b)!];
    return cut(a) - cut(b) || b.step.n - a.step.n || y.length - x.length || compareIds(x.map((st) => st.c!.id), y.map((st) => st.c!.id)) || compareIds([a.waitingFor ?? ''], [b.waitingFor ?? '']);
  });
  const best = left[0] ?? { step: root, waitingFor: null };
  const keys = keysOf(best.step);
  const last = best.step.c;
  return {
    chain: stepsOf(best.step).map((st) => st.c!), owner: last ? judged(best.step).owner : null, writer: best.step.writer, appointed: best.step.n, open: best.step.open, ended: best.step.ended,
    // TRANSITION(1052, until 0.41): two owners in one log come only of a handover made as an operation, in a log of before: since, an owner is one log's.
    dispute: !!last && left.some((e) => (e.step.open || !best.step.open) && e.step.n === best.step.n && e.step.writer !== best.step.writer && !!e.step.c && judged(e.step).owner !== judged(best.step).owner),
    keys, final: finalOf(best.step), waitingFor: best.waitingFor,
    disagrees: last && judge.agrees && !judge.agrees(last, keys) ? [last.id] : [],
  };
}

function compareIds(a: string[], b: string[]): number {
  for (let i = 0; i < a.length && i < b.length; i++) {
    if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  }
  return 0;
}

/** What a checkpoint says (what the writer writes next, checkpointing.ts): after which, what it places, the state the log makes up to there, and whom it appoints the writer, if it does. */
export interface CheckpointSaid {
  /** The signing key the writer makes the next writer, where it passes the writing on. */
  passes?: string;
  previous: string | null;
  placed: string[];
  state: string;
  appoints?: { n: number; key: string };
}

/**
 * What the writer would write next: the tail up to the first entry naming a record not held (`settles`; all of it in one, as
 * one that appoints must place what lets it, wherever in the tail that falls), after the last checkpoint of the chain; null where nothing may be placed, or the
 * chain waits for a record not held. `appoints`: it makes this key the next writer, and may then
 * write beside a checkpoint the chain waits at (the writer's, naming a record that does not come).
 * `stateAfter`: the state the log makes with these placed too (recordOrder gives it); none: a test's reading, whose
 * judge asks for none.
 */
export function nextCheckpoint(read: { chain: readonly Checkpoint[]; tail: readonly MemberRecord[]; notes?: readonly string[]; settles?: number; waitingFor: string | null; appointed?: number; writer?: string | null; stateAfter?: (placed: readonly string[]) => string }, appoints?: string): CheckpointSaid | null {
  const settles = read.settles ?? read.tail.length;
  if (!appoints && (read.waitingFor || (!settles && !read.notes?.length))) return null;
  const last = read.chain.length ? read.chain[read.chain.length - 1]! : null;
  const placed = [...read.tail.slice(0, settles).map(logKey), ...(read.notes ?? [])];
  return { previous: last?.id ?? null, placed, state: read.stateAfter?.(placed) ?? NO_STATE, ...(appoints ? { appoints: { n: (read.appointed ?? 0) + (read.appointed && read.writer === appoints ? 0 : 1), key: appoints } } : {}) };
}

/** A state that says nothing, where none is asked for (a test's judge). */
export const NO_STATE = '0'.repeat(64);

/**
 * The checkpoints among `records` from before the log began again (1013), each record by its ID and who passed it on: those naming no signing key, and those
 * that say no state, appoint no writer and follow none that does either (a chain of the new form begins with one
 * that appoints, so one of its that says no state, as a later version may, is not taken for one of before).
 */
export function checkpointsBefore(records: readonly MemberRecord[]): Set<string> {
  const byId = new Map(records.filter((r) => r.kind === 'checkpoint').map((r) => [r.subject, r]));
  const now = (r: MemberRecord | undefined): boolean => {
    for (const seen = new Set<string>(); r && !seen.has(r.subject); r = r.previous ? byId.get(r.previous) : undefined) {
      if (r.state || r.n !== undefined) return true;
      seen.add(r.subject);
    }
    return false;
  };
  return new Set(records.filter((r) => r.kind === 'checkpoint' && (!r.signer || !now(r))).map((r) => `${r.subject}\0${r.by}`));
}
