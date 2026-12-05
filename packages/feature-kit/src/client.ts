// A feature's client half: what it adds to the editor and the interface. Framework
// free, as editor modules are (decision 0016): it contributes ProseMirror plugins,
// items the client draws (in the margin, beside a selection, in menus), and panels
// and settings it draws itself into an element the client gives it.
//
// The shell passes client halves to the client by id (mountApp's `features`), as
// it passes editor modules; the client uses one only where the host has the
// feature loaded, and it is on for the workspace, and the person has not hidden it.
import type { DocumentType, FileIcon, PackageResult, SentComment, SourceMap } from '@kuraa/kernel';
import type { EditorReferences, EditorUi, FilePlaces, FileSelection, FormatCommands, HelpItem, WorkspaceFiles } from '@kuraa/editor-kit';
import type { Node, Schema } from 'prosemirror-model';
import type { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Theme } from './theme.js';
import type { PlatformServiceName, PlatformServices, PopupMenu, SpeechService } from './platform.js';
import { type Anchor, type Contributed, type Contribution, type ExtensionPoint, type FeatureSettings, type FeatureStatus, type Json, type Person } from './index.js';

import type { Budget } from './budget.js';
import type { FeatureWindow } from './window.js';
import type { InputOptional, RouteDef, RouteInput, RouteReply } from './routes.js';
export * from './index.js';
export * from './storage.js';
/** What the device offers (0369): the platform contract, its own (`"platform": "1.0"`), reached by `ctx.platform`. */
/**
 * A moment a person may want to feel (0369, step 4: haptics): a menu opened (`menu`), something set down in its place
 * by a drag (`dropped`), something asked for done (`done`), something refused or failed (`refused`). @since 4.11
 */
export type Moment = 'menu' | 'dropped' | 'done' | 'refused';

export type { DeviceFacts, DeviceService, FileBytes, FolderPurpose, HapticNotice, HapticsService, HapticWeight, MenuBarItem, MenuBarMenu, MenuBarService, OpenService, PickedFile, PickService, Platform, PopupMenu, PopupMenuItem, PopupMenuService, PlatformFile, PlatformServiceName, PlatformServiceRef, PlatformServices, SaveService, Shared, ShareService, SpellingService, SpeechService } from './platform.js';
/** What a file shown as it is names places in it by (0202), for `FeatureShownContext.places`. */
export type { FilePlaces, FileSelection, ImageToAdd, PassageMark, Quotation } from '@kuraa/editor-kit';
export type { DialogOptions, FeatureWindow, PopoverOptions, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient } from './window.js';
export { definePage, isPage, type Page, type PageContext, type PageFiles, type PageFunction, type PageOptions, type PagePart, type PageSettings, type PageWindow, type PageYou } from './page.js';
export { SHELL_SURFACES, surfaceIdOf, type NavigationRegion, type Surface, type SurfaceFrame, type SurfaceLayer, type SurfaceMount, type SurfaceNarrow, type SurfaceOpens, type SurfacePlace, type SurfaceRegion, type SurfaceDocument } from './surfaces.js';
export { KURAA_FILE_MARKS, type FileMark, type FileMarks, type FileState } from './marks.js';
import type { FileMark } from './marks.js';
export { SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_TABS, type DocumentMenuContext, type FolderTab, type FolderTabFrame, type PageTab, type PageTabFrame, type ProviderSlot, type SettingsPanel, type SettingsPanelFrame, type SettingsPanelPlace, type ShellCommand, type ShellMenus, type ShellProviders, type ShellSearch, type Tab, type TabNavigation } from './shell.js';

/**
 * A feature's page half. The version of the contract it was written for is its manifest's (`requires`
 * `kuraa.feature`, 0403): nothing in it says one.
 */
export interface ClientFeature {
  /** The id of its host half. */
  id: string;
  /**
   * For each open document: the live one, and past versions (read only).
   * @deprecated for `contribute(EDITOR_PLUGINS, { open })` (`@kuraa/editor/contract`, 0417 §1); read beside it until
   * the last page half is moved.
   */
  editor?(ctx: FeatureEditorContext): FeatureEditor;
  /**
   * For each file shown as it is (0198: a PDF), open, whose view names places in it (0202): what the feature does
   * there (annotations: highlights and comments on its passages). Returns how to stop: when it is closed, or the
   * feature goes out of use.
   * @since 2.1
   * @deprecated for `contribute(SHOWN_PLACES, { open })` (`@kuraa/editor/contract`, 0417 §1).
   */
  shown?(ctx: FeatureShownContext): FeatureShown | (() => void) | void;
  /** Panels beside the document, its own or the workspace's. */
  panels?: FeaturePanel[];
  /**
   * What it draws on the line under the open document's title (0375: a set's fields, changed there), where the
   * document's format draws a title. The line is the core's: one for the page, its features' parts side by side in
   * the order components are listed, hidden while none draws anything. @since 4.7
   * @deprecated for `contribute(EDITOR_UNDER_TITLE, …)` (`@kuraa/editor/contract`, 0417 §1).
   */
  underTitle?: UnderTitle[];
  /**
   * What it draws over the open document's title (0414: its header art), where the document's format draws a title:
   * in a band across the top of the page, the whole width of the editor, its parts one above another in the order
   * components are listed, hidden while none draws anything; and what it offers in the row just above the title
   * (`OverTitleContext.offer`: Add cover), beside the core's Add icon (0413). @since 4.20
   * @deprecated for `contribute(EDITOR_OVER_TITLE, …)` (`@kuraa/editor/contract`, 0417 §1).
   */
  overTitle?: OverTitle[];
  /**
   * The page's menus drawn another way (0369, step 4: the System pop-up menus, by the system's own): the first feature
   * in use that has this draws each menu the core opens at a point (a right-click's, a file's), and says which item
   * was chosen, or null where none was. Null from `draw`: not this one (the core draws it). @since 4.10
   * @deprecated for contribute(SHELL_PROVIDERS, { popupMenus }) (0417 §7).
   */
  popupMenus?: { draw(menu: PopupMenu, ctx: FeatureClientContext): Promise<string | null> | null };
  /**
   * Told of each moment a person may want to feel (0369, step 4: haptics), as the core and components say them
   * (`ctx.moment`): what it does with it is its own (a tap, a sound). @since 4.11
   */
  onMoment?(moment: Moment, ctx: FeatureClientContext): void;
  /**
   * What it does, by name (0091): each command's label and keys said once, for
   * its menus (an item `{ command: id }`), the keys the core binds, and the
   * shortcuts sheet. Each panel is a command too, made by the core
   * (`panel:<id>`, opening it; its keys, if it has them).
   * @deprecated for contribute(SHELL_MENUS, { commands }) (0417 §1), whose `run` closes over its context.
   */
  commands?: FeatureCommand[];
  /**
   * The heading its commands (and its panels' keys) are listed under on the shortcuts sheet: its label, if not said.
   * @deprecated for contribute(SHELL_MENUS, { group }) (0417 §1).
   */
  helpGroup?: string;
  /**
   * Items for the open document's ⋯ menu, in a group of their own.
   * @deprecated for contribute(SHELL_MENUS, { documentMenu }) (0417 §1), given the document alone.
   */
  documentMenu?(ctx: FeatureDocumentContext): FeatureMenuEntry[];
  /**
   * A line for the foot of the open document's ⋯ menu, below when it was
   * saved (0094: its word count), made as the menu opens; null for none. With
   * `run`, it is chosen as an item is (clicked, or Enter): the menu closes,
   * then it runs (the Words panel opens).
   * @deprecated for `contribute(EDITOR_FOOTER, { line })` (`@kuraa/editor/contract`, 0417 §1).
   */
  documentFooter?(ctx: FeatureDocumentContext): { text: string; testid?: string; title?: string; run?(): void } | null;
  /**
   * Items for a file's right-click menu, or a folder's (its path ending in `/`).
   * @deprecated for contribute(SHELL_MENUS, { fileMenu }) (0417 §1).
   */
  fileMenu?(path: string, ctx: FeatureClientContext): FeatureMenuEntry[];
  /**
   * A mark it puts on a file or a folder (its path ending in `/`) wherever
   * navigation shows them (0093: a manuscript's folder, a document left out of
   * it), or null. Asked again when it says its marks changed (`marksChanged`).
   * @deprecated for `contribute(KURAA_FILE_MARKS, { mark })` (0417 §6).
   */
  marks?(path: string, ctx: FeatureClientContext): FileMark | null;
  /**
   * A link followed in a document (⌘-click, or a click where the document may
   * not be changed), by its address as written, from the document `from`
   * (null: none open): true if this feature took it (0182: `doc:`, a document
   * by its id). Asked before the core opens a web address or a file; the first
   * feature to take it has it.
   * @deprecated for contribute(SHELL_PROVIDERS, { openLink }) (0417 §7).
   */
  openLink?(href: string, from: string | null, ctx: FeatureClientContext): boolean;
  /**
   * Header fields a past version restored keeps as the document has them now
   * (0182: `kuraa-document-id`, which links name the document by: a version from
   * before it had one would take it away). A field the document does not have
   * now is restored as the version had it.
   */
  restoreKeeps?: string[];
  /**
   * Header fields it keeps for itself (0182: `kuraa-document-id`), not the writer's
   * to fill in: not listed among a document's fields in Document settings
   * (its YAML shows them, as it shows all). Changing a field there leaves them
   * as they are.
   */
  ownHeaderFields?: string[];
  /**
   * Its parts of Settings: the workspace's (its settings, while it is on there) and yours.
   * @deprecated for contribute(SHELL_SETTINGS, { place: 'workspace' | 'you', … }) (0417 §1), one for each place.
   */
  settings?: { workspace?: FeatureSettingsPanel; you?: FeatureSettingsPanel };
  /**
   * A theme made or changed (0212): offered under Settings › You › Theme as **New theme…** and **Edit…**, wherever
   * the host has the component and the person has not hidden it, a workspace open or none (a theme is yours alone,
   * so no workspace's choice is asked). Given the themes' context, not a workspace's. @since 2.7
   * @deprecated for contribute(SHELL_PROVIDERS, { themeEditor }) (0417 §7).
   */
  themeEditor?: ThemeEditorPanel;
  /**
   * Lines for the Markdown and shortcuts sheet that are not commands: what it
   * adds to typing, and keys its own parts handle (a tree's arrows). Its
   * commands' and panels' keys are listed from them, not here.
   * @deprecated for contribute(SHELL_MENUS, { help }) (0417 §1).
   */
  help?: HelpItem[];
  /**
   * Called once it is in use for the open workspace (on there, and not hidden),
   * to start what it keeps while it is (what it knows of the workspace, for its
   * menus, say). Returns how to stop: when it goes out of use, or another
   * workspace is opened.
   * @deprecated for `definePage` (0417 §3), whose function is what this was.
   */
  activate?(ctx: FeatureClientContext): (() => void) | void;
  /**
   * Services it offers other features' client halves in the page (0298, step 2), each by a name under its own id
   * ('devices.pdf-links') and said in its manifest's `provides` (0403), its type published from its `/contract` entry
   * (0146). Each is made once, from this feature's own context (its routes, its notices), the first time a feature
   * whose manifest names it asks while both are in use.
   */
  services?: { [name: FeatureServiceName]: (ctx: FeatureClientContext) => object };
  /**
   * The editors' citing (0177, 0298): what an editor's @ searches and puts in the bibliography, and where an item cited
   * from a panel goes (`EditorReferences`), made from this feature's own context. The first feature in use that gives
   * it gives every editor theirs (the Library); none: editors do not cite.
   * @deprecated for contribute(SHELL_PROVIDERS, { citing }) (0417 §7).
   */
  citing?: (ctx: FeatureClientContext) => EditorReferences;
  /**
   * Where navigation goes in the window (0087): one layout is used at a time.
   * @deprecated a surface in the navigation region (`contribute(SHELL_SURFACES, { place: { region: 'navigation' } })`,
   * 0417 §2), which the shell reads beside it until feature 5.0's step 4.
   */
  layout?: FeatureLayout;
  /**
   * Ways of seeing the workspace's files (0087), drawn wherever the layout in use gives them room.
   * @deprecated for `contribute(SIDEBAR_VIEWS, …)` (`@kuraa/sidebar/contract`, 0417 §1).
   */
  views?: NavigationView[];
  /**
   * Views of a folder drawn in the main area, where a document is (0096: a
   * corkboard, an outline): offered on a folder's menu, shown in place of the
   * open document until a document is opened.
   * @deprecated for contribute(SHELL_TABS, { shows: 'folder', … }) (0417 §1), given the folder alone.
   */
  folderViews?: FolderView[];
  /**
   * Pages of its own, shown in the main area in a document's place (0179: an item of a reference library, whole),
   * asked for by `showPage` with what to show. Opening a document, or showing a folder, takes it away.
   * @deprecated for contribute(SHELL_TABS, { shows: 'page', … }) (0417 §1), given what it shows alone.
   */
  pages?: FeaturePage[];
  /**
   * A search of the workspace (0156): what navigation's search field finds. The
   * layout draws the field and, while something is typed in it, shows what this
   * finds below it (the sidebar: Search, opened by the magnifier above the files, 0190). The
   * first feature in use with one is the workspace's.
   * @deprecated for contribute(SHELL_PROVIDERS, { search }) (0417 §7), given its field alone.
   */
  search?: FeatureSearch;
  /**
   * What it brings to other components' client points (0146):
   * `contribute(point, …)`. Used only while both are in use (on, and not
   * hidden by this person). What it requires its manifest says (`requires`, 0403).
   */
  contributes?: Contribution[];
  /**
   * Which file in a folder is the folder's own text (0147: a document with
   * documents in it, as `chapter/index.md`), by its name among `names` (what
   * is directly in the folder); null for none. The core asks the features in
   * use in turn and takes the first answer, and gives it to every view and
   * every host half (`folderText`), so a folder with text is the same thing in
   * the file tree, the corkboard and Compile.
   * @deprecated for contribute(SHELL_PROVIDERS, { folderText }) (0417 §7).
   */
  folderText?(folder: string, names: readonly string[]): string | null;
}

