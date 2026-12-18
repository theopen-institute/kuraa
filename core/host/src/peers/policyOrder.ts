// The policy's records in one order (0504, 0903): which records the order holds, and the order every device reads them
// in: who is who first, then what the chain of checkpoints places (checkpoints.ts), then what is held and not placed
// yet. Pure: the same records give every device the same order, and the same policy from it (who.ts, policyInOrder).
import { identitiesOf, personOfKey, policyInOrder, whoOf, type Who } from './who.js';
import type { Policy } from './policy.js';
import { linearOrder, type PolicyContext } from './judging.js';
import { policyEntry, recordKey, rekeyOf, type MemberRecord, type RecordKind } from './records.js';
import type { PolicyEntry } from './policyOps.js';
import { PLACED_KINDS, checkpointsOf, readChain, type Checkpoint } from './checkpoints.js';
import { pastOf, whyNotFollow } from './start.js';
import { opCounts } from './cuts.js';

/**
 * The records the order holds: the policy's operations, and who is who as it reads them; and the marks that a secret
 * was made (`rekey`, 0517), whose order says which secret counts. Never a secret itself.
 */
export const ORDERED_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs', 'rekey']);

/**
 * What an order begins its policy with: the first genesis in it, or the fresh start from it that every device follows
 * (startFrom).
 */
export function pinIn(records: MemberRecord[], workspace: string): string | null {
  const genesis = records.find((r) => r.kind === 'policy' && r.op?.t === 'genesis')?.subject ?? null;
  return genesis && startFrom(records, workspace, genesis);
}

/**
 * Where a policy begins, from `genesis`, as `records` say (0746): the fresh start from it that is one to follow
 * (0712: start.ts, whyNotFollow), of the least ID of those that are, so every device has the same; else the genesis.
 * One answer for an order (pinIn) and the device (Identity.pin) alike: the device keeps only the genesis it trusts,
 * never which start it follows. `why` hears each start not followed, and why.
 */
export function startFrom(records: MemberRecord[], workspace: string, genesis: string, why?: (start: string, reason: string) => void): string {
  const starts = records.filter((r) => r.kind === 'policy' && r.workspace === workspace && r.op?.t === 'start' && r.op.from === genesis).sort((a, b) => (a.subject < b.subject ? -1 : 1));
  if (!starts.length) return genesis;
  const entries = records.filter((r) => r.kind === 'policy' && r.workspace === workspace).map(policyEntry);
  const start = starts.find((r) => followable(records, entries, policyEntry(r), genesis, why && ((reason) => why(r.subject, reason))));
  return start?.subject ?? genesis;
}

/**
 * Whether a fresh start from `pin` is one to follow, as `records` say (start.ts, whyNotFollow): its signer by the
 * statements on record, a drop's by every vouch (whose word it was, a statement or not: a drop only shuts out).
 */
