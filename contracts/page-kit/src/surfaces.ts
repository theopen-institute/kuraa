// A surface (0417 §2, 0418 §5): whatever the shell places, in a region of the window or in its layer. The shell keeps
// the frame: where it is, focus given as it opens and returned as it closes, one transient at a time in a layer and
// Escape closing it, the keys that open it checked against the one keyboard map, its narrow form on a small screen,
// and the frame's role and label. Everything inside the frame is the surface's own, drawn into the element `mount` is
// given, as every contribution is drawn.
//
// A surface is a contribution to the shell's point, `shell.surfaces` (`contribute(SHELL_SURFACES_2, { … })`), and the
// manifest of the feature contributing it requires the point (`"requires": { "shell.surfaces": "2.0" }`). It is opened by
// its keys (`opens`), or by any page half with `ctx.window.open(id, arg)`.
//
// shell.surfaces 2.0 (0434 §5): the same members as 1's, but the editor's views (`SurfaceFrame.editor`,
// `SurfaceDocument.view()`), ProseMirror's, are `kuraa.prosemirror`'s, so that a ProseMirror major majors that point
// alone; a surface reading them names it too. Its members are marked `@since shell.surfaces 2.n`; 1's token and type stay
// beside them (`SHELL_SURFACES`, `Surface1`), marked `@since shell.surfaces 1.0`, until a planned major of page-kit
// (0434 §2), and 1.2 is served (src/translate/shell-surfaces-1.ts).
import type { EditorView } from '@kuraa-writer/prosemirror-kit';
import type { FileIcon } from '@kuraa-writer/kernel';
import { contributionPoint, type ContributionPoint } from '@kuraa-writer/feature-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { ConnectionInfo, OpenDocumentFields, DocumentVersion, FeatureState, SearchField, WorkspaceMenuItem } from './index.js';
import type { OpenDocument } from './shell.js';
import type { WindowClosing, WindowMenuItem } from './window.js';

/**
 * A region of the window (0417 §2): `navigation`, the column at the left (the sidebar), one surface at a time;
 * `side`, the right-hand column (the inspector's); `beside`, next to the open document (today's side panels); `foot`,
 * a low strip at the page's foot, for a count or a status (0120), each beside the others, shown while the page is alone
 * too. A surface in a region stays until it is closed. @since shell.surfaces 2.0
 */
export type SurfaceRegion = 'navigation' | 'side' | 'beside' | 'foot';

/**
 * A place in the window's layer, for what comes and goes (0417 §2): `dialog`, over the whole page, modal (quick open);
 * `over`, over the open document's top left (the Outline's); `over-editor`, over an editor's top right, each editor
 * its own (find's bar). One surface at a time in each: one opened closes the one before. @since shell.surfaces 2.0
 */
export type SurfaceLayer = 'dialog' | 'over' | 'over-editor';

/** Where the shell places a surface: in a region, or in the layer. @since shell.surfaces 2.0 */
export type SurfacePlace = { region: SurfaceRegion; layer?: never } | { layer: SurfaceLayer; region?: never };

/**
 * A surface's form on a small screen (0294's widths), which the shell uses where the window is that narrow:
 *
 * - `drawer`: drawn out from the window's left edge over the page, at a phone's width (700px and less);
 * - `sheet`: a sheet over the page's lower part, as wide as the page, below 900px;
 * - `full`: the whole window, at a phone's width;
 * - `hidden`: not shown at a phone's width (navigation's own menu stands in for one in `navigation`).
 *
 * Where not said: a drawer in `navigation`, a sheet in `side` and `beside`, and in the layer as on a computer.
 * @since shell.surfaces 2.0
 */
export type SurfaceNarrow = 'drawer' | 'sheet' | 'full' | 'hidden';

