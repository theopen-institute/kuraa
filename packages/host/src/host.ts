// The host: relay, bridge, committer and git peer for one workspace.
import type { Held } from './selfWrites.js';
import type { ComponentClient, ComponentInfo, HostLanguage, HostStyle, HostTheme } from './component-packages.js';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { isShownType, shownTypeFor, TypeRegistry, type DocumentType, type FormatType, type ShownText, type ShownType } from '@kuraa-writer/kernel';
import type { FormatService } from '@kuraa-writer/format-kit/host';
import { Relay, type PresenceUser, type RoomMessage } from '@kuraa-writer/session/server';
import type { Budget, Notice, PointsServed } from '@kuraa-writer/feature-kit';
import { DOCUMENT_TYPES_SERVICE, LINKED_DOCUMENTS_SERVICE, RENDERED_SERVICE, WORKSPACE_INDEX_SERVICE, type BroughtExportStyle, type ConvertedFile, type EditedDocument, type HostFeature, type Json, type NoticeEvent } from '@kuraa-writer/host-kit';
import { HostFeatures } from './features.js';
import { keptAs } from './feature-disk.js';
import { blobId, NON_INTERACTIVE } from './git.js';
import type { Repository } from './repository.js';
import { repositoryAt } from './repositoryAt.js';
import { syncGitOf } from './syncGit.js';
import { BACKUP_TOKENS, featureCredential, onCredentialChanged, onFeatureCredentialChanged, siteSignIn } from './credentialed.js';
import type { OtherWorkspacesHere } from './other-styles.js';
import { HttpError } from './errors.js';
import { TEMPORARY_NAME, utf8Text, writeAtomic } from './files.js';
import { followOrders, orderFileOf, ordersAfterCreate } from './order.js';
import { isHiddenPath, WorkspacePaths } from './workspace-paths.js';
import { DeletedFiles } from './deleted-files.js';
import { RoomCache } from './room-cache.js';
import { SLOW_MS, serialQueue, whereAsked } from './serial.js';
import { StopParts, stepTimer, type StepTimer } from './slowSteps.js';
import { NAME_FILE, cleanName, initWorkspace, readWorkspaceName, writeWorkspaceName } from './workspace.js';
import { NOTES_TYPES } from './workspaceFormat.js';
import { extensionOf, newRunId, Runner, type RunOptions } from './runner.js';
import { Downloads } from './downloads.js';
import { HostRuns } from './runs-service.js';
import { DeviceData, DeviceShelves } from './deviceData.js';
import { Comments, Renders, type CompiledBook, type RenderFormat } from './renders.js';
import { chunkHolding, whoCould } from './offers.js';
import type { Asker, RenderAnswer, RenderAsk, WorkAnswer, WorkRun } from './peers/work.js';
import { hashing } from './crypto.js';
import { rendersTo, runs } from './peers/offers.js';
import { Drawings } from './drawings.js';
import { keptFile, personFolderOf } from './kept-files.js';
import type { WorkspacesHere } from './workspaces-here.js';
import { deviceFor, PersonKeys, personFile } from './peers/person.js';
import { renderedService } from './rendered-service.js';
import { formatsService } from './formats-service.js';
import { forgetLinkedDocuments, linkedDocumentsService } from './linked-documents.js';
import { WorkspaceIndex } from './workspace-index.js';
import type { WorkspaceFiles } from './workspace-files.js';
import { readWorkspaceFile } from '@kuraa-writer/run-kit/node';
import { runProviders } from './run-providers.js';
import { createRequestHandler, sameToken, send } from './http.js';
import { hostScope, type PersonScope } from './person-scope.js';
import { gateFor, upgradeAllowed, type RequestGate } from './origins.js';
import { describeOutcome, mergeSignature, NotBrought, WaitingForPolicy, type MergeOutcome } from './merging.js';
import { pausedBecause, readGitState, type GitState } from './git-state.js';
import { oneLine } from './messages.js';
import { holdFolder } from './processLock.js';
import type { Peers, PeerOptions } from './peers/peers.js';
import type { Rooms } from './peers/rooms.js';
import type { GateResult } from './peers/gate.js';
import { Spaces } from './spaces.js';
import type { MadeFrom } from './madefrom.js';
import { gitHistory } from './history.js';
import type { TreeWatcher } from './watch.js';
import { FormatServices } from './format-services.js';
import { CHANGES_PATH, ChangeFeed } from './changes.js';
import { ShownTexts } from './shown-text.js';
import { Committer, creditFor } from './committer.js';
import { SpaceReads } from './space-reads.js';
import { SpaceMoves } from './space-moves.js';
import { Integrator } from './integrate.js';
import { FileList, type FileFacts, type TreeEntry } from './file-list.js';
import { deleteFile, renameFile } from './file-moves.js';
import { FileMaking } from './file-making.js';
import { FileEdits } from './file-edits.js';
import { OutsideChanges } from './outside.js';
import { OutsideFiles } from './outside-files.js';
import { OutsideMoves } from './outside-moves.js';
import { FollowGit } from './follow-git.js';
import { Saving } from './saving.js';
import { RoomOpening } from './room-opening.js';
import { RoomLife } from './room-life.js';
import { RoomSessions } from './room-sessions.js';
import { RoomClosing } from './room-closing.js';
import { DeviceBudget, paced, SAVING_BATTERY, type Paced } from './budget.js';
import { DeviceMemory, type MemoryLevel } from './memory.js';
import { clearTimers, leads, roomKey, RoomTable, type RoomRecord } from './room-records.js';
import { RUNS_SERVICE, STANDARD_FORMATS, type ChunkRef, type RunRecord, type WebAssemblyJobs } from '@kuraa-writer/run-kit';
import { Backups, type BackupStore } from './backups.js';

/** How long stopping waits for the last saves to reach the personal backups (the rest go at the next start). */
const FINAL_PUSH_MS = 8_000;
/** How long a run asked by another device waits for the document as that device has it to reach this one (0368). */
const RUN_SYNC_MS = 20_000;
/** How long a render made for another device is kept for it, to give again from that version (0368, step 5). */
const SERVED_RENDER_MS = 3600_000;
/** How many of a document's runs asked of other devices are remembered as this host's (0368): the latest. */
const ASKED_KEPT = 200;
/** How long a file heard changing on the disk is remembered: longer than a run waits on one (namesKeptMs). */
const HEARD_KEPT_MS = 30_000;

export interface HostTimings {
  /** Serialize this long after the last update. */
  flushMs: number;
  /** Commit a file changed outside the app, no room holding it, this long after it last changed (0373). */
  outsideCommitMs: number;
  /** Commit after this long without updates. */
  idleCommitMs: number;
  /** Commit at least this often during continuous editing. */
  maxCommitMs: number;
  /** Keep a room no one is in here open (still in its session) this long, then leave it. */
  dropMs: number;
  /**
   * A device gone from a session without leaving it (the network): how long the
   * others wait for it to come back before going on without it, in a session of
   * their own (0077).
   */
  rejoinMs: number;
  /**
   * How long a room may hold edits no commit of the holder of its session is proven to hold before the holder is
   * passed over (0246). Unset: `maxCommitMs` and twice `idleCommitMs`, and never under a minute (a holder slowed down by
   * a busy computer is not passed over for it). Tests of passing over set a short one.
   */
  stallMs?: number;
  /** Push to the online copies this long after the last commit (the syncs' delayMs). */
  onlineMs: number;
  /** Fetch from the online copies, merge and push, this often. */
  onlineSyncMs: number;
  /** Look this often at where git is (a branch switched, an operation under way outside the app) while rooms are open. */
  gitPollMs: number;
}

/** How stopping goes, for whoever waits for it (the desktop app's closing page, 0131). */
export interface CloseOptions {
  /** Everything is written and committed on this computer: what is left (pushing, letting go of devices) may be cut short. */
  saved?: () => void;
  /** Each step of a workspace's stopping as it begins, so the closing page shows what is under way (0412). */
  step?: (step: CloseStep) => void;
  /**
   * The app is quitting (0774): this device's notices on the DHT are left to expire, not taken back one by one, which
   * cost every workspace a second or two of quitting and kept nothing safe.
   */
  quitting?: boolean;
}

/**
 * A step of a workspace's stopping (0412): `saving` its open documents on this computer; `sending` the latest to its
 * online copies (`online`, where it has any) and telling its other devices it is going (`devices`, where it has a
 * device network); `done`. The hub adds which workspace it is (`workspace`, its id, and `name`).
 */
export interface CloseStep {
  phase: 'saving' | 'sending' | 'done';
  online?: boolean;
  devices?: boolean;
  workspace?: string;
  name?: string;
}

/** One of the hub's notices' events (0628: host-kit's `NoticeEvent`) of this workspace's: the hub adds which workspace. */
export type HostNoticeEvent = { kind: 'said'; notice: Notice } | Omit<Extract<NoticeEvent, { kind: 'done' }>, 'workspace'>;

export interface HostOptions {
  dir: string;
  /** What the workspace is called to people where it names itself nowhere (default: its folder's name). Its own name wins (0061). */
  label?: string;
  /** The workspace's own name (0061) is now this: read at start, and again when a rename is made here or comes from another device. */
  onName?: (name: string) => void;
  token: string;
  host?: string;
  port?: number;
  /**
   * Whether it listens, at `host` and `port` (the default), or is handed its requests and WebSockets by another
   * server of this process: a hub's workspace (0497), `answer` and `take`. Listening on no port, it has no address.
   */
  listens?: boolean;
  /**
   * Told once it can answer what is read of it from disk (its workspace, its file list, a file's text) while it is still
   * starting to sync: a hub hands it those meanwhile, so a page draws them before syncing has started.
   */
  answersEarly?: (host: Host) => void;
  /**
   * Who may talk to it from a web page (origins.ts). Default: what listening at
   * `host` allows, with no other origins; a hub gives its own, as requests to its
   * workspaces come through it.
   */
  requests?: RequestGate;
  /**
   * What the device saves (0389): its hub's, told by the app what the device says and kept with its person's choices.
   * Default: one of its own, told nothing (spending).
   */
  budget?: DeviceBudget;
  /**
   * What the device says of its memory (0401): its hub's. Told it is short, the host lets go of what it can make
   * again. Default: one of its own, told nothing.
   */
  memory?: DeviceMemory;
  /**
   * What the person may want to hear of while Kuraa is not in front (0391): told to the hub's notices (0628), of this
   * workspace, whose listeners decide what becomes a notification. Default: none told.
   */
  notice?: (event: HostNoticeEvent) => void;
  /** Directory of a built web client to serve at `/`. */
  staticDir?: string;
  identity?: { name: string; email: string };
  /**
   * Formats this host has: document types, and shown types (0198: files shown as they are, a PDF), every one of
   * them on (0201: no host turns one off). Clients must load the same ones. Given by whoever starts the host
   * (0634: Kuraa's programs give @kuraa-writer/formats' `standardTypes`, with the formats' manifests among `manifests`);
   * none where none are given.
   */
  types?: FormatType[];
  /**
   * Shown types' services (0428 §6: a format's host half's `service`), by the type each serves: what the host does for
   * their files beyond serving their bytes. Given with the types (0634: Kuraa's programs give `standardFormatServices`
   * from @kuraa-writer/formats/host, office's LibreOffice), with those of the formats components bring; none where none
   * are given.
   */
  formatServices?: [type: string, service: FormatService][];
  /**
   * Running code chunks: which engines are on, and where code runs (see runner.ts), of those the features contribute
   * (0427 §6: run-providers.ts). Off by default.
   */
  run?: RunOptions;
  /**
   * Where renders run their WebAssembly, for a host that runs none (0300: the app's render page, RenderPage); absent,
   * renderers run it themselves.
   */
  webAssembly?: WebAssemblyJobs;
  /** Where pairing words' OPAQUE steps run, for a host with no WebAssembly (the app's render page); absent, here. */
  opaque?: import('./peers/pairing.js').OpaqueRunner;
  /**
   * Features (0082): their host halves, passed by whoever starts the host (the
   * standard list is @kuraa-writer/features). None by default: the host imports none.
   */
  features?: HostFeature[];
  /**
   * A notes workspace (0601 §2: its format file requires `kuraa-notes`), as startHost finds it: the host has the types it
   * holds alone (NOTES_TYPES: Markdown) and no feature, whatever it is given, and knows the name.
   */
  notes?: boolean;
  /**
   * Whether one of the device's features is on here (0417 §10: Settings › Host), as the hub's settings say:
   * what runs code (0427 §6) is read only from those on. Absent, each as its manifest's `onByDefault` says.
   */
  deviceFeatureOn?: (id: string) => boolean;
  /**
   * The manifests of the components that bring them (0403: Kuraa's own as @kuraa-writer/features gives them,
   * `standardManifests`; those named or in the Components folder as they are loaded): what each feature requires, uses,
   * provides and may do. A feature no manifest brings is given nothing a manifest would name.
   */
  manifests?: readonly unknown[];
  /**
   * What it serves of the core's points (0434 §2, §4): the kits' newest versions, the older majors they still serve, and
   * the translations that serve them (the kits' tables, `CORE_POINTS`, where unsaid). A test gives a point of its own.
   */
  points?: PointsServed;
  /**
   * Themes (0196, step 4): the page's colours and fonts, from components the owner named, checked
   * (themeProblem). Offered to everyone using the host, each choosing their own in Settings › You.
   */
  themes?: HostTheme[];
  /**
   * Styles (0212, step 4): CSS from components the owner named, full access, as code is. Offered to everyone using
   * the host, shown only to those who choose one in Settings › You.
   */
  styles?: HostStyle[];
  /**
   * Language packs (0269): Kuraa's own English, passed by whoever starts the host (@kuraa-writer/language-en), then those of
   * components the owner named, checked (languagePackProblem). Offered to everyone using the host, each choosing their
   * language in Settings › You.
   */
  languages?: HostLanguage[];
  /** Export styles the components named bring (0471, step 4), offered to host parts (WorkspaceContext.exportStyles). */
  exportStyles?: BroughtExportStyle[];
  /** The export styles of the person's other workspaces on this computer (0471, step 4): a hub's own gives them, a server's none. */
  otherStyles?: OtherWorkspacesHere;
  /**
   * The person's workspaces on this device (0629), given to the person parts as `kuraa.workspaces`: a hub that is its
   * person's own gives them, a server's and a server device's none.
   */
  workspacesHere?: WorkspacesHere;
  /**
   * The device's own services for the host's side (0629; platform-kit's `sides`), given to a feature's person part as
   * `ctx.service('platform.<name>')` where its manifest names it: the hub's, its person's alone (their documents given to
   * the system's search as theirs, 0479), each only while the feature is on for this device (a device's feature, 0417
   * §10); null where the device offers none or it is off. Only `searchIndex` so far.
   */
  devicePlatform?: (name: string, feature: string) => object | null;
  /** Components' client halves (0196, step 6), served to the page under /components/ and listed by GET /api/component-clients. */
  clients?: ComponentClient[];
  /** Each package named, as Settings shows it, loaded or not (0196, step 8). */
  components?: ComponentInfo[];
  /** If the folder is not a git repository, make it one (committing what is in it) instead of failing. */
  init?: boolean;
  /**
   * Be one of the workspace's devices: sync git and live rooms with
   * the devices paired with this repository (docs/decisions/0028-peers.md).
   * The first device to do so makes the repository a shared workspace.
   */
  peers?: PeerOptions | boolean;
  /**
   * Let people using the app make invitations and subscription links for this
   * workspace (a hub always does, for its workspaces: every member has the same
   * say, 0038). Making one starts syncing with devices if it is not on, with
   * these options.
   */
  invites?: { peers?: PeerOptions };
  /**
   * People using the app may see, make and import this computer's person's key
   * (person.ts), whose this host's commits are (0034). A hub turns it on while it
   * listens only on this computer (0047): on a server open to the network, its
   * key is its owner's.
   */
  managePerson?: boolean;
  /**
   * Whose this host is: their keys, kept beside their identity's file (PersonKeys, 0719), its hub's person's (0479), on a
   * device several people use each one's. Default: those of the one person this computer keeps (personFile), a host of
   * one person.
   */
  keys?: PersonKeys;
  /**
   * Whether the git program is beside libgit2 for this host's repository, as its person set it (0283's `gitProgram`):
   * each hub's own (0479). Default: useGitProgram's, the process's.
   */
  gitProgram?: boolean;
  /**
   * A workspace file may be opened in this computer's own app for its kind, from the app (0301: open-files.ts). A hub
   * turns it on while it listens only on this computer (0047), and is not a server: whoever uses it is at this computer.
   */
  opensFiles?: boolean;
  /**
   * This host keeps its person's backups (0422): it copies the workspace to those their settings keep for it
   * (`yourBackups`), and they may add and remove them here. A hub turns it on while it listens only on this computer
   * (0047), and in a server device that keeps backups (0382). Everyone sees how they stand, and Sync syncs with them.
   */
  manageOnline?: boolean;
  /**
   * A server device's (0382): its person's backups, signed in to with tokens they give it, kept in `credentials` (a backup's
   * alone: a server device keeps no other credential), and every fetch and push kept from this computer's own git set-up
   * (NetworkOptions.confined): https addresses alone, to sites not on this computer's own network.
   */
  deviceBackups?: { credentials: string };
  /** The person's settings, where their backups are kept (0422): the hub's; none where it keeps none of theirs. */
  yourBackups?: () => BackupStore | null;
  /**
   * A server device's (0385, 0427 §5): the credentials its person may keep there, entered in the server device as on a computer of theirs
   * and kept in `folder` (the server device's own, beside its backups' tokens), never with the server's own person's or another
   * server device's: each feature's credential that says `serverDevice: true` (a tablet's pairing); with what the features keep for
   * them (`kept`), and their parts for them while
   * the server device runs. No reference library's key or voice's is kept there. Absent: `--no-device-credentials`.
   */
  deviceCredentials?: { folder: string };
  /**
   * A server device's (0539): what it may know of what your computers keep sealed, so Settings says what is there and that it
   * is not here: the credentials they share, by name; none of what any holds. Absent anywhere but a server device.
   */
  serverDeviceSees?: () => Promise<{ credentials: string[] } | null>;
  /**
   * Watch the folder for edits made outside the app (default yes; watch.ts). Not a
   * server's (0099): nothing edits its folder, and on Linux watching takes one
   * watch for every folder in it, which runs out with many large workspaces.
   */
  watchFiles?: boolean;
  /**
   * Who acts for the person across their workspaces (0613 2G: person-scope.ts): a hub's, in every workspace it holds and
   * your settings' store. Absent: this host alone, in its own workspace (hostScope).
   */
  person?: PersonScope;
  /**
   * Rename this device in every workspace of its hub (0332), where a hub keeps its name: a rename in one workspace's
   * Devices is the device's. Else this workspace's alone.
   */
  renameDevice?: (name: string) => Promise<unknown>;
  /** Your settings' store, for the credentials you share among your computers (0206): null where this host does not keep it. */
  youCredentials?: () => import('./shared-credentials.js').CredentialStore | null;
  /** The key to seal them with now (0660: SettingsKeys.sealKeyNow), or null while this computer waits for it. */
  youSealKey?: () => Promise<Buffer | null>;
  /**
   * Your settings as the hub keeps them (0205), for a feature's part for you to read its own (`PersonContext.settings`,
   * 0417 §4): null where it keeps none. Told as they change through `yourSettingsChanged`.
   */
  yourSettings?: () => Promise<{ features?: { [id: string]: unknown }; personFeatures?: Record<string, boolean>; personFeaturesIn?: Record<string, Record<string, boolean>> } | null>;
  /** What your settings held back of what they commit by themselves (0745: YouKeeper.held), for Settings to say. */
  settingsHeld?: () => Held[];
  timings?: Partial<HostTimings>;
  log?: (msg: string) => void;
}


