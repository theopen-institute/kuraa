// Features in the page (docs/decisions/0082-annotations.md; 0417 §3): their page parts (definePage), which the shell
// passes (mountApp's `features`) and components bring, used only where the host has the feature loaded and on for the
// workspace; a person's or a device's feature where it is on for you or this device (0417 §10, 0592). Each part is run as a record of 5.0's shape (RunningFeature): its contributions, its services and its
// styles while it runs. What it is given (PageContext) is made here, from what the app gives: the host's API, you,
// notices, the window's primitives, the workspace's files, and what the core gives every part.
import { POINTS, contributionsTo, versionParts, inUseWith, passedOver, type Contributed, type Contribution, type CoreHost, type CoreService, type ContributionPoint, type Extending, type FeatureWindow, type NavigationFile, type Elsewhere, type FeaturePoints, type FeatureStatus, type Json, type MatchTarget, type Moment, type Budget, type OpenIn, type PaletteCommand, type Person, type SettingsPlace, type WayToOpen, type Page, type PageContext, type PageDrag, type PageFiles, type PagePart, type PageWindow, type FileMark, KURAA_ROOMS, type RoomsService, KURAA_BLOCKS, KURAA_FORMATS, type BlocksService, type DocumentFiles, type EditorCommand, type FormatsService, type OpenDocument, type ProviderSlot, type ShellProviders, checkedPagePart } from '@kuraa-writer/page-kit';
import { PAGE_SERVED, unservedOnPage } from './pointsServed.js';
import { NO_PLATFORM, platformLacks, platformServiceLabel, platformServiceOf, type Platform, type PlatformServiceName, type SpeechHostAsk, type SpeechReading, type SpeechService } from '@kuraa-writer/platform-kit';
import { CREDENTIALS_CHANGED, workspaceFiles } from './workspaceFiles.js';
import { dragFile, fileDropTarget } from './fileDrags.js';
import { pageDrag } from './pageDrags.js';
import { dialogOpen } from './focus.js';
import { defaultForYou, fixedForYou, namedAs, onForYou, switchedAs, offersOf, pointOwner, servedHere, serves, serviceMajorProblem, serviceName, servicesByName, type FeatureSettings, type PersonChoices, type ServicePoint } from '@kuraa-writer/feature-kit';
import { KURAA_PAGE_NOTIFICATIONS, KURAA_SYNC_STATE, type PageNotificationsService, type SyncStateService } from '@kuraa-writer/page-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { ComponentSet } from '@kuraa-writer/core-routes';
import type { HostApi } from './api.js';
import type { RouteDef } from '@kuraa-writer/feature-kit';
import type { EditorView } from 'prosemirror-view';
import { POINTS as PROSEMIRROR_POINTS } from '@kuraa-writer/prosemirror-kit';
import { POINTS as EDITOR_POINTS, SHOWN_VIEW, type ShownView } from '@kuraa-writer/editor/contract';
import { markRaw, shallowRef, watch } from 'vue';
import { S } from './strings.js';

/**
 * The window's primitives as the shell makes them (featureWindow.ts), for every page part: a feature's context adds
 * opening and closing surfaces, which are the features' runtime's (featureHost.ts).
 */
export type ShellWindow = Omit<FeatureWindow, 'open' | 'close'> & {
  /** Every popover and dialog it has open closed (`replaced`): a surface opened in the dialog layer. */
  closeTransients?(): void;
};

/**
 * Whether a feature's manifest names a point (0403): one it requires, uses or provides; or one an older major it names
 * left members to (0434 §5: `kuraa.page` 5 names `kuraa.drag`, as `ctx.drag` was 5's), which it is given as before.
 */
export const namesPoint = (points: FeaturePoints | undefined, point: string): boolean =>
  !!points && (point in points.provides || point in namedAs(PAGE_SERVED, { ...points.uses, ...points.requires }));

/** The version a feature's manifest names a point at (`provides`, `requires` or `uses`), as it is written; undefined for none. */
export const namedVersion = (points: FeaturePoints | undefined, point: string): string | undefined =>
  points ? (points.provides[point] ?? points.requires[point] ?? points.uses[point]) : undefined;

/** Whether a feature's manifest provides an extension point in its token's major (0403): `files.rows` 1 as 1.n. */
export const providesPoint = (points: FeaturePoints | undefined, point: { id: string; version: number }): boolean => {
  const own = points?.provides[point.id];
  return own !== undefined && versionParts(own as `${number}.${number}`).major === point.version;
};

/**
 * What the page parts in use contribute to one of a feature's own points (0146): only where its manifest provides the
 * point, in the token's major, and from those whose manifests name it (0403); each guarded, its failures told.
 */
export function contributionsFor<T>(feature: { id: string }, points: FeaturePoints | undefined, point: ContributionPoint<T>, inUse: readonly { feature: RunningFeature; status: FeatureStatus }[], failed: (from: string, e: unknown) => void): Contributed<T>[] {
  if (!providesPoint(points, point)) {
    throw new Error(`The feature ${feature.id} asks for the contributions to ${point.id} ${point.version}.0, which its manifest does not provide ("provides": { "${point.id}": "${point.version}.0" }).`);
  }
  return contributionsTo({ id: feature.id, provides: [point] }, point, inUse.filter((f) => namesPoint(f.status.points, point.id)).map((f) => f.feature), failed);
}

/**
 * The page contract a feature's manifest requires (`kuraa.page`), where this page does not serve it, newest or an older
 * major through its translation (0403: a page may be another version than its host; 0434 §2): as people read it
 * ('5.3'). Null where it does, or the host has no manifest for it.
 */
export function featureNotServed(points: FeaturePoints | undefined): string | null {
  const asked = points?.requires['kuraa.page'];
  return asked !== undefined && unservedOnPage({ 'kuraa.page': asked }).length ? asked : null;
}

/** What the device must offer for a feature to be any use (0369): the platform's points its manifest requires (0403). */
const platformNeeds = (points: FeaturePoints | undefined): { [point: string]: string } => Object.fromEntries(Object.entries(points?.requires ?? {}).filter(([p]) => p.startsWith('platform.')));