/**
 * A layout (0087): it puts navigation somewhere in the window (a sidebar, a
 * bar), with the workspace, its connection, the core's menus and the views
 * that are on. It is given the window's navigation area, to the left of the
 * document, as wide as it draws itself.
 */
export interface FeatureLayout {
  id: string;
  label: string;
  /**
   * It offers the workspaces and Settings itself (through workspaceMenu): while
   * a layout that does is in use, the core's own menu at the upper left is not
   * drawn.
   */
  navigation: boolean;
  /**
   * Its column's width, in px, while navigation is put away (0180): the layout
   * kept in sight that narrow (a strip of icons, say), told so by
   * navigationHidden(), and brought back with showNavigation(). Without it, the
   * column goes while navigation is away, and the core's quiet button where it
   * was shows it again (0168).
   */
  narrow?: number;
  mount(element: HTMLElement, ctx: LayoutContext): () => void;
}

/** How the open document (or, with none open, the host) is connected, in words, and who else is here. */
export interface ConnectionInfo {
  state: 'connected' | 'connecting' | 'disconnected' | 'unauthorized';
  /** In a word or two: "Connected". */
  label: string;
  /** All of it, in lines, for a tooltip: the connection and who else is here, then how the workspace syncs. */
  title: string;
  /** How the workspace syncs beyond this computer, a line each: then what keeps it from syncing as it should (`trouble`). */
  syncing: string[];
  /**
   * What keeps the workspace from syncing as it should (0377), a line each: none where nothing does. Where there is
   * some, the layout warns of it, and pressed, the warning is `LayoutContext.syncTrouble()`. @since 4.8
   */
  trouble: string[];
  /** Who has the open document open, by name, you marked as you. */
  peers: string[];
}

/**
 * An item of a layout's own in a menu the core draws for it: the menu of workspaces (0190), or a menu of the layout's
 * alone (`LayoutContext.menu`, 0232: the sidebar's views under their name). Checked where it is what is shown.
 */
export interface WorkspaceMenuItem {
  label: string;
  run(): void;
  checked?: boolean;
  testid?: string;
}

/** What the client gives a layout. Everything here is the core's: the layout only places it. */
export interface LayoutContext extends FeatureClientContext {
  /**
   * The open workspace's name (with none open: what to call the list of
   * workspaces), and whether there is a menu of workspaces (workspaceMenu) to
   * offer: none on a host of one folder alone. `id`: the open workspace's ('' on
   * a host of one folder alone; none while none is open): steady while its name
   * settles as it opens, or is changed, so what a layout keeps for it (the view
   * shown, 0176) is kept by this.
   */
  workspace(): { name: string; open: boolean; menu: boolean; id?: string };
  connection(): ConnectionInfo;
  /** Be told when the workspace, its connection, the views, the panels' buttons or navigationHidden() change. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * The core's menu of workspaces (switch, add, sync, Settings), under an element; `more`, the layout's own items,
   * drawn below the workspaces and apart from them (0190: the sidebar's views other than the files).
   */
  workspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[]): void;
  /**
   * A menu of the layout's own items, under an element, drawn as the core's menus are (0232: the sidebar's views,
   * under the name of the one shown). @since 2.15
   * @deprecated `window.menu` (0417), which every page half has; it goes at feature 5.0's step 4.
   */
  menu(at: HTMLElement, items: WorkspaceMenuItem[]): void;
  /** Settings, opened at the open workspace (with none open, at yours): for the layout's own button for it (0186). */
  settings(): void;
  /**
   * The sync's trouble (`connection().trouble`, 0377), pressed: the workspace synced again at once, and Settings opened
   * where the trouble is seen to (its devices, or its online copy). @since 4.8
   */
  syncTrouble(): void;
  /** The core's ＋ menu (New file, New folder…, and what the views add), under an element; pressed again, it closes. */
  newMenu(at: HTMLElement): void;
  /** Whether ＋'s menu is open (for its button's aria-expanded). */
  newMenuOpen(): boolean;
  /** A new document, at once (0097: ＋): opened with the cursor in its text, no file until something is written in it. */
  newDocument(): void;
  /** The keys for a new document (0156), as key bindings write them: 'Mod-n' in the desktop app (its File menu's), 'Mod-Alt-n' in a browser, which keeps ⌘N for a window. */
  newDocumentKeys(): string;
  /**
   * Where `newDocument` makes it (0378): where the person is, the folder shown or the open file's folder, as a path
   * with no `/` at the end; '' for the top level. For ＋'s tooltip, to say so. @since 4.12
   */
  newDocumentIn(): string;
  /** The workspace's panels with an icon, to offer as buttons. */
  panelButtons(): { feature: string; id: string; label: string; keys?: string; icon: FileIcon }[];
  askPanel(feature: string, id: string): void;
  /**
   * The workspace's search (0156), where a feature in use has one: what its
   * field says while empty, what it finds (a tooltip), and the keys that put
   * the cursor in it; whether it is drawn while nothing is typed too (`empty`,
   * 0217: @since 2.9). Null: no search to offer.
   */
  search(): { placeholder: string; hint?: string; keys?: string; empty?: boolean } | null;
  /** What the search finds for what is in the field, drawn into an element (by the search's feature); returns how to take it down. */
  mountSearch(element: HTMLElement, field: SearchField): () => void;
  /** Be told when the search's keys are pressed (⇧⌘F): put the cursor in the field. Returns how to stop. */
  onSearchAsked(fn: () => void): () => void;
  /**
   * The navigation views that are on, from every feature, each to draw where the layout chooses; `keys`: those
   * that show it, where it has any it was given (0176).
   */
  views(): { key: string; label: string; icon?: FileIcon; keys?: string; mount(element: HTMLElement): () => void }[];
  /**
   * Be told when a view is asked for by its keys (0176), by its key (`feature:view`): the layout shows it, with the
   * focus in it. The core shows navigation first, if it was put away. Returns how to stop.
   */
  onViewAsked(fn: (key: string) => void): () => void;
  /** Move a file or folder into a folder ('' for the top), as a drop on the layout. */
  move(path: string, folder: string): void;
  /**
   * Hide navigation (0168): the layout put away, still mounted, until it is
   * shown again by its keys, or by the layout drawn narrow (FeatureLayout.narrow,
   * 0180), or else by the core's quiet button where it was.
   */
  hideNavigation(): void;
  /** Show navigation again, put away (0180): for a layout drawn narrow meanwhile. */
  showNavigation(): void;
  /** Whether navigation is put away (0168): a layout with a narrow form (0180) draws it, in its narrow column. */
  navigationHidden(): boolean;
  /** The keys that hide navigation and show it again ('Mod-\\'), as key bindings write them. */
  navigationKeys(): string;
}

/** A file as navigation sees it (the core's list: companions folded under their documents, app folders left out by views). */
/**
 * Where something opened goes (0192): in place of what the pane worked in shows (`here`, the way back kept, as a
 * browser's tab keeps it), in a tab of its own (`tab`), or in the pane beside (`beside`). Absent: `here`.
 */
export type OpenIn = 'here' | 'tab' | 'beside';

/** How something is opened by a click (0192): with ⌘ (Ctrl elsewhere), a tab of its own; with ⌥ (Alt), beside; else here. */
export function openIn(e: { metaKey: boolean; ctrlKey: boolean; altKey: boolean }): OpenIn {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  if (e.altKey) return 'beside';
  return (mac ? e.metaKey : e.ctrlKey) ? 'tab' : 'here';
}

