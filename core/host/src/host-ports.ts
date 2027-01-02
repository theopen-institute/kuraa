// The host's parts as the modules split off from it use them (0792 R1): ports, not the whole Host. Each module names the
// members it touches (Pick<HostPorts, …>), and none of them imports host.ts, so they are no longer one type cycle with
// it. Host implements HostPorts (host.ts): what each member does is said there, where it is built.
import type { WorkspaceParameters } from '@kuraa-writer/core-routes';
import type { DocumentType, SentComment, ShownType, TypeRegistry } from '@kuraa-writer/kernel';
import type { Budget, NotificationGiven, PersonChoices } from '@kuraa-writer/feature-kit';
import type { DraftBy } from '@kuraa-writer/host-kit';
import type { PresenceUser } from '@kuraa-writer/session/server';
import type { WebAssemblyJobs } from '@kuraa-writer/run-kit';
import type { FileHandle } from 'node:fs/promises';
import type { Repository } from './repository.js';
import type { Spaces } from './spaces.js';
import type { HostFeatures } from './features.js';
import type { OpaqueRunner, PastVersionsSetting, PeerOptions, Peers, PersonKeys, RoomsAcross, RoomView } from './peers/index.js';
import type { SerialQueue, Turn } from './base/serial.js';
import type { GitState } from './git-state.js';
import type { OnBase } from './committer.js';
import type { RoomRecord } from './room-records.js';
import type { MergeGate, MergeOutcome } from './merging.js';
import type { Runner } from './runner.js';
import type { DeletedFiles } from './deleted-files.js';
import type { WorkspaceFiles } from './workspace-files.js';
import type { WorkspaceIndex } from './workspace-index.js';
import type { DocumentIds } from './document-ids.js';
import type { ChangeFeed } from './changes.js';
import type { DeviceBudget } from './budget.js';
import type { MemoryLevel } from './memory.js';
import type { Backups } from './backups.js';
import type { Renders } from './renders.js';
import type { Drawings } from './drawings.js';
import type { Downloads } from './downloads.js';
import type { CredentialStore, WorkspacesServed } from './given-here.js';
import type { ComponentClient, HostLanguage, HostStyle, HostTheme } from './component-packages.js';
import type { Held } from './selfWrites.js';
import type { MadeFrom } from './madefrom.js';
import type { Device } from './device.js';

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
  /**
   * How long work this device leaves to the device that merges it (0077, 0229) waits for that device's merge before it
   * is merged here all the same (0866). Unset: a minute. Tests of passing a merger over set a short one.
   */
  mergerStallMs?: number;
  /** Push to the online copies this long after the last commit (the syncs' delayMs). */
  onlineMs: number;
  /** Fetch from the online copies, merge and push, this often. */
  onlineSyncMs: number;
  /** Look this often at where git is (a branch switched, an operation under way outside the app) while rooms are open. */
  gitPollMs: number;
}

/** A room as other devices know it (peers/rooms.ts). */
export type { RoomView };