/** What the app gives features. */
export interface FeatureApp {
  api(): HostApi;
  person(): Person;
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
  /** The window's primitives (0417), the shell's: the same for every feature. */
  window: ShellWindow;
  /** A surface opened, or closed, by its id (0417 §2: `ctx.window.open`, `close`), any feature's. */
  openSurface(id: string, arg?: Json, o?: { editor?: EditorView }): void;
  closeSurface(id: string): void;
  setPageAlone(on: boolean): void;
  pageAlone(): boolean;
  onPageAlone(fn: (on: boolean) => void): () => void;
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /** What can be done now, by name (0192), and being told when it may have changed (0369, step 4). */
  commandList(): PaletteCommand[];
  onCommandListChange(fn: () => void): () => void;
  /** A moment a person may feel (0369, step 4), told to every part in use; and being told of each. */
  moment(m: Moment): void;
  onMoment?(fn: (m: Moment) => void): () => void;
  /** What the device may spend now (0389), and being told when it changes. */
  budget(): Budget;
  onBudget(fn: (budget: Budget) => void): () => void;
  /** The workspace's files, as the file tree has them (0157), and being told when they change: of one file edited alone, with it (0835). */
  files(): NavigationFile[];
  onFilesChange(fn: (file?: NavigationFile) => void): () => void;
  /** The files opened lately in this workspace on this device (0955), most recent first, but the one shown now. */
  recentFiles(): string[];
  /** Whether a file a link names is not this person's to read (0960: notYours.ts). */
  notYours?(path: string): boolean;
  /** Whether you may make a file in a folder (0508: mayMake.ts). */
  mayMakeIn?(folder: string): Promise<boolean>;
  /** The device's other workspaces, open (0415): null where there are none. */
  elsewhere?(): Elsewhere | null;
  openMatch(path: string, target: MatchTarget): void;
  /** The host's own calls, offered to components (0089). */
  host: CoreHost;
  explain(error: unknown): { text: string; details: string | null };
  keyLabel(keys: string): string;
  moveFile(from: string, to: string): Promise<void>;
  /** Show a folder in the main area, in a folder view (0096, 0142). */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  /** One of a feature's pages in the main area (0179), and the one shown. */
  showPage(feature: string, page: string, arg: Json, o?: { in?: OpenIn }): boolean;
  shownPage(feature: string): { page: string; arg: Json } | null;
  /** The ways a document can be opened now, and one opened while it is made (1016). */
  waysToOpen?(): WayToOpen[];
  openWhenMade?(title: string, made: Promise<string>, o?: { in?: OpenIn }): void;
  /** Settings, opened at a place (0183). */
  openSettings(place: SettingsPlace): void;
  /** Whether a workspace may be made here, and one made for something of a component's (1086), its API and its opening given. */
  mayMakeWorkspace?(): boolean;
  newWorkspace?(name: string): Promise<{ name: string; api: HostApi; open(): void } | null>;
  /** Files made or changed by a feature's host part (0142): the file list asked for again. */
  filesChanged(): void;
  /** A feature's settings for you (0205, part 4: `ctx.you`), setting them, and being told, by feature, when they change. */
  youSettings(feature: string): FeatureSettings;
  setYouSettings(feature: string, settings: FeatureSettings | null): void;
  onYouSettings(fn: (feature: string) => void): () => void;
  /** A feature's marks on files changed (0093): navigation asks again. */
  marksChanged(): void;
  /** Every component's marks on a file (`kuraa.file-marks`), as navigation has them. */
  marks?(path: string): FileMark[];
  /** A feature's settings or choice changed: ask the host how features stand again. */
  changed(): void;
  /** A workspace file's type, as the client opens it (0123). */
  typeOf(path: string): DocumentType | undefined;
  /** What the page parts in use contribute to one of a feature's own points (0146), guarded. */
  contributions<T>(feature: { id: string }, point: ContributionPoint<T>): Contributed<T>[];
  /** Be told, for a feature, when the page parts in use change (0146). */
  onContributions(feature: string, fn: () => void): () => void;
  /** The name of a folder's own text, as the first provider in use that says (0147). */
  folderText(folder: string, names: readonly string[]): string | null;
  /** The extension of a folder's new documents (1143), where a part says one. */
  newExtension(folder: string): string | null;
  /** Navigation's order and place, and ＋'s new document, for every feature (0147). */
  order(folder: string): string[] | null;
  /** A folder's own icon (1131), and it set. */
  folderIcon?(folder: string): string | null;
  setFolderIcon?(folder: string, icon: string | null): Promise<void>;
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  newFile(folder?: string): Promise<string | null>;
  /** Files from outside added to a folder as they are, as a drop on the file list adds them (0297, 0571): their paths. */
  addFiles(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
  deleteFile(path: string): Promise<(() => Promise<void>) | null>;
  /** A file shown by its format's view inside a contribution (`shown.view`); none where the page has none. */
  shownView?(): ShownView | null;
  /** How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state`); none where not given. */
  syncState?(): SyncStateService | null;
  /** The device's notifications (1114 §2: `kuraa.page.notifications`); none where not given. */
  notifications?(): PageNotificationsService | null;
  /** Documents' rooms (0423 §4: `kuraa.rooms`), the core's; none where not given. */
  rooms?(): RoomsService | null;
  /** What a document's format does in an editor, and block renderers (0423 §4: `kuraa.formats`, `kuraa.blocks`); none where not given. */
  formats?(): FormatsService | null;
  blocks?(): BlocksService | null;
  /** A slot's provider (0417 §7) as a part that uses one reads it: the one chosen, else the first in use; none where none fills it. */
  provider?<K extends Exclude<ProviderSlot, 'themeEditor'>>(slot: K): NonNullable<ShellProviders[K]> | null;
  /** The layer over an editor (0417 §2), in the element it gives, until stopped. */
  overEditor?(element: HTMLElement, view: EditorView): () => void;
  /** A link followed, as ⌘-click does: the `openLink` slot's provider, else the core's. */
  openLink?(href: string, from: string | null): void;
  /** Every component's `editor` commands (0091), and being told when they may have changed. */
  editorCommands?(): EditorCommand[];
  onEditorCommandsChange?(fn: () => void): () => void;
  /** What this device offers (0369): the app's services, or the browser's; none where not given. */
  platform?(): Platform;
}

/** What hosts tell features' page parts, passed on to whoever listens (the core's rooms hear it: rooms.ts). */
export class FeatureMessages {
  private readonly listeners = new Map<string, Set<(message: Json, path: string | null) => void>>();

  on(feature: string, fn: (message: Json, path: string | null) => void): () => void {
    const set = this.listeners.get(feature) ?? new Set();
    set.add(fn);
    this.listeners.set(feature, set);
    return () => set.delete(fn);
  }

  emit(feature: string, message: Json, path: string | null): void {
    for (const fn of [...(this.listeners.get(feature) ?? [])]) {
      try {
        fn(message, path);
      } catch (e) {
        console.error(`[kuraa] the feature ${feature} failed on a message`, e);
      }
    }
  }
}

/**
 * A feature's page part as the core runs it (0417 §3): its id, whether it draws navigation (started before the host has
 * said how features stand), and, while it runs, what its function gave: its contributions (read by whatever is drawn
 * from contributions, `contributionsFor`, the shell's points, as they come and go), its services and its styles. One
 * for each part, made once (its state this core's).
 */
export interface RunningFeature {
  readonly id: string;
  /** It draws navigation, or what navigation shows (`definePage(…, { navigation: true })`). */
  readonly navigation: boolean;
  /** Its contributions while it runs; none while it does not. */
  readonly contributes: readonly Contribution[];
  /** What was left out of what it gave as it started, each in words (1000 K2: no contribution, or one no reader could take). */
  readonly leftOut: readonly string[];
  /** The services it offers while it runs (`PagePart.services`, only those under its own id); null while it does not. */
  services(): { readonly [name: string]: object } | null;
  /**
   * Its function called with its context (every subscription made through it tracked), its styles put on the page:
   * how to stop it (its contributions and services withdrawn, its `close`, its styles taken away, every subscription
   * undone). Throws where its function throws, having undone what it subscribed to.
   */
  start(ctx: PageContext): () => void;
}

/**
 * A page part in use: its record, how its feature stands now (read anew each time), and the context it is started with.
 * The same object, and the same context, for as long as the page is open (0091): how features stand changing (one
 * turned on, a feature's settings saved, a merge) never draws a surface again, nor starts a part again.
 */
export interface ActiveFeature {
  readonly feature: RunningFeature;
  readonly status: FeatureStatus;
  readonly ctx: PageContext;
}

/** Each feature's one ActiveFeature and context, made once and kept; and the services parts offer each other (0298). */
export class FeatureContexts {
  private readonly made = new Map<string, { feature: RunningFeature; active: ActiveFeature; last: FeatureStatus }>();

  /**
   * `live`: how features stand as the host says now (none: what each was last said to be, as assumed). `inUse`: the
   * page parts in use now, whose services others may have.
   */
  constructor(private readonly app: FeatureApp, private readonly messages: FeatureMessages, private readonly live: () => FeatureStatus[], private readonly inUse: () => readonly ActiveFeature[] = () => []) {}

  /**
   * A service a page part in use offers (`PagePart.services`, 0298), by name, as it gave it while it runs; null where
   * the feature whose id names it is not in use, or offers none by that name. A feature's own, asked by itself, is
   * given in use or not yet said to be (a view drawn before the host has said how features stand, as on reload).
   */
  service(name: string, by?: string): object | null {
    const owner = pointOwner(name);
    const provider = this.inUse().find((f) => f.feature.id === owner) ?? (by === owner ? this.made.get(owner)?.active : undefined);
    return provider?.feature.services()?.[name] ?? null;
  }

  /** What this device offers (0369), for which features it can start. */
  platform(): Platform {
    return this.app.platform?.() ?? NO_PLATFORM;
  }

