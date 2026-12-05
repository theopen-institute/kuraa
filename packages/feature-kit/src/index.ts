// The contract for features (docs/decisions/0082-annotations.md): what people do
// that touches documents, the host and the interface at once (annotations, say),
// kept out of the core and reaching it only through the hooks this contract names.
//
// A feature has two halves, as a format has a core and an editor module:
//
//   @kuraa/feature-kit/host     its host half: its file types, its companion files,
//                                what it keeps in each document's room, what it does
//                                when files change, its API routes (HostFeature)
//   @kuraa/feature-kit/client   its client half: what it adds to the editor and the
//                                interface, framework-free (ClientFeature)
//
// This entry is what both halves share: plain data, no Node, no DOM.
//
// A feature is on where three say so: the host loads it and has it on (its
// operator: Settings › Host, --feature), the workspace has it on (its
// .kuraa/features.json, committed, the same for everyone in it), and the person
// has not hidden it (Settings › Components, You column, in their browser). Off never changes a file.
//
// Two rules hold whatever a feature does: it never writes a document (only its
// own companions and the files it declares), and it cannot refuse or hold up
// anything the core does (a save, a commit, a merge, a room).
//
// What people make with a feature is their own (0082, Who owns an annotation):
// each person's is a file of theirs, in a folder beside the document
// (`interviews/p01.md.annotations/@<identity ID>.jsonld`), changed only from
// their devices, read by whoever reads the document. The policy keeps it so for
// any file named `@<identity ID>`, knowing no feature.

export * from './extensions.js';
export * from './budget.js';
export * from './notices.js';
export * from './routes.js';
export * from './credentials.js';
/** The points this kit describes, each at its version (0403): `kuraa.feature`, `kuraa.theme`, the platform's services. */
export { POINTS, serves, versionParts, type PointVersion } from './points.js';
import { POINTS, versionParts } from './points.js';

/**
 * What a document type is, as the contracts name it (0196): a component's own formats (`types`, a feature's
 * companions) and what the contexts give of a document. The kernel's, given here so that a component needs only
 * this kit.
 */
export type {
  Acknowledgment, AcknowledgmentGroup, DocumentHeaderFields, DocumentTitle, DocumentType, EditorContribution, FileIcon, LayoutHint, MergeResult, MergeSide,
  NodeViewHint, ParsedDocument, Reference, ShownText, SourceMap,
} from '@kuraa/kernel';

/**
 * The feature contract's version, major and minor (0196). The major is bumped by any change a feature written for
 * the one before could break on; the host and the page refuse a feature written for another major. The minor is
 * bumped by what is added, each addition marked `@since 4.n`: a feature written for 4.n (its manifest's `requires`
 * `kuraa.feature`, 0403) is refused by a core whose minor is older, and may rely on everything up to it, so nothing is optional
 * only because an older core lacks it. 4 since 0298: the core's `pdfLinks` is the Devices feature's (a service its
 * client half offers, `devices.pdf-links`), as features' client halves offer each other services (`services`,
 * `ctx.service`), and a feature has a part for the person (`person`). 3 since 0245: a document type for a feature's
 * own files (`createTextType`) is no longer given here, but by @kuraa/text-type. Members marked `@since 2.n` or
 * `3.n` were added before 4 and are all there.
 */
