// The policy in the workspace's base (0504, step 3): which records go into it, who writes and who settles as its
// order says, and the order a workspace from before moves into it in. Pure: the same order gives every device the same
// answer, as Autobase's `apply` needs (policyBase.ts).
import { identitiesOf, personOfKey, policyInOrder, whoOf, devicesFrom } from './who.js';
import type { Policy } from './policy.js';
import { linearOrder } from './judging.js';
import { latestEach } from './recordIndex.js';
import { policyEntry, readRecord, recordKey, rekeyOf, type MemberRecord, type RecordKind } from './records.js';
import type { PolicyEntry } from './policyOps.js';
import { oddIndexers, type BaseMembers, type OrderItem } from './policyBase.js';
import { pastOf, whyNotFollow } from './start.js';
import { opCounts } from './cuts.js';

/**
 * The records the base holds: the policy's operations, and who is who as it reads them (a device's log in `signs`); and
 * the marks that a secret was made (`rekey`, 0517), whose order says which secret counts. Never a secret itself.
 */
export const BASE_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'signs', 'rekey']);

/**
 * Of bases begun alike (the first, or two begun again from the same one), the one every device takes: the least key
 * (0749). A base's key is random and the same on every device, where the time its maker gave is only its clock's.
 */
export function firstBase(list: MemberRecord[]): MemberRecord | undefined {
  return list.reduce<MemberRecord | undefined>((a, r) => (!a || r.subject < a.subject ? r : a), undefined);
}

/** Each entry read once (its signatures checked), however often the order is read again. */
const readOnce = new WeakMap<object, MemberRecord | null>();

