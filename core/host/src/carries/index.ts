// The carries (0754), one list: each in a file of its own in this folder, run where it applies by run.ts, in the order
// listed here. A carry dropped (its `until` reached, `node dev/scripts/transitions.mjs --due`) goes from here with its file;
// `node dev/scripts/transitions.mjs --check` (pnpm lint) holds this list to the folder.
import type { AnyCarry } from './carry.js';
import backupXwingNamed from './backup-xwing-named.js';
import checkpointFromBase from './checkpoint-from-base.js';
import checkpointsSigned from './checkpoints-signed.js';
import genesisFromStart from './genesis-from-start.js';
import gitHelperGone from './git-helper-gone.js';
import settingsCheckpointFromBase from './settings-checkpoint-from-base.js';
import settingsCheckpointsSigned from './settings-checkpoints-signed.js';
import settingsGenesisFromStart from './settings-genesis-from-start.js';
import settingsSealed from './settings-sealed.js';
import workspaceSealed from './workspace-sealed.js';

// The pin moved (genesisFromStart) before the first checkpoint is carried from the base: it reaches the pin. In your
// settings both before settingsSealed: from the old genesis it reads them as never sealed. The checkpoints signed
// again after the first is carried from the base: there is a chain to sign then.
export const CARRIES: readonly AnyCarry[] = [
  settingsGenesisFromStart,
  settingsCheckpointFromBase,
  settingsCheckpointsSigned,
  settingsSealed,
  workspaceSealed,
  gitHelperGone,
  backupXwingNamed,
  genesisFromStart,
  checkpointFromBase,
  checkpointsSigned,
];

export type { AnyCarry, Carry, Contexts, Scope } from './carry.js';
export { carriedIn, carryDevice, carryHolder, carrySettings, carryWorkspace, type Carried } from './run.js';