/** How a surface is opened by its keys: a command the shell makes for it. @since shell.surfaces 2.0 */
export interface SurfaceOpens {
  /**
   * The command's id among its feature's commands (a menu names it as `{ command }`): the surface's id after its
   * feature's where not said (`open`, for `quickopen.open`; the feature's id, for a surface named by it alone). Not one
   * of the feature's own `commands`.
   */
  command?: string;
  /**
   * Its keys, as key bindings write them ('Mod-p'): checked against the one keyboard map as the feature comes into
   * use, and refused where something else has them already (the app, a format's editor, another feature), which
   * Settings › Components says.
   */
  keys?: string;
  /** What the shortcuts sheet says its keys do: its label where not said; false: not listed. */
  help?: string | false;
  /** Whether its keys close it while it is open (true where not said). False: opened again (`onShown`). */
  toggle?: boolean;
}

/**
 * The frame the shell keeps around a surface, as the surface is given it. What a frame in a region or a layer has of
 * its own: the navigation region's, the core's navigation (`navigation`); the over-editor layer's, its editor
 * (`editor`). @since shell.surfaces 2.0
 */
export interface SurfaceFrame {
  /** The surface's id. */
  readonly id: string;
  /** What it was last opened with (`ctx.window.open(id, arg)`); undefined, opened by its keys, or in a region. */
  arg(): Json | undefined;
  /**
   * Be told when it is opened again while it is open (its keys where it does not toggle, `ctx.window.open`), with what
   * it was opened with; in the navigation region, when navigation is shown again after being put away. Returns how to
   * stop.
   */
  onShown(fn: (arg: Json | undefined) => void): () => void;
  /** Closed now, by the surface itself (its ×, a choice made): focus given back. In `navigation`: put away. */
  close(): void;
  /** Whether its narrow form is in use now (the window is as narrow as its form is for). */
  narrow(): boolean;
  /**
   * The editor it is over, in the over-editor layer; null elsewhere. ProseMirror's view, so `kuraa.prosemirror`'s (0434
   * §5): a surface reading it names that point.
   * @since kuraa.prosemirror 1.2
   */
  readonly editor: EditorView | null;
  /**
   * The open document, beside which it is drawn (in `beside`, `side`, `foot`, and the `over` and `dialog` layers);
   * null in `navigation` and over an editor. Its members say "none" while no document is open.
   */
  readonly document: SurfaceDocument | null;
  /**
   * In the dialog layer: while held, Escape and a click outside do not close it (something it started is under way, as
   * an import). Elsewhere it does nothing.
   */
  hold(on: boolean): void;
  /**
   * The core's navigation, in the navigation region (the workspace, its connection, the core's menus, the views,
   * putting navigation away); null elsewhere.
   */
  readonly navigation: NavigationRegion | null;
}

/** The open document, as a surface beside it is given it (`SurfaceFrame.document`). @since shell.surfaces 2.0 */
export interface SurfaceDocument {
  /** Its path, if one is open (it changes: `onChange` says when); the document's while a version is shown in its place. */
  path(): string | null;
  /**
   * Its live view, while it is open and ready; null while a version is shown in its place. ProseMirror's view, so
   * `kuraa.prosemirror`'s (0434 §5): a surface reading it names that point. As `opened()?.view()` gives it, where the
   * open document's surface is ProseMirror's.
   * @since kuraa.prosemirror 1.2
   */
  view(): EditorView | null;
  /** Its state for the surface's feature, while it is open. */
  state(): FeatureState | null;
  /** Its header (front matter), where its format has one and it is open and ready; changing it is an edit as any other. */
  header(): OpenDocumentFields | null;
  /** When it was last written to its file, and how many edits made here have not reached the host yet. */
  sync(): { path: string; writtenAt: string | null; unsynced: number } | null;
  /** Be told when it changes: another is opened, it is edited, its state changes, a version is shown. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Show a version of it in its place (0317), read only; null, the document again. */
  showVersion(version: DocumentVersion | null): void;
  /** The version shown in its place (its id), if one is. */
  shownVersion(): string | null;
  /**
   * The open document as its surface gives it (`OpenDocument`, 0423 §3): its common reads, any editor's, and the view
   * beside them; null while none is open or ready, and while a version is shown in its place.
   */
  opened(): OpenDocument | null;
}

