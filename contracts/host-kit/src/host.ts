// `kuraa.host` (0417 §4, 6.x; host-kit's since 0434): a feature's host part (`defineHost`), the context each of its
// parts is given (`BaseContext`, a workspace's `WorkspaceContext`), what it keeps in a document's room, the workspace's
// history, files kept on the device, a shelf of each device's data, other workspaces' styles, and its typed routes. Its
// person part (`kuraa.host.person`), credentials and downloads are points of their own, each in a file of its own, as
// are the core's points on the host and its services (0792 R7: a file per point).
import type { Node } from 'prosemirror-model';
import type { DocumentType, ParsedDocument, ShownText, SourceMap } from '@kuraa-writer/kernel';
import type { Acknowledgment } from '@kuraa-writer/kernel/acknowledgments';
import { RouteError, checked, isBytes, isStream, type Offer, type ServicePoint, queryObject, queryString, type Anchor, type Budget, type BytesReply, type Contributed, type Contribution, type ContributionPoint, type FeatureSettings, type Json, type Notice, type Person, type RouteAnswer, type RouteArgs, type RouteDef, type RouteInput, type RouteReply, type StandardSchemaV1 } from '@kuraa-writer/feature-kit';
import type { FeatureCredential, GivenCredential } from './credentials.js';
import type { Download, GivenDownload } from './downloads.js';
import type { FeatureNotifications } from './notices.js';
import type { PersonContext, PersonOffContext, PersonPart } from './person.js';
import type { ServerContext, ServerPart } from './server.js';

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
   * whole computer, whoever declares it; and removed there. Each id lowercase words, digits and dashes (DOWNLOAD_ID),
   * a component from elsewhere's under its publisher (`acme.model`, 1000 K10).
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
  /**
   * What its part for the person takes back once it is off for them (1000 R7): what it gave the device to keep, which
   * would else outlast it (the documents given to the system's search). Asked once its part has closed as they switch
   * it off, for themselves or on this device; and each time the host starts with it off, as it may have been switched
   * off while the app was closed, or not have finished: so what is taken back already it leaves, and one that throws is
   * logged and asked again then. Never as the host merely stops, nor as the app is updated. Off, it has only what this
   * takes (`PersonOffContext`).
   * @since kuraa.host.person 1.1
   */
  offForPerson?(ctx: PersonOffContext): void | Promise<void>;
  /**
   * Its part for a server (1001 §1): made once in a server's own process as it starts, where whoever runs it has the
   * feature on, and closed as it stops; never in a person's server device, nor on any other host. Its manifest says
   * `"scope": "server"` and requires `kuraa.server`; such a feature has no other part.
   * @since kuraa.server 1.0
   */
  server?(ctx: ServerContext): ServerPart;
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
  /** Its text was cut from `copiedFrom`, which went on without it (`NewFile.split`). @since kuraa.host 6.18 */
  split?: true;
  /**
   * Changed by a move alone: the file moved or renamed with its text as it was, or what the app changed in it as it moved
   * this file or another (its title, the links to what moved). @since kuraa.host 6.15
   */
  moved?: true;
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
  /**
   * The commits on the branch checked out, newest first: from a moment on (ISO 8601), merges left out where `merges` is
   * false; the newest `max` alone (@since kuraa.host 6.7), and never more than the host's bound, 50,000, the oldest
   * dropped (1000 K10). Ask for what is wanted (`since`, `max`): a long history is read whole each time otherwise.
   */
  log(o?: { since?: string; merges?: boolean; max?: number }): Promise<HistoryCommit[]>;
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
 * Whose a device is (DeviceDataShelf.whose, 0978): its person as the workspace's records know them by the device's key,
 * never as anything it published says, and which of the paths asked of that person may change.
 * @since kuraa.host 6.6
 */