export const FEATURE_API_VERSION = versionParts(POINTS['kuraa.feature']).major;
/**
 * The feature contract's minor version (FEATURE_API_VERSION is its major). 4.0 (0298): `CoreHost.pdfLinks`,
 * `references` and `devices` out, into the features' own contracts; what was 3.1 to 3.3 is in it (`devices.pages`
 * and `edit`, 0252; `systemSpeech()`, 0254; a dropped folder's files at their paths, `NavigationContext.addFiles`'s
 * `paths`, 0301); a feature's `acknowledges`. 4.1: a file named in its row (`NavigationContext.renameInPlace`, 0310).
 * 4.2: find's and the link bubble's (0313, 0316): `FeatureEditor.over` and `atCursor`, `FeatureEditorContext.openLink` and
 * `format`, and an `editor` command's keys pressed elsewhere done in the open document's editor (released in 0.22.1).
 * 4.3: device data (0319), `HostFeature.deviceData` and `WorkspaceContext.deviceData`, a shelf of each device's own data
 * shared with the others; a code chunk's run controls and output drawn by a component (0320, 0322):
 * `CodeService.drawChunks` and `CODE_RUN_KEYS`; History's (0317): `DocumentVersion.subject`,
 * `DocumentService.saveVersion` and `onHistory`, `FeaturePanel.versions`, `FeaturePanelContext.showVersion` and
 * `shownVersion`, and a `document` command given the open document; pages published (0328): `CoreHost.publications`
 * (`PublicationService`, `Publications`, `PublishedPage`); a link's banner in its feature's words (0329):
 * `OutsideLinkView.label` and `about`, in place of `what`; a chunk run on another device (0368): `CodeChunkRun.runsOn`
 * and `askedHere`. 4.4: what the device offers (0369): `FeatureClientContext.platform`, `ClientFeature.needs`, and
 * `platform.<name>` in `uses` (the platform contract, @kuraa/feature-kit/platform, its own version); `systemSpeech()` is
 * `platform('speech')`, deprecated. 4.5: why a file is not synced (0373), `NavigationFile.notSynced`. 4.6:
 * `FeatureClientContext.onCommandListChange` (0369, step 4: the System menu bar kept in step with what can be done).
 * 4.7: the line under a document's title (0375), `ClientFeature.underTitle` (`UnderTitle`, `UnderTitleContext`).
 * 4.8: what keeps a workspace from syncing (0377), `ConnectionInfo.trouble`, and `LayoutContext.syncTrouble`.
 * 4.9: where ＋ makes a new document (0378), `LayoutContext.newDocumentIn`. 4.10: the page's menus drawn by a component (0369, step 4: the
 * System pop-up menus), `ClientFeature.popupMenus`. 4.11: moments a person may feel (0369, step 4: haptics),
 * `FeatureClientContext.moment` and `ClientFeature.onMoment` (`Moment`). 4.12: the open workspace's id to a navigation
 * view (0379), `NavigationContext.workspaceId`. 4.13: what the device may spend now (0389), `FeatureClientContext.budget`
 * and `onBudget` (`Budget`), and the host's halves' (`WorkspaceContext`, `PersonContext`), with `roundDue` for a round on
 * a clock. 4.14: what the system's notifications tell the person (0391), `WorkspaceContext.notice` (`Notice`, `NoticeKind`).
 * 4.15: memory short on the device (0401), `WorkspaceContext.onMemoryLow` and `PersonContext.onMemoryLow` (`MemoryLevel`).
 * 4.16: what was dropped from the computer, folders walked (0407), `droppedItems` and `droppedFiles` (`DroppedItem`,
 * `DroppedFile`), the file list's until then. 4.17: each feature's points as its manifest says them (0403),
 * `FeatureStatus.points` (`FeaturePoints`). 4.18: a theme an editor made, forgotten when it is back where it started
 * (0409), `ThemeEditorContext.forget`. 4.19: documents of other workspaces imported for a link (0415),
 * `FeatureClientContext.elsewhere` (`Elsewhere`), and a link's `pinned` state (`OutsideLinkView.state`).
 * 4.20: a document's icon in the file list (0413), `NavigationFile.icon`; the band over a document's title (0414),
 * `ClientFeature.overTitle` (`OverTitle`, `OverTitleContext`); a file a person part keeps beside the person's keys
 * (0414), `PersonContext.kept`. 4.21: a person's own files beside an import sent back to the document it is from
 * (0415, step 3), `WorkspacePart.sendBack` (`SendBack`). 4.22: the window's primitives (0417 §3, feature 5.0's step 3),
 * `FeatureClientContext.window` (`FeatureWindow`: `menu`, `choose`, `popover`, `dialog`, `ask`, `confirm`,
 * `chooseImages`), `ui` and `LayoutContext.menu` deprecated for it. 4.23: typed routes (0417 §8, step 2),
 * `FeatureClientContext.route` (`defineRoute`, `RouteError`), `request` and `fetch` deprecated for it. 4.24:
 * surfaces opened and closed by their id (0417 §2, step 3b), `FeatureWindow.open` and `close`, the shell's point
 * `shell.surfaces` beside it (its own version); `openPanel`, `closePanel`, `ClientFeature.layout` and
 * `FeatureEditor.over` deprecated for them.
 */