export const DEFAULT_TIMINGS: HostTimings = { flushMs: 2000, outsideCommitMs: 2000, idleCommitMs: 30_000, maxCommitMs: 300_000, dropMs: 15 * 60_000, rejoinMs: 5000, onlineMs: 5_000, onlineSyncMs: 5 * 60_000, gitPollMs: 1000 };

export class Host {
  /** The document types this host has, every one on (0201). */
  readonly registry = new TypeRegistry();
  /** Every document type this host has. */
  private readonly allTypes: DocumentType[];
  /** Every shown type this host has (0198): nothing but the file list and the formats know them. */
  readonly shown: ShownType[];
  /**
   * The same, to merge by: merges read files with every type the host has, its features' companions too, whether or
   * not a feature is on.
   */
  private readonly mergeTypes = new TypeRegistry();
  /** How this device merges, for other devices to compare (merging.ts). */
  readonly mergeSignature: string;
  readonly git: Repository;
  /** The spaces this device holds: files read only by an audience (spaces.ts, 0066); set at start. */
  spaces!: Spaces;
  readonly dir: string;
  readonly token: string;
  /** Who may talk to it from a web page (origins.ts). */
  readonly requests: RequestGate;
  readonly timings: HostTimings;
  /** What the device saves (0389): what the host does on its own is paced by it. */
  readonly budget: DeviceBudget;
  /** Told of the budget's changes (onBudget) until this host closes, through one listener to the hub's budget. */
  private readonly budgetHeard = new Set<(b: Budget) => void>();
  private readonly stopBudget: () => void;
  /** What the device says of its memory (0401), and the components told of it (onMemoryLow). */
  readonly memory: DeviceMemory;
  private readonly memoryHeard = new Set<(level: MemoryLevel) => void>();
  private readonly stopMemory: () => void;
  /** Online copies synced on their own (0389: paced by the budget), and what stops it. */
  private onlineClock: Paced | undefined;
  private stopOnlineBudget: (() => void) | undefined;
  private stopTokenWatch: (() => void) | undefined;
  /** Its person's backups of this workspace (0422), where this host keeps them (`manageOnline`); null elsewhere. */
  backups: Backups | null = null;
  /** Features (0082): loaded, on or off, for this workspace; their companions, rooms' state, events and routes (features.ts). */
  readonly features: HostFeatures;
  readonly workspace: string;
  /** Committing (committer.ts): given the host itself, as little of it as CommitterHost names. */
  private readonly commits = new Committer(this);
  /** The workspace as each audience reads it (space-reads.ts). */
  private readonly reads = new SpaceReads(this);
  /** Spaces' files moved, carried and brought in (space-moves.ts): given the host, and these of its own. */
  /** Work brought in, and merges made (integrate.ts): given the host, and these of its own. */
  private readonly integrator: Integrator = new Integrator(this, {
    mergeTypes: () => this.mergeTypes,
    rooms: () => this.records,
    checkOutside: (rec) => this.outside.checkOutside(rec),
    makeWayForOwn: (head, next) => this.spaceMoves.makeWayForOwn(head, next),
    showWhatOwnGaveUp: (head, next) => this.spaceMoves.showWhatOwnGaveUp(head, next),
  });
  private readonly spaceMoves: SpaceMoves = new SpaceMoves(this, {
    roomAt: (branch, path) => this.records.at(branch, path),
    current: (rec) => this.life.current(rec),
    closeGone: (rec, to) => this.closing.closeGone(rec, to),
    checkOutside: (rec) => this.outside.checkOutside(rec),
    unmarkWritten: (rec) => this.roomCache.unmarkWritten(rec),
    policyTrailer: () => this.commits.policyTrailer(),
    signRaw: (raw) => this.commits.signRaw(raw),
    commitRemoval: (path, message) => this.commits.commitRemoval(path, message),
  });
  /** The rooms open, or kept warm, here (room-records.ts). */
  private readonly records = new RoomTable();
  private relay!: Relay;
  runner!: Runner;
  /** What components fetch when first needed (downloads.ts, 0625), whoever's they are. */
  readonly downloads = new Downloads((m) => this.log(m));
  private stopDownloads: (() => void) | null = null;
  /** Documents rendered to HTML, Word, PDF and EPUB (renders.ts). */
  renders!: Renders;
  /** Shown types' services (0219), each its format's own (0428 §6). */
  formatServices!: FormatServices;
  /** Blocks' drawings, sent by pages and kept for renders (0196, step 12: drawings.ts). */
  drawings!: Drawings;
  /** Every page of the workspace told when its files change, a document open or not (0204). */
  changes: ChangeFeed | null = null;
  private cacheDir = '';
  /** What the host keeps of its rooms in the room cache for its next start (room-cache.ts). */
  private readonly roomCache = new RoomCache(() => this.cacheDir);
  /** What a delete took away, held a while so it can be undone (0397), beside the room cache. */
  readonly deleted = new DeletedFiles(() => join(this.cacheDir, '..', 'deleted'), (p) => this.resolvePath(p, { link: 'self' }), (m) => this.log(m));
  /** The text of files shown as they are, read by their formats and kept on this device (0213: search finds words in PDFs). */
  readonly shownTexts = new ShownTexts({ dir: async () => join(await this.git.gitDir(), 'kuraa', 'text'), log: (m) => this.log(m) });
  /** What the file list shows of files not open in a room, by path, with the file's size and time when read. */
  private readonly factsCache = new Map<string, FileFacts>();
  /** The workspace's files, as the file list shows them (file-list.ts). */
  /** The files the app makes (file-making.ts). */
  private readonly making = new FileMaking(this);
  /** Rooms as other devices see them (room-sessions.ts): given the host, and these of its own. */
  private readonly sessions: RoomSessions = new RoomSessions(this, {
    rooms: () => this.records,
    relay: () => this.relay,
    current: (rec) => this.life.current(rec),
    scheduleDrop: (rec) => this.life.scheduleDrop(rec),
    applyOutside: (rec, text, quiet) => this.outside.applyOutside(rec, text, quiet),
  });
  /** Rooms in the relay, from their first client to their session left (room-life.ts): given the host, and these of its own. */
  private readonly life: RoomLife = new RoomLife(this, {
    closed: () => this.closed,
    rooms: () => this.records,
    relay: () => this.relay,
    roomCache: () => this.roomCache,
    writeOwn: (rec, leaving) => this.saving.writeOwn(rec, leaving),
    saveUnsaved: (rec) => this.saving.saveUnsaved(rec),
    keepRecord: (rec) => this.opener.keepRecord(rec),
  });
  /** Rooms opened (room-opening.ts): given the host, and these of its own. */
  private readonly opener: RoomOpening = new RoomOpening(this, {
    relay: () => this.relay,
    rooms: () => this.records,
    scheduleDrop: (rec) => this.life.scheduleDrop(rec),
    roomCache: () => this.roomCache,
    onBranch: () => this.following.onBranch,
    applyOutside: (rec, text) => this.outside.applyOutside(rec, text),
  });
  /** Rooms saved (saving.ts): given the host, and these of its own. */
  private readonly saving: Saving = new Saving(this, {
    closed: () => this.closed,
    rooms: () => this.records,
    relay: () => this.relay,
    current: (rec) => this.life.current(rec),
    broadcast: (rec, message) => this.broadcast(rec, message),
    featureView: (rec) => this.life.featureView(rec),
    parsedOf: (rec, doc) => this.life.parsedOf(rec, doc),
    widened: (rec) => this.reads.widened(rec),
    keepAside: (rec, space) => this.closing.keepAside(rec, space),
    folderGone: (rec) => this.closing.folderGone(rec),
    movedOutside: (rec) => this.closing.movedOutside(rec),
    branchGone: (rec, text) => this.closing.branchGone(rec, text),
    saveBeside: (rec, content) => this.outside.saveBeside(rec, content),
    applyOutside: (rec, text, quiet) => this.outside.applyOutside(rec, text, quiet),
    roomCache: () => this.roomCache,
    commits: () => this.commits,
    gitState: () => this.following.gitState,
  });
  /** Git followed as others move it (follow-git.ts): given the host, and these of its own. */
  private readonly following: FollowGit = new FollowGit(this, {
    closed: () => this.closed,
    rooms: () => this.records,
    relay: () => this.relay,
    broadcast: (rec, message) => this.broadcast(rec, message),
    checkOutside: (rec) => this.outside.checkOutside(rec),
    ensureRecord: (path) => this.opener.ensureRecord(path),
    commitSpaceOn: (id, branch, paths, message) => this.commits.commitSpaceOn(id, branch, paths, message),
  });
  /** Rooms closed for good, their file gone (room-closing.ts): given the host, and these of its own. */
  private readonly closing: RoomClosing = new RoomClosing(this, {
    rooms: () => this.records,
    relay: () => this.relay,
    current: (rec) => this.life.current(rec),
    broadcast: (rec, message) => this.broadcast(rec, message),
    unmarkWritten: (rec) => this.roomCache.unmarkWritten(rec),
    removeUnsaved: (key) => this.roomCache.removeUnsaved(key),
    discardUnsaved: (key) => this.roomCache.discardUnsaved(key),
    setAsideInSpace: (path, space, bytes, by) => this.spaceMoves.setAsideInSpace(path, space, bytes, by),
    addedBy: (rev, path) => this.spaceMoves.addedBy(rev, path),
    takenByCommit: (path) => this.integrator.takenByCommit(path),
  });
  /** Files changed outside the app that no room holds, committed (outside-files.ts, 0373). */
  private readonly outsideFiles: OutsideFiles = new OutsideFiles(this, {
    // A room holds the file: its own, or one a feature keeps beside its document (0082). The room commits it.
    held: (path) => {
      if (this.records.hasPath(path)) return true;
      const doc = this.features.documentOf(path);
      return !!doc && this.records.hasPath(doc);
    },
    // A move made in the file browser, done as the app does one (0800).
    moves: new OutsideMoves(this),
  });
  /** Changes made outside the app, taken in (outside.ts): given the host, and these of its own. */
  private readonly outside: OutsideChanges = new OutsideChanges(this, {
    rooms: () => this.records,
    relay: () => this.relay,
    current: (rec) => this.life.current(rec),
    broadcast: (rec, message) => this.broadcast(rec, message),
    roomHere: (path) => this.opener.roomHere(path),
    folderGone: (rec) => this.closing.folderGone(rec),
    movedOutside: (rec) => this.closing.movedOutside(rec),
    closeGone: (rec, to) => this.closing.closeGone(rec, to),
    takenByCommit: (path) => this.integrator.takenByCommit(path),
    commitSoon: (path) => this.outsideFiles.soon(path),
  });
  /** Files changed by the app (file-edits.ts): given the host, and these of its own. */
  private readonly edits: FileEdits = new FileEdits(this, {
    roomHere: (path) => this.opener.roomHere(path),
    roomAt: (branch, path) => this.records.at(branch, path),
    current: (rec) => this.life.current(rec),
    applyOutside: (rec, text, quiet) => this.outside.applyOutside(rec, text, quiet),
    applyDoc: (rec, doc, text) => this.outside.applyDoc(rec, doc, text),
  });
  private readonly files: FileList = new FileList(this, {
    facts: () => this.factsCache,
    roomAt: (branch, path) => this.records.at(branch, path),
    current: (rec) => this.life.current(rec),
    notSynced: (path) => this.outsideFiles.notSynced.get(path),
  });
  /** The workspace's other devices, when this host is one of them (see peers/). */
  peers: Peers | null = null;
  /** Live editing across those devices (peers/rooms.ts, 0077): made by this host for its peers, there while they are (0601). */
  peerRooms: Rooms | null = null;
  private closed = false;
  address: AddressInfo | null = null;
  /** Where workspace paths are on the disk: inside it, never .git, never through a link (workspace-paths.ts). */
  private readonly paths: WorkspacePaths;
  private gitDirPath = '';
  private gitPoll: NodeJS.Timeout | undefined;
  /** Documents linked to notes in a reference library kept in step (0177), while the host manages its person. */
  private leavePersonParts: (() => Promise<void>) | undefined;
  /** A feature's person part's routes here, once person parts have been joined. */
  private personRoutes: ((id: string) => readonly import('@kuraa-writer/host-kit').PartRoute[] | undefined) | undefined;
  /** A person part's service, and what one contributes (0427 §5), once person parts have been joined. */
  private personService: ((name: string, from: readonly string[]) => object | undefined) | undefined;
  private personContributes: ((id: string) => readonly import('@kuraa-writer/host-kit').Contribution[]) | undefined;
  /** Your settings changed (0205): the features' parts for you told, each of its own (0417 §4), once they are joined. */
  yourSettingsChanged: (() => void) | undefined;
  /** Who acts for this host's person across their workspaces (0613 2G): its hub's, else this host alone. */
  readonly person: PersonScope;

