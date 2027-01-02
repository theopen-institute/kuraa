// The shell's points beside its surfaces (0417 §1, step 4): its menus, its settings, its tabs, its views (0424) and its
// providers (a point each since 0434 §5). Each is a point of the shell's, at a version of its own (`shell.menus` 2.0,
// …), which a feature contributes to as to any point (`contribute(SHELL_MENUS_2, { … })`); the manifest of a feature
// contributing to one names it
// (`"requires": { "shell.menus": "2.0" }`), as one contributing a surface names `shell.surfaces`.
//
// A contribution is drawn or asked with what is its point's own (§3): a menu with the document it is the menu of, a
// tab with what it shows, a search with its field. It does not take its feature's context: it closes over
// `definePage`'s.
import type { DocumentType, FileIcon } from '@kuraa-writer/kernel';
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { EditorView } from '@kuraa-writer/prosemirror-kit';
import { contributionPoint } from '@kuraa-writer/feature-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { PopupMenu } from '@kuraa-writer/platform-kit';
import type { ComponentKind, OpenDocumentFields, FeatureMenuEntry, FeatureState, MatchTarget, NavigationFile, OpenIn, SearchField, ThemeEditorPanel } from './index.js';
import type { FileMark } from './marks.js';
import type { PageYou } from './page.js';

// ── shell.menus: commands, help, the document's menu, a file's menu. 2.0 (0434 §5): the same members as 1's, but the ⋯
// menu's editor view (`DocumentMenuContext.view()`), ProseMirror's, is `kuraa.prosemirror`'s, so that a ProseMirror major
// majors that point alone. Its members are marked `@since shell.menus 2.n`; 1's token and type stay beside them
// (`SHELL_MENUS`, `ShellMenus1`), marked `@since shell.menus 1.0`, until a planned major of page-kit (0434 §2), and 1.0
// is served (src/translate/shell-menus-1.ts).

/**
 * One line of the Markdown and shortcuts sheet: one thing, with what to type for it and the keys for it side by side
 * (either, or both). The shell's own (plain data), not ProseMirror's: a format's editor module gives the same shape for
 * its typing (prosemirror-kit's `HelpItem`), which the sheet lists beside these.
 * @since shell.menus 2.0
 */
export interface HelpItem {
  /** The heading it is listed under: 'Text', 'Paragraphs', 'Editing'. Lines with the same heading are listed together. */
  group: string;
  /** What it is, in a word or two: 'Bold', 'Block quote'. */
  does: string;
  /** What to type for it, shown as written: '# ', '**bold**'. */
  type?: string;
  /** Whether the typed cue takes effect with Enter (``` then Enter), shown after it. */
  enter?: boolean;
  /** The keys for it, as key bindings write them ('Mod-b', 'Mod-Alt-1'); the client shows them for the system. */
  keys?: string[];
  /** A word more, shown quietly after what it is: 'or paste or drop one'. */
  note?: string;
}

/**
 * Something a feature does, by name (0091): its label and keys said once, for its menus (an item `{ command: id }`),
 * the keys the shell binds (checked against the one keyboard map: keys something else has are refused, and Settings ›
 * Components says so), the shortcuts sheet, and the menu bar, under its contribution's `group`.
 * @since shell.menus 2.0
 */
export interface ShellCommand {
  /** Its id within the feature ('comment'): not `view:…`, which is the shell's. */
  id: string;
  /** What it is called in menus: 'Comment'. */
  label: string;
  /** Its keys, as key bindings write them ('Mod-Alt-m'). */
  keys?: string;
  /**
   * Where it is done: anywhere on the page (`workspace`, the default); while a live document is open (`document`); in
   * the open document's editor (`editor`), by the feature's editor plugins' commands.
   */
  about?: 'workspace' | 'document' | 'editor';
  /** Done: given, for a `document` one, the open document. */
  run?(document?: { path: string }): void;
  /** What the shortcuts sheet says it does, where it has keys: its label, if not said; false: not listed. */
  help?: string | false;
  /** A word more on the sheet, shown quietly after it. */
  note?: string;
}

/** What the open document's ⋯ menu gives a feature's entries as it opens (0094): the document. @since shell.menus 2.0 */
export interface DocumentMenuContext {
  readonly path: string;
  readonly type: DocumentType;
  /** The Source view is shown, not the rich one. */
  readonly source: boolean;
  /**
   * The open document's live view, while it is ready (0094: its words, counted as the menu opens). ProseMirror's view,
   * so `kuraa.prosemirror`'s (0434 §5): an entry reading it names that point. As `opened()?.view()` gives it, where the
   * open document's surface is ProseMirror's.
   * @since kuraa.prosemirror 1.2
   */
  view(): EditorView | null;
  /** The open document's header, as panels have it. */
  header(): OpenDocumentFields | null;
  /** The open document as its surface gives it (`OpenDocument`, 0423 §3): its common reads, any editor's; null while it opens. */
  opened(): OpenDocument | null;
}

/**
 * What a feature puts in the shell's menus (0417 §1): its commands, its lines on the shortcuts sheet, and its entries
 * in the document's ⋯ menu and a file's. A feature may contribute several: their commands and lines are its, together;
 * its group is the first one said. @since shell.menus 2.0
 */