/**
 * What the core gives a surface in the navigation region (`SurfaceFrame.navigation`): the workspace, its connection, the
 * core's menus, the search, the views, and putting navigation away. Everything here is the core's: navigation only
 * places it. @since shell.surfaces 2.0
 */
export interface NavigationRegion {
  /**
   * The open workspace's name (with none open: what to call the list of
   * workspaces), and whether there is a menu of workspaces (workspaceMenu) to
   * offer: none on a host of one folder alone. `id`: the open workspace's ('' on
   * a host of one folder alone; none while none is open): steady while its name
   * settles as it opens, or is changed, so what navigation keeps for it (the view
   * shown, 0176) is kept by this. `search`: where the workspace has its search (0878, a parameter of the workspace's):
   * a view opened over the files (`view`, 0276), or built in above them (`built-in`, 0877: a notes workspace's);
   * absent from a core before it, a view.
   * @since shell.surfaces 2.6 (`search`)
   */
  workspace(): { name: string; open: boolean; menu: boolean; id?: string; search?: 'view' | 'built-in' };
  connection(): ConnectionInfo;
  /** Be told when the workspace, its connection, the views, the surfaces' buttons, navigationHidden(), navigationButton() or windowButtons() change. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * The core's menu of workspaces (switch, add, sync, Settings), under an element; `more`, navigation's own items,
   * drawn below the workspaces and apart from them (0429: the person's views). One of `more` checked is the place
   * navigation shows, and the open workspace is then not checked, so the menu has one ✓. With no menu of workspaces
   * (`workspace().menu` false), `more` alone.
   */
  workspaceMenu(
    at: HTMLElement,
    more?: WorkspaceMenuItem[],
    /**
     * `chosen`: told of a workspace chosen from this menu, the open one too, before it is opened (0429: navigation
     * then shows it, leaving a person's view).
     * @since shell.surfaces 2.0
     */
    o?: {
      chosen?(id: string): void;
      /**
       * The workspaces alone, to choose among: none to add, no Settings, not `more` (0429: *Into ▾* above a view of yours).
       * @since shell.surfaces 2.0
       */
      workspacesOnly?: boolean;
      /**
       * `false`: no Settings at the menu's foot, navigation drawing its own button for it beside the menu's (0770).
       * @since shell.surfaces 2.5 (a core before it keeps its Settings there)
       */
      settings?: boolean;
    },
  ): void;
  /** Settings, opened at the open workspace (with none open, at yours): for navigation's own button for it (0186). */
  settings(): void;
  /**
   * The sync's trouble (`connection().trouble`, 0377), pressed: the workspace synced again at once, and Settings opened
   * where the trouble is seen to (its devices, or its online copy).
   */
  syncTrouble(): void;
  /**
   * The core's ＋ menu (New file, New folder…, and what the views add), under an element; pressed again, it closes.
   * `first`, items before the core's, apart from them (0568: navigation's views, at the shown one's name, its menu and
   * ＋'s one). @since shell.surfaces 2.3 (`first`; a core before it shows its own items alone)
   */
  newMenu(at: HTMLElement, first?: WindowMenuItem[]): void;
  /** Whether ＋'s menu is open (for its button's aria-expanded). */
  newMenuOpen(): boolean;
  /** A new document, at once (0097: ＋): opened with the cursor in its text, no file until something is written in it. */
  newDocument(): void;
  /** The keys for a new document (0156), as key bindings write them: 'Mod-n' in the desktop app (its File menu's), 'Mod-Alt-n' in a browser, which keeps ⌘N for a window. */
  newDocumentKeys(): string;
  /**
   * Where `newDocument` makes it (0378): where the person is, the folder shown or the open file's folder, as a path
   * with no `/` at the end; '' for the top level. For ＋'s tooltip, to say so.
   */
  newDocumentIn(): string;
  /**
   * Whether the person may make a file where `newDocument` makes it (0508): not someone who only reads the workspace,
   * nor in a folder whose permission names others. Where not, navigation offers no ＋. Absent from a core before it:
   * offered. @since shell.surfaces 2.1
   */
  mayMakeHere?(): boolean;
  /**
   * A new document by its title, where `newDocument` makes it, made and opened, the cursor in its text (1108: Return in
   * the search built in, with nothing found); one there already by that name opened instead. Whether it was: false where
   * it could not be made, once that is said. Absent from a core before it. @since shell.surfaces 2.9
   */
  newNamed?(title: string): Promise<boolean>;
  /** The workspace's surfaces beside the document with an icon (`Surface.icon`), to offer as buttons. */
  panelButtons(): { feature: string; id: string; label: string; keys?: string; icon: FileIcon }[];
  /** One of `panelButtons` pressed: its surface opened, or asked again where it is open. */
  askPanel(feature: string, id: string): void;
  /**
   * The workspace's search (0156), where a feature in use has one: what its
   * field says while empty, what it finds (a tooltip), and the keys that put
   * the cursor in it; whether it is drawn while nothing is typed too (`empty`,
   * 0217). Null: no search to offer.
   */
  search(): { placeholder: string; hint?: string; keys?: string; empty?: boolean } | null;
  /** What the search finds for what is in the field, drawn into an element (by the search's feature); returns how to take it down. */
  mountSearch(element: HTMLElement, field: SearchField): () => void;
  /** Be told when the search's keys are pressed (⇧⌘F): put the cursor in the field. Returns how to stop. */
  onSearchAsked(fn: () => void): () => void;
  /**
   * The navigation views that are on, from every feature (their contributions to `shell.views`, 0424), each to draw
   * where navigation chooses; `keys`: those that show it, where it has any it was given (0176); `scope`, whose it is
   * (0429, `NavigationView.scope`; shell.surfaces 1.1), `'workspace'` where the view does not say.
   */
  views(): { key: string; label: string; icon?: FileIcon; keys?: string; scope?: 'workspace' | 'person'; mount(element: HTMLElement): () => void }[];
  /**
   * Be told when a view is asked for by its keys (0176), by its key (`feature:view`): navigation shows it, with the
   * focus in it. The core shows navigation first, if it was put away. Returns how to stop.
   */
  onViewAsked(fn: (key: string) => void): () => void;
  /**
   * Move a file or folder into a folder ('' for the top), as a drop on navigation; with those dragged `together` with it,
   * where several are, since shell.surfaces 2.10 (1118).
   */
  move(path: string, folder: string, together?: readonly string[]): void;
  /** Hide navigation (0168): put away, until it is shown again by its keys, or by the core's quiet button where it was. */
  hideNavigation(): void;
  /** Show navigation again, put away. */
  showNavigation(): void;
  /** Whether navigation is put away (0168). */
  navigationHidden(): boolean;
  /** The keys that hide navigation and show it again ('Mod-\\'), as key bindings write them. */
  navigationKeys(): string;
  /**
   * Whether the core draws the button that puts navigation away and shows it again, in the window's row above it
   * (0514): navigation then draws none of its own. It changes with the window's width (`onChange` says so). Absent, a
   * core that does not: navigation draws its own. A core since 0565 answers false: navigation draws its own.
   * @since shell.surfaces 2.1
   */
  navigationButton?(): boolean;
  /**
   * Room, in px, that navigation leaves at its top line's left for the window's own buttons, where the window's title
   * bar is drawn over the page (a Mac's, 0514) and navigation's column runs to the window's top (0565); 0 where there
   * are none. Navigation lets the window be dragged by what in that line is not a control. `onChange` says when it
   * changes (full screen, the window's width). Absent, a core that draws a row over navigation for them.
   * @since shell.surfaces 2.2
   */
  windowButtons?(): number;
}

