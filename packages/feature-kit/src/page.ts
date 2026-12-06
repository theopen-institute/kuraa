// A feature's page part (0417 §3, `kuraa.page` 5.0): a function of the base context, called as the feature comes into
// use in the open workspace, which returns its contributions to the points it plugs into (the shell's, a surface's, the
// core's), the styles it puts on the page while it is on, and how to stop. It replaced feature 4's page half, whose 25
// members became contributions, and whose `activate` is the function itself.
//
// ```ts
// export default definePage('acme.words', (ctx) => {
//   const counts = wordCounts(ctx);            // what its contributions share lives here
//   return {
//     contributes: [contribute(INSPECTOR_SECTIONS, { … })],
//     styles: css,                             // on the page while it is on
//     close() { counts.stop(); },
//   };
// });
// ```
//
// The base context is identity and what every contribution needs; `files` and `window` carry the rest, each gated by
// its manifest's `may` where it writes (0417 §9). A contribution closes over the context: a point gives a drawn one only
// what is that point's own (the folder a view shows, the foot's document), never the base again.
//
// Its manifest requires `kuraa.page` (`"requires": { "kuraa.page": "5.0" }`); members added within the major are marked
// `@since page 5.n`.
import type { DocumentType } from '@kuraa-writer/kernel';
import type { Budget } from './budget.js';
import type { Contributed, Contribution, ExtensionPoint, FeatureSettings, FeatureStatus, Json, Person } from './index.js';
import type { PlatformServiceName, PlatformServices } from './platform.js';
import type { InputOptional, RouteDef, RouteInput, RouteReply } from './routes.js';
import type { FeatureWindow } from './window.js';
import type { FileMark } from './marks.js';
import type { SyncStateService } from './sync.js';
import type { RoomsService } from './rooms.js';
import type { CoreHost, CoreService, Elsewhere, FeatureServiceName, MatchTarget, Moment, NavigationFile, OpenIn, PaletteCommand, SettingsPlace } from './client.js';

/** A feature's settings for the workspace (its manifest's own), committed for everyone in it. */
export interface PageSettings {
  /** As the host says they stand now. */
  get(): FeatureSettings;
  /**
   * Changed for the workspace (committed, for everyone in it). Rejects, saying why, where this person may not, or where
   * they are not as its host part's schema says (`HostFeature.settings`, 0417 §4).
   */
  save(settings: FeatureSettings): Promise<void>;
  /** Be told when they change, here or by anyone in the workspace. Returns how to stop. */
  onChanged(fn: (settings: FeatureSettings) => void): () => void;
}

/** A feature's settings for you (0205, part 4), apart from the workspace's: yours wherever you are. */
export interface PageYou {
  get(): FeatureSettings;
  /** Replaced whole (null: none). */
  set(settings: FeatureSettings | null): void;
  /** Be told when they change, here or on another computer of yours. Returns how to stop. */
  onChanged(fn: (settings: FeatureSettings) => void): () => void;
}

/**
 * The workspace's files (0417 §3), as the file tree has them: read, opened, and changed as navigation changes them.
 * What writes is gated by the manifest's `may`, and rejects, saying the entry it needs, where it is not there.
 */
