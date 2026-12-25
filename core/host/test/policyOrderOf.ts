// The log's order and policy as tests ask for them, over records held with no checkpoint counting, and the state a
// checkpoint made by hand says. Nothing in the host asks these: it reads its log by recordOrder (policyOrder.ts).
import type { Policy } from '../src/peers/policy.js';
import type { MemberRecord } from '../src/peers/records.js';
import { logOrder, logState, policyByLog } from '../src/peers/log.js';
import { ORDERED_KINDS, pinIn } from '../src/peers/policyOrder.js';

/** The log with no checkpoint counting (a device judging with none, or before it is pinned). */
export const movingOrder = (records: readonly MemberRecord[], workspace: string): MemberRecord[] => logOrder(records.filter((r) => ORDERED_KINDS.has(r.kind)), workspace, []).order;

/** The policy as the records make it with no checkpoint counting (log.ts), from what it begins with (pinIn). */
export const policyOf = (records: MemberRecord[], workspace: string): Policy => policyByLog(logOrder(records, workspace, []).order, workspace, pinIn(records, workspace));

/**
 * The state a checkpoint after `previous` placing `placed` says, as the records make it: for one made by hand, its
 * chain followed back by the checkpoints on record, none of them judged.
 */
export function stateSaid(records: readonly MemberRecord[], workspace: string, pin: string | null, previous: string | null, placed: readonly string[]): string {
  const byId = new Map(records.filter((r) => r.kind === 'checkpoint' && r.workspace === workspace).map((r) => [r.subject, r]));
  const keys: string[][] = [[...placed]];
  for (let at = previous ? byId.get(previous) : undefined; at; at = at.previous ? byId.get(at.previous) : undefined) keys.push(at.placed ?? []);
  return logState(logOrder(records.filter((r) => ORDERED_KINDS.has(r.kind)), workspace, keys.reverse().flat(), false).order, workspace, pin);
}
