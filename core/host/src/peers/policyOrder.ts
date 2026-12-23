// The workspace's log as the records held make it (1013; log.ts): the chain of the owner's checkpoints read
// (checkpoints.ts), what it places and what is not placed yet in the one order, and the policy read from it. Pure: the
// same records give every device the same log, and the same policy.
import { claimants, identitiesOf, personOfKey, whoOf, type Who } from './who.js';
import type { IdentityState } from './kel.js';
import type { Policy } from './policy.js';
import { claimOf, policyEntry, type MemberRecord, type RecordKind } from './records.js';
import { PLACED_KINDS, checkpointsOf, readChain, type Base, type Checkpoint, type ChainJudge } from './checkpoints.js';
import type { SaidState } from './judging.js';
import { LOG_KINDS, logKey, logOrder, logState, logStateOf, policyByLog } from './log.js';

/** The records the policy is read from: the log's (log.ts, LOG_KINDS), and the key each device signs with. */
export const ORDERED_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs']);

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

/** The policy as the records make it with no checkpoint counting (log.ts), from what it begins with (pinIn). */
export const policyOf = (records: MemberRecord[], workspace: string): Policy => policyByLog(logOrder(records, workspace, []).order, workspace, pinIn(records, workspace));

export interface SettledRecords {
  /** The log (log.ts, logOrder): the records in the one order, what the chain places and then the tail. */
  order: MemberRecord[];
  /** The chain of checkpoints read (checkpoints.ts), first to last; none where no checkpoint is on record, or none counts. */
  chain: Checkpoint[];
  /** What the chain places, by key (log.ts, logKey), in its order: settled. */
  keys: string[];
  /** The records it places (a claim's statements not among them), in its order. */
  placed: MemberRecord[];
  /** Every claim on a signing key in the log (records.ts, claimKey), in its order: of several identities' on one key, the first stands (who.ts, standing). */
  claims: string[];
  /** The handovers the chain places that counted, in its order: the last of them what this device keeps as followed (Identity), and reads no chain without. */
  final: string[];
  /** What is held and not placed, in the order the next checkpoint would place it: one record for each entry (a claim's: a statement that makes it). */
  tail: MemberRecord[];
  /** How many of the tail a checkpoint may place now: those before the first that names a record not held here. */
  settles: number;
  /** The record not held that the first of the tail not settling names, if any (Health: settling waits for it). */
  tailWaitsFor: string | null;
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends there until it comes. */
  waitingFor: string | null;
  /** No chain held places the handover this device followed, so none is read. Joining again by a link mends it (Health says so). */
  lacksHandover: boolean;
  /** Who owns the workspace at the chain's end (readChain): whose device may write the next checkpoint; none with no chain. */
  owner: string | null;
  /** Checkpoints by the owner's device whose state this device works out otherwise (1013; readChain): not followed. */
  disagrees: string[];
  /** The last state said in full by a checkpoint of the chain this device agreed with (1013), with the operations it covers: what the log after it is judged from; null, from the genesis. */
  base: SaidState | null;
  /** The state the log makes with these placed after the chain (log.ts, logState): what the next checkpoint says (nextCheckpoint). */
  stateAfter(placed: readonly string[]): string;
  /** That state in full (judging.ts, stateSaid), where the next checkpoint is to say it; else undefined. */
  fullAfter(placed: readonly string[]): string | undefined;
}


/** After how many entries placed since the last state said in full a checkpoint says it again (1013). */
export const FULL_EVERY = 200;

/** A chain's base as the judging takes it up (judging.ts, evaluateFrom): the state, and the operations among the first `count` places. */
export const saidBy = (keys: readonly string[], base: Base | null | undefined): SaidState | undefined =>
  (base ? { state: base.state, covered: new Set(keys.slice(0, base.count).filter((k) => k.startsWith('p:')).map((k) => k.slice(2))) } : undefined);

/**
 * The workspace's log as the records held make it (1013; log.ts): what the chain of the owner's checkpoints places, in
 * its order, then what is not placed yet. No checkpoint counts without a `pin`. `judge`: what reads the chain, for a
 * test (else the records', judgeFor). `handover`: the latest handover this device followed: only a chain that places it is read.
 * `agreed`: the checkpoints whose state the reader has worked out and found as said, kept between readings.
 */
export function recordOrder(records: readonly MemberRecord[], workspace: string, pin: string | null, judge?: ChainJudge, handover: string | null = null, agreed?: Set<string>): SettledRecords {
  const mine = records.filter((r) => r.workspace === workspace && ORDERED_KINDS.has(r.kind));
  const checkpoints = pin ? checkpointsOf(records, workspace) : [];
  // What a checkpoint may place and is held: each record by its key, and each claim by a statement that makes it.
  const held = new Map(mine.filter((r) => PLACED_KINDS.has(r.kind) || r.kind === 'vouch').map((r) => [logKey(r), r]));
  const read = pin && (checkpoints.length || handover) ? readChain(held, checkpoints, judge ?? judgeFor(mine, workspace, pin, agreed), handover) : { chain: [], owner: null, keys: [], base: null, final: [], waitingFor: null, disagrees: [] };
  const from = saidBy(read.keys, read.base);
  const log = logOrder(mine, workspace, read.keys);
  const one = new Map<string, MemberRecord>();
  const claims: string[] = [];
  for (const r of log.order) {
    if (!LOG_KINDS.has(r.kind)) continue;
    const key = logKey(r);
    if (!one.has(key)) {
      one.set(key, r);
      if (r.kind === 'vouch') claims.push(key);
    }
  }
  return {
    order: log.order, chain: read.chain, owner: read.owner, keys: read.keys, placed: read.keys.map((k) => held.get(k)).filter((x): x is MemberRecord => !!x && x.kind !== 'vouch'), claims, final: read.final,
    tail: log.tail.map((k) => one.get(k)).filter((r): r is MemberRecord => !!r), settles: log.settles, tailWaitsFor: log.waitsFor,
    waitingFor: read.waitingFor ?? log.lacks,
    lacksHandover: !!handover && !read.chain.length && read.waitingFor === `p:${handover}`,
    disagrees: read.disagrees,
    base: from ?? null,
    stateAfter: (placed) => stateAt(mine, workspace, pin, [...read.keys, ...placed], from),
    // The first checkpoint says the state in full, and one does again once FULL_EVERY entries are placed since the last.
    fullAfter: (placed) => (!read.chain.length || read.keys.length + placed.length - (read.base?.count ?? 0) >= FULL_EVERY
      ? policyByLog(logOrder(mine, workspace, [...read.keys, ...placed], false).order, workspace, pin, from).said() : undefined),
  };
}

