// The carries (0754), one list: each in a file of its own in this folder, run where it applies by run.ts, in the order
// listed here. A carry dropped (its `until` reached, `node dev/scripts/transitions.mjs --due`) goes from here with its file,
// raising CARRIED_FROM, and from the `after` of those that name it;
// `node dev/scripts/transitions.mjs --check` (pnpm lint) holds this list to the folder.
import type { AnyCarry } from './carry.js';
import backupXwingNamed from './backup-xwing-named.js';
import checkpointFromBase from './checkpoint-from-base.js';
import checkpointsSigned from './checkpoints-signed.js';
import deletionsApart from './deletions-apart.js';
import formatBarTheEditors from './format-bar-the-editors.js';
import genesisFromStart from './genesis-from-start.js';
import podmanBuildMinutes from './podman-build-minutes.js';
import rImagesAnOption from './r-images-an-option.js';
import serverPushMoved from './server-push-moved.js';
import serverReportsMoved from './server-reports-moved.js';
import settingsCheckpointFromBase from './settings-checkpoint-from-base.js';
import settingsCheckpointsSigned from './settings-checkpoints-signed.js';
import settingsGenesisFromStart from './settings-genesis-from-start.js';

/**
 * The lowest version this one carries a device from (1000 R8): a device last on a version before it, updated straight to
 * this one, missed what the carries dropped since then moved (each ran first in the version it came in), and nothing
 * here moves it now. Raised as a carry is dropped, to the version that carry came in, where that is later: 0.31.2's
 * `settings-sealed` and `git-helper-gone` the last so far. Said in the log as Kuraa starts.
 */
export const CARRIED_FROM = '0.31.2';

/** What the log says of it as Kuraa starts. */
export const carriedFromSaid = (): string => `carries: this Kuraa carries a device from ${CARRIED_FROM} on; one last on a Kuraa before ${CARRIED_FROM} is not carried`;

// The pin moved (genesisFromStart) before the first checkpoint is carried from the base: it reaches the pin. The
// checkpoints signed again after the first is carried from the base: there is a chain to sign then.
export const CARRIES: readonly AnyCarry[] = [
  settingsGenesisFromStart,
  settingsCheckpointFromBase,
  settingsCheckpointsSigned,
  deletionsApart,
  formatBarTheEditors,
  backupXwingNamed,
  genesisFromStart,
  checkpointFromBase,
  checkpointsSigned,
  serverReportsMoved,
  serverPushMoved,
  rImagesAnOption,
  podmanBuildMinutes,
];

export type { AnyCarry, Carry, Contexts, Scope } from './carry.js';
export { carriedIn, carryDevice, carryHolder, carryServer, carrySettings, carryWhereSyncing, carryWorkspace, type Carried } from './run.js';
