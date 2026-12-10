// Who can change the workspace as a whole, as the app shows it (0508): everyone
// in it, or the people chosen, the rest reading only. Nothing here is the
// policy's: "chosen" is an ordinary group (`can-change`, or `can-change-2` where
// a group has that name already) and an ordinary permission on the whole
// workspace naming it and the admins, which every device judges as it judges any
// other. The app knows it by that shape alone, so a rule an admin set by hand in
// that shape reads the same, and one in any other shape ('set') is shown as the
// rule it is. What changes it is here too, for the app (Peers) and the command
// line (`invite --read-only`) alike: each gives the policy as it stands and how
// it makes an admin's operation.
import { NotAllowed } from '../errors.js';
import { WORKSPACE, type Policy } from './policy.js';
import { isGroupName, type PolicyOp } from './policyOps.js';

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

/** The policy as it stands, and how an admin's operation is made (Peers.adminOp, or Identity.adminOp with a key). */
export interface ChangersWork {
  policy(): Promise<Policy>;
  op(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>): Promise<void>;
}

/** Where the whole workspace's permission is of a shape not shown as people chosen. */
export const CHANGERS_SET = 'Who can change this workspace is set by its Default permission, under Permissions: change it there';
const NO_POLICY = 'Who can change what is for a workspace shared with other people, once it has a policy';

/**
 * The whole workspace's permission saying who may change it (null: anyone), what else it says kept. Its list sorted,
 * as an operation's lists must be to be read again (`sortedUnique`): unsorted, it counts where it is made and is
 * dropped by every device reading it after.
 */
async function setDefault(w: ChangersWork, given: string[] | null): Promise<void> {
  const own = (await w.policy()).permAt('')?.perm;
  const write = given && [...new Set(given)].sort();
  await w.op({ t: 'perm', path: '', ...(write ? { write } : {}), ...(own?.read ? { read: own.read } : {}), ...(own?.read && own.space ? { space: own.space } : {}) });
}

/**
 * Who can change the workspace as a whole: everyone in it, or the people chosen. Choosing changes no one's say at
 * once: everyone in it now is put among the chosen (in a group of the name `changersName` gives), and only then does
 * the whole workspace's permission name that group and the admins; whoever comes in after reads only, unless their
 * link or an admin says otherwise. Everyone again: the permission goes, then the group is emptied, so that it is not
 * mistaken for one an admin made.
 */
export async function setChangers(w: ChangersWork, to: 'everyone' | 'chosen'): Promise<void> {
  const policy = await w.policy();
  if (!policy.founded) throw new NotAllowed(NO_POLICY);
  const c = changersOf(policy);
  if (c.state === 'set') throw new NotAllowed(CHANGERS_SET);
  if (c.state === to) return;
  if (to === 'everyone' && c.state === 'chosen') {
    await setDefault(w, null);
    for (const p of (await w.policy()).people(c.group)) await w.op({ t: 'revoke', group: c.group, who: p.id });
    return;
  }
  const group = changersName(policy);
  for (const p of policy.people()) if (policy.role(p.id, group) === null) await w.op({ t: 'grant', group, who: p.id, role: 'member' });
  await setDefault(w, [`group:${group}`, 'admins']);
}

/**
 * Whether a person may change the workspace as a whole, or only read it: among the people chosen, or not; where
 * everyone may, letting one only read chooses first. An admin always may.
 */
export async function setChanges(w: ChangersWork, person: string, may: boolean): Promise<void> {
  const before = await w.policy();
  if (!before.founded) throw new NotAllowed(NO_POLICY);
  if (before.role(person) === null) throw new NotAllowed('They are not in this workspace');
  if (!may && before.isAdmin(person)) throw new NotAllowed('An admin can always change everything: make them a member first');
  const c = changersOf(before);
  if (c.state === 'set') throw new NotAllowed(CHANGERS_SET);
  if (may && c.state === 'everyone') return;
  if (!may && c.state === 'everyone') await setChangers(w, 'chosen');
  const now = changersOf(await w.policy());
  if (now.state !== 'chosen') return;
  const inIt = (await w.policy()).groups.get(now.group)?.has(person) ?? false;
  if (may && !inIt) await w.op({ t: 'grant', group: now.group, who: person, role: 'member' });
  if (!may && inIt) await w.op({ t: 'revoke', group: now.group, who: person });
}

/**
 * The group an invite link for a person puts its holder in, besides the workspace: where only the people chosen may
 * change the workspace, theirs, for one who may change it; none, for one who only reads, the people chosen first
 * where everyone may. An admin may always change it (the rule names the admins): never one who only reads.
 */
export async function changersFor(w: ChangersWork, admin: boolean, may: boolean): Promise<string | undefined> {
  const policy = await w.policy();
  // No policy, no one reading only: refused rather than letting them change it after all.
  if (!policy.founded) {
    if (!may) throw new NotAllowed('Letting someone only read is for a workspace shared with other people, once it has a policy');
    return undefined;
  }
  if (!may && admin) throw new NotAllowed('An admin can always change everything: invite them as a member to let them only read');
  const c = changersOf(policy);
  if (may) return c.state === 'chosen' && !admin ? c.group : undefined;
  if (c.state === 'set') throw new NotAllowed(CHANGERS_SET);
  if (c.state === 'everyone') await setChangers(w, 'chosen');
  return undefined;
}