export const FEATURE_API_MINOR = versionParts(POINTS['kuraa.feature']).minor;

/** A contract's version as people read it: '2.3'. */
export const versionText = (major: number, minor = 0): string => `${major}.${minor}`;


/** What a feature keeps and sends: JSON. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/**
 * A place in a live document that moves with everyone's editing: made by the
 * room (FeatureState.anchorAt, or a seed's anchorAt), read back as a position
 * (positionOf). Opaque: kept as it is, in the room's state.
 */
export type Anchor = Json;

/** Who did something: as the app knows people (their name, email for credit, and colour). */
export interface Person {
  name: string;
  email: string;
  color: string;
}

/** Where a workspace says which features are on, and each one's settings: committed, for everyone in it. */
export const FEATURES_FILE = '.kuraa/features.json';

/**
 * The suffixes of companion folders, kept by the core so that every host keeps
 * companions with their documents, whether or not it has the feature that
 * made them: `interviews/p01.md` and `interviews/p01.md.annotations/`.
 */
export const COMPANIONS_FILE = '.kuraa/companions.json';

/**
 * A feature's id: it names its routes, its room state and its settings. One of Kuraa's own is a lower-case word
 * ('annotations'); one from elsewhere is its publisher's word, a dot, and its own (0196: 'acme.wordcloud'), so that
 * components nobody coordinated do not take each other's ids.
 */
export const FEATURE_ID = /^[a-z][a-z0-9-]{0,40}(?:\.[a-z][a-z0-9-]{0,40})?$/;

/** The publisher an id names ('acme' of 'acme.wordcloud'); null for one of Kuraa's own, which has none (0196). */
export const publisherOf = (id: string): string | null => (id.includes('.') ? id.slice(0, id.indexOf('.')) : null);