/**
 * What a surface draws, into the element of its frame, and how to stop: told how it closed (`escape`, `away`: the
 * shell closed it, its editor gone, another opened in the layer as `replaced`; `done`: its own `close`), once it is off
 * the page and focus is back where the shell gives it. A transient surface is drawn each time it opens; one in a
 * region, while it is in place. @since shell.surfaces 2.0
 */
export type SurfaceMount = (element: HTMLElement, surface: SurfaceFrame) => ((how: WindowClosing) => void) | void;

/** A surface (0417 §2): a contribution to `shell.surfaces`. @since shell.surfaces 2.0 */
export interface Surface {
  /**
   * Its id, as `ctx.window.open` names it: its feature's id (`quickopen`, `sidebar`), or that, a dot, and a name of its
   * own (`find.bar`). One id is one surface: a second by the same id is refused.
   */
  id: string;
  /** What it is called: the frame's label for a screen reader, its command's name, the shortcuts sheet's line. */
  label: string;
  place: SurfacePlace;
  /** Its keys, and the command that opens it. Without: opened by `ctx.window.open` alone (or in place, in a region). */
  opens?: SurfaceOpens;
  /** Its form on a small screen. */
  narrow?: SurfaceNarrow;
  /**
   * About the open document (beside it, closed while none is open, and its command offered only then), or the
   * workspace (the default). `shown`: open beside a file shown as it is too (a PDF); `versions`: open while a version of
   * the document is shown in its place.
   */
  about?: 'document' | 'workspace';
  shown?: boolean;
  versions?: boolean;
  /** Its icon, drawn as a file's is: a workspace's surface in `beside` with one is offered as a button where navigation is. */
  icon?: FileIcon;
  /**
   * In the navigation region: whether it is the workspace's navigation, offering the workspaces and Settings (the
   * default). False: a bar of its own there, and the core's menu stays at the upper left.
   */
  navigation?: boolean;
  /**
   * The frame's role where its place's is not what it is ('search', for find's bar). Its place's: `navigation` in the
   * navigation region, `complementary` in `side` and `beside`, `dialog` in the dialog layer, `region` over the document
   * or an editor.
   */
  role?: string;
  /**
   * The points it offers (0418 §5), declared in its feature's `/contract`, which other components contribute to: each
   * provided by its feature's manifest.
   */
  offers?: readonly ContributionPoint[];
  /** Drawn into its frame's element, given the frame: its feature's context is in `definePage`'s closure. */
  mount: SurfaceMount;
}