/**
 * Something that can be done now, by name (0192: the commands Go to file lists after `>`): the core's own (Back, a pane
 * beside, Source, Save version…) and every component's command and panel that may be used where the person is.
 */
export interface PaletteCommand {
  id: string;
  label: string;
  /** Its keys, as key bindings write them, where it has some. */
  keys?: string;
  /** Whose it is, or what it is about: the shortcuts sheet's heading for it. */
  group?: string;
  run(): void;
}

export interface NavigationFile {
  path: string;
  /** Its type's id; null for a file the app does not open. */
  type: string | null;
  /** A document's title (null: it has none yet); absent for other files. */
  title?: string | null;
  /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name): absent where it has none. @since 4.20 */
  icon?: string;
  /** Conflicts a merge kept in it, to choose between: absent if none. */
  conflicts?: number;
  /** Why the app does not open it, if it does not. */
  cannotOpen?: string;
  /** Who reads it, in words, if not everyone (0066); who may change it, if not anyone (0069). */
  readers?: string;
  writers?: string;
  /** Why a file changed on this computer is not committed, so not synced (0373), in words; absent where it is. */
  notSynced?: string;
}

/**
 * A navigation view (0087): one way of seeing the workspace's files (a tree, a
 * manuscript). It shows them; what is done to them is the core's.
 */
export interface NavigationView {
  id: string;
  label: string;
  /**
   * Its icon, drawn as a file's is (thin strokes on a 16 by 16 grid): where a layout offers its views as
   * icons (0176; the sidebar, which had them in a strip, now offers its views by name, 0190). Without one, a layout
   * draws the label's first letter.
   */
  icon?: FileIcon;
  /**
   * Keys that show it (0176), as key bindings write them ('Mod-Shift-e'): a command of its own
   * (`view:<id>`), which the client binds while the feature is in use (the first to claim keys has
   * them) and lists on the shortcuts sheet. Without keys it is still a command, to be given keys.
   */
  keys?: string;
  /** What the shortcuts sheet says its keys do: "Show <label>", if not said. */
  help?: string;
  mount(element: HTMLElement, ctx: NavigationContext): () => void;
  /** What it adds to the ＋ menu, after the core's New file and New folder (a manuscript's New chapter). */
  newItems?(ctx: NavigationContext): FeatureMenuEntry[];
}

/** Other workspaces this device holds, as a link may import a document of theirs (0415). @since 4.19 */
export interface Elsewhere {
  /** Each other workspace open here, by the hub's id, with its name. */
  workspaces: { id: string; name: string }[];
  /** A workspace's files, as its file tree has them: documents with their titles. */
  documents(workspace: string): Promise<NavigationFile[]>;
  /**
   * A document of a workspace imported into the open one (0415): a copy as it was at its last commit there, read only
   * here, which a link names by its id (`doc:<id>`). One imported before is used again (`already`).
   */
  import(workspace: string, path: string): Promise<{ path: string; id: string; already: boolean }>;
}

/** What the client gives a navigation view. */
export interface NavigationContext extends FeatureClientContext {
  /** The open workspace's name. */
  workspaceName(): string;
  /**
   * The open workspace's id ('' on a host of one folder alone; none while none is open): steady while its name settles
   * or is changed, and the same on every device of its people, so what a view keeps for a workspace in its settings for
   * you (`you`) is kept by this (0379). @since 4.12
   */
  workspaceId(): string | undefined;
  files(): NavigationFile[];
  /** Folders with permissions of their own (0069), by path ending in `/`: who reads, who may change, in words. */
  folders(): { path: string; readers?: string; writers?: string }[];
  /** The open file. */
  selected(): string | null;
  /** Be told when the files, the folders or the open file change. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * Be told of a place to show: a file or folder just made or moved there
   * (its folder should be open), or a folder renamed (`from` its old path).
   * Returns how to stop.
   */
  onReveal(fn: (path: string, from?: string) => void): () => void;
  /** Open a file: in place of what the pane worked in shows, unless `in` says otherwise (0192). */
  open(path: string, o?: { in?: OpenIn }): void;
  /** Open a file at its first conflict. */
  openConflicts(path: string): void;
  /** The pointer rests on a file (null: it left): it is got ready ahead, to open sooner. */
  prefetch(path: string | null, now?: boolean): void;
  /** Nothing open: a blank page, a new document with no file until something is written in it (0097: the space below the files clicked). */
  blank(): void;
  /** A new document, in a folder (none: the top level), opened with the cursor in its text: its path once made, or null if it was not. */
  newFile(folder?: string): Promise<string | null>;
  /** A new folder, its name asked for, in a folder (none: the top level). */
  newFolder(parent?: string): void;
  /**
   * Files from outside the app (dropped from the computer's) to add to a folder ('' the top level), as files of
   * their own (0209, 0297): the images among them asked about as images pasted into a document are (their size, what is
   * removed from them, what they add to the workspace) and added, any other file added as it is, large ones or many
   * asked about first (0301); the first opened. `paths`, a dropped folder's files' paths in it, the folder's name
   * first (`Notes/2026/a.md`), one for each file, '' (or none) for a file dropped on its own (@since 3.3). Their paths
   * once added (none: cancelled, or none could be). @since 2.4
   */
  addFiles(folder: string, files: File[], paths?: string[]): Promise<string[]>;
  /** Rename a file (its title and name, for a document) or a folder (`path` ending in `/`). */
  rename(path: string): void;
  /**
   * Name a file as typed in its row (0310: a double-click): a document's title, its filename following it where it
   * followed it before; any other file's name, its folder kept. Its path then (the same if only its title changed, or
   * nothing did); null where it cannot be (no title, a name taken), the core having said why. @since 4.1
   */
  renameInPlace(path: string, name: string): Promise<string | null>;
  /** Delete a file, once the person says so. */
  remove(path: string): void;
  /** Move a file or folder into a folder ('' for the top). */
  move(path: string, folder: string): void;
  /**
   * A folder's order (0093), as people arranged it: the names of its files and
   * folders ('' for the top level); null where it has none (shown by name).
   * What it does not name follows what it does.
   */
  order(folder: string): string[] | null;
  /**
   * Put a file or folder in a folder ('' for the top) at a place: moved there
   * if it is elsewhere, and the folder's order made `names` (the names of all
   * in it, as they are to be shown, its own among them). Whether it was done
   * (what went wrong is said).
   */
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  /** A folder's order forgotten: shown by name again. */
  sortByName(folder: string): void;
  /** Features' marks on a file or a folder (`path` ending in `/`), as they are now (0093). */
  marks(path: string): FileMark[];
  /** The core's menu for a file, a folder (`path` ending in `/`) or the top level (''), at a point. */
  fileMenu(path: string, at: { x: number; y: number }): void;
  /**
   * Show a folder ('' the top level) in the main area, in a folder view
   * (0096: `feature:view`, as `'corkboard:outline'`; none: the one last
   * shown, else the first there is). Whether it was: false where no
   * component gives a folder view.
   */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /**
   * Show several files and folders chosen (0150: a folder's ending in `/`) in
   * the main area, together, in a folder view that offers selections
   * (`FolderView.selection`; `view` as `feature:view`, else the one last shown
   * for a selection, else the first). Whether it was: false where none does.
   */
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  /** The files and folders shown together in the main area, if they are (0150), for navigation to mark them. */
  shownFiles(): string[] | null;
  /** The folder shown in the main area, if one is (0096), for navigation to mark it. */
  shownFolder(): string | null;
  /** A file's icon, as its type defines it (0023). */
  icon(file: NavigationFile): FileIcon | undefined;
}

/** The kinds of component Settings › Components has a tab for (0183). `blocks`, block renderers (0196, step 12): @since 2.10. `voices`, cloud voices' keys (0254): @since 3.2 */
export type ComponentKind = 'formats' | 'blocks' | 'features' | 'engines' | 'environments' | 'tools' | 'syncs' | 'references' | 'devices' | 'voices';

/**
 * A place in Settings to open it at (0183): one of its sections; in Components, a kind's tab, and one component of
 * it, whose own settings open (a sync's, a reference library's, a device's; a feature's for the workspace, else
 * yours), where it has any. A kind or a component the host does not have: Settings opens at the section.
 */
export type SettingsPlace =
  | { section: 'you' | 'device' | 'document' | 'workspace' | 'host' }
  | { section: 'components'; kind?: ComponentKind; id?: string };

/** The system's voices and what they say (0254), now the platform contract's (0369). @since 3.2 */
export type { SpeechService as SystemSpeech, SpokenPassage, SystemVoice } from './platform.js';

