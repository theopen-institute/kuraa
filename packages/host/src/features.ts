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
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, readFile, rm, rmdir } from 'node:fs/promises';
import { writeAtomic } from './files.js';
import { isUtf8 } from 'node:buffer';
import { dirname, join, posix } from 'node:path';
import { documentOfFiles, HookBus, inAppFolder, sourceMapOf, WORKSPACE_BIBLIOGRAPHY, type DocumentType, type HookEvent, type ParsedDocument, type ShownText } from '@kuraa-writer/kernel';
import {
  COMPANION_SUFFIX, COMPANIONS_FILE, FEATURE_ID, FEATURES_FILE, ORDER_FILE, OWN_NAME, SERVICE_NAME, KEPT_NAME, companionFolder, contributionsTo, documentOf, extendingProblem, inUseWith, ownFile, ownerOf, pointKey, requiresLoop,
  type WorkspaceContext, type FeatureEvent, type FeatureEvents, type WorkspacePart, type OutsideLinks, type OutsideLinkView,
  type CompiledFolder, type ConvertedFile, type EditedDocument, type RenderOf, type ResolvedLinks, type FeatureHistory, type FeatureSettings, type FeatureStatus, type HostFeature, type Kept, type Json, type NewFile, type Person, type DataMessage, type DeviceDataShelf, type PublishedData,
  type Contribution, type Extending,
} from '@kuraa-writer/host-kit';
import { SLOTS_KEY, SPEND, chosenOf, offersOf, serviceMajorProblem, serviceName, servicesByName, type ServicePoint, contributionsAsNewest, givenAs, isStandardSchema, namedAs, isWorkspaceSlot, issuesSaid, slotChoicesOf, versionParts, type Budget, type FeatureHeaderFields, type FeaturePoints, type FeatureCategory, type FeatureScope, type Method, type Notice, type PointsServed, type PointVersion, type SlotChoices, type WorkspaceSlot } from '@kuraa-writer/feature-kit';
import { CREDENTIAL_NAME, DOWNLOAD_ID, HOST_PATTERN } from '@kuraa-writer/host-kit';
import { BACKUPS, COMMIT_LINE, COMPILE_FOLDER, DRAFT_TEXT, FOLDER_TEXT, NEW_DOCUMENT, OUTSIDE_LINKS, RENDER_LINKS, SEND_BACK, type BackupKind, type BroughtExportStyle, type OtherWorkspaces, type ContributionPoint, type GivenCredential, type MemoryLevel, type PartRoute } from '@kuraa-writer/host-kit';
import type { FeatureSeed, FeatureView } from '@kuraa-writer/session/server';
import type { Node } from 'prosemirror-model';
import { z } from 'zod';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './errors.js';
import { CORE_POINTS, manifestSchema, scopeOf, scopeProblem, serves, type Manifest } from './manifest-schema.js';
import { featureCacheDir } from './computer-cache.js';
import { stable } from './featureFiles.js';
import { findRoute, overlapping, type FoundRoute } from './feature-routes.js';
import { partScheduler, type PartScheduler } from './scheduler.js';
import { FORMAT_FILE, coreKnows, coreWritten } from './workspaceFormat.js';
import { checkedFetch, type NetworkRule } from './network.js';
import { givenDownload } from './render-downloads.js';

/**
 * The core's own files in .kuraa/ (0189): what is on, its suffixes, what the workspace's files must be read by, its
 * name, what runs, its bibliography. No feature writes one, whatever it declares or a name of its matches.
 */
const CORE_FILES = [FEATURES_FILE, COMPANIONS_FILE, FORMAT_FILE, '.kuraa/workspace.json', '.kuraa/run.json', WORKSPACE_BIBLIOGRAPHY];

/**
 * A path a feature gives, as the host takes it (resolvePath): slashes forward, none first, `.` and `..` worked out, so
 * what is checked is what is written (0189: `x/../.kuraa/features.json` is .kuraa/features.json). Null where it leaves
 * the workspace, or names none of its files.
 */
export function featurePath(path: string): string | null {
  const p = posix.normalize(path.replace(/\\/g, '/').replace(/^\/+/, '')).replace(/\/+$/, '');
  return p === '' || p === '.' || p === '..' || p.startsWith('../') ? null : p;
}

/** A path as a folder whose names ignore case, or drop dots and spaces at their end (macOS, Windows), takes it. */
const asStored = (path: string) => path.split('/').map((part) => part.toLowerCase().replace(/[. ]+$/, '')).join('/');
const CORE_STORED = new Set(CORE_FILES.map(asStored));

