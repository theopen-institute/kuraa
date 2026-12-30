// What every Kuraa component is written against (docs/decisions/0082-annotations.md; split by part in 0434): what
// people do that touches documents, the host and the interface at once (annotations, say), kept out of the core and
// reaching it only through the hooks the kits name.
//
// A feature has two parts (0417), as a format has a core and an editor module, each with a kit of its own (0434):
//
//   @kuraa-writer/host-kit     its host part: its data and its parts, for a workspace and for its person
//                              (defineHost, `kuraa.host` 6.x)
//   @kuraa-writer/page-kit     its page part: a function of the page's context that contributes to the shell's points,
//                              the editor's and others' (definePage, `kuraa.page` 6.x)
//
// This kit is what both halves share, and every other kit builds on: plain data, no Node, no DOM. It describes no
// point of its own; each point's kit does (host-kit, page-kit, theme-kit, language-kit, platform-kit, format-kit,
// prosemirror-kit, run-kit).
//
// A feature is on where its host loads it, and where its manifest's `scope` (0592) says who switches it: a workspace's
// for everyone in it (its .kuraa/features.json, committed), a person's for each person (their default, set otherwise for
// one workspace or this device: `onForYou`, the page's and the host's alike, which keeps it off for them wherever a host
// serves them alone, 1000 R7), a device's for this device, a server's by whoever runs the server. Off never changes a
// file.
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
export * from './notifications.js';
export * from './routes.js';
export * from './slots.js';
/** Days on a calendar (1117): days, weeks and months, worked out alike by all that show or count them. */
export * from './days.js';
/** Whether a person's feature is on for you (1000 R7): the page's and the host's one reading of your choices. */
export * from './onForYou.js';
/** How a point's version is read and served (0403): each kit's own table of its points says their versions (0434). */
export { serves, versionParts, type PointVersion } from './points.js';
/** A point's majors side by side, and older majors served through translations (0434 §2, §4). */
export * from './translate.js';

/**
 * What a document type is, as the contracts name it (0196): a component's own formats (`types`, a feature's
 * companions) and what the contexts give of a document. The kernel's, given here so that a component needs only
 * this kit.
 */
export type {
  DocumentHeaderFields, DocumentTitle, DocumentType, FileIcon, MergeResult, MergeSide, ParsedDocument, Reference, SentComment,
  ShownGlyph, ShownGlyphPage, ShownText, SourceMap,
} from '@kuraa-writer/kernel';
export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa-writer/kernel/acknowledgments';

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
 * components nobody coordinated do not take each other's ids. `FEATURE_ID_PATTERN` is it to put inside another pattern
 * (a route's path). The kernel's, the one way it is written (1000 K10).
 */
export { FEATURE_ID, FEATURE_ID_PATTERN } from '@kuraa-writer/kernel/points';

/** The publisher an id names ('acme' of 'acme.wordcloud'); null for one of Kuraa's own, which has none (0196). */
export const publisherOf = (id: string): string | null => (id.includes('.') ? id.slice(0, id.indexOf('.')) : null);

/** A companion folder's suffix: a dot, then letters, digits, dots and dashes (`.annotations`). */
export const COMPANION_SUFFIX = /^\.[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/;

/** A person's own file's name (`@<identity ID>.<ext>`) and whose a path is: the core's rule, the kernel's (0601), given here. */
export { OWN_NAME, ownerOf } from '@kuraa-writer/kernel/references';
import { ownerOf } from '@kuraa-writer/kernel/references';
import type { NoticeKindDeclared } from './notices.js';

/** A feature's settings for a workspace: its entry in .kuraa/features.json, without `on`. */
export type FeatureSettings = { [key: string]: Json };

/**
 * Where a feature is relevant, and to whom, so where it is switched on (0417 §10, 0592, its manifest's `scope`): a
 * workspace's changes how it is organised or what its documents hold for everyone, switched for everyone in it (in its
 * .kuraa/features.json); a person's is a way of seeing or working that nobody else notices, switched by each person in
 * every workspace and with none open (kept with their settings), the reading of a manifest that says none; a device's
 * works with the device's hardware or system, switched for this device (kept on it); a server's (1001) runs in a
 * server's own process, beside its hub, switched by whoever runs the server (kept with its settings), nowhere else.
 */
export type FeatureScope = 'workspace' | 'person' | 'device' | 'server';

/**
 * What a feature does for the writer, its manifest's `category` (0585, step 4): the group Settings › Components lists
 * it under. One of a fixed list, so that every component, Kuraa's own or another's, lands in a group people know: what
 * helps write; organise; research (references, annotations, coding); run code and render; read aloud; bring in and
 * send out; reach other devices and keep copies; and the app's own parts (`system`: the editor, the sidebar, the file
 * tree, the device's menus), listed last. A feature that says none is listed under Other.
 */
export const FEATURE_CATEGORIES = ['writing', 'organising', 'research', 'code', 'reading-aloud', 'in-and-out', 'devices', 'system'] as const;
export type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];

/**
 * The topics of Settings that components' settings are listed under (1009), beside the core's own sections: a feature's
 * manifest's `settingsTopic` names one, and its settings are there and not on its page. The core's list: a component
 * cannot add one, and one this Kuraa does not know leaves its settings on its page.
 */
export const SETTINGS_TOPICS = ['editor', 'notifications', 'connections', 'running-code'] as const;
export type SettingsTopic = (typeof SETTINGS_TOPICS)[number];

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
  /**
   * Where it is switched on (0417 §10): absent, for a workspace. Never a server's (1001): a server's feature runs in the
   * server's own process, and no host lists one to a page.
   */
  scope?: Exclude<FeatureScope, 'server'>;
  /** What it does for the writer (0585, step 4): its manifest's `category`, absent where it says none. */
  category?: FeatureCategory;
  /**
   * The feature it is listed with (0667): its manifest's `listedWith`, one people reach it only through. Listed with
   * that one, its parts with it, and switched with it. Absent for most.
   */
  listedWith?: string;
  /** The topic of Settings its settings are under (1009): its manifest's `settingsTopic`, one of `SETTINGS_TOPICS` or one a newer Kuraa has; absent, they are on its page. */
  settingsTopic?: string;
  /** Whether it is on where nothing says (its manifest's `onByDefault`): for a person's or a device's, the page's default. */
  onByDefault?: boolean;
  /** The kinds of notice it says (1113 §4): its manifest's `notices.kinds`, each the person's to turn off; absent where it declares none. */
  noticeKinds?: readonly NoticeKindDeclared[];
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
   * and what it may do. Empty where the host has no manifest for it.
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