export interface PageFiles {
  /** The workspace's files, as the file tree has them (0157): documents with their titles. */
  list(): NavigationFile[];
  /** Be told when the files may have changed (0157). Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * A workspace file's type, as the page opens it (among the formats the host has on), or undefined: whether it has
   * words (`prose`), header fields (`header`), or is Markdown a book is made of (`markdown`) (0123).
   */
  typeOf(path: string): DocumentType | undefined;
  /** A folder's order, as people arranged it (0093): the names in it; null where it has none. */
  order(folder: string): string[] | null;
  /** The name of the file that is a folder's own text (0147), among `names` (what is directly in it); null for none. */
  folderText(folder: string, names: readonly string[]): string | null;
  /**
   * The other workspaces this device holds, open (0415): their documents, and one of them imported into the open
   * workspace for a link to it. Null where there are none. Asked anew each time: workspaces come and go.
   */
  elsewhere(): Elsewhere | null;
  /** A file opened, at a range of its text (offsets in its text) if given; where `in` says (0192), else here. */
  open(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /** A file opened at a match (0089): a line, where on it, and the words, found again as it has been typed since. */
  openMatch(path: string, target: MatchTarget): void;
  /**
   * A file or folder moved or renamed, as the file tree's rename does: what is kept beside it goes with it, it is
   * committed, and anyone with it open follows it. Rejects, saying why, where it cannot be.
   * @may workspace.move
   */
  move(from: string, to: string): Promise<void>;
  /**
   * A file (or a folder, all in it) deleted, as navigation's Delete… does once the person says so, without asking: the
   * feature has asked. Committed; anyone with it open is told. Rejects, saying why, where it cannot be.
   * @may workspace.delete
   */
  delete(path: string): Promise<void>;
  /**
   * A new document in a folder ('' the top), opened with the cursor in its text, as navigation's ＋ makes one: its path
   * once made, or null.
   * @may workspace.create
   */
  create(folder?: string): Promise<string | null>;
  /**
   * A file or folder put in a folder ('' the top) at a place, as navigation does (0093): moved there if it is elsewhere,
   * the folder's order made `names`. Whether it was done.
   * @may workspace.edit
   */
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  /** Files its host part made or changed (0142): the file list, and navigation, asked for again. */
  changed(): void;
  /** Its marks on files changed (0093): every surface showing files asks for them again. */
  marksChanged(): void;
  /**
   * The facts about a file or folder (its path ending in `/`) that every component in use gives it (0417 §6:
   * `kuraa.file-marks`), in the order components are listed: what the file tree shows of it, for a surface of its own.
   */
  marks(path: string): FileMark[];
  /**
   * An element made a handle for dragging a workspace file or folder within the page (0424): its path (a folder's
   * ending in `/`), or a function asked as a drag starts (null: nothing to drag now). What it drags is a file's drag
   * as the file tree's rows make one: the main area's panes take it (opened there, or in a pane beside, 0178), as every
   * `dropTarget` does. The core's, with the page's one copy of what drags. Returns how to stop.
   */
  dragFile(element: HTMLElement, path: string | (() => string | null)): () => void;
  /**
   * An element made a target for a workspace file or folder dragged within the page (0424): the file tree's rows, a
   * set's, an element `dragFile` made a handle. Of targets one inside another, the innermost that accepts the drag
   * takes it. A drag from another window of the app is none (its path is its own workspace's, 0136), nor are files
   * dragged in from the computer (`droppedItems`). Returns how to stop.
   */
  dropTarget(element: HTMLElement, target: FileDropTarget): () => void;
}

/** A workspace file or folder dragged within the page, as a drop target is told of it (`PageFiles.dropTarget`). */
export interface FileDrag {
  /** Its path; a folder's ends in `/`. */
  readonly path: string;
  /** Whether ⌥ (Alt) is held now (0182: a link made where it is dropped). */
  readonly altKey: boolean;
  /** Where the pointer is now, in the window (as an event's `clientX` and `clientY`). */
  readonly x: number;
  readonly y: number;
}

/** What an element that takes files dragged within the page does with them (`PageFiles.dropTarget`). */
export interface FileDropTarget {
  /** Whether it takes this drag now (asked again as it moves, or ⌥ is pressed): every one, where not said. */
  accepts?(drag: FileDrag): boolean;
  /** What the pointer says a drop does: `move` where not said. */
  effect?: 'move' | 'copy' | 'link';
  /** A drag it takes come over it (true), or gone from it or dropped (false): for it to show it is a target. */
  over?(on: boolean): void;
  /** Dropped on it. */
  drop(drag: FileDrag): void;
}

/**
 * The window (0417 §3): its primitives (a menu, a popover, a dialog, a choice, the questions; surfaces opened and closed
 * by their id), and what the main area, Settings and the page alone show.
 */
export interface PageWindow extends FeatureWindow {
  /** A folder ('' the top level) shown in the main area, in a folder view (0142): whether it was. */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /** One of its pages shown in the main area, in a document's place, with what it is to show (0179): whether it was. */
  showPage(page: string, arg: Json, o?: { in?: OpenIn }): boolean;
  /** The page of its own shown in the main area, and what it shows, if one is (0179). */
  shownPage(): { page: string; arg: Json } | null;
  /** Settings opened at a place (0183): where something it says is to be set. */
  openSettings(place: SettingsPlace): void;
  /**
   * The page alone (0120): the open document and nothing else on the screen, full screen where the platform allows;
   * left by asking again, by Escape, by leaving full screen, and when no document is open.
   */
  setPageAlone(on: boolean): void;
  /** Whether the page is alone now. */
  pageAlone(): boolean;
  /** Be told when the page is alone, and when it is not any more. Returns how to stop. */
  onPageAlone(fn: (on: boolean) => void): () => void;
  /** What can be done now, by name (0192): the core's own commands and every component's that may be used here. */
  commandList(): PaletteCommand[];
  /** Be told when what `commandList()` gives may have changed. Returns how to stop. */
  onCommandListChange(fn: () => void): () => void;
}

/**
 * What a page part is given (0417 §3): the base (who, how the feature stands, its settings, its routes, the device, the
 * services it names), the workspace's files, and the window. Every subscription made through it is undone as the part
 * stops, after its own `close`.
 */
export interface PageContext {
  /** You, as the app knows you. */
  person(): Person;
  /**
   * The workspace's people, by identity ID, each by the name the workspace knows them by (0136); none for one not
   * synced with devices. Asked of the host each time: keep what it says a while.
   */
  people(): Promise<{ [id: string]: string }>;
  /** The feature as the host says it stands for the open workspace. */
  status(): FeatureStatus;
  /** Its settings for you, apart from the workspace's (0205, part 4). */
  you: PageYou;
  /** Its settings for the workspace. */
  settings: PageSettings;
  /**
   * One of its own routes on the host, typed from its definition (0417 §8: `defineRoute`): its params, query and body
   * as the definition says, and a signal to stop it. Rejects with a RouteError (`code`, `message`, `status`).
   */
  route<D extends RouteDef>(def: D, ...input: InputOptional<D> extends true ? [RouteInput<D>?] : [RouteInput<D>]): Promise<RouteReply<D>>;
  /**
   * Say something in passing, as the page shows its notices. `document`: it is about the open document, and goes when
   * another is opened (0136).
   * @may notify
   */
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
  /**
   * A service of the device's (0369), as the app it runs in (or the browser) offers it; null where this device has none.
   * Ask each time it is wanted. Throws for one its manifest does not name (`uses`, 0403).
   */
  platform<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
  /**
   * A service by name, only one its manifest names (0403), else it throws: the core's (`kuraa.documents`, `kuraa.renders`,
   * `kuraa.tools`, `kuraa.code`, `kuraa.publications`, `kuraa.backups`); the editor's (`editor.embed`: an editor inside a contribution)
   * and the views of shown files' (`shown.view`: a file shown by its format), typed in `@kuraa-writer/editor/contract`;
   * another feature's page part's (`PagePart.services`), or its own (null where that feature is not in use here); the
   * device's (`platform.speech`); how the workspace syncs (`kuraa.sync-state`, 0417 §6); documents' rooms
   * (`kuraa.rooms`, 0423 §4: a document's live state, `workspace.live` in its `may`). Ask each time it is wanted.
   */
  service(name: 'kuraa.sync-state'): SyncStateService;
  service(name: 'kuraa.rooms'): RoomsService;
  service<K extends CoreService>(name: `kuraa.${K}`): CoreHost[K];
  service<T extends object = object>(name: FeatureServiceName): T | null;
  /** What the device may spend now (0389): whether to save its battery, its data, whether it is online. */
  budget(): Budget;
  /** Be told when the budget changes. Returns how to stop. */
  onBudget(fn: (budget: Budget) => void): () => void;
  /** Say a moment a person may want to feel (0369): something put in place by a drag, done, refused. */
  moment(moment: Moment): void;
  /**
   * Be told of each moment said, the core's or a component's (0369: haptics, which has the device feel it). Returns how
   * to stop.
   */
  onMoment(fn: (moment: Moment) => void): () => void;
  /** An error in plain words, and what was actually said, as the page says errors everywhere. */
  explain(error: unknown): { text: string; details: string | null };
  /** Keys as key bindings write them ('Mod-Shift-f'), as this system shows them (⇧⌘F, Ctrl+Shift+F). */
  keyLabel(keys: string): string;
  /** Be told what its host part tells (`tell`): with the path it was about, if any. Returns how to stop. */
  onMessage(fn: (message: Json, path: string | null) => void): () => void;
  /** Be told when the person's credentials change (0298), or what is kept with them. Returns how to stop. */
  onCredentialsChange(fn: () => void): () => void;
  /**
   * What the components in use contribute to one of its own points (0146), in the order components are listed: each
   * function guarded. Throws if its manifest does not provide the point (`provides`, 0403).
   */
  contributions<T>(point: ExtensionPoint<T>): Contributed<T>[];
  /** Be told when what is contributed to its points may have changed. Returns how to stop. */
  onContributions(fn: () => void): () => void;
  /** The workspace's files. */
  files: PageFiles;
  /** The window. */
  window: PageWindow;
}

/** What a page part gives, as it starts: its contributions, its services, its styles, and how to stop. */
export interface PagePart {
  /**
   * Its contributions to points (`contribute(point, …)`): the shell's, a surface's, the core's, another component's.
   * Used only while both are in use; what it requires its manifest says (`requires`, 0403).
   */
  contributes?: readonly Contribution[];
  /**
   * Services it offers other features' page parts (0298), each by a name under its own id (`devices.pdf-links`) that
   * its manifest provides (0403), its type published from its `/contract`: made here, its context in their closure.
   * Another feature has one with `ctx.service(name)`, only where its manifest names it, while both are in use; gone as
   * this part stops.
   */
  services?: { readonly [name: FeatureServiceName]: object };
  /** CSS put on the page while the feature is on, and taken away as it goes out of use. */
  styles?: string;
  /** Called as it goes out of use, or another workspace is opened, before what it subscribed to is undone. */
  close?(): void;
}

/** A page part's function: given the context, it starts, and says what it contributes. */
export type PageFunction = (ctx: PageContext) => PagePart | void;

/** How a page part is started, beside its function. */
export interface PageOptions {
  /**
   * It draws navigation, or what navigation shows (a surface in the navigation region, the sidebar's views): started as
   * the page opens, as if on, before the host has said how features stand (and with no workspace open), so that the
   * page does not start without navigation and then change; stopped once the host says it is not in use. Kept running
   * from one workspace to the next while it is in use in both.
   */
  navigation?: boolean;
}

/** A feature's page part (0417 §3), as `definePage` makes it: the feature's id, and its function. */
export interface Page {
  /** Its feature's id, as its manifest's `brings` names it. */
  readonly id: string;
  /** Called as the feature comes into use in the open workspace. */
  readonly page: PageFunction;
  /** It draws navigation, or what navigation shows: started before the host has said how features stand. */
  readonly navigation?: boolean;
}

/**
 * A feature's page part (0417 §3): its feature's id, as its manifest's `brings` names it, and a function of the base
 * context, called as the feature comes into use, which returns its contributions, its services, its styles and how to
 * stop; with `{ navigation: true }` where it draws navigation or what navigation shows. A page module's default export
 * (or a list of them).
 * @since kuraa.page 5.0
 */
export function definePage(id: string, page: PageFunction, options: PageOptions = {}): Page {
  return Object.freeze({ id, page, ...(options.navigation ? { navigation: true } : {}) });
}

/** Whether a page module's export is a page part (`definePage`). */
export const isPage = (x: unknown): x is Page =>
  !!x && typeof x === 'object' && typeof (x as Page).id === 'string' && typeof (x as Page).page === 'function';
