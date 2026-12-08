// Sync trouble that lasts (0391, step 1: the `sync` notice): what keeps a workspace from syncing, as its page's light
// warns of it (0377, the client's syncTrouble.ts), seen by the hub on its own, so it is told while no page is open,
// once an hour has gone with it, and once for each time it starts. Being offline is not trouble here: the person knows,
// and nothing is lost meanwhile. What is: an online copy that fails, a server that does not take what this device has,
// no server reached while the network is there, this device removed from the workspace.
import type { PeersStatus } from './peers/peers.js';

/** How long trouble lasts before it is told. */
export const LASTING_MS = 3600_000;

/** What keeps it from syncing, and since when where that is known; null where nothing does. */
export interface Trouble {
  line: string;
  since: number | null;
}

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

/** Each workspace's trouble as seen, and whether it has been told: told once it has lasted, again only once it ends and starts anew. */
export class SyncWatch {
  private readonly seen = new Map<string, { since: number; told: boolean }>();

  /** What is now, for a workspace: the trouble to tell (once), or null. */
  look(workspace: string, trouble: Trouble | null, now = Date.now()): Trouble | null {
    if (!trouble) {
      this.seen.delete(workspace);
      return null;
    }
    const was = this.seen.get(workspace);
    const since = Math.min(was?.since ?? now, trouble.since ?? now);
    const told = was?.told ?? false;
    if (!told && now - since >= LASTING_MS) {
      this.seen.set(workspace, { since, told: true });
      return trouble;
    }
    this.seen.set(workspace, { since, told });
    return null;
  }

  /** A workspace no longer open: forgotten. */
  forget(workspace: string): void {
    this.seen.delete(workspace);
  }
}
