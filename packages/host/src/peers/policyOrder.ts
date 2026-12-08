// The policy in the workspace's base (0504, step 3): which records go into it, who writes and who settles as its
// order says, and the order a workspace from before moves into it in. Pure: the same order gives every device the same
// answer, as Autobase's `apply` needs (policyBase.ts).
import { identitiesOf, policyInOrder, whoOf, devicesFrom } from './who.js';
import { linearOrder, type Policy } from './policy.js';
import { latestEach } from './recordIndex.js';
import { policyEntry, readRecord, type MemberRecord, type RecordKind } from './records.js';
import { oddIndexers, type BaseMembers, type OrderItem } from './policyBase.js';

/** The records the base holds: the policy's operations, and who is who as it reads them (a device's log in `signs`). */
export const BASE_KINDS = new Set<RecordKind>(['policy', 'key-event', 'vouch', 'revoke-key', 'held', 'witness', 'signs']);

/** Each entry read once (its signatures checked), however often the order is read again. */
const readOnce = new WeakMap<object, MemberRecord | null>();

/** The records in an order, each where it first falls: of this workspace, of the base's kinds, signed as they say. */
export function recordsIn(order: readonly OrderItem[], workspace: string): MemberRecord[] {
  const out: MemberRecord[] = [];
  for (const { entry } of order) {
    let r = readOnce.get(entry);
    if (r === undefined) {
      r = readRecord(entry);
      readOnce.set(entry, r);
    }
    if (r && r.workspace === workspace && BASE_KINDS.has(r.kind)) out.push(r);
  }
  return out;
}

/** The genesis an order begins its policy with: the first in it. */
export const pinIn = (records: readonly MemberRecord[]): string | null =>
  records.find((r) => r.kind === 'policy' && r.op?.t === 'genesis')?.subject ?? null;

/** The policy as the records in one order make it (who.ts, policyInOrder), under the first genesis among them. */
export const policyOf = (records: MemberRecord[], workspace: string): Policy => policyInOrder(records, workspace, pinIn(records));

/**
 * Who writes to the base and who settles, as its order says (0504): the devices in the workspace, each by the log its
 * latest `signs` names; of them the indexers, an odd number: the workspace's servers in the order they came, else the
 * owner's devices in the order they came.
 */
export function membersOf(records: MemberRecord[], workspace: string): BaseMembers {
  const policy = policyOf(records, workspace);
  const w = whoOf(records, identitiesOf(records));
  const inside = devicesFrom(w, policy, new Set()).in;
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
 * The order a workspace from before moves into its base in (0504): who is who first, then the operations as evaluate()
 * judges them, each revocation and each mark of a held key after the last operation its maker had seen (where it cut
 * them off before: what counted counts); one that said none, last (it cut nothing). Each record once.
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
  const cuts = mine.filter((r) => r.kind === 'revoke-key' || r.kind === 'held');
  const after = new Map<number, MemberRecord[]>();
  const last: MemberRecord[] = [];
  for (const r of cuts) {
    if (r.policyHeads === undefined) {
      last.push(r);
      continue;
    }
    const at = Math.max(-1, ...r.policyHeads.map((h) => place.get(h) ?? -1));
    after.set(at, [...(after.get(at) ?? []), r]);
  }
  const out = [...mine.filter((r) => r.kind !== 'policy' && r.kind !== 'revoke-key' && r.kind !== 'held'), ...(after.get(-1) ?? [])];
  linear.forEach((r, i) => out.push(r, ...(after.get(i) ?? [])));
  return [...out, ...last];
}