  /** The feature in use, `status` being how it stands where the host has not said (yet). */
  of(feature: RunningFeature, status: FeatureStatus): ActiveFeature {
    let m = this.made.get(feature.id);
    if (!m || m.feature !== feature) {
      const entry: { feature: RunningFeature; active?: ActiveFeature; last: FeatureStatus } = { feature, last: status };
      const current = () => this.live().find((s) => s.id === feature.id) ?? entry.last;
      const ctx = pageContext(feature, current, this.app, this.messages, (name) => this.service(name, feature.id));
      entry.active = { feature, ctx, get status() { return current(); } };
      m = entry as { feature: RunningFeature; active: ActiveFeature; last: FeatureStatus };
      this.made.set(feature.id, m);
    }
    m.last = status;
    return m.active;
  }
}

/**
 * Which features for you and for this device are switched on or off (0417 §10, featureScopes.ts), by id: yours as the
 * host reads them too (feature-kit's `PersonChoices`, 1000 R7), with this device's and the server's name.
 */
export interface FeatureChoices extends PersonChoices {
  server?: Readonly<Record<string, Readonly<ComponentSet>>>;
  device: Readonly<Record<string, boolean>>;
  /** That server's name, to say where a switch is not offered. */
  serverName?: string;
}
export const NO_CHOICES: FeatureChoices = { person: {}, device: {} };

/**
 * Whether a feature is on by its scope's choice (0417 §10): a workspace's always (the host has said); a device's as
 * switched for this device; a person's as `onForYou` says (feature-kit, 1000 R7: the host's reading too); else as its
 * manifest's `onByDefault` says.
 */
export function chosenOn(status: Pick<FeatureStatus, 'id' | 'scope' | 'onByDefault' | 'listedWith'>, choices: FeatureChoices): boolean {
  const scope = status.scope ?? 'workspace';
  if (scope === 'workspace') return true;
  if (scope === 'person') return onForYou(status, choices);
  return choices.device[switchedAs(status)] ?? status.onByDefault === true;
}

/**
 * A device's features on at first for what this one offers (1017), by id, under its own switches: those that draw the
 * page's menus with the system's, where the system draws each of them whole (`popupMenus` 1.4: an iPhone's, which has
 * menus of its own for a long press and ⋯). Only one whose manifest says nothing of `onByDefault`; elsewhere it is off.
 */
export const onAtFirst = (status: readonly FeatureStatus[], platform: Platform): Record<string, boolean> =>
  platform.serves('popupMenus', '1.4') ? Object.fromEntries(status.filter((s) => s.scope === 'device' && s.onByDefault === undefined && SLOT_NAMED.popupMenus in (s.points?.requires ?? {})).map((s) => [switchedAs(s), true])) : {};

/** A person's feature as your default has it (0657), before any exception: feature-kit's `defaultForYou`. */
export const defaultOn = (status: Pick<FeatureStatus, 'id' | 'onByDefault' | 'listedWith'>, choices: FeatureChoices): boolean => defaultForYou(status, choices);

/** A person's feature the server keeping your identity set always on or off (0699): how; null where it did not. */
export const fixedOn = (status: Pick<FeatureStatus, 'id' | 'listedWith'>, choices: FeatureChoices): boolean | null => fixedForYou(status, choices);

/** The id a feature's choice is kept under (0667): feature-kit's. */
export { switchedAs };

/** Exceptions to a person's default (0657): by workspace (its id where it syncs, else its id on this hub's list), each feature on or off. */
export type PersonExceptions = Readonly<Record<string, Readonly<Record<string, boolean>>>>;

/**
 * Settings' view of a person's exceptions (0657): the workspaces of this hub to offer one for, by their key among them;
 * yours for each workspace and this device's; and setting one (true, false) or giving it up (null).
 */
export interface PersonExceptionsView {
  workspaces: { key: string; name: string }[];
  in: PersonExceptions;
  here: Readonly<Record<string, boolean>>;
  setIn: (workspace: string, id: string, on: boolean | null) => void;
  setHere: (id: string, on: boolean | null) => void;
}

/** How a workspace is named among the exceptions: its own id where it syncs, the same on every device; else its id on this hub's list. */
export const exceptionKey = (w: { id: string; workspace?: string }): string => w.workspace ?? w.id;

/** The exceptions as kept: each workspace's switches, those not a switch passed over, an empty one dropped. */
export function exceptionsOf(v: unknown): PersonExceptions {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, Record<string, boolean>> = {};
  for (const [ws, m] of Object.entries(v)) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const switches = Object.fromEntries(Object.entries(m).filter(([, on]) => typeof on === 'boolean')) as Record<string, boolean>;
    if (Object.keys(switches).length) out[ws] = switches;
  }
  return out;
}

/** The exceptions with one workspace's switch for a feature set (true, false) or given up (null). */
export function withException(all: PersonExceptions, workspace: string, id: string, on: boolean | null): PersonExceptions {
  const m = { ...all[workspace] };
  if (on === null) delete m[id];
  else m[id] = on;
  const next = { ...all, [workspace]: m };
  if (!Object.keys(m).length) delete next[workspace];
  return next;
}

/** The exceptions without any for a feature: your default switched, it is that everywhere (0657). */
export function withoutExceptions(all: PersonExceptions, id: string): PersonExceptions {
  let next = all;
  for (const ws of Object.keys(all)) if (id in all[ws]!) next = withException(next, ws, id, null);
  return next;
}

/** Page parts passed over for their version, said once each in the console (0189). */
const saidOtherVersion = new Set<string>();

/**
 * The page parts to use: written for a page contract this page serves, with their feature loaded and on for the
 * workspace, and every feature it requires (0146: the host has already counted those that are off), and with all this
 * device offers that its manifest requires (0369, 0403: `platform.menuBar`). In the order the host lists them. A
 * person's or a device's feature (0417 §10) is on as switched for you or for this device (`choices`); a workspace's for
 * everyone in it, as it is how the workspace is organised (0592: no longer hidden for one person).
 */
export function activeFeatures(parts: Record<string, RunningFeature>, status: FeatureStatus[], contexts: FeatureContexts, choices: FeatureChoices = NO_CHOICES): ActiveFeature[] {
  const by = new Map(status.map((s) => [s.id, s]));
  const usable = (x: string) => {
    const s = by.get(x);
    return !!s?.on && chosenOn(s, choices);
  };
  const inUse = (id: string) => inUseWith(id, usable, (x) => by.get(x)?.requires);
  const out: ActiveFeature[] = [];
  for (const s of status) {
    const feature = parts[s.id];
    const other = feature ? featureNotServed(s.points) : null;
    if (other !== null && !saidOtherVersion.has(s.id)) {
      saidOtherVersion.add(s.id);
      console.warn(`[kuraa] the feature ${s.id}'s page part was written for kuraa.page ${other}; this page offers kuraa.page ${POINTS['kuraa.page']}: not used`);
    }
    if (!feature || other !== null || !inUse(s.id)) continue;
    // What it needs of the device, where this one lacks it: not started here, never pretended (0369). Settings says why.
    if (platformLacks(platformNeeds(s.points), contexts.platform()).length) continue;
    out.push(contexts.of(feature, s));
  }
  return out;
}

/** How a feature stands with others (0146), for Settings › Components: each a list of features' labels, or sentences. */
export interface FeatureRelations {
  /** The features it requires (those providing the points of others' its manifest requires, as the host says). */
  needs: string[];
  /** Of those, what is off here, or switched off for you or this device: why it is not in use. */
  waitingFor: string[];
  /**
   * The points it requires that no component here provides at the version it needs (1000 K10), as people read them:
   * it is never on until one does. Not among `needs`, as no component here is the one it needs.
   */
  unprovided: string[];
  /** The features whose points it contributes to, on either part. */
  addsTo: string[];
  /** The features that contribute to its points. */
  builtOnBy: string[];
  /** Its contributions no feature here can use, and why. */
  passedOver: { point: string; version: number; offered: number[]; owner: string | null }[];
  /** The page contract its manifest requires, where this page does not serve it (0189, 0403): it is not used. */
  otherVersion: string | null;
  /** What its page part needs of the device that this one does not offer (0369), as people read it: it is not used here. */
  lacks: string[];
  /** What the shell refused of it (0417 §2): keys something else has, a surface it cannot place; each in words. */
  refused: string[];
  /** Why its page part could not start (1000 K2): what it threw, its first line; null where it started, or is not in use. */
  couldNotStart: string | null;
}