/** What the client gives a feature wherever it is used. */
export interface FeatureClientContext {
  /**
   * The system's voices, where the shell offers them (0254); null in a browser. @since 3.2
   * @deprecated `platform('speech')` (0369), which this is; it goes at the contract's next major version.
   */
  systemSpeech(): SpeechService | null;
  /**
   * A service of the device's (0369): its spell checker, its voices, … as the app it runs in (or the browser) offers it;
   * null where this device has none, which a feature does without (hiding what needs it). Ask each time it is wanted:
   * a page may be shown by another app (a joined host). Throws for one its manifest does not name (`uses`, 0403). @since 4.4
   */
  platform<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
  /**
   * Open Settings at a place (0183): where something it says is to be set (a key to add, a library to switch on).
   *
   */
  openSettings(place: SettingsPlace): void;
  /** The feature as the host says it stands for the open workspace (its settings among it). */
  status(): FeatureStatus;
  /** You, as the app knows you. */
  person(): Person;
  /**
   * The workspace's people, by identity ID, each by the name the workspace knows them by (0136): as its policy and
   * their identities say, for one synced with devices; none for one that is not (you are `status().me`, named as
   * `person()` says). Asked of the host each time: keep what it says a while.
   */
  people(): Promise<{ [id: string]: string }>;
  /**
   * One of its own routes on the host, typed from its definition (0417 §8: `defineRoute`, the object its host part
   * serves): its params, query and body as the definition says, and a signal to stop it; its reply as the definition
   * says (for bytes, the response, to read as it comes). Rejects with a RouteError (`code`, `message`, `status`).
   * @since 4.23
   */
  route<D extends RouteDef>(def: D, ...input: InputOptional<D> extends true ? [RouteInput<D>?] : [RouteInput<D>]): Promise<RouteReply<D>>;
  /** Change its settings for the workspace (committed, for everyone in it). Rejects, saying why, where this person may not. */
  saveSettings(settings: FeatureSettings): Promise<void>;
  /**
   * Its settings for you (0205, part 4), apart from the workspace's: yours wherever you are, kept in your settings'
   * workspace and in step among your computers where the hub keeps your settings, else in this browser. Each feature
   * its own, merged apart from every other's. `set` replaces them whole (null: none); `onChanged` is told when they
   * change, here or on another computer of yours. @since 2.3
   */
  you: {
    get(): FeatureSettings;
    set(settings: FeatureSettings | null): void;
    onChanged(fn: (settings: FeatureSettings) => void): () => void;
  };
  /**
   * Say something in passing, as the client shows its notices. `document`: it is about the open document (a version of
   * it saved), and goes when another is opened (0136). @since 4.3 (`options`)
   * @may notify
   */
  notify(text: string, kind?: 'info' | 'warn', options?: { document?: boolean }): void;
  /**
   * Dialogs in the client's style.
   * @deprecated `window` (0417): `window.ask`, `window.confirm` and `window.chooseImages` for `ui.askText`,
   * `ui.askConfirm` and `ui.chooseImages`, and `notify` for `ui.notify`. Kept only until feature 5.0's step 4 moves
   * every page half.
   */
  ui: EditorUi;
  /**
   * The window's primitives (0417 §3), the shell's: a menu (the System's pop-up menus where the device offers them),
   * a popover, a dialog, a choice, and the questions asked in the client's dialogs. The shell gives focus to what
   * opens and back as it closes, closes it on Escape, keeps one open at a time, and draws a popover as a sheet on a
   * phone's width. @since 4.22
   */
  window: FeatureWindow;
  /**
   * Open one of its panels.
   * @deprecated `window.open` (0417 §2), a surface by its id; it goes at feature 5.0's step 4, as panels become surfaces.
   */
  openPanel(id: string): void;
  /**
   * Close one of its panels, if it is open (0120).
   * @deprecated `window.close` (0417 §2); it goes at feature 5.0's step 4.
   */
  closePanel(id: string): void;
  /**
   * The page alone (0120): the open document and nothing else on the screen
   * (no navigation, menus or panels but those at its foot), full screen where
   * the platform allows. Asked by a component (composition mode); left by
   * asking again, by Escape, or by leaving full screen, and when no document
   * is open.
   */
  setPageAlone(on: boolean): void;
  /** Whether the page is alone now. */
  pageAlone(): boolean;
  /** Be told when the page is alone, and when it is not any more. Returns how to stop. */
  onPageAlone(fn: (on: boolean) => void): () => void;
  /**
   * What can be done now, by name (0192): the core's own commands and every component's that may be used where the
   * person is, for a list of them to choose from (Go to file's, after `>`).
   */
  commandList(): PaletteCommand[];
  /**
   * Be told when what `commandList()` gives may have changed (0369, step 4: a menu bar kept in step with it): a document
   * opened, a pane beside, a component turned on. Returns how to stop. @since 4.6
   */
  onCommandListChange(fn: () => void): () => void;
  /**
   * Say a moment a person may want to feel (0369, step 4): something of its own put in place by a drag, done, refused.
   * Every feature in use with `onMoment` is told (the Haptics component taps). The core says its own (a menu opening, a
   * warning, a row dropped in the file list). @since 4.11
   */
  moment(moment: Moment): void;
  /**
   * What the device may spend now (0389): whether to save its battery (fewer wake-ups: longer between what it does on
   * its own), whether to save its data (no large downloads, no prefetching), whether it is online; from what the
   * system says and the person's choices for this device. What a component does on its own schedule reads it.
   * @since 4.13
   */
  budget(): Budget;
  /** Told when the budget changes. Returns how to stop. @since 4.13 */
  onBudget(fn: (budget: Budget) => void): () => void;
  /** Open a file, at a range of its text (offsets in the file's text), if given; where `in` says (0192), else here. */
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /**
   * The workspace's files, as the file tree has them (0157): documents with their titles.
   */
  files(): NavigationFile[];
  /** Be told when the files may have changed (0157). Returns how to stop. */
  onFilesChange?(fn: () => void): () => void;
  /**
   * The other workspaces this device holds, open (0415): their documents, and one of them imported into the open
   * workspace for a link to it. Null where there are none (a host of one folder, another's page). Asked anew each time:
   * workspaces come and go. @since 4.19
   */
  elsewhere?(): Elsewhere | null;
  /**
   * Be told when the person's credentials change (0298: a key, a pairing, a token added or removed in Settings), or
   * what is kept with them (a library switched on, a device's pages written). Returns how to stop.
   */
  onCredentialsChange(fn: () => void): () => void;
  /** Be told what its host half tells (WorkspaceContext.tell): with the path it was about, if any. Returns how to stop. */
  onMessage(fn: (message: Json, path: string | null) => void): () => void;
  /** Open a file at a match (0089): a line, where on it, and the words, found again in an open document as it has been typed since. */
  openMatch(path: string, target: MatchTarget): void;
  /**
   * The host's own services (0089, 0091): the core's routes, not the feature's.
   * Only those its manifest names (`kuraa.documents`, …, 0403) are given it.
   */
  host: CoreHost;
  /**
   * A service another feature's client half offers (`ClientFeature.services`, 0298), or its own, by name: null where
   * that feature is not in use here (not loaded, off for the workspace, hidden by you) or offers none by that name.
   * Ask each time it is wanted: a feature may be switched on or off while the page is open. Throws where its manifest
   * does not name it (`uses`, 0403).
   */
  service<T extends object = object>(name: FeatureServiceName): T | null;
  /** An error in plain words, and what was actually said, as the client says errors everywhere. */
  explain(error: unknown): { text: string; details: string | null };
  /** Keys, as key bindings write them ('Mod-Shift-f'), as this system shows them (⇧⌘F, Ctrl+Shift+F). */
  keyLabel(keys: string): string;
  /**
   * Move or rename a file (or folder), as the file tree's rename does: what is
   * kept beside it goes with it, it is committed, and anyone with it open
   * follows it (0090: a manuscript that keeps its files in place). Rejects,
   * saying why, where it cannot be (someone may not, a file is there already).
   */
  moveFile(from: string, to: string): Promise<void>;
  /**
   * Show a folder ('' the top level) in the main area, in a folder view, as
   * navigation's `showFolder` does (0142: a to-do list just made, from a
   * folder's menu). Whether it was.
   */
  showFolder(folder: string, view?: string, o?: { in?: OpenIn }): boolean;
  /**
   * Show one of its pages (`pages`) in the main area, in a document's place, with what it is to show (0179): whether
   * it was. In place of what the pane worked in shows, as a file opened is (0192), unless `in` says otherwise; `keep`
   * (0185, before 0192) is a tab of its own, as `in: 'tab'`.
   */
  showPage(page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }): boolean;
  /** The page of its own shown in the main area, and what it shows, if one is (0179): for navigation to mark it. */
  shownPage(): { page: string; arg: Json } | null;
  /**
   * Files its host half made or changed (0142: a document added to a set, a
   * set's folder made): the file list, and navigation, asked for again.
   */
  filesChanged(): void;
  /** Its marks on files changed (0093): navigation asks for them again. */
  marksChanged(): void;
  /**
   * The type of a workspace file, as the client opens it (among the formats
   * the host has on), or undefined: what it is, asked of its type rather than
   * guessed from its name (0123): whether it has words (`prose`), header
   * fields (`header`), or is Markdown a book is made of (`markdown`).
   */
  typeOf(path: string): DocumentType | undefined;
  /**
   * What the components in use contribute to one of its own points (0146), in
   * the order components are listed: each function guarded, so one that throws
   * or rejects is logged and says nothing (undefined). Throws if its manifest
   * does not provide the point (`provides`, 0403).
   */
  contributions<T>(point: ExtensionPoint<T>): Contributed<T>[];
  /** Be told when what is contributed to its points may have changed (a component turned on, off, hidden or shown). Returns how to stop. */
  onContributions(fn: () => void): () => void;
  /**
   * The name of the file that is a folder's own text (0147), among `names`
   * (what is directly in it), as the features in use say; null for none.
   *
   */
  folderText(folder: string, names: readonly string[]): string | null;
  /** A folder's order, as people arranged it (0093): the names in it; null where it has none. (0147) */
  order(folder: string): string[] | null;
  /**
   * Put a file or folder in a folder ('' the top) at a place, as navigation
   * does (0093): moved there if it is elsewhere, the folder's order made
   * `names`. Whether it was done. (0147)
   */
  place(path: string, folder: string, names: string[]): Promise<boolean>;
  /** A new document in a folder, opened with the cursor in its text, as navigation's ＋ makes one: its path once made, or null. (0147) */
  newFile(folder?: string): Promise<string | null>;
  /**
   * Delete a file (or a folder, all in it), as navigation's Delete… does once
   * the person says so, without asking: the feature has asked (0147: merging).
   * Committed; anyone with it open is told. Rejects, saying why, where it
   * cannot be.
   */
  deleteFile(path: string): Promise<void>;
  /**
   * A document's live editor, drawn in `element` (0148: several documents
   * edited as one): the core's own, as the open document has it (its room, its
   * format's editor, the features' parts, who may change it), as tall as its
   * text, scrolled with whatever holds it. The document is one the workspace
   * has, of a type that opens; it throws otherwise. `compact` (0210: a document's
   * notes, in the inspector): smaller, with no page margins and no title line.
   * (`compact` @since 2.5)
   */
  mountEditor(element: HTMLElement, path: string, o?: EmbedOptions): EmbeddedEditor;
  /**
   * An editor of the core's for text that is not a workspace file (0177: a note in a reference library, edited in
   * place): the type's own editor module (`type`: a document type's id, 'pandoc-markdown'), with an undo of its own
   * and no room, so one person's, never co-edited live; the text is the component's to load and keep.
   */
  mountTextEditor(element: HTMLElement, o: TextEditorOptions): TextEditorHandle;
}

/** How a document's live editor is drawn in a component's element (`mountEditor`). */
export interface EmbedOptions {
  /** It was renamed (to this path) or deleted (null): its room is closed. */
  onGone?(to: string | null): void;
  /** Smaller, with no page margins and no title line (0210: a document's notes, in a narrow column). @since 2.5 */
  compact?: boolean;
}

/** What an editor of text that is not a file is given (`mountTextEditor`, 0177). */
export interface TextEditorOptions {
  /** The document type whose editor it is ('pandoc-markdown'). */
  type: string;
  text: string;
  readOnly?: boolean;
  /** Citing from reference libraries, as a document's editor does (`@`), where the text cites. */
  references?: EditorReferences;
  /** The text, as the type writes it, after each change. */
  onChange(text: string): void;
}

/** An editor of text that is not a file. */
export interface TextEditorHandle {
  /** The text as it is now, as the type writes it. */
  text(): string;
  /** Its text replaced (a merge come back): its undo begins again. */
  setText(text: string): void;
  setReadOnly(on: boolean): void;
  focus(): void;
  destroy(): void;
}

