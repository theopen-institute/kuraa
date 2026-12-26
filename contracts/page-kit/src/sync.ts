// Sync state as a fact (0417 §6, 0418 §6): how each of the workspace's other devices and online copies stands, up to
// date, behind, or failing and why, read by whatever shows it (the warning triangle beside the workspace's name, 0377,
// or a surface of a component's) without the core's words. A page part has it by its token,
// `ctx.service(KURAA_SYNC_STATE)`, its manifest naming it (`"uses": { "kuraa.sync-state": "1.0" }`).
//
// Plain data: no Node, no DOM.
import { coreServicePoint } from './services.js';

/** `kuraa.sync-state` 1.x, a service point of the core's, always given: the sync state's service, the core's. @since kuraa.sync-state 1.0 */
export const KURAA_SYNC_STATE = coreServicePoint<SyncStateService>('kuraa.sync-state', 1);

/** How one stands, in a word. @since kuraa.sync-state 1.0 */
export type SyncLevel = 'up-to-date' | 'behind' | 'failing';

/**
 * Why one is behind or failing. @since kuraa.sync-state 1.0
 *
 * - `sending`: an online copy lacks saves on their way (`pending`), or is syncing now;
 * - `error`: an online copy's last sync failed (`detail`, its error's first line): `behind` while a failure that may
 *   pass is tried again, since `since` (0782), `failing` once it lasts or where someone must act;
 * - `away`: a device not connected now;
 * - `lacks-yours`: a server, connected, that has not taken in this device's latest work (since `since`);
 * - `newer-kuraa`, `older-kuraa`: a device on a Kuraa that does not sync with this one until one is updated;
 * - `full`: a server whose disk is nearly full, taking in no work.
 */
export type SyncReason = 'sending' | 'error' | 'away' | 'lacks-yours' | 'newer-kuraa' | 'older-kuraa' | 'full';

/** How one other device or online copy stands. @since kuraa.sync-state 1.0 */
export interface SyncStanding {
  /** A device of the workspace's, or an online copy (a backup). */
  kind: 'device' | 'online';
  /** Its own: a device's key; an online copy's sync and name (`sync:name`). */
  id: string;
  /** Its name: a device's, an online copy's. */
  name: string;
  /** Whose device it is, by name; null for a server's or none known. */
  person?: string | null;
  level: SyncLevel;
  /** Why, where it is not up to date. */
  why?: { reason: SyncReason; detail?: string };
  /** Since when it has been so (ms since 1970), where known: behind since, last connected. */
  since?: number;
  /** A device: whether it is a server's (always on), and whether it is connected now. */
  server?: boolean;
  connected?: boolean;
  /** An online copy: the saves here it lacks, as far as this device knows. */
  pending?: number;
}

/** How the open workspace syncs, as facts. @since kuraa.sync-state 1.0 */
export interface SyncState {
  /** This device was removed from the workspace, and syncs no more. */
  removed: boolean;
  /** This computer is offline: nothing reaches the others until it is back. */
  offline: boolean;
  /** Since when no other device has been connected here (ms since 1970); null while one is, or there are none. */
  noContactSince: number | null;
  /**
   * Since when some work shared with this device's person has waited here for its key (ms since 1970): sealed while this
   * device was away, its key passed on only by another reader's device. Null or absent where none waits.
   * @since kuraa.sync-state 1.1
   */
  keyAwaitedSince?: number | null;
  /**
   * Work from other devices held back here for part of the workspace's policy this device lacks: whose (the device's
   * name), on what (a branch's name, or `space`), and since when it has waited while some device was connected to ask
   * (ms since 1970; null, none asked yet). Absent or empty where none waits.
   * @since kuraa.sync-state 1.2
   */
  policyWaits?: { what: string; from: string; since: number | null }[];
  /**
   * This device waits for its person's own key, which opens what is sealed for them: another device of theirs, on once,
   * or their recovery key gives it. Absent where it does not wait.
   * @since kuraa.sync-state 1.3
   */
  ownKeyAwaited?: boolean;
  /**
   * This device's person's own key is still to be named by their identity (after an update, or after a device of theirs
   * was removed): `here`, where this device keeps the identity and names it once they confirm it is them; `elsewhere`,
   * where another device or a server does. Absent where it is named.
   * @since kuraa.sync-state 1.4
   */
  ownKeyOwed?: 'here' | 'elsewhere' | 'server';
  /** Each other device and online copy. */
  standings: SyncStanding[];
}

/** The service (`kuraa.sync-state` 1.0): how the open workspace syncs now, and being told as it changes. @since kuraa.sync-state 1.0 */
export interface SyncStateService {
  /** As last read; null before it is, or while the host does not answer. */
  now(): SyncState | null;
  /** Told each time it changes (another workspace opened: null, then its own). Returns how to stop. */
  onChange(fn: (state: SyncState | null) => void): () => void;
}