/** `files.rows@1` as a point. */
const fromKey = (key: string): { id: string; version: number } => ({ id: key.slice(0, key.lastIndexOf('@')), version: Number(key.slice(key.lastIndexOf('@') + 1)) });

/**
 * How each feature the host lists stands with the others (0146): from what it requires and provides, as its manifest
 * says (0403, through the host), and what each part contributes (the host's as the host says, the page's as its part
 * gave while it runs). A contribution reaches only a point on its own part; which part offers a point the manifest
 * does not say, so each is taken to.
 */
export function featureRelations(status: FeatureStatus[], parts: Record<string, RunningFeature>, choices: FeatureChoices = NO_CHOICES, platform: Platform = NO_PLATFORM, formats: ReadonlyMap<string, FeaturePoints & { label?: string }> = new Map()): Map<string, FeatureRelations> {
  // One listed with another (0667) is named as that one, as people see no row of its own: Zotero needs the Library.
  const label = (id: string) => {
    const s = status.find((x) => x.id === id);
    const listed = s?.listedWith ? status.find((x) => x.id === s.listedWith) : undefined;
    return (listed ?? s)?.label ?? formats.get(id)?.label ?? id;
  };
  const owner = pointOwner;
  // Its own points, as its manifest says them (0403), each in its major: the manifest does not say which part offers
  // one, so each part is taken to.
  const own = (s: FeatureStatus) => Object.entries(s.points?.provides ?? {}).map(([id, v]) => ({ id, version: versionParts(v as `${number}.${number}`).major }));
  const hostParts: Extending[] = status.map((s) => ({
    id: s.id,
    provides: own(s),
    contributes: (s.contributes ?? []).map((k) => ({ point: fromKey(k), contribution: null })),
  }));
  const pageParts: Extending[] = status.flatMap((s) => (parts[s.id] ? [{ id: s.id, provides: own(s), contributes: parts[s.id]!.contributes }] : []));
  // The formats' own points (0906: format-pandoc's callout kinds), whose contributions the core gathers for them, on
  // either part: offered, though no feature offers them.
  const formatParts: Extending[] = [...formats].map(([id, points]) => ({ id, provides: own({ points } as FeatureStatus) }));
  hostParts.push(...formatParts);
  pageParts.push(...formatParts);
  const loaded = new Set(status.map((s) => s.id));
  const out = new Map<string, FeatureRelations>();
  for (const s of status) {
    // A point no component here provides the host says as a feature that is never on ('', 0146): said by the point,
    // not by an empty name (1000 K10).
    const needs = [...new Set((s.requires ?? []).filter((r) => r !== '').map(label))];
    const waitingFor = [...new Set((s.requires ?? []).filter((r) => {
      if (r === '') return false;
      const x = status.find((y) => y.id === r);
      return !x?.on || !chosenOn(x, choices);
    }).map(label))];
    const unprovided = (s.requires ?? []).includes('') ? unprovidedOf(s, status, formats, label) : [];
    const same = (a: { id: string; version: number }, b: { id: string; version: number }) => a.id === b.id && a.version === b.version;
    const addsTo = new Set<string>();
    const builtOnBy = new Set<string>();
    for (const halves of [hostParts, pageParts]) {
      const own = halves.find((h) => h.id === s.id);
      // Its contributions to points another feature offers on this part.
      for (const c of own?.contributes ?? []) {
        if (owner(c.point.id) !== s.id && halves.some((h) => (h.provides ?? []).some((p) => same(p, c.point)))) addsTo.add(owner(c.point.id));
      }
      // Other features' contributions to its points on this part.
      for (const h of halves) {
        if (h.id !== s.id && (h.contributes ?? []).some((c) => (own?.provides ?? []).some((p) => same(p, c.point)))) builtOnBy.add(h.id);
      }
    }
    // A contribution to the core's own points, the shell's or the editor's (0417 §5, §2, §1) is the core's to take, not
    // a component's.
    const passed = [...passedOver(hostParts), ...passedOver(pageParts)]
      .filter((x) => x.from === s.id && !(x.point in POINTS) && !/^(kuraa|shell|shown|platform)\./.test(x.point))
      .map((x) => ({ point: x.point, version: x.version, offered: x.offered, owner: loaded.has(owner(x.point)) ? label(owner(x.point)) : null }));
    const part = parts[s.id];
    // Each as people read it; one the device has at an older version, with the version needed (0403).
    const needed = platformNeeds(s.points);
    const lacks = part ? platformLacks(needed, platform).map((name) => (platformServiceOf(`platform.${name}`) && platform.has(name as PlatformServiceName) ? `${platformServiceLabel(name)} ${needed[`platform.${name}`]}` : platformServiceLabel(name))) : [];
    out.set(s.id, { needs, waitingFor, unprovided, addsTo: [...addsTo].map(label), builtOnBy: [...builtOnBy].map(label), passedOver: passed, otherVersion: part ? featureNotServed(s.points) : null, lacks, refused: [], couldNotStart: null });
  }
  return out;
}

/**
 * The points a feature requires that nothing here provides at the version it asks (1000 K10): not the core's (the page's,
 * the host's, the shell's), and not one a loaded component or a format provides at a version serving it. Each as people
 * read it: a loaded component's point by its label, with the version needed.
 */
function unprovidedOf(s: FeatureStatus, status: FeatureStatus[], formats: ReadonlyMap<string, FeaturePoints & { label?: string }>, label: (id: string) => string): string[] {
  const providers = [...status.filter((x) => x.id !== s.id).map((x) => x.points?.provides ?? {}), ...[...formats.values()].map((f) => f.provides ?? {})];
  return Object.entries(s.points?.requires ?? {})
    .filter(([point]) => !(point in POINTS) && !/^(kuraa|shell|shown|platform)\./.test(point))
    .filter(([point, version]) => !providers.some((p) => p[point] !== undefined && serves(p[point] as `${number}.${number}`, version)))
    .map(([point, version]) => {
      const owner = pointOwner(point);
      return status.some((x) => x.id === owner) ? S.components.pointOf(label(owner), point.slice(owner.length + 1), version) : `${point} ${version}`;
    });
}

/** The editor's feature (0423): the owner of the editor's points. */
const EDITOR_FEATURE = pointOwner(Object.keys(EDITOR_POINTS)[0]!);

/**
 * Which feature each part serves (0585, step 1): a feature is a part of another when that is the one feature here it is
 * nothing without (`requires`, 0146), the editor left out as the shell is: drawing in the editor is where a feature
 * shows, not what it belongs to. Zotero is Library sources' (`references.sources`), Kokoro Read aloud's, Comments
 * Annotations'. A feature listed with another (0667, `listedWith`) is that one's part, whatever it requires: Library
 * sources the Library's, and so Zotero too. A part of a part is given the first that is not one; a loop folds nothing.
 */
export function partsOf(status: readonly FeatureStatus[]): Map<string, string> {
  const here = new Set(status.map((s) => s.id));
  const direct = new Map<string, string>();
  for (const s of status) {
    // Listed with another (0667): that one's, whatever it requires.
    if (s.listedWith && s.listedWith !== s.id && here.has(s.listedWith)) {
      direct.set(s.id, s.listedWith);
      continue;
    }
    const served = [...new Set((s.requires ?? []).filter((r) => r && r !== s.id && r !== EDITOR_FEATURE && here.has(r)))];
    if (served.length === 1) direct.set(s.id, served[0]!);
  }
  const out = new Map<string, string>();
  for (const id of direct.keys()) {
    const seen = new Set([id]);
    let top = direct.get(id)!;
    while (direct.has(top) && !seen.has(top)) {
      seen.add(top);
      top = direct.get(top)!;
    }
    if (!seen.has(top)) out.set(id, top);
  }
  return out;
}