/** A document's editor drawn by a component (`mountEditor`, 0148). */
export interface EmbeddedEditor {
  /** Its view, once the document is open; null until then (and after it is taken down). */
  view(): EditorView | null;
  /** The cursor put in it: at its start (its title, where it shows one) or its end. Once it is open, if it is not yet. */
  focus(at?: 'start' | 'end'): void;
  /** Taken down: its room left, its element emptied. */
  destroy(): void;
}

/** The open document's header fields (0094), as YAML has them. */
export interface DocumentHeader {
  /** A field's value (a string, a number, a list, …), or undefined where it has none. */
  get(key: string): unknown;
  /** Set fields (undefined or null takes one away), as one edit; the rest of the header, its comments among it, as it is. */
  set(fields: { [key: string]: unknown }): void;
}

/**
 * A part of the line under the open document's title (0375), drawn for each document opened (and drawn again when
 * the feature goes in or out of use). Drawing nothing (an element left empty) takes no room: the line is hidden while
 * all its parts are empty. It is not part of the document: not in its source, its rendering or a book of it.
 * @since 4.7
 */
export interface UnderTitle {
  id: string;
  /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
  shows?(path: string): boolean;
  /** Draw it into `element`; returns how to take it down. */
  mount(element: HTMLElement, ctx: UnderTitleContext): () => void;
}

/** What a part of the line under the title (0375) is given: the document it is drawn for, and its header. */
export interface UnderTitleContext extends FeatureClientContext {
  /** The document it is drawn for. */
  path(): string;
  /** Its live view, while it is ready. */
  view(): EditorView | null;
  /** Its header, as panels have it (0094), while it is ready; changing it is an edit everyone sees, undone as any. */
  header(): DocumentHeader | null;
  /** Whether the person may not change it here (what they set is not kept): show, do not offer to change. */
  readOnly(): boolean;
  /** Be told when it is edited, or whether it may be changed changes. Returns how to stop. */
  onDocument(fn: () => void): () => void;
}

/**
 * A part of the band over the open document's title (0414), drawn for each document opened (and drawn again when the
 * feature goes in or out of use). Drawing nothing takes no room. It is not part of the document: not in its source,
 * its rendering or a book of it. @since 4.20
 */
export interface OverTitle {
  id: string;
  /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
  shows?(path: string): boolean;
  /** Draw it into `element`; returns how to take it down. */
  mount(element: HTMLElement, ctx: OverTitleContext): () => void;
}

/**
 * What a part of the band over the title (0414) is given: what the line under it is, and more. Its `ui` has
 * `chooseImages`, the dialog images are added through (0108), where the client has it (as `window.chooseImages` has,
 * 0417). @since 4.20
 */
export interface OverTitleContext extends UnderTitleContext {
  /** The workspace's files as the document reaches them (an image's address, an image kept beside it); null where there is no host to ask. */
  documentFiles(): WorkspaceFiles | null;
  /**
   * What the part offers in the row above the title, as a button beside Add icon (Add cover, while there is none), or
   * null for nothing; each call in place of the one before. Shown, as Add icon is, while the pointer is over the
   * title's area or the row has the focus; never where the document may not be changed. `run` is given the button.
   */
  offer(button: { label: string; run(from: HTMLElement): void } | null): void;
}

/** A view of a folder in the main area (0096). */
export interface FolderView {
  id: string;
  /** What it is called on a folder's menu ('Corkboard'). */
  label: string;
  /** Draw it into `element` for the folder the context says; returns how to take it down. */
  mount(element: HTMLElement, ctx: FolderViewContext): () => void;
  /**
   * Whether it is offered for a folder ('' the top level): absent, for every
   * folder (0142: a document set's list, only for folders that are sets).
   */
  offers?(folder: string): boolean;
  /**
   * Whether it is offered for several files and folders chosen in navigation
   * too (0150: `showFiles`), shown with them as `ctx.selection()`. Absent: only
   * for a folder.
   */
  selection?: boolean;
  /**
   * Whether a folder clicked in navigation is shown in it before the view
   * last shown (0142: a set in its list): the folder is what it is for.
   */
  first?(folder: string): boolean;
  /**
   * Whether it is the only view offered for a folder (0164: a document set in
   * its list alone, not the corkboard, the outline or the text too): where a
   * view says so, the views that do not are not offered for that folder.
   * Absent, false.
   */
  only?(folder: string): boolean;
}

/**
 * A page of a component's own in the main area, in a document's place (0179): an item of a reference library,
 * whole. Asked for by `showPage(id, arg)`; drawn anew for another `arg`. It is a tab of the pane worked in (0178), a
 * preview as a file from the file tree is: named by `arg.title` where `arg` is an object with one (which does not
 * make it another page), else by its `label`.
 */
export interface FeaturePage {
  id: string;
  /** What it is, for people: 'An item of your library'. */
  label: string;
  mount(element: HTMLElement, ctx: FeaturePageContext): () => void;
}

/** What a page is given: the feature's own context, with what it is to show. */
export interface FeaturePageContext extends NavigationContext {
  /** What it shows, as `showPage` was given it. */
  arg(): Json;
}

/** What a folder view is given: navigation's, and the folder it shows. */
export interface FolderViewContext extends NavigationContext {
  /** The folder shown ('' the top level); '' too where it shows a selection. */
  folder(): string;
  /**
   * The files and folders it shows, where it shows those chosen in navigation
   * rather than a folder (0150): their paths, a folder's ending in `/`, in the
   * order the file tree shows them; null where it shows a folder.
   */
  selection(): string[] | null;
  /** The folder views there are, to switch between (`feature:view`, and what each is called). */
  folderViews(): { key: string; label: string }[];
  /** This view's own key (`feature:view`). */
  viewKey(): string;
}

/** A match to open a file at (0089). */
export interface MatchTarget {
  /** 1-based line of the file (or of the open document's text) the match was on. */
  line: number;
  /** Where the match starts in that line. */
  at: number;
  query: string;
  caseSensitive: boolean;
}

/**
 * A format a document renders to (the host's renders, 0041), by its id: Kuraa's own ('html', 'docx', 'pdf', 'epub'),
 * or one a renderer on the host describes (0196, step 9: `acme.slides`). What each is, `RenderInfo.described` says.
 */
export type RenderFormat = string;

/** A format as people see it and as its output is named (0196, step 9). @since 2.2 */
export interface RenderFormatInfo {
  id: RenderFormat;
  /** What people call it: 'Word', 'Slides'. */
  label: string;
  /** Its output's file extension, with the dot: '.docx'. */
  extension: string;
  /** Its output's media type. */
  mediaType: string;
}

/** A document's latest render in one format. */
export interface RenderState {
  path: string;
  format: RenderFormat;
  state: 'rendering' | 'done' | 'failed';
  message: string;
  progress: string | null;
  log: string;
  by: string | null;
  startedAt: string;
  finishedAt: string | null;
  /** The latest output, and what it was made from (0081): the files that differed from the commit, and how many more. */
  output: { at: string; size: number; madeFrom?: { uncommitted: readonly unknown[]; more?: number } } | null;
  /** A tool the document needs that this computer lacks, and people may download. */
  needs?: { tool: string; label: string; downloadBytes: number } | null;
}

export interface RenderInfo {
  /** Formats the document can be rendered to here, Kuraa's own first; none if it cannot be. */
  formats: RenderFormat[];
  /** Each of them as people see it and as its output is named (0196, step 9). @since 2.2 */
  described: RenderFormatInfo[];
  /** Why it cannot be rendered now, if it cannot. */
  unavailable: string | null;
  renders: RenderState[];
}


/** A tool (TeX, say) as far as a component follows it (0045). */
export interface ToolState {
  id: string;
  label: string;
  state: 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';
  progress: string | null;
  error: string | null;
}

/**
 * The host's own services offered to components (0089, 0091), each a group of
 * the core's calls: what a component may ask of the host besides its own
 * routes. A feature's manifest names which it uses (`kuraa.renders`, 0403);
 * one it does not name is not given it (using it throws, saying so). Each call
 * rejects as the client's own calls do.
 */
export interface CoreHost {
  renders: RenderService;
  tools: ToolService;
  code: CodeService;
  documents: DocumentService;
  /** A document's pages published (0268, 0328). @since 4.3 */
  publications: PublicationService;
}

/**
 * A document's pages published (0268), for anyone with a link, served by the workspace's servers with a web address
 * (0328: the Publish dialog a feature's, @kuraa/publish). Who may publish, and the signed change to the workspace's
 * policy that publishing is, stay the core's: each call is refused, saying why, where this person may not. @since 4.3
 */
export interface PublicationService {
  /** Whether pages can be published from this workspace: it is shared through a server (else the Publish dialog is not offered). */
  offered(): boolean;
  /** A document's pages published, and whether this person may publish it, or why not. */
  list(path: string): Promise<Publications>;
  /**
   * Publish it: a page made from the commit that holds it as it is now (what is being typed committed first); with
   * `update`, a page of it already published shown as it is now instead, at the same link.
   */
  publish(path: string, update?: string): Promise<Publications>;
  /** Take a page away, for good: its link shows nothing from now on. */
  unpublish(path: string, id: string): Promise<Publications>;
}

/** A document's pages published (PublicationService.list), as its Publish dialog shows them. @since 4.3 */
export interface Publications {
  path: string;
  /** Whether this person may publish it (and update or unpublish its pages); else why not. */
  may: boolean;
  why: string | null;
  /** It is in a space (0066): read by some people in the workspace, not all, while anyone with the link reads its page. */
  inSpace: boolean;
  /** The web sides of the workspace's servers, where its pages are (`https://<domain>`): none, nothing is served. */
  servers: string[];
  pages: PublishedPage[];
}

/** One page of a document published (0268). @since 4.3 */
export interface PublishedPage {
  id: string;
  /** The commit it shows, and when that was made (ms since 1970). */
  version: string;
  at: number | null;
  /** Who last published it (their name here, or 'you'), and whether that was this person. */
  by: string;
  mine: boolean;
  /** Its link on each of the workspace's servers. */
  links: string[];
  /** Versions of the file saved since (counted to 100), and whether its text is other now. */
  changes: number;
  changed: boolean;
}

/**
 * A comment to draw into what is sent (0181, step 4): on a passage (as an annotation names it) or the document, by
 * whom, its text, its replies. A highlight kept with nothing written: `highlightOnly`. The kernel's, the same as
 * run-kit's.
 */
export type { SentComment };

/** The workspace's own bibliography (0195: `.kuraa/references.json`), where citing from a library puts entries. */
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa/kernel';

/** A service of the host's (CoreHost), by name. */
export type CoreService = keyof CoreHost;

/** A service a feature's client half offers (0298), by name: under its feature's id ('devices.pdf-links'). */
export type FeatureServiceName = `${string}.${string}`;

