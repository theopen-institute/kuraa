// The policy's records in one order (0504, 0903): which records the order holds, and the order every device reads them
// in: who is who first, then what the chain of checkpoints places (checkpoints.ts), then what is held and not placed
// yet. Pure: the same records give every device the same order, and the same policy from it (who.ts, policyInOrder).
import { claimants, identitiesOf, personOfKey, policyInOrder, revocationsCounting, standing, whoOf, type Who } from './who.js';
import type { Policy } from './policy.js';
import { eventHash, vouchCounts, type IdentityState, type KeyEvent } from './kel.js';
import { linearOrder } from './judging.js';
import { byIdentity } from './policyOps.js';
import { MOST_PLACED, claimKey, claimOf, policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import { PLACED_KINDS, checkpointsOf, readChain, type Checkpoint, type ChainJudge } from './checkpoints.js';
import { latestEach } from './recordIndex.js';

/**
 * The records the order holds: the policy's operations, and who is who as it reads them. TRANSITION(0916, until 0.36):
 * the marks that a secret was made (`rekey`, 0517) from before, placed still where a checkpoint placed them. Never a
 * secret itself: since 0916 the removal carries it (workspaceSecret.ts).
 */
export const ORDERED_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs', 'rekey']);

/**
 * What an order begins its policy with: the genesis in it. TRANSITION(0915, until 0.36): a workspace from before holds
 * a genesis of the old form and the start its devices followed, its genesis now (readEntry): the start of the least ID
 * from the first genesis, else that genesis.
 */
export function pinIn(records: MemberRecord[], workspace: string): string | null {
  const ops = records.filter((r) => r.kind === 'policy' && r.workspace === workspace);
  const genesis = ops.find((r) => r.op?.t === 'genesis')?.subject ?? null;
  if (!genesis) return null;
  const starts = ops.filter((r) => r.op?.t === 'start' && r.op.from === genesis).map((r) => r.subject).sort();
  return starts[0] ?? genesis;
}

/** The policy as the records in one order make it (who.ts, policyInOrder), from what it begins with (pinIn). */
export const policyOf = (records: MemberRecord[], workspace: string): Policy => policyInOrder(records, workspace, pinIn(records, workspace));

export interface SettledRecords {
  /** Every record of the order's kinds (ORDERED_KINDS), in the one order: who is who first, then the chain's places, then the tail. */
  order: MemberRecord[];
  /** The chain of checkpoints read (checkpoints.ts), first to last; none where no checkpoint is on record, or none counts. */
  chain: Checkpoint[];
  /** The records the chain places, in its order: settled. */
  placed: MemberRecord[];
  /**
   * The claims on signing keys the chain places (0939; records.ts, claimKey), in its order: of several identities'
   * on one key, the first stands, and the others' statements for it are not in `order` (who.ts, standing).
   */
  claims: string[];
  /**
   * The handovers the chain makes final (0942; readChain), in its order: what the policy is worked out with
   * (policyInOrder's `final`), and the last of them what this device keeps as followed (Identity).
   */
  final: string[];
  /**
   * What is held and not placed, in the order the next checkpoint would place it: a statement for each claim on a
   * signing key not placed, as they came here, then the records of the placed kinds.
   */
  tail: MemberRecord[];
  /**
   * How many of the tail a checkpoint may place now: those before the first that names a record not held here (an
   * operation's parent, what a revocation's maker had seen). Placed meanwhile, it would stay where it fell only for
   * lacking that record: a revocation before what its maker had seen, cutting it for good.
   */
  settles: number;
  /** The record not held that the first of the tail not settling names, if any (Health: settling waits for it). */
  tailWaitsFor: string | null;
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends there until it comes. */
  waitingFor: string | null;
  /**
   * No chain held makes final the handover this device followed (0942), so none is read: it followed a chain it no
   * longer holds, or the wrong one first. Joining again by a link mends it (0945: Health says so).
   */
  lacksHandover: boolean;
  /** Who owns the workspace at the chain's end (readChain): whose device may write the next checkpoint; none with no chain. */
  owner: string | null;
}

/**
 * The records in the one order every device reads (0903): who is who first (`signs`, `vouch`, `key-event`), then what
 * the chain of checkpoints places, in its order, then the tail: the operations not placed, parents first then by ID
 * (linearOrder), each key revocation and each secret's mark not placed after the last operation its maker had seen,
 * so what counted counts (0708; a revocation that said none last, a mark that said none first), those after one
 * operation as they came here, so a mark made after a revocation stays after it (0517). Once placed, each stays where the owner's device placed
 * it: an operation that comes after a revocation is placed after it, and cut, as the base had it. An identity's
 * change that leaves keys behind (a recovery, 0702), and
 * its changes after it, go after the last operation its person's own revocations of those keys had seen, where each of
 * those keys has one, else last (0806): first, it would cut what those keys ever did, a recovered identity's founding
 * and every server and person its old devices let in among it. Each record once. No checkpoint counts without a `pin`.
 * `judge`: what reads the chain, for a test whose records say no one's (else the records', judgeFor). `handover`: the
 * latest handover this device followed (0942): only a chain that makes it final is read.
 */
export function recordOrder(records: readonly MemberRecord[], workspace: string, pin: string | null, judge?: ChainJudge, handover: string | null = null): SettledRecords {
  const mine = records.filter((r) => r.workspace === workspace && ORDERED_KINDS.has(r.kind));
  const checkpoints = pin ? checkpointsOf(records, workspace, signingKeyOf(mine)) : [];
  const held = new Map(mine.filter((r) => PLACED_KINDS.has(r.kind)).map((r) => [recordKey(r), r]));
  const by = judge ?? judgeFor(mine, workspace, pin);
  let read = pin && (checkpoints.length || handover) ? readChain(held, checkpoints, by, handover) : { chain: [], owner: null, placed: [], claims: [], final: [], waitingFor: null };
  // The handover this device followed counted when it followed it, as did those before it: where its giver recovered their
  // identity since, no chain would make it final, and nothing would settle here again. Read by what was known then (1012).
  const followed = handover && !read.chain.length ? held.get(`p:${handover}`)?.op : undefined;
  if (!judge && handover && followed?.t === 'owner' && byIdentity(followed)) read = readChain(held, checkpoints, judgeFor(mine, workspace, pin, followed.n), handover);
  const arranged = arrange(mine, read.placed, read.claims);
  return {
    ...arranged, settles: settlesWithRevocation(arranged.tail, arranged.settles, (r) => by.revokes(r)), chain: read.chain, owner: read.owner, placed: read.placed, claims: read.claims, final: read.final, waitingFor: read.waitingFor,
    // No chain held makes final the handover this device followed (readChain): it waits for that, not for a record.
    lacksHandover: !!handover && !read.chain.length && read.waitingFor === `p:${handover}`,
  };
}

/**
 * How many of the tail a checkpoint may place now, a handover never without its key's revocation (0945): a handover
 * placed by one checkpoint is final (0942), so one whose signing key its own person has revoked, the revocation in
 * the tail after it, is placed only in the checkpoint that places the revocation too, and counts or not as that
 * says (a stolen device's, which its revoker had not seen, does not). Where the revocation cannot be placed yet (it
 * names a record not held, or lies past what one checkpoint holds), the tail settles up to the handover and it waits.
 * The one case left as it was: the handover first in the tail and the revocation more than a checkpoint's worth
 * after it, which waiting would never mend.
 */
function settlesWithRevocation(tail: readonly MemberRecord[], settles: number, revokes: (r: MemberRecord) => boolean): number {
  const limit = Math.min(settles, MOST_PLACED);
  for (let i = 0; i < limit; i++) {
    const r = tail[i]!;
    if (r.kind !== 'policy' || r.op?.t !== 'owner' || !r.signer) continue;
    for (let j = limit; j < tail.length; j++) {
      const x = tail[j]!;
      if (x.kind !== 'revoke-key' || x.subject !== r.signer || !revokes(x)) continue;
      return i > 0 || j >= settles ? i : settles;
    }
  }
  return settles;
}

/** The policy as an order read makes it (who.ts, policyInOrder), its chain's handovers final (0942). */
export const policyRead = (read: Pick<SettledRecords, 'order' | 'final'>, workspace: string, pin: string | null): Policy => policyInOrder(read.order, workspace, pin, read.final);

/**
 * The records in the one order, `placed` settled in its order (recordOrder, after reading the chain), and the tail.
 * Of several identities' claims on one signing key, only the first of `claims` is in the order (who.ts, standing).
 */
function arrange(all: MemberRecord[], placed: MemberRecord[], claims: readonly string[]): Pick<SettledRecords, 'order' | 'tail' | 'settles' | 'tailWaitsFor'> {
  const mine = standing(all, claims);
  const placedKeys = new Set(placed.map(recordKey));
  const rest = mine.filter((r) => !placedKeys.has(recordKey(r)));
  const placedOps = placed.filter((r) => r.kind === 'policy');
  const ops = rest.filter((r) => r.kind === 'policy');
  const byId = new Map(ops.map((r) => [r.subject, r]));
  // The operations not placed, parents first (those placed counting as before them), then by ID.
  const linear = linearOrder([...placedOps, ...ops].map(policyEntry)).map((e) => byId.get(e.id)).filter((r): r is MemberRecord => !!r);
  // Of a part of the history (records just taken), those whose parents are not in it: after the parents it holds.
  const inOps = new Set([...placedOps, ...linear].map((r) => r.subject));
  for (let left = ops.filter((r) => !inOps.has(r.subject)); left.length; left = left.filter((r) => !inOps.has(r.subject))) {
    const ready = left.filter((r) => (r.parents ?? []).every((p) => inOps.has(p) || !byId.has(p)));
    for (const r of ready.length ? ready : left) {
      linear.push(r);
      inOps.add(r.subject);
    }
  }
  const place = new Map([...placedOps, ...linear].map((r, i) => [r.subject, i]));
  // What waits on a record not held, by what it waits on: an operation whose parent is not held, or waits (after the
  // others already, above); a revocation or a mark naming as seen an operation not held.
  const waits = new Map<MemberRecord, string>();
  for (const r of linear) {
    const missing = (r.parents ?? []).map((p) => (place.has(p) ? waits.get(byId.get(p)!) : p)).find((m) => m !== undefined);
    if (missing !== undefined) waits.set(r, missing);
  }
  // The key revocations and the secrets' marks not placed: each after the last operation its maker had seen, in the
  // tail (one whose heads are all placed first), those after the same operation as the records came here, so a mark
  // made after a revocation stays after it (0517); a revocation that said none last, a mark that said none (from before
  // 0903) first; one naming an operation not held after them all, cutting nothing by its place until it comes.
  const afterOp = new Map<number, MemberRecord[]>();
  const saidNone: MemberRecord[] = [];
  const marksFirst: MemberRecord[] = [];
  const waiting: MemberRecord[] = [];
  for (const r of rest) {
    if (r.kind !== 'revoke-key' && r.kind !== 'rekey') continue;
    if (r.policyHeads === undefined) {
      (r.kind === 'rekey' ? marksFirst : saidNone).push(r);
      continue;
    }
    const missing = r.policyHeads.find((h) => !place.has(h));
    if (missing !== undefined) {
      waiting.push(r);
      waits.set(r, missing);
      continue;
    }
    const at = Math.max(-1, ...r.policyHeads.map((h) => place.get(h)! - placedOps.length));
    afterOp.set(at, [...(afterOp.get(at) ?? []), r]);
  }
  const records = [...marksFirst, ...(afterOp.get(-1) ?? [])];
  linear.forEach((r, i) => records.push(r, ...(afterOp.get(i) ?? [])));
  records.push(...saidNone, ...waiting);
  // The claims on signing keys not placed (0939), each by a statement that makes it, as they came here: first, so the
  // owner's device places whose a key is before what the key signed.
  const claimed = new Set(claims);
  const unclaimed: MemberRecord[] = [];
  for (const r of rest) {
    if (r.kind !== 'vouch' || claimed.has(claimKey(r))) continue;
    claimed.add(claimKey(r));
    unclaimed.push(r);
  }
  const tail = [...unclaimed, ...records];
  const first = tail.findIndex((r) => waits.has(r));
  const settles = first < 0 ? tail.length : first;
  // An identity's changes that leave keys behind: after the last operation its own revocations of those keys had seen.
  const cuts = mine.filter((r) => r.kind === 'revoke-key');
  const after = new Map<number, MemberRecord[]>();
  const last: MemberRecord[] = [];
  const leaving = leavingBehind(mine);
  for (const [person, { changes, keys }] of leaving) {
    const own = cuts.filter((r) => r.person === person && keys.has(r.subject) && r.policyHeads !== undefined);
    // Where one of them names an operation not held, last too until it comes: first, it would cut all those keys did.
    if (!own.length || [...keys].some((k) => !own.some((r) => r.subject === k)) || own.some((r) => r.policyHeads!.some((h) => !place.has(h)))) {
      last.push(...changes);
      continue;
    }
    const at = Math.max(-1, ...own.flatMap((r) => r.policyHeads!.map((h) => place.get(h)!)));
    after.set(at, [...(after.get(at) ?? []), ...changes]);
  }
  const moved = new Set([...leaving.values()].flatMap((l) => l.changes));
  const out = [...rest.filter((r) => r.kind !== 'policy' && r.kind !== 'revoke-key' && r.kind !== 'rekey' && !moved.has(r)), ...(after.get(-1) ?? [])];
  for (const r of [...placed, ...records]) {
    out.push(r);
    if (r.kind === 'policy') out.push(...(after.get(place.get(r.subject)!) ?? []));
  }
  out.push(...last);
  return { order: out, tail, settles, tailWaitsFor: first < 0 ? null : waits.get(tail[first]!)! };
}

/**
 * What the chain is read by (readChain): the policy over what a chain places as the order would have it with nothing
 * more (who is who first, then those places: arrange), judged as the whole order is (policyInOrder); whose a signing
 * key is, as `records` say; whether they say it is cut; whether a revocation is its key's own person's. `followed`: how
 * many handovers this device knows counted (policyInOrder).
 */
export function judgeFor(mine: MemberRecord[], workspace: string, pin: string | null, followed = 0): ChainJudge {
  let ids: Map<string, IdentityState> | undefined;
  let who: Who | undefined;
  let counting: Set<MemberRecord> | undefined;
  let claimed: Map<string, Set<string>> | undefined;
  const identities = () => (ids ??= identitiesOf(mine));
  const by = (key: string) => (claimed ??= claimants(mine)).get(key);
  // Who is who by one identity's claim on a key alone (0939): whose device writes a checkpoint is its own identity's to
  // say, so a second identity's claim on the owner's key (whoever holds it can make one) ends no checkpoint it wrote,
  // and reading the chain waits on no order of claims, which the chain itself gives. A key one identity claims: as the
  // records say.
  const views = new Map<string, Who>();
  const view = (key: string, person: string): Who => {
    if ((by(key)?.size ?? 0) < 2) return (who ??= whoOf(mine, identities()));
    const k = `${person}\0${key}`;
    let w = views.get(k);
    if (!w) views.set(k, (w = whoOf(mine.filter((r) => (r.kind === 'vouch' || r.kind === 'revoke-key' ? r.subject === key && r.person === person : r.kind === 'policy' && r.signer === key)), identities())));
    return w;
  };
  const holds = (key: string, person: string) => personOfKey(view(key, person), key) === person;
  const unplaced = mine.filter((r) => !PLACED_KINDS.has(r.kind));
  let owners: string[] | undefined;
  return {
    mayWrite: (key) => (owners ??= [...possibleOwners(mine, workspace, pin, holds)]).some((p) => holds(key, p)),
    policy: (placed, claims, final) => policyInOrder(arrange([...unplaced, ...placed], placed, claims).order, workspace, pin, final, followed),
    holds,
    cut: (key) => [...(by(key) ?? [])].some((p) => !view(key, p).personOf.has(key) && view(key, p).cut.has(key)),
    contested: (claim) => (by(claimOf(claim)?.key ?? '')?.size ?? 0) > 1,
    // A revocation by the person whose the key is, or was, that counts by their identity's log: no one else's (0931).
    revokes: (r) => (counting ??= new Set(revocationsCounting(mine, identities()))).has(r) && holds(r.subject, r.person!),
  };
}

/**
 * Who could own the workspace at all, as the records hold them (P-3 of the audit of 20 December, 0974): the genesis's
 * owner, and whoever a handover on record names that a key of one of these signed, whether it counted or not. Only a
 * key of theirs could write a checkpoint that counts (readChain, ChainJudge.mayWrite), and a device of theirs a
 * checkpoint that is taken (records.ts, judge). A handover made by anyone else names no one: a member's own handover to
 * themselves, which counts nowhere, does not make their checkpoints worth judging. `holds`: whether a signing key is, or
 * was, a person's.
 */
export function possibleOwners(records: readonly MemberRecord[], workspace: string, pin: string | null, holds: (key: string, person: string) => boolean): Set<string> {
  const owners = new Set<string>();
  const handovers: MemberRecord[] = [];
  for (const r of records) {
    if (r.kind !== 'policy' || r.workspace !== workspace) continue;
    if (r.subject === pin) {
      const op = policyEntry(r).op;
      if (op.t === 'genesis') owners.add(op.state.owner);
    } else if (r.op?.t === 'owner') handovers.push(r);
  }
  for (let grew = owners.size > 0; grew;) {
    grew = false;
    for (const r of handovers) {
      const who = r.op?.t === 'owner' ? r.op.who : null;
      if (!who || owners.has(who) || ![...owners].some((p) => holds(r.signer!, p))) continue;
      owners.add(who);
      grew = true;
    }
  }
  return owners;
}

/** TRANSITION(0940, until 0.37): each device's signing key, as its latest `signs` among `records` says, for a checkpoint from before that names none (checkpointsOf; whoOf's, latestEach). */
function signingKeyOf(records: readonly MemberRecord[]): (device: string) => string | null {
  const latest = latestEach('signs', records);
  return (device) => latest.get(device)?.subject ?? null;
}

/** The order with no checkpoint counting (a device judging with none, or before it is pinned): recordOrder's. */
export const movingOrder = (records: readonly MemberRecord[], workspace: string): MemberRecord[] => recordOrder(records, workspace, null).order;

/**
 * Of each identity's changes on record, those from the first that leaves keys behind for good, with the keys they leave
 * behind (movingOrder). A key is left behind where no statement of it counts by the log so far (kel.ts, vouchCounts:
 * a recovery, 0702; a move listing fewer) and none counts again further on: a thief's move that a later recovery undid,
 * keeping the key (0801), leaves nothing behind, as its person never revokes a key that is still theirs, and the
 * changes would go last for good. The changes from where a key stopped that one of them gives back go with them, so
 * its word does not stop in the order where its identity's log gave it back (who.ts, policyInOrder).
 */
function leavingBehind(mine: MemberRecord[]): Map<string, { changes: MemberRecord[]; keys: Set<string> }> {
  const events = new Map<string, MemberRecord[]>();
  for (const r of mine) if (r.kind === 'key-event' && r.event) events.set(r.subject, [...(events.get(r.subject) ?? []), r]);
  const out = new Map<string, { changes: MemberRecord[]; keys: Set<string> }>();
  for (const [person, rs] of events) {
    const seq = (r: MemberRecord) => (r.event!.t === 'icp' ? 0 : r.event!.seq);
    const log = [...rs].sort((a, b) => seq(a) - seq(b));
    // The log as far as each of its events, as vouchCounts reads one: an event once, however many records hold it.
    const upTo: IdentityState[] = [];
    const seen = new Set<string>();
    const so: KeyEvent[] = [];
    for (const r of log) {
      const h = eventHash(r.event!);
      if (!seen.has(h)) so.push(r.event!);
      seen.add(h);
      upTo.push({ id: person, events: [...so], current: so.at(-1)!.key, disputed: false });
    }
    const signers = new Map<string, string[]>();
    for (const r of mine) if (r.kind === 'vouch' && r.person === person) signers.set(r.subject, [...(signers.get(r.subject) ?? []), r.personKey!]);
    const keys = new Set<string>();
    // Each place a key's word stopped and the place it started again (who.ts, policyInOrder's marks).
    const given: [number, number][] = [];
    let from = log.length;
    for (const [subject, by] of signers) {
      let counted = false;
      let stopped = -1;
      for (let i = 0; i < log.length; i++) {
        const now = by.some((k) => vouchCounts(upTo[i]!, k, subject));
        if (counted && !now && stopped < 0) stopped = i;
        else if (now && stopped >= 0) {
          given.push([stopped, i]);
          stopped = -1;
        }
        counted ||= now;
      }
      if (stopped < 0) continue;
      keys.add(subject);
      from = Math.min(from, stopped);
    }
    if (!keys.size) continue;
    for (let moved = true; moved; ) {
      moved = false;
      for (const [stop, start] of given) {
        if (stop < from && start >= from) {
          from = stop;
          moved = true;
        }
      }
    }
    out.set(person, { changes: log.slice(from), keys });
  }
  return out;
}