export interface ShellMenus {
  /**
   * The heading its commands (and its panels' keys) are listed under on the shortcuts sheet and in the menu bar, and
   * whose entries in the document's menu are one group: its label, if no contribution of its says.
   */
  group?: string;
  commands?: ShellCommand[];
  /**
   * Lines for the Markdown and shortcuts sheet that are not commands: what it adds to typing, and keys its own parts
   * handle (a tree's arrows). Its commands' keys are listed from them, not here.
   */
  help?: HelpItem[];
  /** Entries for the open document's ⋯ menu, in its group, made as the menu opens. */
  documentMenu?(document: DocumentMenuContext): FeatureMenuEntry[];
  /**
   * Entries for the ⋯ menu of a file shown as it is (a PDF, a picture, an office document), by its path: a surface's
   * command there is one that says `shown`.
   * @since shell.menus 2.5
   */
  shownMenu?(path: string): FeatureMenuEntry[];
  /**
   * Entries for a file's right-click menu, or a folder's (its path ending in `/`). `together`: on a row chosen with
   * others (0150), all of them, in the tree's order; an entry about one file alone is then not for them. An app before
   * shell.menus 2.3 does not say it.
   */
  fileMenu?(path: string, together?: readonly string[]): FeatureMenuEntry[];
  /**
   * Whether a folder (its path without a `/` at the end) is of this component's kind by the folder it is in (1149: one
   * inside a templates folder, whose documents are templates too). Its menu then offers to make it no other kind.
   * @since shell.menus 2.4
   */
  ofKind?(folder: string): boolean;
}

/** `shell.menus` 2.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`commandList()`, `editorCommands()`): the shell's menus (0417 §1): `contribute(SHELL_MENUS_2, { commands, … })`. @since shell.menus 2.0 */
export const SHELL_MENUS_2 = contributionPoint<ShellMenus>('shell.menus', 2);

/**
 * What a feature puts in the shell's menus in shell.menus 1: the same shape as 2's, the ⋯ menu's editor view
 * (`DocumentMenuContext.view()`) given whatever its manifest names, where 2 has it `kuraa.prosemirror`'s (0434 §5).
 * Served: a component naming `shell.menus` 1 is taken to name `kuraa.prosemirror` 1.2 too.
 * @since shell.menus 1.0
 */
export type ShellMenus1 = ShellMenus;

/**
 * `shell.menus` 1.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`commandList()`, `editorCommands()`): the shell's menus (0417 §1): `contribute(SHELL_MENUS, { commands, … })`. Served, through its translation
 * (0434 §4); new code contributes to `SHELL_MENUS_2`.
 * @since shell.menus 1.0
 */
export const SHELL_MENUS = contributionPoint<ShellMenus1>('shell.menus', 1);

// ── shell.settings: a feature's panels in Settings.

/**
 * Where a settings panel is drawn (0417 §1): Settings › Components, the workspace's tier (its settings, while it is on
 * there), or yours; or this device's (`device`, 0417 §10), for a setting this device keeps: all on its feature's page there (1007). @since shell.settings 1.0
 * Or, from 1.3 (said here in words, as a tag would ask 1.3 of every panel that names its place), `open-workspace` (1086): what is yours of the open workspace alone (its links to your sites, your backups of it), a
 * card of its own in Settings › Workspace, and on its feature's page; drawn only with a workspace open.
 */
export type SettingsPanelPlace = 'workspace' | 'you' | 'device' | 'open-workspace';

/** What a settings panel is given as it is drawn: which credential it is drawn below, where it is. @since shell.settings 1.0 */
export interface SettingsPanelFrame {
  /** The component whose credential it is drawn below (`beside`); null where drawn as its feature's own panel. */
  readonly beside: { kind: ComponentKind; component: string } | null;
  /**
   * A `you` panel that says `varies` (0669): its settings for you as the place it is drawn for has them (your default,
   * this device, a workspace), read and changed through this in place of `ctx.you`, what it changes kept there. Absent
   * where it is drawn for no place chosen (and from a Kuraa before 1.1): `ctx.you` then.
   * @since shell.settings 1.1
   */
  readonly you?: PageYou;
  /**
   * Whether that feature's key is in the same card as this panel (1009), as a provider's is in the card of what it
   * serves: the panel then need not lead to it, nor say it is missing. Absent from a Kuraa before 1.2.
   * @since shell.settings 1.2
   */
  readonly keyHere?: (feature: string) => boolean;
  /**
   * An `open-workspace` panel's card shown or left out (1086), as it has something for this workspace or not: shown
   * until told otherwise. Absent on its feature's page, where it is always drawn.
   * @since shell.settings 1.3
   */
  readonly show?: (on: boolean) => void;
}