export interface DeviceWhose {
  /** The person's identity ID (a policy's). */
  person: string;
  /** Their name, as the workspace knows it. */
  name: string;
  /** Of the paths asked, those this person may change, by the workspace's permissions as every device judges them. */
  mayChange: string[];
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
  /**
   * Whose a device is (a member's key, as `PublishedData.key` or a message's `from` name it): its person, by the
   * workspace's records of the device's key, and of `paths`, those they may change (0978: what a device's data asks of
   * the others counted only where its person may). Null where the device is no one's the workspace knows (a server
   * that is no one's), or nothing is shared.
   * @since kuraa.host 6.6
   */
  whose(device: string, paths?: readonly string[]): Promise<DeviceWhose | null>;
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
      /**
       * The comments it held, where they were asked for, each marked in `markdown` (`commentMarks`); a reply naming the
       * comment its thread begins with (`replyTo`), and that one saying whether the thread is resolved (both
       * `@since kuraa.host 6.9`).
       */
      comments?: { id: string; body: string; author: string | null; date: string | null; replyTo?: string; resolved?: boolean }[];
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
   * that is not in the workspace is refused. Read by whoever reads that one, unless its folder says who (1112).
   * @since kuraa.host 6.3
   */
  copiedFrom?: string;
  /**
   * Its text was cut from `copiedFrom`, which goes on without it (0147: a document split), not copied: said in its
   * commit, so that what is kept on that text can follow it. @since kuraa.host 6.18
   */
  split?: true;
}

