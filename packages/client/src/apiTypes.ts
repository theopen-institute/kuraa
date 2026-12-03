// The host's HTTP API's answers and requests, as the client reads and sends them (api.ts's).
import type { ChunkRef, MadeFrom } from '@kuraa/session/model';
import type { Json } from '@kuraa/feature-kit';

export interface WorkspaceInfo {
  /** What the workspace is called: its own name, the same on every device (0061), else what this device calls it. */
  name: string;
  /** Whether the workspace has a name of its own yet (0061). */
  named?: boolean;
  branch: string; head: string | null; types: { id: string; label: string; version: number }[];
  /** Whether this host runs code chunks: with which engines, in which environment. */
  run?: RunInfo;
}
export interface RunInfo {
  enabled: boolean;
  engines: { id: string; label: string; handles: string[]; packages: boolean }[];
  /** Whether people may install packages here. */
  allowInstalls: boolean;
  /** Where this workspace's code runs, and whether that is available. */
  environment: { id: string; label: string; sandboxed: boolean; available: boolean; message: string } | null;
}
/** Your settings as the hub keeps them (0205): each absent where never set. */
export interface YouSettings {
  name?: string;
  email?: string;
  color?: string;
  /** Formats whose formatting as you type you turned off, by id. */
  editorsOff?: string[];
  /** Features you hid, by id. */
  featuresHidden?: string[];
  /** Each feature's settings for you (0205, part 4), by its id; null in a change: taken away. */
  features?: Record<string, Record<string, Json> | null>;
}
/** Which components the host has, which are on, and what it allows them: set by its operator, shown read-only. */
export interface ComponentsInfo {
  engines: { id: string; label: string; description: string; on: boolean }[];
  /** Places code can run; the one in use is on. */
  environments: { id: string; label: string; description: string; sandboxed: boolean; on: boolean; available: boolean; message: string }[];
  /** Every format the host has, each on (0201). */
  formats: { id: string; label: string; description: string; extensions: string[] }[];
  /** What the host lets code do (0201): its operator's, shown to everyone using it. */
  allows: HostAllows;
}
/** What a host lets code do (0201). */
export interface HostAllows {
  runCode: boolean;
  environment: { label: string; sandboxed: boolean } | null;
  network: boolean;
  write: boolean;
  installs: boolean;
}
export interface PackageInfo { name: string; version: string; source: 'workspace' | 'environment' }
/** A tool (TeX, say): downloaded on request, kept once per computer (the host's tools.ts). */
export interface ToolInfo {
  id: string;
  label: string;
  description: string;
  version: string;
  downloadBytes: number;
  state: 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';
  progress: string | null;
  error: string | null;
  size: number | null;
  installedAt: string | null;
  /** Why it cannot be downloaded here (no build for this kind of computer). */
  unavailable: string | null;
  note: string | null;
  parts: { label: string; added: number } | null;
  /** Fetched by the host itself (pandoc, Typst: 0135): downloadable whether or not code runs there. */
  always?: boolean;
}
export interface ToolsInfo {
  /** People here may download tools and remove them. */
  allowInstalls: boolean;
  arch: string | null;
  tools: ToolInfo[];
}
export interface PackageResult { ok: boolean; message: string; log: string; restart: boolean }
export interface RunRequest { path: string; engine: string; code: string; header: string; chunk: ChunkRef; by: { name: string; email: string; color: string } }
/** A file in the workspace. A document has a title (null if it has none yet); other files have no `title`. */
export interface TreeFile {
  path: string;
  type: string | null;
  title?: string | null;
  /** Conflicts a merge kept in it, to choose between: absent if none. */
  conflicts?: number;
  /** Why the app does not open it (a link, a file not in UTF-8): its type is then null. */
  cannotOpen?: string;
  /** Who reads it, in words, if not everyone in the workspace (a space's file, 0066). */
  readers?: string;
  /** Who may change it, in words, if not anyone (a rule, 0069). */
  writers?: string;
  /** A companion (0082): the document it is kept beside, which the file list shows it with. */
  of?: string;
}
/** The workspace's devices, as the host reports them: every member has the same say. */
export type PeersInfo =
  | { enabled: false; canInvite: boolean }
  | {
      enabled: true;
      /** People here may make invite links, remove devices and rename this one (the operator allows it). */
      canInvite: boolean;
      /** This device, and whose it is (null if no identity says). */
      device: { name: string; key: string; person: string | null; /** The release it runs (0155); null: not a release. */ release?: string | null };
      /** What this computer's network is like for connecting (0053). */
      network?: { kind: 'starting' | 'open' | 'router' | 'hard' | 'unreachable'; tcp: string | null; lan: boolean };
      workspace: { id: string; forkedFrom: string | null };
      devices: { name: string; key: string; person: string | null; online: boolean; /** Not connected here, but to these devices (keys), which say so. */ through: string[]; related: boolean; /** Another copy of the workspace on this computer (0138): it signs with this computer's key, so it is not removed from here. */ thisComputer?: boolean; /** It merges differently (another version of kuraa, or other document types). */ otherVersion: boolean; /** It runs a kuraa that does not sync with this one until one of them is updated. */ kuraa?: 'newer' | 'older' | null; /** The release it said it runs, last it connected (0155). */ release?: string | null; /** How it is connected here (0053). */ via?: 'lan' | 'tcp' | 'tunnel' | 'internet' | null; /** When it was last connected here (ms since 1970). */ lastSeen?: number | null; /** A server's device (0099): in as itself, no person's. */ server?: boolean; /** A server's, connected (0112): whether it holds this device's latest work, and since when it has not. */ holdsMine?: boolean; behindSince?: number | null; /** A server's, connected (0121): how it says it stands. */ health?: { freeBytes: number | null; lastFetch: number | null; lowOnSpace: boolean } | null }[];
      /** This device was removed from the workspace, and no longer syncs. */
      removed?: boolean;
      /** Removed, with no way back in (0138): this copy may start afresh, a workspace of its own. */
      mayStartAfresh?: boolean;
      /** Since when no other device has been connected here (ms since 1970); null while one is, or if there are none. */
      noContactSince?: number | null;
      /** Why the workspace's records are no longer taken on the host's device, if they are not (0136). */
      tooLarge?: string;
      /** The workspace's people, as its policy says (0066). */
      people?: PeopleInfo;
    };

