// TRANSITION(1013, until 0.39): the checkpoints from before the workspace's log began again let go of, with what the device kept of their chain.
//
// Since 1013 a checkpoint places the whole log (the identities' changes too) and says the state the log makes up to its
// last place; one from before does neither, and no device reads it (checkpoints.ts, checkpointsOf), nor takes it
// (records.ts, judge). So each workspace's log begins again: with no chain read, every device reads the whole log in
// the one order all work out alike (log.ts, logOrder), and the owner's device places it in checkpoints of the new form
// as it opens the workspace (checkpointing.ts). What is left to carry is on each device: the old checkpoints, which
// would sit in its records for good. They go. The handover the device followed in that chain (0942) stays, until
// the new chain places it (identity.ts, `followed`: log.ts reads it as settled). Needed where a checkpoint from
// before is held.
import { carry, type WorkspaceContext } from './carry.js';

/** The log begun again, in a workspace or in your settings' store (settings-log-begun-again.ts): what both carries do. */
export const logBegunAgain = {
  needed: async ({ host }: Pick<WorkspaceContext, 'host'>) => !!host.peers && (await host.peers.node.identity.checkpointsBefore()) > 0,
  carry: async ({ host, log }: Pick<WorkspaceContext, 'host' | 'log'>) => {
    const n = (await host.peers?.node.identity.beginLogAgain()) ?? 0;
    if (n) log(`${n} checkpoints from before let go of: the log of who is in it begins again, placed by its owner's device`);
    // Read again by what is left, and the devices connected told; the owner's device places it after its usual wait.
    if (n) await host.peers?.node.membersChanged().catch(() => undefined);
  },
};

export default carry({
  id: 'log-begun-again',
  // The pin moved first: what is read after the log begins again is read from the pin.
  after: ['genesis-from-start'],
  record: '1013',
  version: '0.37.0',
  until: '0.39',
  scope: 'workspace',
  what: 'the order of changes to who is in it begun again, as its owner\u2019s device places it',
  ...logBegunAgain,
});
