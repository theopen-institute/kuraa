// TRANSITION(0778, until 0.33): a workspace from before 0778, unsealed, sealed by its owner's device as it opens.
//
// Every workspace is sealed (0073, *Universal, not an option*). One made from 0778 on is sealed from its start; one made
// before is sealed here, on its owner's device, the one whose word seals it: readers only, the owner reading everything
// only if they then turn it on (Settings › Workspace › Permissions). Needed where the records say the workspace is not
// sealed and this device's person owns it; carried once: sealed, it stays so. A member's device, a server's, or the
// owner's not yet updated, leaves it as it is. Not one its owner chose to make unsealed (0914: its start says so),
// which stays as it is until they seal it. Nor, since 0914 made unsealed the usual way, any workspace a person's hub
// did not make sealed: the hub passes `unsealed` for those, and Peers.maySeal is no. So on a hub this seals nothing
// any more; it goes with its until.
import { carry } from './carry.js';

export default carry({
  id: 'workspace-sealed',
  record: '0778',
  version: '0.31.1',
  until: '0.33',
  scope: 'workspace',
  what: 'sealing it, so each file can be read only by those it is shared with',
  needed: async ({ host, server }) => !server && !!(await host.peers?.maySeal()),
  carry: async ({ host }) => void (await host.peers?.seal()),
});
