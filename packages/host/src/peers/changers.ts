// Who can change the workspace as a whole, as the app shows it (0508): everyone
// in it, or the people chosen, the rest reading only. Nothing here is the
// policy's: "chosen" is an ordinary group (`can-change`, or `can-change-2` where
// a group has that name already) and an ordinary permission on the whole
// workspace naming it and the admins, which every device judges as it judges any
// other. The app knows it by that shape alone, so a rule an admin set by hand in
// that shape reads the same, and one in any other shape ('set') is shown as the
// rule it is.
import { WORKSPACE, isGroupName, type Policy } from './policy.js';

/** The group's name, where no group has it yet. */
export const CHANGERS = 'can-change';

/**
 * `everyone`: no rule for the whole workspace (anyone in it may change it);
 * `chosen`: its rule names one group and the admins (the group's people may, and
 * the admins); `set`: its rule says something else, set under Permissions.
 */
export type Changers = { state: 'everyone' } | { state: 'chosen'; group: string } | { state: 'set' };

export function changersOf(policy: Policy): Changers {
  const write = policy.permAt('')?.perm.write;
  if (!write) return { state: 'everyone' };
  const groups = write.filter((w) => w.startsWith('group:'));
  const group = groups[0]?.slice(6);
  if (write.length === 2 && write.includes('admins') && groups.length === 1 && group && group !== WORKSPACE) return { state: 'chosen', group };
  return { state: 'set' };
}

/** Whether a person may change the workspace as a whole, as `changersOf` says it; null where a rule of another shape says (`set`). */
export function changes(policy: Policy, c: Changers, id: string): boolean | null {
  if (c.state === 'everyone') return true;
  if (c.state === 'set') return null;
  return policy.isAdmin(id) || policy.role(id, c.group) !== null;
}

/**
 * The group's name, when the people chosen are put in one: `can-change`, else `can-change-2`, `-3`…, the first no
 * group of the workspace has, or has with no one in it (one emptied when everyone could change it again).
 */
export function changersName(policy: Policy): string {
  for (let n = 1; ; n++) {
    const name = n === 1 ? CHANGERS : `${CHANGERS}-${n}`;
    if (isGroupName(name) && !(policy.groups.get(name)?.size)) return name;
  }
}