/** What the host gives this module: as little of itself as it needs. */
export interface FeaturePort {
  log(message: string): void;
  /** What the device may spend now (0389); spending where absent. */
  budget?(): Budget;
  /** Told when it changes, until the host closes. */
  onBudget?(fn: (b: Budget) => void): () => void;
  /** Told when memory is short on the device (0401), until the host closes. */
  onMemoryLow?(fn: (level: MemoryLevel) => void): () => void;
  /** The person told something while Kuraa is not in front (0391); none said where absent. */
  notice?(n: Notice): void;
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
  /** Whether this is a notes workspace, opened as one (0601 §2): then this host knows, and writes, its kind's name. */
  notes?(): boolean;
  serial<T>(fn: () => Promise<T>): Promise<T>;
  requireWritable(): Promise<void>;
  /** `.kuraa/format.json` made to require what the features on now write (0208). Inside serial(). */
  ensureFormat(): Promise<void>;
  resolvePath(path: string): string;
  writeAtomic(abs: string, text: string): Promise<void>;
  commitPaths(paths: string[], message: string, coAuthors?: Person[]): Promise<string | null>;
  commitIntoSpace(id: string, paths: string[], message: string): Promise<string | null>;
  spaceOf(path: string): string | null;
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
  otherStyles?: OtherWorkspaces;
  /** Whether a file is one shown as it is (0198: a PDF): no document type claims it, and a shown type does. */
  isShown(path: string): boolean;
  /** A file shown as it is as text, where its format reads one (0213), read on this device and kept. */
  shownText(path: string): Promise<ShownText | null>;
  /** The workspace's history, read only (0125). */
  history: FeatureHistory;
  /** Documents changed in their rooms here since their last commit, and by whom (0125). */
  edited(): Promise<EditedDocument[]>;
  /** The repository's own folder (.git), where what features keep on this device is kept (0125). */
  gitDir(): Promise<string>;
  /** Tell the clients of rooms: those of `path`, or every one. */
  tell(feature: string, message: Json, path: string | null): void;
  /** Whether a document's room is open here (its companions are then the room's to write). */
  roomOpen(path: string): boolean;
  /** This host's person: their identity ID, whose own files it writes; null until there is one. */
  person(): Promise<string | null>;
  /** A file converted into Markdown by a renderer that converts its kind (0116). */
  convert(name: string, bytes: Uint8Array, o?: { comments?: boolean }): Promise<ConvertedFile>;
  /** New files, all or none, committed together (0116). */
  create(files: NewFile[], o: { message: string; by?: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /** A folder's files made these, in one commit (0471, step 4); checked as the feature may before. */
  replaceFolder(folder: string, files: NewFile[], o: { message: string; by: Person | null }): Promise<{ created: string[]; skipped: { path: string; why: string }[] }>;
  /** Fields of a document's header set as the core sets them (its room's edits first, the room told); whether anything changed. Call inside serial(). */
  setHeader(path: string, fields: Record<string, unknown>): Promise<boolean>;
  /** A file or folder renamed or moved as the file tree does it (file-moves.ts, 0465): its commit. */
  renameFile(from: string, to: string, o: { title?: string; message?: string; by: Person | null }): Promise<string | null>;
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

/** A shelf whose listeners a feature added are stopped as it closes, whether it stops them or not. */
function trackedShelf(shelf: DeviceDataShelf, stops: (() => void)[]): DeviceDataShelf {
  const tracked = <A extends unknown[]>(add: (...a: A) => () => void) => (...a: A) => {
    const stop = add(...a);
    stops.push(stop);
    return stop;
  };
  return {
    id: shelf.id,
    publish: (files) => shelf.publish(files),
    mine: () => shelf.mine(),
    others: () => shelf.others(),
    read: (oids) => shelf.read(oids),
    members: () => shelf.members(),
    send: (message, path) => shelf.send(message, path),
    sendTo: (device, message) => shelf.sendTo(device, message),
    onOpened: tracked((fn: (device: string, path: string) => void) => shelf.onOpened(fn)),
    onTaken: tracked((fn: (d: PublishedData) => void) => shelf.onTaken(fn)),
    onGone: tracked((fn: (key: string) => void) => shelf.onGone(fn)),
    onReady: tracked((fn: () => void) => shelf.onReady(fn)),
    onMessage: tracked((fn: (from: string, m: DataMessage) => void) => shelf.onMessage(fn)),
    onDisconnected: tracked((fn: (key: string) => void) => shelf.onDisconnected(fn)),
  };
}

/** A file's name against a name a feature writes, where `*` is any characters but `/` (0090). */
export function nameMatches(pattern: string, name: string): boolean {
  if (!pattern.includes('*')) return pattern === name;
  const re = new RegExp(`^${pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`);
  return re.test(name);
}

/** A workspace path against one a feature declares it keeps (`files`): each part by nameMatches (0586: `.kuraa/shapes/*.yml`). */
export function pathMatches(pattern: string, path: string): boolean {
  if (!pattern.includes('*')) return pattern === path;
  const want = pattern.split('/');
  const got = path.split('/');
  return want.length === got.length && want.every((p, i) => nameMatches(p, got[i]!));
}

/** A function, as the contract has one: what it is said in `error` if not. */
const fn = (error: string) => z.custom<(...args: never[]) => unknown>((v) => typeof v === 'function', { error });

/**
 * One feature's own shape, as the contract says it (0162): each message what follows the feature's name, said as
 * `the feature "marks"` (or `a feature`, without a good id). What depends on other features (an id or a suffix
 * taken) is checked by checkFeatures; what requires what, by its manifest (0403).
 */
const notFeature = { error: ' is not a Kuraa feature: it should be made with defineHost().' };
const idIs = { error: " needs an id of lower-case letters, digits and dashes, starting with a letter (from elsewhere: its publisher's, a dot, and its own, as acme.wordcloud)." };
const namesAre = { error: ': the names of files it writes are plain file names (no folders, not @ files).' };
const suffixIs = { error: (iss: { input?: unknown }) => `: "${String(iss.input)}" is not a companion suffix (a dot, then letters, digits, dots and dashes).` };
const roomNeeds = ': its room needs seed() and write().';
const extensionIs = { error: ': its room\'s files need an extension (".json").' };
/**
 * The core's points, its shell's (0417 §1: `shell.surfaces`), the ⋯ menu's foot and the views of shown files' (offered
 * under their own names: `editor.footer`, `shown.places`) and the device's, which no feature provides (0403): checked as
 * a component loads, and on the page. The editor's own (`editor.plugins`, `editor.embed`, …) are its component's (0423
 * step 4), a feature's points as any other's.
 */
const isCorePoint = (point: string, served: PointsServed) => point in served.offered || /^(kuraa|shell|shown|platform)\./.test(point);
const formatAt = { error: ': the format of what it keeps (format) is a whole number from 1.' };
const deviceDataIs = { error: ': its device data (deviceData) says the most bytes a device’s may hold, a whole number above 0 ({ maxBytes }).' };
const credentialIs = { error: ': each of its credentials (credentials) has a name (lower-case letters, digits and dashes), a label for what is entered, and check().' };
const credentialSeatIs = { error: ': a credential\'s seat (seat) is true or false: whether a seat on a server may keep it (0427 §5).' };
const downloadIs = { error: ': each of its downloads (downloads) has an id (lower-case letters, digits and dashes), a label, a description, a version, the bytes it downloads (downloadBytes), and present(), fetch() and remove().' };
const credentialHostsAre = { error: ': a credential\'s hosts (hosts) are host names in lower case, `*.` before one for any below it.' };
export const FeatureShape = z.looseObject({
  // The version it was written for is its manifest's (0403), checked as its package is loaded: nothing in it says one.
  id: z.string(idIs).regex(FEATURE_ID, idIs),
  names: z.array(z.string(namesAre).regex(/^(?!@)(?!\.\.?$)[^/]+$/, namesAre), namesAre).optional(),
  companions: z.array(z.string(suffixIs).regex(COMPANION_SUFFIX, suffixIs), suffixIs).optional(),
  room: z.looseObject({
    companion: z.unknown().optional(),
    extension: z.string(extensionIs).regex(/^\.[A-Za-z0-9][A-Za-z0-9._-]{0,20}$/, extensionIs),
    seed: fn(roomNeeds),
    write: fn(roomNeeds),
  }, { error: roomNeeds }).optional(),
  workspace: fn(': its part for a workspace (workspace) is a function of its context.').optional(),
  person: fn(': its part for the person (person) is a function of their context.').optional(),
  format: z.number(formatAt).int(formatAt).positive(formatAt).optional(),
  migrate: fn(': what it does with what it kept at an older format (migrate) is a function.').optional(),
  // What its settings are (0417 §4): a schema that speaks Standard Schema, as a route's body is.
  settings: z.custom((v) => isStandardSchema(v), { error: ': its settings (settings) are a schema that speaks Standard Schema (zod, valibot, arktype).' }).optional(),
  deviceData: z.object({ maxBytes: z.number(deviceDataIs).int(deviceDataIs).positive(deviceDataIs) }, deviceDataIs).optional(),
  // What it asks the person for (0417's credentials step), declared as a device declares one.
  credentials: z.array(z.looseObject({
    name: z.string(credentialIs).regex(CREDENTIAL_NAME, credentialIs),
    label: z.string(credentialIs).min(1, credentialIs),
    check: fn(credentialIs.error),
    hosts: z.array(z.string(credentialHostsAre).regex(HOST_PATTERN, credentialHostsAre), credentialHostsAre).optional(),
    seat: z.boolean(credentialSeatIs).optional(),
  }, credentialIs), credentialIs).optional(),
  // What it fetches when first needed (0427 §5), declared as a renderer declares one (0135).
  downloads: z.array(z.looseObject({
    id: z.string(downloadIs).regex(DOWNLOAD_ID, downloadIs),
    label: z.string(downloadIs).min(1, downloadIs),
    description: z.string(downloadIs),
    version: z.string(downloadIs).min(1, downloadIs),
    downloadBytes: z.number(downloadIs).nonnegative(downloadIs),
    present: fn(downloadIs.error),
    fetch: fn(downloadIs.error),
    remove: fn(downloadIs.error),
    // Files of it pages may load (0475: kuraa.host.downloads 1.1).
    served: fn(downloadIs.error).optional(),
  }, downloadIs), downloadIs).optional(),
}, notFeature).superRefine((f, ctx) => {
  if (f.migrate && f.format === undefined) ctx.addIssue({ code: 'custom', message: ': it migrates what it kept (migrate) but says no format (format).' });
  const twice = (f.credentials ?? []).map((c) => c.name).find((n, i, all) => all.indexOf(n) !== i);
  if (twice) ctx.addIssue({ code: 'custom', message: `: it declares two credentials called "${twice}".` });
  const twiceFetched = (f.downloads ?? []).map((d) => d.id).find((n, i, all) => all.indexOf(n) !== i);
  if (twiceFetched) ctx.addIssue({ code: 'custom', message: `: it declares two downloads called "${twiceFetched}".` });
  if (f.room && !(f.companions ?? []).includes(f.room.companion as string)) ctx.addIssue({ code: 'custom', message: `: its room is kept in "${String(f.room.companion)}", which is not one of its companions.` });
  // Contributions to points (0146); its own points its manifest says (0403).
  const problem = extendingProblem(f as unknown as HostFeature);
  if (problem) ctx.addIssue({ code: 'custom', message: `: ${problem}.` });
});

/** The points that left `kuraa.host` at 6.0 (0434 §5), each given only to a feature whose manifest names it. */
export const KURAA_HOST_PERSON = 'kuraa.host.person';
export const KURAA_HOST_CREDENTIALS = 'kuraa.host.credentials';
export const KURAA_HOST_DOWNLOADS = 'kuraa.host.downloads';

/** What a host half declares of them, by its member, and its point. */
const HOST_SPLIT = { person: KURAA_HOST_PERSON, credentials: KURAA_HOST_CREDENTIALS, downloads: KURAA_HOST_DOWNLOADS } as const;
/** Each, as the log says it. */
const HOST_SPLIT_SAID: { readonly [member in keyof typeof HOST_SPLIT]: string } = { person: 'part for you (person)', credentials: 'credentials', downloads: 'downloads' };

/**
 * A feature as the host has it: named for people, by its manifest (0417 §4), or by its id where none says; switched on
 * where its manifest's `scope` says (0417 §10), for a workspace where none says.
 */
export type KnownFeature = HostFeature & { label: string; description?: string; onByDefault?: boolean; scope: FeatureScope; category?: FeatureCategory };

/**
 * The features a host has, from what it is given (0417 §4): each host half, named for people by its component's manifest
 * (`label`, `description`, `onByDefault`, `category`, the manifest's where it says them), and each feature a manifest brings with a
 * page half alone, known by its manifest. A host half given without a manifest (a test's) is named by its id, off by
 * default.
 */
export function knownFeatures(features: readonly HostFeature[] = [], manifests: readonly unknown[] = []): KnownFeature[] {
  const named = new Map<string, Manifest>();
  for (const m of manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (parsed.success) for (const id of parsed.data.brings?.features ?? []) named.set(id, parsed.data);
  }
  const said = (m: Manifest | undefined, half?: HostFeature) => ({
    ...(m?.label !== undefined ? { label: m.label } : {}),
    ...(m?.description !== undefined ? { description: m.description } : {}),
    ...(m?.onByDefault !== undefined ? { onByDefault: m.onByDefault } : {}),
    ...(m?.category !== undefined ? { category: m.category } : {}),
    // Where it says none, a person's (0592), unless what it keeps is the workspace's; a host half with no manifest, a test's, a workspace's.
    scope: scopeOf(m?.scope, half, m !== undefined),
  });
  const halves = new Map(features.map((f): [string, KnownFeature] => [f.id, { ...f, label: f.id, ...said(named.get(f.id), f) }]));
  // In the manifests' order (the order components are listed), each a host half or, with none, its manifest's alone;
  // then any host half given without a manifest.
  const out: KnownFeature[] = [];
  for (const [id, m] of named) {
    const half = halves.get(id);
    if (half) out.push(half);
    else if (m.host === undefined) out.push({ id, label: m.label ?? id, ...said(m) });
  }
  return [...out, ...[...halves.values()].filter((f) => !named.has(f.id))];
}

/** Check features handed to the host against the contract: refused, saying why. */
export function checkFeatures(list: unknown[]): HostFeature[] {
  const seen = new Set<string>();
  const suffixes = new Map<string, string>();
  const checked = list.map((entry) => {
    const f = entry as Partial<HostFeature> | null;
    const from = typeof f?.id === 'string' ? `the feature "${f.id}"` : 'a feature';
    const r = FeatureShape.safeParse(entry);
    if (!r.success) throw new Error(`${from}${r.error.issues[0]?.message ?? notFeature.error}`);
    const { id, companions = [] } = r.data;
    if (seen.has(id)) throw new Error(`Two features are called "${id}".`);
    seen.add(id);
    for (const s of companions as string[]) {
      const other = suffixes.get(s);
      if (other) throw new Error(`${from}: the companion suffix "${s}" is the feature "${other}"'s already.`);
      suffixes.set(s, id);
    }
    return entry as HostFeature;
  });
  return checked;
}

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

/** One entry of .kuraa/features.json. */
type Entry = { on?: boolean } & FeatureSettings;

/** Each feature's entry in .kuraa/features.json, by its id: what is not one (the slots, `$slots`) passed over. */
const entriesOf = (raw: Record<string, unknown>): Record<string, Entry> =>
  Object.fromEntries(Object.entries(raw).filter(([id, e]) => FEATURE_ID.test(id) && isObject(e))) as Record<string, Entry>;

/** What each of a workspace's slots does, in words, for the commit that chooses it (0417 §7). */
const SLOT_WORDS: { readonly [slot in WorkspaceSlot]: string } = {
  citing: 'citing',
  search: 'the workspace’s search',
  openLink: 'following links',
  folderText: 'a folder’s text',
  compileFolder: 'compiling folders',
  sendBack: 'sending back what is beside an import',
  draftText: 'a new document’s text',
  renderLinks: 'links in what is rendered',
};

/** A promise, or anything that answers later as one does. */
const isThenable = (v: unknown): v is PromiseLike<unknown> => !!v && (typeof v === 'object' || typeof v === 'function') && typeof (v as { then?: unknown }).then === 'function';

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A file's text, if it is a plain file (never through a link) holding UTF-8; else null. */
async function readPlain(abs: string, maxBytes = Infinity): Promise<string | null> {
  const bytes = await readPlainBytes(abs, maxBytes);
  return bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
}

/** A file's bytes, if it is a plain file (never through a link) no larger than `maxBytes`; else null. */
async function readPlainBytes(abs: string, maxBytes = Infinity): Promise<Buffer | null> {
  let fh;
  try {
    fh = await open(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  } catch {
    return null;
  }
  try {
    const st = await fh.stat();
    if (!st.isFile() || st.size > maxBytes) return null;
    return await fh.readFile();
  } finally {
    await fh.close();
  }
}

/** Whether anything is at a path: a file of any kind, a folder, a link. */
async function present(abs: string): Promise<boolean> {
  try {
    await lstat(abs);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || (e as NodeJS.ErrnoException).code === 'ENOTDIR') return false;
    throw e;
  }
}

/**
 * A file a feature's workspace part keeps on this device (0125, 0417 §4: `kept`): .git/kuraa/features/<id>/<name>.json,
 * never synced or committed. `write` and `setJson` through a file beside it, renamed into place.
 */
export function keptInWorkspace(id: string, gitDir: () => Promise<string>, name: string): Kept {
  if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept by ${id} (${KEPT_NAME})`);
  const file = async () => join(await gitDir(), 'kuraa', 'features', id, `${name}.json`);
  return keptAs({
    read: async () => readFile(await file(), 'utf8').catch(() => null),
    write: async (text) => {
      const at = await file();
      await mkdir(dirname(at), { recursive: true });
      await writeAtomic(at, text);
    },
    remove: async () => rm(await file(), { force: true }),
  });
}

/** A kept file read and written as text, given JSON too (Kept). */
export function keptAs(text: Pick<Kept, 'read' | 'write' | 'remove'>): Kept {
  return {
    ...text,
    json: async () => {
      const t = await text.read();
      if (t === null) return null;
      try {
        return JSON.parse(t) as Json;
      } catch {
        return null;
      }
    },
    setJson: (value) => text.write(JSON.stringify(value)),
  };
}

/** The format a feature's workspace part last kept what it keeps at (HostFeature.format), beside it, in no name a part may take. */
const keptFormatFile = async (gitDir: () => Promise<string>, id: string) => join(await gitDir(), 'kuraa', 'features', id, '_format.json');

/** A feature open for the workspace: its part, the bus it listens on, its context, and contributions made from it (contributeOpened). */
interface OpenFeature {
  session: WorkspacePart;
  bus: HookBus;
  ctx: WorkspaceContext | null;
  made: Map<(ctx: never) => unknown, unknown>;
  /** How to stop what it listens to beyond its bus (its device data's), as it closes. */
  stops: (() => void)[];
  /** Its clocks and queues (`every`, `serial`): rounds stopped as it begins to close, queues closed once it has. */
  sched: PartScheduler;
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
    for (const f of knownFeatures(features, manifests)) this.loaded.set(f.id, f);
    // Each host half as its scope allows (0417 §10): refused, saying why, as checkFeatures refuses one.
    for (const f of features) {
      const problem = scopeProblem(f, this.loaded.get(f.id)!.scope);
      if (problem) throw new Error(`the feature "${f.id}"${problem}`);
    }
    for (const m of manifests) {
      const parsed = manifestSchema.safeParse(m);
      if (!parsed.success) throw new Error(`A manifest given the host is not one: ${parsed.error.issues[0]?.message ?? 'unreadable'}.`);
      const v = parsed.data;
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
   * In use for the person (0427 §2): on for the host, and every feature it requires too (0403 step 3b: a provider is
   * off while its broker is), whatever a workspace says: what its person part runs by.
   */
  onForPerson(id: string): boolean {
    return inUseWith(id, (x) => this.onForHost(x), (x) => this.requiredFeatures(x));
  }

  /** On for the workspace, here: the host has it on, and the workspace too. */
  /**
   * A folder joined into one document to render (0126), by the feature on that compiles folders, the one the workspace
   * chose where several do (0417 §7); a string says why not.
   */
  async compileFolder(folder: string, request: Json, format: string): Promise<CompiledFolder | string> {
    const one = this.slotted('compileFolder', this.toCore(COMPILE_FOLDER));
    if (one) return one.value.compile(folder, request, format);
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
    const go = async (): Promise<'sent' | 'same' | 'open' | 'none'> => {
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
      if (text !== null && before === null && space && this.port.spaceOf(path) !== space) await this.port.commitIntoSpace(space, [path], message);
      else await this.port.commitPaths([path], message);
      return 'sent';
    };
    // In its turn, as a feature's own write is (0189): a room opened meanwhile would seed from the file as it was.
    return this.port.serial(go);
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

  /** What a draft begins with (0211: its folder's template), as the feature in use that gives it says, the one chosen where several do (0417 §7); null for none. */
  async draftText(path: string): Promise<string | null> {
    const one = this.slotted('draftText', this.toCore(DRAFT_TEXT));
    if (!one) return null;
    try {
      const text = (await one.value.text(path)) as unknown;
      return typeof text === 'string' ? text : null;
    } catch (e) {
      this.port.log(`${one.from}: the text the new document ${path} begins with: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * The kinds of personal backup the features loaded here describe (0422, `kuraa.backup-kinds`), each by its key
   * (`<feature>.<id>`), with the feature's id and whether it is on by default: whether it is on for the person is
   * theirs to say (a person's feature), which the caller reads. A kind whose id is not one, or given twice, is passed over.
   */
  backupKinds(): { key: string; feature: string; onByDefault: boolean; kind: BackupKind }[] {
    const out: { key: string; feature: string; onByDefault: boolean; kind: BackupKind }[] = [];
    for (const { from, value } of this.toCore(BACKUPS)) {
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
   * an older major still served, wrapped into the newest's contract (0434 §4). Not guarded: each caller says what a
   * failure is.
   */
  toCore<T>(point: ContributionPoint<T>): { from: string; value: T }[] {
    const out: { from: string; value: T }[] = [];
    for (const f of this.loaded.values()) {
      if (!this.isOn(f.id) || !this.names(f.id, point.id)) continue;
      const session = this.open.get(f.id)?.session;
      // One written for an older major still served, wrapped into the newest's contract (0434 §4).
      for (const c of contributionsAsNewest(this.served, [...(f.contributes ?? []), ...(session?.contributes ?? []), ...(this.port.personContributes?.(f.id) ?? [])])) {
        if (c.point.id === point.id && c.point.version === point.version && !c.opened) out.push({ from: f.id, value: c.contribution as T });
      }
    }
    return out;
  }

  /**
   * The one contribution a slot of the core's takes (0417 §7): the feature the workspace chose, where it is in use and
   * contributes; else the first (Kuraa's own, listed first). The same on every device, as the choice is the workspace's.
   */
  private slotted<T>(slot: WorkspaceSlot, from: { from: string; value: T }[]): { from: string; value: T } | undefined {
    return chosenOf(from, this.slots[slot], (c) => c.from);
  }

  /** On here: for the host and the workspace, and every feature it requires is on too (0146). */
  isOn(id: string): boolean {
    return inUseWith(id, (x) => this.onForHost(x) && this.onForWorkspace(x), (x) => this.requiredFeatures(x));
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
    if (!(await this.port.canWrite(FEATURES_FILE))) throw new NotAllowed(`Only someone who may change ${FEATURES_FILE} chooses what does what for this workspace`);
    await this.port.serial(async () => {
      await this.port.requireWritable();
      const raw = await this.readRaw();
      if (!raw) throw new HttpError(409, `${FEATURES_FILE} is not valid JSON (it may hold a merge's conflict markers): mend it, then try again`);
      const slots = slotChoicesOf(raw[SLOTS_KEY], isWorkspaceSlot);
      if (slots[slot] === (feature ?? undefined)) return;
      if (feature === null) delete slots[slot];
      else slots[slot] = feature;
      if (Object.keys(slots).length) raw[SLOTS_KEY] = slots;
      else delete raw[SLOTS_KEY];
      await this.port.writeAtomic(this.port.resolvePath(FEATURES_FILE), stable(raw));
      const label = feature === null ? 'Kuraa’s own' : this.loaded.get(feature)?.label ?? feature;
      await this.port.commitPaths([FEATURES_FILE], `Choose ${label} for ${SLOT_WORDS[slot]}`, creditFor(by));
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
    const raw = await this.readRaw();
    const recorded = await this.readRecorded();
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
   * What .kuraa/features.json says, whole ({} where there is none): each feature's entry by its id, and the workspace's
   * slots (`$slots`); null where it is not JSON, said in the log.
   */
  private async readRaw(): Promise<Record<string, unknown> | null> {
    const text = await readPlain(this.port.resolvePath(FEATURES_FILE));
    if (text === null) return {};
    try {
      const v = JSON.parse(text) as unknown;
      if (!isObject(v)) throw new Error('not an object');
      return v;
    } catch {
      this.port.log(`${FEATURES_FILE} is not valid JSON: features stay as they were last read until it is mended`);
      return null;
    }
  }

  /** The suffixes .kuraa/companions.json records ([] where there is none); null where it is not JSON. */
  private async readRecorded(): Promise<string[] | null> {
    const text = await readPlain(this.port.resolvePath(COMPANIONS_FILE));
    if (text === null) return [];
    try {
      const v = JSON.parse(text) as { suffixes?: unknown };
      return Array.isArray(v.suffixes) ? v.suffixes.filter((s): s is string => typeof s === 'string' && COMPANION_SUFFIX.test(s)) : [];
    } catch {
      this.port.log(`${COMPANIONS_FILE} is not valid JSON: the suffixes last read are kept until it is mended`);
      return null;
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
    if (f.scope === 'device' || (f.scope === 'person' && change.on !== undefined)) throw new HttpError(409, `${f.label} is switched on ${f.scope === 'person' ? 'for each person, in Settings › Components, in the You tab' : 'for each device, in Settings › Host'}, not for a workspace`);
    const switched = f.scope === 'workspace';
    if (!(await this.port.canWrite(FEATURES_FILE))) throw new NotAllowed(`Only someone who may change ${FEATURES_FILE} turns features on and off for this workspace`);
    await this.port.serial(async () => {
      await this.port.requireWritable();
      // Never written over while it is not JSON: everyone else's choices are in it, to be mended, not lost.
      const raw = await this.readRaw();
      if (!raw) throw new HttpError(409, `${FEATURES_FILE} is not valid JSON (it may hold a merge's conflict markers): mend it, then try again`);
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
      const recorded = await this.readRecorded();
      if (!recorded) throw new HttpError(409, `${COMPANIONS_FILE} is not valid JSON (it may hold a merge's conflict markers): mend it, then try again`);
      // Suffixes are only ever added: those recorded, and this feature's once it is on.
      const suffixes = [...new Set([...recorded, ...(on ? f.companions ?? [] : [])])].sort();
      const paths = [FEATURES_FILE];
      await this.port.writeAtomic(this.port.resolvePath(FEATURES_FILE), stable(entries));
      if (stable({ suffixes }) !== stable({ suffixes: recorded })) {
        await this.port.writeAtomic(this.port.resolvePath(COMPANIONS_FILE), stable({ suffixes }));
        paths.push(COMPANIONS_FILE);
      }
      const what = change.on === undefined ? `Change the settings of ${f.label}` : `${change.on ? 'Turn on' : 'Turn off'} ${f.label}`;
      await this.port.commitPaths(paths, what, creditFor(by));
    });
    await this.refresh();
    // A feature turned on may write what its versions from before would misread (0208).
    if (change.on) await this.port.serial(() => this.port.ensureFormat());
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
      on: this.isOn(f.id),
      host: this.onForHost(f.id),
      workspace: this.onForWorkspace(f.id),
      ...(f.scope !== 'workspace' ? { scope: f.scope } : {}),
      ...(f.category !== undefined ? { category: f.category } : {}),
      ...(f.onByDefault !== undefined ? { onByDefault: f.onByDefault } : {}),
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

  /** What a feature's `fetch` is checked against (0417 §9), read as it is called. */
  networkRule(id: string): NetworkRule {
    return { id, may: () => this.pointsOf(id).may.includes('network'), hosts: () => this.hostsOf(id) };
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
   * §4), the notes kind only where it opened the workspace as one (0601).
   */
  knowsFormat(name: string): boolean {
    return coreKnows(name, this.port.notes?.() ?? false);
  }

  /** The names this host may write into the workspace: the core's, the notes kind only in a notes workspace. */
  formatWritten(): string[] {
    return coreWritten(this.port.notes?.() ?? false);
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
      companions.set(f.id, kept && c in kept ? kept[c]! : await readPlain(this.port.resolvePath(c)));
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
   * Write this host's person's own files from a room (call inside serial(), with
   * the document as it was read with the room's state). A new file beside a
   * document in a space goes into that space at once, never onto the
   * workspace's own branch. Returns the files written or removed.
   */
  async writeRoom(path: string, type: DocumentType, doc: Node, parsed: ParsedDocument, view: FeatureView, mine: Mine): Promise<string[]> {
    const written: string[] = [];
    const person = this.me;
    if (!person) return written;
    // The files as they are, read first; then written from the room, with nothing between.
    const current = new Map<string, string | null>();
    for (const f of this.roomFeatures()) {
      if (!mine.get(f.id)?.size || this.documentOf(path)) continue;
      const c = ownFile(path, f.room!.companion, person, f.room!.extension);
      current.set(c, await readPlain(this.port.resolvePath(c)));
    }
    for (const [c, { text }] of this.companionTexts(path, type, doc, parsed, view, current, mine)) {
      const before = current.get(c) ?? null;
      if (text === before) continue;
      if (text === null) await this.removeOwn(c);
      else {
        await this.port.writeAtomic(this.port.resolvePath(c), text);
        const space = this.port.spaceOf(path);
        if (before === null && space && this.port.spaceOf(c) !== space) await this.port.commitIntoSpace(space, [c], `Add ${c} with its document`);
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
    const sched = partScheduler(() => this.port.budget?.() ?? SPEND, (m) => this.port.log(`${f.id}: ${m}`));
    const entry: OpenFeature = { session: {} as WorkspacePart, bus: new HookBus(), ctx: null, made: new Map(), stops: [], sched, ready: Promise.resolve() };
    // Its context listens on the bus its entry has now: one that could not open is given a new one, which no one hears.
    // In the major of `kuraa.host` its manifest names (0434 §4): the newest's context, translated where it is older.
    const ctx = givenAs<WorkspaceContext>(this.served, 'kuraa.host', this.pointsOf(f.id).requires['kuraa.host'], this.contextFor(f, () => entry.bus, sched, entry.stops));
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
    const noted = Number((JSON.parse((await readFile(file, 'utf8').catch(() => null)) ?? '{}') as { format?: unknown }).format ?? 0);
    const from = Number.isInteger(noted) && noted >= 0 ? noted : 0;
    // Kept by a newer version than this one: left as it is, for that one.
    if (from >= f.format!) return;
    await f.migrate?.(from, ctx);
    await mkdir(dirname(file), { recursive: true });
    await writeAtomic(file, JSON.stringify({ format: f.format }));
  }

  private makePart(f: KnownFeature, entry: OpenFeature, ctx: WorkspaceContext): void {
    try {
      const made = f.workspace?.(ctx) as unknown;
      if (isThenable(made)) {
        // Written `async` (0189): its part taken once it comes, said so, where before it had no routes and was never closed.
        this.port.log(`${f.id}: workspace() answered later (a promise); a feature's workspace() gives its part at once, and starts what takes longer from there. Taken once it comes`);
        made.then((session) => {
          if (this.open.get(f.id) === entry) entry.session = this.partOf(f, session);
          // Closed before it came: closed now.
          else void Promise.resolve((session as WorkspacePart | undefined)?.close?.()).catch(() => undefined);
        }, (e: unknown) => this.failedToOpen(f.id, entry, e));
      } else entry.session = this.partOf(f, made);
    } catch (e) {
      this.failedToOpen(f.id, entry, e);
    }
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
    for (const stop of entry.stops.splice(0)) stop();
    entry.sched.end();
    entry.session = {};
    this.contributionListeners.delete(id);
  }

  /** How long a feature is waited for as it closes (0189): the host's closing never hangs on one. */
  static closeMs = 10_000;

  private closeFeature(id: string): Promise<void> {
    const o = this.open.get(id);
    if (!o) return this.closing.get(id) ?? Promise.resolve();
    this.open.delete(id);
    this.contributionListeners.delete(id);
    const closed = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          Promise.resolve().then(() => {
            // No round begins while it closes; what its close gives its queues is still done.
            o.sched.stopRounds();
            return o.session.close?.();
          }),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`still closing after ${HostFeatures.closeMs / 1000}s: no longer waited for`)), HostFeatures.closeMs);
          }),
        ]);
      } catch (e) {
        this.port.log(`${id}: did not close cleanly (${(e as Error).message})`);
      } finally {
        clearTimeout(timer);
        for (const stop of o.stops.splice(0)) stop();
        o.sched.end();
        this.closing.delete(id);
      }
    })();
    this.closing.set(id, closed);
    return closed;
  }

  private contextFor(f: KnownFeature, busOf: () => HookBus, sched: PartScheduler, stops: (() => void)[] = []): WorkspaceContext {
    /** A workspace path a feature names, to rename or delete (0465): refused where it is none, the repository's, or the core's own. */
    const workspaceFile = (given: string) => {
      const p = featurePath(given);
      if (p === null) throw new HttpError(400, `${given} is not a file in the workspace`);
      if (/^\.git(\/|$)/.test(p) || CORE_STORED.has(asStored(p)) || inAppFolder(p)) throw new HttpError(403, `${f.label} may not change ${p}`);
      return p;
    };
    // What it may do (0417 §9), as its manifest says: anything else refused, saying which entry it needs.
    const may = (entry: string, doing: string) => {
      if (!this.pointsOf(f.id).may.includes(entry)) throw new NotAllowed(`The feature ${f.id} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
    };
    // Its own: this host's person's own files beside documents, and the files it declares.
    // Its own: called with a path as featurePath gives it, checked as the host will write it.
    const own = (path: string) => {
      const doc = documentOf(path, f.companions ?? []);
      if (doc !== null) return this.me && ownerOf(path) === this.me ? { doc } : null;
      // Never the core's (its files in .kuraa/, a folder's order), nor what is kept beside a document by any other
      // feature, whatever it declares or a name of its matches (0189: `*.json`).
      const stored = asStored(path);
      if (CORE_STORED.has(stored) || stored.slice(stored.lastIndexOf('/') + 1) === asStored(ORDER_FILE) || this.documentOf(path) !== null) return null;
      if ((f.files?.(this.settings(f.id)) ?? []).some((p) => pathMatches(p, path))) return { doc: null };
      // A file by its name, wherever it is (0088).
      const name = path.slice(path.lastIndexOf('/') + 1);
      return (f.names ?? []).some((n) => nameMatches(n, name)) ? { doc: null } : null;
    };
    return {
      id: f.id,
      settings: () => this.settings(f.id),
      onSettings: (fn) => busOf().on('settings' as HookEvent, {
        after: async (payload: unknown) => {
          try {
            await fn((payload as { settings: FeatureSettings }).settings);
          } catch (e) {
            this.port.log(`${f.id}: told of its settings: ${(e as Error).message}`);
          }
        },
      }),
      // Null for whatever is not a file of text here: a link (resolvePath refuses it), a folder, bytes not in UTF-8.
      read: async (path, o) => {
        // A file shown as it is (0198: a PDF) is not text, even where its bytes are UTF-8 (0213: its text is shownText's).
        if (this.port.isShown(path)) return null;
        try {
          return await readPlain(this.port.resolvePath(path), o?.maxBytes);
        } catch {
          return null;
        }
      },
      // Null for whatever is not a file here (a link, a folder), as read's.
      readBytes: async (path, o) => {
        try {
          const bytes = await readPlainBytes(this.port.resolvePath(path), o?.maxBytes);
          return bytes ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : null;
        } catch {
          return null;
        }
      },
      live: async (path) => (await this.port.liveText(path)) ?? null,
      exportStyles: async () => this.port.exportStyles?.() ?? [],
      otherWorkspaces: {
        styles: async () => {
          may('workspaces.styles', 'reads the export styles of your other workspaces');
          return (await this.port.otherStyles?.styles()) ?? [];
        },
        styleFiles: async (workspace, id) => {
          may('workspaces.styles', 'reads the export styles of your other workspaces');
          return (await this.port.otherStyles?.styleFiles(workspace, id)) ?? null;
        },
        keepsYours: async () => {
          may('workspaces.styles', 'reads the export styles of your other workspaces');
          return (await this.port.otherStyles?.keepsYours()) ?? false;
        },
        keepYours: async (style) => {
          may('you.styles', 'keeps an export style as one of yours');
          if (!this.port.otherStyles) throw new HttpError(404, 'Your own styles are not kept by this host');
          return this.port.otherStyles.keepYours(style);
        },
        removeYours: async (id) => {
          may('you.styles', 'takes away an export style of yours');
          if (!this.port.otherStyles) throw new HttpError(404, 'Your own styles are not kept by this host');
          return this.port.otherStyles.removeYours(id);
        },
      },
      // Null for whatever is not a file shown as it is here, or has no text its format reads (0213).
      shownText: async (path) => {
        try {
          return await this.port.shownText(path);
        } catch {
          return null;
        }
      },
      write: async (given, text, o) => {
        const path = featurePath(given);
        const mine = path === null ? null : own(path);
        if (path === null || !mine) throw new HttpError(403, `${f.label} writes only your own files and those it keeps, not ${given}`);
        may(text === null ? 'workspace.delete' : 'workspace.edit', text === null ? `deletes ${given}` : `writes ${given}`);
        // Checked in its turn (0189): a room opened while it waited would seed from the file as it was, and write that back over it.
        const check = async () => {
          // Beside a file that is there, whatever it holds (0202: a PDF, which is not text), as the gate has it.
          if (mine.doc !== null && text !== null && !(await lstat(this.port.resolvePath(mine.doc)).then((s) => s.isFile(), () => false))) throw new HttpError(404, `No document ${mine.doc} for ${path} to be beside`);
          if (mine.doc !== null && this.port.roomOpen(mine.doc)) throw new HttpError(409, `${mine.doc} is open: what is kept beside it is changed in its room`);
          if (mine.doc === null && this.port.roomOpen(path)) throw new HttpError(409, `${path} is open: close it to change it from here`);
          if (!(await this.port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
        };
        await check();
        await this.port.serial(async () => {
          await check();
          await this.port.requireWritable();
          const abs = this.port.resolvePath(path);
          const before = await readPlain(abs);
          if (before === text) return;
          const by = creditFor(o?.by);
          const message = this.describe([{ path, before, after: text }])[0] ?? `${text === null ? 'Remove' : before === null ? 'Add' : 'Change'} ${path}`;
          if (text === null) await this.removeOwn(path);
          else await this.port.writeAtomic(abs, text);
          const space = mine.doc !== null ? this.port.spaceOf(mine.doc) : null;
          if (text !== null && before === null && space && this.port.spaceOf(path) !== space) await this.port.commitIntoSpace(space, [path], message);
          else await this.port.commitPaths([path], message, by);
        });
      },
      setHeader: async (given, fields, o) => {
        may('workspace.header', `changes the header of ${given}`);
        const path = featurePath(given);
        if (path === null) throw new HttpError(400, `${given} is not a file in the workspace`);
        if (!this.port.typeFor(path)?.header) throw new HttpError(400, `${path} is not a document with a header`);
        if ((await readPlain(this.port.resolvePath(path))) === null) throw new HttpError(404, `No ${path} here`);
        if (!(await this.port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
        await this.port.serial(async () => {
          await this.port.requireWritable();
          if (!(await this.port.setHeader(path, fields))) return;
          const by = creditFor(o?.by);
          await this.port.commitPaths([path], o?.message ?? `Change ${Object.keys(fields).join(', ')} of ${path}`, by);
        });
      },
      move: async (fromGiven, toGiven) => {
        // Its declared files only: companions move with their documents, never on their own.
        const kept = (given: string) => {
          const p = featurePath(given);
          if (p === null || own(p)?.doc !== null) throw new HttpError(403, `${f.label} moves only the files it keeps, not ${given}`);
          return p;
        };
        const [from, to] = [kept(fromGiven), kept(toGiven)];
        may('workspace.move', `moves ${fromGiven}`);
        if (this.port.spaceOf(from) !== this.port.spaceOf(to)) throw new HttpError(409, `${from} and ${to} are read by different people: not moved`);
        // Checked again in its turn (0189). A file open in a room is the room's: moved from under it, the room would write it back where it was.
        const check = async () => {
          for (const p of [from, to]) if (this.port.roomOpen(p)) throw new HttpError(409, `${p} is open: close it to move it`);
          for (const p of [from, to]) if (!(await this.port.canWrite(p))) throw new NotAllowed(`You may not change ${p}`);
        };
        await check();
        await this.port.serial(async () => {
          await check();
          await this.port.requireWritable();
          const text = await readPlain(this.port.resolvePath(from));
          if (text === null) throw new HttpError(404, `No ${from} to move`);
          // Anything there at all, text or not (a picture, a folder): never written over.
          if (await present(this.port.resolvePath(to))) throw new HttpError(409, `${to} is there already: ${from} not moved`);
          await this.port.writeAtomic(this.port.resolvePath(to), text);
          await this.removeOwn(from);
          await this.port.commitPaths([from, to], `Move ${from} to ${to}`);
        });
      },
      // Any file or folder the person may change (0465), as the file tree renames and deletes (file-moves.ts); not the
      // repository's, nor the core's own files.
      rename: async (fromGiven, toGiven, o) => {
        may('workspace.move', `renames ${fromGiven}`);
        const [from, to] = [workspaceFile(fromGiven), workspaceFile(toGiven)];
        for (const p of new Set([from, to])) if (!(await this.port.canWrite(p))) throw new NotAllowed(`You may not change ${p}`);
        await this.port.renameFile(from, to, { ...(o?.title !== undefined ? { title: o.title } : {}), ...(o?.message ? { message: o.message } : {}), by: o?.by ?? null });
      },
      remove: async (given, o) => {
        may('workspace.delete', `deletes ${given}`);
        const path = workspaceFile(given);
        if (!(await this.port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
        await this.port.deleteFile(path, { ...(o?.message ? { message: o.message } : {}), by: o?.by ?? null });
      },
      // Several documents' headers set as setHeader sets one, in one commit (0465).
      setHeaders: async (changes, o) => {
        may('workspace.header', `changes the headers of ${changes.map((c) => c.path).join(', ')}`);
        const checked: { path: string; fields: { [field: string]: Json } }[] = [];
        for (const c of changes) {
          const path = featurePath(c.path);
          if (path === null) throw new HttpError(400, `${c.path} is not a file in the workspace`);
          if (!this.port.typeFor(path)?.header) throw new HttpError(400, `${path} is not a document with a header`);
          if ((await readPlain(this.port.resolvePath(path))) === null) throw new HttpError(404, `No ${path} here`);
          if (!(await this.port.canWrite(path))) throw new NotAllowed(`You may not change ${path}`);
          checked.push({ path, fields: c.fields });
        }
        if (!checked.length) return;
        await this.port.serial(async () => {
          await this.port.requireWritable();
          const changed: string[] = [];
          for (const c of checked) if (await this.port.setHeader(c.path, c.fields)) changed.push(c.path);
          if (changed.length) await this.port.commitPaths(changed, o?.message ?? `Change the headers of ${changed.join(', ')}`, creditFor(o?.by));
        });
      },
      list: () => this.port.list(),
      typeOf: (path) => this.port.typeFor(path),
      belongsTo: (path) => this.documentOf(path) ?? documentOfFiles(path),
      history: this.port.history,
      edited: () => this.port.edited(),
      // Beside the person's keys for this workspace (0427 §5), or in the repository's own folder.
      kept: ((name: string, o?: { yours?: boolean }) => {
        if (!o?.yours) return keptInWorkspace(f.id, () => this.port.gitDir(), name);
        if (!KEPT_NAME.test(name)) throw new Error(`"${name}" is not a name for a file kept by ${f.id} (${KEPT_NAME})`);
        return this.port.keptYours?.(f.id, name) ?? null;
      }) as WorkspaceContext['kept'],
      download: (id) => {
        this.refuseUnnamed(f.id, KURAA_HOST_DOWNLOADS, `asks for its download "${id}"`);
        return givenDownload(f, id, (m) => this.port.log(m));
      },
      deviceData: f.deviceData ? trackedShelf(this.port.deviceShelf(f.id, f.deviceData.maxBytes), stops) : null,
      convert: (name, bytes, o) => {
        may('workspace.create', `converts ${name} to add it`);
        return this.port.convert(name, bytes, o);
      },
      // New files only, never one it would overwrite; checked, cleaned and committed by the host (0116).
      create: (files, o) => {
        may('workspace.create', `adds ${files.map((x) => x.path).join(', ')}`);
        return this.port.create(files, { message: o.message, by: o.by ?? null });
      },
      // A folder's files made these (0471, step 4): never the repository's, nor a folder holding the core's own files.
      replaceFolder: async (given, files, o) => {
        may('workspace.delete', `replaces the files of ${given}`);
        const folder = featurePath(given);
        if (folder === null) throw new HttpError(400, `${given} is not a folder of the workspace`);
        const stored = asStored(folder);
        if (/^\.git(\/|$)/.test(folder) || stored === '.kuraa' || [...CORE_STORED].some((c) => c.startsWith(`${stored}/`))) throw new HttpError(403, `${f.label} may not replace the files of ${folder}`);
        if (!(await this.port.canWrite(folder))) throw new NotAllowed(`You may not change ${folder}`);
        return this.port.replaceFolder(folder, files, { message: o.message, by: o.by ?? null });
      },
      me: () => this.me,
      companionOf: (doc, o) => ownFile(doc, o?.suffix ?? f.room?.companion ?? f.companions?.[0] ?? `.${f.id}`, o?.person ?? this.me ?? '', o?.extension ?? f.room?.extension ?? '.json'),
      companions: async (doc, suffix) => {
        const wanted = suffix ?? f.room?.companion ?? f.companions?.[0];
        const out: { person: string; path: string; text: string }[] = [];
        for (const p of await this.filesOf(doc)) {
          if (wanted && !p.startsWith(`${companionFolder(doc, wanted)}/`)) continue;
          if (!(f.companions ?? []).some((s) => p.startsWith(`${companionFolder(doc, s)}/`))) continue;
          const text = await readPlain(this.port.resolvePath(p));
          if (text !== null) out.push({ person: ownerOf(p)!, path: p, text });
        }
        return out;
      },
      documentOf: (path) => documentOf(path, f.companions ?? []),
      on: (event, fn) => busOf().on(event as HookEvent, {
        after: async (payload: unknown) => {
          try {
            await fn(payload as never);
          } catch (e) {
            this.port.log(`${f.id}: after ${event}: ${(e as Error).message}`);
          }
        },
      }),
      tell: (message, path) => this.port.tell(f.id, message, path ?? null),
      log: (m) => this.port.log(`${f.id}: ${m}`),
      cacheDir: () => featureCacheDir(f.id),
      budget: () => this.port.budget?.() ?? SPEND,
      onBudget: (fn) => this.port.onBudget?.(fn) ?? (() => undefined),
      onMemoryLow: (fn) => this.port.onMemoryLow?.(fn) ?? (() => undefined),
      notice: (n) => {
        may('notify', 'tells the person something');
        this.port.notice?.(n);
      },
      every: (o) => sched.every(o),
      serial: () => sched.serial(),
      // Its credentials (0417's credentials step), the person's, kept where this host keeps them; told as they change.
      credential: async (name) => {
        this.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, `asks for its credential "${name}"`);
        if (!(f.credentials ?? []).some((c) => c.name === name)) throw new Error(`The feature ${f.id} asks for a credential "${name}" it does not declare (credentials: [{ name: "${name}", … }]).`);
        return (await this.port.credential?.(f.id, name)) ?? null;
      },
      onCredentialsChange: (fn) => {
        this.refuseUnnamed(f.id, KURAA_HOST_CREDENTIALS, 'listens for its credentials');
        const stop = this.port.onCredentialsChange?.(f.id, fn) ?? (() => undefined);
        stops.push(stop);
        return stop;
      },
      fetch: checkedFetch(this.networkRule(f.id)),
      // Its own points' contributions, from the features on (0146), each guarded.
      // One made from its component's own context (contributeOpened): once for as long as that is open here.
      // Only where its manifest provides the point, its major the token's, and from those whose manifests name it (0403).
      contributions: (point) => {
        const own = this.pointsOf(f.id).provides[point.id];
        if (own === undefined || versionParts(own as PointVersion).major !== point.version) {
          throw new Error(`The feature ${f.id} asks for the contributions to ${point.id} ${point.version}.0, which its manifest does not provide ("provides": { "${point.id}": "${point.version}.0" }).`);
        }
        // Each feature's own, its workspace part's made from its context, and its person part's (0427 §5).
        const inUse: Extending[] = [...this.loaded.values()].filter((x) => this.isOn(x.id) && this.names(x.id, point.id)).map((x) => ({ ...x, contributes: contributionsAsNewest(this.served, [...(x.contributes ?? []), ...(this.port.personContributes?.(x.id) ?? [])]) }));
        return contributionsTo({ id: f.id, provides: [point] }, point, inUse, (from, e) => {
        this.port.log(`${from}: its contribution to ${point.id} failed (${e instanceof Error ? e.message : String(e)}); taken as saying nothing`);
      }, (from, make) => {
        const o = this.open.get(from);
        if (!o?.ctx) return undefined;
        if (!o.made.has(make)) o.made.set(make, make(o.ctx as never));
        return o.made.get(make);
      });
      },
      onContributions: (fn) => {
        const set = this.contributionListeners.get(f.id) ?? new Set();
        set.add(fn);
        this.contributionListeners.set(f.id, set);
        return () => set.delete(fn);
      },
      folderText: (folder, names) => this.folderText(folder, names),
      // Services (0196 §5, step 10): only those its manifest names (0403), each a point: the core's (`kuraa.runs`), else
      // a feature's on whose workspace part provides it, its manifest at a version serving the one named (`library.references`).
      // By its point's token (0468) or, as before it, by name (the core's by its short name: `rendered`).
      service: (<T extends object>(token: string | ServicePoint<T>): T | null => {
        const name = serviceName(token);
        const point = name.includes('.') ? name : `kuraa.${name}`;
        const p = this.pointsOf(f.id);
        const asked = p.requires[point] ?? p.uses[point] ?? p.provides[point];
        if (asked === undefined) throw new Error(`The feature ${f.id} uses the service ${name} without its manifest saying so ("uses": { "${point}": "1.0" }).`);
        const wrongMajor = serviceMajorProblem(token, asked);
        if (wrongMajor) throw new Error(`The feature ${f.id}: ${wrongMajor}.`);
        // The core's in the major its manifest names (0434 §4): the newest's, translated where that is older.
        const core = this.port.coreService(point);
        if (core !== undefined) return core === null ? null : givenAs<T>(this.served, point, asked, core);
        const providers = this.providersOf(point, asked);
        for (const x of providers) {
          const s = this.isOn(x) ? (this.open.get(x)?.session.services as { [name: string]: object } | undefined)?.[point] : undefined;
          if (s) return s as T;
        }
        // Else a person part's (0427 §5): where it runs for this host's person, whatever this workspace has on.
        return (this.port.personService?.(point, providers) as T | undefined) ?? null;
      }) as WorkspaceContext['service'],
      edit: async (given, change, o) => {
        may('workspace.edit', `changes ${given}`);
        // As the host will write it (featurePath), and never the repository's nor the core's own files (0613 L2): its
        // list of components, run.json, a folder's order. The workspace's bibliography is the one it is there for (0196).
        const path = featurePath(given);
        if (path === null) throw new HttpError(400, `${given} is not a file in the workspace`);
        const stored = asStored(path);
        const core = (CORE_STORED.has(stored) && stored !== asStored(WORKSPACE_BIBLIOGRAPHY)) || stored.slice(stored.lastIndexOf('/') + 1) === asStored(ORDER_FILE);
        if (/^\.git(\/|$)/.test(stored) || core) throw new HttpError(403, `${f.label} may not change ${path}`);
        return this.port.edit(path, change, { message: o.message, by: o.by ?? null, ...(o.files ? { files: o.files } : {}) });
      },
    };
  }

  /** The name of a folder's own text (0147), as the feature on that says it says, the one chosen where several do (0417 §7); null for none. One that throws says nothing. */
  folderText(folder: string, names: readonly string[]): string | null {
    const one = this.slotted('folderText', this.toCore(FOLDER_TEXT));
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

  /** Tell every feature on that something happened. Never throws: a feature cannot refuse or hold up what happened. */
  async emit<E extends FeatureEvent>(event: E, payload: FeatureEvents[E]): Promise<void> {
    for (const id of [...this.open.keys()]) await this.emitTo(id, event, payload as HostEvents[E]);
  }

  /** Tell one feature: of what happened, or of its settings (`onSettings`). */
  private async emitTo<E extends keyof HostEvents>(id: string, event: E, payload: HostEvents[E]): Promise<void> {
    // Each feature its own copy (0189): one that changes what it is told (sorts `paths`, say) changes it for no other.
    await this.open.get(id)?.bus.after(event as HookEvent, structuredClone(payload)).catch((e: unknown) => this.port.log(`${id}: after ${event}: ${(e as Error).message}`));
  }

  /** The route a request to a feature's part is for (/api/features/<id>/<rest>), once its part is made; refused where none is. */
  async findRoute(id: string, method: Method, rest: string): Promise<FoundRoute> {
    if (!this.loaded.has(id)) throw new HttpError(404, `No feature "${id}" here`);
    if (!this.isOn(id)) throw new HttpError(409, `${this.loaded.get(id)!.label} is off for this workspace`);
    await this.open.get(id)?.ready;
    const found = findRoute(this.open.get(id)?.session.routes, method, rest);
    if (!found) throw new HttpError(404, `${this.loaded.get(id)!.label} has no ${method} ${rest}`);
    return found;
  }

  /** A feature's workspace part's routes, while it is open. */
  routesOf(id: string): readonly PartRoute[] | undefined {
    return this.open.get(id)?.session.routes;
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const id of [...this.open.keys()]) await this.closeFeature(id);
    await Promise.all([...this.closing.values()]);
  }
}

/** A route as a log names it. */
const routeName = (r: PartRoute) => `${r.def.method} ${r.def.path}`;

/** A part's services that are not one (0196 §5): not an object, or not by a name under its feature's id. */
export function strayServices(id: string, services: { [name: string]: object } | undefined): [string, object][] {
  return Object.entries(services ?? {}).filter(([name, s]) => !SERVICE_NAME.test(name) || !name.startsWith(`${id}.`) || !s || typeof s !== 'object');
}
