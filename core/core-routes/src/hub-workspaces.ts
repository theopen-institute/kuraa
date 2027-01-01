// A hub's workspaces (0831 R10e, L8; 0047, 0103, 0393, 0415, 0545): its list, adding one (made, joined by a link,
// a folder opened, from a repository), how a join is going, one found again, moved, deleted or taken off the list, and
// what goes between them (moves, imports). The host's hub-routes.ts answers them (a server's few of them too), the
// page's hubApi.ts asks them.
import { coreRoute, wire } from './route.js';
import type { ImportStanding } from './outside-links.js';
import type { Named } from './peers.js';

/**
 * How a join is going (the host's hub.ts, JoinStatus): waiting for the hub to finish adding another workspace; looking
 * for a computer the workspace is on; connected to one and being let in; copying the workspace from it (`copied`: how
 * far, as git says it); opening it. A new one: making it; starting to sync; handed to a server of yours (`from`: its
 * name); a repository made for its backup (`from`: the site). `slowNetwork`: this computer's network makes direct
 * connections take a few tries.
 */
export interface JoinStatus {
  step: 'pairing' | 'waiting' | 'looking' | 'letting-in' | 'copying' | 'opening' | 'making' | 'syncing' | 'server' | 'backup';
  slowNetwork: boolean;
  /** Joining by a link that names no server (0876). */
  noServer?: true;
  from?: string;
  /** Looked for among its servers (0789): their names. */
  servers?: string;
  copied?: string;
}

/** A workspace of a hub (a host holding many; see the host's hub.ts). */
/**
 * Why a copy waiting for its history (0846) waits: the disk all but full (`room`); the workspace's policy, held by the
 * devices named (`policy`); connected, its history coming (`arriving`); or no device online that has it (`devices`).
 * And (0961): its sealed history here, its key not given it yet by a member's device (`key`); or not waiting at all, a
 * server that carries the workspace sealed and never holds it in the clear (`sealed`, 0757).
 */
export interface HistoryWait {
  why: 'room' | 'policy' | 'arriving' | 'devices' | 'key' | 'sealed';
  /** For `policy`: the devices whose being online would bring it, by name. */
  from?: string[];
  /**
   * How far it has come (0927), where its fetches have said what there is: bytes come of bytes there are (the sealed
   * chains' parts and large files, or a branch's pack), and for how long nothing has come, in ms.
   */
  came?: { came: number; of: number; quiet: number };
}

export interface HubWorkspace {
  id: string;
  name: string;
  /** Its folder, on the hub's computer: told only where this is the hub's owner (0047). */
  path?: string;
  /** Its folder as the device's files app shows it, where its path would mean nothing (a phone's: On My iPhone › Kuraa › Notes). */
  shownAt?: string;
  /** It syncs with other devices. */
  peers: boolean;
  /** Why it is not open, if it is not. */
  error?: string;
  /** It is not open as a newer Kuraa wrote what it needs (0644): this one is to be updated. */
  newer?: true;
  /** It is not open as its folder is gone (0700 step 3): asked where it went. */
  gone?: true;
  /** It is not open as another computer took its folder, and its own history is here, whole (1000 B8): its owner is offered to take it back. */
  takeBack?: true;
  /** It is still opening (0103): what is asked of it waits until it has. */
  opening?: boolean;
  /** The cloud storage service keeping its folder ("iCloud Drive"), if one does (0103). */
  cloud?: string;
  /** A copy that holds none of the workspace's history yet, and waits for it: nothing is written in it meanwhile (0846). */
  awaiting?: true;
  /** While `awaiting`: why, as far as this device can tell (the trial of 0868, 2026-12-18). */
  waits?: HistoryWait;
  /** The workspace's own id, the same on every device that holds it, where it syncs (0394). */
  workspace?: string;
  /** Being copied here from another device of yours (0376, 0467): how it is going, while it is. */
  copy?: JoinStatus;
}

