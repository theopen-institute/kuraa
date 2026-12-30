// The workspace's log as the records held make it (1013; log.ts): the chain of the owner's checkpoints read
// (checkpoints.ts), what it places and what is not placed yet in the one order, and the policy read from it. Pure: the
// same records give every device the same log, and the same policy.
import { claimants, identitiesOf, personOfKey, whoOf, type Who } from './who.js';
import type { IdentityState } from './kel.js';
import type { Policy } from './policy.js';
import type { GenesisState } from './policyOps.js';
import { policyEntry, recordKey, type MemberRecord, type RecordKind } from './records.js';
import { goesOnFrom, lineOf } from './beginnings.js';
import { checkpointsOf, readChain, type Checkpoint, type ChainJudge } from './checkpoints.js';
import { isNote, isEntry, isSignOutPlaced, logOrder, logState, placesDevices, policyByLog, saysNothing } from './log.js';

/** The records the policy is read from: the log's operations (log.ts, isEntry), each person's own of their devices, and the key each device signs with. */
export const ORDERED_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs']);

/**
 * What an order begins its policy with: the genesis in it. TRANSITION(0915, until 0.39): a workspace from before holds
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

export interface SettledRecords {
  /** The log (log.ts, logOrder): the records in the one order, what the chain places and then the tail. */
  order: MemberRecord[];
  /** The chain of checkpoints read (checkpoints.ts), first to last; none where no checkpoint is on record, or none counts. */
  chain: Checkpoint[];
  /** What the chain places, by key (log.ts, logKey), in its order: settled. */
  keys: string[];
  /** The operations it places, in its order. */
  placed: MemberRecord[];
  /** The handovers the chain places that counted, in its order. */
  final: string[];
  /** The operations held and not placed, in the order the next checkpoint would place them. */
  tail: MemberRecord[];
  /** How many of the tail a checkpoint may place now: those before the first that names a record not held here. */
  settles: number;
  /** The record not held that the first of the tail not settling names, if any (Health: settling waits for it). */
  tailWaitsFor: string | null;
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends there until it comes. */
  waitingFor: string | null;
  /** Who owns the workspace at the chain's end (readChain): whose device may be appointed the next writer; none with no chain. */
  owner: string | null;
  /** The writer at the chain's end (readChain), a signing key; how many the chain has had; and whether a handover placed has ended its term. */
  writer: string | null;
  appointed: number;
  open: boolean;
  /** Its term ended by its own word (checkpoints.ts, Chain.ended). */
  ended: boolean;
  /** Another branch held has as many writers appointed and ends with another owner (checkpoints.ts, Chain.dispute). */
  dispute: boolean;
  /** When the chain's last checkpoint was written, as its record says (ms); none with no chain. */
  chainAt: number | null;
  /** The chain's last checkpoint, where this device works out another state than it says (1013; readChain): followed, and said. */
  disagrees: string[];
  /** The state the log makes with these placed after the chain (log.ts, logState): what the next checkpoint says (nextCheckpoint). */
  stateAfter(placed: readonly string[]): string;
  /** The keys the next checkpoint notes as signing nothing from there on (1052; log.ts, `o:`), after all the tail. */
  notes: readonly string[];
  /** The notes of keys the pinned genesis carries on from the log before it (1020, begunWith): placed before the chain's. */
  begun: string[];
}

/**
 * The workspace's log as the records held make it (1013; log.ts): what the chain of the owner's checkpoints places, in
 * its order, then what is not placed yet. No checkpoint counts without a `pin`.
 * `judge`: what reads the chain, for a test that counts what it asks (else the records', judgeFor).
 * `agreed`: the checkpoints whose state the reader has worked out and found as said, kept between readings while it runs.
 */