/** The host's options the split-off modules read (HostOptions extends these: each is said there). */
export interface PortOptions {
  /** Told when a page says its start went (WORKSPACE.started, 0981): its first screen answered (0986). */
  pageStarted?: () => void;
  /** Whether the app is away (a phone's, in the background: 0984), its hub's to say. Absent: never. */
  away?: () => boolean;
  /**
   * Where renders run their WebAssembly, for a host that runs none (0300: the app's render page, RenderPage); absent,
   * renderers run it themselves.
   */
  webAssembly?: WebAssemblyJobs;
  /**
   * The person's workspaces on this device (0629), given to the person parts as `kuraa.workspaces`: a hub that is its
   * person's own gives them, a server's and a server device's none.
   */
  workspacesHere?: WorkspacesServed;
  /**
   * The device's own services for the host's side (0629; platform-kit's `sides`), given to a feature's person part as
   * `ctx.service('platform.<name>')` where its manifest names it: the hub's, its person's alone (their documents given to
   * the system's search as theirs, 0479), each only while the feature is on for this device (a device's feature, 0417
   * §10); null where the device offers none or it is off. `takeOut`: to a feature that is off, for taking out what it gave
   * alone (1000 R7).
   */
  devicePlatform?: (name: string, feature: string, o?: { takeOut?: boolean }) => object | null;
  /** Where pairing words' OPAQUE steps run, for a host with no WebAssembly (the app's render page); absent, here. */
  opaque?: OpaqueRunner;
  /**
   * Be one of the workspace's devices: sync git and live rooms with
   * the devices paired with this repository (docs/decisions/0028-peers.md).
   * The first device to do so makes the repository a shared workspace.
   */
  peers?: PeerOptions | boolean;
  /**
   * Whose carries its peer layer's state takes as syncing starts (0754, 1000 R8): a workspace's (the default), or your
   * settings' store's (youStore.ts).
   */
  carries?: 'workspace' | 'settings';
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
   * A workspace file may be opened in this computer's own app for its kind, from the app (0301: open-files.ts). A hub
   * turns it on while it listens only on this computer (0047), and is not a server: whoever uses it is at this computer.
   */
  opensFiles?: boolean;
  /**
   * The kind of workspace this is (0878, WORKSPACE_KINDS: a notes workspace, 0601 §2, whose format file requires
   * `kuraa-notes`), as startHost finds it: the host holds the types and the features' host halves the kind names alone,
   * whatever it is given, knows the kind's name, and presets the workspace's parameters by it. Null: of no kind.
   */
  kind?: string | null;
  /**
   * A server device's (0382): its person's backups, signed in to with tokens they give it, kept in `credentials` (a backup's
   * alone: a server device keeps no other credential), and every fetch and push kept from this computer's own git set-up
   * (NetworkOptions.confined): https addresses alone, to sites not on this computer's own network.
   */
  deviceBackups?: { credentials: string };
  /**
   * A server device's (0385, 0427 §5): the credentials its person may keep there, entered in the server device as on a computer of theirs
   * and kept in `folder` (the server device's own, beside its backups' tokens), never with the server's own person's or another
   * server device's: each feature's credential that says `serverDevice: true` (a tablet's pairing); with what the features keep for
   * them (`kept`), and their parts for them while
   * the server device runs. No reference library's key or voice's is kept there.
   */
  deviceCredentials?: { folder: string };
  /**
   * A server device's (0539): what it may know of what your computers keep sealed, so Settings says what is there and that it
   * is not here: the credentials they share, by name; none of what any holds. Absent anywhere but a server device.
   */
  serverDeviceSees?: () => Promise<{ credentials: string[] } | null>;
  /** Your settings' store, for the credentials you share among your computers (0206): null where this host does not keep it. */
  youCredentials?: () => CredentialStore | null;
  /** The key to seal them with now (0660: SettingsKeys.sealKeyNow), or null while this computer waits for it. */
  youSealKey?: () => Promise<Buffer | null>;
  /**
   * Your settings as the hub keeps them (0205), for a feature's part for you to read its own (`PersonContext.settings`,
   * 0417 §4): null where it keeps none. Told as they change through `yourSettingsChanged`.
   */
  yourSettings?: () => Promise<{ features?: { [id: string]: unknown }; personFeatures?: Record<string, boolean>; personFeaturesIn?: Record<string, Record<string, boolean>> } | null>;
  /**
   * Where this host serves one person (a computer's or a phone's own, a server device: 1000 R7): what they switched for
   * themselves (0657, 0699), with this workspace's exceptions, as feature-kit's `onForYou` reads them; the defaults alone
   * where their settings are not open yet. Absent: a host serving no one person (a server's own), where every person's
   * feature it has runs. Read again as they change (`personChoicesChanged`).
   */
  personChoices?: () => Promise<PersonChoices>;
  /** Directory of a built web client to serve at `/`. */
  staticDir?: string;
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
  /** Components' client halves (0196, step 6), served to the page under /components/ and listed by GET /api/component-clients. */
  clients?: ComponentClient[];
  /**
   * Rename this device in every workspace of its hub (0332), where a hub keeps its name: a rename in one workspace's
   * Devices is the device's. Else this workspace's alone.
   */
  renameDevice?: (name: string) => Promise<unknown>;
  /** What your settings held back of what they commit by themselves (0745: YouKeeper.held), for Settings to say. */
  settingsHeld?: () => Held[];
}