/** A hub's workspaces, and what people may do with them. */
export interface HubList {
  workspaces: HubWorkspace[];
  /** People may add workspaces, and take them off the list. */
  canAdd: boolean;
  /** People may invite others to its workspaces. */
  canInvite: boolean;
  /** Any folder on the host's computer may be opened as a workspace. */
  canOpenFolder?: boolean;
  /** The Preferences may be changed here. */
  canChangeSettings?: boolean;
  /** Why Preferences, opening folders and your identity are not available here, if they are not. */
  ownerOff?: string;
  /** Where new workspaces go (and one moved out of a cloud service's folder), where people may add them. */
  folder?: string;
  /** A newer Kuraa wrote this device's data (0644): nothing of it opens until this one is updated. */
  newer?: true;
  /**
   * Joins by a link that were cut short and are being gone on with (1040): whose device made each link, where it says,
   * and what the join waits for. Not workspaces yet: said where a join under way shows, until each is joined or given up.
   */
  joining?: { from?: string; waits: string }[];
  /**
   * Joins gone on with that were given up, for a reason that will not change, and workspaces that could not be added
   * after the connection of whoever asked was cut (`added`, 1154): said once, with why.
   */
  gaveUp?: { id: string; from?: string; why: string; added?: true }[];
  /** The device has a Trash where a workspace's folder, or its history, goes as it is put away (0545); else (a phone) Kuraa keeps it 30 days, then deletes it. */
  trash?: boolean;
}

/** A repository that could be made for a new workspace's backup (0466): a box in Add a workspace. */
export interface BackupOffer {
  /** What it is asked for by (`sync-git.git@github.com`). */
  key: string;
  site: string;
  /** What the box says (`Back up to GitHub`). */
  label: string;
}

/** How a repository asked for went (0466): its address where it was made, why not where it was not. */
export interface BackupMade {
  key: string;
  label: string;
  url?: string;
  error?: string;
}

/** A server of yours handed a new workspace as it was made (0442), and why not where it was not. */
export interface ServerGiven {
  key: string;
  name: string;
  error?: string;
}

/** The folders in one of the host's computer's folders, to choose one. */
export interface FolderListing {
  path: string;
  parent: string | null;
  home: string;
  folders: { name: string; path: string }[];
}

/** Opening a folder that is not yet a git repository: what to ask before making it one. */
export interface NotRepository {
  name: string;
  path: string;
  entries: number;
}

/**
 * Opening a folder that is a copy of another device's workspace (0696): which kind, for the app to ask how to open it.
 * `yours`: from another computer of yours, opened as this computer's (`device`); `theirs`, a workspace you are not in,
 * and `listed`, one already on your list, opened as a workspace of your own (`own`).
 */
export type CopiedFolder = { path: string; name: string } & (
  | { kind: 'listed'; listedAs: string; listedId: string }
  | { kind: 'yours'; device: string | null }
  | { kind: 'theirs'; whose: string | null }
  /** A duplicate of a folder on this computer, on the same history kept beside it (0700): opened as one's own, with a history of its own. */
  | { kind: 'duplicate'; of: string }
);

/** Where a workspace's folder went (0545): the system's Trash, kept by Kuraa thirty days (its path), or gone already. */
export type PutAway = { trash: true } | { kept: string } | { gone: true };

/** Who does something across workspaces (an import), as their workspaces name them. */
export interface AcrossBy {
  name: string;
  email?: string;
  color?: string;
}

/**
 * What a move across workspaces did (0393, 0798): where each went (`path`, or `paths` for several chosen together), the
 * documents left linking to them, others' own files beside them that stayed, and what the components there did.
 */
export type MovedAcross = { left: string[]; stayed: string[]; notes?: string[] } & ({ path: string } | { paths: string[] });

/** A workspace on the hub's list, by its id there. */
const ID = { id: '[a-z0-9-]+' } as const;
/** A workspace answered as it is shown. */
const SHOWN = wire<{ workspace: HubWorkspace }>();

