// Sync trouble (0391, step 1: the `sync` notice): what keeps a workspace from syncing, as its page's light warns of it
// (0377, the client's syncTrouble.ts), seen by the hub on its own, so it can be told while no page is open: given to the
// device's list as a condition once it has lasted an hour, and taken away as soon as it syncs again (1114 §3).
// Only what the light shows red (0662): syncing that fails, not syncing delayed, which sees to itself or is seen when the
// light is looked at. That is an online copy that fails while the network is there, this device removed from the
// workspace, Kuraas apart where nothing carries this device's work (0995), a server whose disk is full. Being offline is not trouble
// here: the person knows, and nothing is lost meanwhile; nor is an online copy's error while offline, which is only that.
// Said in the page's words (0995 step 8: core-routes' table, the light's), a server's to whoever runs it as theirs.
import { syncTroubleWords as W } from '@kuraa-writer/core-routes';
import type { NotificationGiven } from '@kuraa-writer/feature-kit';
import type { PeersStatus } from './peers/index.js';

/** What keeps it from syncing (a line), and since when where that is known. */
export interface Trouble {
  line: string;
  since: number | null;
}

/** How long sync trouble lasts before it is raised (1114: the core's `sync`). */
export const LASTING_MS = 3600_000;
/** The key of a workspace's sync trouble in the device's list, and its kind. */
export const SYNC_KEY = 'sync';
export const SYNC_KIND = 'sync';

/** A workspace's sync trouble that has lasted, as a condition: true until it syncs again. */
export function syncCondition(name: string, trouble: Trouble): NotificationGiven {
  return { key: SYNC_KEY, kind: SYNC_KIND, nature: 'condition', title: `${name || 'A workspace'} is not syncing`, body: trouble.line };
}

/** Since when each open workspace's trouble has been seen: lasting once that is an hour, begun anew once it is over. */
export class SyncLasting {
  private readonly since = new Map<string, number>();

  /** A workspace as it stands now: whether its trouble has lasted. */
  look(workspace: string, trouble: Trouble | null, now = Date.now()): boolean {
    if (!trouble) {
      this.since.delete(workspace);
      return false;
    }
    const since = Math.min(this.since.get(workspace) ?? now, trouble.since ?? now);
    this.since.set(workspace, since);
    return now - since >= LASTING_MS;
  }

  /** Every workspace but these forgotten: no longer open. */
  keepOnly(workspaces: ReadonlySet<string>): void {
    for (const id of [...this.since.keys()]) if (!workspaces.has(id)) this.since.delete(id);
  }
}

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
  const devices = status.devices;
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
