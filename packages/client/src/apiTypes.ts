// The host's HTTP API's answers and requests, as the client reads and sends them (api.ts's).
import type { ChunkRef, MadeFrom, RunStep } from '@kuraa-writer/run-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { Theme } from '@kuraa-writer/theme-kit';

export interface WorkspaceInfo {
  /** What the workspace is called: its own name, the same on every device (0061), else what this device calls it. */
  name: string;
  /** Whether the workspace has a name of its own yet (0061). */
  named?: boolean;
  branch: string; head: string | null; types: { id: string; label: string; version: number }[];
  /** Whether this host runs code chunks: with which engines, in which environment. */
  run?: RunInfo;
  /** Whether the host opens a workspace file in this computer's own app for its kind (0301): a hub on this computer. */
  opensFiles?: boolean;
}
/** A kind of work a device can do (0368: the host's peers/offers.ts, Offer). */
export type DeviceOffer =
  | { work: 'render'; extensions: string[]; formats: string[]; code: boolean; for: 'nobody' | 'own' | 'members' }
  | { work: 'run'; engines: { id: string; label: string; handles: string[] }[]; environment: { id: string; label: string }; for: 'nobody' | 'own' | 'members' };
export interface RunInfo {
  enabled: boolean;
  engines: { id: string; label: string; handles: string[]; packages: boolean }[];
  /** Whether people may install packages here. */
  allowInstalls: boolean;
  /** Where this workspace's code runs, and whether that is available. */
  environment: { id: string; label: string; sandboxed: boolean; available: boolean; message: string } | null;
  /** Where code cannot run here: which other device of the workspace could (0368), in words. */
  elsewhere?: string;
  /**
   * The devices that would run code for this one (0368), the first to be asked first: what they run, and whether they
   * are online. A chunk none here runs is sent to them.
   */
  runsFor?: { device: string; online: boolean; engines: { id: string; label: string; handles: string[] }[] }[];
}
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
/** Which components the host has, which are on, and what it allows them: set by its operator, shown read-only. */
export interface ComponentsInfo {
  /** The languages code runs in, each with the feature that gives it (0427 §6). */
  engines: { id: string; label: string; description: string; on: boolean; feature: string | null }[];
  /** Places code can run; the one in use is on. */
  environments: { id: string; label: string; description: string; sandboxed: boolean; on: boolean; available: boolean; message: string; feature: string | null }[];
  /** What renders documents, each with the feature that gives it. */
  renderers?: { id: string; label: string; feature: string | null }[];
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
  /** The longest a run may take here, in ms (0137); null: no longest. */
  longestRun?: number | null;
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
  /** The feature it comes with, or the format (0427 §6): Settings lists it in that one's row. */
  component?: string | null;
}
export interface ToolsInfo {
  /** People here may download tools and remove them. */
  allowInstalls: boolean;
  arch: string | null;
  tools: ToolInfo[];
}
export type { PackageResult } from '@kuraa-writer/kernel';
export interface RunRequest { path: string; engine: string; code: string; header: string; chunk: ChunkRef; by: { name: string; email: string; color: string } }
export type RunSessionState = 'none' | 'starting' | 'ready' | 'busy' | 'stopped' | 'failed';
/** A document's session with an engine (R, say), in an environment (a container, say): the host's run-messages.ts's. */
export interface RunSessionInfo {
  path: string;
  engine: string | null;
  environment: string | null;
  state: RunSessionState;
  /** Progress while starting, why it failed or stopped, or a description once ready (the R version). */
  message: string | null;
  /** The live session, if there is one. */
  id: string | null;
  /** What the live session has run, in order: none without one. */
  steps: RunStep[];
}
/** A file in the workspace. A document has a title (null if it has none yet); other files have no `title`. */
/** How a document imported from another workspace stands against it (0415, step 2), as the hub says. */
export interface ImportStanding {
  /** The workspace it is from, by the hub's id, and where the document is in it now. */
  workspace: { id: string; name: string };
  path: string;
  commit: string;
  /** When the document last changed there. */
  changedAt: string | null;
  /** Whether it has changed there since it was imported (or last updated). */
  newer: boolean;
  /** Whether this person may change the import, to update it. */
  mayUpdate: boolean;
}

