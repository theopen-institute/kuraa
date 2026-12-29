// Types shared by the client's components.
import type { FormatType } from '@kuraa-writer/kernel';
import type { BlockRenderer } from '@kuraa-writer/format-kit';
import type { EditorFormat } from '@kuraa-writer/prosemirror-kit';
import type { Page } from '@kuraa-writer/page-kit';
import type { SyncState } from '@kuraa-writer/page-kit';
import type { ConnectionStatus, Peer } from '@kuraa-writer/session/client';
import type { DeletedElsewhere } from '@kuraa-writer/core-routes';
import type { NotKeptFile, RoomInfo } from './api.js';
import type { CopiesNews } from './claims.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import type { SyncHealth } from './syncTrouble.js';

export interface AppProps {
  /**
   * Formats this client has: document types it can edit, and shown types (0198: files shown as they are, a PDF).
   * Must be the same implementations the host loads.
   */
  types: FormatType[];
  /** Settings supplied by the shell (desktop app, URL parameters); they win over stored ones. */
  overrides?: Partial<Settings>;
  /** Suggestions from the shell, used only where nothing is stored (e.g. name and email from git). */
  defaults?: Partial<Settings>;
  /** The program the client runs in; a plain web page if omitted. */
  shell?: Shell;
  /**
   * Each format's page half (0428 §1, as a format's component gives it): what its type does in the page, its editor
   * module, its view module (0198: a shown type without one is not opened), its header's form, its languages, its
   * Source view's look and its styles, by its type's id.
   */
  formats?: EditorFormat[];
  /** Features' page parts (definePage), by id (0082, 0417 §3): used where the host has the feature on for the workspace. */
  features?: Record<string, Page>;
  /**
   * Their manifests (each package's `kuraa`, 0403: `@kuraa-writer/own-components`), for the parts started before the
   * host has said how features stand (`navigation: true`: the editor's, 0423 step 4), whose context gives what its
   * manifest names from the start.
   */
  manifests?: readonly { readonly id: string }[];
  /**
   * Block renderers the shell has (0196, step 12; 0242): a fenced block whose language one claims is drawn by it.
   * Each is taken as a component's is, before any component's (the first to claim a language keeps it). One the shell
   * carries for a component (Mermaid's, DAGitty's) names it, so Settings › Components says it with that component (0585).
   */
  blocks?: (BlockRenderer | { renderer: BlockRenderer; component: string })[];
}

export interface Notice {
  kind: 'info' | 'warn';
  text: string;
  /** What can be done about it, as buttons in the note (an outside edit to open or compare). */
  actions?: { label: string; run: () => void; testid?: string }[];
  /** Fades though it has actions (0397: Undo after a delete), as information does; a while longer, to reach them. */
  fades?: boolean;
  /** About the open document (a version of it saved, a link in it that leads nowhere): gone when another is opened. */
  document?: boolean;
}

/** Saving, as the host last said (decision 0037): null while all is well. */
export interface SaveTrouble {
  state: 'paused' | 'failing';
  message: string;
}

/** How the open workspace syncs, apart from any document: asked of its host every few seconds. */
export interface WorkspaceLink {
  /** The host answered when last asked. */
  reachable: boolean;
  /** Other devices, if it syncs with any: how many there are, how many are connected now, and how many are servers' (0099). */
  devices: { online: number; total: number; servers?: number } | null;
  /**
   * Its personal backups, if it has any: the saves they lack, whether one is syncing, and the kind (`sync-git.git`, 0422)
   * of one whose last sync failed, if one did (why: `trouble`).
   */
  online: { pending: number; busy: boolean; failed: string | null } | null;
  /** How it syncs, as facts (0417 §6: `kuraa.sync-state`): each other device's and online copy's standing; null where the host did not say. */
  state?: SyncState | null;
  /** What keeps it from syncing as it should (0377), a line each, read from `state`: none where nothing does. */
  trouble: string[];
  /** How its syncing stands, as its light shows it (0662), read from `state`: none where there is nothing to sync with. */
  health?: SyncHealth | null;
  /** Files deleted outside the app, many at once, held until you say whether they go for everyone (0821). */
  heldDeletions?: string[];
  /** Many files deleted on another device, put away on this one (0822), not yet seen. */
  deletedElsewhere?: DeletedElsewhere[];
  /** Files with changes of yours that were not kept lately (1084): said over the page until seen. */
  notKept?: NotKeptFile[];
  /** What this device's last check of its history found damaged and could not mend (0826); null where nothing. */
  historyProblem?: string | null;
  /** Claims of ownership made in it, and that it goes on as two copies (1074): said over the page until dismissed. */
  copies?: CopiesNews[];
  /** A copy of a workspace that is backed up, itself with no backup (1077): of which kind, and where the other's is. */
  backupWanted?: { kind: string; url: string; another?: true } | null;
}

/** Many files deleted on another device, put away on this one (0822). */
export type { DeletedElsewhere };

/**
 * How a document's room stands, as the core keeps it (rooms.ts, 0423 §4) and the shell shows it: the connection, who is
 * here, edits not sent, written and committed, a note about the document, saving, and its runner.
 */
export interface RoomStatus {
  connection: ConnectionStatus;
  peers: Peer[];
  room: RoomInfo | null;
  unsynced: number;
  lastFlushAt: string | null;
  lastCommitAt: string | null;
  lastCommit: string | null;
  notice: Notice | null;
  /** Saving is paused or failing, and why; null while it works. */
  saving: SaveTrouble | null;
}
