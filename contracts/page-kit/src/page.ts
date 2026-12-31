// A feature's page part (0417 §3, `kuraa.page` 6.0): a function of the base context, called as the feature comes into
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
// Its manifest requires `kuraa.page` (`"requires": { "kuraa.page": "6.0" }`); members added within the major are marked
// `@since page 6.n`. The workspace's files (`files`), the window (`window`) and the page's drags (`drag`) are points of
// their own (0434 §5): `kuraa.page.files`, `kuraa.page.window` and `kuraa.drag`, each member marked with its point
// (`@since kuraa.page.files 1.n`), given only to a part whose manifest names it; the window's ProseMirror view is
// `kuraa.prosemirror`'s (0434 §6). `kuraa.page` 5, before they left it, is served, a part naming it given them as
// before (translate/kuraa-page-5.ts).
import type { DocumentType } from '@kuraa-writer/kernel';
import type { WorkspaceFiles } from '@kuraa-writer/format-kit';
import type { EditorView } from '@kuraa-writer/prosemirror-kit';
import { extendingProblem, type Budget } from '@kuraa-writer/feature-kit';
import type { Contributed, Contribution, ContributionPoint, FeatureSettings, FeatureStatus, Json, Offer, Person, ServicePoint } from '@kuraa-writer/feature-kit';
import type { PlatformServiceName, PlatformServices } from '@kuraa-writer/platform-kit';
import type { InputOptional, RouteDef, RouteInput, RouteReply } from '@kuraa-writer/feature-kit';
import type { FeatureWindow } from './window.js';
import type { FileMark } from './marks.js';
import type { SyncStateService } from './sync.js';
import type { RoomsService } from './rooms.js';
import type { BlocksService, FormatsService } from './formats.js';
import type { ProviderSlot, ShellProviders } from './shell.js';
import type { CoreHost, CoreService, DroppedItem, Elsewhere, FeatureServiceName, MatchTarget, Moment, NavigationFile, OpenIn, WayToOpen, PaletteCommand, SettingsPlace } from './index.js';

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
 * What writes is gated by the manifest's `may`, and rejects, saying the entry it needs, where it is not there. The point
 * `kuraa.page.files` (0434 §5): a manifest names it (`"requires": { "kuraa.page.files": "1.0" }`) for its part to be
 * given `ctx.files`.
 * @since kuraa.page.files 1.0
 */