/** A part of Settings a feature draws (0417 §1): one for each place. @since shell.settings 1.0 */
export interface SettingsPanel {
  place: SettingsPanelPlace;
  /** Its heading. */
  label: string;
  /** Drawn in the list of features, under the feature's own checkbox, while it is on, not in a subpanel of its own. */
  inline?: boolean;
  /**
   * Drawn too below the credential of a component of these kinds (0298: a reference library's key), in its subpanel,
   * told which (`beside`). A `you` panel only.
   */
  beside?: ComponentKind[];
  /**
   * A `you` panel's settings may be set otherwise than your default (0669): in a workspace, on this device, or both.
   * Its page then offers where (*For*), drawing it for the place chosen with `frame.you`. None: your default alone.
   * @since shell.settings 1.1
   */
  varies?: ('workspace' | 'device')[];
  /**
   * Draws it in `element`. While it waits for an answer before it can say what it holds, it says so with `data-waiting` on
   * what it has drawn so far (or on `element`), and what comes after it in Settings is not shown until it has its place.
   */
  mount(element: HTMLElement, panel: SettingsPanelFrame): () => void;
}

/** `shell.settings` 1.x, a contribution point: the shell's settings (0417 §1): `contribute(SHELL_SETTINGS, { place, label, mount })`. @since shell.settings 1.0 */
export const SHELL_SETTINGS = contributionPoint<SettingsPanel>('shell.settings', 1);

// ── shell.tabs: what opens in a tab of the main area beside documents, by what it shows (a folder's view, a page:
// 0423 §2). 2.0 (0434 §5): without a document's surface, now `shell.document-surface`'s (below); 1.0 served (SERVED),
// its document tabs read as surfaces (src/translate/shell-tabs-1.ts). Its members are marked `@since shell.tabs 2.n`;
// 1's declarations stay beside them (`SHELL_TABS`, `Tab`, `DocumentTab`), marked `@since shell.tabs 1.0`, until a
// planned major of page-kit (0434 §2).

/**
 * Navigation's own, as a tab is given it: the workspace's files as navigation has them, opening, making, renaming,
 * moving and showing them. A navigation view is given it too (`shell.views`), so it is no one point's to tag.
 */
export interface TabNavigation {
  /** The open workspace's name. */
  workspaceName(): string;
  /**
   * The open workspace's id ('' on a host of one folder alone; none while none is open): steady while its name settles
   * or is changed, and the same on every device of its people, so what a view keeps for a workspace in its settings for
   * you is kept by this (0379).
   */
  workspaceId(): string | undefined;
  files(): NavigationFile[];
  /**
   * The open workspace's files asked for and not come yet (0911): as it opens, for a while on a slow line. `files()` has
   * none meanwhile, and a view says they are coming rather than drawing nothing; `onChange` tells when they have come.
   * Since shell.views 1.3 and shell.tabs 2.2: a core before them gives none.
   */
  filesComing?(): boolean;
  /** Folders with permissions of their own (0069), by path ending in `/`: who reads, who may change, in words. */
  folders(): { path: string; readers?: string; writers?: string }[];
  /** The open file. */
  selected(): string | null;
  /**
   * Be told when the files, the folders or the open file change. Returns how to stop. Where one file alone changed as
   * its document is edited (its title, its icon or its conflicts as they are typed, in a pane of this window), it is
   * given, as it is now (`files()` has it so too): a view may draw that one again, and ask nothing of the host for it,
   * as nothing else changed with it; any other change is told without one (0835). Since shell.views 1.2 and shell.tabs
   * 2.1: a core before them tells every change without one.
   */
  onChange(fn: (file?: NavigationFile) => void): () => void;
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
   * first (`Notes/2026/a.md`), one for each file, '' (or none) for a file dropped on its own. `emptyFolders`, a
   * dropped folder's folders with nothing in them (`Notes`, `Notes/drafts`: `droppedTree`'s), made as folders. Their
   * paths once added (none: cancelled, or none could be).
   */
  addFiles(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
  /**
   * Copy files and folders of the workspace (1111; a folder's path ending in `/`) into a folder ('' the top level): each
   * a file of its own, a name taken there numbered. Their paths there (none: they could not be, the core having said
   * why). Since shell.views 1.4 and shell.tabs 2.3: absent from a core before them.
   */
  copyInto?(paths: string[], folder: string): Promise<string[]>;
  /** Rename a file (its title and name, for a document) or a folder (`path` ending in `/`). */
  rename(path: string): void;
  /**
   * Name a file as typed in its row (0310: a double-click): a document's title, its filename following it where it
   * followed it before; any other file's name, its folder kept. Its path then (the same if only its title changed, or
   * nothing did); null where it cannot be (no title, a name taken), the core having said why.
   */
  renameInPlace(path: string, name: string): Promise<string | null>;
  /** Delete a file, once the person says so. */
  remove(path: string): void;
  /**
   * Move a file or folder into a folder ('' for the top). `together`: several at once, `path` one of them, as one change
   * to undo; those there already stay. Since shell.views 1.6 and shell.tabs 2.6 (1118): a core before them moves `path` alone.
   */
  move(path: string, folder: string, together?: readonly string[]): void;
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
   * (what went wrong is said). `together`: several at once, as `move`'s, all their names in `names`.
   */
  place(path: string, folder: string, names: string[], together?: readonly string[]): Promise<boolean>;
  /** A folder's order forgotten: shown by name again. */
  sortByName(folder: string): void;
  /** Features' marks on a file or a folder (`path` ending in `/`), as they are now (0093). */
  marks(path: string): FileMark[];
  /**
   * The core's menu for a file, a folder (`path` ending in `/`) or the top level (''), at a point. What it does to
   * several, it does to those `together` names, `path` among them (a view whose own cards or rows are chosen, 1117), or
   * to `path` alone where it names fewer than two; where it is not given, to those chosen in navigation with `path`
   * (`shownFiles`). `together` since shell.views 1.5 and shell.tabs 2.5: a core before them passes it over.
   */
  fileMenu(path: string, at: { x: number; y: number }, together?: readonly string[]): void;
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
   * (`FolderTab.selection`; `view` as `feature:view`, else the one last shown
   * for a selection, else the first). Whether it was: false where none does,
   * or where the view asked for is not there (no other shown in its place).
   */
  showFiles(paths: string[], view?: string, o?: { in?: OpenIn }): boolean;
  /** The files and folders shown together in the main area, if they are (0150), for navigation to mark them. */
  shownFiles(): string[] | null;
  /** The folder shown in the main area, if one is (0096), for navigation to mark it. */
  shownFolder(): string | null;
  /** A file's icon, as its type defines it (0023). */
  icon(file: NavigationFile): FileIcon | undefined;
}

