// `kuraa.backups` (0422, 0466, 0544): your personal backups of the open workspace, as the core's service to page parts
// gives them. Apart from index.ts since 0792 R7.
import { coreServicePoint } from './services.js';

/** `kuraa.backups` 1.x, a service point of the core's, always given: your personal backups of the open workspace (0422). @since kuraa.backups 1.0 */
export const KURAA_BACKUPS = coreServicePoint<BackupService>('kuraa.backups', 1);

/**
 * Your personal backups of the open workspace (0422, `kuraa.backups` 1.0): kept in your settings, so on each of your
 * computers, and copied to by the core, which fetches, merges and pushes. A panel lists them, adds and removes them;
 * the kinds offered are those contributed to the core's point (host-kit's `GIT_SITES`, `kuraa.git-sites`: the git sites) by the features on for you. Adding and
 * removing are refused, saying why, where this host keeps no settings of yours (`canManage`).
 */
export interface BackupService {
  /** As last read; null before it is, or while the host does not answer. */
  now(): Backups | null;
  /** Told each time they change, and read again every few seconds while anyone listens. Returns how to stop. */
  onChange(fn: (backups: Backups | null) => void): () => void;
  /** One added, of a kind (`BackupKindView.key`), at an address: kept for this workspace in your settings. */
  add(kind: string, address: string): Promise<Backups>;
  /**
   * One removed, by its name: from your settings, so from each of your computers; what is there stays. With
   * `repository` (@since kuraa.backups 1.1, 0544), where it is one Kuraa made (`BackupView.made`), that repository is
   * deleted on its site first: refused, saying why, and nothing removed, where it could not be.
   */
  remove(name: string, options?: { repository?: boolean }): Promise<Backups>;
  /**
   * The core's row for the credential a backup signs in with (its kind's, for its address's site: a token), drawn in
   * the element; nothing where it signs in with none. What is typed there goes to the core alone. Returns how to stop.
   */
  mountCredential(element: HTMLElement, name: string): () => void;
}

/** Your backups of the open workspace, and the kinds offered (`BackupService`). */
export interface Backups {
  /** This host keeps your settings, and so your backups: they may be added and removed here. */
  canManage: boolean;
  kinds: BackupKindView[];
  backups: BackupView[];
}

/** A kind of backup offered (a git site, contributed to `GIT_SITES`), as a panel shows it. */
export interface BackupKindView {
  /** `<feature>.<id>`: `sync-git.git`. */
  key: string;
  label: string;
  description: string;
  placeholder: string;
  help: string;
  /** It signs in with a credential (`GitSite.credential`). */
  credential?: boolean;
}

/** One backup of the open workspace, and how it stands. */
export interface BackupView {
  /** Its name among the workspace's backups. */
  name: string;
  /** Its kind's key, and what people call it. */
  kind: string;
  label: string;
  /** Where, with no password in it. */
  url: string;
  /** When this device and it last had the same work (ISO), if they have. */
  lastSync: string | null;
  /** Why the last sync with it did not go through, if it did not. */
  error: string | null;
  /**
   * What kind of error that is, as the host tells it (0325: `remote-auth`, `remote-unreachable`, `remote-missing` …),
   * where it is one the page has words for: given with the error to `ctx.explain`, said in those words.
   */
  errorKind?: string;
  /** Syncing with it now. */
  busy: boolean;
  /** Saves here it does not have yet, as far as this device knows; null if unknown. */
  pending?: number | null;
  /**
   * Its repository was made by Kuraa, as the workspace was (0466), and may be deleted with it (0544): the site it is on
   * (`github.com`). Absent for one whose address was given, one made before Kuraa kept which it made, and one whose kind
   * cannot delete.
   * @since kuraa.backups 1.1
   */
  made?: { site: string };
  /**
   * Where what is sent to it goes instead, with no password in it: the repository's git settings, or this computer's,
   * rewrite its address (`url.<x>.insteadOf`). Absent where it goes where it says.
   * @since kuraa.backups 1.2
   */
  goesTo?: string;
}
