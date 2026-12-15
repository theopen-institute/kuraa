// TRANSITION(0821, until 0.33): your settings' store, founded unsealed before 0821, sealed by a computer of yours as it opens.
//
// Your settings' store was founded unsealed (0778 left it so, *Not decided*). Sealed now, as every workspace is, so that
// your servers carry it as they carry any sealed workspace, reading none of it, and give it back to your recovery key
// (0821). Sealed here on any computer of yours that keeps it, you being its owner and its one person; carried once:
// sealed, it stays so. When it goes, at 0.33, so does the unsealed way.
import { carry } from './carry.js';

export default carry({
  id: 'settings-sealed',
  record: '0821',
  version: '0.31.2',
  until: '0.33',
  scope: 'settings',
  what: 'your settings sealed, as every workspace is, so your servers keep them without reading them',
  needed: async ({ host }) => !!(await host.peers?.maySeal()),
  carry: async ({ host }) => void (await host.peers?.seal()),
});