/** A path of a feature's own route the app's player may be given (0811): plain segments only. */
const OWN_ROUTE = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;

/**
 * What a page part is given (0417 §3), wherever it is used: the base, `files` and `window`, made from what the app
 * gives. Only what its manifest names (0403), as the host says it now: a service, the device's, the core's; what writes
 * to the workspace is refused, saying the entry it needs, where its manifest's `may` lacks it (0417 §9), as the host
 * refuses its host part. `services`, other features' services by name (0298), where they are in use. Not tracked: a
 * part is started with it tracked (trackedContext).
 */
export function pageContext(feature: { id: string }, status: () => FeatureStatus, app: FeatureApp, messages: FeatureMessages, services: (name: string) => object | null = () => null): PageContext {
  const id = feature.id;
  const named = (point: string) => namesPoint(status().points, point);
  const pm = prosemirrorHold(id, () => status().points);
  const platform = (name: string): object | null => {
    if (!named(`platform.${name}`)) throw new Error(`The feature ${id} uses the device's ${name} without its manifest saying so ("uses": { "platform.${name}": "1.0" }).`);
    // Only where the device offers it at a version serving the one its manifest names (0403): a member since then the
    // app might not have.
    const service = platformServiceOf(`platform.${name}`);
    const points = status().points;
    const asked = points?.requires[`platform.${name}`] ?? points?.uses[`platform.${name}`] ?? points?.provides[`platform.${name}`] ?? '1.0';
    const device = app.platform?.() ?? NO_PLATFORM;
    if (!service || !device.serves(service, asked)) return null;
    const given = device.get(service);
    return service === 'speech' && given ? speechFor(given as SpeechService, device.serves('speech', '1.2')) : given;
  };
  // The app's player asking this feature's own route itself (0811, speech 1.2): the page's `ask` made into its address
  // and headers here, as the page's own `route` asks it, so the page never holds the host's token; an app before 1.2
  // not given it (the page answers `want`), nor anything a page passed in its place. The same object each time.
  let wrapped: { from: SpeechService; to: SpeechService } | null = null;
  const speechFor = (s: SpeechService, asks: boolean): SpeechService => {
    if (wrapped?.from === s) return wrapped.to;
    const player = s.player;
    if (!player) return s;
    const to: SpeechService = {
      ...s,
      player: {
        ...player,
        read: ({ ask, ...rest }: SpeechReading) => {
          const reading: SpeechReading & { host?: SpeechHostAsk } = { ...rest };
          delete reading.host;
          // Only a route of its own: a POST, at a path of plain segments (no `..`, no params, no query).
          if (ask && asks && ask.route.method === 'POST' && OWN_ROUTE.test(ask.route.path) && !ask.route.path.split('/').includes('..')) {
            const { url, headers } = app.api().featureRouteAddress(id, { method: 'POST', path: ask.route.path }, {}, app.person());
            reading.host = { url, headers: { ...headers, 'content-type': 'application/json' }, bodies: ask.bodies.map((b) => JSON.stringify(b ?? null)) };
          }
          return player.read(reading);
        },
      },
    };
    wrapped = { from: s, to };
    return to;
  };
  const host = servicesFor(feature, () => status().points, app.host, app.api);
  const may = (entry: string, doing: string) => {
    if (!status().points?.may.includes(entry)) throw new Error(`The feature ${id} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
  };
  const gated = <A extends unknown[], R>(entry: string, doing: string, run: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
    may(entry, doing);
    return run(...args);
  };
  const settings = () => status().settings ?? {};
  // Its drags (0426 H4), its own items' data kept apart by its id: the page's one copy of what drags. Its file drags
  // (`files`, kuraa.page.files') are made with them whatever its manifest names; `ctx.drag` only where it names
  // kuraa.drag, `ctx.files` only where it names kuraa.page.files, `ctx.window` only where it names kuraa.page.window.
  const drag = pageDrag(id);
  const points = () => status().points;
  return {
    person: () => app.person(),
    // The policy's people, by the names their identities give (0136): what a person's own files are shown as. Two of
    // one name, each with the start of their identity's ID (0292), so a comment says which.
    people: async () => {
      const p = await forThisWorkspace(app.api, (api) => api.peers());
      const out: { [id: string]: string } = {};
      if (p.enabled) for (const x of p.people?.people ?? []) if (x.name?.trim()) out[x.id] = x.tag ? `${x.name.trim()} (${x.tag})` : x.name.trim();
      // Someone who lost their identity, given a new one's place (0686): what the old one made says who they are now (0689).
      if (p.enabled) for (const x of p.people?.people ?? []) if (x.continues && out[x.id] && !out[x.continues.id]) out[x.continues.id] = S.people.continuedAs(x.continues.name?.trim() || out[x.id]!, out[x.id]!);
      return out;
    },
    status,
    you: {
      get: () => app.youSettings(id),
      set: (s) => app.setYouSettings(id, s),
      onChanged: (fn) => app.onYouSettings((which) => {
        if (which === id) fn(app.youSettings(id));
      }),
    },
    settings: {
      get: settings,
      save: async (s) => {
        await app.api().setFeature(id, { settings: s }, app.person());
        app.changed();
      },
      // How the feature stands is the host's answer, which the page follows: told when its settings are other than they were.
      onChanged: (fn) => watch(() => JSON.stringify(settings()), () => fn(settings())),
    },
    route: ((def: RouteDef, input: Parameters<HostApi['featureRoute']>[2] = {}) => forThisWorkspace(app.api, (api) => api.featureRoute(id, def, input, app.person()))) as PageContext['route'],
    // Only where its manifest says it may (0417 §9).
    notify: (text, kind, options) => {
      may('notify', 'tells you something');
      app.notify(text, kind, options);
    },
    platform: (<K extends PlatformServiceName>(name: K) => platform(name)) as PageContext['platform'],
    // The core's by its point (`kuraa.documents`), the editor's, the device's, else another feature's or its own.
    service: ((asked: string | ServicePoint) => {
      // By its point's token (0468) or, as before it, by name; a token of another major than its manifest names, refused.
      const name = serviceName(asked);
      const version = namedVersion(status().points, name);
      const wrongMajor = serviceMajorProblem(asked, version);
      if (wrongMajor) throw new Error(`The feature ${id}: ${wrongMajor}.`);
      // One of the core's in a major this page does not serve, a newer one: none, not the older typed as the newer (1000 K6).
      if (version !== undefined && !servedHere(PAGE_SERVED, name, version, { newerMinor: true })) return null;
      const kuraa = name.startsWith('kuraa.') ? name.slice('kuraa.'.length) : null;
      if (kuraa && kuraa in host) return host[kuraa as CoreService];
      // A file shown by its format's view (`shown.view`). The editor inside a contribution (`editor.embed`) is the editor
      // component's service (0423 step 4), as any part's.
      if (name === SHOWN_VIEW.id) {
        if (!named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
        return app.shownView?.() ?? null;
      }
      // How the workspace syncs (0417 §6), only where its manifest names it: one that never says, where the app gives none.
      if (name === KURAA_SYNC_STATE.id) {
        if (!named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
        return app.syncState?.() ?? NO_SYNC_STATE;
      }
      // The device's notifications (1114 §2), every workspace's and every component's: only where its manifest names
      // the service and says it may read them; an empty list where the app gives none.
      if (name === KURAA_PAGE_NOTIFICATIONS.id) {
        if (!named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
        may('notifications.read', 'reads your notifications');
        return app.notifications?.() ?? NO_NOTIFICATIONS;
      }
      // What a document's format does in an editor, and the blocks drawn in it (0423 §4), only where its manifest names
      // them; ones that say nothing where the app gives none.
      if (name === KURAA_FORMATS.id || name === KURAA_BLOCKS.id) {
        if (!named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
        if (name === KURAA_BLOCKS.id) return app.blocks?.() ?? NO_BLOCKS;
        // A format's editor module is ProseMirror's (1000 K4): held to kuraa.prosemirror.
        const formats = app.formats?.() ?? NO_FORMATS;
        return { ...formats, editor: pm.held('reads a format’s editor module', (type: string) => formats.editor(type)) } satisfies FormatsService;
      }
      // Documents' rooms (0423 §4), only where its manifest names them, each opened only where it says it may
      // (`workspace.live`: the document live, every component's state in it); none where the app gives none.
      if (name === KURAA_ROOMS.id) {
        if (!named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
        const rooms = app.rooms?.();
        return rooms ? ({ open: (path, options) => {
          may('workspace.live', 'opens a document live');
          // Its binding to ProseMirror held to kuraa.prosemirror (1000 K4); the room a view of the core's, this part's
          // alone (1000 K5: its runner found by it, the shell's members out of its reach), closed with it (trackedContext).
          const room = rooms.open(path, options);
          room.prosemirror = pm.held('binds a room to ProseMirror', room.prosemirror);
          return room;
        }, opens: (path) => rooms.opens(path) } satisfies RoomsService) : null;
      }
      // The device's, by the same name (0369): 'platform.speech'.
      if (name.startsWith('platform.')) return platform(name.slice('platform.'.length));
      // Its own (`library.references` the Library's) it provides, whether or not the host has said its manifest yet.
      if (pointOwner(name) !== id && !named(name)) throw new Error(`The feature ${id} uses the service ${name} without its manifest saying so ("uses": { "${name}": "1.0" }).`);
      return services(name);
    }) as PageContext['service'],
    // A slot's provider (0417 §7), only where its manifest names the slot's point (1000 K4: `shell.citing` for citing),
    // as a service is; given where the host has not said its manifest yet.
    provider: (slot) => {
      const point = SLOT_NAMED[slot];
      const p = status().points;
      if (p && !namesPoint(p, point)) throw new Error(`The feature ${id} asks for what provides ${slot} without its manifest saying so ("requires": { "${point}": "${POINTS[point]}" }).`);
      return app.provider?.(slot) ?? null;
    },
    budget: () => app.budget(),
    onBudget: (fn) => app.onBudget(fn),
    moment: (m) => app.moment(m),
    // Moments told to every part in use (0369: haptics).
    onMoment: (fn) => app.onMoment?.(fn) ?? (() => undefined),
    explain: (error) => app.explain(error),
    keyLabel: (keys) => app.keyLabel(keys),
    onMessage: (fn) => messages.on(id, fn),
    onCredentialsChange: (fn) => {
      window.addEventListener(CREDENTIALS_CHANGED, fn);
      return () => window.removeEventListener(CREDENTIALS_CHANGED, fn);
    },
    contributions: (point) => app.contributions(feature, point),
    onContributions: (fn) => app.onContributions(id, fn),
    files: ofPoint<PageFiles>(id, KURAA_PAGE_FILES, 'uses the workspace’s files', points, {
      list: () => app.files(),
      onChange: (fn) => app.onFilesChange(fn),
      recent: () => app.recentFiles(),
      notYours: (path) => app.notYours?.(path) ?? false,
      mayMakeIn: async (folder) => (await app.mayMakeIn?.(folder)) ?? true,
      typeOf: (path) => app.typeOf(path),
      order: (folder) => app.order(folder),
      folderIcon: (folder) => app.folderIcon?.(folder) ?? null,
      setFolderIcon: gated('workspace.edit', 'sets a folder’s icon', async (folder: string, icon: string | null) => app.setFolderIcon?.(folder, icon)),
      folderText: (folder, names) => app.folderText(folder, names),
      elsewhere: () => app.elsewhere?.() ?? null,
      open: (path, at, o) => app.openFile(path, at, o),
      openWhenMade: (title, made, o) => app.openWhenMade?.(title, made, o),
      openMatch: (path, target) => app.openMatch(path, target),
      move: gated('workspace.move', 'moves a file', (from: string, to: string) => app.moveFile(from, to)),
      delete: gated('workspace.delete', 'deletes a file', (path: string) => app.deleteFile(path)),
      create: gated('workspace.create', 'makes a document', (folder?: string) => app.newFile(folder)),
      add: gated('workspace.create', 'adds files', (folder: string, files: File[], paths?: string[], emptyFolders?: string[]) => app.addFiles(folder, files, paths, emptyFolders)),
      place: gated('workspace.edit', 'arranges a folder', (path: string, folder: string, names: string[]) => app.place(path, folder, names)),
      changed: () => app.filesChanged(),
      marksChanged: () => app.marksChanged(),
      marks: (path) => app.marks?.(path) ?? [],
      // A file dragged within the page (0424), as its drags make one (0426 H4).
      dragFile: (element, path) => dragFile(drag, element, path),
      dropTarget: (element, target) => fileDropTarget(drag, element, target),
      // A document's files (0423 §4), asked of the workspace open as each is asked, images kept beside it as this person.
      of: (path) => workspaceFiles(app.api, path, () => app.person()),
    }),
    // The window's primitives, surfaces opened and closed by their id (0417 §2), and what the main area shows.
    window: ofPoint<PageWindow>(id, KURAA_PAGE_WINDOW, 'uses the window', points, {
      ...withoutShell(app.window),
      open: (surface, arg, o) => app.openSurface(surface, arg, o),
      close: (surface) => app.closeSurface(surface),
      showFolder: (folder, view, o) => app.showFolder(folder, view, o),
      showFiles: (paths, view, o) => app.showFiles(paths, view, o),
      showPage: (page, arg, o) => app.showPage(id, page, arg, o),
      shownPage: () => app.shownPage(id),
      waysToOpen: () => app.waysToOpen?.() ?? [],
      openSettings: (place) => app.openSettings(place),
      mayMakeWorkspace: () => app.mayMakeWorkspace?.() ?? false,
      newWorkspace: async (name) => {
        const made = await app.newWorkspace?.(name);
        if (!made) return null;
        // The part's own routes there, and no others: the same as `ctx.route`, of the workspace made.
        return { name: made.name, route: ((def: RouteDef, input: Parameters<HostApi['featureRoute']>[2] = {}) => made.api.featureRoute(id, def, input, app.person())) as PageContext['route'], open: () => made.open() };
      },
      setPageAlone: (on) => app.setPageAlone(on),
      pageAlone: () => app.pageAlone(),
      onPageAlone: (fn) => app.onPageAlone(fn),
      commandList: () => app.commandList(),
      onCommandListChange: (fn) => app.onCommandListChange(fn),
      overEditor: pm.held('draws over the editor', (element: HTMLElement, view: EditorView) => app.overEditor?.(element, view) ?? (() => undefined)),
      openLink: (href, from) => app.openLink?.(href, from),
      editorCommands: () => app.editorCommands?.() ?? [],
      onEditorCommandsChange: (fn) => app.onEditorCommandsChange?.(fn) ?? (() => undefined),
      modalOpen: () => dialogOpen(),
    }),
    drag: ofPoint<PageDrag>(id, KURAA_DRAG, 'drags', points, drag),
  };
}

/**
 * A part of a context that is a point of its own (0434 §5: `ctx.drag`, `ctx.files`, `ctx.window`), as the context gives
 * it: each of its members refused, saying so, where the part's manifest does not name the point (or names `kuraa.page`
 * 5, which gave them all: namesPoint). Asked as each is used, not as the context is made, and given where the host has
 * not said its manifest yet: a navigation part draws (its rows made items and targets, its files listed) before the host
 * has said how features stand (`PageOptions.navigation`), as its own services are given then.
 */
function ofPoint<T extends object>(id: string, point: string, doing: string, points: () => FeaturePoints | undefined, part: T): T {
  const out = {} as T;
  for (const [name, member] of Object.entries(part) as [keyof T & string, unknown][]) {
    out[name] = (typeof member !== 'function' ? member : (...args: unknown[]) => {
      const p = points();
      if (p && !namesPoint(p, point)) throw new Error(`The feature ${id} ${doing} without its manifest saying so ("requires": { "${point}": "${POINTS[point as keyof typeof POINTS]}" }).`);
      return (member as (...a: unknown[]) => unknown)(...args);
    }) as T[keyof T & string];
  }
  return out;
}

/**
 * What of the page is ProseMirror's (0434 §6: prosemirror-kit's `kuraa.prosemirror`), held to a part's manifest naming
 * that point (1000 K4) as ofPoint holds `ctx.files`, `ctx.window` and `ctx.drag` to theirs: the editor's view (a
 * surface's frame's, the open document's, the ⋯ menu's), the window over an editor, a room's binding, a format's editor
 * module. Each refused, saying so, as it is asked; given where the host has not said the manifest yet.
 */
export function prosemirrorHold(id: string, points: () => FeaturePoints | undefined) {
  const held = <A extends unknown[], R>(doing: string, fn: (...a: A) => R) => (...a: A): R => {
    const p = points();
    if (p && !namesPoint(p, KURAA_PROSEMIRROR)) throw new Error(`The feature ${id} ${doing} without its manifest saying so ("requires": { "${KURAA_PROSEMIRROR}": "${PROSEMIRROR_POINTS[KURAA_PROSEMIRROR]}" }).`);
    return fn(...a);
  };
  const opened = new WeakMap<OpenDocument, OpenDocument>();
  return {
    held,
    /** The open document as the part is given it (`opened()`): its view held, the rest as its surface gives it; the same each time. */
    opened: (doc: OpenDocument | null): OpenDocument | null => {
      if (!doc) return null;
      let out = opened.get(doc);
      if (!out) {
        out = markRaw({ ...doc, view: held(READS_VIEW, () => doc.view()) });
        opened.set(doc, out);
      }
      return out;
    },
  };
}
const KURAA_PROSEMIRROR = 'kuraa.prosemirror';

/** The point each slot a part may ask for is (0434 §5), which its manifest names to ask for it (1000 K4). */
const SLOT_NAMED = Object.freeze({ popupMenus: 'shell.popup-menus', citing: 'shell.citing', search: 'shell.search', openLink: 'shell.open-link', folderText: 'shell.folder-text' } as const satisfies { [K in Exclude<ProviderSlot, 'themeEditor'>]: keyof typeof POINTS });
/** What a part reading the editor's view is said to do, refused. */
export const READS_VIEW = 'reads the editor’s view';

/** The points a page part's context is split into (0434 §5): its drags, the workspace's files, the window. */
const KURAA_DRAG = 'kuraa.drag';
const KURAA_PAGE_FILES = 'kuraa.page.files';
const KURAA_PAGE_WINDOW = 'kuraa.page.window';

/** The window's primitives a feature is given: not what is the shell's alone (closing every transient). */
function withoutShell(w: ShellWindow): Omit<FeatureWindow, 'open' | 'close'> {
  const { closeTransients: _shell, ...rest } = w ?? {};
  return rest;
}

/**
 * An answer asked of one workspace that comes once another is open (0189): never
 * given to the feature as the open workspace's (Links had looked one workspace's
 * links up in another's ids). A feature's context is the same in every workspace
 * of the page, so it cannot tell by itself.
 */
export class WorkspaceChanged extends Error {
  constructor() {
    super('Another workspace was opened while this was being asked: its answer is not used.');
    this.name = 'WorkspaceChanged';
  }
}

/** Ask the workspace open now; rejected (WorkspaceChanged) where another is open by the time the answer comes. */
export async function forThisWorkspace<A, T>(current: () => A, ask: (api: A) => Promise<T>): Promise<T> {
  const at = current();
  const answer = await ask(at);
  if (current() !== at) throw new WorkspaceChanged();
  return answer;
}

/** How the workspace syncs where the app does not say (a test's page): never read, never changing. */
const NO_SYNC_STATE: SyncStateService = Object.freeze({ now: () => null, onChange: () => () => undefined });

/** The device's notifications where the app gives none (a test's page): none, and nothing made of them. */
const NO_NOTIFICATIONS: PageNotificationsService = Object.freeze({ here: async () => null, setHere: async () => undefined, now: () => [], onChange: () => () => undefined, seen: async () => undefined, dismiss: async () => undefined, act: async () => undefined, open: () => false, workspaceOf: () => null });

/** Formats and block renderers where the app gives none (a test's page): no editor module, no language, nothing drawn. */
const NO_FORMATS: FormatsService = Object.freeze({ editor: () => null, format: () => null, source: () => null, type: () => null, languages: () => ({}), onChange: () => () => undefined });
const NO_BLOCKS: BlocksService = Object.freeze({ claims: () => null, draw: async () => ({ error: 'Nothing draws blocks here.' }), keep: () => undefined, onChange: () => () => undefined, needs: async () => [], fetch: async () => undefined, edit: async () => null });

type Member = (...args: unknown[]) => unknown;

/**
 * A service as a part is given it (1000 K10): read through to the object offered, never a copy of its own properties, so
 * a class's methods, a getter and a member given later are as it gives them, as the host gives a part a service
 * (part-lifetime.ts' `view`). Each method is called on the service itself, as `wrap` makes it (null: as it is), the same
 * function each time it is read.
 */
function through<T extends object>(service: T, wrap: (key: string, member: Member) => Member | null): T {
  const made = new Map<string, { of: unknown; member: Member }>();
  // Over an object of none of its own whose prototype is the service: a frozen service's members may be given wrapped
  // (a proxy of the service itself must give a frozen member as it is).
  return new Proxy(Object.create(service) as T, {
    get: (_view, key) => {
      const v: unknown = Reflect.get(service, key);
      if (typeof v !== 'function' || typeof key !== 'string') return v;
      let m = made.get(key);
      if (!m || m.of !== v) {
        const called: Member = (...args) => Reflect.apply(v as Member, service, args);
        made.set(key, (m = { of: v, member: wrap(key, called) ?? called }));
      }
      return m.member;
    },
  });
}

/** A service whose calls answer only for the workspace they were asked of (forThisWorkspace). */
function forWorkspaceOnly<T extends object>(service: T, current: () => unknown): T {
  return through(service, (_key, member) => (...args) => {
    const at = current();
    const r = member(...args);
    return r instanceof Promise ? r.then((answer) => {
      if (current() !== at) throw new WorkspaceChanged();
      return answer;
    }) : r;
  });
}

/**
 * The host's services a feature is given (0091): those its manifest names, each the core's point (`kuraa.documents`,
 * 0403), read from `points` each time. Using one it does not name throws, saying so, so what each feature asks of the
 * host is in its manifest. With `current` (the workspace's API now), an answer that comes once another workspace is
 * open is refused (0189).
 */
export function servicesFor(feature: { id: string }, points: () => FeaturePoints | undefined, host: CoreHost, current?: () => unknown): CoreHost {
  const out = {} as CoreHost;
  const made = new Map<CoreService, unknown>();
  for (const name of Object.keys(host) as CoreService[]) {
    Object.defineProperty(out, name, {
      enumerable: true,
      get: () => {
        if (!namesPoint(points(), `kuraa.${name}`)) throw new Error(`The feature ${feature.id} uses the host's ${name} without its manifest saying so ("uses": { "kuraa.${name}": "1.0" }).`);
        const service = host[name];
        if (!current || !service) return service;
        if (!made.has(name)) made.set(name, forWorkspaceOnly(service, current));
        return made.get(name);
      },
    });
  }
  return out;
}