/**
 * What every part of a feature is given (0417 §4), whether for a workspace or for its person: who it is, its log, its
 * cache and what it keeps, what the device may spend, the person's notices, its page halves, the services its
 * manifest names, its credentials and the network.
 *
 * Its part's own, until the part has closed (its `close()` has returned, or is no longer waited for; or it could not
 * open): then what would change something or reach beyond the part refuses (throws, or rejects, "closed: no more work is
 * taken", as `serial` does), so that a round still under way as a feature goes off changes nothing; what only reads
 * answers as before; and what it listens to (every `on…`, a core service's listeners among them) is stopped, a
 * listener asked for then never told (1000 K5).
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
  /** Told when the budget changes, until the part closes. Returns how to stop. */
  onBudget(fn: (budget: Budget) => void): () => void;
  /**
   * Told when the device says its memory is short (0401): `low`, or `critical` (the system may end the app soon). Let
   * go of what can be made again (a model, an index kept on the disk, a cache); never what is not yet saved. Until the
   * part closes; returns how to stop. Not told on a device that does not say.
   */
  onMemoryLow(fn: (level: MemoryLevel) => void): () => void;
  /**
   * Tell the person something while Kuraa is not in front (0391): said to the features listening to the hub's notices
   * (`NOTICES`, 0628: the System notifications component shows it as the system's notification, where it is on for the
   * device and the person has not turned the notice's kind off); a click opens its document (`path`, of the workspace
   * a workspace part is for; a person part's opens Kuraa). Said and forgotten: nothing where it is not shown. Its kind
   * is one its component's manifest declares (`"notices": { "kinds": [{ "id", "label" }] }`, 1113 §4; since host 6.11 any
   * id of its feature's own, the person's to turn off): one it does not declare is refused, as an entry "may" leaves out is.
   * @may notify
   */
  notice(notice: Notice): void;
  /**
   * The device's notifications of this feature's (1113 §2): what its person should hear of and may come back to, kept
   * in the device's list until its fact is over or they dismiss it, where `notice` is said once and forgotten.
   * @may notify
   * @since kuraa.host 6.11
   */
  notifications: FeatureNotifications;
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
   * or by its `stop()`; refused (it throws) once the part has closed.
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
   * names, or that the address kept with one of its credentials is on (`user.address`, 0873: `kuraa.host.credentials`
   * 1.2), over https (or http to this computer, `localhost`). Rejects, saying why, without `network` in its manifest's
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
   * What a file's text or bytes are known by, without reading them: another once the file has changed, so a part that
   * keeps what it read of many files reads again only those that did. Null where there is no such file (as `read`'s: not
   * a link, not a folder). Its file's: a document open in a room is as `live` has it.
   * @since kuraa.host 6.12
   */
  stamp(path: string): Promise<string | null>;
  /**
   * When a file was made and last changed on this device's disk (ISO moments), for one the history says nothing of yet:
   * a copy made here (a clone's, a sync's) is as old as its copying. Null where there is no such file (as `read`'s).
   * @since kuraa.host 6.16
   */
  fileTimes(path: string): Promise<{ created: string; modified: string } | null>;
  /**
   * A file shown as it is (0198: a PDF) as text, where its format reads one (0213): its text as places in it are
   * counted (0202: what its view brings into view; a PDF's, its pages' text one after another), and where each of its
   * pages starts in it. Null where no shown type claims the file, its format reads no text, or it cannot be read
   * (too large, too long to read, not a file its format reads). Read on this device the first time it is asked for,
   * which may take a while (one file at a time), and kept there: asked again, it is quick.
   */
  shownText(path: string): Promise<ShownText | null>;
  /**
   * A file's fields wherever it keeps them (0766): a document's in its header (as its open room has it), an Office
   * file's in the file, any other's (a PDF's, a picture's) beside it. `{}` where it has none; null where there is no
   * such file here, or they cannot be read.
   * @since kuraa.host 6.10
   */
  fields(path: string): Promise<{ [field: string]: Json } | null>;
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
   * Several files or folders renamed or moved, each as `rename` does one, in one commit (1149: a step in the history for
   * what was done as one). Those that cannot be are left where they are: resolves with them, and why, in words for people.
   * @may workspace.move
   * @since kuraa.host 6.14
   */
  renameAll(moves: readonly { from: string; to: string }[], o?: { message?: string; by?: Person | null }): Promise<{ from: string; why: string }[]>;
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
   * What the workspace is called.
   * @since kuraa.host 6.8
   */
  workspaceName(): string;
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
  /**
   * Your own file beside a document changed (`change` is given its text as it is now, null where there is none, and
   * gives what it is to be; null: none), whether or not the document is open: where it is, what its room holds of
   * yours is changed, seen by everyone in it at once and written with it; else the file, as `write` does.
   * @since kuraa.host 6.18
   */
  changeOwn(doc: string, change: (text: string | null) => string | null): Promise<void>;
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
 * checked and as the page would have it (bytes as the handler gave them; a stream's chunks each checked as it comes,
 * the first before it answers, as the host waits for it, 0907). Fails as the route would, with a RouteError.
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
  if (isStream(def.reply)) {
    const schema = def.reply.stream;
    if (!answer || typeof (answer as AsyncIterable<unknown>)[Symbol.asyncIterator] !== 'function') throw new RouteError('failed', 'A stream\'s handler gives its chunks as an AsyncIterable');
    const chunks = (answer as AsyncIterable<unknown>)[Symbol.asyncIterator]();
    const sent = async (c: unknown) => JSON.parse(JSON.stringify((await checked(schema, c, 'reply')) ?? null)) as unknown;
    const first = await chunks.next();
    let firstChunk: unknown;
    try {
      firstChunk = first.done ? undefined : await sent(first.value);
    } catch (e) {
      await chunks.return?.().catch(() => undefined);
      throw e;
    }
    return (async function* () {
      try {
        if (first.done) return;
        yield firstChunk;
        for (let n = await chunks.next(); !n.done; n = await chunks.next()) yield await sent(n.value);
      } finally {
        await chunks.return?.().catch(() => undefined);
      }
    })() as never;
  }
  const reply = def.reply ? await checked(def.reply, answer, 'reply') : null;
  return JSON.parse(JSON.stringify(reply ?? null)) as never;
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

/** The workspace's own bibliography (0195: `.kuraa/references.json`), where citing from a library puts entries (as the page's contract has it). */
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/kernel';

/**
 * A feature's host part (0417 §4), its type checked: it stamps nothing (0403), the manifest says its version. Where it
 * declares a `settings` schema, its parts' settings are typed from it.
 */
export function defineHost<Settings = FeatureSettings>(feature: HostFeature<Settings>): HostFeature {
  return feature as unknown as HostFeature;
}
