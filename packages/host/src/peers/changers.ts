// Who can change the workspace as a whole, as the app shows it (0508): everyone
// in it, or the people chosen, the rest reading only. Nothing here is the
// policy's: "chosen" is an ordinary group (`can-change`, or `can-change-2` where
// a group has that name already) and an ordinary permission on the whole
// workspace naming it and the admins, which every device judges as it judges any
// other. The app knows it by that shape alone, so a rule an admin set by hand in
// that shape reads the same, and one in any other shape ('set') is shown as the
// rule it is. The group is kept while everyone may change the workspace too, and
// a link for someone who may change it puts them in it whichever way it is
// (0729), so choosing later takes nothing from a link made before. What changes it is here too, for the app (Peers) and the command
// line (`invite --read-only`) alike: each gives the policy as it stands and how
// it makes an admin's operation.
import { NotAllowed } from '../base/errors.js';
import { WORKSPACE, type Policy } from './policy.js';
import { isGroupName, type PolicyOp } from './policyOps.js';

/** The group's name, where no group has it yet. */
export const CHANGERS = 'can-change';

/**
 * `everyone`: no rule for the whole workspace (anyone in it may change it), with the group the people who may change
 * it are in where it has anyone yet (0729: by their links, or since the people were last chosen); `chosen`: its rule
 * names one group and the admins (the group's people may, and the admins); `set`: its rule says something else, set
 * under Permissions.
 */
export type Changers = { state: 'everyone'; group?: string } | { state: 'chosen'; group: string } | { state: 'set' };

export function changersOf(policy: Policy): Changers {
  const write = policy.permAt('')?.perm.write;
  if (!write) {
    const group = changersName(policy);
    return { state: 'everyone', ...(policy.groups.get(group)?.size ? { group } : {}) };
  }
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

/** Whether any rule names a group: a permission's writers or readers, a space's audience. */
function named(policy: Policy, group: string): boolean {
  const entry = `group:${group}`;
  return [...policy.perms.values()].some((p) => p.write?.includes(entry) || p.read?.includes(entry)) || [...policy.spaces.values()].some((s) => s.audience.includes(entry));
}

/**
 * The group's name, for the people who may change the workspace: `can-change`, else `can-change-2`, `-3`…, the first
 * no group of the workspace has, or has with no one in it, or has with no rule naming it: ours while everyone may
 * change the workspace (0729), as a group an admin made would be named by a rule of theirs.
 */
export function changersName(policy: Policy): string {
  for (let n = 1; ; n++) {
    const name = n === 1 ? CHANGERS : `${CHANGERS}-${n}`;
    if (isGroupName(name) && (!policy.groups.get(name)?.size || !named(policy, name))) return name;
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
 * Everyone in the workspace now put among the people who may change it (the group `changersName` gives), where they
 * are not: as anyone may while no one is chosen. Its name.
 */
async function everyoneIn(w: ChangersWork, policy: Policy): Promise<string> {
  const group = changersName(policy);
  for (const p of policy.people()) if (policy.role(p.id, group) === null) await w.op({ t: 'grant', group, who: p.id, role: 'member' });
  return group;
}

/**
 * Who can change the workspace as a whole: everyone in it, or the people chosen. Choosing changes no one's say at
 * once: everyone in it now is put among the chosen, and only then does the whole workspace's permission name that
 * group and the admins; whoever joins after by a link letting them change it is put among them by it, whenever the
 * link was made (0729), and anyone else reads only until an admin ticks them. Everyone again: the permission goes; the
 * group stays, as the links made meanwhile put people in it too.
 */
export async function setChangers(w: ChangersWork, to: 'everyone' | 'chosen'): Promise<void> {
  const policy = await w.policy();
  if (!policy.founded) throw new NotAllowed(NO_POLICY);
  const c = changersOf(policy);
  if (c.state === 'set') throw new NotAllowed(CHANGERS_SET);
  if (c.state === to) return;
  if (to === 'everyone') return setDefault(w, null);
  await setDefault(w, [`group:${await everyoneIn(w, policy)}`, 'admins']);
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
  // One who may change it, among those who may, whichever way it is now (0729): so a link made while everyone may
  // still lets its holder change it once the people are chosen. The group made first where there is none yet, as a
  // link's group must be there when it is joined.
  if (may) return admin || c.state === 'set' ? undefined : c.state === 'chosen' ? c.group : await everyoneIn(w, policy);
  if (c.state === 'set') throw new NotAllowed(CHANGERS_SET);
  if (c.state === 'everyone') await setChangers(w, 'chosen');
  return undefined;
}
