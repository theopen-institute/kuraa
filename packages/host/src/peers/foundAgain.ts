// A workspace founded again (docs/decisions/0688-a-workspace-founded-again.md): its owner lost their identity, so a member
// founds it again from their copy, taking the owner's place. Their device leaves it first, so its devices hold this one
// out and take nothing of the new workspace; then it begins again here (Identity.foundAgain): its permissions and spaces
// as they were, the owner's place this person's. Who else was in it, in which groups and as what, is kept here (`roles`),
// and given back to each as they come by a link, each deciding for themselves (Identity.leaveFor, joinWorkspace's
// `inPlace`); until then no one else is in it, so nothing passes between the two.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { WORKSPACE, type Policy, type Role } from './policy.js';
import type { PolicyOp } from './policyOps.js';

/** What founding the workspace again starts from: whose place is taken, and the places to give back. */
export interface Founding {
  /** The owner who lost their identity. */
  owner: string;
  /** Each group's people (and groups) as they were, but the one founding it: [group, who, role]. */
  roles: [string, string, Role][];
}

/** Why `me` may not found the workspace again; null where they may. */
export function mayFoundAgain(policy: Policy, me: string | null): string | null {
  if (!policy.founded) return 'This workspace has no policy yet';
  if (!me || !policy.role(me)) return 'Only someone in the workspace founds it again';
  if (!policy.owner) return 'This workspace has no owner to take the place of';
  if (policy.isOwner(me)) return 'You are its owner: there is nothing to found again';
  return null;
}

/** The places to give back once the workspace is founded again by `me`, as `policy` has them: the owner's, `me`'s. */
export function founding(policy: Policy, me: string): Founding {
  const owner = policy.owner!;
  // By group and whom: the owner's place and the founder's own are one, the higher role of the two.
  const places = new Map<string, [string, string, Role]>();
  const groups = [...policy.groups].sort(([a], [b]) => (a === WORKSPACE ? -1 : b === WORKSPACE ? 1 : a < b ? -1 : a > b ? 1 : 0));
  for (const [group, g] of groups) {
    for (const [who, role] of [...g].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const now = who === owner ? me : who;
      // The one founding it is its owner, in the workspace as an admin already.
      if (now === me && group === WORKSPACE) continue;
      const key = `${group}\0${now}`;
      if (places.get(key)?.[2] !== 'admin') places.set(key, [group, now, role]);
    }
  }
  return { owner, roles: [...places.values()] };
}

/** Where a device founding again keeps the places still to give back. */
export const foundingFile = (stateDir: string) => join(stateDir, 'founded-again.json');

export async function readFounding(stateDir: string): Promise<Founding | null> {
  try {
    const v = JSON.parse(await readFile(foundingFile(stateDir), 'utf8')) as Founding;
    return typeof v?.owner === 'string' && Array.isArray(v.roles) ? v : null;
  } catch {
    return null;
  }
}

export async function writeFounding(stateDir: string, f: Founding): Promise<void> {
  if (!f.roles.length) await rm(foundingFile(stateDir), { force: true });
  else await writeFile(foundingFile(stateDir), JSON.stringify(f));
}

/**
 * The operations that give back the places of those who have come (`policy`, as it is now; `me`, its owner): each
 * person in the workspace their groups and roles as they were (never less than they are), each group in a group;
 * with the places still to give. None where `me` is not its owner (whose they are to give, admins too).
 */
export function placesToGive(policy: Policy, me: string | null, f: Founding): { ops: Extract<PolicyOp, { t: 'grant' }>[]; left: [string, string, Role][] } {
  if (!me || !policy.isOwner(me)) return { ops: [], left: f.roles };
  const ops: Extract<PolicyOp, { t: 'grant' }>[] = [];
  const left: [string, string, Role][] = [];
  const rank = (r: Role | null | undefined) => (r === 'admin' ? 2 : r === 'member' ? 1 : 0);
  for (const entry of f.roles) {
    const [group, who, role] = entry;
    const nested = who.startsWith('group:');
    // A person, once they have come; a group, once the workspace is founded (it names no one until they come).
    if (!nested && !policy.role(who)) {
      left.push(entry);
      continue;
    }
    const has = policy.groups.get(group)?.get(who);
    if (rank(has) < rank(role)) ops.push({ t: 'grant', group, who, role });
  }
  // The workspace's first, so a person is in it before another group takes them.
  ops.sort((a, b) => (a.group === WORKSPACE ? -1 : b.group === WORKSPACE ? 1 : 0));
  return { ops, left };
}
