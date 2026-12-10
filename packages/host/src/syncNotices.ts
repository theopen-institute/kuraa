// Sync trouble (0391, step 1: the `sync` notice): what keeps a workspace from syncing, as its page's light warns of it
// (0377, the client's syncTrouble.ts), seen by the hub on its own, so it can be told while no page is open: given to the
// notices' listeners each time the hub looks (0628: whoever listens decides when it has lasted long enough to tell).
// Being offline is not trouble here: the person knows, and nothing is lost meanwhile. What is: an online copy that
// fails, a server that does not take what this device has, no server reached while the network is there, this device
// removed from the workspace.
import type { SyncTrouble } from '@kuraa-writer/host-kit';
import type { PeersStatus } from './peers/peers.js';

/** What keeps it from syncing, and since when where that is known; null where nothing does. */
export type Trouble = SyncTrouble;

/** A sync's error as a line: its first, and not too long. */
const firstLine = (error: string) => {
  const line = error.split('\n').map((l) => l.trim()).find(Boolean) ?? error;
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
};

/** What keeps a workspace from syncing now: its devices as they stand, and its online copies' errors. */
export function troubleOf(status: PeersStatus | null, errors: readonly string[]): Trouble | null {
  if (errors.length) return { line: `Its personal backup fails: ${firstLine(errors[0]!)}`, since: null };
  if (!status) return null;
  if (status.removed) return { line: 'This device was removed from the workspace.', since: null };
  const devices = status.devices.filter((d) => !d.related);
  const behind = devices.find((d) => d.server && d.online && d.holdsMine === false && d.behindSince);
  if (behind) return { line: `${behind.name} has not taken what this device has.`, since: behind.behindSince ?? null };
  if (devices.some((d) => d.server) && !devices.some((d) => d.online) && status.network?.kind !== 'unreachable' && status.network?.kind !== 'starting' && status.noContactSince) {
    return { line: 'No server of the workspace has been reached.', since: status.noContactSince };
  }
  return null;
}