export function followable(records: MemberRecord[], entries: PolicyEntry[], e: PolicyEntry, pin: string, why?: (reason: string) => void): boolean {
  const ids = identitiesOf(records);
  const stated = whoOf(records, ids);
  const vouched = whoOf(records, ids, false);
  // Its signer's person as the start was made (0746): a key revoked since still signed it as theirs where its revokers
  // had seen it (0708: cuts.ts, opCounts), as any operation of theirs before counts. Else a start followed, its key
  // revoked later (a laptop lost), was followed no more, the workspace waiting, and everyone in it out.
  const cut = stated.personOf.has(e.signer) ? undefined : stated.cut.get(e.signer);
  const signer = stated.personOf.get(e.signer)?.key ?? (cut && opCounts(cut, e.id, (h) => pastOf(entries, h)) ? cut.person : null);
  const reason = whyNotFollow(entries, e, signer, pin, (x) => personOfKey(vouched, x.signer));
  if (reason) why?.(reason);
  return reason === null;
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
  /** The records of the placed kinds held and not placed, in the order the next checkpoint would place them. */
  tail: MemberRecord[];
  /** A checkpoint after the chain's last places a record not held here (its key): the chain ends there until it comes. */
  waitingFor: string | null;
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
 * and every server and person its old devices let in among it. Each record once. `personOf`: whose a signing key is,
 * for the checkpoints' makers (else worked out from the records); none counts without a `pin`.
 */
export function recordOrder(records: readonly MemberRecord[], workspace: string, pin: string | null, personOf?: (key: string) => string | null): SettledRecords {
  const mine = records.filter((r) => r.workspace === workspace && ORDERED_KINDS.has(r.kind));
  const checkpoints = pin ? checkpointsOf(records, workspace) : [];
  const held = new Map(mine.filter((r) => PLACED_KINDS.has(r.kind)).map((r) => [recordKey(r), r]));
  const read = checkpoints.length ? readChain(held, checkpoints, contextFor(mine, workspace, pin, personOf), signingKeysOf(mine)) : { chain: [], placed: [], waitingFor: null };
  const placedKeys = new Set(read.placed.map(recordKey));
  const rest = mine.filter((r) => !placedKeys.has(recordKey(r)));
  const placedOps = read.placed.filter((r) => r.kind === 'policy');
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
  // The key revocations and the secrets' marks not placed: each after the last operation its maker had seen, in the
  // tail (one whose heads are all placed, or unknown, first), those after the same operation as the records came here,
  // so a mark made after a revocation stays after it (0517); a revocation that said none last, a mark that said none
  // (from before 0903) first.
  const afterOp = new Map<number, MemberRecord[]>();
  const saidNone: MemberRecord[] = [];
  const marksFirst: MemberRecord[] = [];
  for (const r of rest) {
    if (r.kind !== 'revoke-key' && r.kind !== 'rekey') continue;
    if (r.policyHeads === undefined) {
      (r.kind === 'rekey' ? marksFirst : saidNone).push(r);
      continue;
    }
    const at = Math.max(-1, ...r.policyHeads.map((h) => (place.get(h) ?? -1) - placedOps.length));
    afterOp.set(at, [...(afterOp.get(at) ?? []), r]);
  }
  const tail = [...marksFirst, ...(afterOp.get(-1) ?? [])];
  linear.forEach((r, i) => tail.push(r, ...(afterOp.get(i) ?? [])));
  tail.push(...saidNone);
  // An identity's changes that leave keys behind: after the last operation its own revocations of those keys had seen.
  const cuts = mine.filter((r) => r.kind === 'revoke-key');
  const after = new Map<number, MemberRecord[]>();
  const last: MemberRecord[] = [];
  const leaving = leavingBehind(mine);
  for (const [person, { changes, keys }] of leaving) {
    const own = cuts.filter((r) => r.person === person && keys.has(r.subject) && r.policyHeads !== undefined);
    if (!own.length || [...keys].some((k) => !own.some((r) => r.subject === k))) {
      last.push(...changes);
      continue;
    }
    const at = Math.max(-1, ...own.flatMap((r) => r.policyHeads!.map((h) => place.get(h) ?? -1)));
    after.set(at, [...(after.get(at) ?? []), ...changes]);
  }
  const moved = new Set([...leaving.values()].flatMap((l) => l.changes));
  const out = [...rest.filter((r) => r.kind !== 'policy' && r.kind !== 'revoke-key' && r.kind !== 'rekey' && !moved.has(r)), ...(after.get(-1) ?? [])];
  for (const r of [...read.placed, ...tail]) {
    out.push(r);
    if (r.kind === 'policy') out.push(...(after.get(place.get(r.subject)!) ?? []));
  }
  out.push(...last);
  return { order: out, chain: read.chain, placed: read.placed, tail, waitingFor: read.waitingFor };
}

/** Whose a signing key is, and whether it is revoked, as `records` say, for the chain's makers (readChain). */
function contextFor(records: MemberRecord[], workspace: string, pin: string | null, personOf?: (key: string) => string | null): PolicyContext {
  let who: Who | undefined;
  const w = () => (who ??= whoOf(records, identitiesOf(records)));
  return { workspace, pin, personOf: personOf ?? ((key) => personOfKey(w(), key)), cutKey: (key) => w().cut.get(key) };
}

/** Each device's signing key, as its latest `signs` among `records` says (readChain). */
function signingKeysOf(records: readonly MemberRecord[]): (device: string) => string | null {
  const latest = new Map<string, MemberRecord>();
  for (const r of records) if (r.kind === 'signs' && (latest.get(r.by)?.at ?? -1) < r.at) latest.set(r.by, r);
  return (device) => latest.get(device)?.subject ?? null;
}

/** The order with no checkpoint counting (a device judging with none, or before it is pinned): recordOrder's. */
export const movingOrder = (records: readonly MemberRecord[], workspace: string): MemberRecord[] => recordOrder(records, workspace, null).order;

/**
 * Of each identity's changes on record, those from the first that leaves keys behind (its `keep` lacks a key a key of the
 * identity's before it vouched for: a recovery, 0702; a move listing fewer), with the keys they leave behind (movingOrder).
 */
function leavingBehind(mine: MemberRecord[]): Map<string, { changes: MemberRecord[]; keys: Set<string> }> {
  const events = new Map<string, MemberRecord[]>();
  for (const r of mine) if (r.kind === 'key-event' && r.event) events.set(r.subject, [...(events.get(r.subject) ?? []), r]);
  const out = new Map<string, { changes: MemberRecord[]; keys: Set<string> }>();
  for (const [person, rs] of events) {
    const seq = (r: MemberRecord) => (r.event!.t === 'icp' ? 0 : r.event!.seq);
    const log = [...rs].sort((a, b) => seq(a) - seq(b));
    const vouches = mine.filter((r) => r.kind === 'vouch' && r.person === person);
    const keys = new Set<string>();
    let from = -1;
    for (let i = 0; i < log.length; i++) {
      const e = log[i]!.event!;
      if (e.t === 'icp') continue;
      const earlier = new Set(log.slice(0, i).map((r) => r.event!.key));
      for (const v of vouches) if (earlier.has(v.personKey!) && !e.keep.includes(v.subject)) keys.add(v.subject);
      if (keys.size && from < 0) from = i;
    }
    if (from >= 0) out.set(person, { changes: log.slice(from), keys });
  }
  return out;
}

/**
 * The workspace's secret that counts (0517), of the secret records held: the one named by the mark (`rekey`) in
 * `order` made under the latest policy (its heads, 0903: the last operation its maker had seen, furthest along the
 * order; a mark that said none, from before, as under the earliest), and of those the last in the order, whose maker is
 * not out (`out`), and whose record, made by that maker, is held here; a mark whose record has not come yet is passed
 * over for the one before it, until the record comes. So a secret made before someone was taken out, which they may
 * hold, never counts over one made after, however the marks came to the owner's device. `order`: the records in the
 * one order (recordOrder: the chain's places, then what is not placed yet); null where no checkpoint is on record yet
 * (a workspace from before, a device still joining). With no order, or no mark that names a secret held (a workspace
 * from before marks), the latest by its maker's clock (`at`, then `sig`), as before. Null: none held.
 */
export function currentSecret(records: readonly MemberRecord[], workspace: string, out: ReadonlySet<string>, order: readonly MemberRecord[] | null): MemberRecord | null {
  const held = records.filter((r) => r.kind === 'secret' && r.workspace === workspace && !out.has(r.by));
  if (order) {
    const named = new Map(held.map((r) => [rekeyOf(r), r]));
    const place = new Map<string, number>();
    order.forEach((r, i) => { if (r.kind === 'policy') place.set(r.subject, i); });
    const under = (m: MemberRecord) => Math.max(-1, ...(m.policyHeads ?? []).map((h) => place.get(h) ?? -1));
    let best: { s: MemberRecord; under: number } | null = null;
    order.forEach((m) => {
      if (m.kind !== 'rekey' || m.workspace !== workspace || out.has(m.by)) return;
      const s = named.get(m.subject);
      if (!s || s.by !== m.by) return;
      const u = under(m);
      if (!best || u >= best.under) best = { s, under: u };
    });
    if (best) return (best as { s: MemberRecord }).s;
  }
  let latest: MemberRecord | null = null;
  for (const r of held) if (!latest || r.at > latest.at || (r.at === latest.at && r.sig > latest.sig)) latest = r;
  return latest;
}

/**
 * Whether the secret was made anew after `revocation` by a device not out (0473 M7, 0517): in `order` (as
 * currentSecret's), a mark after it, its secret's record come or not (it will, and then counts); with no order, or the
 * revocation not in it, a secret dated at or after it, as before.
 */
export function secretAnewSince(records: readonly MemberRecord[], workspace: string, out: ReadonlySet<string>, order: readonly MemberRecord[] | null, revocation: Pick<MemberRecord, 'at'> & { sig?: string }): boolean {
  const at = order && revocation.sig ? order.findIndex((r) => r.sig === revocation.sig) : -1;
  if (order && at >= 0) return order.slice(at + 1).some((m) => m.kind === 'rekey' && m.workspace === workspace && !out.has(m.by));
  return records.some((r) => r.kind === 'secret' && r.workspace === workspace && !out.has(r.by) && r.at >= revocation.at);
}
