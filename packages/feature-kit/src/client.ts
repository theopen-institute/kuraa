// A feature's client half: what it adds to the editor and the interface. Framework
// free, as editor modules are (decision 0016): it contributes ProseMirror plugins,
// items the client draws (in the margin, beside a selection, in menus), and panels
// and settings it draws itself into an element the client gives it.
//
// The shell passes client halves to the client by id (mountApp's `features`), as
// it passes editor modules; the client uses one only where the host has the
// feature loaded, and it is on for the workspace, and the person has not hidden it.
import type { DocumentType, FileIcon, SourceMap } from '@kuraa/kernel';
import type { EditorReferences, EditorUi, FilePlaces, FileSelection, HelpItem, Quotation } from '@kuraa/editor-kit';
import type { Node, Schema } from 'prosemirror-model';
import type { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Theme } from './theme.js';
import { FEATURE_API_MINOR, FEATURE_API_VERSION, type Anchor, type Contributed, type Contribution, type ExtensionPoint, type FeatureSettings, type FeatureStatus, type Json, type Person } from './index.js';

export * from './index.js';
export * from './storage.js';
/** What a file shown as it is names places in it by (0202), for `FeatureShownContext.places`. */
export type { FilePlaces, FileSelection, PassageMark, Quotation } from '@kuraa/editor-kit';