/** The workspace and what the host keeps of it. */
export interface HostCore {
  readonly options: PortOptions;
  readonly dir: string;
  /** How the workspace behaves (0878): its parameters, by its kind and its own file. */
  parameters(): WorkspaceParameters;
  /** Whether its folder is the workspace's now (0821: not where its disk was taken away). */
  readonly folder: { here(): Promise<boolean> };
  readonly workspace: string;
  readonly name: string;
  readonly timings: HostTimings;
  readonly serial: SerialQueue;
  log(msg: string): void;
  readonly git: Repository;
  readonly spaces: Spaces;
  readonly features: HostFeatures;
  readonly peers: Peers | null;
  readonly peerRooms: RoomsAcross | null;
  readonly registry: TypeRegistry;
  readonly shown: ShownType[];
  typeFor(path: string): DocumentType | undefined;
  readonly keys: PersonKeys;
  personId(): Promise<string | null>;
}

/** The workspace's files by their paths (workspace-paths.ts). */
export interface HostPaths {
  resolvePath(path: string, o?: { link?: 'self' }): string;
  relPath(path: string, o?: { link?: 'self' }): string;
  openPath(path: string, flags?: number): Promise<FileHandle>;
  readPlainPath(path: string, maxBytes?: number): Promise<Buffer | null>;
  readPathBytes(path: string): Promise<Buffer>;
  readPathText(path: string): Promise<string>;
}

/** Git as the workspace has it: where it is, its refs, spaces and merges. */
export interface HostGit {
  readGitState(): Promise<GitState>;
  requireWritable(at?: GitState): Promise<void>;
  branchName(): Promise<string | null>;
  textAt(rev: string, path: string): Promise<string | null>;
  spaceOf(path: string): string | null;
  /** The space a new file is made into: its document's for a document's own files, else its folder's (0938, 1b). */
  spaceForNewFile(path: string): Promise<string | null>;
  refFor(path: string): string;
  onRefsChanged(fn: () => void): () => void;
  refsChanged(): void;
  checkGit(): Promise<void>;
  checkPath(path: string): Promise<void>;
  checkAll(turn: Turn): Promise<void>;
  heardOnDisk(rel: string): void;
  readonly mergeSignature: string;
  readonly gate: MergeGate;
  readonly backups: Backups | null;
  merge(x: string, y: string, space?: string | null): Promise<MergeOutcome>;
  integrate(turn: Turn, ref: string): Promise<MergeOutcome>;
  bringBranch(turn: Turn, branch: string, ref: string): Promise<MergeOutcome>;
  bringSpace(turn: Turn, id: string, branch: string, ref: string): Promise<MergeOutcome>;
  carrySpaces(turn: Turn, moves: readonly (readonly [string, string])[]): Promise<void>;
  refreshName(): Promise<string | null>;
}

/** Rooms written and committed, and files told changed. */
export interface HostCommits {
  flushNow(turn: Turn, rec: RoomRecord, at?: GitState): Promise<void>;
  commitRoom(rec: RoomRecord, message?: string): Promise<string | null>;
  commitNow(turn: Turn, rec: RoomRecord, message?: string, at?: GitState): Promise<string | null>;
  commitSoon(name: string, ms?: number): void;
  commitAll(turn: Turn, message?: string): Promise<void>;
  commitOpenRoom(path: string): Promise<void>;
  commitPaths(turn: Turn, paths: string[], message: string, coAuthors?: PresenceUser[], extra?: string[], o?: { told?: boolean; at?: GitState; always?: boolean; onBase?: OnBase; placed?: boolean; moved?: readonly (readonly [string, string])[] }): Promise<string | null>;
  commitIntoSpace(turn: Turn, id: string, paths: string[], message: string, coAuthors?: PresenceUser[], extra?: string[], o?: { at?: GitState; always?: boolean }): Promise<string | null>;
  filesChanged(paths: readonly string[] | null, o?: { rooms?: boolean }): void;
}

/** Rooms open here. */
export interface HostRooms {
  room(path: string, o?: { draft?: DraftBy | boolean }): Promise<RoomRecord>;
  roomView(name: string): RoomView | undefined;
  seedOpenRooms(only?: RoomRecord): Promise<void>;
  dropRoom(turn: Turn, path: string, to?: string | null): Promise<void>;
  dropRoomsUnder(turn: Turn, folder: string, to?: string | null): Promise<void>;
  liveTextOf(path: string): Promise<string | undefined>;
  writeOpen(path: string, o?: { close?: boolean }): Promise<void>;
  begunFrom(path: string): string | undefined;
}