/** Documents, whether open or not (0096). */
export interface DocumentService {
  /**
   * Set fields of a document's header (its front matter), as one change;
   * undefined, null or '' takes one away; the rest of it, comments and all, as
   * it is. Where it is open, everyone in it sees the change at once.
   */
  setHeader(path: string, fields: { [key: string]: unknown }): Promise<void>;
  /**
   * A document's versions, newest first, renames followed (0210: when it was made
   * and last changed, and by whom), as its history has them. @since 2.5
   */
  history(path: string): Promise<DocumentVersion[]>;
  /**
   * Keep the document as it is now as a version of its own, by name (its commit's message), as you: what is not yet
   * written is written first. @since 4.3
   */
  saveVersion(path: string, name: string): Promise<void>;
  /**
   * Be told when the workspace's history may have a version more (a save, a version saved by name, a merge, a restore),
   * to ask `history` again. Returns how to stop. @since 4.3
   */
  onHistory(fn: () => void): () => void;
}

/** A version of a document, in its history (DocumentService.history). @since 2.5 */
export interface DocumentVersion {
  /** Its commit. */
  id: string;
  /** When it was made, ISO 8601. */
  date: string;
  /** Who made it, and those it names as co-authors. */
  author: { name: string; email: string };
  coAuthors: { name: string; email: string }[];
  /** The document's path then, where a rename since has moved it. */
  path: string;
  /** A save the host made on its own, a merge, any other commit (a named version), or changes not kept. */
  kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
  /**
   * Its message's first line: a named version's name; a save's says what parts it changed and whose they were ("Edit
   * Notes: Methods, Results (Ada)"). @since 4.3
   */
  subject: string;
}


/** Rendering documents (0041), and what their outputs were made from (0081). */
export interface RenderService {
  /** A document's renders, or a folder's (its path ending in `/`, the top level `/`: 0093): what it can be rendered to, and how its latest ones stand. */
  info(path: string): Promise<RenderInfo>;
  /**
   * Render a document (as you, for the record); a render that cannot start says
   * why, as a failed one. A folder (its path ending in `/`, the top level `/`)
   * is joined into one document by the feature that compiles folders (0093,
   * 0126: its COMPILE_FOLDER), as `compile` asks: what that holds
   * is that feature's to say. A document's Word render may put in comments, as
   * Word's own, each on the words it quotes (0216; `o.comments` @since 2.8).
   */
  render(path: string, format: RenderFormat, compile?: Json, o?: { comments?: SentComment[] }): Promise<RenderState>;
  /** A document's latest output in a format. */
  output(path: string, format: RenderFormat): Promise<Blob>;
  /** The files a document's latest output was made from, as they were, in a zip (0081). */
  madeFrom(path: string, format: RenderFormat): Promise<Blob>;
}

/**
 * The open document's code session (0011, 0092), where its type runs code: the
 * session on the host that runs its chunks, as this client follows it. The
 * chunks, their code and their run keys are the core's (its node views); a
 * component offers the rest: each chunk's run controls and output (0322),
 * running everything, stopping, starting again, the packages.
 */
export interface CodeService {
  /** The open document's session, or null (none open, or its type runs no code). */
  session(): CodeSession | null;
  /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
  onSession(fn: () => void): () => void;
  /**
   * Draw each runnable code chunk's run controls and output (0322): asked as each is shown, it fills `chunk.actions`
   * and `chunk.output` until the stop it returns is called (the chunk gone, or drawing stopped). The first component's
   * to draw takes every chunk; where none does, a chunk has neither, and its run keys (CODE_RUN_KEYS) do nothing.
   * Returns how to stop drawing. @since 4.3
   */
  drawChunks(draw: (chunk: CodeChunkView) => () => void): () => void;
}

/**
 * The keys that run a code chunk where a component draws it (CodeService.drawChunks), as key bindings write them:
 * the chunk, and the line or selection in it (as RStudio's). The core handles them, in the chunk's code. @since 4.3
 */
export const CODE_RUN_KEYS = { chunk: 'Mod-Shift-Enter', line: 'Mod-Enter' } as const;

/** Which chunk it is, as runs name chunks (CodeChunkState). @since 4.3 */
export interface CodeChunkKey {
  label: string | null;
  /** Its place among the document's runnable chunks. */
  index: number;
  /** The hash of its code as it now reads. */
  codeHash: string;
}

/** A step a session ran: which version of which chunk, and whether in full. @since 4.3 */
export interface CodeStep extends CodeChunkKey {
  complete: boolean;
}

/** A code chunk's place among the others, and what ran before its output and in its session (CodeChunkRun.chunk). @since 4.3 */
export interface CodeChunkState {
  chunk: CodeChunkKey & { engine: string };
  /** The chunks above it that its engine runs, in document order, as they now read. */
  above: CodeChunkKey[];
  /** What its session had run before its output shown was made, or null (no output, or one from before this was kept). */
  outputAfter: CodeStep[] | null;
  /** What its engine's session here will have run once the runs queued are done; null where that is not known here. */
  session: CodeStep[] | null;
}

/**
 * A runnable code chunk, for a component to draw its run controls and output (CodeService.drawChunks). What its run
 * calls cannot start (the host refuses, say) is said in `state().error` until the next. @since 4.3
 */
export interface CodeChunkView {
  /** In its header, before Copy: its run controls. */
  readonly actions: HTMLElement;
  /** Below its code (hidden as it is given): its output. */
  readonly output: HTMLElement;
  /** How it stands; null while it cannot run here (no engine runs its language). */
  state(): CodeChunkRun | null;
  /** Be told when how it stands may have changed. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Run it, as it now reads. */
  run(): void;
  /** Run the chunks above it with these places (CodeChunkKey.index), in order: those to run first. */
  runFirst(chunks: number[]): void;
  /** Interrupt its session on this device, and drop the runs queued there. */
  interrupt(): void;
  /** Clear its output, for everyone. */
  clear(): void;
}

/** How a code chunk stands (CodeChunkView.state). @since 4.3 */
export interface CodeChunkRun {
  /** Which it is, the chunks above it, and what its output and its session ran after (0320). */
  chunk: CodeChunkState;
  /** Its latest finished run, whose outputs are shown. */
  last: CodeRun | null;
  /**
   * A run waiting or under way: here, or on another device of the workspace (its `device` says which: 0062), not this
   * one's to stop unless this one asked it there (`askedHere`, 0368).
   */
  pending: CodeRun | null;
  /** `pending` is a run this device asked another to run (0368): stopped from here as its own runs are. */
  askedHere?: boolean;
  /** Its code has changed since `last` ran. */
  stale: boolean;
  /** Why code cannot run now, though an engine would run it (where it runs is not available), or null. */
  unavailable: string | null;
  /**
   * The device it is run on when run from here, where not this one (0368: one that runs it for this one), and whether
   * it is online now (else the run waits for it); null: run here.
   */
  runsOn?: { device: string; online: boolean } | null;
  /** Why its latest run, clear or interrupt asked for here could not be done, or null. */
  error: string | null;
}

/** A run of a code chunk (CodeChunkRun), as the host reports it. @since 4.3 */
export interface CodeRun {
  id: string;
  /** Which chunk it ran, as it read then, and whether only part of it (a line or a selection). */
  chunk: { label: string | null; index: number; codeHash: string; partial?: boolean };
  state: 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
  /** What it produced, in order. */
  outputs: CodeOutput[];
  /** Who ran it. */
  by: { name: string; color: string };
  /** The device of the workspace it ran on, where another than this one (0058). */
  device?: string;
  /** Waiting on this device until `device`, which would run it, is online (0368). */
  waiting?: boolean;
  queuedAt: string;
  finishedAt: string | null;
  ms: number | null;
}

/** A piece of a chunk's output (CodeRun.outputs). @since 4.3 */
export type CodeOutput =
  | { type: 'text' | 'message' | 'warning' | 'error' | 'note'; text: string }
  | { type: 'image'; mime: string; data: string; width: number; height: number }
  | { type: 'table'; columns: string[]; types: string[]; data: string[][]; rownames: string[] | null; nrow: number; ncol: number };

export interface CodeSession {
  /** How it stands now (read anew when onChange says). */
  status(): CodeSessionStatus;
  /** Be told when how it stands changes. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Run every chunk, top to bottom. */
  runAll(): Promise<void>;
  /** Interrupt, and drop queued runs. */
  interrupt(): Promise<unknown>;
  /** A fresh session: everything defined so far is gone. */
  restart(): Promise<unknown>;
  /** The workspace's packages for an engine (0014). */
  listPackages(engine: string): Promise<PackageInfo[]>;
  installPackages(engine: string, refs: string[]): Promise<PackageResult>;
  removePackages(engine: string, names: string[]): Promise<PackageResult>;
}

export interface CodeSessionStatus {
  /** The language, as people call it: 'R'. */
  engine: string;
  /** The session's state: 'none', 'starting', 'ready', 'busy', 'stopped', 'failed'. */
  state: string;
  /** What it says as it starts, if anything. */
  message: string | null;
  /** Where code runs (0019), if the host says. */
  environment: { label: string; sandboxed: boolean; available: boolean; message?: string } | null;
  /** Why code cannot run now (Podman missing, say), or null. */
  unavailable: string | null;
  /** Something is running or queued. */
  busy: boolean;
  /** The document has chunks this host can run. */
  runnable: boolean;
  /** The engine whose packages the workspace keeps (null: none). */
  packageEngine: string | null;
  /** The engines, by id and label. */
  engines: { id: string; label: string }[];
  /** Whether people may install packages here (the host's choice). */
  allowInstalls: boolean;
  /** The latest the host said of packages being changed: for an engine, what it says, and when. */
  packageNews: { engine: string; message: string; at: number } | null;
}

/** A package as the workspace has it (0014). */
export interface PackageInfo {
  name: string;
  version: string;
  /** In the workspace's own library, or the environment's. */
  source: 'workspace' | 'environment';
}

/** What installing or removing packages came to: the kernel's, the same as run-kit's (`log` always there, and `restart` @since 4.3). */
export type { PackageResult };

/** The tools this computer has or may download (0045). */
export interface ToolService {
  list(): Promise<{ tools: ToolState[] }>;
  /** Download a tool; follow it with list(). */
  download(id: string): Promise<void>;
  /** Be told when the host says a tool changed (downloaded, removed). Returns how to stop. */
  onChanged(fn: () => void): () => void;
}

/**
 * A live document's state for the feature (its room's), shared with everyone in
 * it: your own entries, which you change and your devices write to your file;
 * everyone else's in the room, which you see. Theirs are theirs (0082).
 */