/** What a folder's tab is given (0096): the folder it shows, or the files chosen, and the other views. @since shell.tabs 2.0 */
export interface FolderTabFrame {
  /** The folder shown ('' the top level); '' too where it shows a selection. */
  folder(): string;
  /** The files and folders it shows, where it shows those chosen in navigation (0150), in the file tree's order; else null. */
  selection(): string[] | null;
  /** The folder views there are, to switch between (`feature:view`, and what each is called). */
  folderViews(): { key: string; label: string }[];
  /** This view's own key (`feature:view`). */
  viewKey(): string;
  /**
   * Said by a view that has editors in it (documents as one text): an editor's command (find's ⌘F) done in the one
   * worked in last, or its first, for when the focus is in none; whether it could be. @since shell.tabs 2.4
   */
  editorCommands(run: (feature: string, id: string) => boolean): void;
  /**
   * Said by a view that has editors in it: the document worked in, as its editor gives it (`editor.embed`'s
   * `EmbeddedEditor.document`); null for none. What is about the open document (its ⋯ menu, the word count, the panels)
   * is about that one while the view is shown. Absent in a core from before it. @since shell.tabs 2.7
   */
  worksIn?(document: OpenDocument | null): void;
  readonly navigation: TabNavigation;
}

/** What a page's tab is given (0179): what it shows, as `showPage` was given it. @since shell.tabs 2.0 */
export interface PageTabFrame {
  arg(): Json;
  readonly navigation: TabNavigation;
}

/**
 * A view of a folder in the main area (0096: a corkboard, an outline), offered on a folder's menu, shown in place of
 * the open document until a document is opened. @since shell.tabs 2.0
 */
export interface FolderTab {
  shows: 'folder';
  id: string;
  /** What it is called on a folder's menu ('Corkboard'). */
  label: string;
  mount(element: HTMLElement, tab: FolderTabFrame): () => void;
  /** Whether it is offered for a folder ('' the top level): absent, for every folder. */
  offers?(folder: string): boolean;
  /** Whether it is offered for several files and folders chosen in navigation too (0150). */
  selection?: boolean;
  /** Whether a folder clicked in navigation is shown in it before the view last shown (0142). */
  first?(folder: string): boolean;
  /** Whether it is the only view offered for a folder (0164): the others are not, where one says so. */
  only?(folder: string): boolean;
}

/**
 * A page of a feature's own in the main area, in a document's place (0179: an item of a reference library, whole),
 * asked for by `showPage(id, arg)`, drawn anew for another `arg`, named by `arg.title` where it has one, else by its
 * label. @since shell.tabs 2.0
 */
export interface PageTab {
  shows: 'page';
  id: string;
  /** What it is, for people: 'An item of your library'. */
  label: string;
  mount(element: HTMLElement, tab: PageTabFrame): () => void;
}

/** What opens in a tab beside documents (0417 §1, §2; 0423 §2): a folder's view, or a page. @since shell.tabs 2.0 */
export type Tab2 = FolderTab | PageTab;

/** `shell.tabs` 2.x, a contribution point and provider contract, passed on by the folder tab's frame and `kuraa.page.window`: the shell's tabs (0417 §1): `contribute(SHELL_TABS_2, { shows: 'folder', … })`. @since shell.tabs 2.0 */
export const SHELL_TABS_2 = contributionPoint<Tab2>('shell.tabs', 2);

/**
 * shell.tabs 1's document tab: a document's surface, contributed to `shell.tabs` with `shows: 'document'`; since 2, a
 * contribution to `shell.document-surface` (`DocumentSurface`). Served: a component naming `shell.tabs` 1 has its
 * document tabs read as surfaces (0434 §5).
 * @since shell.tabs 1.0
 */
export interface DocumentTab extends DocumentSurface {
  shows: 'document';
}

/** What opens in a tab in shell.tabs 1: a folder's view, a page, or a document's surface. @since shell.tabs 1.0 */
export type Tab = FolderTab | PageTab | DocumentTab;

