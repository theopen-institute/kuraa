// TRANSITION(1000, until 0.39): a workspace deleted before 0.37 (its entry in your settings sealed as `{ deleted }`, 0545) said under a key of its own
//
// Before 1000 B10, that a workspace of yours was deleted was a value of its entry (`workspace:<id>`), so a computer that
// had been off and wrote the entry later (a rename, a new secret) put the workspace back on every list. Since, it is
// said apart (`deleted:<id>`, yourWorkspaces.ts), which no writer of the entry writes. Each deletion of the old form is
// said so, sealed and signed by the computer that carries it, and dated as it was, so that two computers carrying one
// say the same, and opening the workspace again since (dated later) stands. Only a computer with your settings key can
// read one; one that waits for the key carries them once it has it (YouKeeper.carryAgain).
import { readWorkspaces } from '../you.js';
import { deletionsBefore } from '../yourWorkspaces.js';
import { carry, type SettingsContext } from './carry.js';

/** The deletions of the old form with none said apart, as this computer takes your settings; none where it cannot say them. */
async function waiting(ctx: SettingsContext): Promise<ReturnType<typeof deletionsBefore>> {
  const keys = await ctx.store?.keys();
  // The file as it is, first: only where one waits there are your settings judged, every signature of theirs checked.
  if (!ctx.store || !keys || !Object.keys(deletionsBefore(keys, readWorkspaces(await ctx.store.file()))).length) return {};
  return deletionsBefore(keys, readWorkspaces(await ctx.store.taken()));
}

export default carry({
  id: 'deletions-apart',
  record: '1000',
  version: '0.37.0',
  until: '0.39',
  scope: 'settings',
  what: 'the workspaces you deleted kept deleted, whichever of your computers writes of them later',
  needed: async (ctx) => Object.keys(await waiting(ctx)).length > 0,
  carry: async (ctx) => {
    const entries = await waiting(ctx);
    if (Object.keys(entries).length) await ctx.store!.set(entries, 'Say apart which workspaces you deleted');
  },
});