export interface TreeFile {
  path: string;
  type: string | null;
  title?: string | null;
  /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name), where it has one. */
  icon?: string;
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
  /** Why a file changed on this computer is not committed, so not synced (0373), in words; absent where it is. */
  notSynced?: string;
  /** Kept beside a document that is not there (0800): its path. */
  besideGone?: string;
  /** The owner's (0687): a file whose readers leave them out, held (0110) but kept from their list; opened from Settings › Workspace. */
  unlisted?: true;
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
      devices: { name: string; key: string; person: string | null; online: boolean; /** Not connected here, but to these devices (keys), which say so. */ through: string[]; related: boolean; /** Another copy of the workspace on this computer (0138): it signs with this computer's key, so it is not removed from here. */ thisComputer?: boolean; /** It merges differently (another version of kuraa, or other document types). */ otherVersion: boolean; /** It runs a kuraa that does not sync with this one until one of them is updated. */ kuraa?: 'newer' | 'older' | null; /** The release it said it runs, last it connected (0155). */ release?: string | null; /** How it is connected here (0053). */ via?: 'lan' | 'tcp' | 'tunnel' | 'internet' | null; /** When it was last connected here (ms since 1970). */ lastSeen?: number | null; /** When it last held this device's latest work (0551), as far as this device knows. */ lastSynced?: number | null; /** A server's device (0099): in as itself, no person's. */ server?: boolean; /** A server's, connected (0112): whether it holds this device's latest work, and since when it has not. */ holdsMine?: boolean; behindSince?: number | null; /** A server's, connected (0121): how it says it stands. */ health?: { freeBytes: number | null; lastFetch: number | null; lowOnSpace: boolean } | null; /** What it offers to do (0368), as it says or last said. */ offers?: DeviceOffer[] }[];
      /** This device was removed from the workspace, and no longer syncs. */
      removed?: boolean;
      /** Removed, with no way back in (0138): this copy may be founded again alone (0740), a workspace of its own. */
      mayFoundAlone?: boolean;
      /** Never started (0712): made by an older Kuraa, it waits for its owner to begin it again; `mayBegin`: you are its owner. */
      /**
       * Waiting for its owner (0712): `mayBegin`, this person may begin it again; `startedBy`, whose fresh start of it is on
       * record and not followed (0747: an owner who changed hands before it, which only the old rules could tell), `you`
       * where the start names this person its owner.
       */
      waiting?: { mayBegin: boolean; startedBy?: { you: boolean; name: string } };
      /** Removed only because your identity revoked this device's key, from another device of yours (0433): signing in again brings it back. */
      mayComeBack?: boolean;
      /** Out only as a device added before Kuraa 0.29 (0727), not removed by anyone: signing in again brings it back. */
      addedBefore?: boolean;
      /** Since when no other device has been connected here (ms since 1970); null while one is, or if there are none. */
      noContactSince?: number | null;
      /** Since when some work shared with this device's person has waited here for its key (0777); null where none waits. */
      keyAwaitedSince?: number | null;
      /** Why the workspace's records are no longer taken on the host's device, if they are not (0136). */
      tooLarge?: string;
      /** The workspace's people, as its policy says (0066). */
      people?: PeopleInfo;
      /**
       * How far changes to who is in it and what they may do have settled here (0504): how many of how many, since when
       * (ms since 1970) nothing more has (null: all have), and whether it has stopped for good. Null with none yet.
       */
      settling?: { settled: number; of: number; unmovedSince: number | null; stopped: boolean; heldBack?: 'often' | 'uncounted' } | null;
      /**
       * What this computer made too much of by itself lately, and holds back (0745): of this workspace's shared records,
       * by kind, or of your settings (`settings`); how many in the hour before, and since when (ms since 1970).
       */
      writesHeld?: { kind: string; made: number; since: number; settings?: true }[];
    };