/**
 * A page part's context as it is started (0189), whose subscriptions (to messages, its settings, moments, the files,
 * contributions, the page alone, the budget, and the core's and other features' services' `on…`), its file drags'
 * handles and targets (0424), its drags (0426 H4: items, targets, lists scrolled, `onDrag`), and the popovers and
 * dialogs it opens, and the documents' rooms it opens (`kuraa.rooms`, 1000 K5) are all undone by `undo`, after the
 * part's own `close`: one it forgot is not carried into the next workspace, nor made twice by a part started again, nor
 * left connected. Everything else is the context's own, the same functions.
 */
export function trackedContext(ctx: PageContext): { ctx: PageContext; undo(): void } {
  const stops = new Set<() => void>();
  const track = <A extends unknown[]>(on: (...args: A) => () => void) => (...args: A): (() => void) => {
    const stop = on(...args);
    const once = () => {
      if (!stops.delete(once)) return;
      stop();
    };
    stops.add(once);
    return once;
  };
  // A service's own `on…`, tracked: the core's, and other features' (0298); the rest as it gives it, never copied.
  const tracking = <T extends object>(service: T): T => through(service, (key, member) => (/^on[A-Z]/.test(key) ? track(member as (...a: unknown[]) => () => void) : null));
  // The rooms it opens (`kuraa.rooms`): each closed with it, where it did not close it itself. Each room is a view of the
  // core's of its own (rooms.ts), so its `close` is made the tracked one in place: the room stays the object the part was
  // given (a room's runner is found by it).
  const roomsTracked = (rooms: RoomsService): RoomsService => overlay(tracking(rooms), {
    // Its other members (`opens`, and any a later minor adds) as the service gives them, its own `on…` tracked.
    open: (path, options) => {
      const room = rooms.open(path, options);
      const close = room.close;
      room.close = track((): (() => void) => () => close())();
      return room;
    },
  });
  const services = new Map<string, { of: object; tracked: object }>();
  return {
    ctx: overlay(ctx, {
      // Asked of the context's own each time (one not said throws; one not in use is null), each tracked once.
      service: ((asked: string | ServicePoint) => {
        const s = (ctx.service as (n: string | ServicePoint) => object | null)(asked);
        if (!s || typeof s !== 'object') return s;
        const name = serviceName(asked);
        let m = services.get(name);
        if (!m || m.of !== s) services.set(name, (m = { of: s, tracked: name === KURAA_ROOMS.id ? roomsTracked(s as RoomsService) : tracking(s) }));
        return m.tracked;
      }) as PageContext['service'],
      you: overlay(ctx.you, { onChanged: track(ctx.you.onChanged) }),
      settings: overlay(ctx.settings, { onChanged: track(ctx.settings.onChanged) }),
      onBudget: track(ctx.onBudget),
      onMoment: track(ctx.onMoment),
      onMessage: track(ctx.onMessage),
      onCredentialsChange: track(ctx.onCredentialsChange),
      onContributions: track(ctx.onContributions),
      files: overlay(ctx.files, {
        onChange: track(ctx.files.onChange),
        dragFile: track(ctx.files.dragFile),
        dropTarget: track(ctx.files.dropTarget),
        // A document's files let go of with it, the images' addresses made for them too.
        of: (path: string): DocumentFiles => {
          const files = ctx.files.of(path);
          return { ...files, close: track((f: DocumentFiles) => () => f.close())(files) };
        },
      }),
      // Its drags (0426 H4): its items, targets, lists scrolled and what it watched let go of with it.
      drag: { item: track(ctx.drag.item), target: track(ctx.drag.target), scroll: track(ctx.drag.scroll), onDrag: track(ctx.drag.onDrag) },
      // Its popovers and dialogs (0417): closed with it, as what it heard is stopped; the layers it drew over editors.
      window: overlay(trackedWindow(ctx.window, stops), {
        onPageAlone: track(ctx.window.onPageAlone),
        onCommandListChange: track(ctx.window.onCommandListChange),
        overEditor: track(ctx.window.overEditor),
        onEditorCommandsChange: track(ctx.window.onEditorCommandsChange),
      }),
    }),
    undo: () => {
      for (const stop of [...stops]) {
        try {
          stop();
        } catch (e) {
          console.error('[kuraa] a subscription did not stop cleanly', e);
        }
      }
      stops.clear();
    },
  };
}

