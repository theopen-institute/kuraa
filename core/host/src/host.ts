// The host: relay, bridge, committer and git peer for one workspace.
import type { HistoryWait, ParametersSet, WorkspaceParameters } from '@kuraa-writer/core-routes';
import type { ComponentInfo } from './component-packages.js';
import { realpathSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { isShownType, shownTypeFor, TypeRegistry, type DocumentType, type FormatType, type SentComment, type ShownText, type ShownType } from '@kuraa-writer/kernel';
import { documentOfFiles } from '@kuraa-writer/kernel/references';
import type { FormatService } from '@kuraa-writer/format-kit/host';
import { Relay, type PresenceUser, type RoomMessage } from '@kuraa-writer/session/server';
import type { Budget, Notice, PersonChoices, PointsServed } from '@kuraa-writer/feature-kit';
import { DOCUMENT_TYPES_SERVICE, LINKED_DOCUMENTS_SERVICE, RENDERED_SERVICE, WORKSPACE_INDEX_SERVICE, type BroughtExportStyle, type ConvertedFile, type EditedDocument, type HostFeature, type Json, type NoticeEvent } from '@kuraa-writer/host-kit';
import { HostFeatures } from './features.js';
import { keptAs } from './feature-disk.js';
import { blobId, NON_INTERACTIVE } from './git.js';
import type { Repository } from './repository.js';
import { repositoryAt } from './repositoryAt.js';
import { syncGitOf } from './syncGit.js';
import { BACKUP_TOKENS, featureCredential, siteSignIn, tokensAt } from './credentialed.js';
import type { OtherWorkspacesHere } from './given-here.js';
import { HttpError } from './base/errors.js';
import { exists, TEMPORARY_NAME, utf8Text, writeAtomic } from './base/files.js';
import { followOrders, orderFileOf, ordersAfterCreate } from './order.js';
import { isHiddenPath, WorkspacePaths } from './workspace-paths.js';
import { DeletedFiles } from './deleted-files.js';
import { KEPT_DAYS, putAway, sweepKept } from './putAway.js';
import type { TrashService } from '@kuraa-writer/platform-kit';
import { SLOW_MS, serialQueue, stuckLine, whereAsked, type Turn } from './base/serial.js';
import { StopParts, stepTimer, type StepTimer } from './slowSteps.js';
import { NAME_FILE, cleanName, initWorkspace, parametersOf, readWorkspaceInfo, writeWorkspaceName } from './workspace.js';
import { WORKSPACE_KINDS } from './workspaceFormat.js';
import { Runner } from './runner.js';
import { newRunId } from './run-sessions.js';
import { extensionOf, type RunOptions } from './run-environment.js';
import { Downloads } from './downloads.js';
import { HostRuns } from './runs-service.js';
import { DeviceData, DeviceShelves } from './deviceData.js';
import { Comments, Renders, type CompiledBook, type RenderFormat } from './renders.js';
import { chunkHolding, whoCould } from './offers.js';
import type { Asker, RenderAnswer, RenderAsk, WorkAnswer, WorkRun } from './peers/work.js';
import { hashing } from './base/crypto.js';
import { rendersTo, runs } from './peers/offers.js';
import { Drawings } from './drawings.js';
import { keptFile, personFolderOf } from './kept-files.js';
import { personFile } from './peers/person.js';
import { deviceFor, PersonKeys } from './peers/personKeys.js';
import { renderedService } from './rendered-service.js';
import { formatsService } from './formats-service.js';
import { forgetLinkedDocuments, linkedDocumentsService } from './linked-documents.js';
import { WorkspaceIndex } from './workspace-index.js';
import { DocumentIds } from './document-ids.js';
import type { WorkspaceFiles } from './workspace-files.js';
import { runProviders, type RunProviders } from './run-providers.js';
import { createRequestHandler, type HostServed } from './http.js';
import { sameToken, send } from './http-core.js';
import { hostScope, type PersonScope } from './person-scope.js';
import { gateFor, upgradeAllowed, type RequestGate } from './origins.js';
import { describeOutcome, mergeSignature, NotBrought, WaitingForPolicy, type MergeOutcome } from './merging.js';
import { pausedBecause, readGitState, type GitState } from './git-state.js';
import { oneLine } from './messages.js';
import { holdFolder } from './processLock.js';
import type { Peers, PeerOptions } from './peers/peers.js';
import type { Carried } from './carries/index.js';
import type { Rooms, RoomsHost } from './peers/rooms.js';
import type { GateResult } from './peers/gate.js';
import { Spaces } from './spaces.js';
import type { MadeFrom } from './madefrom.js';
import { gitHistory } from './history.js';
import type { TreeWatcher } from './watch.js';
import { FormatServices, formatServicesMay } from './format-services.js';
import { CHANGES_PATH, ChangeFeed } from './changes.js';
import { ShownTexts } from './shown-text.js';
import { Committer, creditFor, type OnBase } from './committer.js';
import { SpaceReads } from './space-reads.js';
import { SpaceMoves } from './space-moves.js';
import { Integrator } from './integrate.js';
import { FileList, type FileFacts, type TreeEntry } from './file-list.js';
import { deleteFile, renameFile } from './file-moves.js';
import { FileMaking } from './file-making.js';
import { FileEdits } from './file-edits.js';
import { OutsideChanges } from './outside.js';
import { OutsideFiles } from './outside-files.js';
import { WorkspaceFolder } from './workspace-folder.js';
import { checkHistory, fullDue, lastChecked, type HistoryChecked } from './history-check.js';
import { IncomingDeletions } from './incoming-deletions.js';
import { OutsideMoves } from './outside-moves.js';
import { FollowGit } from './follow-git.js';
import { RoomDesk } from './room-desk.js';
import { DeviceBudget, paced, SAVING_BATTERY, type Paced } from './budget.js';
import { DeviceMemory, type MemoryLevel } from './memory.js';
import { thisDevice, type Device } from './device.js';
import { PastVersionsSetting } from './peers/letGo.js';
import { clearTimers, leads, roomKey, type RoomRecord } from './room-records.js';
import { RUNS_SERVICE, STANDARD_FORMATS, type ChunkRef, type RunRecord } from '@kuraa-writer/run-kit';
import type { HostPorts, HostTimings, PortOptions, RoomView } from './host-ports.js';
import { Backups, type BackupStore } from './backups.js';

/** When this device's history is first checked after the host starts, and how often after (0826). */
const HISTORY_FIRST_MS = 60_000;
const HISTORY_EVERY_MS = 24 * 60 * 60_000;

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

/** How a host is started. The options its split-off modules read are in PortOptions (host-ports.ts). */
export interface HostOptions extends PortOptions {
  dir: string;
  /** The system's Trash, where the device offers one (the hub's platform): what a delete held is put there once let go of (0809). */
  trash?: () => TrashService | null;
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
   * The start's work that can wait (0986): what changed outside the app while it was not running looked for, run by
   * the hub once a page's first screen is answered, one workspace's at a time. Run at once where not given.
   */
  afterFirstScreen?: (work: () => Promise<void>) => void;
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
   * The device's own state (device.ts, 0831 R7): its hub's, the same for every workspace's host on the device. Default:
   * the process's (thisDevice).
   */
  device?: Device;
  /**
   * The device's setting for past versions (Settings › Host, 0756), as its hub keeps it for its person (each person's
   * hub its own, 0479): the workspace's node follows it. Default: one of its own, kept, as unset.
   */
  pastVersions?: PastVersionsSetting;
  /**
   * What the person may want to hear of while Kuraa is not in front (0391): told to the hub's notices (0628), of this
   * workspace, whose listeners decide what becomes a notification. Default: none told.
   */
  notice?: (event: HostNoticeEvent) => void;
  identity?: { name: string; email: string };
  /**
   * Formats this host has: document types, and shown types (0198: files shown as they are, a PDF), every one of
   * them on (0201: no host turns one off). Clients must load the same ones. Given by whoever starts the host
   * (0634: Kuraa's programs give @kuraa-writer/own-components' `standardTypes`, with the formats' manifests among `manifests`);
   * none where none are given.
   */
  types?: FormatType[];
  /**
   * Shown types' services (0428 §6: a format's host half's `service`), by the type each serves: what the host does for
   * their files beyond serving their bytes. Given with the types (0634: Kuraa's programs give `standardFormatServices`
   * from @kuraa-writer/own-components/node, office's LibreOffice), with those of the formats components bring; none where none
   * are given.
   */
  formatServices?: [type: string, service: FormatService][];
  /**
   * Running code chunks: which engines are on, and where code runs (see runner.ts), of those the features contribute
   * (0427 §6: run-providers.ts). Off by default.
   */
  run?: RunOptions;
  /**
   * Features (0082): their host halves, passed by whoever starts the host (the
   * standard list is @kuraa-writer/own-components). None by default: the host imports none.
   */
  features?: HostFeature[];
  /**
   * Whether one of the device's features is on here (0417 §10: Settings › Host), as the hub's settings say:
   * what runs code (0427 §6) is read only from those on. Absent (no hub to switch them), every one given is on (0874).
   */
  deviceFeatureOn?: (id: string) => boolean;
  /**
   * The manifests of the components that bring them (0403: Kuraa's own as @kuraa-writer/own-components gives them,
   * `standardManifests`; those named or in the Components folder as they are loaded): what each feature requires, uses,
   * provides and may do. A feature no manifest brings is given nothing a manifest would name.
   */
  manifests?: readonly unknown[];
  /**
   * What it serves of the core's points (0434 §2, §4): the kits' newest versions, the older majors they still serve, and
   * the translations that serve them (the kits' tables, `CORE_POINTS`, where unsaid). A test gives a point of its own.
   */
  points?: PointsServed;
  /** Export styles the components named bring (0471, step 4), offered to host parts (WorkspaceContext.exportStyles). */
  exportStyles?: BroughtExportStyle[];
  /** The export styles of the person's other workspaces on this computer (0471, step 4): a hub's own gives them, a server's none. */
  otherStyles?: OtherWorkspacesHere;
  /** Each package named, as Settings shows it, loaded or not (0196, step 8). */
  components?: ComponentInfo[];
  /** If the folder is not a git repository, make it one (committing what is in it) instead of failing. */
  init?: boolean;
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
   * This host keeps its person's backups (0422): it copies the workspace to those their settings keep for it
   * (`yourBackups`), and they may add and remove them here. A hub turns it on while it listens only on this computer
   * (0047), and in a server device that keeps backups (0382). Everyone sees how they stand, and Sync syncs with them.
   */
  manageOnline?: boolean;
  /** The person's settings, where their backups are kept (0422): the hub's; none where it keeps none of theirs. */
  yourBackups?: () => BackupStore | null;
  /**
   * Watch the folder for edits made outside the app (default yes; watch.ts). Not a
   * server's (0099): nothing edits its folder, and on Linux watching takes one
   * watch for every folder in it, which runs out with many large workspaces.
   */
  watchFiles?: boolean;
  /** Whether this device's history is checked now and then, and mended (0826). Default true. */
  checkHistory?: boolean;
  /**
   * Who acts for the person across their workspaces (0613 2G: person-scope.ts): a hub's, in every workspace it holds and
   * your settings' store. Absent: this host alone, in its own workspace (hostScope).
   */
  person?: PersonScope;
  timings?: Partial<HostTimings>;
  log?: (msg: string) => void;
}


export const DEFAULT_TIMINGS: HostTimings = { flushMs: 2000, outsideCommitMs: 2000, idleCommitMs: 30_000, maxCommitMs: 300_000, dropMs: 15 * 60_000, rejoinMs: 5000, onlineMs: 5_000, onlineSyncMs: 5 * 60_000, gitPollMs: 1000 };

export class Host implements HostPorts, HostServed {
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
  /** How this device merges (merging.ts): its types, and the files the workspace has read by one (0888), as it opened. */
  mergeSignature: string;
  readonly git: Repository;
  /** The spaces this device holds: files read only by an audience (spaces.ts, 0066); set at start. */
  spaces!: Spaces;
  readonly dir: string;
  private folderSeen: WorkspaceFolder | null = null;
  /** Whether its folder is the workspace's now (0821): asked before a save, and before what changed outside is committed. */
  get folder(): WorkspaceFolder {
    return (this.folderSeen ??= new WorkspaceFolder(this.dir));
  }
  readonly token: string;
  /** Who may talk to it from a web page (origins.ts). */
  readonly requests: RequestGate;
  readonly timings: HostTimings;
  /** The device's own state (device.ts, 0831 R7): its hub's, else the process's. */
  readonly device: Device;
  /** The device's setting for past versions (0756): its hub's, else one of its own. */
  readonly pastVersions: PastVersionsSetting;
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
    rooms: () => this.desk.records,
    checkOutside: (turn, rec) => this.outside.checkOutside(turn, rec),
    makeWayForOwn: (turn, head, next) => this.spaceMoves.makeWayForOwn(turn, head, next),
    showWhatOwnGaveUp: (head, next) => this.spaceMoves.showWhatOwnGaveUp(head, next),
    keepAside: (paths, o) => this.deletedElsewhere.keep(paths, o),
    saveUnsaved: (rec) => this.desk.saving.saveUnsaved(rec),
    trailersHere: () => this.commits.trailersHere(),
    signRaw: (raw) => this.commits.signRaw(raw),
    historyCame: () => void (this.historyLanded = true),
  });
  private readonly spaceMoves: SpaceMoves = new SpaceMoves(this, {
    roomAt: (branch, path) => this.desk.records.at(branch, path),
    current: (rec) => this.desk.life.current(rec),
    closeGone: (rec, to) => this.desk.closing.closeGone(rec, to),
    checkOutside: (turn, rec) => this.outside.checkOutside(turn, rec),
    unmarkWritten: (rec) => this.desk.roomCache.unmarkWritten(rec),
    trailersHere: () => this.commits.trailersHere(),
    signRaw: (raw) => this.commits.signRaw(raw),
    commitRemoval: (path, message) => this.commits.commitRemoval(path, message),
    keepAside: (paths) => this.deletedElsewhere.keep(paths),
  });
  /** The rooms open here, and the parts that open, save, share and close them (room-desk.ts). */
  private readonly desk: RoomDesk = new RoomDesk(this, {
    closed: () => this.closed,
    relay: () => this.relay,
    cacheDir: () => this.cacheDir,
    broadcast: (rec, message) => this.broadcast(rec, message),
    widened: (rec) => this.reads.widened(rec),
    saveBeside: (rec, content) => this.outside.saveBeside(rec, content),
    applyOutside: (turn, rec, text, quiet) => this.outside.applyOutside(turn, rec, text, quiet),
    commits: () => this.commits,
    gitState: () => this.following.gitState,
    onBranch: () => this.following.onBranch,
    setAsideInSpace: (turn, path, space, bytes, by) => this.spaceMoves.setAsideInSpace(turn, path, space, bytes, by),
    addedBy: (rev, path) => this.spaceMoves.addedBy(rev, path),
    takenByCommit: (path) => this.integrator.takenByCommit(path),
  });
  private relay!: Relay;
  runner!: Runner;
  /** What components fetch when first needed (downloads.ts, 0625), whoever's they are, as they stand on the device. */
  readonly downloads: Downloads;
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
  /** What a delete took away, held a while so it can be undone (0397), beside the room cache. */
  readonly deleted = new DeletedFiles(() => join(this.cacheDir, '..', 'deleted'), (p) => this.resolvePath(p, { link: 'self' }), (m) => this.log(m), async (folder) => {
    await this.putAwayFolder(folder);
  });
  /** What another device's work deletes, put away here, never removed outright (0822). */
  readonly deletedElsewhere = new IncomingDeletions({
    dir: () => join(this.cacheDir, '..', 'deleted-elsewhere'),
    resolve: (p) => this.resolvePath(p, { link: 'self' }),
    away: (folder) => this.putAwayFolder(folder),
    name: () => this.name,
    log: (m) => this.log(m),
  });

  /** A folder of what was deleted put away: to the system's Trash where the device gives one, else kept here a while (0809), as a deleted workspace is. */
  private async putAwayFolder(folder: string): Promise<Awaited<ReturnType<typeof putAway>>> {
    const kept = join(this.cacheDir, '..', 'deleted-kept');
    await sweepKept(kept, { log: (m) => this.log(m) });
    const went = await putAway(folder, { trash: this.options.trash?.() ?? null, kept, log: (m) => this.log(m) });
    if ('kept' in went) this.log(`what was deleted is kept ${KEPT_DAYS} days as ${went.kept}`);
    return went;
  }
  /** The text of files shown as they are, read by their formats and kept on this device (0213: search finds words in PDFs). */
  readonly shownTexts = new ShownTexts({ dir: async () => join(await this.git.gitDir(), 'kuraa', 'text'), log: (m) => this.log(m) });
  /** What the file list shows of files not open in a room, by path, with the file's size and time when read. */
  private readonly factsCache = new Map<string, FileFacts>();
  /** The workspace's files, as the file list shows them (file-list.ts). */
  /** The files the app makes (file-making.ts). */
  private readonly making = new FileMaking(this);
  /** Git followed as others move it (follow-git.ts): given the host, and these of its own. */
  private readonly following: FollowGit = new FollowGit(this, {
    closed: () => this.closed,
    rooms: () => this.desk.records,
    relay: () => this.relay,
    broadcast: (rec, message) => this.broadcast(rec, message),
    checkOutside: (turn, rec) => this.outside.checkOutside(turn, rec),
    ensureRecord: (turn, path) => this.desk.opener.ensureRecord(turn, path),
    commitSpaceOn: (id, branch, paths, message) => this.commits.commitSpaceOn(id, branch, paths, message),
  });
  /** Files changed outside the app that no room holds, committed (outside-files.ts, 0373). */
  private readonly outsideFiles: OutsideFiles = new OutsideFiles(this, {
    // A room holds the file: its own, or one a feature keeps beside its document (0082). The room commits it.
    held: (path) => {
      if (this.desk.records.hasPath(path)) return true;
      const doc = this.features.documentOf(path);
      return !!doc && this.desk.records.hasPath(doc);
    },
    // A move made in the file browser, done as the app does one (0800).
    moves: new OutsideMoves(this),
    // Many deleted at once asked of the person first (0821).
    asks: true,
  });
  /** Changes made outside the app, taken in (outside.ts): given the host, and these of its own. */
  private readonly outside: OutsideChanges = new OutsideChanges(this, {
    rooms: () => this.desk.records,
    relay: () => this.relay,
    current: (rec) => this.desk.life.current(rec),
    broadcast: (rec, message) => this.broadcast(rec, message),
    roomHere: (path) => this.desk.opener.roomHere(path),
    folderGone: (turn, rec) => this.desk.closing.folderGone(turn, rec),
    movedOutside: (rec) => this.desk.closing.movedOutside(rec),
    closeGone: (rec, to) => this.desk.closing.closeGone(rec, to),
    takenByCommit: (path) => this.integrator.takenByCommit(path),
    commitSoon: (path) => this.outsideFiles.soon(path),
  });
  /** Files changed by the app (file-edits.ts): given the host, and these of its own. */
  private readonly edits: FileEdits = new FileEdits(this, {
    roomHere: (path) => this.desk.opener.roomHere(path),
    roomAt: (branch, path) => this.desk.records.at(branch, path),
    current: (rec) => this.desk.life.current(rec),
    applyOutside: (turn, rec, text, quiet) => this.outside.applyOutside(turn, rec, text, quiet),
    applyDoc: (rec, doc, text) => this.outside.applyDoc(rec, doc, text),
  });
  private readonly files: FileList = new FileList(this, {
    facts: () => this.factsCache,
    roomAt: (branch, path) => this.desk.records.at(branch, path),
    current: (rec) => this.desk.life.current(rec),
    notSynced: (path) => this.outsideFiles.notSynced.get(path),
  });
  /** The workspace's other devices, when this host is one of them (see peers/). */
  peers: Peers | null = null;
  /** What its carries came to as syncing last started (0754, 1000 R8): each that was needed, carried or not. */
  carried: Promise<Carried[]> = Promise.resolve([]);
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
  /** What its person switched for themselves changed (1000 R7): their parts started or closed to match, once joined. */
  private personPartsSwitched: (() => Promise<void>) | undefined;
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
    this.device = options.device ?? thisDevice();
    this.pastVersions = options.pastVersions ?? new PastVersionsSetting();
    this.downloads = new Downloads((m) => this.log(m), this.device.downloads);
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
    // A workspace of a kind (0878) holds the types the kind names alone (a notes workspace: Markdown, so that this host
    // reads and merges its files as the notes app does, 0601 §2).
    const kind = options.kind ? WORKSPACE_KINDS[options.kind] : undefined;
    const formats = (options.types ?? []).filter((t) => !kind || (!isShownType(t) && kind.types.includes(t.id)));
    this.allTypes = formats.filter((t): t is DocumentType => !isShownType(t));
    this.shown = formats.filter(isShownType);
    for (const t of this.allTypes) this.registry.register(t);
    // And the host halves of the features the kind names alone (0877: a notes workspace keeps Search, which changes no note).
    this.features = new HostFeatures(this.featurePort(), kind ? (options.features ?? []).filter((f) => kind.features.includes(f.id)) : options.features, options.manifests, options.points);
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
  readonly serial = serialQueue({ slowMs: SLOW_MS, said: (s) => this.log(s.inside ? stuckLine("the workspace's queue", s) : `slow: the workspace's queue: waited ${s.waited} ms, held ${s.ran} ms, by ${whereAsked(s)}`) });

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
    await this.openRepository(steps);
    steps.begin('reading its spaces');
    const laidOut = await this.readSpaces();
    this.offerCoreServices();
    steps.begin('opening its features');
    // As its person switched them for themselves (1000 R7), where it serves one person: those off for them not opened.
    this.features.takePersonChoices(await this.personChoicesNow());
    await this.features.refresh();
    steps.begin('readying its backups, runs and renders');
    await this.readyRunsAndRenders(steps);
    steps.begin('readying its identity and its format');
    await this.readyIdentityAndFormat();
    steps.begin('readying what it serves');
    await this.startServing();
    if (personFolderOf(this) !== null) {
      steps.begin('starting the parts for you');
      await this.startPersonParts();
    }
    if (this.options.peers) {
      steps.begin('starting to sync with its devices');
      await this.startPeers(this.options.peers === true ? {} : this.options.peers);
    }
    steps.begin('committing what was left from before');
    await this.commitLeftFromBefore(laidOut);
    steps.done();
    this.log(`host serving ${this.dir} ${this.address ? `on http://${this.address.address}:${this.address.port}` : 'in its hub'}`);
    return this.address;
  }

  /** Its repository checked (made, where it may), its folder held, its name read, and where git is. */
  private async openRepository(steps: StepTimer): Promise<void> {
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
    // Before anything is read by its type or merged: the files the workspace has read by a given type (0888).
    this.takeReads();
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
  }

  /** Its spaces read: the branch their files in the folder are laid out for, where none is under way (followed once it can commit). */
  private async readSpaces(): Promise<string | undefined> {
    this.spaces = new Spaces(this.git, this.dir, this.tmpDir);
    // Read for the branch their files in the folder are laid out for: one switched from while no host ran is followed
    // once this host can commit (commitLeftFromBefore, 0613 H2).
    const laidOut = pausedBecause(this.following.gitState) ? undefined : await this.spaces.laidOutFor();
    await this.spaces.refresh(laidOut ?? this.following.onBranch);
    return laidOut;
  }

  /**
   * The core's services (0196, step 10) before any feature opens: one that starts work as it opens (keeping links
   * in step, hearing a device) asks for them then. Each made only when asked, from what the host has by then.
   */
  private offerCoreServices(): void {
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
  }

  /** What runs code and renders, the formats' services, and its person's backups. */
  private async readyRunsAndRenders(steps: StepTimer): Promise<void> {
    const run = this.options.run;
    // What runs code (0427 §6): what the features on for the device contribute to the core's points for it. A host
    // started with no hub to switch them (a test's, a server's) has every one it was given on (0874).
    const deviceOn = this.options.deviceFeatureOn ?? (() => true);
    const providers = runProviders(this.options.features, this.options.manifests, { on: (id) => this.features.loaded.get(id)?.scope !== 'device' || deviceOn(id), log: (m) => this.log(m) });
    // What the host does for shown types beyond serving their bytes (0219: LibreOffice for office documents), each its
    // format's own service (0428 §6): those given with the types, and those of the formats components bring.
    // Each doing only what its component's manifest says it may (1000 K4).
    this.formatServices = new FormatServices(this, new Map(this.options.formatServices ?? []), formatServicesMay(this.options.manifests));
    this.startBackups();
    await this.startRunner(providers, run);
    await this.startRenders();
    if (this.runner.enabled) {
      steps.begin('finding where code runs');
      const env = (await this.runner.describe()).environment!;
      this.log(`running code: ${this.runner.turnedOn.join(', ')}, ${env.label}${env.sandboxed ? '' : ' (NOT SANDBOXED)'}`);
    }
  }

  /**
   * Its person's backups (0422): the core copies the workspace to those their settings keep for it, of the kinds the
   * features on for them describe. Each takes what was committed, a while after; and, at start, whatever was committed
   * while the host was away. Synced on their own as the device's budget allows (0389).
   */
  private startBackups(): void {
    if (this.options.manageOnline) {
      const backups = new Backups({
        // The person's token for a backup's site, where the host keeps its person's credentials (0285), or a server device keeps
        // its person's tokens (0382).
        git: syncGitOf(this.git, this.options.managePerson || this.options.deviceBackups ? (url) => siteSignIn(this, url) : undefined, !!this.options.deviceBackups, () => tokensAt(this)),
        workspaceId: () => this.git.setting('kuraa.workspace').catch(() => null),
        startSyncing: async () => void (await this.peersForInvites()),
        store: () => this.options.yourBackups?.() ?? null,
        // Of the features on here, for you too (1000 R7: as the page reads your choices, with this workspace's exceptions;
        // the host keeps them off, so none of theirs is listed); every one this host has, where it serves no one person.
        kinds: async () => this.features.gitSites(),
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
      this.stopTokenWatch = this.device.credentialChanges.on((name) => {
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
      // Put off while the app is away (0984).
      const syncAll = () => backups.syncDue().catch(() => undefined);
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
  }

  /** Code chunks run (runner.ts), with what components fetch when first needed. */
  private async startRunner(providers: RunProviders, run: RunOptions | undefined): Promise<void> {
    this.runner = new Runner({
      root: this.dir,
      stateDir: join(await this.git.gitDir(), 'kuraa'),
      providers,
      options: run,
      broadcast: (path, message) => this.broadcastPath(path, message),
      broadcastAll: (message) => this.broadcastAll(message),
      commit: async (paths, message, by) => {
        await this.serial((turn) => this.commitPaths(turn, paths, message, creditFor(by)));
      },
      // In the host's turn, as every write of the workspace (1000 R3), where it can be committed.
      write: async (path, text, message, by) => {
        await this.serial(async (turn) => {
          await this.requireWritable();
          if ((await this.paths.readPlainBytes(path))?.toString('utf8') === text) return;
          await this.paths.write(path, text);
          await this.commitPaths(turn, [path], message, creditFor(by));
        });
      },
      log: (m) => this.log(m),
      tools: this.device.tools,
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
  }

  /** Documents rendered (renders.ts), and the blocks' drawings they read. */
  private async startRenders(): Promise<void> {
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
      formatContributions: (point) => this.features.toFormat(point),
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
  }

  /** Its room cache's folder, its identity, its format, and git set as rooms need it. */
  private async readyIdentityAndFormat(): Promise<void> {
    await mkdir(this.cacheDir, { recursive: true });
    // What an earlier run held of its deletes is no one's to undo now (0397).
    await this.deleted.clear();
    await this.ensureIdentity();
    // What a Kuraa must know to change it (0208), said before anything here writes what an older one would misread.
    await this.serial((turn) => this.following.ensureFormat(turn));
    // Each written only where it is not so already (0982): a setting written has the repository opened again and its
    // memory collected, at every start, in every workspace, for what the first start wrote.
    const settle = async (key: string, value: string) => {
      if ((await this.git.setting(key)) !== value) await this.git.setSetting(key, value);
    };
    // Pushes from other clones update the working tree, so open rooms see them.
    await settle('receive.denyCurrentBranch', 'updateInstead');
    // A link that comes in a commit (from a push, a device or the online copy) is
    // checked out as a plain file holding where it points: never followed (0037).
    await settle('core.symlinks', 'false');
  }

  /** Its requests, rooms and change feed served (by its port, or by its hub), the folder watched and git looked at. */
  private async startServing(): Promise<void> {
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
      load: (room) => this.desk.life.loadRoom(room),
      loaded: (room) => this.desk.life.onRoomLoaded(room),
      changed: (room, user) => this.onClientChange(room, user),
      // Each edit a page here sends to a file this person may not change (1000 R1): refused, not taken, as the gate would
      // refuse its commit (the page shows such a file read only: FileAccess.canWrite, asked the same).
      mayChange: (room) => this.mayChangeRoom(room),
      empty: (room) => this.desk.life.onRoomEmpty(room),
      // A room no one is in here stays open, still in its session, until it is dropped (dropMs).
      keep: (room) => {
        const rec = this.desk.records.named(room);
        return !!rec && !rec.releasing && !this.closed;
      },
      unloaded: (room, state) => this.desk.life.onRoomUnloaded(room, state),
      request: handler,
      upgrade: (req) => upgradeAllowed(req, this.requests),
      // The workspace's change feed (0204), a WebSocket of its own beside the rooms'.
      socket: (path, req, socket, head) => path === CHANGES_PATH && !!this.changes?.take(req, socket, head),
    }, { host: this.options.host ?? '127.0.0.1', port: this.options.port ?? 0 });
    // A hub's workspace listens on no port: the hub hands it what is asked of it (answer, take; 0497).
    if (this.options.listens !== false) this.address = await this.relay.listen();
    // Each edit a room this device writes takes in, on the disk as it comes until the file holds it (0809): begun by an
    // edit (a person's, or another device's), never by the host's own seeding; then every update, the host's too.
    // While the host closes too (0832): pages stay connected until the relay closes, and what they send then is on the
    // disk before the journal closes, after it.
    this.relay.onUpdate((room, update, source) => {
      if (source.from === 'client') this.edited = Date.now();
      const rec = this.desk.records.named(room);
      if (!rec || !leads(rec)) return;
      const head = { key: rec.key, path: rec.path, branch: rec.branch, typeId: rec.type.id, typeVersion: rec.type.version, text: rec.previous.text, lastHash: rec.lastHash, baseCommit: rec.baseCommit, ...(rec.draft ? { draft: true } : {}), space: rec.openedIn };
      this.desk.roomCache.journal.took(head, update, () => this.relay.diff(room, new Uint8Array()), source.from !== 'host');
    });
    // What this host's person does in rooms (0082): their own clients' changes, their devices' edits, and their seeding, never a sync's.
    this.relay.onFeatureChange((room, id, person, keys, source) => {
      const rec = this.desk.records.named(room);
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
      if (this.desk.records.size || (this.options.watchFiles !== false && !this.outside.watcher && ++polls % 10 === 0)) void this.checkGit();
    }, this.timings.gitPollMs);
    this.gitPoll.unref();
  }

  /**
   * What its person switched for themselves (1000 R7), where it serves one person (`personChoices`); null where it serves
   * no one person, or they could not be read (said in the log).
   */
  private async personChoicesNow(): Promise<PersonChoices | null> {
    const read = this.options.personChoices;
    return read ? await read().catch((e: Error) => (this.log(`what you switched for yourself could not be read: ${e.message}`), null)) : null;
  }

  /**
   * What its person switched for themselves changed (1000 R7: their settings, here or on another computer of theirs):
   * read again, and the features opened or closed to match, their workspace parts and their parts for them, as on a
   * workspace's switch.
   */
  async personChoicesChanged(): Promise<void> {
    if (!this.options.personChoices) return;
    const choices = await this.personChoicesNow();
    // Not read: as they were, never every one on.
    if (!choices) return;
    await this.features.setPersonChoices(choices);
    await this.personPartsSwitched?.();
  }

  /**
   * What features do for the person, not for a workspace (0298: the Devices feature's PDF links), while it runs; in
   * a server device that keeps its person's devices, theirs (0385).
   */
  private async startPersonParts(): Promise<void> {
    const { joinPersonParts, personContributesOf, personRoutesOf, personServiceOf, yourChoicesChanged, yourSettingsChanged } = await import('./person-parts.js');
    this.personRoutes = (id) => personRoutesOf(this, id);
    this.personService = (name, from) => personServiceOf(this, name, from);
    this.personContributes = (id) => personContributesOf(this, id);
    this.yourSettingsChanged = () => void yourSettingsChanged(this).catch((e: Error) => this.log(`your settings, for the parts for you: ${e.message}`));
    this.personPartsSwitched = () => yourChoicesChanged(this);
    this.leavePersonParts = await joinPersonParts(this);
  }

  /** What was left from before committed: files of spaces laid out for another branch, rooms written, changes outside the app. */
  private async commitLeftFromBefore(laidOut: string | undefined): Promise<void> {
    // Before what rooms wrote is written again: a branch switched while no host ran, its files of spaces made its own.
    // Or where a switch of them was cut short (0832), finished.
    if (laidOut !== undefined || (!pausedBecause(this.following.gitState) && (await this.following.switchCutShort()))) await this.serial((turn) => this.following.followSpacesLaidOutFor(turn, laidOut ?? this.following.onBranch));
    // What a host before this one wrote from its rooms and did not commit (0136): committed now, not when someone next opens it.
    await this.serial((turn) => this.desk.saving.commitWrittenBefore(turn)).catch((e) => this.log(`could not commit what was written before the host last stopped: ${(e as Error).message}`));
    // Edits kept for a file renamed or deleted while no host ran, or on a branch gone (0823): written where they can be
    // found, never left in the room cache for a room no one opens again.
    await this.serial((turn) => this.desk.closing.keepOrphaned(turn)).catch((e) => this.log(`could not keep the edits kept for files no longer there: ${(e as Error).message}`));
    // What changed outside the app while it was not running (0373): committed as the watcher would have, a moment after.
    // Once a page's first screen is answered, where a hub holds it back (0986): on a phone it held each workspace's queue
    // for 1.5–5 s, all at once, as the first screen was being answered.
    if (this.options.watchFiles !== false) {
      if (this.options.afterFirstScreen) this.options.afterFirstScreen(() => this.outsideFiles.sweep());
      else this.outsideFiles.soon(null);
    }
    // This device's history checked, and mended where it can be (0826): a minute after it starts, then each day, in
    // full once a week. Not where it is to look for nothing of the kind (a test's host, say: `checkHistory: false`).
    if (this.options.checkHistory !== false) this.historyCheckSoon(HISTORY_FIRST_MS);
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

  /** When a page of this host last changed a document here (0 for never): typing goes by its room, with no request. */
  edited = 0;

  async close(o: CloseOptions = {}): Promise<void> {
    if (this.closed) return void o.saved?.();
    this.closed = true;
    if (this.historyTimer) clearTimeout(this.historyTimer);
    const began = Date.now();
    o.step?.({ phase: 'saving' });
    this.stopBudget();
    this.stopMemory();
    this.budgetHeard.clear();
    // Its own person's (a host on its own): a hub's are the hub's to let go of.
    if (!this.options.person) void this.person.pairings.close();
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
    await this.serial(async (turn) => {
      for (const rec of this.desk.records.values()) {
        try {
          await this.flushNow(turn, rec);
          await this.commitNow(turn, rec);
          // This person's own, from a room another device leads (0082).
          if (!leads(rec)) await this.desk.saving.writeOwn(turn, rec);
        } catch (e) {
          this.log(`could not save ${rec.path} while stopping (kept for next time): ${(e as Error).message}`);
        }
        clearTimers(rec);
        if (rec.session) this.peerRooms?.left(roomKey(rec), rec.baseCommit, this.desk.sessions.roomVector(rec.room));
        if (leads(rec)) await this.desk.saving.saveUnsaved(rec).catch(() => undefined);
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
      for (const rec of this.desk.records.values()) {
        clearTimers(rec);
        if (rec.dirty && leads(rec)) await this.desk.saving.saveUnsaved(rec).catch(() => undefined);
      }
    }).catch(() => undefined);
    await parts.time('its pages', this.relay.close());
    // Every edit taken in, on the disk (0809).
    await this.desk.roomCache.journal.close();
    for (const rec of this.desk.records.values()) clearTimers(rec);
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
    return this.desk.opener.room(path, o);
  }

  /** What is typed in a room, said by the relay (room-life.ts). */
  /** Whether this host's person may change a room's file (1000 R1): in the space it was opened in. Any room where no policy counts. */
  private async mayChangeRoom(room: string): Promise<boolean> {
    const rec = this.desk.records.named(room);
    if (!rec || !this.peers) return true;
    return this.peers.mayChangeHere(rec.path, { space: rec.openedIn });
  }

  private onClientChange(room: string, user: PresenceUser | null): void {
    this.desk.life.onClientChange(room, user);
  }

  /** Rooms open here whose maps for this host's person are not seeded (0082), seeded now from their own files. */
  seedOpenRooms(only?: RoomRecord): Promise<void> {
    return this.desk.life.seedOpenRooms(only);
  }

  // -------------------------------------------------------------------------
  // Flush and commit

  /** Temporary files a write left when the host stopped half-way (writeAtomic): in the workspace and the room cache. */
  private async removeLeftovers(): Promise<void> {
    const listed = await this.git.files({ tracked: false, others: true, pattern: '*.kuraa-tmp-*' });
    const tmp = TEMPORARY_NAME;
    const found = listed.filter((p) => tmp.test(p)).map((p) => join(this.dir, p));
    // eslint-disable-next-line kuraa/read-not-absent -- fewer leftovers removed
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
  checkAll(turn: Turn): Promise<void> {
    return this.outside.checkAll(turn);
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
    for (const rec of this.desk.records.ofPath(path)) this.broadcast(rec, message);
  }

  /** Send a message to everyone with any document open. */
  tellOpen(message: RoomMessage): void {
    for (const rec of this.desk.records.values()) this.broadcast(rec, message);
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
    for (const rec of this.desk.records.values()) this.broadcast(rec, { type: 'files-changed', at });
  }

  // -------------------------------------------------------------------------
  // Merging

  /** Start syncing with this workspace's devices (at start, for a shared workspace, or when the first invitation is made). */
  // -------------------------------------------------------------------------
  // The workspace's name (decision 0061)

  /** The workspace's own name, the same on every device (.kuraa/workspace.json); null where it names itself nowhere. */
  sharedName: string | null = null;
  /** The parameters the workspace's own file sets (0878), as last read with its name. */
  private fileParameters: ParametersSet = {};

  /** The files read by a given type (0888), as the workspace opened: those naming a type held here. */
  private readsInForce: Readonly<Record<string, string>> = {};

  /**
   * How the workspace behaves (0878): the defaults, its kind's preset over them, and what its own file sets over both;
   * `reads` as it is in force, taken as the workspace opened (takeReads).
   */
  parameters(): WorkspaceParameters {
    return { ...this.parametersSet(), reads: this.readsInForce };
  }

  private parametersSet(): WorkspaceParameters {
    return parametersOf(this.options.kind ? WORKSPACE_KINDS[this.options.kind]?.parameters : undefined, this.fileParameters);
  }

  /**
   * The files the workspace has read by a given type, whatever else claims them (0888), taken as it opens: what a file
   * is read and merged by, and the signature it is merged under, stay as they began until it is opened again, so that
   * what this device says of its merging is what it does. One naming a type this host does not have is passed over.
   */
  private takeReads(): void {
    const { reads } = this.parametersSet();
    for (const r of [this.registry, this.mergeTypes]) r.readAs(reads);
    this.readsInForce = this.mergeTypes.readsInForce();
    for (const [ext, id] of Object.entries(reads)) if (!(ext in this.readsInForce)) this.log(`the workspace has ${ext} files read as ${id}, a type this device does not have: read as ever`);
    this.mergeSignature = mergeSignature(this.mergeTypes.all(), this.readsInForce);
  }

  /** What the workspace is called: its own name, else what this device calls it. */
  get name(): string {
    return this.sharedName ?? this.options.label ?? this.workspace;
  }

  /** Some of a copy's history come (0846), before git is followed again: no longer said to wait for it. */
  private historyLanded = false;

  /** A copy still waiting for its history (0846: git-state.ts), as git was last followed: nothing is written in it until it comes. */
  get awaitingHistory(): boolean {
    return !!this.following.gitState.awaiting && !this.historyLanded;
  }

  /** While awaitingHistory: why, as far as this device can tell (peers.ts historyWait); none where it does not sync. */
  get historyWait(): HistoryWait | null {
    return this.peers?.historyWait() ?? null;
  }

  /** Read the workspace's name again (a rename here, from another device, or made outside the app), saying so if it changed. */
  async refreshName(): Promise<string | null> {
    const { name, parameters } = await readWorkspaceInfo(this.dir);
    this.fileParameters = parameters;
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
    return this.serial(async (turn) => {
      let name: string;
      try {
        name = cleanName(raw);
      } catch (e) {
        throw new HttpError(400, (e as Error).message, e);
      }
      await this.requireWritable();
      if (name === this.sharedName) return name;
      await writeWorkspaceName(this.dir, name);
      await this.commitPaths(turn, [NAME_FILE], `Rename the workspace to “${name}”`, creditFor(by));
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
    return this.serial(async (turn) => {
      if ((await this.refreshName()) !== null) return;
      await this.requireWritable();
      const name = cleanName(this.options.label ?? this.workspace);
      await writeWorkspaceName(this.dir, name);
      await this.commitPaths(turn, [NAME_FILE], `Name the workspace “${name}”`);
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
    return { why: (await this.whoRuns([run.language])) ?? `No device in this workspace runs ${run.language.toUpperCase()} code. A server or a computer that runs code can.` };
  }

  /**
   * A chunk run asked of this host by another device of the workspace (0368, peers/work.ts, which has checked that this
   * host works for it and that its person may read the document): run as a person here would run it, but only where
   * this host's own copy of the document holds the code (a chunk of it, or for a line or selection, whole lines of one,
   * or any piece of one where `anyPart`: chunkHolding), and only sandboxed. Waits a while for the document to reach it
   * (the asking device committed it just before).
   */
  async runFor(asker: Asker, run: WorkRun, anyPart = false): Promise<WorkAnswer> {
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
      // eslint-disable-next-line kuraa/read-not-absent -- retried, then refused
      const text = await readFile(abs, 'utf8').catch(() => null);
      const type = this.typeFor(run.path);
      if (text !== null && type) header = chunkHolding(type, text, run.language, run.code, !!run.chunk.partial, anyPart);
      if (header !== null || Date.now() > end) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    if (header === null) return { ok: false, why: `${run.path} has not synced that code to this device yet. Try again soon.` };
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
      // eslint-disable-next-line kuraa/read-not-absent -- retried, then refused
      const text = await readFile(abs).catch(() => null);
      if (text && hashing('sha256').update(text).digest('hex') === ask.hash) break;
      if (Date.now() > end) return { refused: `${ask.path} has not finished syncing to this device. Try again soon.` };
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
        rooms: (node) => (rooms = new Rooms(this.roomsHost(), node)),
        data: (channel) => {
          const data = new DeviceData({ git: this.git, ...channel }, () => this.shelves.detach());
          this.shelves.attach(data);
          return data;
        },
      });
      // Its devices and people as they change, said on the change feed (0622).
      peers.onStatus = () => this.changes?.told('peers');
      // Its live editing the host's before the node starts (1000 A12): a device let in as it starts is told the rooms
      // open then (Rooms.connected), and one opened meanwhile was told to none, its session apart from theirs.
      this.peerRooms = rooms;
      try {
        await peers.start();
      } catch (e) {
        if (this.peerRooms === rooms) this.peerRooms = null;
        // What its constructor made (its live editing, its node) closed, not left running for a peer layer never kept.
        await peers.close().catch(() => undefined);
        throw e;
      }
      this.peers = peers;
      // What carries the place to how this version has it (0754), where its peer layer starts, as the notes app's host
      // does: what they carry is what that layer reads (1000 R8). Each time it starts; not waited for. A server's (0099)
      // is the one whose peers have no person.
      const { carryWhereSyncing } = await import('./carries/index.js');
      this.carried = carryWhereSyncing(this.options.carries ?? 'workspace', { dir: this.dir, host: this, log: (m) => this.log(m), server: options.person === null });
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
    // In it, and this device not out of it (0138: a device dropped has nothing to leave, nor may it say anything there):
    // it leaves, which is asked first (1000 A7: the owner may not), before anything is said or done.
    const { policy, me } = await peers.node.policy();
    const leaves = !!me && !!policy.role(me) && !(await peers.status()).removed;
    const why = leaves ? await peers.whyNotLeave() : null;
    if (why) throw new HttpError(409, why);
    const f = await peers.founding(o);
    const before = await peers.recordsNow();
    // A device out of the workspace makes nothing there (its records count for nothing): its fork goes on without one.
    const said = await peers.announceFounding(f).then(() => true, (e: Error) => (this.log(`no notice of the claim: ${e.message}`), false));
    if (leaves) {
      await peers.leave();
      // Both held by those this device is connected to before it leaves, as they show (or a while at most, as the
      // network is slow: Peers.reachedSince); anyone who has them passes them on after.
      await peers.reachedSince(before);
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
    if (said && f.roles.length) await again.react().catch((e: Error) => this.log(`giving back places: ${e.message}`));
    this.log(`claimed ownership (0753): this copy goes on as a workspace of its own, with you its owner${f.owner ? (f.reclaims ? ', reclaimed' : ', contesting the owner') : ''}`);
  }

  /**
   * Join the claim of ownership an invite link is for (0688, 0753): this copy says so, leaves the old workspace, lets go
   * of its policy, is let in by the link where it is, and syncs as the claim's. Its files and history stay.
   */
  async goOnIn(invitation: string): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on first.');
    const { decodeLink } = await import('./peers/invite.js');
    const link = decodeLink(invitation.trim());
    const genesis = link.grant?.genesis ?? null;
    const why = await peers.mayGoOnIn({ workspace: link.workspace.id, genesis });
    if (why) throw new HttpError(409, why);
    const before = await peers.recordsNow();
    // Left on record, and for which claim, so those who stay see who went where; nothing it says from now on is taken there.
    await peers.sayJoined({ genesis: genesis!, granter: link.grant!.granter }).catch((e: Error) => this.log(`saying which claim this copy joins: ${e.message}`));
    await peers.leave().catch((e: Error) => this.log(`leaving the workspace before: ${e.message}`));
    // Both held by those this device is connected to before it leaves (the joined record goes by no base), as Host.fork.
    await peers.reachedSince(before);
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
   * Join by an invite link in this copy (0883): a device in the workspace already, given a link for it (into a group,
   * 0729: every link for someone who may change puts them in one), is let in by it where it is, so that its join by the
   * link counts (hearing.ts: a device that may let someone in by it says so in the policy first), and syncs on as
   * before; nothing copied, nothing left. As goOnIn, without leaving.
   */
  async joinInPlace(invitation: string): Promise<void> {
    const peers = this.peers;
    if (!peers) throw new HttpError(409, 'Turn syncing on, and the link lets this copy in');
    const { decodeLink } = await import('./peers/invite.js');
    decodeLink(invitation.trim());
    this.peers = null;
    this.peerRooms = null;
    await peers.close();
    try {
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
    this.log('let in by an invite link in this copy (0883)');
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
  commitPaths(turn: Turn, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { told?: boolean; at?: GitState; always?: boolean; onBase?: OnBase } = {}): Promise<string | null> {
    return this.commits.commitPaths(turn, paths, message, coAuthors, extra, o);
  }

  /** Commit new files into a space (0069: made in a folder fewer read), never onto the workspace's own branch. */
  commitIntoSpace(turn: Turn, id: string, paths: string[], message: string, coAuthors: PresenceUser[] = [], extra: string[] = [], o: { at?: GitState; always?: boolean } = {}): Promise<string | null> {
    return this.commits.commitIntoSpace(turn, id, paths, message, coAuthors, extra, o);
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

  /**
   * The space a new file is made into: its document's, where it is one of a document's own files (`report.md.files/…`,
   * 0109) and the document is in a space, so that nothing made for a private file is on the workspace's own branch
   * (0938, step 1b); else where its folder says (0069: Peers.spaceForNew).
   */
  async spaceForNewFile(path: string): Promise<string | null> {
    const doc = documentOfFiles(path);
    const space = doc !== null ? this.spaceOf(doc) : null;
    return space ?? (this.peers ? await this.peers.spaceForNew(path) : null);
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
   * that changed into the working tree where it is the branch checked out (space-moves.ts).
   */
  bringSpace(turn: Turn, id: string, branch: string, ref: string): Promise<MergeOutcome> {
    return this.spaceMoves.bringSpace(turn, id, branch, ref);
  }

  dropSpaces(turn: Turn, also: readonly string[] = [], only?: ReadonlySet<string>): Promise<number> {
    return this.spaceMoves.dropSpaces(turn, also, only);
  }

  dropBranches(turn: Turn): Promise<number> {
    return this.spaceMoves.dropBranches(turn);
  }

  dropUnreached(turn: Turn): Promise<number> {
    return this.spaceMoves.dropUnreached(turn);
  }

  /** Move a file to a space (or, null, to the workspace's own files) (0066), with what is kept beside it and its own files. */
  moveToSpace(path: string, target: string | null): Promise<void> {
    return this.spaceMoves.moveToSpace(path, target);
  }

  /** A rename or move of files in spaces (0069): each stays in its space, at its new path. */
  carrySpaces(turn: Turn, from: string, to: string, isFolder: boolean): Promise<void> {
    return this.spaceMoves.carrySpaces(turn, from, to, isFolder);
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

  /** Bring a commit into the current branch: a fast-forward, or a merge made as every device makes it. */
  integrate(turn: Turn, ref: string): Promise<MergeOutcome> {
    return this.integrator.integrate(turn, ref);
  }

  /** Bring a commit into a branch, as every device merges. */
  bringBranch(turn: Turn, branch: string, ref: string): Promise<MergeOutcome> {
    return this.integrator.bringBranch(turn, branch, ref);
  }

  /** A copy's own history carried onto the workspace's (0846): the checked-out branch moved to a commit holding both. */
  carryOnto(turn: Turn, theirs: string): Promise<{ outcome: MergeOutcome; carried: string[]; beside: string[] }> {
    return this.integrator.carryOnto(turn, theirs);
  }

  /** Bring a personal backup's branches in, as fetched (backups.ts, `bringIn`): what the merge into the open branch kept, to say. */
  bringInFrom(name: string): Promise<string> {
    return this.integrator.bringInFrom(name);
  }

  /**
   * A round in the background (a phone woken to sync, 0327): synced with its personal backups within `ms`, once its
   * devices have had their turn (0383's Not done, 0861). Fetched, merged and pushed, as the backups' clock does; only
   * pushed while saving data, as that clock then stops and a save's push still goes; nothing while offline. Null where
   * this workspace keeps no backup here.
   */
  async backupRound(ms: number): Promise<{ backups: number; synced: number } | null> {
    if (!this.backups || ms <= 0) return null;
    const b = this.budget.budget();
    if (!b.online) return null;
    const r = await this.backups.syncWithin(ms, b.data !== 'save');
    return r.backups ? r : null;
  }

  /** Whether this workspace keeps a personal backup here (a round in the background leaves it time: 0861). */
  async keepsBackups(): Promise<boolean> {
    return !!this.backups && (await this.backups.names().catch(() => [])).length > 0;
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

  /** What live editing across devices is given of this host (peers/rooms.ts' RoomsHost): the desk's rooms as other devices see them, and what it reads beside them. */
  private roomsHost(): RoomsHost {
    const s = this.desk.sessions;
    const relay = (): Relay => this.relay;
    return {
      get sessionRelay() {
        return relay();
      },
      git: this.git,
      features: this.features,
      timings: this.timings,
      log: (msg) => this.log(msg),
      spaceOf: (path) => this.spaceOf(path),
      textAt: (rev, path) => this.textAt(rev, path),
      roomView: (name) => s.roomView(name),
      liveRooms: () => s.liveRooms(),
      liveRoom: (key) => s.liveRoom(key),
      roomText: (name) => s.roomText(name),
      roomContributors: (name) => s.roomContributors(name),
      addContributors: (name, users) => s.addContributors(name, users),
      roomHolds: (name, commit, at) => s.roomHolds(name, commit, at ?? null),
      roomVector: (name) => s.roomVector(name),
      committedSvOf: (name, commit) => s.committedSvOf(name, commit),
      cannotSave: (name) => s.cannotSave(name),
      setSession: (name, session) => s.setSession(name, session),
      leadingChanged: (name, may) => s.leadingChanged(name, may),
      committedOf: (name) => s.committedOf(name),
      namedVersion: (name, message) => s.namedVersion(name, message),
      settleRoom: (name) => s.settleRoom(name),
      switchRoom: (name, session, state, base, ready) => s.switchRoom(name, session, state, base, ready),
    };
  }

  /** A room as other devices know it, by its name here (room-sessions.ts). */
  roomView(name: string): RoomView | undefined {
    return this.desk.sessions.roomView(name);
  }

  /** Rooms in a session, open here. */
  liveRooms(): RoomView[] {
    return this.desk.sessions.liveRooms();
  }

  /** A room's text as it is now. */
  roomText(name: string): string | undefined {
    return this.desk.sessions.roomText(name);
  }

  /** Who has edited a room since its last commit. */
  roomContributors(name: string): PresenceUser[] {
    return this.desk.sessions.roomContributors(name);
  }

  /**
   * Serialize the room to its file if the text changed, by the device that leads its session (0077): only onto the
   * branch the room is for, and not while git is in the middle of an operation (saving.ts).
   */
  flushNow(turn: Turn, rec: RoomRecord, at?: GitState): Promise<void> {
    return this.desk.saving.flushNow(turn, rec, at);
  }

  /**
   * The open texts at a path (each under it, for a folder) written to their files now, rather than in a moment: for a
   * copy taken from the disk (0469, a file dragged out of the page). One that cannot be written is copied as it was.
   * '' the whole workspace's (0768: its folder shown in the Finder).
   */
  async writeOpen(path: string): Promise<void> {
    await this.serial(async (turn) => {
      for (const rec of path ? [...this.desk.records.ofPath(path), ...this.desk.records.under(path)] : [...this.desk.records.values()]) {
        await this.flushNow(turn, rec).catch((e: Error) => this.log(`could not write ${rec.path} before it was dragged out: ${e.message}`));
      }
    });
  }

  /** Write and commit a room; a named version of one another device leads is made there (0077). */
  commitRoom(rec: RoomRecord, message?: string): Promise<string | null> {
    return this.desk.saving.commitRoom(rec, message);
  }

  /** Commit the room's file, with each contributor since the last commit as co-author. */
  commitNow(turn: Turn, rec: RoomRecord, message?: string, at?: GitState): Promise<string | null> {
    return this.desk.saving.commitNow(turn, rec, message, at);
  }

  /** A document's room, where it is open here, written and committed now: what another workspace imports is its last commit (0415). Not inside serial(). */
  async commitOpenRoom(path: string): Promise<void> {
    const rec = this.desk.records.at((await this.branchName()) ?? 'HEAD', path);
    if (rec) await this.commitRoom(rec);
  }

  /** Flush and commit every open room: each of them, even if one fails (the first failure is thrown after). */
  commitAll(turn: Turn, message?: string): Promise<void> {
    return this.desk.saving.commitAll(turn, message);
  }

  /** Commit a room after a wait (the usual one, or `ms`). */
  commitSoon(name: string, ms = this.timings.idleCommitMs): void {
    this.desk.saving.commitSoon(name, ms);
  }

  /** Files deleted outside the app, many at once, held until the person says whether they go for everyone (0821). */
  heldDeletions(): string[] {
    return this.outsideFiles.held();
  }

  /** The person's answer to the deletions held (0821): they go for everyone, or are put back as last committed. */
  /** When this device's history was last checked (0826), and how it went; null where it never was. */
  historyChecked(): Promise<HistoryChecked | null> {
    return lastChecked(this.git);
  }

  /** Check this device's history now, mending what can be (0826): in full where a week has gone by, else lightly. */
  async checkHistoryNow(o: { full?: boolean } = {}): Promise<HistoryChecked> {
    return checkHistory(
      { git: this.git, wholeCopies: () => this.peers?.node.wholeCopySource() ?? null, turn: (fn) => this.serial(fn), log: (m) => this.log(m) },
      { full: o.full ?? (await fullDue(this.git)) },
    );
  }

  private historyTimer: NodeJS.Timeout | null = null;

  /** The next check of this device's history, after `ms`, and the one after that a day later. */
  private historyCheckSoon(ms: number): void {
    if (this.closed) return;
    this.historyTimer = setTimeout(() => {
      void this.checkHistoryNow()
        .catch((e: Error) => this.log(`could not check this device's history: ${e.message}`))
        .finally(() => this.historyCheckSoon(HISTORY_EVERY_MS));
    }, ms);
    this.historyTimer.unref();
  }

  answerHeldDeletions(answer: 'delete' | 'restore'): Promise<string[]> {
    return this.serial((turn) => this.outsideFiles.answerHeld(turn, answer));
  }

  /**
   * Files another device deleted, told to the person (0822), put back for everyone (0824): each as the commit before the
   * deletion had it, where nothing is there now, and only those the person may change (who could delete them may put
   * them back: the owner, 2026-12-15); committed as a change of theirs, into the space they were in, if one. What was
   * put back; the notice seen.
   */
  putBackDeletedElsewhere(id: string): Promise<string[]> {
    return this.serial(async (turn) => {
      const told = this.deletedElsewhere.notices().find((t) => t.id === id);
      if (!told) throw new HttpError(404, 'That deletion is not told of here any more');
      const back: string[] = [];
      for (const p of told.paths) {
        const abs = this.resolvePath(p, { link: 'self' });
        if (await exists(abs)) continue;
        if (this.peers && !(await this.peers.access(p)).canWrite) continue;
        const bytes = await this.git.fileAt(told.from, p);
        if (!bytes) continue;
        const entry = (await this.git.list(told.from, { paths: [p], mayFail: true }))[0];
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, bytes, { executable: entry?.mode === '100755' });
        back.push(p);
      }
      if (back.length) {
        const message = `Put back ${back.length === 1 ? back[0] : `${back.length} files`}${told.by.length ? ` ${told.by.join(' and ')} deleted` : ' deleted on another device'}`;
        if (told.space) await this.commitIntoSpace(turn, told.space, back, message);
        else await this.commitPaths(turn, back, message, [], [], { told: true });
        this.filesChanged(back, { rooms: true });
      }
      this.deletedElsewhere.dismiss(id);
      this.log(`put back for everyone ${back.length} of ${told.paths.length} files deleted on another device`);
      return back;
    });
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

  /** Give a document a new title, on disk and in its open room, if it has one. */
  setTitle(turn: Turn, path: string, title: string): Promise<void> {
    return this.edits.setTitle(turn, path, title);
  }

  /** Set fields of a document's header (0096), as its type writes them, open or not. Not committed here. */
  setHeader(turn: Turn, path: string, fields: Record<string, unknown>): Promise<boolean> {
    return this.edits.setHeader(turn, path, fields);
  }

  /** Set fields of a document's header and commit them, credited to `by`, with those asked for meanwhile (0540): its commit. Not inside serial(). */
  setHeaderCommitted(path: string, fields: Record<string, unknown>, by: PresenceUser | null): Promise<string | null> {
    return this.edits.setHeaderCommitted(path, fields, by);
  }

  /** Change a file that is there, as setHeader changes a header (0177): its room's edits written first, the room told after. */
  changeText(turn: Turn, path: string, change: (text: string) => string): Promise<boolean> {
    return this.edits.changeText(turn, path, change);
  }

  /** A workspace file changed as this host's person may change it (0196, step 10: WorkspaceContext.edit), and committed. */
  editFile(path: string, change: (text: string | null) => string | null, o: { message: string; by: PresenceUser | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean> {
    return this.edits.editFile(path, change, o);
  }

  /** References written again after files moved (0109). Not committed here. */
  rewriteReferences(turn: Turn, moves: readonly (readonly [string, string])[], mayChange: (path: string) => Promise<boolean> = async () => true): Promise<{ changed: string[]; left: string[] }> {
    return this.edits.rewriteReferences(turn, moves, mayChange);
  }

  /** A document's text as its open room has it now (on the branch checked out), if it has one here (0124). */
  async liveTextOf(path: string): Promise<string | undefined> {
    // Most files have no room: answered without asking git which branch is checked out.
    if (!this.desk.records.hasPath(path)) return undefined;
    const rec = await this.desk.opener.roomHere(path);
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
    read: (path) => h.paths.readBytes(path),
    stat: async (path) => {
      try {
        return await stat(h.paths.resolve(path));
        // eslint-disable-next-line kuraa/read-not-absent -- for code that only reads: an index, made again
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

  /** Documents' ids (0182), given by the core (document-ids.ts, 1000 M6) from what its index reads. */
  readonly documentIds = new DocumentIds(this);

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

  /** A document's own files (0109) made these, and those in its folder not among them taken away (file-making.ts). */
  replaceOwnFiles(turn: Turn, doc: string, files: { name: string; data: Uint8Array }[]): Promise<string[]> {
    return this.making.replaceOwnFiles(turn, doc, files);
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
    const there = await Promise.all(paths.map((p) => this.resolvePath(p)).map((abs) => exists(abs)));
    paths = paths.filter((_, i) => there[i]);
    if (!paths.length) return;
    // Only the folders above what was made can take it in their orders: where none of them is arranged (most
    // workspaces, most of the time), nothing to do, and the workspace is not listed (a listing reads the whole index:
    // half of each new file's time in a workspace of 5000 notes, 0327).
    const above = new Set(paths.flatMap((p) => p.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/')).concat('')));
    let arranged = false;
    for (const folder of above) if ((arranged = await exists(this.resolvePath(orderFileOf(folder))))) break;
    if (!arranged) return;
    const all = await this.listFiles();
    const made = (p: string) => paths.some((m) => p === m || p.startsWith(`${m}/`));
    // A folder made with them: nothing in it but what was made now.
    const isNewFolder = (folder: string) => all.every((p) => !p.startsWith(`${folder}/`) || made(p));
    const hidden = (p: string) => this.belongsTo(p) !== null;
    await followOrders(this, (orders) => ordersAfterCreate(orders, paths, { hidden, isNewFolder }), `Order after adding ${paths.length === 1 ? paths[0] : `${paths.length} files`}`, all);
  }

  /** New files written and committed (`commit`), or none of them left (0136). */
  makeFiles<T>(turn: Turn, files: { path: string; abs: string; data: string | Uint8Array }[], commit: (committed: (paths: string[]) => void) => Promise<T>): Promise<T> {
    return this.making.makeFiles(turn, files, commit);
  }

  /** This host's person: their identity's ID, read now; null where there is none. */
  async personId(): Promise<string | null> {
    return this.peers ? (await this.peers.node.policy()).me : (await this.keys.readPerson())?.id ?? null;
  }

  /** Close a file's room and forget its cache (before a rename or delete): saved first, its people told where it went (room-closing.ts). */
  dropRoom(turn: Turn, path: string, to: string | null = null): Promise<void> {
    return this.desk.closing.dropRoom(turn, path, to);
  }

  /** Close the rooms of every open file under a folder (before the folder moves to `to`, or is deleted). */
  dropRoomsUnder(turn: Turn, folder: string, to: string | null = null): Promise<void> {
    return this.desk.closing.dropRoomsUnder(turn, folder, to);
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
    for (const rec of this.desk.records.values()) {
      if (rec.branch !== branch || !rec.contributors.size) continue;
      const before = await this.textAt('HEAD', rec.path);
      const after = rec.type.serialize(this.desk.life.current(rec), rec.previous);
      if (after === before) continue;
      out.push({ path: rec.path, before, after, people: [...rec.contributors.values()].map((u) => ({ name: u.name, email: u.email })) });
    }
    return out;
  }

  /** A document's open room, if it has one, written to its file and committed, to be rendered as it is now. */
  private async writeForRender(path: string): Promise<void> {
    // Not while git is busy outside the app: the file may be half-way through it.
    await this.requireWritable();
    const rec = await this.desk.opener.roomHere(path);
    // Written and committed (where this device leads the room), so the commit it is rendered from holds it (0081).
    if (rec) {
      await this.serial(async (turn) => {
        await this.flushNow(turn, rec);
        await this.commitNow(turn, rec);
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
      // eslint-disable-next-line kuraa/read-not-absent -- refused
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
    // Its documents' comments, where asked for (0999: a Word book with comments): each document's, as the features in
    // use give them, on its words in its own part of the book, which begins at its anchor.
    let comments: { comments: SentComment[]; parts: string[] } | null = null;
    if (book.comments && book.anchors) {
      const anchors = Object.entries(book.anchors);
      const people = (await this.peers?.node.identity.people().catch(() => null)) ?? [];
      const got = await this.features.documentComments(anchors.map(([p]) => p), Object.fromEntries(people.map((p) => [p.key, p.name])));
      comments = { comments: anchors.flatMap(([p, within]) => (got.get(p) ?? []).map((c) => ({ ...c, within }))), parts: anchors.map(([, a]) => a) };
    }
    return { text: book.text, resources: [...new Set(resources)], files, ...(book.anchors ? { anchors: book.anchors } : {}), ...(comments ?? {}) };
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
    this.desk.life.dropIdle();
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
      kind: () => this.options.kind ?? null,
      download: (f, id) => this.downloads.given(f, id),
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
      setHeader: (turn, path, fields) => this.setHeader(turn, path, fields),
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
      onCredentialsChange: (feature, fn) => this.device.credentialChanges.onFeature(feature, fn),
      log: (m) => this.log(m),
      serial: (fn) => this.serial(fn),
      requireWritable: () => this.requireWritable(),
      ensureFormat: (turn) => this.following.ensureFormat(turn),
      resolvePath: (p) => this.resolvePath(p),
      readPlainPath: (p, maxBytes) => this.readPlainPath(p, maxBytes),
      writeAtomic: async (abs, text) => {
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, text);
      },
      commitPaths: (turn, paths, message, by) => this.commitPaths(turn, paths, message, by ?? []),
      commitIntoSpace: (turn, id, paths, message) => this.commitIntoSpace(turn, id, paths, message),
      spaceForNewFile: (path) => this.spaceForNewFile(path),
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
        else for (const rec of this.desk.records.values()) this.broadcast(rec, m);
      },
      roomOpen: (p) => this.desk.records.ofPath(p).some((r) => !!this.relay && this.relay.isOpen(r.room)),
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
    return [...this.desk.records.values()];
  }
}

export type { TreeEntry };
export { blobId, describeOutcome, isHiddenPath, NotBrought, pausedBecause, WaitingForPolicy, type GitState };
export type { HostTimings, RoomView };