/** The workspace's files listed, made, changed and moved. */
export interface HostFiles {
  listFiles(): Promise<string[]>;
  belongsTo(path: string): string | null;
  filesOfDocument(doc: string): Promise<string[]>;
  checkTitle(path: string, title: string, as?: string): Promise<void>;
  setTitle(turn: Turn, path: string, title: string): Promise<void>;
  setHeader(turn: Turn, path: string, fields: Record<string, unknown>): Promise<boolean>;
  changeText(turn: Turn, path: string, change: (text: string) => string): Promise<boolean>;
  editFile(path: string, change: (text: string | null) => string | null, o: { message: string; by: PresenceUser | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean>;
  rewriteReferences(turn: Turn, moves: readonly (readonly [string, string])[], mayChange?: (path: string) => Promise<boolean>): Promise<{ changed: string[]; left: string[] }>;
  replaceOwnFiles(turn: Turn, doc: string, files: { name: string; data: Uint8Array }[]): Promise<string[]>;
  replaceFolder(folder: string, files: { path: string; text?: string; bytes?: Uint8Array }[], o: { message: string; by: PresenceUser | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  createFiles(files: { path: string; text?: string; bytes?: Uint8Array; copiedFrom?: string; split?: true; space?: string | null }[], o: { message: string; by?: PresenceUser | null; asIs?: boolean }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  placeNew(paths: readonly string[]): Promise<void>;
  madeFromZip(made: MadeFrom, name: string): Promise<Buffer>;
  commentsOf(path: string, whose: 'everyone' | 'mine'): Promise<SentComment[]>;
  makeFiles<T>(turn: Turn, files: { path: string; abs: string; data: string | Uint8Array }[], commit: (committed: (paths: string[]) => void) => Promise<T>): Promise<T>;
  readonly deleted: DeletedFiles;
  readonly workspaceFiles: WorkspaceFiles;
  readonly workspaceIndex: WorkspaceIndex;
  /** Documents' ids given and kept unique (document-ids.ts, 1000 M6). */
  readonly documentIds: DocumentIds;
}

/** What the host serves its parts beside the files: runs, renders, the device's budget and memory, notices. */
export interface HostServices {
  /** The device's own state (device.ts, 0831 R7): what every host on the device shares. */
  readonly device: Device;
  /** The device's setting for past versions (0756): its hub's, which the workspace's node follows. */
  readonly pastVersions: PastVersionsSetting;
  readonly runner: Runner;
  readonly renders: Renders;
  readonly drawings: Drawings;
  readonly downloads: Downloads;
  readonly changes: ChangeFeed | null;
  /** Its devices and people, or its backups, changed: said on the change feed (0622), and what the host itself works out from them looked at again (what is said of its copies, 1114). */
  linkChanged(what: 'peers' | 'backups'): void;
  readonly budget: DeviceBudget;
  readonly coreServices: Map<string, () => object | null>;
  readonly notifications: HostNotifications;
  onBudget(fn: (b: Budget) => void): () => void;
  onMemoryLow(fn: (level: MemoryLevel) => void): () => void;
}

/** Every port: what a module picks its members from. */
export type HostPorts = HostCore & HostPaths & HostGit & HostCommits & HostRooms & HostFiles & HostServices;

/**
 * The device's list of notifications as a workspace's host reaches it (1113): the hub's, which says which workspace.
 * `person`: a person part's, of no workspace. `me`: this host's person, by identity ID, for one raised for named
 * persons.
 */
export interface HostNotifications {
  raise(source: string, given: NotificationGiven, o?: { person?: boolean; me?: string | null }): void;
  withdraw(source: string, key: string, o?: { person?: boolean }): void;
  /** A part closed: the conditions it raised are over. */
  over(source: string, o?: { person?: boolean }): void;
  /** Told as the person presses a button of one this source raised here (its key as given, the button's id). Returns how to stop. */
  onAction(source: string, fn: NotificationAnswer, o?: { person?: boolean }): () => void;
}

/** Who answers a notification's button: told the key it was raised with and the button's id. */
export type NotificationAnswer = (key: string, action: string) => void | Promise<void>;