/** The window's primitives (0417) for a part's context: the popovers and dialogs it opens closed when it is stopped. */
function trackedWindow<W extends FeatureWindow>(window: W, stops: Set<() => void>): W {
  const tracked = <A extends unknown[]>(open: (...args: A) => ReturnType<FeatureWindow['popover']>) => (...args: A) => {
    const shown = open(...args);
    const stop = () => shown.close('done');
    stops.add(stop);
    void shown.closed.then(() => stops.delete(stop));
    return shown;
  };
  return overlay(window, { popover: tracked(window.popover), dialog: tracked(window.dialog) } as Partial<W>);
}

/**
 * An object as it is but for some members, read through to it for the rest: what it has is never copied, so a member
 * it gives later, or by a getter, is as it gives it.
 */
function overlay<T extends object>(base: T, over: Partial<T>): T {
  return new Proxy(base, { get: (target, key) => (Object.prototype.hasOwnProperty.call(over, key) ? (over as Record<PropertyKey, unknown>)[key] : Reflect.get(target, key)) });
}

/** Each page part's record, made once for it, by this core (pageFeatures). */
export function pageFeatures(): (page: Page) => RunningFeature {
  const made = new WeakMap<Page, RunningFeature>();
  return (page) => {
    let feature = made.get(page);
    if (!feature) made.set(page, (feature = runningFeature(page)));
    return feature;
  };
}

