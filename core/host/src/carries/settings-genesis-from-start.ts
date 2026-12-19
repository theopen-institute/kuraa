// TRANSITION(0915, until 0.36): your settings' store pinned to the fresh start its devices followed, as each workspace is (genesis-from-start.ts).
//
// Your settings' store is a workspace of its own, its owner you, its other devices your computers and the servers you
// handed it to (0830); its policy is judged as any workspace's. Founded before 0915, it was pinned to a genesis of the
// old form with a fresh start after it (0712), and 0.34.0 moved the pin of workspaces alone: a computer of yours
// read its settings' policy from the old genesis, as its owner alone, and turned away the servers that carry it
// (0.34.0, kuraa.theopen.institute refused every 30 s: "the link was used, or revoked"). The same rule moves it here,
// listed before settings-sealed: from the old genesis that carry reads the store as never sealed and seals it again.
import { pinToStart } from './genesis-from-start.js';
import { carry } from './carry.js';

export default carry({
  id: 'settings-genesis-from-start',
  record: '0915',
  version: '0.34.1',
  until: '0.36',
  scope: 'settings',
  what: 'your settings pinned to the fresh start your computers followed, as every workspace is, so the servers that carry them count again',
  ...pinToStart,
});