/**
 * What a workspace is made of, counted (0744), for its owner and admins: its records by kind, its history's versions,
 * its folder's files. Facts alone, as the host's health.ts reads them; what is wrong among them, workspaceHealth.ts says.
 */
/**
 * What this device signed (0743, step 5: GET /api/person/signed): its signer's log since it started, of this device's
 * key and your identity's: counted by role, kind and key, and the last few hundred asks.
 */
export interface SignedLogInfo {
  since: number;
  counts: { role: 'identity' | 'device'; kind: string; key: string; signed: number; refused: number }[];
  recent: { at: number; role: 'identity' | 'device'; kind: string; key: string; refused?: string }[];
}

export interface WorkspaceHealthInfo {
  records: {
    held: number;
    lastDay: number;
    weekBefore: number;
    kinds: { kind: string; held: number; inOrder: number; lastDay: number; lastWeek: number }[];
    order: { records: number; settled: number; repeats: number } | null;
    bases: { first: number | null; begunAgain: number; lastDay: number };
  } | null;
  history: { versions: number; since: number | null; lastWeek: number; by: { name: string; versions: number }[] } | null;
  files: { counts: Record<'documents' | 'pictures' | 'pdfs' | 'data' | 'other', number>; bytes: number; largest: { path: string; bytes: number }[] } | null;
  /** What carried it to how this version has it (0754) since Kuraa started there, and what could not be (`why`). None from a host before. */
  carries?: { id: string; record: string; what: string; at: number; carried: boolean; why?: string }[];
  /**
   * Its past versions of large files (0756): this device's mode, what it let go of, how the devices that keep the whole
   * history last answered for it (when, how many asked, wrongly, not at all), and what could not be fetched back. None
   * from a host before.
   */
  pastVersions?: {
    fetched: boolean;
    letGo: { versions: number; bytes: number };
    checked: { at: number; asked: number; wrong: number; unanswered: number } | null;
    lacking: { at: number; versions: number } | null;
  } | null;
  /**
   * The whole copies of it the host knows of (0756), the owner's to keep: itself where it keeps the full history, the
   * servers, and the devices that said they keep it; with how many devices the workspace has. None from a host before.
   */
  wholeCopies?: { devices: number; relying: number; known: { name: string; here: boolean; server: boolean; said: number | null }[] } | null;
}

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
  /** `proposed`, in a sealed workspace: people its audience names whom no reader has agreed to yet (0073, step 2b). */
  readers?: { audience: string[]; words: string; proposed?: string[]; asked?: true } | null;
  /** Where you only read the workspace (0508: not among those chosen to change it): the admins' names, to ask. */
  onlyReading?: string[];
}