export interface FeatureState {
  /** You: your identity ID. */
  readonly me: string;
  /** Your entries. */
  entries(): { [key: string]: Json };
  /** Everyone else's in the room, by person (people with no device in the room: their files, `companions`). */
  others(): { [person: string]: { [key: string]: Json } };
  /** Set or remove your entries, as one change. */
  update(changes: { set?: { [key: string]: Json }; remove?: string[] }): void;
  /** Be told when anything in it changes (yours or anyone's, here or elsewhere in the room). Returns how to stop. */
  observe(fn: () => void): () => void;
  /** An anchor at a position of the live document (assoc: the side it keeps to when text is typed there; -1 the left, else the right). */
  anchorAt(pos: number, assoc?: -1 | 1): Anchor;
  /** Where an anchor is now, or null if what it was at is gone. */
  positionOf(anchor: Anchor): number | null;
}

export interface FeatureEditorContext extends FeatureClientContext {
  path: string;
  type: DocumentType;
  schema: Schema;
  /**
   * A past version, or a document this person may not change: the document is
   * shown, not changed. What is theirs to say about it (their own annotations)
   * they may, where `state` is given.
   */
  readOnly: boolean;
  /**
   * The live document's state for the feature; null for a past version, or
   * where nothing you do here would be kept (you have no identity yet, or the
   * room keeps none of yours: a device of yours with the feature is not in it).
   */
  state: FeatureState | null;
  /**
   * Everyone's own files beside the document by a suffix, with their text: as
   * they are (for people with no device in the room) or, for a past version,
   * as they were then.
   */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /** Places in a document and in its text, for the document as it is in `doc` (with its text, from the type). */
  sourceMap(doc: Node): SourceMap;
  /** Ask the client to draw again what it draws for the feature (the margin, the selection's actions). */
  redraw(): void;
  /**
   * Follow a link from this document, by its address as written, as ⌘-click on it does: a feature's (`openLink`), else
   * the core's (a web address, a file). Absent where nothing is followed from (a past version). @since 4.2
   */
  openLink?(href: string): void;
  /** What the document's format offers by name (⌘K's `editLink`, …), to be done in its editor: none for a past version. @since 4.2 */
  format: FormatCommands;
}

/**
 * A file shown as it is (0198: a PDF), open in a pane, with the places its view names in it (0202).
 * @since 2.1
 */
export interface FeatureShownContext extends FeatureClientContext {
  path: string;
  /** Its shown type's id ('pdf'). */
  type: string;
  /** The places in it: its text, the passage selected, marks drawn over it. */
  places: FilePlaces;
  /**
   * Everyone's own files beside it by a suffix, with their text, as they are (0082: a person's annotations on it,
   * `paper.pdf.annotations/@<identity ID>.jsonld`).
   */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /**
   * An element over the file, as large as what shows it, for the feature to draw in (a bar beside the selection, a
   * box beside a mark): positioned, so what is in it is placed from its top left; its own pointer events off, so
   * what is in it takes them only where something is drawn. Emptied when the file is closed.
   */
  layer: HTMLElement;
}

/**
 * What a feature does in a file shown as it is, open (0215): what it offers for the passage selected, drawn by the
 * core in one bar above the selection with every feature's (as a document's `selectionActions`), and how to stop.
 * @since 2.7
 */
export interface FeatureShown {
  selectionActions?(selection: FileSelection): FeatureMenuItem[];
  stop?(): void;
}

/** What a feature does in one open document. */
export interface FeatureEditor {
  /** ProseMirror plugins: decorations, keys. After the format's, before the client's generic ones. */
  plugins?(): Plugin[];
  /** Marks for the margin beside the text, each at a place in the document. */
  margin?(view: EditorView): MarginItem[];
  /** What can be done with the selected text, offered beside it while there is a selection. */
  selectionActions?(view: EditorView): FeatureMenuEntry[];
  /**
   * How this document does the feature's `editor` commands (0091), by id: true
   * if it did. Their keys are bound in the editor, while it has the focus.
   */
  commands?: { [id: string]: (view: EditorView) => boolean };
  /**
   * Drawn over this document's editor, at its top right, each editor its own (find's bar: 0313): an element of its
   * own there, all of it the feature's, empty until it has something to show; hidden while the Source view is shown.
   * Given once the editor is ready; returns how to stop, called as the editor goes. @since 4.2
   * @deprecated a surface in the over-editor layer (`contribute(SHELL_SURFACES, { place: { layer: 'over-editor' } })`,
   * 0417 §2), opened by `window.open(id, arg, { editor })`; the shell reads both until feature 5.0's step 4.
   */
  over?(element: HTMLElement, view: EditorView): () => void;
  /**
   * What it shows beside the cursor (0250: the link the cursor is in, where it goes, Open and Edit), drawn by the core
   * under the line, or over it where the selection's actions are under it; one at a time, the first feature's to offer
   * one. Asked as the selection moves, only while the editor has the focus and the document may be changed. @since 4.2
   */
  atCursor?(view: EditorView): FeatureAtCursor | null;
  destroy?(): void;
}

/** What a feature shows beside the cursor (`FeatureEditor.atCursor`): a few words, then what can be done. @since 4.2 */
export interface FeatureAtCursor {
  /** The place in the document it is beside. */
  pos: number;
  /** What it is, for those who cannot see it (its toolbar's label): 'Link'. */
  label: string;
  /** What it says, cut short where it is long: where the link goes. */
  text: string;
  /** Its words in full, when pointed at. */
  title?: string;
  /** What can be done there. */
  items: FeatureMenuItem[];
  testid?: string;
  /** Its words' test id. */
  textTestid?: string;
}

/** A mark in the margin, beside the line its place is on. The client keeps marks clear of each other. */
export interface MarginItem {
  /** Stable while it stays, so it is drawn once. */
  key: string;
  /** Its place in the document. */
  pos: number;
  /** What it says: a few characters, or for a tag a short name. */
  label: string;
  /**
   * A mark drawn as line art in place of its label (0129): strokes in a 16×16
   * box, as a file's icon is, in its `color` (the text's where it has none).
   */
  icon?: FileIcon;
  /** What it says when pointed at. */
  title?: string;
  color?: string;
  /**
   * How it is drawn: a mark (a few characters: the default), or a tag (a short
   * name, as a code's, as wide as it needs up to the room beside the text, cut
   * short there, its title saying it in full).
   */
  kind?: 'mark' | 'tag';
  /** Drawn as pointed at: what it is about is pointed at in the text, say. */
  active?: boolean;
  /** Pointed at, and then no longer: to show what it is about. */
  hover?(on: boolean): void;
  /** Clicked: given the mark as drawn, to open something beside it. */
  run?(element: HTMLElement): void;
}

export interface FeatureMenuItem {
  label: string;
  run(): void;
  /** Its keys, as key bindings write them ('Mod-Alt-m'): shown beside it, not bound by the client (a command's are). */
  keys?: string;
  testid?: string;
  /** Shown, but not to be chosen now (0092). */
  disabled?: boolean;
  /** What it says when pointed at. */
  title?: string;
}

/**
 * A line of words in a menu, not to be chosen (0092): how something stands
 * ("R ready · in a Podman container"). In the document's ⋯ menu; other menus
 * leave it out.
 */
export interface FeatureMenuNote {
  note: string;
  title?: string;
  testid?: string;
  /** Classes for its look (its feature styles them). */
  className?: string;
}

/** A menu item that is one of the feature's commands (0091): its label (unless given), its keys and what it does are the command's. */
export interface FeatureCommandItem {
  /** The command's id: one of the feature's `commands`, or `panel:<id>` for one of its panels. */
  command: string;
  label?: string;
  testid?: string;
}

/** What a feature puts in a menu: an item of its own, or one of its commands. */
export type FeatureMenuEntry = FeatureMenuItem | FeatureCommandItem | FeatureMenuNote;

/**
 * Something a feature does, by name (0091). Its keys are bound by the core,
 * once: keys another command or the app already has are refused (said in the
 * console, and by the tests of the standard features), never bound twice.
 */
export interface FeatureCommand {
  /** Its id within the feature ('comment'); `panel:` is the core's, for panels. */
  id: string;
  /** What it is called in menus: 'Comment'. */
  label: string;
  /** Its keys, as key bindings write them ('Mod-Alt-m'). */
  keys?: string;
  /**
   * Where it is done:
   * - `workspace` (the default): anywhere on the page, by `run`.
   * - `document`: while a live document is open, by `run`.
   * - `editor`: in the open document, its keys bound in the editor while it has
   *   the focus, done by the document's FeatureEditor (`commands[id]`); pressed
   *   elsewhere on the page, done in the open document's editor (0313).
   */
  about?: 'workspace' | 'document' | 'editor';
  /** Done: given, for a `document` one, the open document (@since 4.3). */
  run?(ctx: FeatureClientContext, document?: { path: string }): void;
  /** What the shortcuts sheet says it does, where it has keys: its label, if not said; false: not listed. */
  help?: string | false;
  /** A word more on the sheet, shown quietly after it. */
  note?: string;
}

export interface FeatureDocumentContext extends FeatureClientContext {
  path: string;
  type: DocumentType;
  /** The Source view is shown, not the rich one. */
  source: boolean;
  /** The open document's live view, while it is ready (0094: its words, counted as the menu opens). */
  view(): EditorView | null;
  /** The open document's header, as panels have it (0094). */
  header(): DocumentHeader | null;
}

/** Where a panel is drawn (FeaturePanel.place). */
export type PanelPlace = 'side' | 'over' | 'dialog' | 'foot' | 'inspector';

/** A panel the feature draws: beside the open document, or about the workspace. */
export interface FeaturePanel {
  id: string;
  label: string;
  /** About the open document (closed when none is open), or the workspace. */
  about: 'document' | 'workspace';
  /**
   * About the open document, and beside a file shown as it is too (0198: a PDF), whose path `path()` then gives: as
   * the Comments panel lists a PDF's comments. Without it, a document's panel is closed while such a file is shown.
   * @since 2.7
   */
  shown?: boolean;
  /**
   * About the open document while a version of it is shown in its place too (0317: History, which lists them): open
   * then, `path()` the document's, `view()` null; `shownVersion()` says which. Without it, a document's panel is closed
   * while a version is shown. @since 4.3
   */
  versions?: boolean;
  /** Keys that open it, as key bindings write them; the client binds them while the feature is on. */
  keys?: string;
  /**
   * Whether its keys close it while it is open (the default). False: asked for
   * again while open, it is asked again (onAsk), as ⇧⌘R renders again (0089).
   */
  toggle?: boolean;
  /**
   * Where it is drawn (0091), the core arranging each place:
   *
   * - `side` (the default): beside the document, one panel at a time, under a
   *   heading of the client's (its label, and closing it).
   * - `over`: a document's panel over the document's top left, all of it the
   *   panel's own (no heading of the client's); it stays open beside any other
   *   panel. Over the rich view only (0089).
   * - `dialog`: over the whole page, modal (0092): the client draws the window
   *   (its backdrop, keeping the focus in it, Escape and a click outside closing
   *   it, unless held open: holdOpen); all inside it is the panel's own. Over
   *   any other window (Settings), which stays beneath it.
   *
   * - `foot` (0120): a document's panel in a strip at the foot of the page,
   *   low and quiet (a count, a status), all of it the panel's own; it stays
   *   open beside any other panel, and while the page is alone (setPageAlone).
   *
   * - `inspector` (0210): a narrow column of its own at the page's right edge,
   *   beside the `side` panel, one at a time, under a heading of the client's;
   *   open until closed, whatever is opened, and remembered on the device (open
   *   again after a reload). A `workspace` one is shown with or without a
   *   document; its `path()`, `header()` and `onDocument` are the open one's.
   *   @since 2.5
   *
   * A place added later is a value added here; a client that does not know a
   * panel's place draws it beside the document.
   */
  place?: PanelPlace;
  /** Its icon, drawn as a file's is: a workspace's panel with one is offered as a button where navigation is (Search's). */
  icon?: FileIcon;
  /** What the shortcuts sheet says its keys do: its label, if not said; false: not listed (0091). */
  help?: string | false;
  /** Draw it into `element`; returns how to take it down. */
  mount(element: HTMLElement, ctx: FeaturePanelContext): () => void;
}