/**
 * `shell.tabs` 1.x, a contribution point and provider contract, passed on by the folder tab's frame and `kuraa.page.window`: the shell's tabs (0417 §1): `contribute(SHELL_TABS, { shows: 'folder', … })`. Served, through its
 * translation (0434 §4); new code contributes to `SHELL_TABS_2` and `SHELL_DOCUMENT_SURFACE`.
 * @since shell.tabs 1.0
 */
export const SHELL_TABS = contributionPoint<Tab>('shell.tabs', 1);

// ── shell.document-surface: what draws a document in its tab (0423 §2, §3), split out of `shell.tabs` (0434 §5): the
// surface a component gives (`DocumentSurface`), the frame the shell gives it (`DocumentTabFrame`), the open document it
// gives the shell back (`OpenDocument`, which other surfaces read), and a past version drawn in its place. Its members
// are marked `@since shell.document-surface 1.n`, its .0 ones too, so that `check` sees their use.

/**
 * What the shell asks an open document to show (0423 §3): a search match (0089), a range of its text (offsets in its
 * source text, as a component's `openFile` gives them, 0082), its first conflict (0192: its count clicked), or the
 * start of its text, below its title (0303: a new document, the cursor put there). Asked before the document is open,
 * it is held by the shell and given once its surface says it is (`DocumentTabFrame.opened`).
 * @since shell.document-surface 1.0
 */
export type Reveal =
  | { kind: 'match'; match: MatchTarget }
  | { kind: 'range'; from: number; to: number }
  | { kind: 'conflict' }
  | { kind: 'start' };

/**
 * A document open in a tab, as its surface gives it back to the shell (0423 §3): the one object behind what other
 * surfaces read of it (`SurfaceDocument`, the ⋯ menu's `DocumentMenuContext`), Document settings, versions restored and
 * the core's commands on it. Its common reads are any editor's, whatever its engine (the owner's caveat on 0423's third
 * question): its path, type, header, text, selection in its source text, what to reveal. ProseMirror's view is one
 * member beside them, `view()`, null in a surface that is not ProseMirror's: a reader that needs it says so by asking
 * for it, and does without where there is none.
 * @since shell.document-surface 1.0
 */
export interface OpenDocument {
  readonly path: string;
  readonly type: DocumentType;
  /** The selection, in its source text's positions (as its source map gives them); null while it is not ready. */
  selection(): { from: number; to: number } | null;
  /**
   * ProseMirror's view, while it is ready; null while it opens (again), and in another engine's surface. ProseMirror's
   * shape (0434 §6), so `kuraa.prosemirror`'s: a surface giving it, or a reader asking it, names that point.
   * @since kuraa.prosemirror 1.2
   */
  view(): EditorView | null;
  /** The Source view is shown, not the rich one. */
  source(): boolean;
  /**
   * Its header (front matter), where its format has one and it is ready: changing it is an edit as any other. Its
   * block's text too (format-kit's `OpenDocumentHeader`), as a format's header form reads and writes it (Document
   * settings, 0423 step 4).
   */
  header(): OpenDocumentHeader | null;
  /** A component's state in its room (0082), as the room keeps it for the person; null where it keeps none. */
  state(feature: string): FeatureState | null;
  /** Be told when it changes: edited, the selection moved, a component's state changed, opened again. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Show a match, a range of its text, its first conflict or the start of its text: once it is ready, if it is not yet. */
  reveal(at: Reveal): void;
  /** Do a command its format offers by name ('nextConflict', 'insertTable'): false where it has none, or it did not apply. */
  command(name: string): boolean;
  /** Do a component's `editor` command in it (0091), pressed outside it: false where none did. */
  run(feature: string, id: string): boolean;
  /** Its text now, as its file would be written; null while it is not ready. */
  text(): string | null;
  /** Make it read as `text`, as the person's edit, undoable (a version restored): false where it is not ready. */
  replaceText(text: string): boolean;
  /**
   * Put `text` in place of its source text from `from` to `to` (the positions `selection()` and `text()` count in,
   * UTF-16), as the person's edit, undoable; false where it is not ready. Read and replaced in one step (0907), so an edit
   * someone else made meanwhile is kept, where `text()`, an await and `replaceText()` would undo it. Throws a RangeError
   * for positions not within its text. Optional, as surfaces made before it give none: `replaceInDocument` asks it, or
   * does the same with `text()` and `replaceText()` where a surface has no `replaceRange`.
   * @since shell.document-surface 1.1
   */
  replaceRange?(from: number, to: number, text: string): boolean;
  /** The focus given to it, where the person was in it. */
  focus(): void;
  /** Where the person is in it, JSON its surface's own, for its tab to keep (`DocumentTabFrame.keep`); null while not ready. */
  place(): Json | null;
}

/**
 * What a document's tab gives the surface showing the document in it (0423 §3), in place of an editor's props and
 * events: what it shows, where the person was, the pane's state about it (worked in, its Source view, the formatting
 * bar), and what the surface tells the shell back (the document open, its title and conflicts ahead of the host). Who
 * may change the document is its room's (`Room.mayChange`). The shell keeps the rest around it: the crumbs, the ⋯
 * button and menu, the access, link and conflicts bars, the layer over it, the pane's foot.
 * @since shell.document-surface 1.0
 */