/** A file's fields wherever it keeps them (0766), for Document settings (the host's file-fields.ts). */
export interface FileFieldsInfo {
  /** In its header (its format's form shows them), in the file (an Office file's properties), or beside it. */
  place: 'header' | 'properties' | 'beside';
  /** Where they are kept, in a phrase for people; null for a header's. */
  where: string | null;
  /** The fields, by name; null where they cannot be read. */
  fields: Record<string, unknown> | null;
  /** As YAML, to edit; null for none, and for a header's. */
  text: string | null;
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

/** A file's pages published (0268), for its Publish dialog: the feature contract's (0328). */
export type { Publications as PublicationsInfo } from '@kuraa-writer/page-kit';

/** The workspace's write rules and groups (0066). */
export interface RulesInfo {
  admin: boolean;
  rules: { path: string; by: string[] }[];
  groups: { name: string; entries: { who: string; role: 'admin' | 'member'; name: string | null }[] }[];
  /** Every file's and folder's permission (0069): its path (null: private, not one you know). */
  permissions?: { path: string | null; private: boolean; write: string[] | null; read: string[] | null }[];
  /** The owner's alone (0687): files they hold that their file list leaves out, their readers not including them; who reads each in words. */
  notListed?: { path: string; readers: string }[];
  /** Changes that did not count, the latest first: refused where they fell in the one order (0504), or of two made at the same time the one giving more (0078); in words, with why, and whether you may make it again (not where that would change nothing). */
  clashes?: { lost: string; won: string | null; why: string; words: string; redo: boolean }[];
  /**
   * Sealed (0073, step 5): spaces you read whose audience proposes someone you have not agreed to (the owner, by the
   * workspace's rule), each by one of its files, with how many it holds, who reads it now and who is proposed, in words.
   */
  asked?: { path: string; files: number; readers: string; proposed: string }[];
}

/** The workspace's people, by its policy (0066). */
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

export interface PeopleInfo {
  /** Whether the workspace has a policy yet (no: every member has the same say). */
  founded: boolean;
  /** Whether you may invite people, remove devices and change who is in it. */
  admin: boolean;
  /** The workspace's owner (0070); null: one from before with none. */
  owner?: string | null;
  /** Whether you make, unmake and take out admins: the owner. */
  assignsAdmins?: boolean;
  /** Founded again (0689) by someone who has left, in the place of its owner who lost their identity: ask them for a link. */
  /** The claims of ownership made in it (0753), the newest first, each with who joined it. */
  claims?: ClaimShown[];
  /** In a claim (0753): those offered a place who have not joined yet, still in the workspace before. */
  stillBefore?: Named[];
  /** Yours to decide (0702, H5): spaces to carry over to someone's new identity (0689), places to give back (0688). */
  proposed?: { spaces: number; places: number };
  /**
   * Sealed (0073): each file read by its readers alone, servers keeping it unread; `ownerReads`, the owner reads
   * everything too, by the workspace's rule (step 5). Absent: the owner and the servers read everything (0110).
   */
  sealed?: { ownerReads: boolean };
  /**
   * `formerly`: the name they went by before, for a while after they changed it (0292), never of you; `tag`: the start of their
   * identity ID, where someone else here goes by the same name; `continues` (0686): someone who lost their identity,
   * whose place an admin gave this one; `invitedBack` (0740): when a link of this device's, not used yet, was made to invite
   * their new identity back in their place (0738).
   */
  people: { id: string; role: 'owner' | 'admin' | 'member'; name: string | null; devices: string[]; you: boolean; formerly?: string; tag?: string; changes?: boolean; continues?: { id: string; name: string | null }; invitedBack?: number }[];
  /**
   * Who can change the workspace as a whole (0508): everyone in it; the people chosen (each person's `changes` says
   * whether they are; an admin always), the rest reading only; or as its permission for everything says otherwise.
   * Absent from a host before it.
   */
  changers?: 'everyone' | 'chosen' | 'set';
  /**
   * The group of the people who may change it, where they are chosen, or where everyone may and links have put people
   * in it already (0729): named in words (S.rules.changersWords), never by its name, and not listed among the groups.
   */
  changersGroup?: string;
  /** The servers in the workspace (0099): each by its key, what its devices call themselves, its devices, and whether this is one. */
  servers?: { key: string; name: string; devices: string[]; you: boolean }[];
  /** Whether you invite and remove servers: the owner (0099). */
  managesServers?: boolean;
  /** Servers taken out before, not blocked (0121): the owner may block one still. */
  formerServers?: { key: string; name: string }[];
  /** The latest removals (0072): people taken out, computers dropped, servers removed (0099); who has confirmed each so far. */
  removals?: { op: string; kind: 'person' | 'computer' | 'server' | 'server-out'; who: string; by: string | null; confirmedBy: string[] }[];
}

/** A document linked to something outside the workspace (0191), and how it stands: as the host's outside-links.ts. */
export interface OutsideLinkView {
  path: string;
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /** What it is linked to, in its feature's words (0329): the banner's few, and in full on hovering. */
  label: string;
  about: string;
  /** Its name, shown beside the banner's words where it has no page of its feature's: a notebook's, where known. */
  name: string | null;
  /** Kept in step both ways; else from there only, and read only here. */
  both: boolean;
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
  /** An import (pinned, 0415 step 2): how it stands against its source, where this device holds that; the page's own, asked of the hub. */
  standing?: ImportStanding | null;
  why?: string[];
  at?: string;
  /** Where it is, as a page of the feature that keeps it (the Library's item a note is on): the banner's link to it. */
  shownAt?: { feature: string; page: string; arg: Json; label: string };
}
/** How a credential stands for being on all your computers (0206). */
export interface CredentialSharing {
  travels: boolean | 'if-allowed';
  /** Whether it goes to all your computers: as you said, or its component's word (0440: on for one that travels, off for one that asks first). */
  allowed: boolean;
  /** Whether it is sealed in your settings now. */
  shared: boolean;
  why: string | null;
}

/**
 * A credential a component asks for (0298), as Settings shows it: what it is for, what is entered, whose account it
 * reaches (never the credential), and how it stands for sharing (0206).
 */
export interface CredentialView {
  /** What it is kept and named by: `features.device-remarkable/pairing`, `features.references-zotero/key`, `online/github.com`. */
  name: string;
  kind: 'backups' | 'features';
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
  /**
   * In a browser signed in to a server (0539): whether it is kept here (the server's, for you), and whether your
   * computers share one, sealed for them alone; absent anywhere else.
   */
  serverDevice?: { here: boolean; onComputers: boolean };
}

export interface CredentialsInfo {
  /** Credentials are added here: the host manages its person (0047), or is a server device that keeps some (0382, 0385). */
  canConnect: boolean;
  /** A server device (0382, 0385): what is added is kept there, where the server can read it. */
  onServer?: boolean;
  credentials: CredentialView[];
  /** Asked with an address: the names kept for that address's site (one for each component that keeps one by site). */
  forUrl?: string[];
}

/** Your personal backups of this workspace (0422, `/api/backups`): the kinds offered, and how each backup stands. */
export type { Backups as BackupsInfo, BackupView } from '@kuraa-writer/page-kit';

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
/** An invite link this device made. */
export interface InviteLinkInfo {
  id: string;
  created: number;
  /** When it stops working (ms since 1970); 0: never. */
  expires: number;
  /** For one person: the first device it lets in uses it up. */
  once: boolean;
  state: 'active' | 'expired' | 'revoked' | 'used';
  /** used: the name of whom it let in, where known. */
  by?: string;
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

/** Someone, by their identity and name where known. */
export interface Named { id: string; name: string | null }

/** A claim of ownership made in a workspace (0753): by whom, whose ownership, reclaimed or contested, who joined it. */
export interface ClaimShown { claimant: Named; owner: Named; reclaims: boolean; genesis: string; at: number; joined: Named[]; /** Sealed: your spaces that wait for you to come along. */ waitsForYou?: (string | null)[] }

/** What claiming ownership of a workspace here would do (0753), for the Claim ownership dialog (the host's ClaimPlan). */
export interface ClaimPlan {
  you: string;
  owner: Named | null;
  inIt: boolean;
  people: (Named & { role: 'owner' | 'admin' | 'member' })[];
  places: { reclaiming: number; contesting: number };
  claims: ClaimShown[];
  sealed: { path: string | null; readers: Named[] }[];
  links: number;
  servers: { key: string; name: string }[];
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

/** A block's drawing the page sends the host to keep (blockDrawings.ts). */
export interface KeptDrawing {
  language: string;
  text: string;
  renderer: string;
  version: string;
  svg: string;
}
