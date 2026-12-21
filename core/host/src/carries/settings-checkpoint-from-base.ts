// TRANSITION(0903, until 0.36): your settings' policy order carried from their base into the first checkpoint, as each workspace's is (checkpoint-from-base.ts).
//
// Your settings' store kept an Autobase as any workspace did, and 0.34.0 carried workspaces alone: the store kept its
// base and its order file, so no checkpoint was ever written for it. Carried here as a workspace is, after its pin is
// moved (settings-genesis-from-start.ts), as the first checkpoint reaches the pin.
import { baseToCheckpoint } from './checkpoint-from-base.js';
import { carry } from './carry.js';

export default carry({
  id: 'settings-checkpoint-from-base',
  record: '0903',
  version: '0.34.1',
  until: '0.36',
  scope: 'settings',
  after: ['settings-genesis-from-start'],
  what: 'the order of changes to who keeps your settings carried from their base into the first checkpoint, and the base taken away',
  ...baseToCheckpoint,
});