export interface PageFiles {
  /** The workspace's files, as the file tree has them (0157): documents with their titles. */
  list(): NavigationFile[];
  /**
   * Be told when the files may have changed (0157). Returns how to stop. Where one file alone changed as its document
   * is edited (its title, its icon or its conflicts as they are typed), it is given, as it is now (`list()` has it so
   * too), nothing else having changed with it; any other change is told without one (0835). Since kuraa.page.files
   * 1.4: a core before it tells every change without one.
   */
  onChange(fn: (file?: NavigationFile) => void): () => void;
  /**
   * A workspace file's type, as the page opens it (among the formats the host has on), or undefined: whether it has
   * words (`prose`), header fields (`header`), or is Markdown a book is made of (`markdown`) (0123).
   */
  typeOf(path: string): DocumentType | undefined;
  /** A folder's order, as people arranged it (0093): the names in it; null where it has none. */
  order(folder: string): string[] | null;
  /**
   * A folder's own icon (1131), as a document's header has one (`NavigationFile.icon`): an emoji, or one of the app's
   * icons by name; null where it has none. One with text of its own (`folderText`) is drawn by its text's.
   * @since kuraa.page.files 1.13
   */
  folderIcon(folder: string): string | null;
  /**
   * A folder's own icon set, for everyone; null: none. Rejects, saying why, where it may not be.
   * @since kuraa.page.files 1.13
   * @may workspace.edit
   */
  setFolderIcon(folder: string, icon: string | null): Promise<void>;
  /** The name of the file that is a folder's own text (0147), among `names` (what is directly in it); null for none. */
  folderText(folder: string, names: readonly string[]): string | null;
  /**
   * The other workspaces this device holds, open (0415): their documents, and one of them imported into the open
   * workspace for a link to it. Null where there are none. Asked anew each time: workspaces come and go.
   */
  elsewhere(): Elsewhere | null;
  /**
   * The files opened lately in this workspace on this device (0955), most recent first, the one shown now left out (it
   * is where you are): what Go to file lists first, as editors do. At most twenty, by their paths as they are now.
   * @since kuraa.page.files 1.5
   */
  recent(): string[];
  /**
   * Whether a file a link names is not this person's to read (0960): in the workspace but shared with fewer people,
   * which a link shows muted, saying so, and following it says so too. The list's word where it has the file (held but
   * not theirs, 0687); else asked of the host, false until it says, `onChange` told once it says yes. A private file of
   * someone else's leaves nothing of it here, not even its name: false, as for a file not there.
   * @since kuraa.page.files 1.6
   */
  notYours(path: string): boolean;
  /**
   * Whether the person may make a file in a folder ('' the top), and so change what is in it but for a file with a
   * permission of its own (1116): not someone who only reads the workspace (0508), nor in a folder whose permission
   * names others. As the host says; true where the workspace has no rules, or it does not answer. What it gives is for
   * what is offered: the host refuses what may not be changed.
   * @since kuraa.page.files 1.11
   */
  mayMakeIn(folder: string): Promise<boolean>;
  /** A file opened, at a range of its text (offsets in its text) if given; where `in` says (0192), else here. */
  open(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /**
   * A document still being made, opened at once (1016): its title shown where it will be, and the document in its place
   * once `made` gives its path, the cursor in its text. Where `made` fails it closes again, or goes back to what was
   * there; saying why is the component's. Closed meanwhile, it stays closed.
   * @since kuraa.page.files 1.7
   */
  openWhenMade(title: string, made: Promise<string>, o?: { in?: OpenIn }): void;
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
   * feature has asked. Committed; anyone with it open is told. Rejects, saying why, where it cannot be. What puts it
   * back (since kuraa.page.files 1.9, 1109), as an undo does, rejecting where that cannot be; null where nothing of it
   * was held. The feature undoes with it what it did with the delete (prosemirror-kit's `UNDO_WITH`).
   * @may workspace.delete
   */
  delete(path: string): Promise<(() => Promise<void>) | null>;
  /**
   * A new document in a folder ('' the top), opened with the cursor in its text, as navigation's ＋ makes one: its path
   * once made, or null.
   * @may workspace.create
   */
  create(folder?: string): Promise<string | null>;
  /**
   * Files from outside the app added to a folder ('' the top) as files of their own, as a drop on the file list adds
   * them (0209, 0297, 0301; Import's, 0571, for what it does not make documents of): images asked about as images
   * pasted into a document are, any other file added as it is, large ones or many asked about first, the first opened.
   * `paths`, a dropped folder's files' paths in it (its name first), one for each file; `emptyFolders`, its folders
   * with nothing in them (`droppedTree`'s). Their paths once added (none: cancelled, or none could be).
   * @may workspace.create
   * @since kuraa.page.files 1.2
   */
  add(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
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
   * `dropTarget` does. The core's, with the page's one copy of what drags: `drag.item` with a `file` alone. Returns how
   * to stop.
   */
  dragFile(element: HTMLElement, path: string | (() => string | null)): () => void;
  /**
   * An element made a target for a workspace file or folder dragged within the page (0424): the file tree's rows, a
   * set's, an element `dragFile` made a handle. Of targets one inside another, the innermost that accepts the drag
   * takes it. A drag from another window of the app is none (its path is its own workspace's, 0136), nor are files
   * dragged in from the computer (`drag.target`'s `outside`). A `drag.target` taking file drags alone. Returns how to
   * stop.
   */
  dropTarget(element: HTMLElement, target: FileDropTarget): () => void;
  /**
   * The workspace's files as a document reaches them (0423 §4: format-kit's `WorkspaceFiles`, which an editor gives its
   * format and the parts over its title): its bibliography's text, its images shown, images pasted or dropped into it
   * kept beside it (as this person), who made a commit. Through the host, the token never in an address; images shown
   * from addresses made for this page, let go of as it is closed (`close`), or as the part stops.
   */
  of(path: string): DocumentFiles;
}

/**
 * The workspace's files as a document reaches them (`PageFiles.of`), until closed.
 * @since kuraa.page.files 1.0
 */
export interface DocumentFiles extends WorkspaceFiles {
  /** Let go of the images' addresses made for it. */
  close(): void;
}

/**
 * A workspace file or folder dragged within the page, as a drop target is told of it (`PageFiles.dropTarget`).
 * @since kuraa.page.files 1.0
 */
export interface FileDrag {
  /** Its path; a folder's ends in `/`. */
  readonly path: string;
  /** Those going with it, where several are dragged at once (`Dragged.together`). @since kuraa.page.files 1.12 */
  readonly together?: readonly string[];
  /** Whether ⌥ (Alt) is held now (0182: a link made where it is dropped). */
  readonly altKey: boolean;
  /** Where the pointer is now, in the window (as an event's `clientX` and `clientY`). */
  readonly x: number;
  readonly y: number;
}

/**
 * What an element that takes files dragged within the page does with them (`PageFiles.dropTarget`).
 * @since kuraa.page.files 1.0
 */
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

// ── Drags (0426 H4: `ctx.drag`), made with the page's one copy of Pragmatic drag and drop (0161): a component's rows
// dragged and dropped, where they land by an edge or a tree's instruction (Pragmatic's own hitboxes), lists scrolled
// while something is dragged near their edges, and files and folders from the computer. One copy, as a drag starts in
// one component and ends in another (a set's row on a pane), and the phone's touch drags (0347) are made from the page's
// own drag events. The point `kuraa.drag` (0434 §5): a manifest names it (`"requires": { "kuraa.drag": "1.0" }`) for
// its part to be given `ctx.drag`. A file's drag (`files.dragFile`, `files.dropTarget`) is `kuraa.page.files`': the
// core's own shape, made with these but showing none of Pragmatic's.

/**
 * A side of an element a drop lands by: a `vertical` hitbox's top or bottom, a `horizontal` one's left or right.
 * @since kuraa.drag 1.0
 */
export type DragEdge = 'top' | 'bottom' | 'left' | 'right';

/**
 * How a tree's row lies (Pragmatic's tree-item hitbox): an open folder's (`expanded`), the last in its folder's, or any other.
 * @since kuraa.drag 1.0
 */
export type TreeItemMode = 'standard' | 'expanded' | 'last-in-group';

/**
 * Where on a tree's row a drop lands (Pragmatic's tree-item hitbox, as its instructions are): above it, below it, into
 * it, out of its folder to `desiredLevel` (the last row in a folder, dragged left of its indent), or what was wanted
 * where it is blocked.
 * @since kuraa.drag 1.0
 */
export type TreeInstruction =
  | { type: 'reorder-above'; currentLevel: number; indentPerLevel: number }
  | { type: 'reorder-below'; currentLevel: number; indentPerLevel: number }
  | { type: 'make-child'; currentLevel: number; indentPerLevel: number }
  | { type: 'reparent'; currentLevel: number; indentPerLevel: number; desiredLevel: number }
  | { type: 'instruction-blocked'; desired: Exclude<TreeInstruction, { type: 'instruction-blocked' }> };

/**
 * How a drop target says where on it a drop lands: by its nearer edge, top or bottom (`vertical`, a list's rows) or
 * left or right (`horizontal`, cards in a row), or by a tree's instruction, from the row's level, the indent per level
 * and how the row lies.
 * @since kuraa.drag 1.0
 */
export type DragHitbox = 'vertical' | 'horizontal' | { tree: { indent: number; level: number; mode: TreeItemMode } };

/**
 * Where on a drop target a drop lands, as its hitbox says: an edge, or a tree's instruction; neither, for one with no hitbox.
 * @since kuraa.drag 1.0
 */
export interface DropPlace {
  readonly edge: DragEdge | null;
  readonly instruction: TreeInstruction | null;
}

/**
 * Something dragged, as a drop target and `onDrag` are told of it.
 * @since kuraa.drag 1.0
 */
export interface Dragged {
  /**
   * What an item of this component's own carries (`item`'s `data`); undefined for any other's, whose data is kept
   * apart by its component's id. A component keeps its own lists apart within it by what it puts here.
   */
  readonly data?: unknown;
  /** The workspace file or folder (a folder's ending in `/`) it carries too, as the file tree's rows do (`item`'s `file`); else null. */
  readonly file: string | null;
  /**
   * All the files and folders it carries, where several chosen together are dragged by one of them (1118): in the file
   * tree's order, a folder's ending in `/`, none that is in a folder among them (so `file` itself may be there only as
   * the folder it is in). Absent where `file` goes alone.
   * @since kuraa.drag 1.1
   */
  readonly together?: readonly string[];
  /** Files and folders dragged in from the computer (to a target that takes them: `outside`). */
  readonly outside: boolean;
  /**
   * The computer's files and folders dropped, taken while the drop goes on (as `droppedItems` takes them: walk them
   * with `droppedFiles`); none until the drop, and none for a drag of the page.
   */
  readonly items: readonly DroppedItem[];
  /** Whether ⌥ (Alt) is held now. */
  readonly altKey: boolean;
  /** Where the pointer is now, in the window (as an event's `clientX` and `clientY`). */
  readonly x: number;
  readonly y: number;
}

/**
 * What an element made an item to drag carries (`PageDrag.item`).
 * @since kuraa.drag 1.0
 */
export interface DragItem {
  /**
   * Its component's own data, which only its own targets read (a function is asked as the drag starts). Kept in the
   * page, never in the drag's own data, so a drag from another window is none of it.
   */
  data?: unknown;
  /**
   * A workspace file or folder it carries too (a function asked as the drag starts; null: none now): a file's drag, as
   * the file tree's rows make one, which the main area's panes, the editor (⌥) and every file target take.
   */
  file?: string | (() => string | null);
  /**
   * What goes with that file, itself among them, where it is one of several chosen together (asked as the drag starts;
   * undefined: it goes alone), as `Dragged.together` has them. The drag's image says how many.
   * @since kuraa.drag 1.1
   */
  together?: () => readonly string[] | undefined;
  /**
   * What it does dropped on workspace files, wherever the page or another component shows them (`DragTarget.files`: a
   * row of the file tree, a card): a keyword given to them. `takes`: whether to this file; where to none of an
   * element's, the element is no place for it. Neither part knows the other.
   * @since kuraa.drag 1.2
   */
  onFiles?: { takes(path: string): boolean; drop(paths: readonly string[]): void };
}

/**
 * What an element that takes drags does with them (`PageDrag.target`).
 * @since kuraa.drag 1.0
 */
export interface DragTarget {
  /**
   * Whether it takes this drag here now, asked again as it moves (and ⌥ is pressed): where not said, its own items, a
   * file's drag, and (`outside`) the computer's files.
   */
  accepts?(dragged: Dragged, where: DropPlace): boolean;
  /** Where on it a drop lands (a function asked as the pointer moves: a tree's row changes as it opens); none where unsaid. */
  hitbox?: DragHitbox | (() => DragHitbox);
  /** It takes files and folders from the computer too (0297, 0301): `items` at the drop. */
  outside?: boolean;
  /**
   * It stays where the drag lands while the pointer is between it and the next, as long as it is over a target holding
   * both (Pragmatic's stickiness): a list's rows, the list a target too.
   */
  sticky?: boolean;
  /**
   * The workspace files it shows, asked as a drag comes over it (those chosen with one among them): an item that does
   * something with files (`DragItem.onFiles`) is dropped on it whatever it takes itself, the page marking it meanwhile;
   * neither `over` nor `drop` is told of that.
   * @since kuraa.drag 1.2
   */
  files?(): readonly string[];
  /** What the pointer says a drop does: `move` where not said. */
  effect?: 'move' | 'copy' | 'link';
  /**
   * Told where a drop would land on it, as that changes, while it is the innermost target taking the drag; null once it
   * is not (gone from it, another inside it taking it, dropped, or the drag given up): to show it.
   */
  over?(where: DropPlace | null, dragged: Dragged | null): void;
  /** Dropped on it, as the innermost target taking it (one inside another taking it too leaves it be). */
  drop(dragged: Dragged, where: DropPlace): void;
}

/**
 * A drag of the page, as `onDrag` is told of it: begun, moved, ended (dropped on a target that took it, or not).
 * @since kuraa.drag 1.0
 */
export interface DragProgress {
  readonly phase: 'start' | 'move' | 'end';
  readonly dragged: Dragged;
  /** At its end, whether a target took it. */
  readonly dropped: boolean;
}

/**
 * Drags (0426 H4), with the page's one copy of what drags: a component's rows dragged and dropped, by edges or a tree's
 * instructions, lists scrolled near their edges, and the computer's files. Each returns how to stop, and is undone as
 * the part stops.
 * @since kuraa.drag 1.0
 */
export interface PageDrag {
  /** An element made an item to drag: its own data, a workspace file's drag, or both. Not dragged while it carries neither. */
  item(element: HTMLElement, item: DragItem): () => void;
  /**
   * An element made a target for drags: its own items, a file's drag (from any component), the computer's files
   * (`outside`). Of targets one inside another, the innermost that takes the drag is told of it.
   */
  target(element: HTMLElement, target: DragTarget): () => void;
  /** An element scrolled while something is dragged near its edges (a drag of the page, or the computer's files). */
  scroll(element: HTMLElement): () => void;
  /** Be told as a drag of the page (an item's, not the computer's files) begins, moves and ends: what is being dragged, to show it. */
  onDrag(fn: (drag: DragProgress) => void): () => void;
}

/**
 * The window (0417 §3): its primitives (a menu, a popover, a dialog, a choice, the questions; surfaces opened and closed
 * by their id), and what the main area, Settings and the page alone show. The point `kuraa.page.window` (0434 §5): a
 * manifest names it (`"requires": { "kuraa.page.window": "1.0" }`) for its part to be given `ctx.window`.
 * @since kuraa.page.window 1.0
 */
export interface PageWindow extends FeatureWindow {
  /** A folder ('' the top level) shown in the main area, in a folder view (0142): whether it was. */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /**
   * Several files shown together in the main area (0150), as those chosen in the file list are: in a folder view that
   * offers selections (`view` as `feature:view`, else the one last shown for a selection, else the first). Whether they
   * were: false where no component gives one.
   * @since kuraa.page.window 1.5
   */
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  /** One of its pages shown in the main area, in a document's place, with what it is to show (0179): whether it was. */
  showPage(page: string, arg: Json, o?: { in?: OpenIn }): boolean;
  /** The page of its own shown in the main area, and what it shows, if one is (0179). */
  shownPage(): { page: string; arg: Json } | null;
  /**
   * The ways a document can be opened in the window as it is now (1016), `here` first: asked as a menu of them opens,
   * as the window's width changes them.
   * @since kuraa.page.window 1.3
   */
  waysToOpen(): WayToOpen[];
  /** Settings opened at a place (0183): where something it says is to be set. */
  openSettings(place: SettingsPlace): void;
  /**
   * Whether a workspace may be made here, by `newWorkspace` (1086): asked as what offers it is drawn.
   * @since kuraa.page.window 1.4
   */
  mayMakeWorkspace(): boolean;
  /**
   * A new workspace made for something of the part's own (a site linked whole to it, 1086): the person asked in the
   * app's own dialog, `name` suggested. Once made, and before it is opened, the part's own routes there; null where
   * they cancelled. Not opened by itself: `open` does, once what it is for is in place.
   * @since kuraa.page.window 1.4
   */
  newWorkspace(name: string): Promise<MadeWorkspace | null>;
  /**
   * The page alone (0120): the open document, or a folder's view with documents to write in (1131), and nothing else on
   * the screen, full screen where the platform allows; left by asking again, by Escape, by leaving full screen, and when
   * neither is shown.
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
  /**
   * The layer over an editor (0417 §2: find's bar, opened by its id over that editor), drawn in `element`, which the
   * editor gives for it over its view, for as long as that view is shown: the shell keeps the frames in it (one open at a
   * time, Escape, focus given and taken back), and a surface opened by `open` goes over the editor named, the one with
   * the focus, else the open document's. An editor inside another (a composition's) has its own. Returns how to stop.
   * ProseMirror's view, so `kuraa.prosemirror`'s (0434 §6).
   * @since kuraa.prosemirror 1.2
   */
  overEditor(element: HTMLElement, view: EditorView): () => void;
  /**
   * A link followed, as ⌘-click does in a document: by the `openLink` slot's provider (a component's own kind: a
   * document by its id), else the core's: a web address where the system opens it, a file of the workspace, written
   * relative to `from` (the document it is in), opened here.
   */
  openLink(href: string, from: string | null): void;
  /**
   * Every component's `editor` commands (0091), by feature and id, with their keys where they have some: what an editor
   * binds while it has the focus, each done by that feature's `editor.plugins` contribution in its document.
   */
  editorCommands(): EditorCommand[];
  /** Be told when what `editorCommands()` gives may have changed. Returns how to stop. */
  onEditorCommandsChange(fn: () => void): () => void;
  /**
   * Whether a modal dialog is open over the page, or the document's menu (0160: the page's one stack of them, the last
   * on top): keys meant for the page behind it wait. An editor asks before it takes the focus back or holds keys typed
   * for itself (0423 §3).
   */
  modalOpen(): boolean;
}

/**
 * A workspace made by `PageWindow.newWorkspace` (1086).
 * @since kuraa.page.window 1.4
 */
export interface MadeWorkspace {
  /** What it is called. */
  readonly name: string;
  /** The part's own routes, asked of that workspace and not of the open one. */
  readonly route: PageContext['route'];
  /** It opened, Settings closed. */
  open(): void;
}

/**
 * A component's `editor` command (`PageWindow.editorCommands`).
 * @since kuraa.page.window 1.0
 */
export interface EditorCommand {
  /** The feature whose it is, and its id within the feature. */
  readonly feature: string;
  readonly id: string;
  readonly label: string;
  /** Its keys, as key bindings write them, where it has some. */
  readonly keys?: string;
}

/**
 * What a page part is given (0417 §3): the base (who, how the feature stands, its settings, its routes, the device, the
 * services it names), the workspace's files, and the window; the files, the window and the drags each only where its
 * manifest names their point (0434 §5). Every subscription made through it is undone as the part stops, after its own
 * `close`.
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
   * as the definition says, and a signal to stop it. Rejects with a RouteError (`code`, `message`, `status`). A route
   * whose reply streams (`streamOf`, 0907, kuraa.page 6.1) answers with its chunks as they come, an AsyncIterable:
   * `for await (const c of await ctx.route(ASK, { body, signal }))`; one that fails on the way throws its RouteError
   * from the loop, and the signal aborted or the loop left stops it, the handler's signal aborted.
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
   * (`kuraa.rooms`, 0423 §4: a document's live state, `workspace.live` in its `may`); what a document's format does in an
   * editor and the blocks drawn in it (`kuraa.formats`, `kuraa.blocks`, 0423 §4). Ask each time it is wanted.
   *
   * Asked by its point's token (0468): `ctx.service(KURAA_RENDERS)`, `ctx.service(REFERENCE_LIBRARIES)`, which gives
   * the service's type; refused (it throws) for a token of another major than its manifest names. The core's
   * (`always`) are always given; another feature's are null where it is not in use. Asked by name, as before 0468,
   * until page-kit's next planned major (0434 §2).
   */
  service<T extends object>(point: ServicePoint<T> & { readonly always: true }): T;
  service<T extends object>(point: ServicePoint<T>): T | null;
  /** @deprecated Since 0468: by its point's token (`ctx.service(KURAA_SYNC_STATE)`). */
  service(name: 'kuraa.sync-state'): SyncStateService;
  /** @deprecated Since 0468: by its point's token. */
  service(name: 'kuraa.rooms'): RoomsService;
  /** @deprecated Since 0468: by its point's token. */
  service(name: 'kuraa.formats'): FormatsService;
  /** @deprecated Since 0468: by its point's token. */
  service(name: 'kuraa.blocks'): BlocksService;
  /** @deprecated Since 0468: by its point's token. */
  service<K extends CoreService>(name: `kuraa.${K}`): CoreHost[K];
  /** @deprecated Since 0468: by its point's token. */
  service<T extends object = object>(name: FeatureServiceName): T | null;
  /**
   * A slot's provider (0417 §7), as the part that uses one reads it: the one chosen in Settings, where it is in use,
   * else the first in use that fills it; null where none does. Citing (`citing`: 0177) for an editor, say. Ask each time
   * it is wanted: which one fills it changes as components come and go and the choice is changed. Only where the
   * part's manifest names the slot's point (`shell.citing` for `citing`, as `requires`), else it throws, saying so. What
   * it gives is guarded as a contribution is: a function of it that throws or rejects gives nothing (undefined).
   */
  provider<K extends Exclude<ProviderSlot, 'themeEditor'>>(slot: K): NonNullable<ShellProviders[K]> | null;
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
  contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
  /** Be told when what is contributed to its points may have changed. Returns how to stop. */
  onContributions(fn: () => void): () => void;
  /**
   * The workspace's files. Only where its manifest names `kuraa.page.files` (0434 §5): each refuses, saying so, where it
   * does not.
   * @since kuraa.page.files 1.0
   */
  files: PageFiles;
  /**
   * The window. Only where its manifest names `kuraa.page.window` (0434 §5): each refuses, saying so, where it does not.
   * @since kuraa.page.window 1.0
   */
  window: PageWindow;
  /**
   * Drags (0426 H4): items, targets, lists scrolled, the computer's files, with the page's one copy of what drags. Only
   * where its manifest names `kuraa.drag` (0434 §5): each refuses, saying so, where it does not.
   * @since kuraa.drag 1.0
   */
  drag: PageDrag;
}

/**
 * A page part's context in `kuraa.page` 5 (0434 §2, §5): the same shape as 6's, but `drag`, `files` and `window` given
 * whatever its manifest names, where 6 gives each only to a part naming its point (`kuraa.drag`, `kuraa.page.files`,
 * `kuraa.page.window`). What a part whose manifest names `kuraa.page` 5 is given, through its translation
 * (translate/kuraa-page-5.ts).
 * @since kuraa.page 5.0
 */
export type PageContext5 = PageContext;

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
   * Another feature has one with `ctx.service(POINT)`, only where its manifest names it, while both are in use; gone as
   * this part stops. Given as offers (0468), `[offer(PDF_LINKS, links)]`, each checked against its point's type; a map
   * of names, as before 0468, is taken until page-kit's next planned major (0434 §2).
   */
  services?: readonly Offer[] | { readonly [name: FeatureServiceName]: object };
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
 * @since kuraa.page 6.0
 */
export function definePage(id: string, page: PageFunction, options: PageOptions = {}): Page {
  return Object.freeze({ id, page, ...(options.navigation ? { navigation: true } : {}) });
}

/** Whether a page module's export is a page part (`definePage`). */
export const isPage = (x: unknown): x is Page =>
  !!x && typeof x === 'object' && typeof (x as Page).id === 'string' && typeof (x as Page).page === 'function';

/** How a value a part gave is said, briefly: `false`, `null`, a string, an object. */
const said = (v: unknown): string => (v === null || typeof v === 'boolean' || typeof v === 'number' || v === undefined ? String(v) : typeof v === 'string' ? 'a string' : Array.isArray(v) ? 'a list' : `${typeof v === 'function' ? 'a function' : 'an object'}`);

/**
 * What is wrong with a contribution's value where the readers of its point take more than its type can hold them to,
 * in words, or null: a `shell.menus` menu's commands each with an id and a label (the commands of every component are
 * read in one list, where one with no id would stop them all).
 */
function contributionValueProblem(c: Contribution): string | null {
  if (c.point.id !== 'shell.menus') return null;
  const v = c.contribution as { commands?: unknown } | null | undefined;
  if (v === undefined || v === null) return null;
  if (typeof v !== 'object') return `its contribution to ${c.point.id} ${c.point.version} is ${said(v)}, not a menu ({ commands, … })`;
  if (v.commands === undefined) return null;
  if (!Array.isArray(v.commands)) return `its contribution to ${c.point.id} ${c.point.version} has commands that are not a list`;
  for (const [i, cmd] of (v.commands as unknown[]).entries()) {
    const x = cmd as { id?: unknown; label?: unknown } | null;
    if (!x || typeof x !== 'object') return `its contribution to ${c.point.id} ${c.point.version} has a command (the ${i + 1}.) that is ${said(cmd)}`;
    if (typeof x.id !== 'string' || !x.id) return `its contribution to ${c.point.id} ${c.point.version} has a command (the ${i + 1}.${typeof x.label === 'string' ? `, "${x.label}"` : ''}) with no id`;
    if (typeof x.label !== 'string') return `its contribution to ${c.point.id} ${c.point.version} has a command ("${x.id}") with no label`;
  }
  return null;
}

/**
 * A part as its page function returned it (`page(ctx)`), held to what `PagePart` says (1000 K2): the part to run, with
 * what was left out of it, each in words (an entry of `contributes` that is no contribution, or one its point's readers
 * could not take); or why it could not start at all (`problem`): a promise (an `async` page function: a part is given
 * at once, what takes time started from it), something that is no part, a `contributes` that is no list, `styles` not
 * text, `close` no function. The page runs each part through it as it starts, `kuraa-component check` and the fakes
 * too, so that an author meets what the page would refuse.
 */
export function checkedPagePart(given: unknown): { part: PagePart; leftOut: string[] } | { problem: string } {
  if (given === undefined || given === null) return { part: {}, leftOut: [] };
  if (typeof (given as { then?: unknown }).then === 'function') return { problem: 'its page function returned a promise (is it async?): a part is given at once, and what takes time is started from it' };
  if (typeof given !== 'object' || Array.isArray(given)) return { problem: `its page function returned ${said(given)}, not a part ({ contributes, services, styles, close })` };
  const part = given as PagePart;
  if (part.contributes !== undefined && !Array.isArray(part.contributes)) return { problem: `its contributes is ${said(part.contributes)}, not a list of contributions (contribute(point, …))` };
  if (part.styles !== undefined && typeof part.styles !== 'string') return { problem: `its styles are ${said(part.styles)}, not CSS as text` };
  if (part.close !== undefined && typeof part.close !== 'function') return { problem: `its close is ${said(part.close)}, not a function` };
  if (!part.contributes) return { part, leftOut: [] };
  const leftOut: string[] = [];
  const contributes: Contribution[] = [];
  for (const [i, c] of (part.contributes as readonly unknown[]).entries()) {
    const shape = extendingProblem({ id: '', contributes: [c as Contribution] });
    const problem = shape ? `its contributes' entry ${i + 1} is ${said(c)}, not a contribution (contribute(point, …))` : contributionValueProblem(c as Contribution);
    if (problem) leftOut.push(`${problem}: left out`);
    else contributes.push(c as Contribution);
  }
  return { part: leftOut.length ? { ...part, contributes } : part, leftOut };
}