export interface DocumentTabFrame {
  readonly path: string;
  readonly type: DocumentType;
  /** The tab it is shown in (0178), by its id; null where it is in none. */
  readonly tab: string | null;
  /** A new document with no file yet (0097): its room opens empty, its file made when there is first something in it. */
  draft(): boolean;
  /** Where the person was in it when it was last shown in this tab (0178, 0192), as the surface kept it; null for none. */
  place(): Json | null;
  /** Keep where the person is in it (JSON, the surface's own), as it is scrolled and as it goes: `place` gives it back. */
  keep(place: Json): void;
  /** Its pane is the one worked in (0178), where there are several. */
  active(): boolean;
  /** The Source view is shown in its pane (the ⋯ and View menus'), not the rich one. */
  source(): boolean;
  /** The formatting bar over the text is shown, as the person has it (0396). */
  formatBar(): boolean;
  /** Be told when `active`, `source` or `formatBar` change. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /**
   * Resolves once the host has said which components are in use: a surface opens the document once with theirs (0341),
   * waiting for this a few seconds at most, not without them and again as they come.
   */
  readonly known: Promise<void>;
  /** The open document, once it is ready (requests held for it given then); null as it goes. */
  opened(document: OpenDocument | null): void;
  /** What the file list and the tab show of it ahead of the host: its title (null: none), its icon (0413), its conflicts. */
  said(what: { title?: string | null; icon?: string | null; conflicts?: number }): void;
  /** The band over the text, where the formatting bar goes on a computer (0396); null where there is none now. */
  top(): HTMLElement | null;
  /** The pane's foot, above a phone's keyboard (0314, 0342); null where there is none now. */
  foot(): HTMLElement | null;
}

/**
 * A surface opening documents in a tab (0423 §2): the editor, or another kind of document surface. The shell draws a
 * document's tab by the first that opens its type (Kuraa's own editor first), keeps the frame around it, and is given
 * the open document back (`DocumentTabFrame.opened`): `contribute(SHELL_DOCUMENT_SURFACE, { id, label, mount })`.
 * @since shell.document-surface 1.0
 */
export interface DocumentSurface {
  id: string;
  /** What it is called, for people: 'Editor'. */
  label: string;
  /** Whether it opens documents of this type: absent, every type. */
  opens?(type: DocumentType): boolean;
  mount(element: HTMLElement, tab: DocumentTabFrame): () => void;
  /**
   * A past version of a document, or the copy of an outside edit the host kept beside it (0037), drawn in the tab in its
   * place (0423 §5: read-only views are the editor's), given what the shell fetched: read, compared with now, restored
   * by the shell. Absent: the shell says no surface in use shows past versions.
   */
  version?(element: HTMLElement, version: DocumentVersionFrame): () => void;
}

/** A version from a document's history, as the shell gives a surface to draw it (`DocumentSurface.version`). @since shell.document-surface 1.0 */
export interface DocumentVersionCommit {
  hash: string;
  author: string;
  date: string;
  subject: string;
  coAuthors: { name: string }[];
  /** The file's path in it; another than the document's before a rename. */
  path: string;
  /** Changes not kept (0072: made by someone who may not change the file), and the rest. */
  kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
}

/**
 * What the shell gives a document's surface to draw a past version with (`DocumentSurface.version`): the version, fetched,
 * and what is done with it, the shell's (going back, restoring it as an edit to the live document).
 * @since shell.document-surface 1.0
 */
export interface DocumentVersionFrame {
  /** The document's path now. */
  path: string;
  type: DocumentType;
  /** The version from its history; null for an outside edit's copy. */
  commit: DocumentVersionCommit | null;
  /** The path of the outside edit's copy shown, where that is what this is. */
  outside: string | null;
  /** Shown compared with now at once (Compare on an outside edit's note). */
  compare: boolean;
  /** The document's text in that version. */
  text: string;
  /** Whether it is the active pane's (what features show on it is drawn only there). */
  active(): boolean;
  /** The document's text as it is now, in its pane; null where it is not open. */
  now(): string | null;
  /** Whether this person may make the document read as this version (0066). */
  mayRestore(): boolean;
  /** A file kept beside the document then, by its suffix, for what features show on it (`companions`). */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /** Back to the document as it is now. */
  back(): void;
  /** The document made to read as this version (asked first), as an edit to the live document. */
  restore(): void;
}

/**
 * `shell.document-surface` 1.x, a contribution point and provider contract, passed on by the surface's frame and the document's menu (`opened()`): a document's surface (0434 §5: split out of `shell.tabs`): `contribute(SHELL_DOCUMENT_SURFACE, { id, label,
 * mount })`. The page reads it only where its component's manifest names the point.
 * @since shell.document-surface 1.0
 */
export const SHELL_DOCUMENT_SURFACE = contributionPoint<DocumentSurface>('shell.document-surface', 1);

/**
 * `text` with what is from `from` to `to` replaced by `put` (0907): a RangeError where they are not whole positions
 * within it, `from` before or at `to`. The one check of `OpenDocument.replaceRange`'s positions.
 * @since shell.document-surface 1.1
 */
