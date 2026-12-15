// A feature's host part (0417 §4, `kuraa.host` 6.0; its own kit since 0434): what it brings to every host that loads
// it, and what it does for each workspace where it is on. The host imports no feature: whoever starts it passes them
// (the command line, the desktop app, `pnpm dev`: the standard list in @kuraa-writer/features). This kit gives a host
// half all it needs: its context (defineHost), person parts, credentials, downloads, kept files, the core's host points
// and the host's services, with what every half shares (@kuraa-writer/feature-kit, re-exported). Person parts,
// credentials and downloads are points of their own (`kuraa.host.person`, `.credentials`, `.downloads`, 0434 §5): the
// host gives each only to a feature whose manifest names it.
import type { Node } from 'prosemirror-model';
import type { DocumentType, ParsedDocument, ShownText, ShownType, SourceMap } from '@kuraa-writer/kernel';
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import { RouteError, checked, contributionPoint, isBytes, servicePoint, type Offer, type ServicePoint, queryObject, queryString, type Anchor, type Budget, type BytesReply, type Contributed, type Contribution, type ContributionPoint, type FeatureSettings, type Json, type Notice, type Person, type RouteAnswer, type RouteArgs, type RouteDef, type RouteInput, type RouteReply, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import type { CredentialAccount, CredentialDeclaration } from './credentials.js';
import type { Download, GivenDownload } from './downloads.js';

export * from '@kuraa-writer/feature-kit';
export * from './credentials.js';
export * from './downloads.js';
export * from './notices.js';
/** The points this kit describes, each at its version (0403, 0434): `kuraa.host`, the host's services, the core's host points. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

/** How short a device's memory is (0401): `critical`, the system may end the app soon. */
export type MemoryLevel = 'low' | 'critical';

/**
 * A feature's host part (0417 §4, `kuraa.host` 6.0): what it brings to every host that loads it, read without running
 * anything (its data), and what it does in the background (its parts): `workspace`, made for each workspace where it is
 * on, and `person`, made once for its person. Its name, its description and whether it is on by default are its
 * manifest's (`label`, `description`, `onByDefault`); a feature with no work in the background has no host part. The
 * version of the contract it was written for is its manifest's (`requires` `kuraa.host`, 0403): nothing in it says one.
 *
 * `Settings` is what its workspace parts are given of its settings: what its `settings` schema makes of them, where it
 * declares one (`defineHost` works it out).
 */
export interface HostFeature<Settings = FeatureSettings> {
  /** Its id (FEATURE_ID): 'annotations', one its manifest brings. */
  id: string;
  /**
   * What its settings for a workspace are (0417 §4), as a schema any validator that speaks Standard Schema makes (zod,
   * valibot, arktype), as a route's body is: settings saved that do not match it are refused, saying why, and its parts
   * are given what it makes of them (`settings()`, `onSettings`, `files`). Settings in the workspace's file that do not
   * match (edited by hand, an older version's) are said in the log, and its parts given what it makes of none.
   */
  settings?: StandardSchemaV1<unknown, Settings>;
  /** The open-source projects it rests on, for Settings › Acknowledgments (0267). */
  acknowledges?: Acknowledgment[];
  /**
   * What it asks the person for to reach a service of theirs (0417's credentials step: Header art's Unsplash key), each
   * by a name of its own (CREDENTIAL_NAME), declared as a device declares one (0298): entered in Settings ›
   * Components, checked by its `check`, kept by the core on this computer beside the person's keys (in the
   * system's key store where there is one), never in a workspace; on their other computers where they say so and it
   * `travels` (0206). Its parts have it from `credential(name)`, its page never. A credential's `hosts` are hosts its
   * parts may reach (`fetch`), beside its manifest's.
   * @since kuraa.host.credentials 1.0
   */
  credentials?: FeatureCredential[];
  /**
   * What it fetches when it is first needed and keeps once per computer (0427 §5: a voice's model), as a renderer
   * declares one (0135): listed with the tools in Settings › Components while the feature is loaded, on or off; fetched
   * by the core when the person or one of its parts asks (`download(id)`), one download of each id at a time for the
   * whole computer, whoever declares it; and removed there. Each id lowercase words, digits and dashes (DOWNLOAD_ID).
   * @since kuraa.host.downloads 1.0
   */
  downloads?: Download[];
  /**
   * Document types for its files (its companions, its codebook), usually
   * with a `merge` of their own. Registered on every host that loads the
   * feature, on or off, so that turning it off does not change how a device
   * merges.
   */
  types?: DocumentType[];
  /**
   * The suffixes of its companion folders (COMPANION_SUFFIX): beside each
   * document, named after it, a folder of each person's own file
   * (`p01.md.annotations/@<id>.jsonld`). The core moves them with their
   * documents (a deletion takes only the deleter's own), keeps them in their
   * document's space, folds them under it in the file list and leaves them out
   * of search.
   */
  companions?: string[];
  /**
   * Files of its own besides companions (a codebook), by the workspace's settings: the only others it may write. A
   * path may hold `*`, any characters but `/`, for the files of a folder (0586: `.kuraa/shapes/*.yml`).
   */
  files?(settings: Settings): string[];
  /**
   * Names of files it may write wherever they are in the workspace (0088: a
   * manuscript's `_quarto.yml`), besides those `files` declares; `*` stands for
   * any characters but `/` (0090: `_quarto-*.yml`). Never while one is open in
   * a room: it is then the room's (a write is refused, 409).
   */
  names?: string[];
  /** What it keeps in each document's room, live, written to a companion with the document. */
  room?: FeatureRoom;
  /**
   * A shelf of the device's data of its own (0319): what each device publishes there, signed by it, goes to every
   * other device of the workspace, and it reads theirs (`WorkspaceContext.deviceData`). `maxBytes`: the most one
   * device's may hold (64 MiB at the most, as the core allows); a device's holding more is not taken.
   */
  deviceData?: { maxBytes: number };
  /**
   * The format of what its workspace part keeps on this device (`kept`), a whole number from 1, raised when a new
   * version keeps it otherwise: where what was kept for a workspace was kept at an older one (0, before any), the host
   * calls `migrate` with that one before it makes the part, and notes the new one once it has (0417 §4).
   */
  format?: number;
  /**
   * What it does with what it kept at an older `format` (`from`; 0 where nothing was noted): change it, or let it go
   * (`ctx.kept(name).remove()`), to be made again. Its part is made once this has finished; one that throws is logged,
   * and the part is not made.
   */
  migrate?(from: number, ctx: WorkspaceContext<Settings>): void | Promise<void>;
  /**
   * What it brings to points (0146), whatever the workspace: `contribute(point, …)`, or, where what it gives reads the
   * workspace as it does, `contributeOpened(point, (ctx) => …)`, made from its context for each workspace it is open
   * for (0218). What reads what its workspace part keeps is that part's (`WorkspacePart.contributes`). Used only while
   * both are on; each point named in its manifest (0403).
   */
  contributes?: Contribution[];
  /** Its part for one workspace: made where it is on; closed when it goes off, or the host stops. */
  workspace?(ctx: WorkspaceContext<Settings>): WorkspacePart;
  /**
   * Its part that is the person's, not a workspace's (0298, step 1): made once for the person while a host that
   * manages its person runs (the desktop app, the command line's own host; never a server's, nor a host open to the
   * network), whichever workspaces are open and whether or not one turns the feature off, as their keys and pairings
   * are theirs. What it keeps is kept beside them (`kept`), never in a workspace. Its routes are served on every such
   * host, at the same place as a workspace part's (`/api/features/<id>/<route>`), before it. Closed when the last such
   * host stops, and made again when the host it reaches the person's things through stops while another runs.
   * @since kuraa.host.person 1.0
   */
  person?(ctx: PersonContext): PersonPart;
}

/**
 * State kept in each document's room, shared live by everyone in it: a map of
 * JSON values by key for each person, whose anchors move with everyone's typing.
 * Each person's is seeded from their own file by their own device, changed only
 * from their devices, and written to their file by their device, when it saves
 * the room (the device that leads it with the document, in the same commit).
 */
export interface FeatureRoom {
  /** The suffix of the companion folder it is kept in: one of `companions`. */
  companion: string;
  /** Its files' extension: `.jsonld`. */
  extension: string;
  /** What a person's map starts with, from their own file as it is (null: there is none). */
  seed(input: RoomSeedInput): { [key: string]: Json };
  /**
   * A person's own file's text: the file as it is (`companion`), with the
   * entries they changed here set (`entries`) and those they took away removed
   * (`removed`); every other entry as the file says. Null for none (it is
   * removed). Called at each save of the room, only where they changed something.
   */
  write(input: RoomWriteInput): string | null;
}

export interface RoomSeedInput {
  /** The document's path. */
  path: string;
  type: DocumentType;
  /** The document, as the session starts with it, and its text. */
  doc: Node;
  text: string;
  parsed: ParsedDocument;
  /** Whose map it is: this host's person. */
  person: string;
  /** Their own file's text, if there is one. */
  companion: string | null;
  /** Places in the document's text and in the document, both ways. */
  sourceMap: SourceMap;
  /** An anchor at a document position, in the session being started (assoc: which side it keeps to when text is typed there; -1 the left, else the right). */
  anchorAt(pos: number, assoc?: -1 | 1): Anchor;
  settings: FeatureSettings;
}

export interface RoomWriteInput {
  path: string;
  type: DocumentType;
  /** The document as written, its text and parse. */
  doc: Node;
  text: string;
  parsed: ParsedDocument;
  /** Whose file it is: this host's person. */
  person: string;
  /**
   * The entries of their map they set here (from their own clients and
   * devices, or seeded from their file), as the room has them now. Only these:
   * what anyone else put in their map is never written into their file.
   */
  entries: { [key: string]: Json };
  /** The keys of entries they took away here. */
  removed: string[];
  /** Their own file's text as it is now (null: none): what is not in `entries` or `removed` stays as it says. */
  companion: string | null;
  sourceMap: SourceMap;
  /** Where an anchor is in `doc` now, or null if what it was at is gone. */
  positionOf(anchor: Anchor): number | null;
  settings: FeatureSettings;
}

/** What happened, after it happened: a feature's handlers cannot refuse or hold it up. */
export interface FeatureEvents {
  /** A document's room started a session here. */
  open: { path: string };
  /** A document's text was written from its room. */
  save: { path: string; text: string };
  /** A commit was made here, of these paths. */
  commit: { commit: string; paths: string[] };
  /** Work from elsewhere was brought in (another device, the online copy): these files changed. */
  merge: { from: string | null; to: string; paths: string[] };
  /** A file or folder was renamed or moved here (companions moved with it). */
  rename: { from: string; to: string; folder: boolean };
  /** A file or folder was deleted here (companions with it). */
  delete: { path: string; folder: boolean };
  /**
   * Files on this device's disk changed, as watching them sees it (0154): written by another program, by git run
   * outside the app, or by the app itself (they are not told apart). `all`: anything may have changed, not only
   * `paths` (a branch was switched, or a git operation ended). Where the system cannot watch the folder, nothing is said.
   */
  disk: { paths: string[]; all: boolean };
}

export type FeatureEvent = keyof FeatureEvents;

/** Someone named on a commit: as git names them. */
export interface CommitPerson {
  name: string;
  email: string;
}

/** A commit of the workspace's history (FeatureHistory.log). */
export interface HistoryCommit {
  id: string;
  /** When its author made it, where they made it: ISO 8601 with its offset (2026-01-10T10:00:00+02:00). */
  date: string;
  author: CommitPerson;
  /** Those it names as co-authors (`Co-authored-by:`): an automatic save names whoever changed its documents since the last. */
  coAuthors: CommitPerson[];
  /** It brought two lines of work together. */
  merge: boolean;
}

/** A file a commit changed, against its first parent: where it was (null: added) and where it is (null: deleted); a rename has both. */
export interface FileChange {
  from: string | null;
  to: string | null;
  /**
   * The file a file added was copied from, where the commit says so (0604: `NewFile.copiedFrom`): what reads the
   * history counts it against that file as it was in this commit, not as all new. @since kuraa.host 6.3
   */
  copiedFrom?: string;
}

/** A file at a commit, for FeatureHistory.read: `before`, in the commit's first parent instead. */
export interface FileAt {
  /** The commit's id, or `HEAD`: the branch checked out as last committed. */
  commit: string;
  path: string;
  before?: boolean;
}

/** The workspace's history, read only (WorkspaceContext.history, 0125). */
export interface FeatureHistory {
  /** The commits on the branch checked out, newest first: from a moment on (ISO 8601), merges left out where `merges` is false. */
  log(o?: { since?: string; merges?: boolean }): Promise<HistoryCommit[]>;
  /** What each commit changed against its first parent, renames followed, by commit id. */
  changes(commits: string[]): Promise<{ [commit: string]: FileChange[] }>;
  /** Files as they were, all asked at once, in the order asked: their text, or null where there was none or it was not text. */
  read(files: FileAt[]): Promise<(string | null)[]>;
}

/** A document changed in its room here since its last commit (WorkspaceContext.edited). */
export interface EditedDocument {
  path: string;
  /** Its text at its last commit; null where it was not there. */
  before: string | null;
  /** Its text as its room has it now. */
  after: string;
  /** Who changed it since. */
  people: CommitPerson[];
}

/**
 * A file a part keeps on this device (`BaseContext.kept`), by its name (KEPT_NAME): read and written whole, as text or
 * as JSON, never synced, never committed, never in a workspace.
 */
export interface Kept {
  /** Its text; null where there is none. */
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
  /** Its text read as JSON; null where there is none, or it is not JSON. */
  json(): Promise<Json | null>;
  setJson(value: Json): Promise<void>;
  remove(): Promise<void>;
}

/** A name a part keeps a file under (`kept`): lowercase words, digits and dashes, in up to two folders (`drafts/a1b2`). */
export const KEPT_NAME = /^[a-z0-9][a-z0-9-]{0,80}(?:\/[a-z0-9][a-z0-9-]{0,80}){0,2}$/;

/** A file of a device's data on a shelf (DeviceDataShelf.publish): its path, and its bytes, or the blob of one already there. */
export interface DeviceDataFile {
  path: string;
  content?: Uint8Array;
  /** A blob already in the repository (one the last publish wrote: `PublishedData.files`), named again, not written again. */
  oid?: string;
}

/** A device's data on a shelf as published there, signed by it. */
export interface PublishedData {
  /** The device's key. */
  key: string;
  /** Its commit. */
  oid: string;
  /** When it was published, in seconds: each device's are taken newest first, by this. */
  at: number;
  /** Its files: path, blob and size. */
  files: { path: string; oid: string; size: number }[];
}

/** A message as it happens (DeviceDataShelf.send): its fields as JSON, and bytes beside them. */
export interface DataMessage {
  meta: { [key: string]: unknown };
  data: Uint8Array[];
}

/**
 * A component's shelf of each device's data (0319, WorkspaceContext.deviceData). Each device publishes its own, as a
 * signed commit the core passes to the others (fetched beside the branches, never merged, the newest of each device
 * taken, only a member's, signed by it, no larger than the shelf allows); what the files say is the component's.
 * While the workspace is not shared with other devices, nothing is published, and there are none of theirs.
 * Messages as they happen go to the devices connected now: they are lost to the others, who have the data later.
 */
export interface DeviceDataShelf {
  /** Its name: the component's id. */
  readonly id: string;
  /** Publish this device's: these files, all of them, in place of what it published last; its commit, or null if nothing changed (or nothing is shared). Rejects what holds more than the shelf allows. */
  publish(files: DeviceDataFile[]): Promise<string | null>;
  /** What this device published last, or null. */
  mine(): Promise<PublishedData | null>;
  /** The other devices' taken so far. */
  others(): Promise<PublishedData[]>;
  /** Blobs by id (those of `files`): id → bytes, the missing ones left out. */
  read(oids: string[]): Promise<Map<string, Uint8Array>>;
  /** The workspace's other devices: key and name. */
  members(): Promise<{ key: string; name: string }[]>;
  /** Be told when another device's newer data is taken. Returns how to stop. */
  onTaken(fn: (data: PublishedData) => void): () => void;
  /** Be told when a device is no longer in the workspace: its data is gone. Returns how to stop. */
  onGone(fn: (key: string) => void): () => void;
  /** Be told when the device begins sharing with the others (or again): publish what it has, read `others()`. Returns how to stop. */
  onReady(fn: () => void): () => void;
  /** Send a message to the devices connected now: those with `path` open, or (null) every one. Whether it could go (not too large: 8 MiB). */
  send(message: DataMessage, path: string | null): boolean;
  /** Send a message to one connected device (by its key). Whether it could go. */
  sendTo(device: string, message: DataMessage): boolean;
  /** Be told when a connected device opens a document here (to send it what it should have of it now). Returns how to stop. */
  onOpened(fn: (device: string, path: string) => void): () => void;
  /** Be told of a message a connected device sent (`from`: its key, which the connection proves). Returns how to stop. */
  onMessage(fn: (from: string, message: DataMessage) => void): () => void;
  /** Be told when a connected device goes away. Returns how to stop. */
  onDisconnected(fn: (key: string) => void): () => void;
}

/** How WorkspaceContext.read reads a file. */
export interface ReadOptions {
  /** Not read where larger than this many bytes (null is returned). */
  maxBytes?: number;
}

/** A file converted into Markdown (WorkspaceContext.convert), or why not. */
export type ConvertedFile =
  | {
      ok: true;
      markdown: string;
      media: { name: string; bytes: Uint8Array }[];
      /** The comments it held, where they were asked for, each marked in `markdown` (`commentMarks`). */
      comments?: { id: string; body: string; author: string | null; date: string | null }[];
    }
  | { ok: false; message: string };

/**
 * How a converted file's Markdown marks where a comment is (0199): `start` before the words it is on, `end` after
 * them, both together where it is on no words. The kernel's, the same as run-kit's.
 */
export { commentMarks } from '@kuraa-writer/kernel';

/** A new file (WorkspaceContext.create): a workspace path, and its text or its bytes. */
/**
 * An export style a component brings (WorkspaceContext.exportStyles): which component, its folder's name in the package
 * (the style's id there), and the folder's files, style.yml among them, each by its place in the folder.
 * @since kuraa.host 6.2
 */
export interface BroughtExportStyle {
  /** The component's id, and what people call it (its manifest's label, else its id). */
  component: string;
  label: string;
  /** The folder's name: the style's id in the component. */
  id: string;
  files: { name: string; bytes: Uint8Array }[];
}

/**
 * An export style of another of the person's workspaces on this computer (WorkspaceContext.otherWorkspaces), as that
 * workspace last committed it: the workspace's key (its own ID, the same on all its devices) and name, the style's id
 * there, its version (its folder's tree: the same while the style is), and its style.yml's text.
 * @since kuraa.host 6.2
 */
export interface OtherWorkspaceStyle {
  workspace: string;
  name: string;
  id: string;
  version: string;
  yml: string;
  /** One of your own styles (0471, step 5), kept with your settings: `workspace` is then your settings' store's key. */
  yours?: boolean;
}

/**
 * A style of another workspace, its files as that workspace last committed them, each by its place in its folder.
 * @since kuraa.host 6.2
 */
export interface OtherWorkspaceStyleFiles {
  version: string;
  files: { name: string; bytes: Uint8Array }[];
}

/**
 * What a host part may read of the person's other workspaces on this computer (0471, step 4): their export styles
 * alone, as each last committed them, read only. None where the host is not the person's own (a server's).
 * @since kuraa.host 6.2
 */
export interface OtherWorkspaces {
  /**
   * Every style of the other workspaces open here.
   * @may workspaces.styles
   */
  styles(): Promise<OtherWorkspaceStyle[]>;
  /**
   * One style's files, by its workspace's key and its id; null where it is not there (or is larger than a style may be).
   * @may workspaces.styles
   */
  styleFiles(workspace: string, id: string): Promise<OtherWorkspaceStyleFiles | null>;
  /**
   * Whether your own styles are kept here (0471, step 5): where this host keeps your settings.
   * @may workspaces.styles
   */
  keepsYours(): Promise<boolean>;
  /**
   * A style kept as one of your own (0471, step 5), with your settings, offered in every workspace of yours: its files,
   * in place of the one of yours by its id where `replacing`, else under its id or one like it that none of yours has.
   * Its key (your settings' store's), its id there, and its version. Rejects where your settings are not kept here.
   * @may you.styles
   */
  keepYours(style: { id: string; files: { name: string; bytes: Uint8Array }[]; replacing: boolean }): Promise<{ workspace: string; id: string; version: string }>;
  /**
   * One of your own styles taken away (0471, step 5); the copies workspaces made of it stay as they are.
   * @may you.styles
   */
  removeYours(id: string): Promise<void>;
  /**
   * The files this part declares (its `files`, as each workspace's own settings for it name them) in the person's other
   * workspaces open here, as they are on the disk, read only (0798: coding finding a code in another workspace's
   * codebook): each workspace's keys and name, and those of its files that are there and are text. None where the host is
   * not the person's own (a server's).
   * @may workspaces.own
   * @since kuraa.host 6.4
   */
  ownFiles(): Promise<OtherWorkspaceFiles[]>;
}

/**
 * Another workspace's files a part declares (`OtherWorkspaces.ownFiles`): its keys, the same on all its devices (its own
 * ID, then `root-` and the start of its first commit), its name here, and each file there by its path, as text.
 * @since kuraa.host 6.4
 */
export interface OtherWorkspaceFiles {
  keys: string[];
  name: string;
  files: { path: string; text: string }[];
}

export interface NewFile {
  path: string;
  text?: string;
  bytes?: Uint8Array;
  /**
   * The workspace file it is a copy of, where it is one (0604: a field memo begun as its observation): said in its
   * commit, so that what reads the history (the words written) counts it against that file, not as all new. A file
   * that is not in the workspace is refused. @since kuraa.host 6.3
   */
  copiedFrom?: string;
}

/**
 * A credential a feature declares (`HostFeature.credentials`): a device's declaration, with its name.
 * @since kuraa.host.credentials 1.0
 */
export interface FeatureCredential<A extends CredentialAccount = CredentialAccount> extends CredentialDeclaration<A> {
  /** Its name among the feature's (CREDENTIAL_NAME), as `credential(name)` asks for it. */
  name: string;
  /**
   * Kept in a server device too (0385, 0427 §5: a tablet's pairing): where a server lets its server devices keep their people's
   * credentials (unless it runs with `--no-device-credentials`), a person using Kuraa in a browser there enters it in
   * their server device, which keeps it in the server device's own folder on the server and gives it to the feature's parts there; its
   * row says that whoever runs the server can read it. Absent: never kept in a server device, only on the person's own computers.
   */
  serverDevice?: boolean;
}

/**
 * A credential as a part is given it (`credential(name)`): what was kept (the key, the token), and whose account it is.
 * @since kuraa.host.credentials 1.0
 */
export interface GivenCredential {
  secret: string;
  account: CredentialAccount;
}

/**
 * What every part of a feature is given (0417 §4), whether for a workspace or for its person: who it is, its log, its
 * cache and what it keeps, what the device may spend, the person's notices, its page halves, the services its
 * manifest names, its credentials and the network.
 */
export interface BaseContext {
  /** Its feature's id. */
  readonly id: string;
  log(message: string): void;
  /**
   * Its own folder in this computer's cache (0298), for what can be made or fetched again (a voice's passages): the
   * same for every workspace and its person part, never in a workspace, never synced, cleared by the system or the
   * person as caches are. Not made until it keeps something there.
   */
  cacheDir(): string;
  /**
   * A file it keeps on this device by a name (KEPT_NAME), read and written whole: a workspace part's for its workspace
   * alone (a cache, say, of what it worked out from the history; gone when the workspace's folder goes), a person part's
   * beside the person's keys and pairings (0414: a service's key of theirs), readable by this computer's person alone.
   * Never synced, never committed, never in a workspace, a log or a page; its own, apart from every other feature's.
   * Throws for a name that is not one.
   */
  kept(name: string): Kept;
  /**
   * What the device may spend now (0389), as its page part has it (`PageContext.budget`): from what the
   * system told the app running this host, and its person's choices for the device; spending on a host told nothing (a
   * server). What the part does on its own clock reads it: rounds at their resting pace while saving battery
   * (`roundDue`), none offline.
   */
  budget(): Budget;
  /** Told when the budget changes, until the host closes. Returns how to stop. */
  onBudget(fn: (budget: Budget) => void): () => void;
  /**
   * Told when the device says its memory is short (0401): `low`, or `critical` (the system may end the app soon). Let
   * go of what can be made again (a model, an index kept on the disk, a cache); never what is not yet saved. Until the
   * host closes; returns how to stop. Not told on a device that does not say.
   */
  onMemoryLow(fn: (level: MemoryLevel) => void): () => void;
  /**
   * Tell the person something while Kuraa is not in front (0391): said to the features listening to the hub's notices
   * (`NOTICES`, 0628: the System notifications component shows it as the system's notification, where it is on for the
   * device and the person has not turned the notice's kind off); a click opens its document (`path`, of the workspace
   * a workspace part is for; a person part's opens Kuraa). Said and forgotten: nothing where it is not shown.
   * @may notify
   */
  notice(notice: Notice): void;
  /**
   * Tell its page parts: a workspace part's, every page of its workspace (and with a path, `WorkspaceContext.tell`,
   * those with it open); a person part's, every page of the person's, on every host that manages them here
   * (`PageContext.onMessage`, with no path).
   */
  tell(message: Json): void;
  /**
   * A service its manifest names (0196 §5; 0403), by its name: the core's (run-kit's `ReferencesService` for
   * `references`), or one a feature on provides from its workspace part (`WorkspacePart.services`) or from its person
   * part (`PersonPart.services`, 0427 §5), its own feature's among them; null where there is none here now (the feature
   * providing it off, or its person part not running here: on a server, or before every person part has started; the
   * person's libraries and devices on a host that is not their own). Ask again as it is used rather than keep it:
   * `onContributions` tells as person parts start and stop. A person part has the core's of the person alone, never a
   * workspace's (`kuraa.rendered`: null) nor a workspace part's services, and a member of one that is a workspace's
   * (`DevicesService.rendered`, `workspace`, `kept` for one workspace) throws. Throws for one its manifest does not name.
   *
   * Asked by its point's token (0468): `ctx.service(RENDERED_SERVICE)`, `ctx.service(REFERENCE_LIBRARIES)`, which gives
   * the service's type; refused (it throws) for a token of another major than its manifest names. By name, as before
   * 0468, until host-kit's next planned major (0434 §2).
   */
  service<T extends object>(point: ServicePoint<T>): T | null;
  /** @deprecated Since 0468: by its point's token. */
  service<T extends object = object>(name: string): T | null;
  /**
   * A round on a clock (0417 §4), kept by the host: `due` every `ms`, the first after `first` ms (`ms` where unsaid).
   * Paced by the device's budget (0389, `roundDue`): none offline, and at their resting pace while it saves its
   * battery, unless `paced` is false (a round that only looks, as whether to watch for changes). Never two at once: one
   * asked for while another runs, runs after it. A round that throws or rejects is logged. Stopped as the part closes,
   * or by its `stop()`.
   */
  every(o: RoundOptions): Round;
  /**
   * A queue of its own (0417 §4), kept by the host: each function given runs once the one before has finished, failed
   * or not, and the promise is that function's. Work given after the part has closed is refused (rejected); what its
   * `close` gives is still done.
   */
  serial(): Serial;
  /**
   * One of its credentials (`HostFeature.credentials`) by its name, as the person entered it in Settings (or as it came
   * from their other computers): its secret and whose account it is; null where none is kept, or where this host keeps
   * none of its person's (a server, a server device). Throws for a name it does not declare.
   * @since kuraa.host.credentials 1.0
   */
  credential(name: string): Promise<GivenCredential | null>;
  /**
   * Told when one of its credentials is entered, changed or removed, until the part closes. Returns how to stop.
   * @since kuraa.host.credentials 1.0
   */
  onCredentialsChange(fn: () => void): () => void;
  /**
   * One of its downloads (`HostFeature.downloads`) by its id (0427 §5): how it stands on this computer, and fetching it,
   * as the person does from Settings › Components. Throws for an id it does not declare.
   * @since kuraa.host.downloads 1.0
   */
  download(id: string): GivenDownload;
  /**
   * The network (0417 §9): the platform's `fetch`, to a host its manifest's `hosts` or one of its credentials' `hosts`
   * names, over https (or http to this computer, `localhost`). Rejects, saying why, without `network` in its manifest's
   * `may`, for a host neither names, and for an answer redirected to one. The only way to the network the host can
   * see: a part that uses the platform's own `fetch`, or another module, is not checked (`kuraa-component check` says
   * so of the global `fetch`).
   * @may network
   */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
}

/** A round on a clock (BaseContext.every). */
export interface RoundOptions {
  /** How often, in ms. */
  ms: number;
  /** The round. */
  due(): void | Promise<void>;
  /** When the first, in ms from now; `ms` where unsaid. */
  first?: number;
  /** Paced by the device's budget (`roundDue`): true where unsaid. */
  paced?: boolean;
  /** How long `nudge()` waits for more news to come with it, in ms: 2000 where unsaid. */
  soonMs?: number;
}

/** A clock's rounds, as `every` started them. */
export interface Round {
  /** A round a moment from now (`soonMs`), whatever the budget: news of a change. Two asked for in that moment are one. */
  nudge(): void;
  /** No more rounds: the clock stopped, a round waiting forgotten (one running finishes). */
  stop(): void;
}

/** A queue (BaseContext.serial): `fn` once what was given before has finished. */
export type Serial = <T>(fn: () => T | Promise<T>) => Promise<T>;

/**
 * What the host gives a feature's part for one workspace: the base, and the workspace's own. `Settings`: what its
 * settings schema makes of its settings (`HostFeature.settings`), else them as the workspace keeps them.
 */
export interface WorkspaceContext<Settings = FeatureSettings> extends BaseContext {
  /** Its settings for the workspace, as they are now: what its schema makes of them, where it declares one. */
  settings(): Settings;
  /** A file it keeps on this device for this workspace alone (BaseContext.kept), gone when the workspace's folder goes. */
  kept(name: string): Kept;
  /**
   * A file it keeps for this workspace beside the person's keys and pairings (0427 §5: the links it keeps in step,
   * what the person consented to for this workspace), apart from what its person part keeps (`kept(name)` there):
   * readable by this computer's person alone, in a server device in the server device's own folder (0385), never synced, never committed.
   * Null where this host keeps nobody's (a server's own, a host open to the network). The workspace is known by its
   * folder, so a copy of it elsewhere has its own. Throws for a name that is not one (KEPT_NAME).
   */
  kept(name: string, o: { yours: true }): Kept | null;
  /** Told when its settings for the workspace change (here or in a merge). Returns how to stop. */
  onSettings(fn: (settings: Settings) => void | Promise<void>): () => void;
  /** Tell its page halves: those with `path` open; without one, every page of the workspace, a document open or not (0305). */
  tell(message: Json, path?: string): void;
  /**
   * A workspace file's text, if this device holds it and it is text (UTF-8,
   * not through a link); null otherwise. `maxBytes`: null for a file larger
   * than this, which is then not read. Null for a file shown as it is (0198:
   * a PDF, never text to the app, even where its bytes are UTF-8): its text is
   * `shownText`'s (0213).
   */
  read(path: string, o?: ReadOptions): Promise<string | null>;
  /**
   * A workspace file's bytes, as its file has them (0471, step 4: a style's fonts and Word template, sent as one file),
   * if this device holds it and it is a file (not through a link, not a folder); null otherwise, and for a file larger
   * than `maxBytes`. A document's are its file's, not what was typed a moment ago (`live`).
   * @since kuraa.host 6.2
   */
  readBytes(path: string, o?: ReadOptions): Promise<Uint8Array | null>;
  /**
   * The export styles the components on this host bring (0471, step 4: a manifest's `exportStyles`, under
   * `kuraa.export-style`), each a style's folder as its package has it, for a part to offer and copy into the workspace
   * when one is used (Preview's). Bounded as they are loaded (a style.yml, at most 64 files and 32 MB); what they say is
   * checked by whoever copies one in, and as it renders.
   * @since kuraa.host 6.2
   */
  exportStyles(): Promise<BroughtExportStyle[]>;
  /**
   * The person's other workspaces on this computer, as far as a part may read them: their export styles (0471, step 4:
   * a house style kept in a workspace of its own, imported into others), as each last committed them; and its own files
   * there (0798). Each member refuses, saying so, where its manifest does not say it may.
   * @since kuraa.host 6.2
   */
  otherWorkspaces: OtherWorkspaces;
  /**
   * A document's text as its room here has it now (0124), what was typed a
   * moment ago, before it is written to its file; null where it has no room
   * here (read its file).
   */
  live(path: string): Promise<string | null>;
  /**
   * A file shown as it is (0198: a PDF) as text, where its format reads one (0213): its text as places in it are
   * counted (0202: what its view brings into view; a PDF's, its pages' text one after another), and where each of its
   * pages starts in it. Null where no shown type claims the file, its format reads no text, or it cannot be read
   * (too large, too long to read, not a file its format reads). Read on this device the first time it is asked for,
   * which may take a while (one file at a time), and kept there: asked again, it is quick.
   */
  shownText(path: string): Promise<ShownText | null>;
  /**
   * Write one of its own files (this host's person's own file beside a
   * document that exists, or one it declared), whole, or remove it (null):
   * checked against who may change it, committed (credited to `by`), kept in
   * its document's space. Rejects, in words for people, what it may not write.
   * @may workspace.edit; null: workspace.delete
   */
  write(path: string, text: string | null, o?: { by?: Person | null }): Promise<void>;
  /**
   * Set fields of a document's header (0182: a copy's id of its own), as the
   * core sets them: the open document's edits written first, the field set,
   * everyone in it told, committed as a change of its own (credited to `by`).
   * Any document this host's person may change, not only its own files; only
   * its header. Undefined, null or '' takes a field away. Rejects, in words for
   * people, what may not be changed or has no header to be read as fields.
   * @may workspace.header
   */
  setHeader(path: string, fields: { [field: string]: Json }, o?: { message?: string; by?: Person | null }): Promise<void>;
  /**
   * Move one of the files it declared to another it declares, as it is, in one
   * commit, so that its history follows it (a file kept somewhere new). Refused
   * where nothing is there to move, something is already where it would go, the
   * two are in different spaces (it would be read by others), or either may not
   * be changed.
   * @may workspace.move
   */
  move(from: string, to: string): Promise<void>;
  /**
   * Any file or folder this host's person may change renamed or moved, as the file tree does it (0465): its own files
   * and companions with it, references to it following, its folder's order following, one commit (`message`, else said
   * as a move or a rename; credited to `by`). `title`: a document's title set in the same commit (`to` the same as
   * `from`: only that). Not the repository's, nor the core's own files. Rejects, in words for people, where it cannot be
   * (nothing there, something at `to`, a name some computer could not hold, may not be changed).
   * @may workspace.move
   * @since kuraa.host 6.1
   */
  rename(from: string, to: string, o?: { title?: string; message?: string; by?: Person | null }): Promise<void>;
  /**
   * Any file or folder this host's person may change deleted, as the file tree does it (0465, 0397): its own files with
   * it, undoable, its folder's order following, one commit (`message`, else *Delete …*; credited to `by`). Not the
   * repository's, nor the core's own files. Rejects, in words for people, where it cannot be.
   * @may workspace.delete
   * @since kuraa.host 6.1
   */
  remove(path: string, o?: { message?: string; by?: Person | null }): Promise<void>;
  /**
   * Fields of several documents' headers set, each as `setHeader` sets one, in one commit (0465: a folder's links
   * undone together). Rejects, in words for people, before changing any, where one may not be changed or has no header.
   * @may workspace.header
   * @since kuraa.host 6.1
   */
  setHeaders(changes: { path: string; fields: { [field: string]: Json } }[], o?: { message?: string; by?: Person | null }): Promise<void>;
  /** The workspace's files this device holds. */
  list(): Promise<string[]>;
  /**
   * The type of a file, as this host opens it (among the formats it has on),
   * or undefined: what it is, asked of its type rather than guessed from its
   * name (0123): whether it has words (`prose`), header fields (`header`), or
   * is Markdown a book is made of (`markdown`).
   */
  typeOf(path: string): DocumentType | undefined;
  /**
   * A file (by its name, for its kind: report.docx) converted into Markdown by
   * whatever here converts its kind (0116: pandoc for Word, OpenDocument, RTF,
   * EPUB, HTML), given nothing of the workspace: pandoc's Markdown and the
   * media it held, by the names the Markdown gives them; or why not. With
   * `comments`, the comments it holds too (a Word document's, 0199), marked
   * where they are (`commentMarks`).
   * @may workspace.create
   */
  convert(name: string, bytes: Uint8Array, o?: { comments?: boolean }): Promise<ConvertedFile>;
  /**
   * New files, all or none, committed together (0116: importing): documents,
   * folders' orders, images and other files, `text` or `bytes`. Each must be
   * new (nothing is overwritten) and somewhere this host's person may write;
   * an image is kept without its details (0108), one whose details could not
   * be found left out, as `skipped` says. Rejects, in words for people, what
   * it may not add.
   * @may workspace.create
   */
  create(files: NewFile[], o: { message: string; by?: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /**
   * A folder's files made these, in one commit (0471, step 4: a style brought up to date from where it came): each
   * written over the one there or new, those there not among them taken away; all or none. Every file is in the
   * folder. Not the repository's, nor a folder holding the core's own files, nor one fewer people read (0069). Images
   * kept as `create` keeps them. Rejects, in words for people, where it cannot be.
   * @may workspace.delete
   * @since kuraa.host 6.2
   */
  replaceFolder(folder: string, files: NewFile[], o: { message: string; by?: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /**
   * The workspace's history as this device holds it, read only (0125): its
   * commits on the branch checked out, what each changed, and files as they
   * were. The spaces' histories are not in it.
   */
  history: FeatureHistory;
  /**
   * The documents open in rooms here, on the branch checked out, that people
   * have changed since their last commit (0125): each as it was at that commit
   * (null: not there) and as its room has it now, and who changed it.
   */
  edited(): Promise<EditedDocument[]>;
  /**
   * Its shelf of the device's data (0319), where it declares one (`HostFeature.deviceData`); null otherwise. What it
   * publishes is this device's, the newest, and goes to the workspace's other devices, whatever their spaces: never
   * put there what a space's documents hold (0066).
   */
  deviceData: DeviceDataShelf | null;
  /** You: this host's person's identity ID; null until there is one (then nothing of yours can be written). */
  me(): string | null;
  /** A person's own file beside a document (by default yours, by this feature's first suffix and its room's extension, or `.json`). */
  companionOf(doc: string, o?: { person?: string; suffix?: string; extension?: string }): string;
  /** Everyone's own files beside a document that this device holds, with their text. */
  companions(doc: string, suffix?: string): Promise<{ person: string; path: string; text: string }[]>;
  /** The document a companion file of this feature belongs to, or null. */
  documentOf(path: string): string | null;
  /**
   * The document any file is kept beside (0124), or null: any feature's
   * companion (0082) or a document's own files (0109). Such files are shown,
   * counted and searched with their document, not on their own.
   */
  belongsTo(path: string): string | null;
  /** Be told after something happens. Returns how to stop. */
  on<E extends FeatureEvent>(event: E, fn: (payload: FeatureEvents[E]) => void | Promise<void>): () => void;
  /**
   * What the components on contribute to one of its own points (0146), in the
   * order components are listed: each function guarded, so one that throws or
   * rejects is logged and says nothing (undefined). Throws if its manifest
   * does not provide the point (`provides`, 0403).
   */
  contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
  /** Be told when what is contributed to its points may have changed (a component turned on or off). Returns how to stop. */
  onContributions(fn: () => void): () => void;
  /**
   * Change any file of the workspace this host's person may change (0196, step 10: the bibliography a citation is
   * put in), where `write` changes only its own: `change` gets its text (null where there is none) and returns the
   * new text, or the same (or null) to leave it. Through its room where it is open, as an edit from outside it;
   * committed with `message`, credited to `by`. Whether it changed. Only with `uses: ['workspace.edit']`. The path as
   * the host takes it (`.` and `..` worked out; refused where it leaves the workspace). Not `.git`, nor the core's own
   * files (0613 L2): `.kuraa/features.json`, `companions.json`, `format.json`, `workspace.json`, `run.json`, nor a
   * folder's order (`.kuraa-order`); the workspace's bibliography (`.kuraa/references.json`) it may.
   *
   * `files`: a document's own files (0109: its `.files/` folder, a linked notebook's drawings) made these,
   * and those in its folder not among them taken away, in the same commit as its text.
   * @may workspace.edit
   */
  edit(path: string, change: (text: string | null) => string | null, o: { message: string; by?: Person | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean>;
  /**
   * The name of the file that is a folder's own text (0147), among `names`
   * (what is directly in it), as the features in use say; null for none.
   */
  folderText(folder: string, names: readonly string[]): string | null;
}

/**
 * A host part's context in `kuraa.host` 5 (0434 §2, §5): the same shape as 6's, but its credentials (`credential`,
 * `onCredentialsChange`) and downloads (`download`) given whatever its manifest names, and its person part made, where 6
 * gives each only to a feature naming `kuraa.host.credentials`, `.downloads` or `.person`. What a feature whose manifest
 * names `kuraa.host` 5 is given, through its translation (translate/kuraa-host-5.ts).
 * @since kuraa.host 5.0
 */
export type WorkspaceContext5<Settings = FeatureSettings> = WorkspaceContext<Settings>;

/** A service's name (0196 §5): lowercase words, each joined by a dot or a dash (`references`, `library.cite`). */
export const SERVICE_NAME = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;

/** What a typed route's handler is given (0417 §8): its params, query and body, checked; who asked; and a signal. */
export interface RouteCall<D extends RouteDef = RouteDef> extends RouteArgs<D> {
  /** Who asked, as the page says; null where it says nothing. */
  person: Person | null;
  /** Aborted when the page stops asking: it went away, or aborted its own. */
  signal: AbortSignal;
}

/** A typed route as a part serves it: its definition, shared with the page, and its handler. */
export interface HostRoute<D extends RouteDef = RouteDef> {
  readonly def: D;
  handle(call: RouteCall<D>): unknown;
}

/**
 * A part's route (0417 §8): its definition (`defineRoute`, shared with the page), and what it does. What it gives back
 * is checked against the definition's reply and sent; throw `routeError(code, message)` to fail.
 */
export function route<D extends RouteDef>(def: D, handle: (call: RouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>): HostRoute<D> {
  return { def, handle };
}

/** A part's route, whatever its definition. */
export type PartRoute = HostRoute<any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * A part's typed route asked as the host would ask it, without a server (0417 §12: a component's own tests): its
 * query and body checked by its definition, as they would arrive (through JSON, a query's values as text), its reply
 * checked and as the page would have it (bytes as the handler gave them). Fails as the route would, with a RouteError.
 */
export async function callRoute<D extends RouteDef>(
  routes: readonly PartRoute[] | undefined,
  def: D,
  input: Partial<RouteInput<D>> & { person?: Person | null } = {},
): Promise<RouteReply<D> extends Response ? BytesReply : RouteReply<D>> {
  const r = (routes ?? []).find((x) => x.def.method === def.method && x.def.path === def.path);
  if (!r) throw new RouteError('not-found', `No ${def.method} ${def.path} among these routes`);
  const i = input as { params?: Record<string, string>; query?: unknown; body?: unknown; person?: Person | null; signal?: AbortSignal };
  const query = def.query ? await checked(def.query, queryObject(new URLSearchParams(queryString(i.query))), 'query') : undefined;
  const sent = def.body && !isBytes(def.body) ? (JSON.parse(JSON.stringify(i.body ?? null)) as unknown) : i.body;
  const body = def.body && !isBytes(def.body) ? await checked(def.body, sent, 'body') : sent;
  const answer = await r.handle({ params: (i.params ?? {}) as never, query: query as never, body: body as never, person: i.person ?? null, signal: i.signal ?? new AbortController().signal });
  if (isBytes(def.reply)) return answer as never;
  const reply = def.reply ? await checked(def.reply, answer, 'reply') : null;
  return JSON.parse(JSON.stringify(reply ?? null)) as never;
}

/**
 * A folder compiled into one document to render (COMPILE_FOLDER,
 * 0126): its text, pandoc's Markdown; the workspace's folders where what it
 * refers to is found (its documents' images, say); and workspace files to put
 * beside it by a name its text gives them (a Word template, a cover: 0106).
 */
export interface CompiledFolder {
  text: string;
  folders: string[];
  files: { name: string; path: string }[];
  /**
   * Where each document begins in the book, by its path: the identifier of its
   * heading (0182), for links to it to go there. A document without one (no
   * heading of its own) is not linked to.
   */
  anchors?: { [path: string]: string };
}

/** What a render is of, for links in it to be resolved (0182). */
export interface RenderOf {
  /** The text rendered: a document's, or a book joined from several. */
  text: string;
  /** The document rendered, or null for a book. */
  path: string | null;
  /** Where each document begins in a book (CompiledFolder.anchors); none for a document. */
  anchors: { [path: string]: string };
}

/** Links resolved for a render (run-kit's RenderLinks): by address, where each goes (null: its words alone), and the text an autolink reads as. */
export type ResolvedLinks = { [href: string]: { to: string | null; text: string | null } };

/**
 * What a feature's person part is given (0298, step 1): the base, what the person's formats read, and its points' contributions.
 * @since kuraa.host.person 1.0
 */
export interface PersonContext extends BaseContext {
  /**
   * The shown type a file of that name is (`ShownType`: what a format reads of it, as a PDF's `glyphs`); undefined where none here is.
   * @since kuraa.host.person 1.0
   */
  shownType(name: string): ShownType | undefined;
  /**
   * Its settings for the person (0205, part 4: what its page part has from `ctx.you`), as their settings keep them, on
   * every computer of theirs where the hub keeps their settings; none where it keeps none.
   * @since kuraa.host.person 1.0
   */
  settings(): FeatureSettings;
  /**
   * Told when its settings for the person change, here or on another computer of theirs. Returns how to stop.
   * @since kuraa.host.person 1.0
   */
  onSettings(fn: (settings: FeatureSettings) => void | Promise<void>): () => void;
  /**
   * What the features in use for the person contribute to one of its own points (0427 §2: a broker's providers), in
   * the order components are listed: each feature's own (`HostFeature.contributes`) and its person part's
   * (`PersonPart.contributes`), never a workspace part's; each function guarded, as a workspace part's are. A feature is
   * in use for the person where it is loaded here and so are the features it requires (0403 step 3b: a provider is off
   * while its broker is). Throws if its manifest does not provide the point (`provides`).
   * @since kuraa.host.person 1.0
   */
  contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
  /**
   * Be told when what is contributed to its points may have changed: once every person part has started (one made
   * before another has none of that one's yet). Returns how to stop.
   * @since kuraa.host.person 1.0
   */
  onContributions(fn: () => void): () => void;
}

/**
 * A feature's person part, as made (0298, step 1).
 * @since kuraa.host.person 1.0
 */
export interface PersonPart {
  /**
   * Its routes, served at `/api/features/<id>/<route>` on every host that manages its person. A workspace part's route
   * that could be the same path, on the same method, is refused.
   * @since kuraa.host.person 1.0
   */
  routes?: PartRoute[];
  /**
   * Services it provides for the person (0427 §2: a broker's one service), each by a name under its feature's id
   * (`references.libraries`) that its manifest provides (0403): what any part of a feature whose manifest names it has
   * from `ctx.service(name)`, its own feature's workspace part among them, while the part runs. A name not under its id
   * is logged and left out. Given as offers (0468), `[offer(REFERENCE_LIBRARIES, libraries)]`; a map of names, as
   * before 0468, is taken until host-kit's next planned major (0434 §2).
   * @since kuraa.host.person 1.0
   */
  services?: readonly Offer[] | { [name: string]: object };
  /**
   * What it brings to points, made for the person (0427 §2: a provider's contribution to its broker's point), sharing
   * what the part holds (its credential, its cache): read by the features providing those points (`ctx.contributions`),
   * from their person parts and their workspace parts alike. Its manifest names each point it contributes to (`uses`
   * or `requires`, 0403), or it is not asked.
   * @since kuraa.host.person 1.0
   */
  contributes?: Contribution[];
  close?(): void | Promise<void>;
}

/** A feature's part for one workspace, as made (0417 §4): its routes, services, contributions, and how it closes. */
export interface WorkspacePart {
  routes?: PartRoute[];
  /**
   * Services it provides to other features' parts for this workspace, each by a name under its feature's id
   * (`library.cite`) that its manifest provides (0403): what a feature whose manifest names it has from
   * `ctx.service(POINT)`, while both are on. Given as offers (0468), `[offer(POINT, service)]`; a map of names, as before
   * 0468, is taken until host-kit's next planned major (0434 §2).
   */
  services?: readonly Offer[] | { [name: string]: object };
  /**
   * What it brings to points, made for this workspace (0417 §5): the core's own (`contribute(COMPILE_FOLDER, …)`,
   * `NEW_DOCUMENT`, `SEND_BACK`, `DRAFT_TEXT`, `RENDER_LINKS`, `OUTSIDE_LINKS`), sharing what the part keeps. Its
   * manifest names each point it contributes to (`uses`, 0403), or it is not asked.
   */
  contributes?: Contribution[];
  close?(): void | Promise<void>;
}

/**
 * The core's own points (0417 §5, 0418 §2): what the core asks of the features in use, each a point a feature
 * contributes to as to any other, its manifest naming it (`"uses": { "kuraa.compile-folder": "1.0" }`). A workspace
 * part's contributions are made for its workspace (`WorkspacePart.contributes`); `FOLDER_TEXT` and `COMMIT_LINE`, which
 * read nothing of one, are the feature's own (`HostFeature.contributes`). Where the core takes one answer (compiling a
 * folder, sending back, a draft's text, links in a render, a folder's text), the point is a slot (0417 §7): it asks the
 * feature chosen for it in Settings › Workspace, kept in the workspace (`.kuraa/features.json`'s `$slots`, the same for
 * everyone in it), or, none chosen or the chosen not in use, the first in use in the order components are listed (Kuraa's
 * own first). Where it asks all, each in turn.
 */

/**
 * A folder ('' the top level) joined into one document, to render it in a format (`html`, `docx`, `pdf`, `epub`), as
 * `request` asks (what that holds is the feature's to say: 0126). The core renders a folder (a path ending in `/`) by
 * asking the one that fills the slot (`compileFolder`), and keeps its outputs as for a document. A string says why
 * there is nothing to render.
 */
export interface CompileFolder {
  compile(folder: string, request: Json, format: string): Promise<CompiledFolder | string>;
}
/** `kuraa.compile-folder` 1.x, a contribution point: a folder compiled (0126), by the one that fills the slot (`compileFolder`). */
export const COMPILE_FOLDER = contributionPoint<CompileFolder>('kuraa.compile-folder', 1);

/**
 * Header fields for a document as it is made here (0182: its `kuraa-document-id`), by its path and its text as it is to
 * be written: asked of every feature in use, in turn, for each new document made with a header (New file, an import,
 * a split, a note copied in), and set in it, so they are in its first version, in the commit that adds it, and no one
 * else's change. A file made without a header (a plain README) is not asked about. The first feature to give a field
 * has it. Null for none. Asked while the host makes the file: quick, at once (not a promise), and never throwing (one
 * that throws is logged and taken as giving none).
 */
export interface NewDocument {
  fields(path: string, text: string): { [field: string]: Json } | null;
}
/** `kuraa.new-document` 1.x, a contribution point: fields for a new document's header, the first feature to give one having it. */
export const NEW_DOCUMENT = contributionPoint<NewDocument>('kuraa.new-document', 1);

/**
 * A person's own file beside a document imported from another workspace (0415, step 3: their comments on the copy), as
 * it goes back to the document there: the text for their own file beside it there (null: none), or undefined to leave
 * that as it is. Asked of the feature whose companion it is (the slot's, `sendBack`, where more than one has it), in
 * the workspace the document is in; quick, and never throwing.
 */
export interface SendBackTo {
  send(o: SendBack): string | null | undefined;
}
/** `kuraa.send-back` 1.x, a contribution point: what goes back to a document from its companion elsewhere (the slot, `sendBack`). */
export const SEND_BACK = contributionPoint<SendBackTo>('kuraa.send-back', 1);

/**
 * Files moved into the workspace from another of the person's (0393, 0798): told to each feature in use here once they
 * are committed here, with the paths they arrived at and the workspace they came from (its key, the same on all its
 * devices, and its name), so that what of its own they need can follow them (coding: the codes their codings name).
 * Returns a sentence for the move's note (what it did), or null. One that throws or rejects is logged, and the move
 * stands.
 */
export interface MovedIn {
  arrived(o: { paths: string[]; from: { workspace: string; name: string } }): Promise<string | null> | string | null;
}
/** `kuraa.moved-in` 1.x, a contribution point: files moved into the workspace from another of the person's (0798). */
export const MOVED_IN = contributionPoint<MovedIn>('kuraa.moved-in', 1);

/**
 * What a new document begins with before anything is typed in it (0211: its folder's template): a draft (0097, New
 * document, ＋), by its path, the file not made yet. Asked of the one that fills the slot (`draftText`) as its room
 * opens; null for none. The host begins the draft with that text, the fields features give a new document
 * (`NEW_DOCUMENT`) set in its header; it is still written only once something is typed in it. Never throwing (one that
 * throws or rejects is logged and taken as giving none).
 */
export interface DraftText {
  text(path: string): Promise<string | null> | string | null;
}
/** `kuraa.draft-text` 1.x, a contribution point: the text a new draft begins with. */
export const DRAFT_TEXT = contributionPoint<DraftText>('kuraa.draft-text', 1);

/**
 * Links of its own in what is about to be rendered (0182: `doc:` links), resolved: each by its address as written, to
 * a section of the book (`#` and its anchor) or to its words alone, and the text an autolink reads as. Asked of the
 * one that fills the slot (`renderLinks`).
 */
export interface RenderLinks {
  resolve(of: RenderOf): Promise<ResolvedLinks> | ResolvedLinks;
}
/** `kuraa.render-links` 1.x, a contribution point: links of its own in what is rendered, resolved (0182; the slot, `renderLinks`). */
export const RENDER_LINKS = contributionPoint<RenderLinks>('kuraa.render-links', 1);

/**
 * `kuraa.outside-links` 1.x, a contribution point: its documents linked to something outside the workspace (0191: a note in a reference library), for the banner above
 * a linked document (`OutsideLinks`). Asked of every feature in use.
 */
export const OUTSIDE_LINKS = contributionPoint<OutsideLinks>('kuraa.outside-links', 1);

/**
 * Which file in a folder is the folder's own text (0147: a document with documents in it, as `chapter/index.md`), by
 * its name among `names` (what is directly in the folder); null for none. The core asks the one that fills the slot
 * (`folderText`, the same choice as the page's `shell.folder-text`), and gives it to every view and every host half (`folderText`), so a folder with text is
 * the same thing in the file tree, the corkboard and Compile.
 */
export interface FolderText {
  of(folder: string, names: readonly string[]): string | null;
}
/** `kuraa.folder-text` 1.x, a contribution point and provider contract, passed on by `kuraa.host` (`folderText()`): which file in a folder is its text (0147; the slot, `folderText`). */
export const FOLDER_TEXT = contributionPoint<FolderText>('kuraa.folder-text', 1);

/**
 * A line for an automatic commit that changed one of its files (its companions, or a file by one of its `names`): "2
 * marks added"; null to say nothing (the core says what changed). Asked of the feature whose file it is; quick, and
 * never throwing.
 */
export interface CommitLine {
  line(change: { path: string; before: string | null; after: string | null }): string | null;
}
/** `kuraa.commit-line` 1.x, a contribution point: a line for an automatic commit that changed one of its files. */
export const COMMIT_LINE = contributionPoint<CommitLine>('kuraa.commit-line', 1);

/**
 * A kind of personal backup (0422, 0418's worked example): a place the core copies a workspace's history to and brings
 * it back from, for one person, at a git address. The core does the copying (each save pushed, fetched and merged every
 * few minutes and on Sync, never forced) and judges what comes back as that person's own work (0115); the kind says
 * what people call it, how to get an address, and what it signs in there with. Contributed from the feature's
 * definition (`HostFeature.contributes`): data, nothing run. Its backups are the person's settings, by workspace, kept
 * as `<feature>.<id>`; the kind is offered where its feature is on for them (a person's feature, `"scope": "person"`).
 */
export interface BackupKind {
  /** Its id among its feature's kinds (`git`): lowercase words joined by dashes. */
  id: string;
  /** What people call it: 'Personal backup'. */
  label: string;
  /** A sentence on what it does. */
  description?: string;
  /** An example address, for the field it is added by. */
  placeholder?: string;
  /** How to get an address, and what anyone who can reach it can do. */
  help?: string;
  /**
   * What it signs in to an address's site with, one for each site (`perSite`): a token for an https address. Kept by
   * the core for the person (`online/<site>`, shared with their other computers where it `travels`) and given to each
   * fetch and push there; over SSH, the person's own key, on a computer of theirs.
   */
  credential?: CredentialDeclaration;
  /**
   * Make a repository for a workspace on a site, with the token kept for that site (0466): where the person ticks it
   * as they make a workspace, the core asks for one and keeps it as that workspace's backup. Absent: an address is
   * always given.
   * @since kuraa.backup-kinds 1.1
   */
  make?: BackupMaker;
}

/**
 * What makes a repository for a backup on a site (0466): a private, empty one, named after the workspace, in the account
 * the site's token reaches.
 * @since kuraa.backup-kinds 1.1
 */
export interface BackupMaker {
  /** The sites it makes them on, as tokens are kept by (`github.com`): offered where a token for one is kept. */
  sites: string[];
  /** The hosts it reaches to make one (`api.github.com`): its `fetch` reaches them alone, over https. */
  hosts: string[];
  /** What is made, as the box offering it says (`'Back up to GitHub'`). */
  label: string;
  /**
   * Make one: its https address, to push to, and the id the site gave it (`id`, @since kuraa.backup-kinds 1.2): one
   * that stays the same while the repository is renamed or moved, kept with the backup so that `delete` may later find
   * that one and no other. A name taken is not an error: another is chosen (`notes-2`). Throws, in words for people,
   * where it could not be made (the token may not make repositories).
   */
  make(request: BackupMakeRequest, ctx: BackupMakeContext): Promise<{ url: string; id?: string }>;
  /**
   * Delete a repository it made (0544), found by the id `make` gave: only that one, and only where the site still says
   * it is the token's own, private, and shared with no one (no other person given access, no fork), else it throws,
   * saying why, and deletes nothing (one the site no longer shows the token too: gone already, or out of its
   * reach). Asked only where the person ticks it as they remove the backup; the core removes the backup once it is gone. Throws, in words for people, where it could not
   * be deleted (the token may not delete repositories).
   * @since kuraa.backup-kinds 1.2
   */
  delete?(request: BackupDeleteRequest, ctx: BackupMakeContext): Promise<void>;
}

/** @since kuraa.backup-kinds 1.2 */
export interface BackupDeleteRequest {
  /** The id `make` gave the repository. */
  id: string;
  /** The backup's address, as kept: what people were shown. */
  url: string;
  /** The site it was made on, one of `sites`. */
  site: string;
  /** The token kept for that site, and the user name kept with it. */
  token: string;
  user: string;
}

/** @since kuraa.backup-kinds 1.1 */
export interface BackupMakeRequest {
  /** The workspace's name, as people gave it ('My novel'): what the repository is named after. */
  name: string;
  /** The site it is made on, one of `sites`. */
  site: string;
  /** The token kept for that site, and the user name kept with it. */
  token: string;
  user: string;
}

/** @since kuraa.backup-kinds 1.1 */
export interface BackupMakeContext {
  /**
   * The network, to the maker's `hosts` alone.
   * @may network
   */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
  log(message: string): void;
}
/** `kuraa.backup-kinds` 1.x, a contribution point and provider contract, passed on by `kuraa.backups` (`now().kinds`): a kind of personal backup (0422), contributed from its feature's definition. */
export const BACKUPS = contributionPoint<BackupKind>('kuraa.backup-kinds', 1);

/** A feature's documents linked to something outside the workspace (`OUTSIDE_LINKS`, 0191). */
export interface OutsideLinks {
  statuses(): Promise<OutsideLinkView[]>;
  sync(): Promise<void>;
  unlink(path: string, by: Person | null): Promise<boolean>;
  /**
   * A link kept in step by another computer (`elsewhere`), kept in step by this one instead: whether it was one of its
   * own (false: not). Rejects, with words to show, where it cannot be (another person's link; the document and what
   * it is linked to differ, so nothing tells which side changed). Without it, its links are not taken over from the
   * banner.
   */
  takeOver?(path: string, by: Person | null): Promise<boolean>;
}

/** A person's own file beside an import, to go back to the document it was imported from (0415, step 3). */
export interface SendBack {
  /** Whose file it is (their identity ID). */
  person: string;
  mine: string | null;
  there: string | null;
  from: string;
  document: string;
}

/** A link, and how it stands, as the banner above its document shows it (0191). */
export interface OutsideLinkView {
  path: string;
  /** The header field naming what it is linked to. */
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /**
   * What it is linked to, in the feature's own words (0329): the banner's few (`Linked to Zotero`, `Linked to your
   * reMarkable`), and in full on hovering (`A note in Zotero (My Library)`). How it is kept in step (both ways, or
   * read only here) the core says after it.
   */
  label: string;
  about: string;
  /** Its name, shown beside the banner's words where it has no page of the feature's (`shownAt`): a notebook's, where known. */
  name: string | null;
  /** Kept in step both ways (a note), or from there only (a notebook: read only here). */
  both: boolean;
  /** Who linked it, and whether it is the person this host serves. */
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  /**
   * in-step: the same both sides; not-sent: the document holds what the source cannot (why), or may not write;
   * conflict: both changed the same part, to be resolved in the document; elsewhere: kept in step by another computer
   * (the linker's, or another of theirs); gone: not in the source as it is reached here; problem: the last try failed
   * (why); waiting: not yet tried; pinned: a copy as the source was at a time (`at`), never kept in step on its own,
   * and nothing to unlink (0415: a document imported from another workspace; feature 4.19 on).
   */
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
  why?: string[];
  at?: string;
  /**
   * Where it is, as a page of the feature's own (the Library's item a note is on), for the banner's link to it: the
   * page's id, what it is shown with, and the link's words; none where it has no such page.
   */
  shownAt?: { page: string; arg: Json; label: string };
}

/**
 * `kuraa.linked-documents` 1.x, a service point: the core's `linked-documents` service (0191, 0196 step 10): the workspace's Markdown documents whose header names a
 * link of one of `fields` (each by its name now or before 0207, `kuraa-` before it or not): each one's path, the field,
 * what it names, and its header's fields; each header read again only when its file changes.
 */
export const LINKED_DOCUMENTS_SERVICE = servicePoint<LinkedDocumentsService>('kuraa.linked-documents', 1);
/** The core's `linked-documents` service (LINKED_DOCUMENTS_SERVICE). */
export interface LinkedDocumentsService {
  find(fields: string[]): Promise<{ path: string; field: string; value: string; fields: Record<string, unknown> }[]>;
}

/**
 * `kuraa.workspace-index` 1.x, a service point: the core's `workspace-index` service (0196 §7, step 14): the shared index of the workspace, each document's title,
 * id, header fields, headings and links (out, each resolved to a workspace path or a document's id; and in), kept as
 * its text changes (its file's, or its room's where it is open), so that no component parses every document for
 * itself. Every document of a type with a title that this device holds, parsed by its own type.
 */
export const WORKSPACE_INDEX_SERVICE = servicePoint<WorkspaceIndexService>('kuraa.workspace-index', 1);

/** A document as the workspace's index has it (WorkspaceIndexService). */
export interface IndexedDocument {
  path: string;
  /** Its title, as its type reads it; null where it has none. */
  title: string | null;
  /** The id it carries (`kuraa-document-id`, 0182), a link to it naming it by that; null where it carries none. */
  id: string | null;
  /** Its header's fields, as its type reads them. */
  fields: { [field: string]: Json };
  /** Its headings, in order: each one's level (1 the largest) and words. */
  headings: { level: number; text: string }[];
  /** What it links to, each once: the address as written, and where it goes, a document by its id or a workspace path (null where neither: the web). */
  links: { href: string; id: string | null; path: string | null }[];
}

/** The core's `workspace-index` service (WORKSPACE_INDEX_SERVICE). */
export interface WorkspaceIndexService {
  /** Every document indexed, as it is now. */
  documents(): Promise<IndexedDocument[]>;
  /** One document as it is now; null where it is not one indexed. */
  document(path: string): Promise<IndexedDocument | null>;
  /** The documents that link to one: by its path, or by the id it carries. */
  linksTo(path: string): Promise<IndexedDocument[]>;
}

/**
 * `kuraa.rendered` 1.x, a service point: the core's `rendered` service (0427 §5): what the core renders, as a feature sends it on (to a
 * tablet: the Devices feature), and the workspace as such a file says where it came from. A workspace part's alone: a
 * person part has none (null).
 */
export const RENDERED_SERVICE = servicePoint<RenderedService>('kuraa.rendered', 1);

/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). */
export interface PdfOrigin {
  /** The workspace, by its first commit: the same in every copy of it, shared or not. */
  workspace: string;
  /** What it is called, for people reading the PDF's properties. */
  name: string;
  /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
  path: string;
  /** The commit it was rendered at (null: none yet). */
  commit: string | null;
  /** When it was asked for (ISO 8601), as when it is sent. */
  sent: string;
}

/** A document's latest render as a PDF, as `RenderedService.pdf` gives it. */
export interface RenderedPdf {
  /** The PDF, as it was rendered. */
  pdf: Uint8Array;
  /** The document's title (its header's, else its file's name; a folder compiled, by its name), to name it elsewhere. */
  title: string;
  /** The workspace's name, for a folder of its own elsewhere. */
  workspace: string;
  /** Where it came from, to be written into it where it goes. */
  origin: PdfOrigin;
}

/** The core's `rendered` service (RENDERED_SERVICE). */
export interface RenderedService {
  /**
   * The PDF a document is sent as (0242): its latest render as a PDF (a folder compiled: its path ending in `/`, the
   * top level `/`), as it was rendered, with its title, the workspace's name and its origin (`sent` now). Rejects, in
   * words, where there is none (not rendered as a PDF yet).
   */
  pdf(path: string): Promise<RenderedPdf>;
  /** This workspace as a PDF's origin names it (its first commit); null before anything is committed. */
  workspace(): Promise<string | null>;
}

/**
 * `kuraa.document-types` 1.x, a service point: the core's service of document types on the host (0426 H6; `kuraa.document-types` 1.0 since 0434 §5, apart from the
 * page's `kuraa.formats`): a document type by its id, as this host has it among its formats (the same copy the core
 * reads and writes documents with), for a part that reads or writes text in that type without importing the format
 * (references-zotero's notes, as Pandoc Markdown). Given to every part, a person part's too.
 */
export const DOCUMENT_TYPES_SERVICE = servicePoint<DocumentTypesService>('kuraa.document-types', 1);

/** The core's service of document types on the host (DOCUMENT_TYPES_SERVICE). */
export interface DocumentTypesService {
  /** The document type by its id (`pandoc-markdown`): its `schema`, `parse` and `serialize`; null where this host has none such. */
  type(id: string): DocumentType | null;
}

/**
 * `kuraa.workspaces` 1.x, a service point: the person's workspaces on this device (0629), the hub's, for a part that
 * works across them (the system's search). A person part's alone: a workspace part has none (null), and neither has a
 * host that is not its person's own (a server's, a server device's). Reading and writing go through the same checks as the
 * workspace's own host: its paths resolved within it, never through a link, what this device's person may change.
 */
export const WORKSPACES_SERVICE = servicePoint<WorkspacesService>('kuraa.workspaces', 1);

/** A workspace on this device, as `kuraa.workspaces` lists it. */
export interface WorkspaceHere {
  /** Its id on this device's list: what the device's services open it by (`kuraa://open?workspace=…`). */
  id: string;
  /** What it is called here. */
  name: string;
  /**
   * Its keys, the same on all its devices (0415): its own ID where it has one, then `root-` and the start of its first
   * commit. None while it is not open here, or has nothing committed yet.
   */
  keys: string[];
  /** Whether it is open here now: only an open one's files are read or written. */
  open: boolean;
}

/** A document as `kuraa.workspaces` lists it: as the workspace's index has it, and what it was read as. */
export interface WorkspaceDocument extends IndexedDocument {
  /** What it was last read as (its file's size and time, or its room's text): another once it has changed. */
  stamp: string;
}

/**
 * What happened to the person's workspaces on this device (`WorkspacesService.on`): one opened, closed (the app
 * closing, or it is opened again), renamed, or taken off the list; or the person left the device (`left`: signed out,
 * or another signed in), so that what a part gave the device's own services of theirs is taken out.
 */
export type WorkspacesChange =
  | { kind: 'opened' | 'closed' | 'removed'; workspace: string }
  | { kind: 'renamed'; workspace: string; name: string }
  | { kind: 'left' };

/** The core's `workspaces` service (WORKSPACES_SERVICE). */
export interface WorkspacesService {
  /** Every workspace on this device's list, open or not, in the list's order. */
  list(): Promise<WorkspaceHere[]>;
  /**
   * Told of each change, until the part closes; a `left` is waited for (a while at most) before the person's things on
   * the device are let go of. Returns how to stop.
   */
  on(fn: (change: WorkspacesChange) => void | Promise<void>): () => void;
  /**
   * The documents of an open workspace, as its index has them now (`kuraa.workspace-index`), each with its stamp.
   * Rejects, in words, for one not open here.
   * @may workspaces.read
   */
  documents(workspace: string): Promise<WorkspaceDocument[]>;
  /**
   * A file's text in an open workspace, as its own host's parts read it (`WorkspaceContext.read`): null for what is not
   * a file of text there. `live`: a document's as its room has it now, where it is open. Rejects for a workspace not
   * open here.
   * @may workspaces.read
   */
  read(workspace: string, path: string, o?: ReadOptions & { live?: boolean }): Promise<string | null>;
  /**
   * A document's words in an open workspace, as its type reads them (its text without its markup, a paragraph a line),
   * as its room has it now where it is open; '' for one too large to read; null for what is not a document there.
   * Rejects for a workspace not open here.
   * @may workspaces.read
   */
  words(workspace: string, path: string): Promise<string | null>;
  /**
   * A file of an open workspace changed as its own host's parts change one (`WorkspaceContext.edit`): what this
   * device's person may change there, never the repository's nor the core's own files; committed there with `message`,
   * credited to `by`. Whether it changed.
   * @may workspaces.edit
   */
  edit(workspace: string, path: string, change: (text: string | null) => string | null, o: { message: string; by?: Person | null }): Promise<boolean>;
}

/** The workspace's own bibliography (0195: `.kuraa/references.json`), where citing from a library puts entries (as the page's contract has it). */
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/kernel';

/**
 * A feature's host part (0417 §4), its type checked: it stamps nothing (0403), the manifest says its version. Where it
 * declares a `settings` schema, its parts' settings are typed from it.
 */
export function defineHost<Settings = FeatureSettings>(feature: HostFeature<Settings>): HostFeature {
  return feature as unknown as HostFeature;
}