export function recordOrder(records: readonly MemberRecord[], workspace: string, pin: string | null, agreed?: Set<string>, judge?: ChainJudge): SettledRecords {
  const mine = records.filter((r) => r.workspace === workspace && ORDERED_KINDS.has(r.kind));
  // Its own log's alone: a device holds what is confirmed under other beginnings too, to know which to go to (elsewhere).
  const own = pin ? followsFrom(records, workspace, pin).checkpoints : new Set<string>();
  const checkpoints = pin ? checkpointsOf(records, workspace).filter((c) => own.has(c.id)) : [];
  // What a checkpoint may place and is held: each operation by its key. With the sign-outs a log of before 1052
  // places (log.ts, isSignOutPlaced).
  const held = new Map(mine.filter((r) => isEntry(r) || r.kind === 'revoke-key').map((r) => [recordKey(r), r]));
  const read = pin && checkpoints.length ? readChain(held, checkpoints, judge ?? judgeFor(mine, workspace, pin, agreed)) : { chain: [], owner: null, writer: null, appointed: 0, open: false, ended: false, dispute: false, keys: [], final: [], waitingFor: null, disagrees: [] };
  const lastId = read.chain.length ? read.chain[read.chain.length - 1]!.id : null;
  const lastAt = lastId ? records.filter((r) => r.kind === 'checkpoint' && r.subject === lastId).map((r) => r.at) : [];
  const before = begunWith(mine, workspace, pin);
  const log = logOrder(mine, workspace, [...before, ...read.keys], true, pin);
  return {
    order: log.order, chain: read.chain, owner: read.owner, writer: read.writer, appointed: read.appointed, open: read.open, ended: read.ended, dispute: read.dispute, chainAt: lastAt.length ? Math.min(...lastAt) : null, keys: read.keys, placed: read.keys.map((k) => held.get(k)).filter((x): x is MemberRecord => !!x && isEntry(x)), final: read.final,
    tail: log.tail.map((k) => held.get(k)).filter((r): r is MemberRecord => !!r), notes: log.tail.filter(isNote), settles: log.settles, tailWaitsFor: log.waitsFor,
    waitingFor: read.waitingFor ?? log.lacks,
    disagrees: read.disagrees,
    stateAfter: (placed) => stateAt(mine, workspace, pin, [...read.keys, ...placed]),
    begun: before,
  };
}

/**
 * The state the log makes over what a chain places (`keys`, in its order) and nothing after (log.ts, logState). `whole`:
 * null where something it places is not read here yet (a record, or its maker's statement for its key, not held).
 */
function stateAt(records: readonly MemberRecord[], workspace: string, pin: string | null, keys: readonly string[]): string;
function stateAt(records: readonly MemberRecord[], workspace: string, pin: string | null, keys: readonly string[], whole: true): string | null;
function stateAt(records: readonly MemberRecord[], workspace: string, pin: string | null, keys: readonly string[], whole?: true): string | null {
  const log = logOrder(records, workspace, [...begunWith(records, workspace, pin), ...keys], false);
  return whole && log.lacks ? null : logState(log.order, workspace, pin);
}

/**
 * The notes of keys the pinned genesis carries on from the log before it (1020: a genesis that goes on from another;
 * one made before 1052, what that log had placed of devices: log.ts): read as placed, before all the chain places.
 * None for a genesis that begins a workspace.
 */
export function begunWith(records: readonly MemberRecord[], workspace: string, pin: string | null): string[] {
  const genesis = pin ? records.find((r) => r.kind === 'policy' && r.workspace === workspace && r.subject === pin) : undefined;
  const op = genesis ? policyEntry(genesis).op : undefined;
  return op?.t === 'genesis' ? op.state.who ?? [] : [];
}

/**
 * What of the records held follows from a genesis (1020): the operations that descend from it by their parents (not
 * another genesis, nor what descends from one), the checkpoints from one that places it, each after the one before;
 * and `before`, what each genesis held goes on from, from this one back. What a device pinned to it keeps of the log
 * (Identity.leaveBefore) and judges what comes by (records.ts, underBegun). `beside`: each other beginning held that is
 * not on its line, with the checkpoints that follow from it, by which it knows who confirms changes there (elsewhere).
 */
export function followsFrom(records: readonly MemberRecord[], workspace: string, genesis: string): { ops: Set<string>; checkpoints: Set<string>; before: Set<string>; beside: Map<string, Set<string>>; from?: string } {
  const ours = records.filter((r) => r.workspace === workspace);
  const after = new Map<string, string | undefined>();
  const lacks = new Map<string, number>();
  const children = new Map<string, string[]>();
  const next = new Map<string, string[]>();
  const firsts = new Map<string, string[]>();
  for (const r of ours) {
    if (r.kind === 'checkpoint') {
      if (r.previous) next.set(r.previous, [...(next.get(r.previous) ?? []), r.subject]);
      else for (const k of r.placed ?? []) if (k.startsWith('p:')) firsts.set(k.slice(2), [...(firsts.get(k.slice(2)) ?? []), r.subject]);
    }
    if (r.kind !== 'policy' || !r.op) continue;
    if (r.op.t === 'genesis') {
      after.set(r.subject, goesOnFrom(r));
      continue;
    }
    const parents = [...new Set(r.parents ?? [])];
    if (!parents.length) continue;
    lacks.set(r.subject, parents.length);
    for (const p of parents) children.set(p, [...(children.get(p) ?? []), r.subject]);
  }
  const ops = new Set([genesis]);
  for (const todo = [genesis]; todo.length;) {
    for (const child of children.get(todo.pop()!) ?? []) {
      const left = (lacks.get(child) ?? 0) - 1;
      lacks.set(child, left);
      if (left !== 0 || ops.has(child)) continue;
      ops.add(child);
      todo.push(child);
    }
  }
  const chained = (of: string) => {
    const ids = new Set<string>();
    for (const todo = [...(firsts.get(of) ?? [])]; todo.length;) {
      const id = todo.pop()!;
      if (ids.has(id)) continue;
      ids.add(id);
      todo.push(...(next.get(id) ?? []));
    }
    return ids;
  };
  const from = after.get(genesis);
  const before = lineOf(from, (id) => after.get(id));
  const beside = new Map([...after.keys()].filter((id) => id !== genesis && !before.has(id)).map((id) => [id, chained(id)]));
  return { ops, checkpoints: chained(genesis), before, beside, ...(from ? { from } : {}) };
}