/** A page part as the core runs it: started with its context (tracked), its contributions and services those it gave while it runs. */
function runningFeature(page: Page): RunningFeature {
  const running = shallowRef<readonly Contribution[]>([]);
  const leftOut = shallowRef<readonly string[]>([]);
  let services: { readonly [name: string]: object } | null = null;
  return {
    id: page.id,
    navigation: !!page.navigation,
    get contributes() {
      return running.value;
    },
    get leftOut() {
      return leftOut.value;
    },
    services: () => services,
    start(ctx) {
      const made = trackedContext(ctx);
      let part: PagePart;
      // What it gives held to what the page kit says (1000 K2): one that is no part could not start (thrown, its
      // subscriptions undone); an entry no reader could take left out, said, the rest of it used.
      try {
        const given: unknown = page.page(made.ctx);
        const checked = checkedPagePart(given);
        if ('problem' in checked) {
          // An async part's promise, rejecting later, is not left unhandled: it could not start already.
          if (given && typeof (given as Promise<unknown>).then === 'function') (given as Promise<unknown>).then(undefined, () => undefined);
          throw new Error(checked.problem);
        }
        part = checked.part;
        for (const why of checked.leftOut) console.error(`[kuraa] the feature ${page.id}: ${why}`);
        leftOut.value = checked.leftOut;
      } catch (e) {
        made.undo();
        throw e;
      }
      const styles = part.styles ? addStyles(page.id, part.styles) : null;
      services = ownServices(page.id, part.services, ctx.status().points);
      running.value = [...(part.contributes ?? [])];
      // Its contributions and services withdrawn first (what is drawn of them taken down), then its own close, then its
      // styles and what it subscribed to through its context.
      return () => {
        running.value = [];
        leftOut.value = [];
        services = null;
        try {
          part.close?.();
        } finally {
          styles?.remove();
          made.undo();
        }
      };
    },
  };
}

/**
 * A page part's services (0298), only those named under its feature's id: any other said, and left out. Given as offers
 * (0468) or, as before, by name; an offer of another major than its manifest provides, said and left out.
 */
function ownServices(feature: string, given: PagePart['services'], points?: FeaturePoints): { readonly [name: string]: object } | null {
  if (!given) return null;
  const out: { [name: string]: object } = {};
  const wrong = new Set<string>();
  for (const o of offersOf(given)) {
    const problem = serviceMajorProblem(o.point, points?.provides[o.point.id]);
    if (problem) {
      console.error(`[kuraa] the feature ${feature}'s service ${o.point.id}: ${problem}: left out`);
      wrong.add(o.point.id);
    }
  }
  for (const [name, service] of Object.entries(servicesByName(given) ?? {})) {
    if (wrong.has(name)) continue;
    if (pointOwner(name) !== feature || !service || typeof service !== 'object') {
      console.error(`[kuraa] the feature ${feature}'s service ${name} is not one of its own (${feature}.…), or not an object: left out`);
      continue;
    }
    out[name] = service;
  }
  return out;
}

/** A feature's styles on the page (0417 §3), as it comes into use: taken away (`remove`) as it goes. */
function addStyles(feature: string, css: string): HTMLStyleElement | null {
  if (typeof document === 'undefined') return null;
  const style = document.createElement('style');
  style.dataset.feature = feature;
  style.textContent = css;
  document.head.append(style);
  return style;
}