export function splicedText(text: string, from: number, to: number, put: string): string {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to > text.length) {
    throw new RangeError(`${from}–${to} is not a range of the document's text (0–${text.length})`);
  }
  return text.slice(0, from) + put + text.slice(to);
}

/**
 * Put `text` in place of an open document's source text from `from` to `to` (0907): its surface's `replaceRange`, or,
 * where a surface gives none, its text read, changed and given back to it in the same step, which keeps an edit made
 * meanwhile as `replaceRange` does. False where it is not ready; a RangeError for positions not within its text.
 * @since shell.document-surface 1.1
 */
export function replaceInDocument(doc: OpenDocument, from: number, to: number, text: string): boolean {
  if (doc.replaceRange) return doc.replaceRange(from, to, text);
  const now = doc.text();
  if (now === null) return false;
  return doc.replaceText(splicedText(now, from, to, text));
}

// ── shell.views: the ways of seeing the workspace's files, in whichever surface is in the navigation region (0424).

/**
 * What navigation gives a view, beside its own component's context: the workspace's files as navigation shows them,
 * the open file, what is done to files there, and the folder views to show them in, as a tab has them (`shell.tabs`).
 * It says five things the page's context says too its own way: `files` (with a new document's row before it has a
 * file), `place` and `newFile` (shown at once, the new document opened with the cursor in it), `order` and
 * `showFolder`.
 * @since shell.views 1.0
 */
export type ViewNavigation = TabNavigation;

/**
 * A way of seeing the workspace's files (0087, 0424): the file tree, the Library, Devices. It shows them; what is done to
 * them is the core's. The shell gathers the views, keeps their keys, and gives them, ready to draw, to whichever surface
 * is in the navigation region (`SurfaceFrame.navigation.views()`): the sidebar, or another. @since shell.views 1.0
 */
export interface NavigationView {
  /** Its id among its component's views. */
  id: string;
  label: string;
  /** Its icon, drawn as a file's is (thin strokes on a 16 by 16 grid), where navigation offers views as icons. */
  icon?: FileIcon;
  /**
   * Keys that show it, as key bindings write them ('Mod-Shift-e'): a command of its own (`view:<id>`), bound while its
   * component is in use, refused where something else has them, and listed on the shortcuts sheet.
   */
  keys?: string;
  /** What the shortcuts sheet says its keys do: "Show <label>", if not said. */
  help?: string;
  /** Drawn into `element` where navigation gives it room; returns how to take it down. */
  mount(element: HTMLElement, navigation: ViewNavigation): () => void;
  /** What it adds to the ＋ menu, after the core's New file and New folder (a manuscript's New chapter). */
  newItems?(navigation: ViewNavigation): FeatureMenuEntry[];
  /**
   * Whose it is (0429): `'workspace'`, a way of seeing the open workspace's files (the file tree, a manuscript's
   * chapters); `'person'`, a place of the person's that is the same whichever workspace is open (the Library, Devices),
   * offered by navigation beside the workspaces, what is done there going into the open one. Absent: `'workspace'`.
   * @since shell.views 1.1
   */
  scope?: 'workspace' | 'person';
}

/** `shell.views` 1.x, a contribution point and provider contract, passed on by the navigation frame (`NavigationRegion.views()`): the shell's views (0424): `contribute(SHELL_VIEWS, { id, label, mount })`. @since shell.views 1.0 */
export const SHELL_VIEWS = contributionPoint<NavigationView>('shell.views', 1);

// ── The page's providers (0417 §7): a point each (0434 §5), each a slot that one contribution fills at a time: the one
// chosen in Settings (Settings › Components: `shell.popup-menus` in its Device tab, kept on the device; the rest in its
// Workspace tab, kept in the workspace for everyone in it), or, none chosen or the chosen not in use, the first feature in
// use that provides it (Kuraa's own first). A slot only one feature fills offers no choice. The theme editor is no slot:
// each in use is offered. A feature giving one names its point (`"requires": { "shell.citing": "1.0" }`); what it gives
// to a point its manifest does not name is not used.

/**
 * The page's menus drawn another way (0369: the System's), the chosen item said; null from `draw`: not this one (the
 * page draws it).
 * @since shell.popup-menus 1.0
 */
export interface PopupMenusProvider {
  draw(menu: PopupMenu): Promise<string | null> | null;
}

/** `shell.popup-menus` 1.x, a contribution point: the page's pop-up menus (0369): `contribute(SHELL_POPUP_MENUS, { draw })`. @since shell.popup-menus 1.0 */
export const SHELL_POPUP_MENUS = contributionPoint<PopupMenusProvider>('shell.popup-menus', 1);

/**
 * What an editor's @ searches and puts in the bibliography (0177): `citing()` gives the Library's contract's
 * `EditorReferences` (0428 §1: citing's types are its provider's), which the editor hands to a format's editor module
 * that cites as the service it names (the Library's `CITING_SERVICE`).
 * @since shell.citing 1.0
 */
export interface CitingProvider {
  citing(): object;
}

/** `shell.citing` 1.x, a contribution point and provider contract, passed on by `kuraa.page` (`provider('citing')`): the editors' citing (0177): `contribute(SHELL_CITING, { citing })`. @since shell.citing 1.0 */
export const SHELL_CITING = contributionPoint<CitingProvider>('shell.citing', 1);

