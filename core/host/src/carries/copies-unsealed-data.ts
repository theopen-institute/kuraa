// TRANSITION(0868, until 0.41): the sealed copies and pack logs a duplicate brought from the workspace it was copied from, let go of.
//
// Duplicate… (0914) copied a workspace's whole state, its sealed copies with it. A duplicate is a workspace of its own,
// with spaces of its own, so nothing in it reads them, serves them or lets go of them: 132 MB in one of the owner's
// (the trial of 2026-12-28). A duplicate made now goes without (sealedLeft.ts); this takes them out of those made before.
//
// Only where the workspace they are of is on this device too, which has them itself: one of the spaces they name is that
// workspace's everyone-space, whose ID is made from the workspace's own (a fork's, from its origin's: a fork keeps them).
// And only where none is a space of the duplicate's own, as where it was sealed since. Before any workspace opens, so
// nothing has them open. A server's are left: it carries what it can't read.
import { everyoneSpace, Identity, originHere } from '../peers/index.js';
import { repositoryAt } from '../repositoryAt.js';
import { leaveSealed, sealedSpacesIn } from '../sealedLeft.js';
import { stateDirOf } from '../stateDir.js';
import { carry, type DeviceContext } from './carry.js';

/** The folders to carry, each with its repository's state. */
async function toCarry(ctx: DeviceContext): Promise<{ dir: string; stateDir: string }[]> {
  if (ctx.server || !ctx.oneKey) return [];
  const here: { dir: string; stateDir: string; own: string; id: Identity }[] = [];
  for (const dir of ctx.oneKey.folders) {
    try {
      const git = repositoryAt(dir);
      const stateDir = await stateDirOf(git, ctx.log);
      const id = new Identity(git, stateDir);
      const ws = await id.workspace();
      if (ws) here.push({ dir, stateDir, own: everyoneSpace(originHere(ws)), id });
    } catch {
      // A folder that is gone, or no repository: not this carry's to say; left (as device-one-key.ts).
    }
  }
  const found: { dir: string; stateDir: string }[] = [];
  for (const { dir, stateDir, own, id } of here) {
    try {
      const spaces = await sealedSpacesIn(stateDir);
      if (spaces.has(own) || !here.some((o) => o.own !== own && spaces.has(o.own))) continue;
      const policy = await id.policy();
      if (![...spaces].some((s) => policy.spaces.has(s))) found.push({ dir, stateDir });
    } catch (e) {
      ctx.log(`${dir}: its sealed copies not looked at: ${(e as Error).message}`);
    }
  }
  return found;
}

export default carry({
  id: 'copies-unsealed-data',
  record: '0868',
  version: '0.39.0',
  until: '0.41',
  scope: 'device',
  what: 'encrypted copies that a duplicate of a workspace brought with it and never uses removed; the workspace it was copied from keeps its own',
  needed: async (ctx) => (await toCarry(ctx)).length > 0,
  carry: async (ctx) => {
    for (const { dir, stateDir } of await toCarry(ctx)) {
      await leaveSealed(stateDir);
      ctx.log(`${dir}: the sealed copies of the workspace it was copied from let go of`);
    }
  },
});