export interface FeaturePanelContext extends FeatureClientContext {
  /** The open document's path, if one is open (it changes: onDocument says when). */
  path(): string | null;
  /** The open document's live view, while it is open and ready. */
  view(): EditorView | null;
  /** The open document's state for the feature, while it is open. */
  state(): FeatureState | null;
  /** Be told when the open document changes: another is opened, it is edited, its state changes. Returns how to stop. */
  onDocument(fn: () => void): () => void;
  /**
   * The open document as the client follows it, while one is open: when it was
   * last written to its file, and how many edits made here have not reached
   * the host yet (0089).
   */
  document(): { path: string; writtenAt: string | null; unsynced: number } | null;
  /** Be told each time the panel is asked for (its keys, a menu, openPanel): once as it opens by being asked, and again while open where it does not toggle. Returns how to stop. */
  onAsk(fn: () => void): () => void;
  /**
   * The open document's header (its front matter: 0094), where its format has
   * one and it is open and ready; null otherwise. Changing it is an edit like
   * any other, everyone in the document sees it, and it can be undone.
   */
  header(): DocumentHeader | null;
  close(): void;
  /** A dialog's (0092): while held, Escape and a click outside do not close it (something it started is under way). */
  holdOpen(hold: boolean): void;
  /**
   * Show a version of the open document in its place (0317), from its history (`DocumentService.history`): read only,
   * to compare with the document now and to restore, as the core shows any version; null, the document again.
   * @since 4.3
   */
  showVersion(version: DocumentVersion | null): void;
  /** The version of the open document shown in its place (its id), if one is: `onDocument` says when it changes. @since 4.3 */
  shownVersion(): string | null;
}

/**
 * A search of the workspace (0156): the layout's field, and what it finds,
 * drawn by the feature where the layout puts it.
 */
export interface FeatureSearch {
  /** What the field says while empty ("Search"). */
  placeholder: string;
  /** How it finds things, for the field's tooltip. */
  hint?: string;
  /** Keys that put the cursor in the field, as key bindings write them; the client binds them while the feature is on. */
  keys?: string;
  /** What the shortcuts sheet says its keys do: the placeholder, if not said. */
  help?: string;
  /** Draw what is found for the field's query into `element`, as it changes; returns how to take it down. */
  mount(element: HTMLElement, ctx: FeatureSearchContext): () => void;
  /**
   * Drawn while nothing is typed too (what it can be narrowed by, say: 0217), not only once something is; unsaid,
   * only once something is. A layout from before it draws it only once something is. @since 2.9
   */
  empty?: boolean;
}

/** The layout's search field, as the search sees it. */
export interface SearchField {
  /** What is typed in it now. */
  query(): string;
  /** Be told as that changes. Returns how to stop. */
  onQuery(fn: () => void): () => void;
  /** Put the cursor back in it (↑ from the first result). */
  focus(): void;
  /** Be told when ↓ is pressed in it: the results take the focus. Returns how to stop. */
  onDown(fn: () => void): () => void;
  /**
   * Put this in it in place of what is typed (a suggestion taken, 0217), the cursor at `caret` (its end, unsaid),
   * and the cursor back in it. The field is the layout's: one from before 2.9 may not give it. @since 2.9
   */
  set?(query: string, caret?: number): void;
  /** Where the cursor is in what is typed (its end, where the field has no cursor). As `set`. @since 2.9 */
  caret?(): number;
}

export interface FeatureSearchContext extends FeatureClientContext {
  field: SearchField;
}

/** A part of Settings the feature draws. */
export interface FeatureSettingsPanel {
  /** Its heading. */
  label: string;
  /**
   * Drawn in the list of features, under the feature's own checkbox, while it is on (a few switches, seen at once),
   * not in a subpanel of its own.
   */
  inline?: boolean;
  /**
   * Drawn too below the credential of a component of these kinds (0298: Settings › Components, a reference library's
   * key), in its subpanel: what is kept with that credential is this feature's to set (the libraries it reaches
   * searched). `at` says which component; absent where drawn as the feature's own panel. A `you` panel only.
   */
  beside?: ComponentKind[];
  mount(element: HTMLElement, ctx: FeatureClientContext, at?: { kind: ComponentKind; component: string }): () => void;
}

/** A theme editor (0212): drawn in Settings › You in the theme chooser's place, under a way back. @since 2.7 */
export interface ThemeEditorPanel {
  /** What it is called where it is offered ("Theme editor"). */
  label: string;
  mount(element: HTMLElement, ctx: ThemeEditorContext): () => void;
}

/**
 * What a theme editor is given (0212): the theme to start from and the core's ways of showing and keeping one. The
 * core keeps the themes, checks each before it is shown or kept (themeProblem), and chooses the one kept. @since 2.7
 */
export interface ThemeEditorContext {
  /**
   * What to start from: a copy of a theme (Kuraa's own is `{ label: … }` with nothing else), and its id if it is one
   * of the person's own, which `save` then replaces; null for a theme of theirs made anew.
   */
  start: {
    theme: Theme;
    own: string | null;
    /** The fonts it brings as files (0212, step 3), their bytes in its `fontFiles`' order, from wherever it is kept. */
    fonts(): Promise<ArrayBuffer[]>;
  };
  /**
   * The page shown in a theme while it is edited, in a scheme (light or dark, whatever the system is in), the fonts it
   * brings from the bytes given (in its `fontFiles`' order); null: as chosen.
   */
  preview(theme: Theme | null, scheme?: 'light' | 'dark', fonts?: ArrayBuffer[]): void;
  /**
   * Keep it as one of the person's own, with the fonts it brings (replacing `start.own`, if given), and choose it; else
   * what is wrong with it, in words. Called as often as it changes (Kuraa's editor saves as it goes, 0405), the
   * fonts written again only when they are other bytes; and as the editor is left, from its dispose, still kept.
   */
  save(theme: Theme, fonts?: ArrayBuffer[]): Promise<{ id: string } | { problem: string }>;
  /**
   * The theme of the person's own that `save` made while this editor was open (`start.own` null: a new theme, or a
   * copy) forgotten, with its fonts, and the theme chosen as the editor opened chosen again: for an editor back where
   * it started (Kuraa's, by Revert or Undo, 0409), as if nothing had been changed. Nothing where `save` made none; a
   * `save` after it makes one anew. @since 4.18
   */
  forget(): Promise<void>;
  /** Leave the editor: the page shown in the theme chosen, the chooser again. */
  done(): void;
}

/**
 * What a drag of a workspace file within the page carries (0161, 0178): `{ kind: FILE_DRAG, path }`, as Pragmatic
 * drag and drop's data, kept in the page. A navigation view's rows carry it; the main area's panes take it (a file
 * dropped on a pane opens there, or in a new pane beside it), as the sidebar's header does (to the top level).
 */
export const FILE_DRAG = 'kuraa-path';

// ── What was dropped from the computer (0209, 0297, 0301; in the kit since 0407, for any component taking files):
// files on their own, and folders walked to their files, each with its path in the folder dropped (the folder's name
// first). Hidden files and folders (a name starting with a dot: .DS_Store, .git) are left out, as the computer's own
// file manager leaves them unshown. A dropped item says whether it is a folder only while the drop is going on
// (`webkitGetAsEntry`), so the items are taken at once (`droppedItems`) and walked after (`droppedFiles`).

/** A dropped file, and its path in the folder dropped ('' for one dropped on its own). @since 4.16 */
export interface DroppedFile {
  file: File;
  path: string;
}

/** An item dropped, as it was while the drop went on: its file, and its entry (a folder's, to walk). @since 4.16 */
export interface DroppedItem {
  file: File | null;
  entry: FileSystemEntry | null;
}

/** The items dropped, taken while the drop is going on (in the drop's own handler, before any await). @since 4.16 */
export function droppedItems(items: Iterable<DataTransferItem>): DroppedItem[] {
  return [...items].filter((i) => i.kind === 'file').map((i) => ({ file: i.getAsFile(), entry: typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null }));
}

/** Files found in dropped folders past which the walk stops: the app adds far fewer at once, and says so. */
const MOST_DROPPED = 10_000;

/** The files dropped: those on their own as they came, and each folder's, walked (at most 10,000 of them). @since 4.16 */
export async function droppedFiles(items: readonly DroppedItem[]): Promise<DroppedFile[]> {
  const out: DroppedFile[] = [];
  const walk = async (dir: FileSystemDirectoryEntry, path: string): Promise<void> => {
    for (const e of await entriesOf(dir)) {
      if (out.length > MOST_DROPPED) return;
      if (e.name.startsWith('.')) continue;
      const at = `${path}/${e.name}`;
      if (e.isDirectory) await walk(e as FileSystemDirectoryEntry, at);
      else if (e.isFile) out.push({ file: await fileOf(e as FileSystemFileEntry), path: at });
    }
  };
  for (const { file, entry } of items) {
    if (entry?.isDirectory) await walk(entry as FileSystemDirectoryEntry, entry.name);
    else if (file) out.push({ file, path: '' });
  }
  return out;
}

/** A folder's entries, all of them (a browser gives them a hundred or so at a time), by name. */
async function entriesOf(dir: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = dir.createReader();
  const all: FileSystemEntry[] = [];
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!some.length) return all.sort((a, b) => a.name.localeCompare(b.name));
    all.push(...some);
  }
}

const fileOf = (e: FileSystemFileEntry) => new Promise<File>((resolve, reject) => e.file(resolve, reject));

/**
 * A feature's page half, its type checked: it stamps nothing (0403), the manifest says its version.
 * @deprecated for `definePage` (0417 §3, kuraa.page 5.0); the core reads both until the last page half is moved.
 */
export function defineClientFeature(feature: ClientFeature): ClientFeature {
  return feature;
}