/** `shell.surfaces` 2.x, a contribution point and provider contract, passed on by the navigation frame and `kuraa.page.window`: the shell's surfaces (0417 §2): a feature contributes one with `contribute(SHELL_SURFACES_2, …)`. @since shell.surfaces 2.0 */
export const SHELL_SURFACES_2 = contributionPoint<Surface>('shell.surfaces', 2);

/**
 * A surface in shell.surfaces 1: the same shape as 2's, its frame's editor view (`SurfaceFrame.editor`) and the open
 * document's (`SurfaceDocument.view()`) given whatever its manifest names, where 2 has them `kuraa.prosemirror`'s
 * (0434 §5). Served: a component naming `shell.surfaces` 1 is taken to name `kuraa.prosemirror` 1.2 too.
 * @since shell.surfaces 1.0
 */
export type Surface1 = Surface;

/**
 * `shell.surfaces` 1.x, a contribution point and provider contract, passed on by the navigation frame and `kuraa.page.window`: the shell's surfaces (0417 §2): `contribute(SHELL_SURFACES, …)`. Served, through its translation (0434
 * §4); new code contributes to `SHELL_SURFACES_2`.
 * @since shell.surfaces 1.0
 */
export const SHELL_SURFACES = contributionPoint<Surface1>('shell.surfaces', 1);

/** Whether an id is one a feature may give a surface: its own, or its own, a dot, and a name. */
export const surfaceIdOf = (feature: string, id: string): boolean =>
  id === feature || (id.startsWith(`${feature}.`) && /^[a-z][a-z0-9-]{0,40}$/.test(id.slice(feature.length + 1)));