/** Who may change a file (0066): whether you may, and the rule that says so. */
export interface FileAccess {
  canWrite: boolean;
  rule: { path: string; by: string[]; who: string[] } | null;
  /** Whether you may make rules (an admin of the workspace). */
  admin?: boolean;
  you: string | null;
  /** Your changes to it that were not kept (0072: you could not change it), newest first. */
  notKept?: { commit: string; date: string }[];
  /** Who reads it: null for everyone in the workspace; else its audience, and that in words (0066). */
  readers?: { audience: string[]; words: string } | null;
}

/** A file's or folder's permissions (0069), for its Permissions… dialog. */
export interface PermissionsInfo {
  path: string;
  folder: boolean;
  own: { write: string[] | null; read: string[] | null } | null;
  fromAbove: { write: { path: string; by: string[] } | null; read: { path: string; audience: string[] } | null };
  readers: string[] | null;
  admin: boolean;
  canWrite: boolean;
  /** Its readers are a space's that someone else chose, which only they or the owner change (0110). */
  readersLocked?: boolean;
}

/** A file's pages published (0268), for its Publish dialog. */
export interface PublicationsInfo {
  path: string;
  /** Whether you may publish it (and update or unpublish its pages); else why not. */
  may: boolean;
  why: string | null;
  /** It is in a space (0066): read by some people in the workspace, not all. */
  inSpace: boolean;
  /** The web sides of the workspace's servers, where its pages are. */
  servers: string[];
  pages: {
    id: string;
    version: string;
    /** When the version it shows was saved (ms since 1970). */
    at: number | null;
    /** Who last published it: their name, or 'you'. */
    by: string;
    mine: boolean;
    links: string[];
    /** Versions of the file saved since; whether its text is other now. */
    changes: number;
    changed: boolean;
  }[];
}