/**
 * The workspace's search (0156): navigation's field, and what it finds, drawn where navigation puts it.
 * @since shell.search 1.0
 */
export interface ShellSearch {
  /** What the field says while empty ("Search"). */
  placeholder: string;
  /** How it finds things, for the field's tooltip. */
  hint?: string;
  /** Keys that put the cursor in the field; bound as a command's are. */
  keys?: string;
  /** What the shortcuts sheet says its keys do: the placeholder, if not said. */
  help?: string;
  /** Drawn while nothing is typed too (0217), not only once something is. */
  empty?: boolean;
  /** Draw what is found for the field's query into `element`, as it changes; returns how to take it down. */
  mount(element: HTMLElement, field: SearchField): () => void;
}

/** `shell.search` 1.x, a contribution point and provider contract, passed on by the navigation frame (`NavigationRegion.search()`): the workspace's search (0156): `contribute(SHELL_SEARCH, { placeholder, mount })`. @since shell.search 1.0 */
export const SHELL_SEARCH = contributionPoint<ShellSearch>('shell.search', 1);

/**
 * A link followed in a document, asked before the core opens it: true from `openLink`, taken.
 * @since shell.open-link 1.0
 */
export interface LinkOpener {
  openLink(href: string, from: string | null): boolean;
}

/** `shell.open-link` 1.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`openLink()`): links followed in documents: `contribute(SHELL_OPEN_LINK, { openLink })`. @since shell.open-link 1.0 */
export const SHELL_OPEN_LINK = contributionPoint<LinkOpener>('shell.open-link', 1);

/**
 * Which file in a folder is its text (0147), by its name among `names`; null: none. The same choice as the host's
 * `kuraa.folder-text`, one slot for both halves.
 * @since shell.folder-text 1.0
 */
export interface FolderTextProvider {
  folderText(folder: string, names: readonly string[]): string | null;
}

/** `shell.folder-text` 1.x, a contribution point and provider contract, passed on by `kuraa.page.files` (`folderText()`): a folder's text on the page (0147): `contribute(SHELL_FOLDER_TEXT, { folderText })`. @since shell.folder-text 1.0 */
export const SHELL_FOLDER_TEXT = contributionPoint<FolderTextProvider>('shell.folder-text', 1);

/**
 * The kind of file New document (＋) makes in a folder ('' the top level), by its extension (`.Rmd`); null: the usual one,
 * as is one no format here offers. Asked as the document is made, so it answers at once. The same choice as the host's
 * `kuraa.draft-text`, which begins its text: one slot for both halves.
 * @since shell.new-document 1.0
 */
export interface NewDocumentProvider {
  extension(folder: string): string | null;
}

/** `shell.new-document` 1.x, a contribution point: the kind of a folder's new documents (1143; the slot, `draftText`): `contribute(SHELL_NEW_DOCUMENT, { extension })`. @since shell.new-document 1.0 */
export const SHELL_NEW_DOCUMENT = contributionPoint<NewDocumentProvider>('shell.new-document', 1);

/**
 * `shell.theme-editor` 1.x, a contribution point: a theme made or changed (0212), in a window opened from Settings › You › Theme: not a slot, as a person's, with no workspace open as with
 * one; each in use is offered there, by its name. Version 1: `contribute(SHELL_THEME_EDITOR, { label, mount })`.
 * @since shell.theme-editor 1.0
 */
export const SHELL_THEME_EDITOR = contributionPoint<ThemeEditorPanel>('shell.theme-editor', 1);

// ── shell.providers 1: the slots above in one contribution, as they were before each became a point of its own (0434
// §5). Retired: no longer offered, served for a component built against it, its contribution read as one to each point
// it gives to (src/translate/shell-providers-1.ts). Kept for those components' types until a planned major of page-kit
// (0434 §2), not for new code; `ctx.provider(slot)` (kuraa.page's) still says what a slot gives by them, retyped at
// that major (a new type now would no longer fit an old component's view of the page's context).

/**
 * What a feature provided the page (0417 §7) before each slot became a point of its own (0434 §5): `popupMenus`
 * (`shell.popup-menus`), `citing` (`shell.citing`), `search` (`shell.search`), `openLink` (`shell.open-link`),
 * `folderText` (`shell.folder-text`), `themeEditor` (`shell.theme-editor`).
 *
 * @since shell.providers 1.0
 */
export interface ShellProviders {
  popupMenus?: PopupMenusProvider;
  citing?(): object;
  search?: ShellSearch;
  openLink?(href: string, from: string | null): boolean;
  folderText?(folder: string, names: readonly string[]): string | null;
  themeEditor?: ThemeEditorPanel;
}

/** The page's slots, by name. @since shell.providers 1.0 */
export type ProviderSlot = keyof ShellProviders;

/**
 * `shell.providers` 1.x, a contribution point: the shell's providers (0417 §1, §7), retired (0434 §5): name each provider's point instead
 * (`contribute(SHELL_SEARCH, { … })`). @since shell.providers 1.0
 */
export const SHELL_PROVIDERS = contributionPoint<ShellProviders>('shell.providers', 1);