  constructor(readonly options: HostOptions) {
    this.person = options.person ?? hostScope(this);
    this.dir = resolve(options.dir);
    this.paths = new WorkspacePaths(this.dir);
    this.token = options.token;
    this.requests = options.requests ?? gateFor(options.host ?? '127.0.0.1');
    this.workspace = basename(this.dir);
    this.timings = { ...DEFAULT_TIMINGS, ...options.timings };
    this.budget = options.budget ?? new DeviceBudget();
    this.stopBudget = this.budget.onBudget((b) => {
      for (const fn of this.budgetHeard) {
        try {
          fn(b);
        } catch (e) {
          this.log(`could not take the device's budget: ${(e as Error).message}`);
        }
      }
    });
    this.memory = options.memory ?? new DeviceMemory();
    this.stopMemory = this.memory.onShort((level) => this.memoryShort(level));
    const identity = options.identity;
    this.git = repositoryAt(this.dir, {}, options.gitProgram === undefined ? {} : { program: options.gitProgram });
    if (identity) this.git.setAuthor(identity);
    // A notes workspace: Markdown alone, so that this host reads and merges its files as the notes app does (0601 §2).
    const formats = (options.types ?? []).filter((t) => !options.notes || (!isShownType(t) && NOTES_TYPES.includes(t.id)));
    this.allTypes = formats.filter((t): t is DocumentType => !isShownType(t));
    this.shown = formats.filter(isShownType);
    for (const t of this.allTypes) this.registry.register(t);
    this.features = new HostFeatures(this.featurePort(), options.notes ? [] : options.features, options.manifests, options.points);
    // Features' file types (their companions, say): always on, and merged by, whether or not the feature is on (0082).
    const featureTypes = this.features.types();
    for (const t of featureTypes) this.registry.register(t);
    for (const t of [...this.allTypes, ...featureTypes]) this.mergeTypes.register(t);
    this.mergeSignature = mergeSignature([...this.allTypes, ...featureTypes]);
  }

  log(msg: string): void {
    this.options.log?.(msg);
  }

  /**
   * Whose this host is (HostOptions.keys): their keys, beside their identity's file (0719), its hub's. A host on its own
   * is the one person's this process keeps, as it is when asked (personFile: KURAA_PERSON, or whoever is signed in).
   */
  get keys(): PersonKeys {
    return this.options.keys ?? new PersonKeys(personFile());
  }

  /**
   * Every component, and what the host allows them (0201). Set by the host's options (flags, its operator's
   * settings); people using the app only see them. Every format it has is on.
   */
  async components() {
    const run = await this.runner.catalog();
    return {
      engines: run.engines,
      environments: run.environments,
      renderers: run.renderers,
      formats: [
        ...this.allTypes.map((t) => ({ id: t.id, label: t.label, description: t.description ?? '', extensions: t.extensions ?? [] })),
        ...this.shown.map((t) => ({ id: t.id, label: t.label, description: t.description ?? '', extensions: [] })),
      ],
      allows: this.runner.allows,
    };
  }

  /** Run state-changing work one step at a time; a step that waited for its turn, or held it, a second or more said in the log, with whose it was. */
  readonly serial = serialQueue({ slowMs: SLOW_MS, said: (s) => this.log(`slow: the workspace's queue: waited ${s.waited} ms, held ${s.ran} ms, by ${whereAsked(s)}`) });

  async start(): Promise<AddressInfo | null> {
    // Its steps timed: one that takes long said in the log, by name (slowSteps.ts).
    const steps = stepTimer('opening', (m) => this.log(m));
    try {
      return await this.starting(steps);
    } catch (e) {
      await this.letGoOfFolder?.();
      throw e;
    } finally {
      steps.done();
    }
  }

  /** The workspace's folder held by this process (0613 L8: holdFolder), let go of as the host closes. */
  private letGoOfFolder: (() => Promise<void>) | undefined;