/** A workspace of a family on this device's list: its id there, its name, and who is in it (1075), its owner first; none where it is not open. */
export interface ForkHere { id: string; name: string; people?: Named[] }

/** A workspace's family, as far as it knows it (1070): the first workspace, and every fork made of it or of one of its forks. */
export interface ForksShown {
  /** This workspace's own ID; null where it syncs with no one, and so is no fork and has none that could be known. */
  workspace: string | null;
  /** The first workspace of the family, which is no fork; `here`, its entry on this device's list and what it is called there, null where it is not on it. None said where you deleted it. */
  origin: { id: string; here: ForkHere | null } | null;
  /** The oldest first, those you deleted left out: each the fork's ID, the workspace it was forked from, who made it (their name where known here), and when. */
  forks: { id: string; from: string; by: { id: string; name: string | null }; at: number; here: ForkHere | null }[];
}

export const HUB_WORKSPACES = {
  /** The hub's workspaces, and what people may do with them (404: a host started on its own, not a hub). */
  list: coreRoute({ method: 'GET', path: '/hub/api/workspaces', reply: wire<HubList>() }),
  /**
   * A workspace added (201): made (`new`), handed to servers of yours and backed up to repositories made as asked, each
   * said given or made, or why not; or joined by a link (`join`). `progress`: the id its join or making is followed by.
   */
  add: coreRoute({
    method: 'POST',
    path: '/hub/api/workspaces',
    body: wire<
      | { kind: 'new'; name: string; servers?: string[]; backups?: string[]; progress?: string; sealed?: boolean }
      | { kind: 'join'; invitation: string; progress?: string | undefined; goOn?: boolean; beside?: boolean; replaces?: string }
    >(),
    reply: wire<{ workspace: HubWorkspace; servers?: ServerGiven[]; backups?: BackupMade[] }>(),
  }),
  /** How a join is going, by the id given to it (404: none under way by it). */
  join: coreRoute({ method: 'GET', path: '/hub/api/joins/:id', reply: wire<JoinStatus>() }),
  /**
   * A folder of the host's computer opened as a workspace (201): one not yet a repository made one only with `init`, a
   * copy of another device's workspace (0696) only `as` the person chose; refused (409) otherwise, saying which.
   * `sealed` (0914): a copy opened as a workspace of your own (`own`) founded sealed; unsealed otherwise.
   */
  openFolder: coreRoute({ method: 'POST', path: '/hub/api/workspaces/open', body: wire<{ path: string; init: boolean; as?: 'device' | 'own' | 'claim'; sealed?: boolean; without?: string[] }>(), reply: SHOWN }),
  /**
   * A workspace duplicated (0914, 201): its folder copied beside it and the copy opened as a workspace of your own, with
   * a history of its own, syncing with no one; `sealed`: founded sealed, unsealed otherwise. Refused (409, `lacking`)
   * where past versions of large files can be had from no device now (1071), with those files' paths: `without` them, it
   * is made all the same (1074), as is a fork, or a duplicate opened by hand.
   */
  duplicate: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/duplicate', body: wire<{ sealed?: boolean; without?: string[] }>(), reply: SHOWN }),
  /**
   * A workspace forked beside itself (1070, 201): its folder copied beside it, and the copy a fork of it, a workspace of
   * its own (1069) with you its owner. Nobody leaves the one forked.
   */
  fork: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/fork', body: wire<{ without?: string[] }>(), reply: SHOWN }),
  /** The forks a workspace knows of (1070), itself among them where it is one, and which of them are on this device. */
  forks: coreRoute({ method: 'GET', path: '/hub/api/workspaces/:id/forks', reply: wire<ForksShown>() }),
  /** A workspace from a git repository by its address (0788, 201): one of your workspaces where it is one of its backups (`yours`), else a copy; with `backup`, backed up there from then on (1154), `unbacked` why not. */
  fromRepository: coreRoute({ method: 'POST', path: '/hub/api/workspaces/repository', body: wire<{ url: string; progress?: string; backup?: true }>(), reply: wire<{ workspace: HubWorkspace; yours?: true; unbacked?: string }>() }),
  /** The folders in a folder of the host's computer (from home, if none is given). */
  folders: coreRoute({ method: 'GET', path: '/hub/api/folders', query: wire<{ path?: string; hidden?: '1' }>(), reply: wire<FolderListing>() }),
  /** The repositories that could be made for a new workspace's backups (0466). */
  backupOffers: coreRoute({ method: 'GET', path: '/hub/api/backup-offers', reply: wire<{ offers: BackupOffer[] }>() }),
  /** A file or folder of one workspace moved into a folder ('' the top) of another (0393); several chosen together (`paths`), each checked before any goes. */
  moveAcross: coreRoute({
    method: 'POST',
    path: '/hub/api/move',
    body: wire<{ from: string; path: string; to: string; folder: string } | { from: string; paths: string[]; to: string; folder: string }>(),
    reply: wire<MovedAcross>(),
  }),
  /** A document of one workspace imported into another (0415), for a link to it. */
  importAcross: coreRoute({ method: 'POST', path: '/hub/api/import', body: wire<{ from: string; path: string; to: string; by: AcrossBy }>(), reply: wire<{ path: string; id: string; already: boolean }>() }),
  /** How an import stands against the workspace it is from (0415, step 2); null where this device does not hold that. */
  importStanding: coreRoute({ method: 'GET', path: '/hub/api/import', query: wire<{ workspace: string; path: string }>(), reply: wire<{ standing: ImportStanding | null }>() }),
  /** An import taken again from the workspace it is from, as the document is committed there now (0415, step 2). */
  updateImport: coreRoute({ method: 'POST', path: '/hub/api/import/update', body: wire<{ workspace: string; path: string; by: AcrossBy }>(), reply: wire<{ commit: string; changed: boolean }>() }),
  /** A workspace whose folder is gone, found where the person says it went (0700 step 3): refused (409) where that folder is not its own. */
  found: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/found', params: ID, body: wire<{ path: string }>(), reply: SHOWN }),
  /**
   * A workspace's folder another computer took, brought here by a service that syncs it, taken back (1000 B8): pointed to
   * this computer's history of it again, and opened. Refused (409) unless that history is here, whole, and the folder's.
   */
  takeBack: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/take-back', params: ID, reply: SHOWN }),
  /** A workspace's folder moved out of one a cloud storage service keeps, into the hub's folder for new workspaces (0103). */
  move: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/move', params: ID, reply: SHOWN }),
  /** Why a workspace may not be deleted (0545), in words for people; null where it may. */
  whyNotDelete: coreRoute({ method: 'GET', path: '/hub/api/workspaces/:id/delete', params: ID, reply: wire<{ why: string | null }>() }),
  /** A workspace you are alone in deleted (0545): on all your computers, each folder put away; refused (409) in words for people. */
  delete: coreRoute({ method: 'POST', path: '/hub/api/workspaces/:id/delete', params: ID, reply: wire<{ ok: true; went: PutAway | null }>() }),
  /** Whether this device holds work of a workspace no other device is known to hold (0545). */
  onlyHere: coreRoute({ method: 'GET', path: '/hub/api/workspaces/:id/only-here', params: ID, reply: wire<{ onlyHere: boolean }>() }),
  /** A workspace taken off the list: its folder stays, or (`folder: away`, 0545) goes to the Trash, else is kept thirty days. */
  remove: coreRoute({ method: 'DELETE', path: '/hub/api/workspaces/:id', params: ID, query: wire<{ folder?: 'away' }>(), reply: wire<{ ok: true; went?: PutAway }>() }),
} as const;
