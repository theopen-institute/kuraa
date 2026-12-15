// The host's HTTP API's answers and requests, as the client reads and sends them (api.ts's).
import type { Json } from '@kuraa-writer/feature-kit';
import type { Theme } from '@kuraa-writer/theme-kit';

/** Your settings as the hub keeps them (0205): each absent where never set. */
export interface YouSettings {
  name?: string;
  email?: string;
  color?: string;
  /** Formats whose formatting as you type you turned off, by id. */
  editorsOff?: string[];
  /** Exceptions to that (0662): by workspace, each format's formatting as you type on or off there. */
  editingIn?: Record<string, Record<string, boolean>>;
  /** Features you hid, by id. */
  /** The features for you (0417 §10: a person's) switched on or off, by id; one not named as its manifest's `onByDefault` says. */
  personFeatures?: Record<string, boolean>;
  /** Exceptions to that (0657): by workspace (its id where it syncs, else its id on the hub's list), each feature on or off there. */
  personFeaturesIn?: Record<string, Record<string, boolean>>;
  /** The formatting bar over the text, on a computer (0396): shown (absent: shown). */
  formatBar?: boolean;
  /**
   * Your shortcuts (0526): by slot (`core:settings`, `<feature>:<command>`, `editor:<its key>`), the keys you gave it, as
   * key bindings write them ('Mod-Shift-b'), or '' for none. Absent, or empty: every key as at first.
   */
  shortcuts?: Record<string, string>;
  /** Your name given as the author of the files you export, where a document names none (0458): yes (absent: yes). */
  nameInFiles?: boolean;
  /** Each feature's settings for you (0205, part 4), by its id; null in a change: taken away. */
  features?: Record<string, Record<string, Json> | null>;
  /**
   * Those set otherwise for a workspace (0669): by workspace (as `personFeaturesIn` names them), then by feature, what
   * differs from your default there (null: taken away there); a feature's null in a change: none set otherwise there.
   */
  featuresIn?: Record<string, Record<string, Record<string, Json | null> | null>>;
  /** Names for keys of yours no device names (0454: a browser's present key), by key; shown among your devices. */
  keyNames?: Record<string, string>;
  /** Which server each browser signs in through (0533): a browser's present key, by key, and its server device's key there. */
  browserServers?: Record<string, string>;
  /** The device keeping your identity (0454), by its signing key: a word your devices say to each other, not a proof. */
  identityHolder?: string;
  /** The workspaces as you arranged them (0463), the first first, the first nine ⌘1 to ⌘9 (0532): each a workspace's ref (workspaceKeys.ts). */
  workspaceOrder?: string[];
  /** The theme you chose (0471, step 5): a host's, one of yours or one that comes with the app (0558), with the theme then; or the app's own. */
  theme?: { from: 'host' | 'own' | 'kuraa'; id: string; theme: Theme } | { from: 'app' };
}


/**
 * What this device signed (0743, step 5: GET /api/person/signed): its signer's log since it started, of this device's
 * key and your identity's: counted by role, kind and key, and the last few hundred asks.
 */
export interface SignedLogInfo {
  since: number;
  counts: { role: 'identity' | 'device'; kind: string; key: string; signed: number; refused: number }[];
  recent: { at: number; role: 'identity' | 'device'; kind: string; key: string; refused?: string }[];
}







/**
 * The lost identity this one took the place of on this device (0752): what was carried over from it, and its workspaces
 * here, each with its place there (owner: to found again; in: to be invited back; yours: done; out, or null: nothing).
 */
export interface SucceedsInfo {
  name: string;
  carried: { at: number; settings: number; themes: number; credentials: number } | null;
  /** `admins`, where it was in one otherwise (0753): whom to ask to invite you back in your place. */
  workspaces: { id: string; name: string; dir: string; place: 'owner' | 'in' | 'out' | 'yours' | null; admins?: string[] }[];
}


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


/** A pairing code shown (0171): waiting for the other computer, or how it ended. */
export type PairingState = 'waiting' | 'paired' | 'expired' | 'refused' | 'cancelled';
export interface PairingOffer { id: string; code: string; expires: number }
/** Where a pairing code comes from and is watched: for an invite link, or your identity. */
export interface PairingSource {
  start(): Promise<PairingOffer>;
  state(id: string): Promise<PairingState>;
  cancel(id: string): Promise<void>;
}
