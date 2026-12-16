// TRANSITION(0750, until 0.31): your settings, waiting since the 0.29 releases (0712, step 5), started in place.
//
// Your settings' store, founded before 0712 and never started by 0.29.1 on any device of yours, waits for its owner,
// you its one person: started late, in place, by any computer of yours that has it (Identity.startLate), the same genesis
// and secret, so every other device of yours follows the start from the records and none has to be let in again. Needed
// where the store's records say it waits for this device's person, whenever it came here; carried once: started, it
// waits no more.
import { carry } from './carry.js';

export default carry({
  id: 'settings-started-late',
  record: '0750',
  version: '0.29.3',
  until: '0.31',
  scope: 'settings',
  what: 'your settings started again in place, as they waited since the 0.29 releases',
  needed: async ({ host }) => !!(await host.peers?.mayStartLate()),
  carry: async ({ host }) => void (await host.peers?.startLate()),
});