  private async starting(steps: StepTimer): Promise<AddressInfo | null> {
    steps.begin('checking its repository');
    // Where it may make one (a workspace of a hub's), the folder must be a repository's top, not only inside
    // one: a workspace in a checkout of Kuraa (pnpm dev's, in a git worktree) is never the checkout itself.
    if (!(await (this.options.init ? this.git.isRepoTop() : this.git.isRepo()))) {
      if (!this.options.init) throw new Error(`Not a git repository: ${this.dir}`);
      await initWorkspace(this.dir, this.options.label ?? this.workspace);
      this.log(`initialised a git repository in ${this.dir}`);
    }
    steps.begin('holding its folder');
    this.gitDirPath = await this.git.gitDir();
    // Before anything is written: no host in another process works in the same folder (two leaders, one room's marks).
    this.letGoOfFolder = await holdFolder(this.gitDirPath);
    steps.begin('reading its name');
    await this.refreshName();
    this.paths.realDir = realpathSync(this.dir);
    this.cacheDir = join(this.gitDirPath, 'kuraa', 'rooms');
    // Before anything here writes: a feature starting (the codebook moved into .kuraa, 0082) writes through a
    // temporary file of the same kind, which this would take away half-way.
    steps.begin('taking away what a run before left');
    await this.removeLeftovers();
    steps.begin('reading its branch');
    this.following.gitState = await this.readGitState();
    this.following.onBranch = this.following.gitState.branch;
    // Where the branch checked out is: a commit made outside the app from now on is told of (0613 M2), the host's own
    // told as made.
    this.following.tip = await this.git.head();
    this.onRefsChanged(() => this.following.refsTold());
    steps.begin('reading its spaces');
    this.spaces = new Spaces(this.git, this.dir, this.tmpDir);
    // Read for the branch their files in the folder are laid out for: one switched from while no host ran is followed
    // once this host can commit, below (0613 H2).
    const laidOut = pausedBecause(this.following.gitState) ? undefined : await this.spaces.laidOutFor();
    await this.spaces.refresh(laidOut ?? this.following.onBranch);
    // The core's services (0196, step 10) before any feature opens: one that starts work as it opens (keeping links
    // in step, hearing a device) asks for them then. Each made only when asked, from what the host has by then.
    // The workspace's documents linked outside it (0191), for the features that keep links.
    this.coreServices.set(LINKED_DOCUMENTS_SERVICE.id, () => linkedDocumentsService(this.workspaceFiles));
    // The shared index of the workspace (0196, step 14): each document's title, id, fields, headings and links.
    this.coreServices.set(WORKSPACE_INDEX_SERVICE.id, () => this.workspaceIndex.service());
    // This device's runs, for the component that shares them with the other devices (0319).
    this.coreServices.set(RUNS_SERVICE.id, () => this.runs.service());
    // What the core renders, as a feature sends it on, and the workspace as a PDF's origin names it (0427 §5): on every
    // host, as rendering is.
    this.coreServices.set(RENDERED_SERVICE.id, () => renderedService(this));
    // A document type by its id (0426 H6), for a part that reads or writes text in it without importing its format.
    this.coreServices.set(DOCUMENT_TYPES_SERVICE.id, () => formatsService(this));
    steps.begin('opening its features');
    await this.features.refresh();
    steps.begin('readying its backups, runs and renders');
    const run = this.options.run;
    // What runs code (0427 §6): what the features on for the device contribute to the core's points for it.
    const deviceOn = this.options.deviceFeatureOn ?? ((id: string) => this.features.loaded.get(id)?.onByDefault === true);
    const providers = runProviders(this.options.features, this.options.manifests, { on: (id) => this.features.loaded.get(id)?.scope !== 'device' || deviceOn(id), log: (m) => this.log(m) });
    // What the host does for shown types beyond serving their bytes (0219: LibreOffice for office documents), each its
    // format's own service (0428 §6): those given with the types, and those of the formats components bring.
    this.formatServices = new FormatServices(this, new Map(this.options.formatServices ?? []));
    // Its person's backups (0422): the core copies the workspace to those their settings keep for it, of the kinds the
    // features on for them describe. Each takes what was committed, a while after; and, at start, whatever was committed
    // while the host was away.
    if (this.options.manageOnline) {
      const backups = new Backups({
        // The person's token for a backup's site, where the host keeps its person's credentials (0285), or a server device keeps
        // its person's tokens (0382).
        git: syncGitOf(this.git, this.options.managePerson || this.options.deviceBackups ? (url) => siteSignIn(this, url) : undefined, !!this.options.deviceBackups),
        workspaceId: () => this.git.setting('kuraa.workspace').catch(() => null),
        startSyncing: async () => void (await this.peersForInvites()),
        store: () => this.options.yourBackups?.() ?? null,
        kinds: async () => {
          const yours = await this.options.yourSettings?.().catch(() => null);
          // Your exceptions for this workspace over your default (0657), by its own id.
          const id = yours?.personFeaturesIn ? await this.git.setting('kuraa.workspace').catch(() => null) : null;
          const here = (id && yours?.personFeaturesIn?.[id]) || {};
          return this.features.backupKinds().filter((k) => here[k.feature] ?? yours?.personFeatures?.[k.feature] ?? k.onByDefault);
        },
        serverDevice: !!this.options.deviceBackups,
        nonInteractive: NON_INTERACTIVE,
        delayMs: this.timings.onlineMs,
        log: (m) => this.log(m),
        serial: (fn) => this.serial(fn),
        bringIn: (remote) => this.bringInFrom(remote),
        // Spaces sealed on a backup before 0757 (0073, step 4c): the pack logs of those its person reads, taken from it.
        packs: () => {
          const packs = this.peers?.node.sealedPacks;
          return packs ? { take: (remote) => packs.fromBackup(remote) } : null;
        },
        // A repository Kuraa made, deleted with its backup where asked (0544): with the site's token, on a computer of
        // the person's own (not a server device's, on a server).
        ...(this.options.managePerson ? { siteToken: (site: string) => siteSignIn(this, `https://${site.replace(/_(\d+)$/, ':$1')}/`) } : {}),
        // Said on the change feed (0622), for a page showing them to read them again.
        standing: () => this.changes?.told('backups'),
      });
      this.backups = backups;
      this.onRefsChanged(() => backups.changed());
      // A site's token given here, or taken from your other computers (0440): each backup there that it may let in
      // tried again at once, not at the next round.
      this.stopTokenWatch = onCredentialChanged((name) => {
        if (name.startsWith(`${BACKUP_TOKENS}/`)) void backups.retryFailed().catch(() => undefined);
      });
      backups.refresh();
    }
    // Backups synced on their own (0389): every `onlineSyncMs`, every 30 minutes while saving battery; on no clock
    // while saving data, nor offline, and at once when the network is back or data may be spent again. A push after a
    // commit goes as it did: the person's work leaves the device as soon as it can.
    const backups = this.backups;
    if (backups && this.timings.onlineSyncMs) {
      const pace = (): number | null => {
        const b = this.budget.budget();
        if (!b.online || b.data === 'save') return null;
        return b.battery === 'save' ? Math.max(SAVING_BATTERY.onlineSyncMs, this.timings.onlineSyncMs) : this.timings.onlineSyncMs;
      };
      const syncAll = () => backups.syncAll().catch(() => undefined);
      const clock = paced(syncAll, pace, this.timings.onlineSyncMs);
      this.onlineClock = clock;
      let was = pace() !== null;
      this.stopOnlineBudget = this.budget.onBudget(() => {
        const now = pace() !== null;
        if (now && !was) void syncAll();
        was = now;
        clock.again();
      });
    }
    this.runner = new Runner({
      root: this.dir,
      stateDir: join(await this.git.gitDir(), 'kuraa'),
      providers,
      options: run,
      broadcast: (path, message) => this.broadcastPath(path, message),
      broadcastAll: (message) => this.broadcastAll(message),
      commit: async (paths, message, by) => {
        await this.serial(() => this.commitPaths(paths, message, creditFor(by)));
      },
      log: (m) => this.log(m),
      hidden: (path) => this.hiddenFrom(path),
      madeFrom: (path) => this.madeFrom(path),
      changedSince: (since, except) => this.heardSince(since, except),
    });
    // What components fetch when first needed (0625), registered into the host's downloads service: renderers' that
    // need no environment (0135: pandoc, Typst), shown types' services' (0428 §6: LibreOffice), and the features loaded
    // here, on or off (0427 §5: Kokoro's model). Listed with the tools; every page told as one changes.
    this.downloads.register(() => [...providers.renderers.values()].flatMap((r) => (r.downloads ?? []).map((download) => ({ component: providers.featureOf.get(`renderer:${r.id}`) ?? null, download }))));
    this.downloads.register(() => this.formatServices.downloads());
    this.downloads.register(() => [...this.features.loaded.values()].flatMap((f) => (f.downloads ?? []).map((download) => ({ component: f.id, download }))));
    this.stopDownloads = this.downloads.onChanged(() => this.broadcastAll({ type: 'tools', at: new Date().toISOString() }));
    this.runs.attach(this.runner);
    // A run that took long enough to leave, done or failed, told while Kuraa is not in front (0391); one run on
    // another device is told there.
    this.runner.onRun((r) => {
      if ((r.state === 'done' || r.state === 'failed') && !r.device && r.ms !== null) this.noticeDone('run', r.path, r.state === 'done', r.ms);
    });
    this.drawings = new Drawings(join(await this.git.gitDir(), 'kuraa', 'drawings'));
    this.renders = new Renders({
      root: this.dir,
      stateDir: join(await this.git.gitDir(), 'kuraa'),
      drawings: this.drawings,
      typeFor: (p) => this.typeFor(p),
      runner: this.runner,
      downloads: this.downloads,
      // A render that took long enough to leave, done or failed, told while Kuraa is not in front (0391).
      finished: (s) => {
        if (s.finishedAt) this.noticeDone('render', s.path, s.state === 'done', Date.parse(s.finishedAt) - Date.parse(s.startedAt), String(s.format).toUpperCase());
      },
      flush: (path) => this.writeForRender(path),
      madeFrom: (path) => this.madeFrom(path),
      compile: (folder, request, format) => this.compileForRender(folder, request, format),
      read: (path, file) => this.readForRender(path, file),
      ...(this.options.webAssembly ? { webAssembly: this.options.webAssembly } : {}),
      links: (of) => this.features.renderLinks(of),
      elsewhere: async (extension, format) => {
        const label = this.renders.formatInfo(`x${extension}`, format)?.label ?? STANDARD_FORMATS.find((f) => f.id === format)?.label ?? format.toUpperCase();
        return this.peers ? whoCould(await this.peers.offering((o) => rendersTo(o, extension, format)), `render this to ${label}`) : null;
      },
      // Sent first to one that would while the device saves its battery (0389), made here if none does.
      savingBattery: () => this.budget.budget().battery === 'save',
      // Sent to a device that would make it for this one, where this one cannot (0368, step 4).
      remote: {
        can: async (path, format) => !!this.peers && (await this.peers.renderingFor(extensionOf(path), format, path)).some((d) => d.online),
        formats: async (path) => (this.peers ? this.peers.renderFormatsFor(extensionOf(path), path) : []),
        render: async (path, format, comments, progress, signal) => {
          if (!this.peers) return { why: null };
          const text = await this.readPathBytes(path);
          const ask = { path, format, hash: hashing('sha256').update(text).digest('hex'), ...(comments.length ? { comments: [...comments] } : {}) };
          const got = await this.peers.renderElsewhere(extensionOf(path), ask, progress, signal);
          return 'why' in got ? got : { device: got.device, ...got.answer };
        },
      },
      log: (m) => this.log(m),
    });
    if (this.runner.enabled) {
      steps.begin('finding where code runs');
      const env = (await this.runner.describe()).environment!;
      this.log(`running code: ${this.runner.turnedOn.join(', ')}, ${env.label}${env.sandboxed ? '' : ' (NOT SANDBOXED)'}`);
    }
    steps.begin('readying its identity and its format');
    await mkdir(this.cacheDir, { recursive: true });
    // What an earlier run held of its deletes is no one's to undo now (0397).
    await this.deleted.clear();
    await this.ensureIdentity();
    // What a Kuraa must know to change it (0208), said before anything here writes what an older one would misread.
    await this.serial(() => this.following.ensureFormat());
    // Pushes from other clones update the working tree, so open rooms see them.
    await this.git.setSetting('receive.denyCurrentBranch', 'updateInstead');
    // A link that comes in a commit (from a push, a device or the online copy) is
    // checked out as a plain file holding where it points: never followed (0037).
    await this.git.setSetting('core.symlinks', 'false');

    steps.begin('readying what it serves');
    const handler = createRequestHandler(this);
    this.changes = new ChangeFeed({ allowed: (token) => sameToken(token, this.token) });
    this.relay = new Relay({
      authenticate: (token, params, _room, authorization) => {
        // The access code in the room's messages; or, from a server's web side (0170), in the upgrade request's
        // Authorization header, which no page can set: the server device's, put there for whoever signed in.
        const byHeader = typeof authorization === 'string' && authorization.startsWith('Bearer ') && sameToken(authorization.slice(7), this.token);
        if (!byHeader && !sameToken(token, this.token)) throw new Error('Invalid token');
        // Each one line (0136): the name is said in the messages of commits made here.
        return {
          name: oneLine(params.get('name') ?? '') || 'Anonymous',
          email: oneLine(params.get('email') ?? ''),
          color: oneLine(params.get('color') ?? '') || '#888888',
        };
      },
      load: (room) => this.life.loadRoom(room),
      loaded: (room) => this.life.onRoomLoaded(room),
      changed: (room, user) => this.onClientChange(room, user),
      empty: (room) => this.life.onRoomEmpty(room),
      // A room no one is in here stays open, still in its session, until it is dropped (dropMs).
      keep: (room) => {
        const rec = this.records.named(room);
        return !!rec && !rec.releasing && !this.closed;
      },
      unloaded: (room, state) => this.life.onRoomUnloaded(room, state),
      request: handler,
      upgrade: (req) => upgradeAllowed(req, this.requests),
      // The workspace's change feed (0204), a WebSocket of its own beside the rooms'.
      socket: (path, req, socket, head) => path === CHANGES_PATH && !!this.changes?.take(req, socket, head),
    }, { host: this.options.host ?? '127.0.0.1', port: this.options.port ?? 0 });
    // A hub's workspace listens on no port: the hub hands it what is asked of it (answer, take; 0497).
    if (this.options.listens !== false) this.address = await this.relay.listen();
    // What this host's person does in rooms (0082): their own clients' changes, their devices' edits, and their seeding, never a sync's.
    this.relay.onFeatureChange((room, id, person, keys, source) => {
      const rec = this.records.named(room);
      if (!rec || person !== this.features.person()) return;
      const theirs = source.from !== 'peer' || (!source.sync && this.ownDevice(source.peer));
      const set = rec.mine.get(id) ?? new Set<string>();
      for (const k of keys) {
        if (theirs) set.add(k);
        else set.delete(k);
      }
      rec.mine.set(id, set);
    });
    if (this.options.watchFiles !== false) this.outside.startWatcher();
    this.options.answersEarly?.(this);
    // Branches switched, commits made and operations run outside the app are seen here (and by the watcher, sooner):
    // each second while rooms are open; else each tenth where the watcher gave up (0613 M2), which sees them itself.
    // (Nothing edits a server's folders, which are not watched: 0099.)
    let polls = 0;
    this.gitPoll = setInterval(() => {
      if (this.records.size || (this.options.watchFiles !== false && !this.outside.watcher && ++polls % 10 === 0)) void this.checkGit();
    }, this.timings.gitPollMs);
    this.gitPoll.unref();
    if (personFolderOf(this) !== null) {
      // What features do for the person, not for a workspace (0298: the Devices feature's PDF links), while it runs; in
      // a server device that keeps its person's devices, theirs (0385).
      steps.begin('starting the parts for you');
      const { joinPersonParts, personContributesOf, personRoutesOf, personServiceOf, yourSettingsChanged } = await import('./person-parts.js');
      this.personRoutes = (id) => personRoutesOf(this, id);
      this.personService = (name, from) => personServiceOf(this, name, from);
      this.personContributes = (id) => personContributesOf(this, id);
      this.yourSettingsChanged = () => void yourSettingsChanged(this).catch((e: Error) => this.log(`your settings, for the parts for you: ${e.message}`));
      this.leavePersonParts = await joinPersonParts(this);
    }
    if (this.options.peers) {
      steps.begin('starting to sync with its devices');
      await this.startPeers(this.options.peers === true ? {} : this.options.peers);
    }
    steps.begin('committing what was left from before');
    // Before what rooms wrote is written again: a branch switched while no host ran, its files of spaces made its own.
    if (laidOut !== undefined) await this.serial(() => this.following.followSpacesLaidOutFor(laidOut));
    // What a host before this one wrote from its rooms and did not commit (0136): committed now, not when someone next opens it.
    await this.serial(() => this.saving.commitWrittenBefore()).catch((e) => this.log(`could not commit what was written before the host last stopped: ${(e as Error).message}`));
    // What changed outside the app while it was not running (0373): committed as the watcher would have, a moment after.
    if (this.options.watchFiles !== false) this.outsideFiles.soon(null);
    steps.done();
    this.log(`host serving ${this.dir} ${this.address ? `on http://${this.address.address}:${this.address.port}` : 'in its hub'}`);
    return this.address;
  }

  /** A request to it, handed to it by its hub (0497), at its own path (the hub's `/w/<id>` taken off): as if it had come to its port. */
  answer(req: IncomingMessage, res: ServerResponse): void {
    if (!this.relay) return void send(res, 503, { error: 'That workspace is still opening' });
    this.relay.answer(req, res);
  }

  /** A WebSocket to it (a room's, its change feed), handed to it by its hub (0497), at its own path. */
  take(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    if (!this.relay) return void socket.destroy();
    this.relay.take(req, socket, head);
  }

  /**
   * Stop: every open room written and committed, then what the online copies lack pushed while the
   * other devices are let go of (both a while at most), then the rest. `saved` is called once
   * everything is on this computer's disk: what is still to go then goes at the next start (0131).
   */
  /** Whether a run or a render is under way or waiting here (0710); nothing before the host has opened. */
  workUnderWay(): boolean {
    return !!(this.runner as Runner | undefined)?.busy() || !!(this.renders as Renders | undefined)?.busy();
  }

  async close(o: CloseOptions = {}): Promise<void> {
    if (this.closed) return void o.saved?.();
    this.closed = true;
    const began = Date.now();
    o.step?.({ phase: 'saving' });
    this.stopBudget();
    this.stopMemory();
    this.budgetHeard.clear();
    this.renders?.close();
    this.watcher?.close();
    // The pages let go of first: they come again to the host there next, and ask for the file list then.
    this.changes?.close();
    // Office documents and the like save what they hold first (0219), committing as anything here does.
    await this.formatServices?.close();
    clearInterval(this.gitPoll);
    await this.leavePersonParts?.().catch((e: Error) => this.log(`the parts of features that are yours did not close cleanly: ${e.message}`));
    for (const t of this.outside.watchTimers.values()) clearTimeout(t);
    this.outsideFiles.close();
    // Every room, whatever happens to one of them: what is not written is kept for next time (saveUnsaved).
    // Each leaves its session, saying so, so the others go on without waiting for this device (0077).
    await this.serial(async () => {
      for (const rec of this.records.values()) {
        try {
          await this.flushNow(rec);
          await this.commitNow(rec);
          // This person's own, from a room another device leads (0082).
          if (!leads(rec)) await this.saving.writeOwn(rec);
        } catch (e) {
          this.log(`could not save ${rec.path} while stopping (kept for next time): ${(e as Error).message}`);
        }
        clearTimers(rec);
        if (rec.session) this.peerRooms?.left(roomKey(rec), rec.baseCommit, this.sessions.roomVector(rec.room));
        if (leads(rec)) await this.saving.saveUnsaved(rec).catch(() => undefined);
      }
    });
    const savedIn = Date.now() - began;
    o.saved?.();
    // What took the time after saving, said in the line below (0774): those steps may overlap.
    const parts = new StopParts();
    const backedUp = !!this.backups && (await this.backups.names().catch(() => [])).length > 0;
    o.step?.({ phase: 'sending', online: backedUp, devices: !!this.peers });
    // The saves just made, and any still waiting to be pushed, go to the backups before they stop (a while at most),
    // while the other devices are let go of: neither waits for the other (0131). The write rules still judge what a
    // push brings in (another device pushed first) until it is done: Peers lets go of them only then.
    const pushed = parts.time('pushing to its online copies', this.backups?.pushPending(FINAL_PUSH_MS).catch(() => undefined) ?? Promise.resolve());
    await Promise.all([
      pushed.then(async () => {
        this.onlineClock?.stop();
        this.stopOnlineBudget?.();
        this.stopTokenWatch?.();
        this.backups?.close();
        await parts.time('its features', this.features.close());
      }),
      this.peers && parts.time('letting its devices go', this.peers.close(pushed, { quitting: o.quitting, took: (step, ms) => parts.add(step, ms) })),
    ]);
    this.stopDownloads?.();
    await parts.time('its runs', this.runner.close());
    // What was said to the host after its room was saved (pages are connected until the relay closes): kept for the
    // next start, as edits that could not be written are, and nothing left waiting to write or commit it later.
    await this.serial(async () => {
      for (const rec of this.records.values()) {
        clearTimers(rec);
        if (rec.dirty && leads(rec)) await this.saving.saveUnsaved(rec).catch(() => undefined);
      }
    }).catch(() => undefined);
    await parts.time('its pages', this.relay.close());
    for (const rec of this.records.values()) clearTimers(rec);
    forgetLinkedDocuments(this.workspaceFiles);
    this.git.close();
    await parts.time('letting go of its folder', this.letGoOfFolder?.() ?? Promise.resolve());
    o.step?.({ phase: 'done' });
    this.log(`stopped in ${Date.now() - began} ms (saved in ${savedIn} ms${parts.said()})`);
  }

  private async ensureIdentity(): Promise<void> {
    if (this.options.identity) return;
    const name = (await this.git.setting('user.name')) ?? '';
    const email = (await this.git.setting('user.email')) ?? '';
    if (!name || !email) this.git.setAuthor({ name: name || 'Kuraa host', email: email || 'host@kuraa.invalid' });
  }

  // -------------------------------------------------------------------------
  // Paths

  /**
   * Resolve a workspace-relative path, refusing anything outside the workspace, and any path through a symbolic link
   * (workspace-paths.ts; `link: 'self'`: but for the last part, to delete or rename the link itself).
   */
  resolvePath(path: string, o: { link?: 'self' } = {}): string {
    return this.paths.resolve(path, o);
  }

  /** A file or folder in the workspace, by its workspace path: never the workspace's folder itself (workspace-paths.ts). */
  relPath(path: string, o: { link?: 'self' } = {}): string {
    return this.paths.relPath(path, o);
  }

  /** A workspace file opened, never through a link put in its path since it was checked (workspace-paths.ts, 0792 F6). */
  openPath(path: string, flags?: number): Promise<FileHandle> {
    return this.paths.open(path, flags);
  }

  /** A workspace file's bytes where it is a plain file, read as openPath opens it; else null. */
  readPlainPath(path: string, maxBytes?: number): Promise<Buffer | null> {
    return this.paths.readPlainBytes(path, maxBytes);
  }

  /** A workspace file's bytes, read as openPath opens it: its errors thrown. */
  readPathBytes(path: string): Promise<Buffer> {
    return this.paths.readBytes(path);
  }

  /** A workspace file's text, read as openPath opens it; refused if it is not UTF-8 (files.ts, readText). */
  async readPathText(path: string): Promise<string> {
    return utf8Text(await this.paths.readBytes(path), path);
  }

  /**
   * A file shown as it is (0198), as text, where its format reads one (0213): read by the format, bounded, and kept on
   * this device (shown-text.ts). Null where a document type claims the file, no shown type does, or it has no text.
   */
  async shownText(path: string): Promise<ShownText | null> {
    if (this.typeFor(path)) return null;
    const type = shownTypeFor(this.shown, path);
    if (!type?.text) return null;
    const rel = relative(this.dir, this.resolvePath(path)).split(sep).join('/');
    return this.shownTexts.textOf(() => this.paths.open(rel), rel, type);
  }

  typeFor(path: string): DocumentType | undefined {
    const byName = this.registry.resolve(path);
    if (byName) return byName;
    // A file with no extension may say what it is on its first line (#!/usr/bin/env Rscript).
    const name = path.slice(path.lastIndexOf('/') + 1);
    if (name.includes('.')) return undefined;
    return this.registry.resolve(path, this.paths.head(path));
  }

  // -------------------------------------------------------------------------
  // Rooms
  //
  // A room is one session of a file (0077): one Yjs document, started here from
  // the file, or joined from another device that has the file open, and over
  // when the last device in it leaves. Nothing of a session is kept or used
  // again once it is over: the next starts from the file. One device leads a
  // session (peers/rooms.ts): it alone writes the room's text to the file,
  // commits it, and brings changes from git into it. With no other device in
  // it, that is this one. A room no one is in here stays open, in its session,
  // for a while (dropMs), so opening its file again is at once.

  /** The current room for a file, creating it if need be (room-opening.ts). */
  room(path: string, o: { draft?: boolean } = {}): Promise<RoomRecord> {
    return this.opener.room(path, o);
  }

  /** What is typed in a room, said by the relay (room-life.ts). */
  private onClientChange(room: string, user: PresenceUser | null): void {
    this.life.onClientChange(room, user);
  }

  /** Rooms open here whose maps for this host's person are not seeded (0082), seeded now from their own files. */
  seedOpenRooms(only?: RoomRecord): Promise<void> {
    return this.life.seedOpenRooms(only);
  }

  // -------------------------------------------------------------------------
  // Flush and commit

  /** Temporary files a write left when the host stopped half-way (writeAtomic): in the workspace and the room cache. */
  private async removeLeftovers(): Promise<void> {
    const listed = await this.git.files({ tracked: false, others: true, pattern: '*.kuraa-tmp-*' });
    const tmp = TEMPORARY_NAME;
    const found = listed.filter((p) => tmp.test(p)).map((p) => join(this.dir, p));
    for (const f of await readdir(this.cacheDir).catch(() => [] as string[])) if (tmp.test(f)) found.push(join(this.cacheDir, f));
    for (const f of found) await rm(f, { force: true }).catch(() => undefined);
    if (found.length) this.log(`removed ${found.length} unfinished temporary file${found.length === 1 ? '' : 's'}`);
  }

  // -------------------------------------------------------------------------
  // Git, as others use it in this folder: branches switched, operations under way

  /** Where git is, from its files, and what the workspace requires of a Kuraa (cheap enough to read before every write). */
  async readGitState(): Promise<GitState> {
    return readGitState(this.gitDirPath, (p) => this.resolvePath(p), (n) => this.features.knowsFormat(n));
  }

  /**
   * Throw (409, said plainly) if git is in the middle of an operation here, or no branch is checked out: as `at` says,
   * where the caller has just read it (a room's save, 0613 2H), else as read now.
   */
  async requireWritable(at?: GitState): Promise<void> {
    const paused = pausedBecause(at ?? (await this.readGitState()));
    if (paused) throw new HttpError(409, paused);
  }

  /** Look at where git is, and follow it (follow-git.ts). One look at a time; asked again meanwhile, the queued one serves. */
  checkGit(): Promise<void> {
    return this.following.checkGit();
  }

  /** Look again at a file changed outside the app, or a folder renamed or deleted (outside.ts). */
  checkPath(path: string): Promise<void> {
    return this.outside.checkPath(path);
  }

  /** Re-check every open room against its file, e.g. after a git operation: each of them, even if one fails. */
  checkAll(): Promise<void> {
    return this.outside.checkAll();
  }

  /** The folder's watcher, while it watches (outside.ts). */
  private get watcher(): TreeWatcher | null {
    return this.outside.watcher;
  }

  /** A document's runs as people see them (runs-service.ts): this device's and those other devices published. */
  runsOf(path: string): Promise<RunRecord[]> {
    return this.runs.runsOf(path);
  }

  /** Runs of a document waiting or under way: this device's, other devices' as they tell (0062), those waiting here for another. */
  pendingOf(path: string): Promise<RunRecord[]> {
    return this.runs.pendingOf(path);
  }

  /** Clear one chunk's outputs, or all of a document's: this device's, and those other devices published (for every device). */
  clearRuns(path: string, chunk?: ChunkRef): Promise<void> {
    return this.runs.clear(path, chunk);
  }

  /** Send a message to everyone with `path` open, on any branch or generation. */
  broadcastPath(path: string, message: RoomMessage): void {
    for (const rec of this.records.ofPath(path)) this.broadcast(rec, message);
  }

  /** Send a message to everyone with any document open. */
  tellOpen(message: RoomMessage): void {
    for (const rec of this.records.values()) this.broadcast(rec, message);
  }

  /** To everyone with any document open (the runner's packages; tools and downloads, below). */
  private broadcastAll(message: RoomMessage): void {
    this.tellOpen(message);
    // A tool or download changed (0475): every page told on the change feed too (0622), a document open or not.
    if (message.type === 'tools') this.changes?.told('downloads');
  }

  private broadcast(rec: RoomRecord, message: RoomMessage): void {
    this.relay.broadcast(rec.room, message);
  }

  /** How many times files were said to have changed (filesChanged): a list of them kept by its count is as good as new while it stands. */
  filesChangedCount = 0;

  /** When the watcher last heard each file change on the disk (Date.now()'s), the last few seconds' only. */
  private readonly heardAt = new Map<string, number>();

  /** A file heard changing on the disk, made, replaced or removed, by anyone (the watcher's). */
  heardOnDisk(rel: string): void {
    const now = Date.now();
    this.heardAt.delete(rel);
    this.heardAt.set(rel, now);
    // Kept in the order heard: the oldest go first, once older than any run waits on.
    for (const [r, t] of this.heardAt) {
      if (now - t < HEARD_KEPT_MS) break;
      this.heardAt.delete(r);
    }
  }

  /** Whether a file other than `except` was heard changing on the disk since `since` (Date.now()'s). */
  heardSince(since: number, except: string): boolean {
    for (const [rel, t] of this.heardAt) if (t >= since && rel !== except) return true;
    return false;
  }

  /**
   * Files changed (their paths from the top, or null: any may have): every page of the workspace is told,
   * through the change feed (0204), a document open or not. `rooms`: the open rooms too, as they were told
   * before the feed (a page of an older version listens there alone): where the list's shape may have changed.
   */
  filesChanged(paths: readonly string[] | null, o: { rooms?: boolean } = {}): void {
    this.filesChangedCount++;
    this.changes?.changed(paths);
    if (!o.rooms) return;
    const at = new Date().toISOString();
    for (const rec of this.records.values()) this.broadcast(rec, { type: 'files-changed', at });
  }

  // -------------------------------------------------------------------------
  // Merging

  /** Start syncing with this workspace's devices (at start, for a shared workspace, or when the first invitation is made). */
  // -------------------------------------------------------------------------
  // The workspace's name (decision 0061)

  /** The workspace's own name, the same on every device (.kuraa/workspace.json); null where it names itself nowhere. */
  sharedName: string | null = null;

  /** What the workspace is called: its own name, else what this device calls it. */
  get name(): string {
    return this.sharedName ?? this.options.label ?? this.workspace;
  }

  /** Read the workspace's name again (a rename here, from another device, or made outside the app), saying so if it changed. */
  async refreshName(): Promise<string | null> {
    const name = await readWorkspaceName(this.dir);
    if (name !== null && name !== this.sharedName) {
      if (this.sharedName !== null) this.log(`the workspace is now called ${name}`);
      this.sharedName = name;
      this.options.onName?.(name);
    }
    return this.sharedName;
  }

  /**
   * Rename the workspace for everyone: its name file, committed, and so synced
   * to every device, like any other change. `by`: who renamed it, credited on
   * the commit. Anyone in the workspace may (every member has the same say, 0038).
   */
  rename(raw: unknown, by?: PresenceUser): Promise<string> {
    return this.serial(async () => {
      let name: string;
      try {
        name = cleanName(raw);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      await this.requireWritable();
      if (name === this.sharedName) return name;
      await writeWorkspaceName(this.dir, name);
      await this.commitPaths([NAME_FILE], `Rename the workspace to “${name}”`, creditFor(by));
      await this.refreshName();
      // Whoever has the workspace open sees the new name (as they do a rename from another device).
      this.filesChanged([NAME_FILE], { rooms: true });
      return name;
    });
  }

  /**
   * Give a workspace that names itself nowhere (made before 0061) the name this
   * device calls it, before it is shared: whoever first invites someone names
   * it, as whoever makes a workspace does now.
   */
  ensureName(): Promise<void> {
    return this.serial(async () => {
      if ((await this.refreshName()) !== null) return;
      await this.requireWritable();
      const name = cleanName(this.options.label ?? this.workspace);
      await writeWorkspaceName(this.dir, name);
      await this.commitPaths([NAME_FILE], `Name the workspace “${name}”`);
      await this.refreshName();
    });
  }

  /**
   * Which other device of the workspace runs code of these languages, where this one cannot (0368), in words; null:
   * none, or not syncing.
   */
  async whoRuns(languages: string[]): Promise<string | null> {
    if (!this.peers) return null;
    const devices = await this.peers.offering((o) => !languages.length ? o.some((x) => x.work === 'run') : languages.some((l) => runs(o, l)));
    const label = devices[0]?.offers.flatMap((o) => (o.work === 'run' ? o.engines : [])).find((e) => !languages.length || e.handles.some((h) => languages.includes(h)))?.label;
    return whoCould(devices, label ? `run ${label}` : 'run this code');
  }

  /**
   * The runs this host asked other devices for (0368), by document: its pages' to stop, as their own are, told with a
   * document's runs (`askedOf`), so that a page loaded again still shows Stop for them. Kept while the host runs, as
   * its means of stopping them are; the latest few hundred of each document.
   */
  private readonly asked = new Map<string, Set<string>>();

  private askedHere(path: string, record: RunRecord): RunRecord {
    let ids = this.asked.get(path);
    if (!ids) this.asked.set(path, (ids = new Set()));
    ids.add(record.id);
    if (ids.size > ASKED_KEPT) ids.delete(ids.values().next().value!);
    return record;
  }

  /**
   * Your server device opened for work waiting for it (0073, step 4b; its Decided, 7), where `device` is one: by this
   * device, as yours, for a while; it then takes what waits as it comes online. Said where it is not opened.
   */
  private async openServerDeviceFor(device: string): Promise<void> {
    const server = await this.peers?.node.identity.serverOfDevice(device).catch(() => null);
    if (!server || !this.person.openServerDevice) return;
    try {
      const { until } = await this.person.openServerDevice(server);
      this.log(`your server device opened for a run that waits for it, until ${new Date(until).toISOString()}`);
    } catch (e) {
      this.log(`your server device not opened for a run that waits for it: ${(e as Error).message}`);
    }
  }

  /** The ids of a document's runs this host asked other devices for (0368), as its pages are told them. */
  askedOf(path: string): string[] {
    return [...(this.asked.get(path) ?? [])];
  }

  /**
   * A chunk run where this host cannot run it (0368): asked of a device of the workspace that offers to run its
   * language for this one, the document first written and committed here so that device can have it. The run as it
   * was queued there (that device's, named), or why not, and who could once online.
   */
  async runElsewhere(run: WorkRun, by: { name: string; color: string } = { name: 'Anonymous', color: '#888888' }): Promise<{ record: RunRecord } | { why: string | null }> {
    if (!this.peers) return { why: null };
    await this.writeForRender(run.path).catch((e: Error) => this.log(`could not write ${run.path} before asking another device to run it: ${e.message}`));
    // Under an id of its own from the start: one that waits keeps it once taken (0368, step 5).
    const asked = await this.peers.runElsewhere({ ...run, id: run.id ?? newRunId() });
    if ('record' in asked) return { record: this.askedHere(run.path, asked.record) };
    if (asked.why) return asked;
    // None online that would run it for this one: it waits here for the first that would, once online (step 5).
    const later = (await this.peers.runningFor(run.language, run.path))[0];
    if (later && this.peers.waitingRuns) {
      const engine = later.offers.flatMap((o) => (o.work === 'run' ? o.engines : [])).find((e) => e.handles.includes(run.language));
      const record = await this.peers.waitingRuns.add({ ...run, id: run.id ?? newRunId() }, by, engine?.id ?? run.language, later.name);
      // Your server device, shut while you are away (0073, step 4b): asked to open for it, which it does for this device.
      if (later.own) void this.openServerDeviceFor(later.key);
      return { record: this.askedHere(run.path, record) };
    }
    // None ever said it would: who could (one that runs it for others only), or that none does.
    return { why: (await this.whoRuns([run.language])) ?? `No device in this workspace runs ${run.language.toUpperCase()} chunks for this one. A server or a computer with Podman can, once whoever runs it turns that on.` };
  }

  /**
   * A chunk run asked of this host by another device of the workspace (0368, peers/work.ts, which has checked that this
   * host works for it and that its person may read the document): run as a person here would run it, but only where
   * this host's own copy of the document holds the code (a chunk of it, or for a line or selection, within one), and
   * only sandboxed. Waits a while for the document to reach it (the asking device committed it just before).
   */
  async runFor(asker: Asker, run: WorkRun): Promise<WorkAnswer> {
    let abs: string;
    try {
      abs = this.resolvePath(run.path);
    } catch {
      return { ok: false, why: 'There is no such document.' };
    }
    if (!this.runner.enabled) return { ok: false, why: 'Running code is off on this device.' };
    const engine = this.runner.engineFor(run.language);
    if (!engine) return { ok: false, why: `Nothing on this device runs ${run.language} chunks.` };
    const { environment } = await this.runner.describe();
    if (!environment?.available) return { ok: false, why: environment?.message ?? 'Code cannot run on this device now.' };
    if (!environment.sandboxed) return { ok: false, why: 'This device runs code for other devices only sandboxed.' };
    const end = Date.now() + RUN_SYNC_MS;
    let header: string | null = null;
    for (;;) {
      await this.writeForRender(run.path).catch(() => undefined);
      const text = await readFile(abs, 'utf8').catch(() => null);
      const type = this.typeFor(run.path);
      if (text !== null && type) header = chunkHolding(type, text, run.language, run.code, !!run.chunk.partial);
      if (header !== null || Date.now() > end) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (header === null) return { ok: false, why: `This device’s copy of ${run.path} does not have that code yet. Try again once it has synced.` };
    const record = this.runner.run(run.path, { engine, code: run.code, header, chunk: run.chunk, by: { name: asker.name, email: '', color: run.color ?? '#888888' }, ...(run.id ? { id: run.id } : {}) });
    return { ok: true, record: { ...record } };
  }

  /**
   * A render asked of this host by another device of the workspace (0368, step 4; peers/work.ts has checked that this
   * host renders for it and that its person may read the document): made as a person here would have it made, by this
   * host's own renderers, once this host's copy of the document is the one the asker committed; with code only where
   * `mayRunCode`. Its progress told as it goes; what it made, or why not. Waits a while for the document to reach it.
   */
  /** Renders made for other devices in the last hour (0368, step 5), by what was asked: what was said, and the file's hash. */
  private readonly servedRenders = new Map<string, { at: number; message: string; log: string; output: string }>();

  async renderFor(asker: Asker, ask: RenderAsk, mayRunCode: boolean, progress: (m: string) => void, signal: AbortSignal): Promise<RenderAnswer> {
    let abs: string;
    try {
      abs = this.resolvePath(ask.path);
    } catch {
      return { refused: 'There is no such document.' };
    }
    if (!this.typeFor(ask.path)) return { refused: 'There is no such document.' };
    const comments = Comments.safeParse(ask.comments);
    if (!comments.success) return { refused: 'Those comments could not be read.' };
    const end = Date.now() + RUN_SYNC_MS;
    for (;;) {
      if (signal.aborted) return { refused: 'No longer wanted.' };
      await this.writeForRender(ask.path).catch(() => undefined);
      const text = await readFile(abs).catch(() => null);
      if (text && hashing('sha256').update(text).digest('hex') === ask.hash) break;
      if (Date.now() > end) return { refused: `This device’s copy of ${ask.path} is not yet the one you have. Try again once it has synced.` };
      await new Promise((r) => setTimeout(r, 500));
    }
    // Made for a device already, from this very version, within the hour (0368, step 5: an asker that went away asks
    // again on its return): given as it was, where what this host keeps of it is still that.
    const key = `${ask.path}\0${ask.format}\0${ask.hash}\0${comments.data?.length ? hashing('sha256').update(JSON.stringify(comments.data)).digest('hex') : ''}`;
    const kept = this.servedRenders.get(key);
    if (kept && Date.now() - kept.at < SERVED_RENDER_MS) {
      const output = await this.renders.output(ask.path, ask.format);
      if (output && hashing('sha256').update(output).digest('hex') === kept.output) return { ok: true, message: kept.message, log: kept.log, output };
    }
    const { state, done } = await this.renders.render(ask.path, ask.format, { name: asker.name, email: '', color: '#888888' } as PresenceUser, undefined, comments.data, { mayRunCode });
    // Its progress, as it goes, to the device that asked.
    let said = '';
    const tell = setInterval(() => {
      const now = state.progress ?? state.message;
      if (now && now !== said) progress((said = now));
    }, 500);
    try {
      const final = await done;
      if (final.state !== 'done') return { ok: false, message: final.message, log: final.log, output: null };
      const output = await this.renders.output(ask.path, ask.format);
      if (output) {
        for (const [k, v] of this.servedRenders) if (Date.now() - v.at >= SERVED_RENDER_MS) this.servedRenders.delete(k);
        this.servedRenders.set(key, { at: Date.now(), message: final.message, log: final.log, output: hashing('sha256').update(output).digest('hex') });
      }
      return { ok: true, message: final.message, log: final.log, output };
    } finally {
      clearInterval(tell);
    }
  }

  /** Whether it will sync but has not started to yet (as it opens): what the workspace's policy says is not known. */
  get syncNotYet(): boolean {
    return !!this.options.peers && !this.peers && !this.closed;
  }

  /** Syncing being started, for a second ask meanwhile to wait for (0588: a workspace made now is turned on twice at once). */
  private peersStarting: Promise<Peers> | null = null;

  async startPeers(options: PeerOptions): Promise<Peers> {
    if (this.peers) return this.peers;
    if (this.peersStarting) return this.peersStarting;
    this.peersStarting = (async () => {
      // Loaded only when on: it brings Hyperswarm and its native parts. Live editing across devices, and the data each
      // device keeps for components, are this host's, given to the peer layer, which brings neither itself (0601 §5
      // steps 2 and 5): its components' shelves joined to the device data while syncing runs.
      const [{ Peers }, { Rooms }] = await Promise.all([import('./peers/peers.js'), import('./peers/rooms.js')]);
      let rooms: Rooms | null = null;
      const peers = new Peers(this, options, join(await this.git.gitDir(), 'kuraa'), {
        rooms: (node) => (rooms = new Rooms(this, node)),
        data: (channel) => {
          const data = new DeviceData({ git: this.git, ...channel }, () => this.shelves.detach());
          this.shelves.attach(data);
          return data;
        },
      });
      // Its devices and people as they change, said on the change feed (0622).
      peers.onStatus = () => this.changes?.told('peers');
      try {
        await peers.start();
      } catch (e) {
        // What its constructor made (its live editing, its node) closed, not left running for a peer layer never kept.
        await peers.close().catch(() => undefined);
        throw e;
      }
      this.peers = peers;
      this.peerRooms = rooms;
      // A node given (a join's, kept connected: PeerOptions.node) is gone on with once: it closes with these peers, so
      // syncing started again (founded again, gone on elsewhere, back, afresh) makes a node of its own.
      const { node: _given, ...again } = options;
      this.peerOptions = again;
      // Syncing on: /api/peers says so.
      this.changes?.told('peers');
      return peers;
    })();
    try {
      return await this.peersStarting;
    } finally {
      this.peersStarting = null;
    }
  }

  /** What syncing was started with: to start it again (fork). */
  private peerOptions: PeerOptions = {};

  /**
   * Claim ownership of the workspace (0753): a fork, this copy going its own way with this person its owner, its
   * permissions and spaces as this copy judges them. Reclaiming (`reclaims`: they say they are the owner, under a new
   * identity), the owner's place theirs; else the claim contests it. Those who stay told by its notice, before this
   * device leaves (0689: kept as the copy goes on, for the places offered unless `offer` is false). Not in it (0738: the
   * owner's new identity, or a device out of it), it reaches no one there, and there is nothing to leave. Each who
   * joins by a link is given back their place. Its files and history stay.
   */
  async fork(o: { reclaims?: boolean; offer?: boolean } = {}): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on to claim ownership of this workspace');
    const f = await peers.founding(o);
    // A device out of the workspace makes nothing there (its records count for nothing): its fork goes on without one.
    const said = await peers.announceFounding(f).then(() => true, (e: Error) => (this.log(`no notice of the claim: ${e.message}`), false));
    const { policy, me } = await peers.node.policy();
    // In it, and this device not out of it (0138: a device dropped has nothing to leave, nor may it say anything there).
    if (me && !policy.waiting && policy.role(me) && !(await peers.status()).removed) {
      await peers.leave();
      // A moment for both to reach those this device is connected to; anyone who has them passes them on after.
      await new Promise((r) => setTimeout(r, 1500));
    }
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    let again: Peers;
    try {
      await peers.fork(f);
    } finally {
      again = await this.startPeers(this.peerOptions);
    }
    // This person's own places in other groups, and the owner's where reclaimed, theirs at once.
    if (said && f.roles.length) await again.giveBackPlaces().catch((e: Error) => this.log(`giving back places: ${e.message}`));
    this.log(`claimed ownership (0753): this copy goes on as a workspace of its own, with you its owner${f.owner ? (f.reclaims ? ', reclaimed' : ', contesting the owner') : ''}`);
  }

  /**
   * Join the claim of ownership an invite link is for (0688, 0753): this copy says so, leaves the old workspace, lets go
   * of its policy, is let in by the link where it is, and syncs as the claim's. Its files and history stay.
   */
  async goOnIn(invitation: string): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on to join a claim of ownership');
    const { decodeLink } = await import('./peers/invite.js');
    const link = decodeLink(invitation.trim());
    const genesis = link.grant?.genesis ?? null;
    const why = await peers.mayGoOnIn({ workspace: link.workspace.id, genesis });
    if (why) throw new HttpError(409, why);
    // Left on record, and for which claim, so those who stay see who went where; nothing it says from now on is taken there.
    await peers.sayJoined({ genesis: genesis!, granter: link.grant!.granter }).catch((e: Error) => this.log(`saying which claim this copy joins: ${e.message}`));
    await peers.leave().catch((e: Error) => this.log(`leaving the workspace before: ${e.message}`));
    // A moment for both to reach those this device is connected to (the joined record goes by no base), as Host.fork.
    await new Promise((r) => setTimeout(r, 1500));
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    try {
      await peers.leaveFor(genesis!);
      const { joinWorkspace } = await import('./peers/join.js');
      const o = this.peerOptions;
      await joinWorkspace({
        dir: this.dir, invitation, inPlace: true, log: (m) => this.log(m),
        ...(o.bootstrap ? { bootstrap: o.bootstrap } : {}), ...(o.relays ? { relays: o.relays } : {}), ...(o.lan !== undefined ? { lan: o.lan } : {}),
        ...deviceFor(o, this.keys),
      });
    } finally {
      await this.startPeers(this.peerOptions);
    }
    this.log('joined a claim of ownership (0753)');
  }

  /**
   * Start syncing again, as this device signs now (0433: signed in again on a device removed, with a new signing key):
   * a copy that took itself out starts again, says its new key and its person's vouch in its hello, and the others
   * take it back where it was out only for its old key. Nothing where this copy does not sync.
   */
  async comeBack(): Promise<void> {
    const peers = this.peers;
    if (!peers) return;
    this.peers = null;
    this.peerRooms = null;
    try {
      await peers.close();
    } finally {
      await this.startPeers(this.peerOptions);
    }
  }

  /** The workspace's devices, syncing, for making an invitation from the app; refused unless the operator allows it. */
  async peersForInvites(): Promise<Peers> {
    const allowed = this.options.invites;
    if (!allowed) throw new HttpError(403, 'Making invitations from the app is turned off for this workspace');
    if (this.peers) return this.peers;
    const peers = await this.startPeers(allowed.peers ?? {});
    this.log('syncing with other devices is now on, for an invitation');
    return peers;
  }

  /** Stage and commit the given paths. Returns the commit, or null if nothing changed (committer.ts). */
  commitPaths(paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { told?: boolean; at?: GitState } = {}): Promise<string | null> {
    return this.commits.commitPaths(paths, message, coAuthors, extra, o);
  }

  /** Commit new files into a space (0069: made in a folder fewer read), never onto the workspace's own branch. Call inside serial(). */
  commitIntoSpace(id: string, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { at?: GitState } = {}): Promise<string | null> {
    return this.commits.commitIntoSpace(id, paths, message, coAuthors, extra, o);
  }

  /** The branch checked out, or null where none is (its commit checked out alone): committer.ts. */
  branchName(): Promise<string | null> {
    return this.commits.branchName();
  }

  /** A file's text as committed at `rev`, or null where it is not there. */
  textAt(rev: string, path: string): Promise<string | null> {
    return this.commits.textAt(rev, path);
  }

  /** Told when a branch moves (a commit, a merge): the peer layer tells other devices. */
  onRefsChanged(fn: () => void): () => void {
    return this.commits.onRefsChanged(fn);
  }

  refsChanged(): void {
    this.commits.refsChanged();
  }

  /** The space a file is in (null: the workspace's own) (space-reads.ts). */
  spaceOf(path: string): string | null {
    return this.reads.spaceOf(path);
  }

  /** The ref a file is committed on and read from: its space's (spaces.ts), or HEAD for the workspace's own. */
  refFor(path: string): string {
    return this.reads.refFor(path);
  }

  /** The files code run for a document must not see (0066): those of spaces not read by everyone who reads it. */
  hiddenFrom(path: string): Promise<string[]> {
    return this.reads.hiddenFrom(path);
  }

  /** What code run for a document reads now (0081): the commit of each history it may read, and the files that differ. */
  madeFrom(path: string): Promise<MadeFrom> {
    return this.reads.madeFrom(path);
  }

  /** The files an output was made from, as a zip, or why they cannot be had. */
  madeFromZip(made: MadeFrom, name: string): Promise<Buffer> {
    return this.reads.madeFromZip(made, name);
  }

  /** A workspace file a renderer with no environment reads for a document (0107), as a render in Podman would see it; null if not. */
  readForRender(path: string, file: string): Promise<Buffer | null> {
    return this.reads.readForRender(path, file);
  }

  /** Changes to a file that were not kept (0072): each the commit proposing its text, and the merge; newest first. */
  notKept(path: string): Promise<{ commit: string; merge: string }[]> {
    return this.reads.notKept(path);
  }

  /**
   * Bring another device's history of a space in (0066): onto this device's history of it on that branch, and its files
   * that changed into the working tree where it is the branch checked out (space-moves.ts). Call inside serial().
   */
  bringSpace(id: string, branch: string, ref: string): Promise<MergeOutcome> {
    return this.spaceMoves.bringSpace(id, branch, ref);
  }

  dropSpaces(also: readonly string[] = []): Promise<number> {
    return this.spaceMoves.dropSpaces(also);
  }

  dropBranches(): Promise<number> {
    return this.spaceMoves.dropBranches();
  }

  /** Move a file to a space (or, null, to the workspace's own files) (0066), with what is kept beside it and its own files. */
  moveToSpace(path: string, target: string | null): Promise<void> {
    return this.spaceMoves.moveToSpace(path, target);
  }

  /** A rename or move of files in spaces (0069): each stays in its space, at its new path. Call inside serial(). */
  carrySpaces(from: string, to: string, isFolder: boolean): Promise<void> {
    return this.spaceMoves.carrySpaces(from, to, isFolder);
  }

  /** Where merges keep their temporary index. */
  get tmpDir(): string {
    return join(this.cacheDir, '..', 'tmp');
  }

  /** Merge commits as every device does (see merging.ts), reading files with this host's document types (integrate.ts). */
  merge(x: string, y: string, space: string | null = null): Promise<MergeOutcome> {
    return this.integrator.merge(x, y, space);
  }

  /** The tree of the merge of two commits as this device makes it, plainly (to check another's merge: peers/gate.ts). */
  remakeMergeTree(a: string, b: string): Promise<string> {
    return this.integrator.remakeMergeTree(a, b);
  }

  /** Bring a commit into the current branch: a fast-forward, or a merge made as every device makes it. Call inside serial(). */
  integrate(ref: string): Promise<MergeOutcome> {
    return this.integrator.integrate(ref);
  }

  /** Bring a commit into a branch, as every device merges. Call inside serial(). */
  bringBranch(branch: string, ref: string): Promise<MergeOutcome> {
    return this.integrator.bringBranch(branch, ref);
  }

  /** Bring a personal backup's branches in, as fetched (backups.ts, `bringIn`): what the merge into the open branch kept, to say. */
  bringInFrom(name: string): Promise<string> {
    return this.integrator.bringInFrom(name);
  }

  /** Sync: commit, then bring in the work of connected devices, and sync with the online copies. */
  syncNow(): Promise<{ ok: boolean; message: string; head?: string | null; brought?: number; conflicts?: number }> {
    return this.integrator.syncNow();
  }

  /** Judges the commits that `y` brings to `x` by the workspace's write rules (peers/gate.ts), where it syncs with other devices. */
  /** `ours`: the commits judged are this device's own (the other side of a merge), not the device's bringing them. */
  gate: ((x: string | null, y: string, space?: string | null, o?: { ours?: boolean }) => Promise<GateResult>) | null = null;

  // -------------------------------------------------------------------------
  // Rooms, as other devices see them (peers/rooms.ts, 0077)

  get sessionRelay(): Relay {
    return this.relay;
  }

  /** A room as other devices know it, by its name here (room-sessions.ts). */
  roomView(name: string): RoomView | undefined {
    return this.sessions.roomView(name);
  }

  /** Rooms in a session, open here. */
  liveRooms(): RoomView[] {
    return this.sessions.liveRooms();
  }

  /** The room in a session, open here, with this key among devices, if any. */
  liveRoom(key: string): RoomView | undefined {
    return this.sessions.liveRoom(key);
  }

  /** A room's text as it is now. */
  roomText(name: string): string | undefined {
    return this.sessions.roomText(name);
  }

  /** The commit a room's text was last based on (where it started, its last commit or a merge brought in). */
  roomBase(name: string): string | null {
    return this.sessions.roomBase(name);
  }

  /** Who has edited a room since its last commit. */
  roomContributors(name: string): PresenceUser[] {
    return this.sessions.roomContributors(name);
  }

  /** Credit people who edited a room on another device, for the next commit. */
  addContributors(name: string, users: PresenceUser[]): void {
    this.sessions.addContributors(name, users);
  }

  /** A commit the room holds, as the device that leads its session says (it left, or committed; `at`: its room's state vector then): the next to lead builds on it, once held here too (0246). */
  roomHolds(name: string, commit: string, at: Uint8Array | null = null): void {
    this.sessions.roomHolds(name, commit, at);
  }

  /** A room's state vector now (null where it is not open), for what other devices are told it held a commit at (0246). */
  roomVector(name: string): Uint8Array | null {
    return this.sessions.roomVector(name);
  }

  /** How far a room's edits went in a commit it made here (its last), for the others (0246); null if not known. */
  committedSvOf(name: string, commit: string): Uint8Array | null {
    return this.sessions.committedSvOf(name, commit);
  }

  /** Whether this device, leading a room, cannot save it now (0246: it hands the lead on). */
  cannotSave(name: string): Promise<boolean> {
    return this.sessions.cannotSave(name);
  }

  /** The room's session is now another (a fork: the same document, apart from those this device no longer hears). */
  setSession(name: string, session: string): void {
    this.sessions.setSession(name, session);
  }

  /** Whether this device may lead a room's session now changed (peers/rooms.ts): the lead given up, or taken over. */
  leadingChanged(name: string, may: boolean): void {
    this.sessions.leadingChanged(name, may);
  }

  /** The room as last committed, if nothing has been written since: the commit, and how far the room's edits went then. */
  committedOf(name: string): Promise<{ commit: string; sv: Uint8Array } | null> {
    return this.sessions.committedOf(name);
  }

  /** A named version of a room this device leads, asked for by another device in its session. */
  namedVersion(name: string, message: string): Promise<string | null> {
    return this.sessions.namedVersion(name, message);
  }

  /** Write and commit a room now, if this device leads it (one moving to another session: rooms.ts). */
  settleRoom(name: string): Promise<void> {
    return this.sessions.settleRoom(name);
  }

  /** Move a room to another device's session of the file (0077), only while `ready`; else false. */
  switchRoom(name: string, session: string, state: Uint8Array, base: string | null, ready: () => boolean): Promise<boolean> {
    return this.sessions.switchRoom(name, session, state, base, ready);
  }

  /**
   * Serialize the room to its file if the text changed, by the device that leads its session (0077): only onto the
   * branch the room is for, and not while git is in the middle of an operation (saving.ts).
   */
  flushNow(rec: RoomRecord, at?: GitState): Promise<void> {
    return this.saving.flushNow(rec, at);
  }

  /**
   * The open texts at a path (each under it, for a folder) written to their files now, rather than in a moment: for a
   * copy taken from the disk (0469, a file dragged out of the page). One that cannot be written is copied as it was.
   * '' the whole workspace's (0768: its folder shown in the Finder).
   */
  async writeOpen(path: string): Promise<void> {
    await this.serial(async () => {
      for (const rec of this.records.values()) {
        if (path && rec.path !== path && !rec.path.startsWith(`${path}/`)) continue;
        await this.flushNow(rec).catch((e: Error) => this.log(`could not write ${rec.path} before it was dragged out: ${e.message}`));
      }
    });
  }

  /** Write and commit a room; a named version of one another device leads is made there (0077). */
  commitRoom(rec: RoomRecord, message?: string): Promise<string | null> {
    return this.saving.commitRoom(rec, message);
  }

  /** Commit the room's file, with each contributor since the last commit as co-author. */
  commitNow(rec: RoomRecord, message?: string, at?: GitState): Promise<string | null> {
    return this.saving.commitNow(rec, message, at);
  }

  /** A document's room, where it is open here, written and committed now: what another workspace imports is its last commit (0415). Not inside serial(). */
  async commitOpenRoom(path: string): Promise<void> {
    const rec = this.records.at((await this.branchName()) ?? 'HEAD', path);
    if (rec) await this.commitRoom(rec);
  }

  /** Flush and commit every open room: each of them, even if one fails (the first failure is thrown after). */
  commitAll(message?: string): Promise<void> {
    return this.saving.commitAll(message);
  }

  /** Commit a room after a wait (the usual one, or `ms`). */
  commitSoon(name: string, ms = this.timings.idleCommitMs): void {
    this.saving.commitSoon(name, ms);
  }

  /** The workspace's files this device holds: git's, untracked ones as .gitignore leaves them, and those of the spaces it holds (file-list.ts). */
  listFiles(): Promise<string[]> {
    return this.files.listFiles();
  }

  /** Whether `listFiles` lists a path, asked of it alone (file-list.ts). */
  isListed(path: string): Promise<boolean> {
    return this.files.isListed(path);
  }

  /** A file as the file list shows it: its type, a document's title and the conflicts it keeps; null if the file is gone. */
  treeEntry(path: string, branch: string): Promise<TreeEntry | null> {
    return this.files.treeEntry(path, branch);
  }

  /** The file list's entries for these paths (every file listed), a few files read at a time. */
  treeEntries(paths: string[], branch: string): Promise<TreeEntry[]> {
    return this.files.treeEntries(paths, branch);
  }

  /** The document a path belongs to, if it does: a feature's companion (0082) or one of the document's own files (0109). */
  belongsTo(path: string): string | null {
    return this.files.belongsTo(path);
  }

  /** A document's own files (0109): those in its `.files` folder this device holds. */
  filesOfDocument(doc: string): Promise<string[]> {
    return this.files.filesOfDocument(doc);
  }

  /** Check that a document can take this title; an HttpError (400) if not (file-edits.ts). */
  checkTitle(path: string, title: string, as = path): Promise<void> {
    return this.edits.checkTitle(path, title, as);
  }

  /** Give a document a new title, on disk and in its open room, if it has one. Call inside serial(). */
  setTitle(path: string, title: string): Promise<void> {
    return this.edits.setTitle(path, title);
  }

  /** Set fields of a document's header (0096), as its type writes them, open or not. Not committed here. */
  setHeader(path: string, fields: Record<string, unknown>): Promise<boolean> {
    return this.edits.setHeader(path, fields);
  }

  /** Set fields of a document's header and commit them, credited to `by`, with those asked for meanwhile (0540): its commit. Not inside serial(). */
  setHeaderCommitted(path: string, fields: Record<string, unknown>, by: PresenceUser | null): Promise<string | null> {
    return this.edits.setHeaderCommitted(path, fields, by);
  }

  /** Change a file that is there, as setHeader changes a header (0177): its room's edits written first, the room told after. */
  changeText(path: string, change: (text: string) => string): Promise<boolean> {
    return this.edits.changeText(path, change);
  }

  /** A workspace file changed as this host's person may change it (0196, step 10: WorkspaceContext.edit), and committed. */
  editFile(path: string, change: (text: string | null) => string | null, o: { message: string; by: PresenceUser | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean> {
    return this.edits.editFile(path, change, o);
  }

  /** References written again after files moved (0109). Not committed here. Call inside serial(). */
  rewriteReferences(moves: readonly (readonly [string, string])[], mayChange: (path: string) => Promise<boolean> = async () => true): Promise<{ changed: string[]; left: string[] }> {
    return this.edits.rewriteReferences(moves, mayChange);
  }

  /** A document's text as its open room has it now (on the branch checked out), if it has one here (0124). */
  async liveTextOf(path: string): Promise<string | undefined> {
    // Most files have no room: answered without asking git which branch is checked out.
    if (!this.records.hasPath(path)) return undefined;
    const rec = await this.opener.roomHere(path);
    return rec ? this.roomText(rec.room) : undefined;
  }

  /**
   * The workspace's files as code that only reads them needs them (workspace-files.ts, 0632): this host's parts asked
   * directly, not through its own methods, for what has no business with the rest of it.
   */
  readonly workspaceFiles: WorkspaceFiles = ((h: Host): WorkspaceFiles => ({
    list: () => h.files.listFiles(),
    isListed: (path) => h.files.isListed(path),
    get changes() {
      return h.filesChangedCount;
    },
    read: (path) => readWorkspaceFile(h.dir, path),
    stat: async (path) => {
      try {
        return await stat(h.paths.resolve(path));
      } catch {
        return null;
      }
    },
    liveTextOf: (path) => h.liveTextOf(path),
    typeFor: (path) => h.typeFor(path),
    belongsTo: (path) => h.files.belongsTo(path),
  }))(this);

  /** The shared index of the workspace (0196, step 14: workspace-index.ts), the core's `workspace-index` service. */
  readonly workspaceIndex = new WorkspaceIndex(this.workspaceFiles, (m) => this.log(m));

  /**
   * The core's services to features (0196 §5, step 10), by name: each made when asked, null where it has none here
   * now. Filled by what the core offers (what it renders, its runs, its index, its linked documents, its formats).
   */
  readonly coreServices = new Map<string, () => object | null>();
  /** This device's runs for the component sharing them, and theirs shown with them (0319). */
  readonly runs = new HostRuns({
    runner: () => this.runner as Runner | undefined,
    spaceOf: (path) => this.spaceOf(path),
    broadcastPath: (path, message) => this.broadcastPath(path, message),
    waiting: async (path) => (await this.peers?.waitingRuns?.of(path)) ?? [],
    log: (m) => this.log(m),
  });
  /** Each component's shelf of the device's data (0319), joined to it while syncing runs (Peers). */
  readonly shelves = new DeviceShelves((m) => this.log(m));

  /** A document's own files (0109) made these, and those in its folder not among them taken away (file-making.ts). Call inside serial(). */
  replaceOwnFiles(doc: string, files: { name: string; data: Uint8Array }[]): Promise<string[]> {
    return this.making.replaceOwnFiles(doc, files);
  }

  /** A file converted into Markdown (0116: importing) by a renderer that converts its kind, or a refusal in words. */
  convertFile(name: string, bytes: Uint8Array, o: { comments?: boolean } = {}): Promise<ConvertedFile> {
    return this.making.convertFile(name, bytes, o);
  }

  /** New files, all or none, in one commit for each space they go into (0116: importing). */
  /** A folder's files made these, in one commit, those there not among them taken away (0471, step 4: file-making.ts). */
  replaceFolder(folder: string, files: { path: string; text?: string; bytes?: Uint8Array }[], o: { message: string; by: PresenceUser | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }> {
    return this.making.replaceFolder(folder, files, o);
  }

  createFiles(files: { path: string; text?: string; bytes?: Uint8Array; copiedFrom?: string }[], o: { message: string; by?: PresenceUser | null; asIs?: boolean }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }> {
    return this.making.createFiles(files, o);
  }

  /**
   * Things just made (files, or a folder) named at the start of their folders' orders, where those folders are
   * arranged (0306), in a commit of its own: so a new thing stays where it first showed, at the top, when it is
   * given a title or the folder is arranged again. Never throws; not inside serial() (it waits its turn there).
   */
  async placeNew(paths: readonly string[]): Promise<void> {
    // Only what is there still (a draft renamed meanwhile is followed by the rename).
    paths = paths.filter((p) => existsSync(this.resolvePath(p)));
    if (!paths.length) return;
    // Only the folders above what was made can take it in their orders: where none of them is arranged (most
    // workspaces, most of the time), nothing to do, and the workspace is not listed (a listing reads the whole index:
    // half of each new file's time in a workspace of 5000 notes, 0327).
    const above = new Set(paths.flatMap((p) => p.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/')).concat('')));
    if (![...above].some((folder) => existsSync(this.resolvePath(orderFileOf(folder))))) return;
    const all = await this.listFiles();
    const made = (p: string) => paths.some((m) => p === m || p.startsWith(`${m}/`));
    // A folder made with them: nothing in it but what was made now.
    const isNewFolder = (folder: string) => all.every((p) => !p.startsWith(`${folder}/`) || made(p));
    const hidden = (p: string) => this.belongsTo(p) !== null;
    await followOrders(this, (orders) => ordersAfterCreate(orders, paths, { hidden, isNewFolder }), `Order after adding ${paths.length === 1 ? paths[0] : `${paths.length} files`}`, all);
  }

  /** New files written and committed (`commit`), or none of them left (0136). Call inside serial(). */
  makeFiles<T>(files: { path: string; abs: string; data: string | Uint8Array }[], commit: (committed: (paths: string[]) => void) => Promise<T>): Promise<T> {
    return this.making.makeFiles(files, commit);
  }

  /** This host's person: their identity's ID, read now; null where there is none. */
  async personId(): Promise<string | null> {
    return this.peers ? (await this.peers.node.policy()).me : (await this.keys.readPerson())?.id ?? null;
  }

  /** Close a file's room and forget its cache (before a rename or delete): saved first, its people told where it went (room-closing.ts). */
  dropRoom(path: string, to: string | null = null): Promise<void> {
    return this.closing.dropRoom(path, to);
  }

  /** Close the rooms of every open file under a folder (before the folder moves to `to`, or is deleted). */
  dropRoomsUnder(folder: string, to: string | null = null): Promise<void> {
    return this.closing.dropRoomsUnder(folder, to);
  }

  /**
   * The documents open in rooms here, on the branch checked out, that people
   * have changed since their last commit (0125: WorkspaceContext.edited): as
   * they were at the branch's head and as their rooms have them now, and who
   * changed them. Not one whose text is as committed: changed and changed back,
   * or only opened (an editor may send the room an update as it opens), it was
   * shown as modified now, at the top of a set sorted by Modified.
   */
  private async editedDocuments(): Promise<EditedDocument[]> {
    const branch = await this.branchName();
    const out: EditedDocument[] = [];
    for (const rec of this.records.values()) {
      if (rec.branch !== branch || !rec.contributors.size) continue;
      const before = await this.textAt('HEAD', rec.path);
      const after = rec.type.serialize(this.life.current(rec), rec.previous);
      if (after === before) continue;
      out.push({ path: rec.path, before, after, people: [...rec.contributors.values()].map((u) => ({ name: u.name, email: u.email })) });
    }
    return out;
  }

  /** A document's open room, if it has one, written to its file and committed, to be rendered as it is now. */
  private async writeForRender(path: string): Promise<void> {
    // Not while git is busy outside the app: the file may be half-way through it.
    await this.requireWritable();
    const rec = await this.opener.roomHere(path);
    // Written and committed (where this device leads the room), so the commit it is rendered from holds it (0081).
    if (rec) {
      await this.serial(async () => {
        await this.flushNow(rec);
        await this.commitNow(rec);
      });
    }
  }

  /**
   * A file as it is now, written and committed (0268: a page published shows that commit): the commit of the history
   * it is in (its space's, or the branch's) that holds it; null where none does.
   */
  async committedAt(path: string): Promise<string | null> {
    await this.writeForRender(path);
    const space = this.spaceOf(path);
    const ref = space ? this.spaces.refOf(space) : 'HEAD';
    const commit = ref ? await this.git.commitAt(ref) : null;
    return commit && (await this.git.objectAt(commit, path)) ? commit : null;
  }

  /**
   * A folder compiled (0093: '' the top level), to render: joined by the
   * feature on that compiles folders (0126: @kuraa-writer/compile), its folders and
   * files resolved here, inside the workspace and never through a link. A
   * string says why there is nothing.
   */
  private async compileForRender(folder: string, request: Json, format: RenderFormat): Promise<CompiledBook | string> {
    const book = await this.features.compileFolder(folder, request, format);
    if (typeof book === 'string') return book;
    const files: { name: string; from: string }[] = [];
    for (const f of book.files) {
      let from: string;
      try {
        from = this.resolvePath(f.path);
      } catch {
        return `${f.path} is not there.`;
      }
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/.test(f.name) || !(await stat(from).then((st) => st.isFile(), () => false))) return `${f.path} is not there.`;
      files.push({ name: f.name, from });
    }
    const resources: string[] = [];
    for (const d of book.folders) {
      try {
        resources.push(d ? this.resolvePath(d) : this.dir);
      } catch {
        // A folder that is a link, or outside: nothing there is found.
      }
    }
    return { text: book.text, resources: [...new Set(resources)], files, ...(book.anchors ? { anchors: book.anchors } : {}) };
  }

  /** Whether an edit from another device (`via>origin`, or the device itself) was made on one of this host's person's devices. */
  private ownDevice(peer: string): boolean {
    const [via, origin] = peer.split('>');
    const me = this.features.person();
    return !!me && !!this.peers && this.peers.node.personOfDevice(origin || via || '') === me;
  }

  /** What features (features.ts) are given of the host: as little as they need. */
  /**
   * A render or a run of this device's done or failed (0391: `done`), told to the hub's notices (0628), whose listeners
   * decide whether it took long enough to tell.
   */
  private noticeDone(what: 'render' | 'run', path: string, ok: boolean, ms: number, format = ''): void {
    this.noticeEvent({ kind: 'done', what, path, ok, ms, ...(format ? { format } : {}) });
  }

  /** Tell the person something of this workspace while Kuraa is not in front (0391): said to the hub's notices (0628). */
  notice(n: Notice): void {
    this.noticeEvent({ kind: 'said', notice: n });
  }

  private noticeEvent(event: HostNoticeEvent): void {
    try {
      this.options.notice?.(event);
    } catch (e) {
      this.log(`a notice could not be said: ${(e as Error).message}`);
    }
  }

  /**
   * Memory short on the device (0401): what this workspace can make again let go of. Rooms nobody is in are closed
   * (their edits saved first, or kept if they cannot be), libgit2 lets go of what it keeps of the repository, and each
   * component on of what it says it can (a voice of its model, 0427 §4). Never what is not yet saved.
   */
  private memoryShort(level: MemoryLevel): void {
    if (this.closed) return;
    this.log(`memory is ${level === 'critical' ? 'very ' : ''}short on this device: letting go of what can be made again`);
    this.life.dropIdle();
    void this.git.letGo?.().catch(() => undefined);
    for (const fn of this.memoryHeard) {
      try {
        fn(level);
      } catch (e) {
        this.log(`a component could not let go of memory: ${(e as Error).message}`);
      }
    }
  }

  /** Told when memory is short on the device (0401), until this host closes. Returns how to stop. */
  onMemoryLow(fn: (level: MemoryLevel) => void): () => void {
    this.memoryHeard.add(fn);
    return () => void this.memoryHeard.delete(fn);
  }

  /** Told when the device's budget changes (0389), until this host closes. Returns how to stop. */
  onBudget(fn: (b: Budget) => void): () => void {
    this.budgetHeard.add(fn);
    return () => void this.budgetHeard.delete(fn);
  }

  private featurePort(): import('./features.js').FeaturePort {
    return {
      notes: () => !!this.options.notes,
      budget: () => this.budget.budget(),
      onBudget: (fn) => this.onBudget(fn),
      onMemoryLow: (fn) => this.onMemoryLow(fn),
      notice: (n) => this.notice(n),
      personRoutes: (id) => this.personRoutes?.(id),
      personService: (name, from) => this.personService?.(name, from),
      personContributes: (id) => this.personContributes?.(id) ?? [],
      // Beside the person's keys, for this workspace (0427 §5): where this host keeps its person's things (theirs, or
      // its server device's, 0385), by the workspace's folder.
      keptYours: (feature, name) => {
        const folder = personFolderOf(this);
        return folder === null ? null : keptAs(keptFile(folder, join('features', feature), 'what a feature keeps', name, this.dir));
      },
      convert: (name, bytes, o) => this.convertFile(name, bytes, o),
      create: (files, o) => this.createFiles(files, o),
      replaceFolder: (folder, files, o) => this.replaceFolder(folder, files, o),
      setHeader: (path, fields) => this.setHeader(path, fields),
      renameFile: async (from, to, o) => (await renameFile(this, from, to, { ...(o.title !== undefined ? { title: o.title } : {}), ...(o.message ? { message: o.message } : {}), by: creditFor(o.by) })).commit,
      deleteFile: async (path, o) => (await deleteFile(this, path, { ...(o.message ? { message: o.message } : {}), by: creditFor(o.by) })).commit,
      edit: (path, change, o) => this.editFile(path, change, o),
      // By its point (`kuraa.rendered`), as its token names it (0468).
      coreService: (point) => {
        const make = this.coreServices.get(point);
        return make ? make() : undefined;
      },
      deviceShelf: (id, maxBytes) => this.shelves.shelf(id, maxBytes),
      credential: (feature, name) => featureCredential(this, feature, name),
      onCredentialsChange: (feature, fn) => onFeatureCredentialChanged(feature, fn),
      log: (m) => this.log(m),
      serial: (fn) => this.serial(fn),
      requireWritable: () => this.requireWritable(),
      ensureFormat: () => this.following.ensureFormat(),
      resolvePath: (p) => this.resolvePath(p),
      readPlainPath: (p, maxBytes) => this.readPlainPath(p, maxBytes),
      writeAtomic: async (abs, text) => {
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, text);
      },
      commitPaths: (paths, message, by) => this.commitPaths(paths, message, by ?? []),
      commitIntoSpace: (id, paths, message) => this.commitIntoSpace(id, paths, message),
      spaceOf: (p) => this.spaceOf(p),
      canWrite: async (p) => (this.peers ? (await this.peers.access(p)).canWrite : true),
      list: () => this.listFiles(),
      typeFor: (p) => this.typeFor(p),
      history: gitHistory(this.git),
      edited: () => this.editedDocuments(),
      gitDir: () => this.git.gitDir(),
      liveText: (p) => this.liveTextOf(p),
      exportStyles: () => this.options.exportStyles ?? [],
      ...(this.options.otherStyles ? { otherStyles: this.options.otherStyles } : {}),
      shownText: (p) => this.shownText(p),
      isShown: (p) => !this.typeFor(p) && !!shownTypeFor(this.shown, p),
      // About a document: the pages with it open, through its rooms. About none: every page, through the change feed
      // (0305), a document open or not (a set's list, the corkboard, nothing at all); the rooms only where there is no
      // feed (a host not serving).
      tell: (feature, message, path) => {
        const m: RoomMessage = { type: 'feature', feature, message, path };
        if (path) this.broadcastPath(path, m);
        else if (this.changes) this.changes.feature(feature, message);
        else for (const rec of this.records.values()) this.broadcast(rec, m);
      },
      roomOpen: (p) => this.records.ofPath(p).some((r) => !!this.relay && this.relay.isOpen(r.room)),
      person: () => this.personId(),
    };
  }

  /** Public view of a room for the HTTP API. */
  describe(rec: RoomRecord) {
    return {
      room: rec.room,
      path: rec.path,
      branch: rec.branch,
      type: rec.type.id,
      generation: rec.generation,
      session: rec.session,
      baseCommit: rec.baseCommit,
      lastFlushAt: rec.lastFlushAt,
      lastCommitAt: rec.lastCommitAt,
      lastCommit: rec.lastCommit,
      dirty: rec.dirty,
      uncommitted: rec.uncommitted,
    };
  }

  openRooms(): RoomRecord[] {
    return [...this.records.values()];
  }
}

export type { TreeEntry };
export { blobId, describeOutcome, isHiddenPath, NotBrought, pausedBecause, WaitingForPolicy, type GitState };

/** A room as other devices know it. */
export interface RoomView {
  /** Its name here (for the relay). */
  name: string;
  /** Branch, path and type version: the same on every device. */
  key: string;
  /** The session it is in (0077); null: none. */
  session: string | null;
  path: string;
  branch: string;
  /** Whether this device leads its session (or it is in none). */
  leading: boolean;
  /** The newest commit whose text it holds. */
  base: string | null;
}
