// The host's HTTP API's answers and requests, as the client reads and sends them (api.ts's).
import type { PairingOffer, PairingState } from '@kuraa-writer/core-routes';
export type { YouSettings } from '@kuraa-writer/core-routes';

/** How a personal backup of this workspace stands (0422; an online copy's git server before it, 0059): what the warning reads. */
export interface SyncTargetInfo {
  name: string;
  /** Where, with any password left out. */
  url: string;
  lastSync: string | null;
  error: string | null;
  /** What kind of error that is (0325), where the page has words for it. */
  errorKind?: string;
  /** Failing: since when (ms since 1970), and how many syncs in a row (0782). */
  failingSince?: number;
  failures?: number;
  busy: boolean;
  /** Saves here it does not have yet (as far as this device knows); null if unknown. */
  pending?: number | null;
}


/** Where a pairing code comes from and is watched: for an invite link, or your identity. */
export interface PairingSource {
  /** One about to be asked for: made ready, so its words come sooner (0837). */
  ahead?(): Promise<void>;
  start(): Promise<PairingOffer>;
  state(id: string): Promise<PairingState>;
  cancel(id: string): Promise<void>;
}
