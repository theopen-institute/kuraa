// Features (docs/decisions/0082-annotations.md): what people do that touches
// documents, the host and the interface at once, kept out of the core. The host
// imports none: whoever starts it passes their host halves (HostOptions.features),
// and this is all the host does with them:
//
// - loads them, checked against the contract (@kuraa-writer/host-kit);
// - registers their file types, on or off, so merging does not depend on it;
// - keeps which are on for the workspace, and each one's settings, in
//   .kuraa/features.json (committed), with the host's own choice (`on`);
// - keeps companions with their documents: .kuraa/companions.json records
//   their suffixes, so every host moves and deletes them with their documents,
//   keeps them in their document's space, folds them in the file list and
//   leaves them out of search, whether or not it has the feature;
// - seeds each room's state from its companions, and writes it back to them
//   when the room's document is written, by the device that leads the room;
// - tells features what happened, after it happened (they cannot refuse it);
// - routes /api/features/<id>/… to them, and lets them write only their own files.
import { lstat, mkdir, readdir, rm, rmdir } from 'node:fs/promises';
import { readIfThere, writeAtomic } from './base/files.js';
import { dirname } from 'node:path';
import { filesFolderOf, isOwnFileName, sourceMapOf, type DocumentType, type ParsedDocument, type SentComment, type ShownText } from '@kuraa-writer/kernel';
import { HookBus, type HookEvent } from './hook-bus.js';
import {
  COMPANIONS_FILE, FEATURE_ID, FEATURES_FILE, OWN_NAME, SERVICE_NAME, companionFolder, documentOf, inUseWith, ownFile, ownerOf, pointKey, requiresLoop,
  type WorkspaceContext, type FeatureEvent, type FeatureEvents, type WorkspacePart, type OutsideLinks, type OutsideLinkView,
  type CompiledFolder, type ConvertedFile, type EditedDocument, type RenderOf, type ResolvedLinks, type FeatureHistory, type FeatureSettings, type FeatureStatus, type HostFeature, type Kept, type Json, type NewFile, type Person, type DeviceDataShelf,
  type Contribution,
} from '@kuraa-writer/host-kit';
import { SLOTS_KEY, SPEND, chosenOf, onForYou, type PersonChoices, offersOf, pointOwner, versionParts, serviceMajorProblem, servicesByName, contributionsAsNewest, givenAs, namedAs, servedHere, isWorkspaceSlot, issuesSaid, slotChoicesOf, type Budget, type FeatureHeaderFields, type FeaturePoints, type FeatureScope, type Method, type PointsServed, type PointVersion, type SlotChoices, type WorkspaceSlot } from '@kuraa-writer/feature-kit';
import { GIT_SITES, COMMIT_LINE, COMPILE_FOLDER, DOCUMENT_COMMENTS, DRAFT_TEXT, FOLDER_TEXT, NEW_DOCUMENT, MOVED_IN, NOTICE_KINDS, OUTSIDE_LINKS, RENDER_LINKS, SEND_BACK, type DraftBegun, type DraftBy, type GitSite, type BroughtExportStyle, type ContributionPoint, type Download, type FilesAt, type GivenCredential, type GivenDownload, type MemoryLevel, type PartRoute } from '@kuraa-writer/host-kit';
import { givenDownload } from './downloads.js';
import { thisDevice } from './device.js';
import type { Anchors, FeatureSeed, FeatureView } from '@kuraa-writer/session/server';
import type { Node } from 'prosemirror-model';
import { creditFor } from './committer.js';
import type { OtherWorkspacesHere } from './given-here.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { CORE_POINTS, manifestSchema, scopeProblem, serves } from './manifest-schema.js';
import { stable } from './featureFiles.js';
import { findRoute, overlapping, type FoundRoute } from './feature-routes.js';
import { closePart, openPart, partLife, type PartLife } from './part-lifetime.js';
import { coreKnows, coreWritten } from './workspaceFormat.js';
import { type NetworkRule } from './network.js';
import { checkFeatures, isCorePoint, knownFeatures, type KnownFeature } from './feature-shape.js';
import { nameMatches } from './feature-paths.js';
import { keptFormatFile, readPlain, utf8OrNull } from './feature-disk.js';
import { contextFor } from './workspace-context.js';
import { SLOT_WORDS, entriesOf, isObject, readRaw, readRecorded, type Entry } from './workspace-choices.js';
import { KURAA_HOST_CREDENTIALS, KURAA_HOST_DOWNLOADS, KURAA_HOST_PERSON, type ComponentPort } from './component-base.js';
import type { Turn } from './base/serial.js';

