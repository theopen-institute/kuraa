// TRANSITION(1013, until 0.39): your settings' checkpoints from before let go of, their log begun again as each workspace's is (log-begun-again.ts).
import { logBegunAgain } from './log-begun-again.js';
import { carry } from './carry.js';

export default carry({
  id: 'settings-log-begun-again',
  // The pin moved first: what is read after the log begins again is read from the pin.
  after: ['settings-genesis-from-start'],
  record: '1013',
  version: '0.37.0',
  until: '0.39',
  scope: 'settings',
  what: 'the order of changes to who keeps your settings begun again, as this device or another of yours places it',
  ...logBegunAgain,
});