/**
 * The state a genesis would carry for the log to begin again (1020) from what the first `kept` checkpoints of the
 * chain read place (all of them: from the chain's end), going on from `pin`: the policy's (Policy.state), with the
 * keys noted up to there as signing nothing more (1052). Null with no policy there.
 */
export function stateBegun(records: readonly MemberRecord[], workspace: string, pin: string, read: Pick<SettledRecords, 'chain' | 'begun'>, kept = read.chain.length): GenesisState | null {
  // With none kept, as this log began: the pinned genesis's own state (the first checkpoint places the genesis).
  if (!kept) {
    const genesis = records.find((r) => r.kind === 'policy' && r.workspace === workspace && r.subject === pin);
    const op = genesis ? policyEntry(genesis).op : undefined;
    return op?.t === 'genesis' ? { ...op.state, after: pin } : null;
  }
  const mine = records.filter((r) => r.workspace === workspace && ORDERED_KINDS.has(r.kind));
  const keys = [...read.begun, ...read.chain.slice(0, kept).flatMap((c) => c.placed)];
  const state = policyByLog(logOrder(mine, workspace, keys, false).order, workspace, pin).state?.(pin);
  if (!state) return null;
  // TRANSITION(1052, until 0.41): a sign-out a log of before placed, carried on as the note of its key; its claims and identities' changes, not.
  const signedOut = new Map(mine.filter((r) => r.kind === 'revoke-key').map((r) => [recordKey(r), `o:${r.subject}`]));
  const who = [...new Set(keys.filter((k) => !k.startsWith('p:') && !saysNothing(k)).map((k) => (isSignOutPlaced(k) ? signedOut.get(k) : k)).filter((k): k is string => !!k))];
  return { ...state, ...(who.length ? { who } : {}) };
}

/** The policy as the log read makes it (log.ts, policyByLog). */
export const policyRead = (read: Pick<SettledRecords, 'order'>, workspace: string, pin: string | null): Policy => policyByLog(read.order, workspace, pin);

/** What the chain is read by (readChain), from the records held: the log over what a chain places, and who is who by it. */
export function judgeFor(mine: MemberRecord[], workspace: string, pin: string | null, agreed?: Set<string>): ChainJudge {
  const before = begunWith(mine, workspace, pin);
  const placedOnly = (keys: readonly string[]) => logOrder(mine, workspace, [...before, ...keys], false).order;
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
  let owners: string[] | undefined;
  return {
    mayWrite: (key) => (owners ??= [...possibleOwners(mine, workspace, pin, holds)]).some((p) => holds(key, p)),
    // No longer a possible owner's by their identity's word, over all held: theirs once (mayWrite), and not now.
    cut: (key) => !(owners ??= [...possibleOwners(mine, workspace, pin, holds)]).some((p) => view(key, p).personOf.get(key)?.key === p),
    policy: (keys) => policyByLog(placedOnly(keys), workspace, pin),
    // A key the person's identity ever stated (1052): no place in the chain is asked.
    is: (key, person) => holds(key, person),
    // Worked out once for each checkpoint (`agreed`, kept by whoever reads again and again: Identity): its ID says
    // all before it and its state, and what it places is placed by key, so one agreed with stays so.
    agrees: (c, keys) => {
      if (agreed?.has(c.id)) return true;
      // TRANSITION(1052, until 0.41): a log of before 1052 says its states as it was read then; nothing to compare.
      if (placesDevices(before) || placesDevices(keys)) return true;
      // One that says no state says nothing to disagree with.
      if (c.state === undefined) return true;
      // Not all it places read here yet (its maker's statement for a key on its way): nothing to compare until it is.
      const state = stateAt(mine, workspace, pin, keys, true);
      if (state === c.state) agreed?.add(c.id);
      return state === null || state === c.state;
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
    // TRANSITION(1052, until 0.41): handovers made as operations, in a log of before; then the pinned genesis's owner alone.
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
