// TRANSITION(0940, until 0.37): your settings' checkpoints from before said again with this device's signing key, as each workspace's are (checkpoints-signed.ts).
import { checkpointsSigned } from './checkpoints-signed.js';
import { carry } from './carry.js';

export default carry({
  id: 'settings-checkpoints-signed',
  record: '0940',
  version: '0.35.0',
  until: '0.37',
  scope: 'settings',
  after: ['settings-checkpoint-from-base'],
  what: 'the checkpoints of the order of changes to who keeps your settings signed again by the key this device signs with',
  ...checkpointsSigned,
});