/** The records in an order, each where it first falls: of this workspace, of the base's kinds, signed as they say. */
export function recordsIn(order: readonly OrderItem[], workspace: string): MemberRecord[] {
  const out: MemberRecord[] = [];
  // Each record once (0747): a device that settled once appended its own `signs` again each time its base opened (0751),
  // the same record, which counts once wherever it falls.
  const seen = new Set<string>();
  for (const { entry } of order) {
    let r = readOnce.get(entry);
    if (r === undefined) {
      r = readRecord(entry);
      readOnce.set(entry, r);
    }
    if (!r || r.workspace !== workspace || !BASE_KINDS.has(r.kind)) continue;
    const key = recordKey(r);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * What an order begins its policy with: the first genesis in it, or the fresh start from it that every device follows
 * (startFrom). The base's (membersOf), from its own order.
 */
export function pinIn(records: MemberRecord[], workspace: string): string | null {
  const genesis = records.find((r) => r.kind === 'policy' && r.op?.t === 'genesis')?.subject ?? null;
  return genesis && startFrom(records, workspace, genesis);
}

/**
 * Where a policy begins, from `genesis`, as `records` say (0746): the fresh start from it that is one to follow
 * (0712: start.ts, whyNotFollow), of the least ID of those that are, so every device has the same; else the genesis.
 * One answer for the base (pinIn) and the device (Identity.pin) alike: the device keeps only the genesis it trusts,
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

/**
 * Who writes to the base and who settles, as its order says (0504): the devices in the workspace, each by the log its
 * latest `signs` names; of them the indexers, an odd number: the workspace's servers in the order they came, else the
 * owner's devices in the order they came.
 */
export function membersOf(records: MemberRecord[], workspace: string): BaseMembers {
  const policy = policyOf(records, workspace);
  const w = whoOf(records, identitiesOf(records));
  const inside = devicesFrom(w, policy).in;
  const logs = new Map<string, string>();
  for (const [device, r] of latestEach('signs', records)) if (r.writer) logs.set(device, r.writer);
  // The order they came in: where each device first said which key it signs with.
  const came: string[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    if (r.kind !== 'signs' || seen.has(r.by)) continue;
    seen.add(r.by);
    came.push(r.by);
  }
  const writing = came.filter((d) => inside.has(d) && logs.has(d));
  const servers = writing.filter((d) => policy.isServer(inside.get(d)!.person));
  const owners = writing.filter((d) => !!policy.owner && inside.get(d)!.person === policy.owner);
  return {
    writers: writing.map((d) => logs.get(d)!),
    indexers: oddIndexers(servers.length ? servers : owners).map((d) => logs.get(d)!),
  };
}

/**
 * The order a workspace from before moves into its base in (0504), and every device places what its base's order lacks
 * in, or all its records where it has no base's order (0616): who is who first, then the operations parents first, then
 * by ID (linearOrder), each revocation after the last operation its maker had seen (where it cut them off before: what
 * counted counts); one that said none, last (it cut nothing). An identity's change that leaves keys behind (a recovery,
 * 0702), and its changes after it, as a revocation of those keys is (0806): after the last of its person's own, where
 * each of those keys has one, else last; first, it would cut what those keys ever did, a recovered identity's founding and every server and person its
 * old devices let in among it, on each device that judges without a base's order (one joining, or copying it). Each
 * record once.
 */
export function movingOrder(records: MemberRecord[], workspace: string): MemberRecord[] {
  const mine = records.filter((r) => r.workspace === workspace && BASE_KINDS.has(r.kind));
  const ops = mine.filter((r) => r.kind === 'policy');
  const byId = new Map(ops.map((r) => [r.subject, r]));
  const linear = linearOrder(ops.map(policyEntry)).map((e) => byId.get(e.id)!);
  // Of a part of the history (records just taken), those whose parents are not in it: after the parents it holds.
  const placed = new Set(linear.map((r) => r.subject));
  for (let left = ops.filter((r) => !placed.has(r.subject)); left.length; left = left.filter((r) => !placed.has(r.subject))) {
    const ready = left.filter((r) => (r.parents ?? []).every((p) => placed.has(p) || !byId.has(p)));
    for (const r of ready.length ? ready : left) {
      linear.push(r);
      placed.add(r.subject);
    }
  }
  const place = new Map(linear.map((r, i) => [r.subject, i]));
  const cuts = mine.filter((r) => r.kind === 'revoke-key');
  const after = new Map<number, MemberRecord[]>();
  const last: MemberRecord[] = [];
  const leaving = leavingBehind(mine);
  for (const [person, { changes, keys }] of leaving) {
    // Where each key it leaves behind has a revocation of their own that said what its maker had seen: after the last.
    const own = cuts.filter((r) => r.person === person && keys.has(r.subject) && r.policyHeads !== undefined);
    if (!own.length || [...keys].some((k) => !own.some((r) => r.subject === k))) {
      last.push(...changes);
      continue;
    }
    const at = Math.max(-1, ...own.flatMap((r) => r.policyHeads!.map((h) => place.get(h) ?? -1)));
    after.set(at, [...(after.get(at) ?? []), ...changes]);
  }
  const moved = new Set([...leaving.values()].flatMap((l) => l.changes));
  for (const r of cuts) {
    if (r.policyHeads === undefined) {
      last.push(r);
      continue;
    }
    const at = Math.max(-1, ...r.policyHeads.map((h) => place.get(h) ?? -1));
    after.set(at, [...(after.get(at) ?? []), r]);
  }
  const out = [...mine.filter((r) => r.kind !== 'policy' && r.kind !== 'revoke-key' && !moved.has(r)), ...(after.get(-1) ?? [])];
  linear.forEach((r, i) => out.push(r, ...(after.get(i) ?? [])));
  return [...out, ...last];
}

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
 * The workspace's secret that counts (0517), of the secret records held: the one the last mark (`rekey`) in `order`
 * names whose maker is not out (`out`), and whose record, made by that maker, is held here; a mark whose record has
 * not come yet is passed over for the one before it, until the record comes. `order`: the base's order, then what has
 * come that is not in it yet, placed as the policy places it (Identity, inOrder); null where there is no order (no base
 * yet, a device still joining). With no order, or no mark that names a secret held (a workspace from before marks),
 * the latest by its maker's clock (`at`, then `sig`), as before. Null: none held.
 */
export function currentSecret(records: readonly MemberRecord[], workspace: string, out: ReadonlySet<string>, order: readonly MemberRecord[] | null): MemberRecord | null {
  const held = records.filter((r) => r.kind === 'secret' && r.workspace === workspace && !out.has(r.by));
  if (order) {
    const named = new Map(held.map((r) => [rekeyOf(r), r]));
    for (let i = order.length - 1; i >= 0; i--) {
      const m = order[i]!;
      if (m.kind !== 'rekey' || m.workspace !== workspace || out.has(m.by)) continue;
      const s = named.get(m.subject);
      if (s && s.by === m.by) return s;
    }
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
