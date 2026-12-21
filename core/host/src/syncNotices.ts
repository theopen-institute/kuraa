// Sync trouble (0391, step 1: the `sync` notice): what keeps a workspace from syncing, as its page's light warns of it
// (0377, the client's syncTrouble.ts), seen by the hub on its own, so it can be told while no page is open: given to the
// notices' listeners each time the hub looks (0628: whoever listens decides when it has lasted long enough to tell).
// Only what the light shows red (0662): syncing that fails, not syncing delayed, which sees to itself or is seen when the
// light is looked at. That is an online copy that fails while the network is there, this device removed from the
// workspace, Kuraas apart where nothing carries this device's work (0995), a server whose disk is full. Being offline is not trouble
// here: the person knows, and nothing is lost meanwhile; nor is an online copy's error while offline, which is only that.
// Said in the page's words (0995 step 8: core-routes' table, the light's), a server's to whoever runs it as theirs.
import { syncTroubleWords as W } from '@kuraa-writer/core-routes';
import type { SyncTrouble } from '@kuraa-writer/host-kit';
import type { PeersStatus } from './peers/peers.js';

/** What keeps it from syncing, and since when where that is known; null where nothing does. */
export type Trouble = SyncTrouble;

/** A sync's error as a line: its first, and not too long. */
const firstLine = (error: string) => {
  const line = error.split('\n').map((l) => l.trim()).find(Boolean) ?? error;
  return line.length > 160 ? `${line.slice(0, 159)}…` : line;
};

/**
 * What keeps a workspace from syncing now: its devices as they stand, and its online copies' errors. `yours`: the keys
 * of the servers this hub's person runs (owner or admin, Your servers), whose trouble is said as theirs to mend.
 */
export function troubleOf(status: PeersStatus | null, errors: readonly string[], yours: ReadonlySet<string> = new Set()): Trouble | null {
  const offline = status?.network?.kind === 'unreachable';
  if (errors.length && !offline) return { line: W.online(firstLine(errors[0]!)), since: null };
  if (!status) return null;
  if (status.removed) return { line: W.removed, since: null };
  const devices = status.devices.filter((d) => !d.related);
  // Kuraas apart, told where the light is red (0995): no device that carries the work (the servers, where there are
  // any, else every other device) syncs with this one. Then this one to be updated, where one runs a newer Kuraa; else
  // its servers, all on an older one, by whoever runs them. Not where another still carries the work: yellow, the light's.
  const servers = devices.filter((d) => d.server);
  const carriers = servers.length ? servers : devices;
  if (carriers.length && carriers.every((d) => d.kuraa === 'newer' || d.kuraa === 'older')) {
    const other = devices.find((d) => d.kuraa === 'newer');
    if (other) return { line: W.newer(other.name), since: null };
    const older = servers.find((d) => d.kuraa === 'older');
    if (older) return { line: yours.has(older.key) ? W.yourServerOlder(older.name) : W.serverOlder(older.name), since: null };
  }
  const full = devices.find((d) => d.server && d.online && d.health?.lowOnSpace);
  if (full) return { line: yours.has(full.key) ? W.yourServerFull(full.name) : W.serverFull(full.name), since: null };
  return null;
}