export interface ClientFeature {
  /** The major version of the contract it was written for (FEATURE_API_VERSION); stamped by defineClientFeature. */
  apiVersion: number;
  /** The minor version of the contract it was written for (0196); stamped by defineClientFeature. Absent, 0. */
  apiMinor?: number;
  /** The id of its host half. */
  id: string;
  /** For each open document: the live one, and past versions (read only). */
  editor?(ctx: FeatureEditorContext): FeatureEditor;
  /**
   * For each file shown as it is (0198: a PDF), open, whose view names places in it (0202): what the feature does
   * there (annotations: highlights and comments on its passages). Returns how to stop: when it is closed, or the
   * feature goes out of use.
   * @since 2.1
   */
  shown?(ctx: FeatureShownContext): FeatureShown | (() => void) | void;
  /** Panels beside the document, its own or the workspace's. */
  panels?: FeaturePanel[];
  /**
   * What it does, by name (0091): each command's label and keys said once, for
   * its menus (an item `{ command: id }`), the keys the core binds, and the
   * shortcuts sheet. Each panel is a command too, made by the core
   * (`panel:<id>`, opening it; its keys, if it has them).
   */
  commands?: FeatureCommand[];
  /** The heading its commands (and its panels' keys) are listed under on the shortcuts sheet: its label, if not said. */
  helpGroup?: string;
  /** Items for the open document's ⋯ menu, in a group of their own. */
  documentMenu?(ctx: FeatureDocumentContext): FeatureMenuEntry[];
  /**
   * A line for the foot of the open document's ⋯ menu, below when it was
   * saved (0094: its word count), made as the menu opens; null for none. With
   * `run`, it is chosen as an item is (clicked, or Enter): the menu closes,
   * then it runs (the Words panel opens).
   */
  documentFooter?(ctx: FeatureDocumentContext): { text: string; testid?: string; title?: string; run?(): void } | null;
  /** Items for a file's right-click menu, or a folder's (its path ending in `/`). */
  fileMenu?(path: string, ctx: FeatureClientContext): FeatureMenuEntry[];
  /**
   * A mark it puts on a file or a folder (its path ending in `/`) wherever
   * navigation shows them (0093: a manuscript's folder, a document left out of
   * it), or null. Asked again when it says its marks changed (`marksChanged`).
   */
  marks?(path: string, ctx: FeatureClientContext): FileMark | null;
  /**
   * A link followed in a document (⌘-click, or a click where the document may
   * not be changed), by its address as written, from the document `from`
   * (null: none open): true if this feature took it (0182: `doc:`, a document
   * by its id). Asked before the core opens a web address or a file; the first
   * feature to take it has it.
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
  /** Its parts of Settings: the workspace's (its settings, while it is on there) and yours. */
  settings?: { workspace?: FeatureSettingsPanel; you?: FeatureSettingsPanel };
  /**
   * A theme made or changed (0212): offered under Settings › You › Theme as **New theme…** and **Edit…**, wherever
   * the host has the component and the person has not hidden it, a workspace open or none (a theme is yours alone,
   * so no workspace's choice is asked). Given the themes' context, not a workspace's. @since 2.7
   */
  themeEditor?: ThemeEditorPanel;
  /**
   * Lines for the Markdown and shortcuts sheet that are not commands: what it
   * adds to typing, and keys its own parts handle (a tree's arrows). Its
   * commands' and panels' keys are listed from them, not here.
   */
  help?: HelpItem[];
  /**
   * Called once it is in use for the open workspace (on there, and not hidden),
   * to start what it keeps while it is (what it knows of the workspace, for its
   * menus, say). Returns how to stop: when it goes out of use, or another
   * workspace is opened.
   */
  activate?(ctx: FeatureClientContext): (() => void) | void;
  /** The host's services it uses (CoreHost, 0091): only these are given it. */
  uses?: CoreService[];
  /** Where navigation goes in the window (0087): one layout is used at a time. */
  layout?: FeatureLayout;
  /** Ways of seeing the workspace's files (0087), drawn wherever the layout in use gives them room. */
  views?: NavigationView[];
  /**
   * Views of a folder drawn in the main area, where a document is (0096: a
   * corkboard, an outline): offered on a folder's menu, shown in place of the
   * open document until a document is opened.
   */
  folderViews?: FolderView[];
  /**
   * Pages of its own, shown in the main area in a document's place (0179: an item of a reference library, whole),
   * asked for by `showPage` with what to show. Opening a document, or showing a folder, takes it away.
   */
  pages?: FeaturePage[];
  /**
   * A search of the workspace (0156): what navigation's search field finds. The
   * layout draws the field and, while something is typed in it, shows what this
   * finds below it (the sidebar: Search, opened by the magnifier above the files, 0190). The
   * first feature in use with one is the workspace's.
   */
  search?: FeatureSearch;
  /**
   * Extension points of its own (0146), client side: tokens made with
   * extensionPoint() under its own id (`files.rows`), for other components'
   * client halves to contribute to; it reads them with `ctx.contributions(point)`.
   */
  provides?: ExtensionPoint[];
  /**
   * What it brings to other components' client points (0146):
   * `contribute(point, …)`. Used only while both are in use (on, and not
   * hidden by this person). What it requires is its host half's (`requires`).
   */
  contributes?: Contribution[];
  /**
   * Which file in a folder is the folder's own text (0147: a document with
   * documents in it, as `chapter/index.md`), by its name among `names` (what
   * is directly in the folder); null for none. The core asks the features in
   * use in turn and takes the first answer, and gives it to every view and
   * every host half (`folderText`), so a folder with text is the same thing in
   * the file tree, the corkboard and Compile.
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
  /** How the workspace syncs beyond this computer, a line each. */
  syncing: string[];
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
   */
  menu(at: HTMLElement, items: WorkspaceMenuItem[]): void;
  /** Settings, opened at the open workspace (with none open, at yours): for the layout's own button for it (0186). */
  settings(): void;
  /** The core's ＋ menu (New file, New folder…, and what the views add), under an element; pressed again, it closes. */
  newMenu(at: HTMLElement): void;
  /** Whether ＋'s menu is open (for its button's aria-expanded). */
  newMenuOpen(): boolean;
  /** A new document, at once (0097: ＋): opened with the cursor in its title, no file until something is written in it. */
  newDocument(): void;
  /** The keys for a new document (0156), as key bindings write them: 'Mod-n' in the desktop app (its File menu's), 'Mod-Alt-n' in a browser, which keeps ⌘N for a window. */
  newDocumentKeys(): string;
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
  /** Conflicts a merge kept in it, to choose between: absent if none. */
  conflicts?: number;
  /** Why the app does not open it, if it does not. */
  cannotOpen?: string;
  /** Who reads it, in words, if not everyone (0066); who may change it, if not anyone (0069). */
  readers?: string;
  writers?: string;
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

/** What the client gives a navigation view. */
export interface NavigationContext extends FeatureClientContext {
  /** The open workspace's name. */
  workspaceName(): string;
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
  /** A new document, in a folder (none: the top level), opened with the cursor in its title: its path once made, or null if it was not. */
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
  | { section: 'you' | 'document' | 'workspace' | 'host' }
  | { section: 'components'; kind?: ComponentKind; id?: string };

/** One of the system's voices (0254), as the shell gives it. @since 3.2 */
export interface SystemVoice {
  id: string;
  name: string;
  /** BCP 47: `en-US`. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
}

/**
 * A passage said by a voice (0254), rendered: its audio, and its marks as ranges of the passage it was given
 * (UTF-16 units, as a string is indexed here), each at seconds from the audio's start. @since 3.2
 */
export interface SpokenPassage {
  sampleRate: number;
  /** 16-bit PCM, little-endian, one channel, as base64. */
  audio: string;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/** The system's voices, where the app's shell offers them (0254: the desktop app's, on a Mac). @since 3.2 */
export interface SystemSpeech {
  voices(): Promise<SystemVoice[]>;
  speak(voice: string, text: string): Promise<SpokenPassage>;
}

/** What the client gives a feature wherever it is used. */
export interface FeatureClientContext {
  /** The system's voices, where the shell offers them (0254); null in a browser. @since 3.2 */
  systemSpeech(): SystemSpeech | null;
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
  /** Its own routes on the host (/api/features/<id>/<path>). Rejects with the host's message. */
  request(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: Json): Promise<Json>;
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
  /** Say something in passing, as the client shows its notices. */
  notify(text: string, kind?: 'info' | 'warn'): void;
  /** Dialogs in the client's style. */
  ui: EditorUi;
  /** Open one of its panels. */
  openPanel(id: string): void;
  /** Close one of its panels, if it is open (0120). */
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
  /** Open a file, at a range of its text (offsets in the file's text), if given; where `in` says (0192), else here. */
  openFile(path: string, at?: { from: number; to: number }, o?: { in?: OpenIn }): void;
  /**
   * The workspace's files, as the file tree has them (0157): documents with their titles.
   */
  files(): NavigationFile[];
  /** Be told when the files may have changed (0157). Returns how to stop. */
  onFilesChange?(fn: () => void): () => void;
  /** Be told what its host half tells (FeatureContext.tell): with the path it was about, if any. Returns how to stop. */
  onMessage(fn: (message: Json, path: string | null) => void): () => void;
  /** Open a file at a match (0089): a line, where on it, and the words, found again in an open document as it has been typed since. */
  openMatch(path: string, target: MatchTarget): void;
  /**
   * The host's own services (0089, 0091): the core's routes, not the feature's.
   * Only those the feature says it uses (`uses`) are given it.
   */
  host: CoreHost;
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
   * or rejects is logged and says nothing (undefined). Throws if it does not
   * offer the point (`provides`).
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
  /** A new document in a folder, opened with the cursor in its title, as navigation's ＋ makes one: its path once made, or null. (0147) */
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

/** A feature's mark on a file or folder in navigation (0093). */
export interface FileMark {
  /** What it means, in words: shown on pointing, and said to screen readers. */
  label: string;
  /** Drawn beside the name. */
  icon?: FileIcon;
  /** The file shown faded (left out of something). */
  muted?: boolean;
  /** A colour (CSS), drawn as a dot by the name where there is no icon (0094: a document's label). */
  color?: string;
  /**
   * On a folder: the folder is one thing, not a container to open (0149: a document set, seen in its
   * own view). Navigation draws this mark's icon in place of the folder's, and does not open the
   * folder to list what is in it; clicked, the folder is shown.
   */
  whole?: boolean;
  /** For tests. */
  testid?: string;
}

/** The open document's header fields (0094), as YAML has them. */
export interface DocumentHeader {
  /** A field's value (a string, a number, a list, …), or undefined where it has none. */
  get(key: string): unknown;
  /** Set fields (undefined or null takes one away), as one edit; the rest of the header, its comments among it, as it is. */
  set(fields: { [key: string]: unknown }): void;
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
 * routes. A feature says which it uses (`ClientFeature.uses`); one it did not
 * say it uses is not given it (using it throws, saying so). Each call rejects
 * as the client's own calls do.
 */
export interface CoreHost {
  renders: RenderService;
  tools: ToolService;
  code: CodeService;
  documents: DocumentService;
  /** The person's reference libraries (0177, step 2: Zotero), to browse and cite from. */
  references: ReferenceService;
  /** The person's paired devices (0181: a reMarkable), to send documents to. */
  devices: DeviceService;
  /** The person's PDFs on their devices linked to their libraries' files, their marks written there (0251). @since 3.1 */
  pdfLinks: PdfLinkService;
}

/** A PDF on a device linked to a library's file, as it stands (0251). @since 3.1 */
export interface PdfLinkView {
  id: string;
  device: { id: string; label: string };
  /** The document on the device, and its name there. */
  document: string;
  name: string;
  source: { id: string; label: string };
  library: string;
  /** The library's item (its address) and its file's key. */
  item: string;
  file: string;
  /** in step (`at`, when last; `notWritten`, what was not and why), or stopped (`why`). */
  state: 'in-step' | 'stopped';
  why: string[];
  at: string | null;
  notWritten: string[];
  /** Its marks: written to the library, deleted there (not written again), erased here but kept there (worked on there). */
  marks: { written: number; deletedThere: number; goneHere: number };
}

/** A library's file a PDF on a device is (the same bytes), and whether marks may be written to it (0251). @since 3.1 */
export interface PdfLinkMatch {
  source: string;
  /** What people call the source: 'Zotero'. */
  sourceLabel: string;
  library: string;
  libraryName: string;
  item: string;
  file: string;
  title: string;
  /** Why marks may not be written to the library now, in words; null where they may. */
  mayWrite: string | null;
}

/** A PDF of a library's and its place on a device: which library, item and file, and which device (and document there). @since 3.1 */
export interface PdfLinkTarget {
  device: string;
  source: string;
  library: string;
  item: string;
  file: string;
}

/**
 * The person's PDF links (0251): a library's PDF sent clean to a device, or one there already linked, and what is
 * marked on it there written to the library as its own annotations, one way, while Kuraa runs. Each rejects, saying
 * why, where it cannot be (not paired, no key, writing marks to that library off, not the same file). @since 3.1
 */
export interface PdfLinkService {
  /** Every link, as it stands. */
  list(): Promise<PdfLinkView[]>;
  /** The library's PDF sent to the device as it is, into the device's folder for the library, and linked. */
  send(target: PdfLinkTarget): Promise<PdfLinkView>;
  /** A PDF on the device (`document`) linked to the library's file: only where they are the same file. */
  link(target: PdfLinkTarget & { document: string }): Promise<PdfLinkView>;
  /** What is marked on a PDF on the device written to the library once, nothing linked (0191's copy). */
  copy(target: PdfLinkTarget & { document: string }): Promise<{ written: number; notWritten: string[] }>;
  /** The library's file a PDF on the device is (by its bytes); null where none of the person's libraries has it. */
  match(device: string, document: string): Promise<PdfLinkMatch | null>;
  /** A link kept in step now (one stopped tried again). */
  keep(id: string): Promise<PdfLinkView>;
  /** A link ended; what was written stays in the library. */
  unlink(id: string): Promise<void>;
  /** Be told when links were made or ended here, or kept in step. Returns how to stop. */
  onChange(fn: () => void): () => void;
}

/** A device paired here that documents can be sent to (0181). */
export interface DeviceView {
  id: string;
  /** What people call it: 'reMarkable'. */
  label: string;
  /** The formats it takes: 'pdf'. */
  formats: string[];
}

/**
 * A comment to draw into what is sent (0181, step 4): on a passage (as an annotation names it) or the document, by
 * whom, its text, its replies. A highlight kept with nothing written: `highlightOnly`.
 */
export interface SentComment {
  quote: { exact: string; prefix?: string; suffix?: string } | null;
  by: string;
  text: string;
  highlightOnly?: boolean;
  replies: { by: string; text: string }[];
}

/** A device, as the Devices view shows it (0181). */
export interface DeviceOverview {
  id: string;
  label: string;
  /** Whose account the pairing reaches; null where it is not paired here. */
  account: string | null;
  /** Whether its whole library can be browsed. */
  browse: boolean;
  /** Documents sent to it from this workspace, the latest first. */
  sent: {
    id: string;
    name: string;
    folder: string[];
    /** What it was made from: a document, or a folder compiled (ending in `/`, the top level `/`). */
    path: string;
    sent: string | null;
    highlights: number;
    drawings: number;
    /** The marks on it not kept yet. */
    notKept: number;
  }[];
  /** Notebooks in the Kuraa folder, to bring in; null where it brings in nothing. */
  /** Each with the document linked to it in this workspace (0191), if one is. */
  notebooks: { id: string; name: string; folder: string[]; linked?: string | null }[] | null;
  /** What could not be read of it, in words. */
  problems: string[];
}

/** A folder or a document of a device's library (0181, the Devices view). */
export interface DeviceLibraryEntry { id: string; name: string; parent: string; folder: boolean; modified: string | null }

/** A paragraph of a notebook in its style, or a drawing (an SVG of the component's making) and its share of the page's width. */
export type DeviceNotebookBlock =
  | { kind: 'text'; style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered'; text: string; number?: number }
  | { kind: 'drawing'; svg: string; share: number };

/** A document of a device's library, read to show. */
export type DeviceDocument =
  | { name: string; format: 'pdf' | 'epub'; blob: Blob }
  | { name: string; format: 'notebook'; pages: DeviceNotebookBlock[][]; /** The document linked to it in this workspace (0191), if one is. */ linked?: string | null };

/**
 * A stroke on a device's page, as the device draws it (0252): in the page's units (`DevicePages.dpi` to the inch),
 * `x` from the page's middle, `y` from its top; in a group, from its anchor. Its points, `x` and `y` after one another.
 */
export interface DevicePageStroke { id: string; pen: string; colour: string; opacity?: number; width: number; points: number[] }
/** A highlight on a page's text: its words, a rectangle for each line, in the page's units. */
export interface DevicePageHighlight { id: string; text: string; colour: string; rects: { x: number; y: number; w: number; h: number }[] }
/**
 * Strokes kept relative to a character of the page's typed text (its paragraph and offset, or the text's end): `x`
 * from `originX`, `y` from the top of that character's line.
 */
export interface DevicePageGroup { id: string; anchor: { paragraph: number; offset: number } | 'end'; originX: number; strokes: DevicePageStroke[] }
/** A page of a device's document as the device draws it (0252). */
export interface DevicePage {
  id: string;
  /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
  pdfPage: number | null;
  /** Its size in the page's units, where it is its own (a PDF's page is as big as the PDF's). */
  size: { width: number; height: number } | null;
  /** What it is drawn on, as the device names it ('P Dots S'). */
  template: string | null;
  strokes: DevicePageStroke[];
  groups: DevicePageGroup[];
  highlights: DevicePageHighlight[];
  text: { x: number; y: number; width: number; paragraphs: { style: Extract<DeviceNotebookBlock, { kind: 'text' }>['style']; text: string; number?: number }[]; chars?: string; ids?: string[] } | null;
}
/** A document of a device's library, its pages as the device draws them (0252, step 2). */
export interface DevicePages {
  name: string;
  format: 'pdf' | 'epub' | 'notebook';
  version: string;
  /** The page's units to the inch; a PDF's point is `dpi / 72` of them. */
  dpi: number;
  pages: DevicePage[];
  /** The document linked to it in this workspace (0191), if one is (a notebook). */
  linked: string | null;
  /** Whether its pages may be written from here now (0252): the device can, and the person allows it. */
  editable: boolean;
}

/**
 * An edit of a device's page made here (0252, steps 3 and 4): a stroke drawn, in the page's units on the page itself; a
 * highlight made on a PDF's page (its words, a rectangle a line); or a mark deleted.
 */
export type DevicePageEdit =
  | { kind: 'stroke'; page: string; pen: string; colour: string; width: number; points: number[] }
  | { kind: 'highlight'; page: string; colour: string; text: string; rects: { x: number; y: number; w: number; h: number }[] }
  | { kind: 'delete'; page: string; id: string }
  | { kind: 'text'; page: string; inserts: { after: string | null; text: string }[]; deletes: string[]; styles: { paragraph: string; style: string }[] };

/** Something made on a device, to bring in (0181, step 5: a notebook in the Kuraa folder). */
export interface CaptureView {
  device: { id: string; label: string };
  id: string;
  name: string;
  /** The folders below Kuraa's own on the device it is in. */
  folder: string[];
}

/** A mark made on a device on what was sent of a document (0181, step 2). */
export interface DeviceMark {
  /** Its id, the same on every computer: what an annotation made of it is called. */
  id: string;
  device: { id: string; label: string };
  /** What it was made on, as named on the device; the page of the PDF (from 1), or null for a page added there. */
  sent: string;
  page: number | null;
  kind: 'highlight' | 'ink';
  /** A highlight's text, as the device read it from the page; ink's: the words it is over, the line beside it, or the words it was near (else null). */
  text: string | null;
  /** A highlight's colour ('' for ink). */
  colour: string;
  /** Ink (step 3): its drawing, an SVG made by the device's component of paths alone, and how it is placed. */
  svg?: string;
  placed?: 'over' | 'beside' | 'near' | 'anchored';
  /** Where it is in the document's source now, as an annotation names a passage; null where it is not found. */
  passage: { exact: string; prefix: string; suffix: string; start: number; end: number } | null;
}

/**
 * The person's paired devices (0181): what a document can be sent to, with
 * their own pairing, kept with their settings on this computer. Nothing of a
 * device comes into the workspace by sending.
 */
export interface DeviceService {
  /** The devices paired here that can be sent a document (none where nothing is paired, or pairing is not here). */
  list(): Promise<DeviceView[]>;
  /**
   * Send a document's latest PDF (render it first), or a folder's compiled (its path ending in `/`, the top level
   * `/`), to a device: what it is called there, in which folder. Rejects, saying why, where it cannot be.
   */
  send(device: string, path: string, comments?: SentComment[]): Promise<{ name: string; folder: string[]; device: string; inMargin?: number; atEnd?: number }>;
  /**
   * The marks made on what was sent of a document (0181, step 2: highlights), from every device paired that gives
   * them, each placed in the document's text as it is now: the person's alone, read from the devices, written
   * nowhere. `fresh`: what each device has is listed again now (else at most a minute old). `problems`: a device
   * that could not be read, in words.
   */
  marks(path: string, fresh?: boolean): Promise<{ marks: DeviceMark[]; problems: string[] }>;
  /** What can be brought in from the devices paired here (0181, step 5: notebooks in the Kuraa folder). */
  captures(): Promise<CaptureView[]>;
  /** One brought in as a new document in `folder` ('' for the top level): its path. Any notebook of the library where the device can find it (0233). */
  take(device: string, id: string, folder: string): Promise<{ path: string; files: number }>;
  /**
   * One brought in as a document linked to it (0191), kept in step from the device and read only in Kuraa: its path
   * (the one linked to it already, if there is one).
   */
  link(device: string, id: string, folder: string): Promise<{ path: string; already?: boolean }>;
  /**
   * Each device the host has, for the Devices view (0181): whose account it reaches here, the documents sent to it
   * from this workspace with the marks on them, and the notebooks to bring in. `fresh`: listed again now.
   */
  overview(fresh?: boolean): Promise<DeviceOverview[]>;
  /** Every folder and document on a device, to browse (0181, the Devices view). */
  library(device: string): Promise<{ entries: DeviceLibraryEntry[]; own: string | null }>;
  /**
   * One document of a device's library, read now to show (never into the workspace): a PDF or an EPUB as it is
   * there, or a notebook's pages. Stopped by `signal`.
   */
  open(device: string, id: string, o?: { signal?: AbortSignal }): Promise<DeviceDocument>;
  /**
   * One document of a device's library, its pages as the device draws them (0252, step 2): each stroke, highlight and
   * line of typed text where it is. Null where the device cannot say. Stopped by `signal`. @since 3.1
   */
  pages(device: string, id: string, o?: { signal?: AbortSignal }): Promise<DevicePages | null>;
  /**
   * Edits made here written to a document's pages (0252, steps 3 and 4): its new version, and the id each stroke or
   * highlight added has there. Rejects, saying why (writing to the device is off, the document is gone). @since 3.2
   */
  edit(device: string, id: string, edits: DevicePageEdit[]): Promise<{ version: string; added: string[] }>;
  /** Be told when a device paired here says its marks may be others (0181: a tablet synced). Returns how to stop. */
  onMarks(fn: () => void): () => void;
  /** Be told when a device is paired or its pairing removed. Returns how to stop. */
  onChange(fn: () => void): () => void;
}

/** A reference source (Zotero) as the person has it: whose key is added, and the libraries switched on. */
export interface ReferenceSourceView {
  id: string;
  label: string;
  /** Whose key is added here; null where none is (or keys are not added here). */
  account: string | null;
  /** The libraries the key reaches that are switched on (searched and browsed), each with its copy on this computer. */
  libraries: { id: string; name: string; size: number; updated: string | null }[];
}

export interface ReferenceCollectionView { id: string; name: string; parent: string | null; size: number }

/** An item as a list shows it, with the key the workspace cites it by, if it does. */
export interface ReferenceListItem {
  id: string;
  key: string | null;
  authors: string[];
  year: string;
  title: string;
  cited: string | null;
  notes: number;
  attachments: number;
}

/** One item, whole. */
export interface ReferenceItemView extends Omit<ReferenceListItem, 'cited'> {
  source: { id: string; label: string };
  library: { id: string; name: string };
  /** The item as CSL JSON, whole: the person's own library, to them. */
  csl: { [field: string]: unknown };
  /** Its type at the source ('journalArticle'), when it was added (ISO), where the source's own app shows it. */
  kind: string | null;
  added: string | null;
  openIn: string | null;
  /** The names of the collections it is in. */
  collections: string[];
  /** Where the workspace cites it, and whether the entry there says other than the item now. */
  cited: { file: string; key: string; changed: boolean }[];
  /** Its files (0179): each kept at the library (stored, fetched with `file`), on the disk of whoever added it (linked), or a web page (link, at `url`). */
  files: { key: string; title: string; type: string; name: string | null; kind: 'stored' | 'linked' | 'link'; url?: string }[];
}

/** A note of a library (0177, step 3). */
export interface ReferenceNoteView { id: string; parent: string | null; title: string; version: number }

/** A note read. */
export interface ReferenceNoteReadView {
  note: ReferenceNoteView;
  source: { id: string; label: string };
  library: { id: string; name: string };
  markdown: string;
  /** Safe to show: HTML drawn from the Markdown's own schema. */
  shown: string;
  cites: string[];
  lost: string[];
  /** Why it cannot be kept in step with a document both ways (linked), in words; none where it can. */
  why?: string[];
}

/** A note to edit in place (0177, step 3). */
export interface ReferenceNoteEditing {
  note: ReferenceNoteView;
  markdown: string;
  /** Why it may not be edited here (a key that may not write, what the editor cannot keep the same); none where it may. */
  why: string[];
  /**
   * What of its form goes once it is saved, where it may be edited: written back as the library writes notes now, as
   * the library itself would on an edit (0234: a note from an older editor of Zotero's). @since 2.17
   */
  rewritten?: string[];
  label: string;
  library: string;
  /** The title of the item it belongs to, if it belongs to one. */
  item: string | null;
  /** What was typed here and not yet taken by the library: the text, the text it began from, that text's version. */
  draft: { text: string; base: string; version: number } | null;
}

/** A note edited in place, saved: in the library (saved), merged with a conflict to resolve (conflict), not sent and why (not-sent), or changed meanwhile, sent next time (waiting). */
export interface ReferenceNoteSaved {
  state: 'saved' | 'conflict' | 'not-sent' | 'waiting';
  /** The text now (the merge, where there was one), the text it begins from, that text's version. */
  text: string;
  base: string;
  version: number;
  why?: string[];
}

/** A document linked to a note, and how it stands (0177, step 3). */
export interface ReferenceLinkView {
  path: string;
  note: string;
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting';
  why?: string[];
  at?: string;
}

/** The workspace's own bibliography (0195: `.kuraa/references.json`), where citing from a library puts entries. */
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa/kernel';

/** An entry of the workspace's bibliography cited from a library. */
export interface CitedEntryView {
  file: string;
  key: string;
  source: string;
  id: string;
  title: string;
  /** Whether the item says other than the entry now; null where none of the person's libraries switched on has it. */
  changed: boolean | null;
}

/**
 * The person's reference libraries (0177): their own, reached with their own key, never the workspace's. What is
 * cited is copied into the workspace's bibliography, so a document never depends on them.
 */
export interface ReferenceService {
  /** The sources the host has, whose key is added, and the libraries switched on. */
  sources(): Promise<ReferenceSourceView[]>;
  /** A library's collections, and how its copy on this computer stands. */
  collections(source: string, library: string): Promise<{ collections: ReferenceCollectionView[]; updated: string | null; size: number; problem: string | null }>;
  /** A page of a library's items: of a collection, matching words, in an order. */
  items(source: string, library: string, q: { collection?: string | null; text?: string; sort?: 'author' | 'year' | 'title' | 'added'; start: number; limit: number }): Promise<{ total: number; items: ReferenceListItem[] }>;
  /** One item, whole (from whichever library switched on has it). */
  item(id: string): Promise<ReferenceItemView>;
  /** The entries the workspace's CSL JSON files cite from a library. */
  cited(): Promise<CitedEntryView[]>;
  /** Those entries (else every one whose item says other than it now) made as the item is now, keys kept: how many were. */
  updateCited(entries?: { file: string; key: string }[]): Promise<number>;
  /**
   * Cite an item in the open document (the one last in focus) at its cursor, as typing @ does: its entry put in the
   * bibliography, the citation in the text. Whether there was a document to cite it in; rejects, saying why, if
   * citing failed.
   */
  citeInDocument(id: string): Promise<boolean>;
  /**
   * Quote words in the open document (the one last in focus) at its cursor, with their citation (0215: a passage of a
   * PDF): by an item of a library (`id`, its entry put in the bibliography) or a key the workspace's bibliography has.
   * Whether there was a document to quote it in; rejects, saying why, if citing failed. @since 2.7
   */
  quoteInDocument(q: Quotation): Promise<boolean>;
  /** An item's notes (0177, step 3), and whether the key may read notes there. */
  notes(item: string): Promise<{ notes: ReferenceNoteView[]; read: boolean }>;
  /** A library's notes on their own (no item's). */
  libraryNotes(source: string, library: string): Promise<ReferenceNoteView[]>;
  /**
   * One of an item's files kept at its library (0179: a PDF shown), fetched once and kept on this computer. `progress`
   * is told as it comes (bytes so far, and of how many where known; 0185), `signal` stops it.
   */
  file(item: string, key: string, o?: { progress?(got: number, total: number | null): void; signal?: AbortSignal }): Promise<Blob>;
  /** A note read: as Markdown, as safe HTML to show (drawn from the Markdown's schema, nothing of Zotero's), what a document cannot hold the same. */
  note(id: string): Promise<ReferenceNoteReadView>;
  /** A note made a document of its own in `folder` (a copy, not linked; what it cites put in the bibliography first): its path, and what it held that the document does not. */
  copyNote(id: string, folder?: string): Promise<{ path: string; lost: string[] }>;
  /** A new note on an item, made from a document (it only adds): rejects, saying why, where the key may not write or the document holds what a note cannot. */
  newNote(item: string, path: string): Promise<{ note: ReferenceNoteView; linked: string | null }>;
  /**
   * A new note on an item, empty, to be written in place (0239): rejects, saying why, where the key may not write or
   * editing the library's notes from Kuraa is off. @since 2.18
   */
  startNote(item: string): Promise<ReferenceNoteView>;
  /** A document made from a note and linked to it, kept in step both ways (0177, step 3); the one already linked to it, if there is one. Rejects, saying why, where the note cannot be kept in step. */
  linkNote(id: string, folder?: string): Promise<{ path: string; already?: boolean }>;
  /** The workspace's documents linked to notes, and how each stands; with `now`, kept in step first. */
  links(now?: boolean): Promise<ReferenceLinkView[]>;
  /** A document unlinked from its note: the field taken out of its header; both stay. */
  unlink(path: string): Promise<void>;
  /** A link kept in step from another computer kept in step here instead (only where the document and the note are the same now): how each stands. */
  takeOver(path: string): Promise<ReferenceLinkView[]>;
  /** A note to edit in place (0177): its text and version, why it may not be edited here (if not), and what was typed here and not yet taken. */
  editNote(id: string): Promise<ReferenceNoteEditing>;
  /** What was typed in a note sent from the version it was read at (merged where it changed meanwhile, kept on this computer until taken). */
  saveNote(id: string, text: string, base: string, version: number): Promise<ReferenceNoteSaved>;
  /** Items matching what was typed, from every library switched on: for citing in a note edited in place. */
  search(text: string): Promise<{ label: string; items: { id: string; key: string | null; authors: string[]; year: string; title: string; library?: string }[] }>;
  /** A key for an item cited in a note edited in place, nothing written into the workspace. */
  noteKey(item: string): Promise<string>;
  /** A Markdown document of the workspace linked to a note there is already: the note's text the document's (the note never overwritten; the document's own in its history). */
  linkDocument(id: string, path: string): Promise<{ path: string }>;
  /** Be told when the person's keys or libraries change (in Settings). Returns how to stop. */
  onChange(fn: () => void): () => void;
}

/** A service of the host's (CoreHost), by name. */
export type CoreService = keyof CoreHost;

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
}


/** Rendering documents (0041), and what their outputs were made from (0081). */
export interface RenderService {
  /** A document's renders, or a folder's (its path ending in `/`, the top level `/`: 0093): what it can be rendered to, and how its latest ones stand. */
  info(path: string): Promise<RenderInfo>;
  /**
   * Render a document (as you, for the record); a render that cannot start says
   * why, as a failed one. A folder (its path ending in `/`, the top level `/`)
   * is joined into one document by the feature that compiles folders (0093,
   * 0126: its FeatureSession.compileFolder), as `compile` asks: what that holds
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
 * session on the host that runs its chunks, as this client follows it. Running
 * a chunk from the document is the core's (its node views); a component offers
 * the rest: running everything, stopping, starting again, the packages.
 */
export interface CodeService {
  /** The open document's session, or null (none open, or its type runs no code). */
  session(): CodeSession | null;
  /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
  onSession(fn: () => void): () => void;
}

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

export interface PackageResult {
  ok: boolean;
  message: string;
  log?: string;
}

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
  destroy?(): void;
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
   *   the focus, done by the document's FeatureEditor (`commands[id]`).
   */
  about?: 'workspace' | 'document' | 'editor';
  run?(ctx: FeatureClientContext): void;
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
  mount(element: HTMLElement, ctx: FeatureClientContext): () => void;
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
   * what is wrong with it, in words.
   */
  save(theme: Theme, fonts?: ArrayBuffer[]): Promise<{ id: string } | { problem: string }>;
  /** Leave the editor: the page shown in the theme chosen, the chooser again. */
  done(): void;
}

/**
 * What a drag of a workspace file within the page carries (0161, 0178): `{ kind: FILE_DRAG, path }`, as Pragmatic
 * drag and drop's data, kept in the page. A navigation view's rows carry it; the main area's panes take it (a file
 * dropped on a pane opens there, or in a new pane beside it), as the sidebar's header does (to the top level).
 */
export const FILE_DRAG = 'kuraa-path';

export function defineClientFeature(feature: Omit<ClientFeature, 'apiVersion' | 'apiMinor'>): ClientFeature {
  return { apiVersion: FEATURE_API_VERSION, apiMinor: FEATURE_API_MINOR, ...feature };
}