/** What the host gives this module: as little of itself as it needs. */
export interface FeaturePort {
  log(message: string): void;
  /** What the device may spend now (0389); spending where absent. */
  budget?(): Budget;
  /** Told when it changes, until the host closes. */
  onBudget?(fn: (b: Budget) => void): () => void;
  /** Told when memory is short on the device (0401), until the host closes. */
  onMemoryLow?(fn: (level: MemoryLevel) => void): () => void;
  /** The device's list of notifications (1113), as the host reaches it; none kept where absent. */
  notifications?: import('./host-ports.js').HostNotifications;
  /** One of a feature's downloads as its part has it (Downloads.given): the host's; the process's device's where absent. */
  download?(f: { id: string; downloads?: Download[] }, id: string): GivenDownload;
  /** A feature's person part's routes, where it runs here (0298): a workspace part's that could be the same are refused. */
  personRoutes?(id: string): readonly PartRoute[] | undefined;
  /**
   * A service a feature's person part provides (0427 §5), from the first of `from` (feature ids, in the order components
   * are listed) whose person part runs for this host's person and provides it; undefined where none does.
   */
  personService?(name: string, from: readonly string[]): object | undefined;
  /** What a feature's person part contributes to points (0427 §5), while it runs for this host's person; none where it does not. */
  personContributes?(feature: string): readonly Contribution[];
  /**
   * A file a feature's workspace part keeps for this workspace beside the person's keys (0427 §5: `kept(name, { yours:
   * true })`); null where this host keeps nobody's.
   */
  keptYours?(feature: string, name: string): Kept | null;
  /** The kind of workspace this is, opened as one (0878; a notes workspace, 0601 §2): then this host knows, and writes, the kind's name. Null: none. */
  kind?(): string | null;
  serial<T>(fn: (turn: Turn) => Promise<T>): Promise<T>;
  requireWritable(): Promise<void>;
  /** `.kuraa/format.json` made to require what the features on now write (0208). */
  ensureFormat(turn: Turn): Promise<void>;
  resolvePath(path: string): string;
  /** A workspace file's bytes where it is a plain file no larger than `maxBytes`, never through a link put in its path since it was checked (0792 F6); else null. */
  readPlainPath(path: string, maxBytes?: number): Promise<Buffer | null>;
  writeAtomic(abs: string, text: string): Promise<void>;
  commitPaths(turn: Turn, paths: string[], message: string, coAuthors?: Person[]): Promise<string | null>;
  commitIntoSpace(turn: Turn, id: string, paths: string[], message: string): Promise<string | null>;
  /** A person's own file beside a document in a space, into that space, out of the workspace's own history where it was in it (1000 A17). */
  commitBeside(turn: Turn, space: string, path: string, message: string): Promise<void>;
  spaceOf(path: string): string | null;
  /** The space a new file is made into: its document's for a document's own files, else its folder's (0938, 1b). */
  spaceForNewFile(path: string): Promise<string | null>;
  /** Whether this host's person may change a path (0066); true where no policy says. */
  canWrite(path: string): Promise<boolean>;
  /** The workspace's files this device holds. */
  list(): Promise<string[]>;
  /** A file's type, as this host opens it. */
  typeFor(path: string): DocumentType | undefined;
  /** A document's text as its open room has it now (on the branch checked out), if it has one here (0124). */
  liveText(path: string): Promise<string | undefined>;
  /** The export styles the host's components bring (0471, step 4); none where unsaid. */
  exportStyles?(): BroughtExportStyle[];
  /** The export styles of the person's other workspaces here (0471, step 4): a hub's own, none where unsaid. */
  otherStyles?: OtherWorkspacesHere;
  /** Whether a file is one shown as it is (0198: a PDF): no document type claims it, and a shown type does. */
  isShown(path: string): boolean;
  /** A file shown as it is as text, where its format reads one (0213), read on this device and kept. */
  shownText(path: string): Promise<ShownText | null>;
  /** The fields of a file that is not a document, wherever it keeps them (0766, 1115). */
  fileFields(path: string): Promise<{ [field: string]: Json } | null>;
  /** The workspace's history, read only (0125). */
  history: FeatureHistory;
  /** Documents changed in their rooms here since their last commit, and by whom (0125). */
  edited(): Promise<EditedDocument[]>;
  /** What the workspace is called. */
  workspaceName(): string;
  /** The repository's own folder (.git), where what features keep on this device is kept (0125). */
  gitDir(): Promise<string>;
  /** Tell the clients of rooms: those of `path`, or every one. */
  tell(feature: string, message: Json, path: string | null): void;
  /** Whether a document's room is open here (its companions are then the room's to write). */
  roomOpen(path: string): boolean;
  /** This person's own file for a feature beside an open document, changed in its room; false where it is not open. */
  changeInRoom(path: string, feature: string, change: (text: string | null) => string | null): Promise<boolean>;
  /** This host's person: their identity ID, whose own files it writes; null until there is one. */
  person(): Promise<string | null>;
  /** A file converted into Markdown by a renderer that converts its kind (0116). */
  convert(name: string, bytes: Uint8Array, o?: { comments?: boolean }): Promise<ConvertedFile>;
  /** New files, all or none, committed together (0116). */
  create(files: NewFile[], o: { message: string; by?: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /** A folder's files made these, in one commit (0471, step 4); checked as the feature may before. */
  replaceFolder(folder: string, files: NewFile[], o: { message: string; by: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /** Fields of a document's header set as the core sets them (its room's edits first, the room told); whether anything changed. */
  setHeader(turn: Turn, path: string, fields: Record<string, unknown>): Promise<boolean>;
  /** A file or folder renamed or moved as the file tree does it (file-moves.ts, 0465): its commit. */
  renameFile(from: string, to: string, o: { title?: string; message?: string; by: Person | null }): Promise<string | null>;
  /** Several, in one commit (1149): those refused, and why. */
  renameFiles(moves: readonly { from: string; to: string }[], o: { message?: string; by: Person | null }): Promise<{ from: string; why: string }[]>;
  /** A file or folder deleted as the file tree does it, undoably (file-moves.ts, 0397, 0465): its commit. */
  deleteFile(path: string, o: { message?: string; by: Person | null }): Promise<string | null>;
  /**
   * A workspace file changed as its person may change it (0196, step 10: WorkspaceContext.edit): through its room where
   * it is open, made where it is not there (in the space of who reads its folder), committed and credited; whether it
   * changed. Refused (NotAllowed) where they may not.
   */
  edit(path: string, change: (text: string | null) => string | null, o: { message: string; by: Person | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean>;
  /** One of the core's services (0196 §5) by its name: the service, null where it has none here now, undefined where the core has none of that name. */
  coreService(name: string): object | null | undefined;
  /** A component's shelf of the device's data (0319), holding at most `maxBytes` of each device's. */
  deviceShelf(id: string, maxBytes: number): DeviceDataShelf;
  /** A feature's credential, as the person entered it, where this host keeps their credentials (0417's credentials step); null where not. */
  credential?(feature: string, name: string): Promise<GivenCredential | null>;
  /** Told when one of a feature's credentials changes here. Returns how to stop. */
  onCredentialsChange?(feature: string, fn: () => void): () => void;
}

/** The points that left `kuraa.host` at 6.0 (0434 §5), each given only to a feature whose manifest names it. */
export { KURAA_HOST_CREDENTIALS, KURAA_HOST_DOWNLOADS, KURAA_HOST_PERSON };

/** What a host half declares of them, by its member, and its point. */
const HOST_SPLIT = { person: KURAA_HOST_PERSON, credentials: KURAA_HOST_CREDENTIALS, downloads: KURAA_HOST_DOWNLOADS } as const;
/** Each, as the log says it. */
const HOST_SPLIT_SAID: { readonly [member in keyof typeof HOST_SPLIT]: string } = { person: 'part for you (person)', credentials: 'credentials', downloads: 'downloads' };

/**
 * What this host's person did in a room (0082): by feature, the keys of their
 * map whose values they last set (or took away) here, from their own clients,
 * their own devices' edits, or seeded from their file. Their file is written
 * with these alone: what anyone else put in their map (a device that may change
 * the document passing a sync on, or a session's state when joining) is shown,
 * never signed as theirs.
 */
export type Mine = Map<string, Set<string>>;

/** What a workspace part is told: what happened (FeatureEvents), and its settings (`onSettings`). */
type HostEvents = FeatureEvents & { settings: { settings: FeatureSettings } };

/** A promise, or anything that answers later as one does. */
/** A folder's text's two points (1000 K10): the host's half and the page's, one slot. */
const FOLDER_TEXT_POINTS = ['kuraa.folder-text', 'shell.folder-text'] as const;

const isThenable = (v: unknown): v is PromiseLike<unknown> => !!v && (typeof v === 'object' || typeof v === 'function') && typeof (v as { then?: unknown }).then === 'function';

/** A feature open for the workspace: its part, the bus it listens on, its context, and contributions made from it (contributeOpened). */
interface OpenFeature {
  session: WorkspacePart;
  bus: HookBus;
  ctx: WorkspaceContext | null;
  made: Map<(ctx: never) => unknown, unknown>;
  /**
   * Its life (part-lifetime.ts): its clocks and queues (`every`, `serial`), rounds stopped as it begins to close, queues
   * closed once it has; what it listens to, stopped then; and its context refusing from then on (1000 K5).
   */
  life: PartLife;
  /** Once its part is made (after what it keeps is migrated, 0417 §4), or it failed to open: what a request waits for. */
  ready: Promise<void>;
}

/** A link as the banner is given it (0191): where it is shown (0236), named with the feature whose page that is. */
export type ShownOutsideLink = Omit<OutsideLinkView, 'shownAt'> & { shownAt?: { feature: string; page: string; arg: Json; label: string } };
/** A feature's links, as the host asks them: each one's view as the banner is given it. */
export type FeatureOutsideLinks = Omit<OutsideLinks, 'statuses'> & { statuses(): Promise<ShownOutsideLink[]> };

/** A feature's link view, its page named with the feature; a `shownAt` that is not a page and words left out. */
function shownWith(feature: string, v: OutsideLinkView): ShownOutsideLink {
  const { shownAt, ...rest } = v;
  const ok = !!shownAt && typeof shownAt.page === 'string' && typeof shownAt.label === 'string' && shownAt.label.trim() !== '';
  return ok ? { ...rest, shownAt: { feature, page: shownAt!.page, arg: shownAt!.arg ?? null, label: shownAt!.label } } : rest;
}

export class HostFeatures {
  /** Every feature loaded, by id, on or off. */
  readonly loaded = new Map<string, KnownFeature>();
  /** What .kuraa/features.json says, by id. */
  private entries: Record<string, Entry> = {};
  /** What the workspace chose for its slots (0417 §7): its .kuraa/features.json's `$slots`. */
  private slots: SlotChoices = {};
  /** Each feature's settings as its schema makes them (`HostFeature.settings`), by id: what its parts are given. */
  private readonly parsed = new Map<string, FeatureSettings>();
  /** The settings already said in the log not to match their feature's schema, by id: said once. */
  private readonly saidUnparsed = new Map<string, string>();
  /** The companion suffixes .kuraa/companions.json records. */
  private recorded: string[] = [];
  /** Features open for the workspace, by id: each one's session, and what it listens to (told after things happen). */
  private readonly open = new Map<string, OpenFeature>();
  private closed = false;
  /** Asked how features stand with no workspace open (`scoped`, 0417 §10). */
  private noWorkspace = false;
  /** This host's person (refresh): whose own files are written here. */
  private me: string | null = null;
  /**
   * What this host's person switched for themselves, where it serves one person (1000 R7: `setPersonChoices`), with this
   * workspace's exceptions; null where it serves no one person (a server's own), every person's feature then on.
   */
  private you: PersonChoices | null = null;
  /** The refresh under way, the next waiting for it (0189). */
  private refreshing: Promise<void> = Promise.resolve();
  /** Features being closed, by id, until they have (0189). */
  private readonly closing = new Map<string, Promise<void>>();
  /** Told when the features on change, so contributions to their points may have (0146): by feature. */
  private readonly contributionListeners = new Map<string, Set<() => void>>();

  /** Each feature's points, from the manifest of the component that brings it (0403); none where it has none. */
  private readonly points = new Map<string, FeaturePoints>();
  /** What each feature's manifest says of documents' header fields (0182), where it says anything. */
  private readonly headers = new Map<string, FeatureHeaderFields>();
  /** The hosts each feature's manifest says it reaches (0417 §9: `hosts`), besides its credentials'. */
  private readonly manifestHosts = new Map<string, string[]>();
  /** The formats' own points (0906), by the format's component, as their manifests provide them: gathered for them (`toFormat`). */
  private readonly formatPoints = new Map<string, { [point: string]: string }>();

  constructor(
    private readonly port: FeaturePort,
    features: HostFeature[] = [],
    manifests: readonly unknown[] = [],
    /**
     * What it serves of the core's points (0434 §2, §4): the kits' newest versions, the older majors they still serve,
     * and the translations that serve them. A test gives a point of its own (`test.example`).
     */
    readonly served: PointsServed = CORE_POINTS,
  ) {
    // Each host part checked as it is given, then named by its manifest (a page half alone is its manifest's, checked).
    checkFeatures(features);
    const known = knownFeatures(features, manifests);
    // Each host half as its scope allows (0417 §10): refused, saying why, as checkFeatures refuses one.
    const scopes = new Map(known.map((f) => [f.id, f.scope]));
    for (const f of features) {
      const problem = scopeProblem(f, scopes.get(f.id)!);
      if (problem) throw new Error(`the feature "${f.id}"${problem}`);
    }
    // A server's (1001) runs in a server's own process alone (core/server's ServerParts): a host loads none, so none
    // is listed to a page, as the app's own host is given every one of Kuraa's own (the reports inbox, the wake relay).
    for (const f of known) if (f.scope !== 'server') this.loaded.set(f.id, f);
    for (const m of manifests) {
      const parsed = manifestSchema.safeParse(m);
      if (!parsed.success) throw new Error(`A manifest given the host is not one: ${parsed.error.issues[0]?.message ?? 'unreadable'}.`);
      const v = parsed.data;
      if (v.brings?.formats?.length && Object.keys(v.provides ?? {}).length) this.formatPoints.set(v.id, { ...v.provides });
      for (const id of v.brings?.features ?? []) {
        this.points.set(id, { requires: { ...v.requires }, uses: { ...v.uses }, provides: { ...v.provides }, may: [...(v.may ?? [])] });
        if (v.header) this.headers.set(id, { own: [...(v.header.own ?? [])], kept: [...(v.header.kept ?? [])] });
        if (v.hosts) this.manifestHosts.set(id, [...v.hosts]);
      }
    }
    // What left kuraa.host at 6.0 for points of its own (0434 §5), given only to a feature whose manifest names each (or
    // names kuraa.host 5, which gave them): declared without, it is left out, said in the log, as though not declared.
    for (const f of [...this.loaded.values()]) {
      const unnamed = Object.entries(HOST_SPLIT).filter(([member, point]) => f[member as keyof typeof HOST_SPLIT] !== undefined && !this.gives(f.id, point));
      if (!unnamed.length) continue;
      for (const [member, point] of unnamed) port.log(`${f.id}: its ${HOST_SPLIT_SAID[member as keyof typeof HOST_SPLIT]} left out, as its manifest does not name ${point} ("requires": { "${point}": "${this.served.offered[point] ?? '1.0'}" })`);
      const kept: KnownFeature = { ...f };
      for (const [member] of unnamed) delete kept[member as keyof typeof HOST_SPLIT];
      this.loaded.set(f.id, kept);
    }
    for (const f of this.loaded.values()) {
      for (const [point, version] of Object.entries(this.pointsOf(f.id).requires)) {
        if (isCorePoint(point, this.served)) continue;
        if (!this.providersOf(point, version).length) port.log(`${f.id} requires ${point} ${version}, which no feature here provides: it stays off`);
      }
    }
    const loop = requiresLoop([...this.loaded.keys()].map((id) => ({ id, requires: this.requiredFeatures(id) })));
    if (loop) throw new Error(`Features that require each other can never be on: ${loop.join(' requires ')}.`);
  }

  /** The features loaded that provide a point at a version serving the one asked (0403: the same major, a minor no older). */
  providersOf(point: string, version: string): string[] {
    return [...this.loaded.keys()].filter((id) => {
      const offered = this.points.get(id)?.provides[point];
      return offered !== undefined && serves(offered as PointVersion, version);
    });
  }

  /**
   * The features a feature is nothing without (0146, as 0403 says it): for each point of a component's it requires,
   * the first loaded that provides it. One provided by none here: a feature that is never on ('').
   */
  private requiredFeatures(id: string): string[] {
    return Object.entries(this.pointsOf(id).requires)
      .filter(([point]) => !isCorePoint(point, this.served))
      .flatMap(([point, version]) => {
        const by = this.providersOf(point, version);
        return by.length ? by.filter((x) => x !== id).slice(0, 1) : [''];
      });
  }

  /**
   * Whether a feature's manifest names a point as one it requires, uses or provides (0403); or one an older major it
   * names left members to (0434 §5: `kuraa.host` 5 names `kuraa.host.person`, `.credentials` and `.downloads`, which it
   * gave), as the page's `namesPoint` reads it.
   */
  names(id: string, point: string): boolean {
    const p = this.pointsOf(id);
    return point in p.provides || point in namedAs(this.served, { ...p.uses, ...p.requires });
  }

  /**
   * The version of a point a feature's manifest names (`names`): as it requires or uses it, or as an older major it names
   * left it (0434 §5), else as it provides it; undefined where it names none. What is asked of the host is served or
   * not by it (`servedHere`, 1000 K6).
   */
  askedOf(id: string, point: string): string | undefined {
    const p = this.pointsOf(id);
    return namedAs(this.served, { ...p.uses, ...p.requires })[point] ?? p.provides[point];
  }

  /**
   * Whether a feature is given a point's members (0434 §5: what left `kuraa.host` at 6.0): its manifest names it
   * (`names`); a host half the host has no manifest for (a test's, given none) is given them, as it is given the rest.
   */
  gives(id: string, point: string): boolean {
    return !this.points.has(id) || this.names(id, point);
  }

  /** Refused, saying so, where a feature uses a member of a point its manifest does not name (gives, 0434 §5). */
  refuseUnnamed(id: string, point: string, doing: string): void {
    if (!this.gives(id, point)) throw new Error(`The feature ${id} ${doing} without its manifest saying so ("requires": { "${point}": "${this.served.offered[point] ?? '1.0'}" }).`);
  }

  /** Every loaded feature's file types (registered on or off: merging must not depend on it). */
  types(): DocumentType[] {
    return [...this.loaded.values()].flatMap((f) => f.types ?? []);
  }

  /** On for the host: loaded (0201: a host's operator turns none off; each workspace turns them on for itself). */
  onForHost(id: string): boolean {
    return this.loaded.has(id);
  }

  /**
   * In use for the person (0427 §2): on for the host and for them (1000 R7: by your default, as no workspace is theirs),
   * and every feature it requires too (0403 step 3b: a provider is off while its broker is), whatever a workspace says:
   * what its person part runs by.
   */
  onForPerson(id: string): boolean {
    return inUseWith(id, (x) => this.onForHost(x) && this.onForYou(x, false), (x) => this.requiredFeatures(x));
  }

  /** On for the workspace, here: the host has it on, and the workspace too. */
  /**
   * A folder joined into one document to render (0126), by the feature on that compiles folders, the one the workspace
   * chose where several do (0417 §7); a string says why not.
   */
  async compileFolder(folder: string, request: Json, format: string, at?: FilesAt): Promise<CompiledFolder | string> {
    const one = this.slotted('compileFolder', this.toCore(COMPILE_FOLDER));
    if (one) return one.value.compile(folder, request, format, at);
    return 'Nothing here compiles folders: Export is off for this workspace.';
  }

  /** Links in what is about to be rendered, resolved by the feature in use that does (0182), the one chosen where several do (0417 §7). */
  async renderLinks(of: RenderOf): Promise<ResolvedLinks> {
    const one = this.slotted('renderLinks', this.toCore(RENDER_LINKS));
    if (!one) return {};
    try {
      return { ...(await one.value.resolve(of)) };
    } catch (e) {
      this.port.log(`${one.from}: links for a render: ${(e as Error).message}`);
      return {};
    }
  }

  /**
   * Documents' comments as they are sent out with them (0999: a book's, in its Word render), as every feature in use
   * that gives them does, put together by document; names by identity ID; `of`, only that person's. One that fails gives none (and is logged).
   */
  async documentComments(paths: readonly string[], names: { readonly [person: string]: string }, of?: string): Promise<Map<string, SentComment[]>> {
    const out = new Map<string, SentComment[]>();
    for (const { from, value } of this.toCore(DOCUMENT_COMMENTS)) {
      try {
        const got = await value.comments(paths, names, of);
        for (const p of paths) if (Array.isArray(got[p]) && got[p].length) out.set(p, [...(out.get(p) ?? []), ...got[p]]);
      } catch (e) {
        this.port.log(`${from}: documents' comments for a render: ${(e as Error).message}`);
      }
    }
    return out;
  }

  /**
   * The features in use's documents linked outside the workspace (0191, 0196 step 10), for the banner: each one's,
   * guarded, so that one that fails says nothing (and is logged) rather than keep the others from the banner.
   */
  outsideLinks(): FeatureOutsideLinks[] {
    const out: FeatureOutsideLinks[] = [];
    for (const { from: id, value: l } of this.toCore(OUTSIDE_LINKS)) {
      const failed = (what: string) => (e: unknown) => {
        this.port.log(`${id}: its linked documents (${what}): ${(e as Error).message}`);
      };
      out.push({
        statuses: () => l.statuses().then((views) => views.map((v) => shownWith(id, v))).catch((e: unknown) => (failed('how they stand')(e), [])),
        sync: () => l.sync().catch(failed('kept in step')),
        // Refused (not allowed, not there) as the feature says: the banner says why.
        unlink: (path, by) => l.unlink(path, by),
        // Likewise taken over (0298), where the feature takes its links over.
        ...(l.takeOver ? { takeOver: (path: string, by: Person | null) => l.takeOver!(path, by) } : {}),
      });
    }
    return out;
  }

  /**
   * This host's person's own file beside an import in another workspace (`mine`, by its `name`: null where it is
   * gone), sent back to the document here it was imported from (0415, step 3): their own file of the same name beside
   * `doc`, as the feature in use whose companion `suffix` is makes it (`sendBack`), written as that feature writes its
   * own files (checked against who may change it, kept in the document's space), and committed, its message saying
   * where from. 'open': the document is open here, its companions its room's to write, so not now (asked again
   * later); 'none': nothing here sends it back, or no document to be beside; else whether it changed.
   */
  async sendBack(doc: string, suffix: string, name: string, o: { mine: string | null; from: string; workspace: string }): Promise<'sent' | 'same' | 'open' | 'none'> {
    const me = await this.whoAmI();
    // The feature whose companion it is; the one chosen where several say so (0417 §7).
    const found = this.slotted('sendBack', this.toCore(SEND_BACK).filter(({ from }) => (this.loaded.get(from)?.companions ?? []).includes(suffix)));
    if (!me || !found || ownerOf(name) !== me) return 'none';
    const { from: id, value: sending } = found;
    const path = `${companionFolder(doc, suffix)}/${name}`;
    const go = async (turn: Turn): Promise<'sent' | 'same' | 'open' | 'none'> => {
      // eslint-disable-next-line kuraa/read-not-absent -- nothing sent
      if (!(await lstat(this.port.resolvePath(doc)).then((s) => s.isFile(), () => false))) return 'none';
      if (this.port.roomOpen(doc)) return 'open';
      if (!(await this.port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
      const abs = this.port.resolvePath(path);
      const before = await readPlain(abs);
      let text: string | null | undefined;
      try {
        text = sending.send({ person: me, mine: o.mine, there: before, from: o.from, document: doc.slice(doc.lastIndexOf('/') + 1) });
      } catch (e) {
        this.port.log(`${id}: sending back to ${doc}: ${(e as Error).message}`);
        return 'none';
      }
      if (text === undefined || text === before) return 'same';
      await this.port.requireWritable();
      const said = this.describe([{ path, before, after: text }])[0] ?? `${text === null ? 'Remove' : before === null ? 'Add' : 'Change'} ${path}`;
      const message = `${said}, from ${o.workspace}`;
      if (text === null) await this.removeOwn(path);
      else await this.port.writeAtomic(abs, text);
      const space = this.port.spaceOf(doc);
      if (text !== null && space && this.port.spaceOf(path) === null) await this.port.commitBeside(turn, space, path, message);
      else await this.port.commitPaths(turn, [path], message);
      return 'sent';
    };
    // In its turn, as a feature's own write is (0189): a room opened meanwhile would seed from the file as it was.
    return this.port.serial(go);
  }

  /**
   * Files moved into the workspace from another of the person's (0798), told to each feature in use here, in turn: the
   * sentences they give for the move's note. One that fails is logged, and says nothing.
   */
  async movedIn(paths: string[], from: { workspace: string; name: string }): Promise<string[]> {
    const out: string[] = [];
    for (const { from: id, value } of this.toCore(MOVED_IN)) {
      try {
        const said = (await value.arrived({ paths: [...paths], from: { ...from } })) as unknown;
        if (typeof said === 'string' && said.trim()) out.push(said.trim().slice(0, 300));
      } catch (e) {
        this.port.log(`${id}: told of files moved in from ${from.name}: ${(e as Error).message}`);
      }
    }
    return out;
  }

  /**
   * The files a feature declares (its `files`, with this workspace's settings for it), those named outright (a pattern
   * is passed over): what another workspace's part of it may read of this one's (0798, `otherWorkspaces.ownFiles`).
   */
  declaredFiles(id: string): string[] {
    const f = this.loaded.get(id);
    if (!f?.files) return [];
    try {
      return f.files(this.settings(id)).filter((p) => typeof p === 'string' && !/[*?[\]{}]/.test(p));
    } catch {
      return [];
    }
  }

  /** Header fields the features in use give a document as it is made (0182), the first to give a field having it. */
  newDocumentFields(path: string, text: string): Record<string, Json> {
    const out: Record<string, Json> = {};
    for (const { from: id, value } of this.toCore(NEW_DOCUMENT)) {
      try {
        const fields = value.fields(path, text) as unknown;
        // Asked while the file is made: an answer that comes later (a promise) is none, said so (0189).
        if (isThenable(fields)) {
          fields.then(undefined, () => undefined);
          throw new Error('its new document\'s fields answered later (a promise); they answer at once, so it is taken as giving nothing');
        }
        for (const [field, value] of Object.entries((fields as Record<string, Json> | null) ?? {})) if (!(field in out)) out[field] = value;
      } catch (e) {
        this.port.log(`${id}: fields for the new document ${path}: ${(e as Error).message}`);
      }
    }
    return out;
  }

  /**
   * What a draft begins with (0211: its folder's template), as the feature in use that gives it says, the one chosen where
   * several do (0417 §7), and the files it names, each beside the draft (1143); null for none.
   */
  async draftText(path: string, by: DraftBy | null = null): Promise<DraftBegun | null> {
    const one = this.slotted('draftText', this.toCore(DRAFT_TEXT));
    if (!one) return null;
    try {
      const given = await one.value.text(path, by);
      if (typeof given === 'string') return { text: given, files: [] };
      if (typeof given?.text !== 'string') return null;
      const beside = `${filesFolderOf(path)}/`;
      return { text: given.text, files: (given.files ?? []).filter((f) => f.path.startsWith(beside) && isOwnFileName(f.path.slice(beside.length))) };
    } catch (e) {
      this.port.log(`${one.from}: the text the new document ${path} begins with: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * The git sites the features on here contribute (0422, `kuraa.git-sites`), each by its key, a backup's kind
   * (`<feature>.<id>`), with the feature's id and whether it is on by default: those on for this host's person alone, where
   * it serves one (1000 R7, `isOn`). One whose id is not one, or given twice, is passed over.
   */
  gitSites(): { key: string; feature: string; onByDefault: boolean; kind: GitSite }[] {
    const out: { key: string; feature: string; onByDefault: boolean; kind: GitSite }[] = [];
    for (const { from, value } of this.toCore(GIT_SITES)) {
      if (!value || typeof value.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(value.id) || typeof value.label !== 'string') continue;
      const key = `${from}.${value.id}`;
      if (out.some((k) => k.key === key)) continue;
      out.push({ key, feature: from, onByDefault: this.loaded.get(from)?.onByDefault === true, kind: value });
    }
    return out;
  }

  /**
   * The contributions to one of the core's own points (0417 §5), from the features in use, in the order they are
   * listed (0189): the same on every device, however they were turned off and on. Where the core takes one answer, the
   * slot's (`slotted`: 0417 §7); where it asks all (a new document's fields, links outside), each in turn. Each feature's own
   * (`contributes`) and its session's for this workspace, only where its manifest names the point (0403); one written for
   * an older major still served, wrapped into the newest's contract (0434 §4); one whose manifest names a version this
   * host does not serve, passed over (1000 K6). Not guarded: each caller says what a failure is.
   */
  toCore<T>(point: ContributionPoint<T>): { from: string; value: T }[] {
    const out: { from: string; value: T }[] = [];
    for (const f of this.loaded.values()) {
      if (!this.isOn(f.id) || !this.names(f.id, point.id) || !servedHere(this.served, point.id, this.askedOf(f.id, point.id))) continue;
      const session = this.open.get(f.id)?.session;
      // One written for an older major still served, wrapped into the newest's contract (0434 §4).
      for (const c of contributionsAsNewest(this.served, [...(f.contributes ?? []), ...(session?.contributes ?? []), ...(this.port.personContributes?.(f.id) ?? [])])) {
        if (c.point.id === point.id && c.point.version === point.version && !c.opened) out.push({ from: f.id, value: c.contribution as T });
      }
    }
    return out;
  }

  /**
   * The contributions to one of a format's own points (0906: format-pandoc's `format-pandoc.callouts`, the callout kinds
   * components add), from the features in use whose manifests name it, as `toCore`'s: a format runs no part of its own to
   * gather them, so the host does, for what renders its documents. None for a point no format loaded provides in the
   * token's major. Not guarded: what each is is as given, for the reader to check.
   */
  toFormat<T>(point: ContributionPoint<T>): { from: string; value: T }[] {
    const offered = this.formatPoints.get(pointOwner(point.id))?.[point.id];
    if (offered === undefined || versionParts(offered as PointVersion).major !== point.version) return [];
    return this.toCore(point);
  }

  /**
   * The one contribution a slot of the core's takes (0417 §7): the feature the workspace chose, where it is in use and
   * contributes; else the first (Kuraa's own, listed first). The same on every device, as the choice is the workspace's.
   */
  private slotted<T>(slot: WorkspaceSlot, from: { from: string; value: T }[]): { from: string; value: T } | undefined {
    return chosenOf(from, this.slots[slot], (c) => c.from);
  }

  /** The feature a folder's text is asked of, on either half (1000 K10): the chosen, where it is on and names a half's point; else the first such. */
  private folderTextFrom(): string | undefined {
    const ids = [...this.loaded.keys()].filter((id) => this.isOn(id) && FOLDER_TEXT_POINTS.some((point) => this.names(id, point)));
    return chosenOf(ids, this.slots.folderText, (id) => id);
  }

  /**
   * On here: for the host, the workspace and you (1000 R7: where this host serves one person), and every feature it
   * requires is on too (0146). What runs by it: its workspace part, its routes and rounds, its contributions to the
   * core's points.
   */
  isOn(id: string): boolean {
    return inUseWith(id, (x) => this.onForHost(x) && this.onForWorkspace(x) && this.onForYou(x), (x) => this.requiredFeatures(x));
  }

  /**
   * On for the host and the workspace, whoever's choices (what the page is told as `on`: it lays the person's over it
   * itself, chosenOn, with this device's exceptions it alone keeps).
   */
  private onForAll(id: string): boolean {
    return inUseWith(id, (x) => this.onForHost(x) && this.onForWorkspace(x), (x) => this.requiredFeatures(x));
  }

  /**
   * Whether a feature is on for this host's person (1000 R7): a person's as feature-kit's `onForYou` reads their choices,
   * with this workspace's exceptions (`inWorkspace`) or by their default alone (their person part's, of no workspace);
   * any other, and every one where this host serves no one person, yes.
   */
  onForYou(id: string, inWorkspace = true): boolean {
    const f = this.loaded.get(id);
    if (!f || f.scope !== 'person' || !this.you) return true;
    return onForYou(f, inWorkspace ? this.you : { ...this.you, workspace: {} });
  }

  /**
   * What this host's person switched for themselves (1000 R7), read as it starts and again as they change; null where it
   * serves no one person. The features opened or closed to match, as on a workspace's switch.
   */
  async setPersonChoices(choices: PersonChoices | null): Promise<void> {
    if (this.takePersonChoices(choices)) await this.refresh();
  }

  /** What this host's person switched for themselves taken, nothing opened or closed yet (as it starts): whether it changed. */
  takePersonChoices(choices: PersonChoices | null): boolean {
    if (stable(choices) === stable(this.you)) return false;
    this.you = choices;
    return true;
  }

  /**
   * The workspace has it on: its entry says so, or says nothing of a feature on by default (0087). A person's or a
   * device's feature is not the workspace's to say (0417 §10): its entry, if any, is not read, and the page says whether
   * it is on for you or for this device; with no workspace open (`scoped`), not one whose host half has a part for the
   * workspace (0592), as it has none to work on.
   */
  private onForWorkspace(id: string): boolean {
    if (this.scopeOf(id) !== 'workspace') return !(this.noWorkspace && this.loaded.get(id)?.workspace !== undefined);
    const said = this.entries[id]?.on;
    return typeof said === 'boolean' ? said : this.loaded.get(id)?.onByDefault === true;
  }

  /**
   * What the workspace has on that this host lacks (0201), by id: its entry says on, and no feature of that id is
   * loaded here. Said in Settings, so whoever runs this host can tell a workspace uses something it does not have.
   */
  missing(): string[] {
    return Object.keys(this.entries).filter((id) => this.entries[id]?.on === true && !this.loaded.has(id)).sort();
  }

  /** Where a feature is switched on (0417 §10): its manifest's `scope`, a workspace where none says. */
  scopeOf(id: string): FeatureScope {
    return this.loaded.get(id)?.scope ?? 'workspace';
  }

  /**
   * Its settings for the workspace, as its parts are given them: what its schema makes of its entry in
   * .kuraa/features.json (`HostFeature.settings`, 0417 §4), else the entry, without `on`. A person's feature has them
   * too, where what it does keeps to something of the workspace's (0592: Running code's packages), though the workspace
   * does not switch it; a device's has none.
   */
  settings(id: string): FeatureSettings {
    if (this.scopeOf(id) === 'device') return {};
    return this.parsed.get(id) ?? this.keptSettings(id);
  }

  /** Its settings as the workspace keeps them: its entry, without `on` (what the page is told, and changes). */
  keptSettings(id: string): FeatureSettings {
    if (this.scopeOf(id) === 'device') return {};
    const { on: _on, ...rest } = this.entries[id] ?? {};
    return rest as FeatureSettings;
  }

  /**
   * Each feature's settings made by its schema, where it declares one (0417 §4): what its parts are given. Settings
   * that do not match (edited by hand, an older version's) are said in the log, once, and it is given what its schema
   * makes of none; where that does not match either, them as they are.
   */
  private async parseSettings(): Promise<void> {
    for (const f of this.loaded.values()) {
      const schema = f.settings;
      if (!schema || this.scopeOf(f.id) === 'device') continue;
      const kept = this.keptSettings(f.id);
      try {
        const r = await schema['~standard'].validate(kept);
        if (!r.issues) {
          this.parsed.set(f.id, r.value as FeatureSettings);
          this.saidUnparsed.delete(f.id);
          continue;
        }
        const said = stable(kept);
        if (this.saidUnparsed.get(f.id) !== said) {
          this.saidUnparsed.set(f.id, said);
          this.port.log(`${FEATURES_FILE}: the settings of ${f.label} are not as it says (${issuesSaid(r.issues)}): it is given what it makes of none`);
        }
        const none = await schema['~standard'].validate({});
        this.parsed.set(f.id, none.issues ? kept : (none.value as FeatureSettings));
      } catch (e) {
        this.port.log(`${f.id}: its settings' schema failed: ${(e as Error).message}`);
        this.parsed.set(f.id, kept);
      }
    }
  }

  /** Settings to be saved, checked against the feature's schema where it declares one (0417 §4): refused, saying why. */
  private async checkSettings(f: KnownFeature, settings: FeatureSettings): Promise<void> {
    if (!f.settings) return;
    let issues: ReadonlyArray<{ message: string }> | undefined;
    try {
      issues = (await f.settings['~standard'].validate(settings)).issues;
    } catch (e) {
      throw new HttpError(500, `${f.label} could not check its settings: ${(e as Error).message}`);
    }
    if (issues) throw new HttpError(400, `These are not settings ${f.label} takes (${issuesSaid(issues)})`);
  }

  /** What the workspace chose for each of its slots (0417 §7), by slot: a feature's id. One not named is Kuraa's own. */
  slotChoices(): SlotChoices {
    return { ...this.slots };
  }

  /**
   * Choose the feature a slot of the workspace's takes (0417 §7), or (null) Kuraa's own again: written to
   * .kuraa/features.json (`$slots`) and committed, for everyone in the workspace. Who may change that file may.
   */
  async setSlot(slot: string, feature: string | null, by: Person | null): Promise<SlotChoices> {
    if (!isWorkspaceSlot(slot)) throw new HttpError(400, `"${slot}" is not one of a workspace's slots`);
    if (feature !== null && !FEATURE_ID.test(feature)) throw new HttpError(400, `"${feature}" is not a feature's id`);
    if (!(await this.port.canWrite(FEATURES_FILE))) throw new NotAllowed(`You can’t choose this workspace’s components`);
    await this.port.serial(async (turn) => {
      await this.port.requireWritable();
      const raw = await readRaw(this.port);
      if (!raw) throw new HttpError(409, `${FEATURES_FILE} can’t be read. Fix it, then try again.`);
      const slots = slotChoicesOf(raw[SLOTS_KEY], isWorkspaceSlot);
      if (slots[slot] === (feature ?? undefined)) return;
      if (feature === null) delete slots[slot];
      else slots[slot] = feature;
      if (Object.keys(slots).length) raw[SLOTS_KEY] = slots;
      else delete raw[SLOTS_KEY];
      await this.port.writeAtomic(this.port.resolvePath(FEATURES_FILE), stable(raw));
      const label = feature === null ? 'Kuraa’s own' : this.loaded.get(feature)?.label ?? feature;
      await this.port.commitPaths(turn, [FEATURES_FILE], `Choose ${label} for ${SLOT_WORDS[slot]}`, creditFor(by));
    });
    await this.refresh();
    return this.slotChoices();
  }

  // ---------------------------------------------------------------------------
  // The workspace's choices

  /**
   * Read .kuraa/features.json and .kuraa/companions.json, and open or close
   * features to match. Again after a merge or a change. Called inside the
   * host's queue too (after a merge), so nothing a feature does is waited for
   * here: its handlers and its closing may themselves write, through the queue.
   */
  refresh(): Promise<void> {
    // One at a time (0189): two at once could both tell a feature of its settings, or an older reading land last.
    const next = this.refreshing.then(() => this.refreshNow());
    this.refreshing = next.catch(() => undefined);
    return next;
  }

  private async refreshNow(): Promise<void> {
    if (this.closed) return;
    const before = this.entries;
    // A file that is not JSON (edited by hand, or merged outside the app with conflict markers) keeps what was last read.
    const raw = await readRaw(this.port);
    const recorded = await readRecorded(this.port);
    const me = await this.port.person().catch(() => null);
    // Closed meanwhile: nothing opened again after the host has closed its features.
    if (this.closed) return;
    if (raw) {
      this.entries = entriesOf(raw);
      this.slots = slotChoicesOf(raw[SLOTS_KEY], isWorkspaceSlot);
    }
    this.recorded = recorded ?? this.recorded;
    this.me = me;
    // What each feature's schema makes of its settings, before a part is made or told of them.
    await this.parseSettings();
    if (this.closed) return;
    const wasOn = [...this.open.keys()].join(' ');
    for (const f of this.loaded.values()) {
      const on = this.isOn(f.id);
      const closing = this.closing.get(f.id);
      // Still closing from a moment ago: opened again once it has, never two sessions of one feature at once.
      if (on && !this.open.has(f.id) && closing) void closing.then(() => this.refresh());
      else if (on && !this.open.has(f.id)) this.openFeature(f);
      else if (!on && this.open.has(f.id)) void this.closeFeature(f.id);
      const settingsOf = (e: Entry | undefined) => stable(this.settingsOf(e ?? {}));
      if (on && settingsOf(before[f.id]) !== settingsOf(this.entries[f.id])) void this.emitTo(f.id, 'settings', { settings: this.settings(f.id) });
    }
    if ([...this.open.keys()].join(' ') !== wasOn) this.contributionsChanged();
  }

  /** The person parts started or closed (0427 §5): what they contribute and provide changed, so the features on are told. */
  personPartsChanged(): void {
    this.contributionsChanged();
  }

  /** Tell the features on that listen that the features on changed (0146). A listener that fails is logged. */
  private contributionsChanged(): void {
    for (const [id, set] of this.contributionListeners) {
      if (!this.open.has(id)) continue;
      for (const fn of [...set]) {
        try {
          fn();
        } catch (e) {
          this.port.log(`${id}: on contributions: ${(e as Error).message}`);
        }
      }
    }
  }

  /**
   * Turn a feature on or off for the workspace, or change its settings: written
   * to .kuraa/features.json and committed (with its companions' suffixes
   * recorded, once on), for everyone in the workspace. Who may change that file may.
   * A person's feature has settings for the workspace (0592), never its switch.
   */
  async setWorkspace(id: string, change: { on?: boolean; settings?: FeatureSettings }, by: Person | null): Promise<FeatureStatus> {
    const f = this.loaded.get(id);
    if (!f) throw new HttpError(404, `No feature "${id}" here`);
    // A person's or a device's (0417 §10): not switched for a workspace; a device's not given its settings either.
    if (f.scope === 'device' || (f.scope === 'person' && change.on !== undefined)) throw new HttpError(409, `${f.label} is switched on ${f.scope === 'person' ? 'for each person, in Settings › Components, in the You tab' : 'for each device, in Settings › Components, in the Device tab'}, not for a workspace`);
    const switched = f.scope === 'workspace';
    if (!(await this.port.canWrite(FEATURES_FILE))) throw new NotAllowed(`You can’t turn components on or off for this workspace`);
    await this.port.serial(async (turn) => {
      await this.port.requireWritable();
      // Never written over while it is not JSON: everyone else's choices are in it, to be mended, not lost.
      const raw = await readRaw(this.port);
      if (!raw) throw new HttpError(409, `${FEATURES_FILE} can’t be read. Fix it, then try again.`);
      // What is not a feature's entry (the slots, `$slots`) is kept as it is.
      const entries = raw as Record<string, Entry>;
      const was = isObject(entries[id]) ? entries[id] : {};
      const settings = change.settings !== undefined ? change.settings : this.settingsOf(was);
      if (!isObject(settings)) throw new HttpError(400, 'Settings are an object');
      if ('on' in settings) throw new HttpError(400, '“on” is not a setting');
      // As its schema says (0417 §4), where it declares one: settings saved, not those it had.
      if (change.settings !== undefined) await this.checkSettings(f, settings);
      const byDefault = f.onByDefault === true;
      const on = change.on ?? (typeof was.on === 'boolean' ? was.on : byDefault);
      // Said only where it differs from the feature's default (0087): a feature on by default is turned off with `"on": false`.
      // A person's: its settings alone, any `on` once written for it dropped, as no workspace switches it (0592).
      const next: Entry = { ...settings, ...(switched && on !== byDefault ? { on } : {}) };
      if (Object.keys(next).length) entries[id] = next;
      else delete entries[id];
      const recorded = await readRecorded(this.port);
      if (!recorded) throw new HttpError(409, `${COMPANIONS_FILE} can’t be read. Fix it, then try again.`);
      // Suffixes are only ever added: those recorded, and this feature's once it is on.
      const suffixes = [...new Set([...recorded, ...(on ? f.companions ?? [] : [])])].sort();
      const paths = [FEATURES_FILE];
      await this.port.writeAtomic(this.port.resolvePath(FEATURES_FILE), stable(entries));
      if (stable({ suffixes }) !== stable({ suffixes: recorded })) {
        await this.port.writeAtomic(this.port.resolvePath(COMPANIONS_FILE), stable({ suffixes }));
        paths.push(COMPANIONS_FILE);
      }
      const what = change.on === undefined ? `Change the settings of ${f.label}` : `${change.on ? 'Turn on' : 'Turn off'} ${f.label}`;
      await this.port.commitPaths(turn, paths, what, creditFor(by));
    });
    await this.refresh();
    // A feature turned on may write what its versions from before would misread (0208).
    if (change.on) await this.port.serial((turn) => this.port.ensureFormat(turn));
    return (await this.status()).find((s) => s.id === id)!;
  }

  private settingsOf(e: Entry): FeatureSettings {
    const { on: _on, ...rest } = e;
    return rest as FeatureSettings;
  }

  /** How each loaded feature stands for the workspace. */
  async status(): Promise<FeatureStatus[]> {
    await this.whoAmI();
    const mayChange = await this.port.canWrite(FEATURES_FILE).catch(() => false);
    return [...this.loaded.values()].map((f) => this.statusOf(f, mayChange));
  }

  private statusOf(f: KnownFeature, mayChange: boolean): FeatureStatus {
    return {
      id: f.id,
      label: f.label,
      description: f.description ?? '',
      on: this.onForAll(f.id),
      host: this.onForHost(f.id),
      workspace: this.onForWorkspace(f.id),
      // Never a server's: none is loaded (above).
      ...(f.scope !== 'workspace' && f.scope !== 'server' ? { scope: f.scope } : {}),
      ...(f.category !== undefined ? { category: f.category } : {}),
      ...(f.listedWith !== undefined ? { listedWith: f.listedWith } : {}),
      ...(f.settingsTopic !== undefined ? { settingsTopic: f.settingsTopic } : {}),
      ...(f.onByDefault !== undefined ? { onByDefault: f.onByDefault } : {}),
      ...(f.noticeKinds?.length ? { noticeKinds: f.noticeKinds } : {}),
      // As the workspace keeps them: the page changes them as they are (its parts have what the schema makes of them).
      settings: this.keptSettings(f.id),
      mayChange,
      companions: f.companions ?? [],
      me: this.me,
      requires: this.requiredFeatures(f.id),
      contributes: (f.contributes ?? []).map((c) => pointKey(c.point)),
      points: this.pointsOf(f.id),
      ...(this.headers.has(f.id) ? { header: this.headers.get(f.id)! } : {}),
    };
  }

  /**
   * How each person's and device's feature stands with no workspace open (0417 §10: GET /hub/api/features), for the
   * page to run those on for you or for this device there too: what the features and manifests given say, nothing
   * read of a workspace. A feature they require that is a workspace's is not on without one; nor is a person's whose
   * host half has a part for the open workspace (0592: Corkboard, Search), with none to work on.
   */
  static scoped(features: HostFeature[], manifests: readonly unknown[], log: (message: string) => void): FeatureStatus[] {
    const known = new HostFeatures({ log } as Pick<FeaturePort, 'log'> as FeaturePort, features, manifests);
    known.closed = true;
    known.noWorkspace = true;
    known.entries = Object.fromEntries([...known.loaded.values()].filter((f) => f.scope === 'workspace').map((f) => [f.id, { on: false }]));
    return [...known.loaded.values()].filter((f) => f.scope !== 'workspace').map((f) => known.statusOf(f, false));
  }

  /** The hosts a feature reaches (0417 §9): its manifest's `hosts`, and its credentials'. */
  hostsOf(id: string): string[] {
    const own = (this.loaded.get(id)?.credentials ?? []).flatMap((c) => c.hosts ?? []);
    return [...new Set([...(this.manifestHosts.get(id) ?? []), ...own])];
  }

  /**
   * What a feature's `fetch` is checked against (0417 §9), read as it is called. `reached`: the hosts of the addresses
   * kept with its credentials (0873), where the caller can read them.
   */
  networkRule(id: string, reached?: () => Promise<readonly string[]>): NetworkRule {
    return { id, may: () => this.pointsOf(id).may.includes('network'), hosts: () => this.hostsOf(id), ...(reached ? { reached } : {}) };
  }

  /** Whether a kind of notice is a feature's to say (1113 §4): one its component's manifest declares for it (`notices.kinds`). */
  saysNoticeKind(id: string, kind: unknown): boolean {
    if (typeof kind !== 'string') return false;
    const declared = this.loaded.get(id)?.noticeKinds ?? [];
    // TRANSITION(1113, until 0.42): a component written before kinds were declared (kuraa.host 6.10 and before), its
    // manifest declaring none, says the four of before, as it could.
    if (!declared.length) return (NOTICE_KINDS as readonly string[]).includes(kind);
    return declared.some((k) => k.id === kind);
  }

  /** A feature's points, as its component's manifest names them (0403): none where the host has no manifest for it. */
  pointsOf(id: string): FeaturePoints {
    return this.points.get(id) ?? { requires: {}, uses: {}, provides: {}, may: [] };
  }

  // ---------------------------------------------------------------------------
  // Companions

  /** Every companion suffix: those the workspace records, and the loaded features'. */
  suffixes(): string[] {
    return [...new Set([...this.recorded, ...[...this.loaded.values()].flatMap((f) => f.companions ?? [])])];
  }

  /** The document a companion file belongs to, if the path is one (a person's own file in a companion folder); else null. */
  documentOf(path: string): string | null {
    return documentOf(path, this.suffixes());
  }

  /** A document's companion folders, by every suffix (whether or not each is there). */
  foldersOf(doc: string): string[] {
    if (this.documentOf(doc)) return [];
    return this.suffixes().map((s) => companionFolder(doc, s));
  }

  /** The files in a document's companion folders on the disk: everyone's own files. */
  async filesOf(doc: string): Promise<string[]> {
    const out: string[] = [];
    for (const folder of this.foldersOf(doc)) {
      // eslint-disable-next-line kuraa/read-not-absent -- fewer go with the document: left, not lost
      const names = await readdir(this.port.resolvePath(folder)).catch(() => [] as string[]);
      for (const n of names.sort()) if (OWN_NAME.test(n)) out.push(`${folder}/${n}`);
    }
    return out;
  }

  /** This host's person's own files beside a document (theirs to delete with it). */
  async ownFilesOf(doc: string): Promise<string[]> {
    await this.whoAmI();
    return this.me ? (await this.filesOf(doc)).filter((p) => ownerOf(p) === this.me) : [];
  }

  /** Remove a file, and its folder if that leaves it empty. */
  async removeOwn(path: string): Promise<void> {
    const abs = this.port.resolvePath(path);
    await rm(abs, { force: true });
    await rmdir(dirname(abs)).catch(() => undefined);
  }

  /** This host's person, as last read. */
  person(): string | null {
    return this.me;
  }

  /** Whether this host's person, not known when last read, is known now. */
  async personCame(): Promise<boolean> {
    return this.me === null && (await this.whoAmI()) !== null;
  }

  /** Read this host's person again: their identity may have been made (or recovered) since. */
  private async whoAmI(): Promise<string | null> {
    this.me = await this.port.person().catch(() => this.me);
    return this.me;
  }

  // ---------------------------------------------------------------------------
  // Rooms

  // ---------------------------------------------------------------------------
  // What a Kuraa must know to change the workspace (0208)

  /**
   * Whether this host knows a name `.kuraa/format.json` requires: the core's (a feature's kept files have `format`, 0417
   * §4), a kind's only where it opened the workspace as one of that kind (0878; a notes workspace, 0601).
   */
  knowsFormat(name: string): boolean {
    return coreKnows(name, this.port.kind?.() ?? null);
  }

  /** The names this host may write into the workspace: the core's, a kind's only in a workspace of that kind. */
  formatWritten(): string[] {
    return coreWritten(this.port.kind?.() ?? null);
  }

  /** Whether features matter to this workspace at all: any loaded, or companions recorded. */
  inUse(): boolean {
    return this.loaded.size > 0 || this.recorded.length > 0;
  }

  /** Whether any feature on keeps state in rooms. */
  keepsRoomState(): boolean {
    return this.roomFeatures().length > 0;
  }

  /** Features on, with state kept in rooms. */
  private roomFeatures(): HostFeature[] {
    return [...this.loaded.values()].filter((f) => f.room && this.isOn(f.id));
  }

  /**
   * What this host's person's maps start with in a room, for each feature on
   * (or those named), from their own files (or the text kept for them while
   * saving was held up). The files are read first; the seed is made from the
   * document as it is when it is called, with nothing between, so anchors land
   * where they should. Undefined if no feature on keeps state in rooms, or
   * this host's person has no identity. Reads only.
   */
  async seedFor(path: string, kept?: Record<string, string | null>, only?: string[]): Promise<((type: DocumentType, doc: Node, parsed: ParsedDocument) => { person: string; seed: FeatureSeed }) | undefined> {
    const person = await this.whoAmI();
    const features = this.roomFeatures().filter((f) => !only || only.includes(f.id));
    if (!person || !features.length || this.documentOf(path)) return undefined;
    const companions = new Map<string, string | null>();
    for (const f of features) {
      const c = ownFile(path, f.room!.companion, person, f.room!.extension);
      companions.set(f.id, kept && c in kept ? kept[c]! : utf8OrNull(await this.port.readPlainPath(c)));
    }
    return (type, doc, parsed) => {
      const sourceMap = sourceMapOf(type, doc, parsed);
      return {
        person,
        seed: ({ anchorAt }) => {
          const out: { [id: string]: { [key: string]: Json } } = {};
          for (const f of features) {
            try {
              out[f.id] = f.room!.seed({ path, type, doc, text: parsed.text, parsed, person, companion: companions.get(f.id) ?? null, sourceMap, anchorAt, settings: this.settings(f.id) });
            } catch (e) {
              this.port.log(`${f.id}: could not read ${ownFile(path, f.room!.companion, person, f.room!.extension)} into the room (${(e as Error).message}); it is left as it is`);
            }
          }
          return out;
        },
      };
    };
  }

  /** The features on for which this host's person's map in a room is not seeded yet: to seed now (turned on, or this device came, while it was open). */
  unseeded(view: FeatureView): string[] {
    const me = this.me;
    return me ? this.roomFeatures().filter((f) => !view.seeded(f.id, me)).map((f) => f.id) : [];
  }

  /**
   * This host's person's own files' text from a room's state, as they are to be
   * written (null: none), for the features their map was seeded for. Nothing is
   * written here.
   */
  companionTexts(path: string, type: DocumentType, doc: Node, parsed: ParsedDocument, view: FeatureView, current: ReadonlyMap<string, string | null>, mine: Mine): Map<string, { feature: HostFeature; text: string | null }> {
    const out = new Map<string, { feature: HostFeature; text: string | null }>();
    const person = this.me;
    if (!person || this.documentOf(path)) return out;
    const sourceMap = sourceMapOf(type, doc, parsed);
    for (const f of this.roomFeatures()) {
      // Only what this person did here goes into their file: nothing of theirs changed here, nothing written.
      const keys = mine.get(f.id);
      if (!keys?.size) continue;
      const c = ownFile(path, f.room!.companion, person, f.room!.extension);
      const all = view.entries(f.id, person);
      const entries: { [key: string]: Json } = {};
      const removed: string[] = [];
      for (const k of keys) {
        if (k in all) entries[k] = all[k]!;
        else removed.push(k);
      }
      try {
        const text = f.room!.write({ path, type, doc, text: parsed.text, parsed, person, entries, removed, companion: current.get(c) ?? null, sourceMap, positionOf: (a) => view.positionOf(a), settings: this.settings(f.id) });
        out.set(c, { feature: f, text });
      } catch (e) {
        this.port.log(`${f.id}: could not write ${c} from the room (${(e as Error).message}); it is left as it was`);
      }
    }
    return out;
  }

  /**
   * What changing this host's person's own file for a feature (`change`, given its text as the room would write it)
   * changes of their map in the room: what it then holds otherwise, set, and what it holds no longer, removed; null where nothing
   * changes. Made with the room's anchors, as its seed is.
   */
  async ownChange(id: string, path: string, change: (text: string | null) => string | null): Promise<((type: DocumentType, doc: Node, parsed: ParsedDocument, view: FeatureView, mine: Mine) => { person: string; changes: (anchors: Anchors) => { set: { [key: string]: Json }; remove: string[] } } | null) | null> {
    const person = await this.whoAmI();
    const f = this.roomFeatures().find((x) => x.id === id);
    if (!person || !f || this.documentOf(path)) return null;
    const c = ownFile(path, f.room!.companion, person, f.room!.extension);
    const current = new Map([[c, utf8OrNull(await this.port.readPlainPath(c))]]);
    return (type, doc, parsed, view, mine) => {
      const written = this.companionTexts(path, type, doc, parsed, view, current, mine).get(c);
      const now = written ? written.text : current.get(c)!;
      const next = change(now);
      if (next === now) return null;
      const sourceMap = sourceMapOf(type, doc, parsed);
      const held = view.entries(f.id, person);
      return {
        person,
        changes: ({ anchorAt }) => {
          const [was, is] = [now, next].map((companion) => f.room!.seed({ path, type, doc, text: parsed.text, parsed, person, companion, sourceMap, anchorAt, settings: this.settings(f.id) }));
          return {
            set: Object.fromEntries(Object.entries(is!).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was![k]))),
            remove: Object.keys(held).filter((k) => k in was! && !(k in is!)),
          };
        },
      };
    };
  }

  /**
   * Write this host's person's own files from a room (the document as it was read with the room's state). A new file
   * beside a document in a space goes into that space at once, never onto the workspace's own branch. Returns the files
   * written or removed.
   */
  async writeRoom(turn: Turn, path: string, type: DocumentType, doc: Node, parsed: ParsedDocument, view: FeatureView, mine: Mine): Promise<string[]> {
    const written: string[] = [];
    const person = this.me;
    if (!person) return written;
    // The files as they are, read first; then written from the room, with nothing between.
    const current = new Map<string, string | null>();
    for (const f of this.roomFeatures()) {
      if (!mine.get(f.id)?.size || this.documentOf(path)) continue;
      const c = ownFile(path, f.room!.companion, person, f.room!.extension);
      current.set(c, utf8OrNull(await this.port.readPlainPath(c)));
    }
    for (const [c, { text }] of this.companionTexts(path, type, doc, parsed, view, current, mine)) {
      const before = current.get(c) ?? null;
      if (text === before) continue;
      if (text === null) await this.removeOwn(c);
      else {
        await this.port.writeAtomic(this.port.resolvePath(c), text);
        const space = this.port.spaceOf(path);
        if (space && this.port.spaceOf(c) === null) await this.port.commitBeside(turn, space, c, `${before === null ? 'Add' : 'Move'} ${c} with its document`);
      }
      written.push(c);
    }
    return written;
  }

  /** What the features whose files these are are called: for a commit that says nothing else of them. */
  labelsOf(paths: string[]): string[] {
    return [...new Set(paths.map((p) => [...this.loaded.values()].find((f) => documentOf(p, f.companions ?? []) !== null)?.label ?? p))];
  }

  /** Lines for an automatic commit that changed companions: what their features say of each (COMMIT_LINE). */
  describe(changes: { path: string; before: string | null; after: string | null }[]): string[] {
    const lines: string[] = [];
    const said = this.toCore(COMMIT_LINE);
    for (const ch of changes) {
      // Its companions, or the files it writes by their name (0093: a manuscript's).
      const name = ch.path.slice(ch.path.lastIndexOf('/') + 1);
      const f = [...this.loaded.values()].find((x) => documentOf(ch.path, x.companions ?? []) !== null || (x.names ?? []).some((n) => nameMatches(n, name)));
      const by = f && said.find(({ from }) => from === f.id);
      if (!by) continue;
      try {
        const line = by.value.line(ch);
        if (line) lines.push(line);
      } catch (e) {
        this.port.log(`${by.from}: a line for a commit: ${(e as Error).message}`);
      }
    }
    return lines;
  }

  // ---------------------------------------------------------------------------
  // Opening features for the workspace

  private openFeature(f: KnownFeature): void {
    const life = partLife(() => this.port.budget?.() ?? SPEND, (m) => this.port.log(`${f.id}: ${m}`));
    const entry: OpenFeature = { session: {} as WorkspacePart, bus: new HookBus(), ctx: null, made: new Map(), life, ready: Promise.resolve() };
    // Its context listens on the bus its entry has now: one that could not open is given a new one, which no one hears.
    // In the major of `kuraa.host` its manifest names (0434 §4): the newest's context, translated where it is older.
    const ctx = givenAs<WorkspaceContext>(this.served, 'kuraa.host', this.pointsOf(f.id).requires['kuraa.host'], contextFor(this, this.port, this.base, f, () => entry.bus, life));
    entry.ctx = ctx;
    this.open.set(f.id, entry);
    if (f.format === undefined) return this.makePart(f, entry, ctx);
    // What it keeps, at its format first (0417 §4): the part is made once that has finished, never meanwhile; a
    // request meanwhile waits for it.
    entry.ready = this.migrated(f, ctx).then(() => {
      if (this.open.get(f.id) === entry) this.makePart(f, entry, ctx);
    }, (e: unknown) => this.failedToOpen(f.id, entry, e));
  }

  /** What a feature with a format keeps, migrated from the format it was kept at to its own, and that one noted. */
  private async migrated(f: HostFeature, ctx: WorkspaceContext): Promise<void> {
    const file = await keptFormatFile(() => this.port.gitDir(), f.id);
    // At none only where nothing is noted: a note that cannot be read fails the opening (0832), never migrating again
    // from the first format what was migrated already, or what a newer version keeps.
    const noted = Number((JSON.parse((await readIfThere(file)) ?? '{}') as { format?: unknown }).format ?? 0);
    if (!Number.isInteger(noted) || noted < 0) throw new Error(`${file} does not say a format`);
    const from = noted;
    // Kept by a newer version than this one: left as it is, for that one.
    if (from >= f.format!) return;
    await f.migrate?.(from, ctx);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, JSON.stringify({ format: f.format }));
  }

  private makePart(f: KnownFeature, entry: OpenFeature, ctx: WorkspaceContext): void {
    // Opened as every part is (part-lifetime.ts): one written `async` taken once it comes, or closed then where it was
    // closed meanwhile (0189); a throw, its opening failed.
    void openPart<WorkspacePart>(() => f.workspace?.(ctx), {
      maker: `${f.id}: workspace()`,
      log: (m) => this.port.log(m),
      wanted: () => this.open.get(f.id) === entry,
      take: (made) => {
        entry.session = this.partOf(f, made);
      },
      failed: (e) => this.failedToOpen(f.id, entry, e),
    });
  }

  /** A part as made: its services only those named under its feature's id (0196 §5), as its points are; any other logged and left out. */
  private partOf(f: HostFeature, made: unknown): WorkspacePart {
    const given = (made as WorkspacePart | undefined) ?? {};
    // Its services by name, given as offers (0468) or as before; an offer of another major than its manifest provides, left out.
    const part: WorkspacePart = given.services ? { ...given, services: this.offered(f.id, given.services) } : given;
    const services = Object.entries(part.services ?? {});
    const stray = strayServices(f.id, part.services as { [name: string]: object } | undefined);
    if (stray.length) this.port.log(`${f.id}: the services it provides are objects, each by a name under its own id (${f.id}.…); not ${stray.map(([n]) => n).join(', ')}`);
    // A route its person part has too (0417 §8): refused, not left for the person's to shadow.
    const twice = overlapping(this.port.personRoutes?.(f.id), part.routes);
    if (twice.length) this.port.log(`${f.id}: its workspace part's routes ${twice.map(routeName).join(', ')} are its person part's too, and are left out`);
    return {
      ...part,
      ...(stray.length ? { services: Object.fromEntries(services.filter((e) => !stray.includes(e))) } : {}),
      ...(twice.length ? { routes: part.routes!.filter((r) => !twice.includes(r)) } : {}),
    };
  }

  /** A part's services by name, given as offers (0468) or by name; an offer of another major than its manifest provides, logged and left out. */
  offered(id: string, given: NonNullable<WorkspacePart['services']>): { [name: string]: object } {
    const provides = this.pointsOf(id).provides;
    const out = servicesByName(given) ?? {};
    for (const o of offersOf(given)) {
      const problem = serviceMajorProblem(o.point, provides[o.point.id]);
      if (!problem) continue;
      this.port.log(`${id}: its service ${o.point.id} is left out: ${problem}`);
      delete out[o.point.id];
    }
    return out;
  }

  /** A feature that could not open: on, saying so, but told nothing (0189), where what it listened to before failing went on being told. */
  private failedToOpen(id: string, entry: OpenFeature, e: unknown): void {
    this.port.log(`${id}: could not open (${e instanceof Error ? e.message : String(e)})`);
    if (this.open.get(id) !== entry) return;
    entry.bus = new HookBus();
    entry.life.end();
    entry.session = {};
    this.contributionListeners.delete(id);
  }

  private closeFeature(id: string): Promise<void> {
    const o = this.open.get(id);
    if (!o) return this.closing.get(id) ?? Promise.resolve();
    this.open.delete(id);
    this.contributionListeners.delete(id);
    // No round begins while it closes; what its close gives its queues is still done. Waited for no longer than the
    // limit (part-lifetime.ts): the host's closing never hangs on one (0189).
    o.life.closing();
    const closed = closePart(o.session, (why) => this.port.log(`${id}: did not close cleanly (${why})`)).finally(() => {
      // Closed: what it still has running refuses from now on (1000 K5), its listeners stopped.
      o.life.end();
      this.closing.delete(id);
    });
    this.closing.set(id, closed);
    return closed;
  }

  /** What a workspace part's context is made of with a person part's (componentBase, 0613 2G), from this workspace. */
  private readonly base: ComponentPort = {
    features: this,
    log: (m) => this.port.log(m),
    budget: () => this.port.budget?.() ?? SPEND,
    onBudget: (fn) => this.port.onBudget?.(fn) ?? (() => undefined),
    onMemoryLow: (fn) => this.port.onMemoryLow?.(fn) ?? (() => undefined),
    notifications: {
      raise: (feature, given) => this.port.notifications?.raise(feature, given, { me: this.me }),
      withdraw: (feature, key) => this.port.notifications?.withdraw(feature, key),
      over: (feature) => this.port.notifications?.over(feature),
      onAction: (feature, fn) => this.port.notifications?.onAction(feature, fn) ?? (() => undefined),
    },
    coreService: (point) => this.port.coreService(point),
    // A workspace part's on here, else a person part's (0427 §5): where it runs for this host's person, whatever this
    // workspace has on.
    partService: (point, providers) => {
      for (const x of providers) {
        const s = this.isOn(x) ? (this.open.get(x)?.session.services as { [name: string]: object } | undefined)?.[point] : undefined;
        if (s) return s;
      }
      // Not one off for you in this workspace (1000 R7).
      return this.port.personService?.(point, providers.filter((x) => this.onForYou(x)));
    },
    inUse: (id) => this.isOn(id),
    partContributes: (id) => this.port.personContributes?.(id) ?? [],
    // One made from its component's own context (contributeOpened): once for as long as that is open here.
    opened: (from, make) => {
      const o = this.open.get(from);
      if (!o?.ctx) return undefined;
      if (!o.made.has(make)) o.made.set(make, make(o.ctx as never));
      return o.made.get(make);
    },
    onContributions: (feature, fn) => {
      const set = this.contributionListeners.get(feature) ?? new Set();
      set.add(fn);
      this.contributionListeners.set(feature, set);
      return () => void set.delete(fn);
    },
    credential: async (feature, name) => (await this.port.credential?.(feature, name)) ?? null,
    onCredentialsChange: (feature, fn) => this.port.onCredentialsChange?.(feature, fn) ?? (() => undefined),
    download: (f, id) => this.port.download?.(f, id) ?? givenDownload(f, id, (m) => this.port.log(m), thisDevice().downloads),
  };

  /**
   * The name of a folder's own text (0147), as the feature on that says it says, the one chosen where several do (0417
   * §7); null for none. One that throws says nothing. The slot is one choice for both halves (1000 K10): the feature
   * used is chosen among those on whose manifests name either half's point, in their order, as the page chooses it
   * (pointsInUse.ts' folderTextFrom), so the file tree and the compile ask the same one; a half it does not fill, none.
   */
  folderText(folder: string, names: readonly string[]): string | null {
    const used = this.folderTextFrom();
    const one = used === undefined ? undefined : this.toCore(FOLDER_TEXT).find((c) => c.from === used);
    if (!one) return null;
    try {
      const name = one.value.of(folder, names);
      return typeof name === 'string' && names.includes(name) ? name : null;
    } catch (e) {
      this.port.log(`${one.from}: a folder's own text: ${(e as Error).message}`);
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Events and routes

  /**
   * Tell every feature on that something happened. Never throws: a feature cannot refuse or hold up what happened, nor
   * what another hears (1000 K10): each is told without waiting for the one before, its own handlers in turn.
   */
  async emit<E extends FeatureEvent>(event: E, payload: FeatureEvents[E]): Promise<void> {
    await Promise.all([...this.open.keys()].map((id) => this.emitTo(id, event, payload as HostEvents[E])));
  }

  /** Tell one feature: of what happened, or of its settings (`onSettings`). */
  private async emitTo<E extends keyof HostEvents>(id: string, event: E, payload: HostEvents[E]): Promise<void> {
    // Each feature its own copy (0189): one that changes what it is told (sorts `paths`, say) changes it for no other.
    await this.open.get(id)?.bus.after(event as HookEvent, structuredClone(payload)).catch((e: unknown) => this.port.log(`${id}: after ${event}: ${(e as Error).message}`));
  }

  /** The route a request to a feature's part is for (/api/features/<id>/<rest>), once its part is made; refused where none is. */
  async findRoute(id: string, method: Method, rest: string): Promise<FoundRoute> {
    if (!this.loaded.has(id)) throw new HttpError(404, `No feature "${id}" here`);
    // Off for you (1000 R7), where this host serves you alone: answered as one off for the workspace is.
    if (!this.isOn(id)) throw new HttpError(409, `${this.loaded.get(id)!.label} is off for ${this.onForAll(id) ? 'you' : 'this workspace'}`);
    await this.open.get(id)?.ready;
    const found = findRoute(this.open.get(id)?.session.routes, method, rest);
    if (!found) throw new HttpError(404, `${this.loaded.get(id)!.label} has no ${method} ${rest}`);
    return found;
  }

  /** A feature's workspace part's routes, while it is open. */
  routesOf(id: string): readonly PartRoute[] | undefined {
    return this.open.get(id)?.session.routes;
  }

  /** Every feature closed, the last opened first (1000 K10): one closes before what it uses, whose service it may still ask. */
  async close(): Promise<void> {
    this.closed = true;
    for (const id of [...this.open.keys()].reverse()) await this.closeFeature(id);
    await Promise.all([...this.closing.values()]);
  }
}

/** A route as a log names it. */
const routeName = (r: PartRoute) => `${r.def.method} ${r.def.path}`;

/** A part's services that are not one (0196 §5): not an object, or not by a name under its feature's id. */
export function strayServices(id: string, services: { [name: string]: object } | undefined): [string, object][] {
  return Object.entries(services ?? {}).filter(([name, s]) => !SERVICE_NAME.test(name) || !name.startsWith(`${id}.`) || !s || typeof s !== 'object');
}