/** The workspace's write rules and groups (0066). */
export interface RulesInfo {
  /** This computer's key is held by a server (0174: signed in on one): it changes nothing about the workspace. */
  held?: boolean;
  /** Changes to the workspace are signed by your present key, in this browser, once you confirm with your passkey (0174, step 2). */
  present?: boolean;
  admin: boolean;
  rules: { path: string; by: string[] }[];
  groups: { name: string; entries: { who: string; role: 'admin' | 'member'; name: string | null }[] }[];
  /** Every file's and folder's permission (0069): its path (null: private, not one you know). */
  permissions?: { path: string | null; private: boolean; write: string[] | null; read: string[] | null }[];
  /** Changes made at the same time of which the one giving less counted (0078), the latest first: in words, and whether you may make the one that lost again. */
  clashes?: { lost: string; won: string | null; why: string; words: string; redo: boolean }[];
}

/** The workspace's people, by its policy (0066). */
export interface PeopleInfo {
  /** Whether the workspace has a policy yet (no: every member has the same say). */
  founded: boolean;
  /** Whether you may invite people, remove devices and change who is in it. */
  admin: boolean;
  /** The workspace's owner (0070); null: one from before with none. */
  owner?: string | null;
  /** Whether you make, unmake and take out admins: the owner. */
  assignsAdmins?: boolean;
  /** Signed in on a server (0174): its key changes nothing about the workspace; that is done in the Kuraa app. */
  held?: boolean;
  /**
   * `formerly`: the name they went by before, for a while after they changed it (0292); `tag`: the start of their
   * identity ID, where someone else here goes by the same name.
   */
  people: { id: string; role: 'owner' | 'admin' | 'member'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string }[];
  /** The servers in the workspace (0099): each by its key, what its devices call themselves, its devices, and whether this is one. */
  servers?: { key: string; name: string; devices: string[]; you: boolean }[];
  /** Whether you invite and remove servers: the owner (0099). */
  managesServers?: boolean;
  /** Servers taken out before, not blocked (0121): the owner may block one still. */
  formerServers?: { key: string; name: string }[];
  /** The latest removals (0072): people taken out, computers dropped, servers removed (0099); who has confirmed each so far. */
  removals?: { kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[];
}

/** One library a reference key reaches (0177), and what it may do there. */
export interface ReferenceLibraryInfo { id: string; name: string; read: boolean; notes: boolean; write: boolean }
/** A library your key reaches, whether @ searches it, and this computer's copy of it (while it is on). */
export interface YourReferenceLibrary extends ReferenceLibraryInfo {
  on: boolean;
  /** Its notes may be edited in place from Kuraa (0191): only where the person said so. */
  edits?: boolean;
  /** What is marked on its PDFs on the person's devices may be written to it (0251): only where they said so. */
  marks?: boolean;
  copy: { updated: string | null; size: number; problem: string | null } | null;
}
/** A document linked to something outside the workspace (0191), and how it stands: as the host's outside-links.ts. */
export interface OutsideLinkView {
  path: string;
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  what: 'note' | 'notebook';
  /** The library it is in, or the notebook's name, where known. */
  name: string | null;
  /** Kept in step both ways; else from there only, and read only here. */
  both: boolean;
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting';
  why?: string[];
  at?: string;
  /** Where it is, as a page of the feature that keeps it (the Library's item a note is on): the banner's link to it. */
  shownAt?: { feature: string; page: string; arg: Json; label: string };
}
/** Whose a reference key is, and what it reaches: never the key itself. */
export interface ReferenceAccountInfo { name: string; libraries: ReferenceLibraryInfo[] }
export interface ReferenceMatchInfo { id: string; key: string | null; authors: string[]; year: string; title: string; library?: string }
/** The reference sources the host's components bring (Zotero), whose key each has here, and its libraries. */
/** Devices (0181): each the host has, whose account it reaches here (never the pairing), and what it can be sent once paired. */
/** How a credential stands for being on all your computers (0206). */
export interface CredentialSharing {
  travels: boolean | 'if-allowed';
  allowed: boolean;
  shared: boolean;
  why: string | null;
}

export interface PairedDevicesInfo {
  canPair: boolean;
  devices: { id: string; label: string; description: string; account: { name: string; limits?: string } | null; send: { formats: string[] } | null; /** Its pages may be written from Kuraa (0252); null where they cannot be. */ writes: boolean | null }[];
}

export interface ReferencesInfo {
  /** Keys are added here: the host manages its person (0047). */
  canConnect: boolean;
  sources: { id: string; label: string; description: string; account: { name: string; libraries: YourReferenceLibrary[] } | null }[];
}

/**
 * A credential a component asks for (0298), as Settings shows it: what it is for, what is entered, whose account it
 * reaches (never the credential), and how it stands for sharing (0206).
 */
export interface CredentialView {
  /** What it is kept and named by: `references/zotero`, `online/github.com`. */
  name: string;
  kind: 'references' | 'devices' | 'voices' | 'syncs';
  /** Its component's id and name, and what it is called here (for one by site, with the site). */
  component: string;
  componentLabel: string;
  label: string;
  description: string;
  /** For one by site (an online copy's token): the site, as people read it. */
  site?: string;
  credential: { label: string; placeholder: string | null; help: string | null; reach: string | null; user: { label: string; placeholder?: string } | null };
  account: { name: string; limits?: string } | null;
  sharing: CredentialSharing | null;
}

export interface CredentialsInfo {
  /** Credentials are added here: the host manages its person (0047). */
  canConnect: boolean;
  credentials: CredentialView[];
  /** Asked with an address: the names kept for that address's site (one for each component that keeps one by site). */
  forUrl?: string[];
}

/** A place this workspace keeps a copy on and syncs with: an online copy's git server (a sync's target, decision 0059). */
export interface SyncTargetInfo {
  name: string;
  /** Where, with any password left out. */
  url: string;
  lastSync: string | null;
  error: string | null;
  busy: boolean;
  /** Saves here it does not have yet (as far as this device knows); null if unknown. */
  pending?: number | null;
}
/** A sync the host's components bring (the online copy, @kuraa/sync-git), and its targets. */
export interface SyncInfo {
  id: string;
  label: string;
  description: string;
  /** For the form that adds a target: an example address, and how to get one. */
  placeholder: string;
  help: string;
  targets: SyncTargetInfo[];
}

/** An invite link this device made. */
export interface InviteLinkInfo {
  id: string;
  created: number;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used';
}

export interface RoomInfo {
  room: string; path: string; branch: string; type: string; generation: string; baseCommit: string | null;
  lastFlushAt: string | null; lastCommitAt: string | null; lastCommit: string | null; dirty: boolean; uncommitted: boolean;
}
export interface CommitInfo {
  hash: string; author: string; email: string; date: string; subject: string; coAuthors: { name: string; email: string }[];
  /** The file's path in this commit; differs from the current path before a rename. */
  path: string;
  /**
   * A save the host made on its own, a merge it made, any other commit (a named
   * version, one made outside), or changes not kept (0072: made by someone who
   * may not change the file; in its history only).
   */
  kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
}

/** A format by its id: Kuraa's own, or one a renderer on the host describes (0196, step 9). */
export type RenderFormat = string;
/** A document's latest render in one format (the host's renders.ts). */
export interface RenderState {
  path: string;
  format: RenderFormat;
  state: 'rendering' | 'done' | 'failed';
  message: string;
  progress: string | null;
  log: string;
  by: string | null;
  startedAt: string;
  finishedAt: string | null;
  /** The latest output, and what it was made from (0081; absent on renders from before). */
  output: { at: string; size: number; madeFrom?: MadeFrom } | null;
  /** A tool the document needs that this computer lacks, and people may download. */
  needs?: { tool: string; label: string; downloadBytes: number } | null;
}
export interface RenderInfo {
  /** Formats the document can be rendered to here; none if it cannot be. */
  formats: RenderFormat[];
  /** Each of them as people see it and as its output is named (0196, step 9); absent from a host of an earlier release. */
  described?: { id: RenderFormat; label: string; extension: string; mediaType: string }[];
  /** Why it cannot be rendered now, if it cannot. */
  unavailable: string | null;
  renders: RenderState[];
}