/** The state the log makes over what a chain places (`keys`, in its order) and nothing after (log.ts, logState). */
export const stateAt = (records: readonly MemberRecord[], workspace: string, pin: string | null, keys: readonly string[], from?: SaidState): string =>
  logState(logOrder(records, workspace, keys, false).order, workspace, pin, from);

/**
 * The state a checkpoint after `previous` placing `placed` says, as the records make it: for one made by hand (a test's),
 * its chain followed back by the checkpoints on record, none of them judged.
 */
export function stateSaid(records: readonly MemberRecord[], workspace: string, pin: string | null, previous: string | null, placed: readonly string[]): string {
  const byId = new Map(records.filter((r) => r.kind === 'checkpoint' && r.workspace === workspace).map((r) => [r.subject, r]));
  const keys: string[][] = [[...placed]];
  for (let at = previous ? byId.get(previous) : undefined; at; at = at.previous ? byId.get(at.previous) : undefined) keys.push(at.placed ?? []);
  return stateAt(records.filter((r) => ORDERED_KINDS.has(r.kind)), workspace, pin, keys.reverse().flat());
}

/** The policy as the log read makes it (log.ts, policyByLog). */
export const policyRead = (read: Pick<SettledRecords, 'order'> & { base?: SaidState | null }, workspace: string, pin: string | null): Policy => policyByLog(read.order, workspace, pin, read.base ?? undefined);

/** What the chain is read by (readChain), from the records held: the log over what a chain places, and who is who by it. */
export function judgeFor(mine: MemberRecord[], workspace: string, pin: string | null, agreed?: Set<string>): ChainJudge {
  const placedOnly = (keys: readonly string[]) => logOrder(mine, workspace, keys, false).order;
  // Who is who as all the records held say, by one identity's claim on a key alone (0939): a second identity's claim
  // on the owner's key (whoever holds the key can make one) ends no checkpoint it wrote, and what could write one
  // waits on no order of claims, which the chain itself gives.
  let ids: Map<string, IdentityState> | undefined;
  let whole: Who | undefined;
  let claimed: Map<string, Set<string>> | undefined;
  const views = new Map<string, Who>();
  const view = (key: string, person: string): Who => {
    ids ??= identitiesOf(mine);
    if (((claimed ??= claimants(mine)).get(key)?.size ?? 0) < 2) return (whole ??= whoOf(mine, ids));
    const k = `${person}\0${key}`;
    let w = views.get(k);
    if (!w) views.set(k, (w = whoOf(mine.filter((r) => ((r.kind === 'vouch' || r.kind === 'revoke-key') && r.subject === key ? r.person === person : true)), ids)));
    return w;
  };
  const holds = (key: string, person: string) => personOfKey(view(key, person), key) === person;
  // Who is who at the end of the last places asked about: a chain is walked one checkpoint at a time.
  let last: { keys: string; who: Who } | undefined;
  let owners: string[] | undefined;
  const whoAt = (keys: readonly string[]): Who => {
    const k = keys.join('\0');
    if (last?.keys !== k) {
      const order = placedOnly(keys);
      last = { keys: k, who: whoOf(order, identitiesOf(order)) };
    }
    return last.who;
  };
  return {
    mayWrite: (key) => (owners ??= [...possibleOwners(mine, workspace, pin, holds)]).some((p) => holds(key, p)),
    policy: (keys, base) => policyByLog(placedOnly(keys), workspace, pin, saidBy(keys, base)),
    is: (keys, key, person) => whoAt(keys).personOf.get(key)?.key === person,
    holds,
    // Worked out once for each checkpoint (`agreed`, kept by whoever reads again and again: Identity): its ID says
    // all before it and its state, and what it places is placed by key, so one agreed with stays so.
    agrees: (c, keys, base) => {
      if (agreed?.has(c.id)) return true;
      // And the state it says in full, where it says one, is the one this device works out: the hash is of it.
      const mine = logStateOf(placedOnly(keys), workspace, pin, saidBy(keys, base));
      const same = c.state === mine.state && (c.full === undefined || c.full === mine.said);
      if (same) agreed?.add(c.id);
      return same;
    },
    matters: (claim) => (claimed ??= claimants(mine)).has(claimOf(claim)?.key ?? ''),
    cutAt: (keys, key) => {
      const w = whoAt(keys);
      return !w.personOf.has(key) && w.cut.has(key);
    },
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

/** The log with no checkpoint counting (a device judging with none, or before it is pinned). */
export const movingOrder = (records: readonly MemberRecord[], workspace: string): MemberRecord[] => logOrder(records.filter((r) => ORDERED_KINDS.has(r.kind)), workspace, []).order;
