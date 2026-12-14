// TRANSITION(0773, until 0.33): a workspace from before 0773, unsealed, sealed by its owner's device as it opens.
//
// Every workspace is sealed (0073, *Universal, not an option*). One made from 0773 on is sealed from its start; one made
// before is sealed here, on its owner's device, the one whose word seals it: readers only, the owner reading everything
// only if they then turn it on (Settings › Workspace › Permissions). Needed where the records say the workspace is not
// sealed and this device's person owns it; carried once: sealed, it stays so. A member's device, a server's, or the
// owner's not yet updated, leaves it as it is. When it goes, at 0.33, so does the unsealed way.
import { carry } from './carry.js';

export default carry({
  id: 'workspace-sealed',
  record: '0773',
  version: '0.31.1',
  until: '0.33',
  scope: 'workspace',
  what: 'the workspace sealed, as every workspace is now: each file read by its readers alone',
  needed: async ({ host, server }) => !server && !!(await host.peers?.maySeal()),
  carry: async ({ host }) => void (await host.peers?.seal()),
});