/** A companion folder's suffix: a dot, then letters, digits, dots and dashes (`.annotations`). */
export const COMPANION_SUFFIX = /^\.[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/;

/** A person's own file's name: `@`, their identity ID, and an extension (`@7f3a…e1.jsonld`). The policy keeps it theirs. */
export const OWN_NAME = /^@([0-9a-f]{64})(\.[A-Za-z0-9][A-Za-z0-9._-]{0,60})?$/;

/** Whose own file a path is (its name is `@<identity ID>…`), or null. */
export function ownerOf(path: string): string | null {
  return OWN_NAME.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? null;
}

/** A feature's settings for a workspace: its entry in .kuraa/features.json, without `on`. */
export type FeatureSettings = { [key: string]: Json };

/**
 * Where a feature is switched on (0417 §10, its manifest's `scope`): for a workspace, by everyone in it (the default, in
 * its .kuraa/features.json); for a person, in every workspace and with none open (Settings › Components › You, kept with
 * their settings); for this device (Settings › This device, kept on it).
 */
export type FeatureScope = 'workspace' | 'person' | 'device';

/** A feature as the host says it stands, for the open workspace (GET /api/features). */
export interface FeatureStatus {
  id: string;
  label: string;
  description: string;
  /**
   * On here, as far as the host decides: it has it, the workspace has it on, and every feature it requires is on. A
   * person's or a device's feature (`scope`) is on here wherever the host has it: whether it is on for you, or for this
   * device, is the page's to say (0417 §10).
   */
  on: boolean;
  /** The host has it: always, as only what it has is listed (since 0201 no host turns one off; kept for components that read it). */
  host: boolean;
  /**
   * The workspace has it on (.kuraa/features.json). True for a person's or a device's feature, as no workspace decides
   * it: an entry for it in the workspace's file is not read.
   */
  workspace: boolean;
  /** Where it is switched on (0417 §10): absent, for a workspace. */
  scope?: FeatureScope;
  /** Whether it is on where nothing says (its manifest's `onByDefault`): for a person's or a device's, the page's default. */
  onByDefault?: boolean;
  /** Its settings for the workspace. */
  settings: FeatureSettings;
  /** Whether this person may change the workspace's choice and settings (who may change .kuraa/features.json). */
  mayChange: boolean;
  /** The suffixes of its companion folders. */
  companions: string[];
  /** You: this host's person's identity ID, whose own files you write; null until you have one. */
  me: string | null;
  /**
   * The features it is nothing without (0146): for each point of another's its manifest requires (0403), the feature
   * here providing it ('' where none does: it is never on). On only while they are.
   */
  requires?: string[];
  /** The extension points its host half contributes to, as `id@version` (0146). */
  contributes?: string[];
  /**
   * Its component's manifest's points (0403), each `major.minor`: those it is nothing without, those it uses, its own;
   * and what it may do. Empty where the host has no manifest for it. @since 4.17
   */
  points?: FeaturePoints;
  /**
   * What its manifest says of documents' header fields (0182, 0417: facts read without running anything), where it says
   * anything: those it keeps for itself (`own`, not listed among a document's fields in Document settings) and those a
   * past version restored keeps as the document has them now (`kept`).
   */
  header?: FeatureHeaderFields;
}

/** A feature's header fields, as its component's manifest says them (`"header": { "own": [...], "kept": [...] }`). */
export interface FeatureHeaderFields {
  /** Fields it keeps for itself (0182: a document's id), not the writer's to fill in. */
  own: string[];
  /** Fields a past version restored keeps as the document has them now (0182: a document's id). */
  kept: string[];
}

/** A feature's points, as its component's manifest names them (0403). */
export interface FeaturePoints {
  requires: { [point: string]: string };
  uses: { [point: string]: string };
  provides: { [point: string]: string };
  may: string[];
}

/**
 * The order of a folder's files and folders, as people arrange them (0093): a
 * plain file in the folder, one name per line, read by anyone and by any tool.
 * What it does not name comes after what it does; a name of nothing there is
 * passed over. The core writes it; components read it (0126).
 */
export const ORDER_FILE = '.kuraa-order';

/** The folder ('' for the top) an order file orders, or null if the path is not one. */
export function orderedFolder(path: string): string | null {
  if (path === ORDER_FILE) return '';
  return path.endsWith(`/${ORDER_FILE}`) ? path.slice(0, -ORDER_FILE.length - 1) : null;
}

/** The order file of a folder ('' for the top). */
export const orderFileOf = (folder: string): string => (folder ? `${folder}/${ORDER_FILE}` : ORDER_FILE);

/** The names an order file lists, in order: blank lines and `#` comments passed over, each name once. */
export function parseOrder(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const name = raw.trim();
    if (!name || name.startsWith('#') || name.includes('/') || out.includes(name)) continue;
    out.push(name);
  }
  return out;
}

/** The folder of a document's companions by a suffix: `p01.md.annotations`. */
export function companionFolder(doc: string, suffix: string): string {
  return `${doc}${suffix}`;
}

/** A person's own companion file of a document: `p01.md.annotations/@<id>.jsonld`. */
export function ownFile(doc: string, suffix: string, person: string, extension: string): string {
  return `${companionFolder(doc, suffix)}/@${person}${extension}`;
}

/**
 * The document a companion belongs to, if `path` is a person's own file in a
 * companion folder by one of `suffixes` (and something is left of the folder's
 * name); else null.
 */
export function documentOf(path: string, suffixes: readonly string[]): string | null {
  const slash = path.lastIndexOf('/');
  if (slash < 0 || !ownerOf(path)) return null;
  const folder = path.slice(0, slash);
  for (const s of suffixes) {
    if (folder.endsWith(s) && folder.length > s.length && !folder.slice(0, -s.length).endsWith('/')) return folder.slice(0, -s.length);
  }
  return null;
}
