// TRANSITION(0940, until 0.37): the checkpoints from before, which name no signing key, said again by the owner's device with its key.
//
// Until 0940 a checkpoint was its device's word, read as the word of whatever signing key the device last said it
// signs with (`signs`): a later `signs` of the device naming another key (a stolen device's, its key revoked, can
// still say one) took every checkpoint the device ever wrote out of the chain. A checkpoint now names the signing key
// it is said with and carries that key's signature. On the owner's device, each checkpoint of the chain that no
// record names a key for is said again as it is (the same ID), signed (checkpointing.ts, signAgain); the chain then
// holds whatever any device says of its keys later. Needed where the chain has one such and this is the owner's
// device; thirty at once, the rest the next time. On any other device, nothing.
import { carry, type WorkspaceContext } from './carry.js';

/** The chain's checkpoints signed again, in a workspace or in your settings' store (settings-checkpoints-signed.ts): what both carries do. */
export const checkpointsSigned = {
  needed: async ({ host }: Pick<WorkspaceContext, 'host'>) => !!host.peers && (await host.peers.node.checkpointing.unsigned()).length > 0,
  carry: async ({ host, log }: Pick<WorkspaceContext, 'host' | 'log'>) => {
    const n = (await host.peers?.node.checkpointing.signAgain()) ?? 0;
    if (n) log(`${n} checkpoints from before said again, signed by this device's signing key`);
  },
};

export default carry({
  id: 'checkpoints-signed',
  record: '0940',
  version: '0.35.0',
  until: '0.37',
  scope: 'workspace',
  after: ['checkpoint-from-base'],
  what: 'the checkpoints of the order of changes to who is in it signed again by the key this device signs with',
  ...checkpointsSigned,
});
