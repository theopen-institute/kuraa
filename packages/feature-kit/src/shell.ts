// The shell's points beside its surfaces (0417 §1, step 4): its menus, its settings, its tabs and its providers. Each
// is a point of the shell's, at a version of its own (`shell.menus` 1.0, …), which a feature contributes to as to any
// point (`contribute(SHELL_MENUS, { … })`); the manifest of a feature contributing to one names it
// (`"requires": { "shell.menus": "1.0" }`), as one contributing a surface names `shell.surfaces`.
//
// A contribution is drawn or asked with what is its point's own (§3): a menu with the document it is the menu of, a
// tab with what it shows, a search with its field. It does not take its feature's context: a page part's closes over
// `definePage`'s; a feature 4 page half's is made from its own with `contributeOpened(point, (ctx) => …)`, once, until
// it is moved. Feature 4's members (`commands`, `settings`, `folderViews`, `search`, …) are read as contributions to
// these points until the last page half is moved.
import type { DocumentType } from '@kuraa/kernel';
import type { EditorReferences, HelpItem } from '@kuraa/editor-kit';
import type { EditorView } from 'prosemirror-view';
import { extensionPoint } from './extensions.js';
import type { Json } from './index.js';
import type { PopupMenu } from './platform.js';
import type { ComponentKind, DocumentHeader, FeatureClientContext, FeatureMenuEntry, NavigationContext, SearchField, ThemeEditorPanel } from './client.js';

// ── shell.menus: commands, help, the document's menu, a file's menu.

/**
 * Something a feature does, by name (0091): its label and keys said once, for its menus (an item `{ command: id }`),
 * the keys the shell binds (checked against the one keyboard map: keys something else has are refused, and Settings ›
 * Components says so), the shortcuts sheet, and the menu bar, under its contribution's `group`.
 * @since shell.menus 1.0
 */
export interface ShellCommand {
  /** Its id within the feature ('comment'): not `panel:…` nor `view:…`, which are the shell's. */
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

/** What the open document's ⋯ menu gives a feature's entries as it opens (0094): the document. @since shell.menus 1.0 */
export interface DocumentMenuContext {
  readonly path: string;
  readonly type: DocumentType;
  /** The Source view is shown, not the rich one. */
  readonly source: boolean;
  /** The open document's live view, while it is ready (0094: its words, counted as the menu opens). */
  view(): EditorView | null;
  /** The open document's header, as panels have it. */
  header(): DocumentHeader | null;
}

/**
 * What a feature puts in the shell's menus (0417 §1): its commands, its lines on the shortcuts sheet, and its entries
 * in the document's ⋯ menu and a file's. A feature may contribute several: their commands and lines are its, together;
 * its group is the first one said. @since shell.menus 1.0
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
  /** Entries for a file's right-click menu, or a folder's (its path ending in `/`). */
  fileMenu?(path: string): FeatureMenuEntry[];
}

/** The shell's menus (0417 §1), version 1: `contribute(SHELL_MENUS, { commands, … })`. @since shell.menus 1.0 */
export const SHELL_MENUS = extensionPoint<ShellMenus>('shell.menus', 1);

// ── shell.settings: a feature's panels in Settings.

/**
 * Where a settings panel is drawn (0417 §1): Settings › Components, the workspace's tier (its settings, while it is on
 * there), or yours; or Settings › This device (`device`, 0417 §10), under its feature's switch there, for a setting
 * this device keeps. @since shell.settings 1.0
 */
export type SettingsPanelPlace = 'workspace' | 'you' | 'device';

/** What a settings panel is given as it is drawn: which credential it is drawn below, where it is. @since shell.settings 1.0 */
export interface SettingsPanelFrame {
  /** The component whose credential it is drawn below (`beside`); null where drawn as its feature's own panel. */
  readonly beside: { kind: ComponentKind; component: string } | null;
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
  mount(element: HTMLElement, panel: SettingsPanelFrame): () => void;
}

/** The shell's settings (0417 §1), version 1: `contribute(SHELL_SETTINGS, { place, label, mount })`. @since shell.settings 1.0 */
export const SHELL_SETTINGS = extensionPoint<SettingsPanel>('shell.settings', 1);

// ── shell.tabs: what opens in a tab of the main area, by what it shows.

/**
 * Navigation's own, as a tab is given it beside its feature's context: the workspace's files as navigation has them,
 * opening, making, renaming, moving and showing them (what a navigation view is given, without the feature's).
 * @since shell.tabs 1.0
 */
export type TabNavigation = Omit<NavigationContext, Exclude<keyof FeatureClientContext, 'files' | 'order' | 'place' | 'showFolder' | 'newFile'>>;

/** What a folder's tab is given (0096): the folder it shows, or the files chosen, and the other views. @since shell.tabs 1.0 */
export interface FolderTabFrame {
  /** The folder shown ('' the top level); '' too where it shows a selection. */
  folder(): string;
  /** The files and folders it shows, where it shows those chosen in navigation (0150), in the file tree's order; else null. */
  selection(): string[] | null;
  /** The folder views there are, to switch between (`feature:view`, and what each is called). */
  folderViews(): { key: string; label: string }[];
  /** This view's own key (`feature:view`). */
  viewKey(): string;
  readonly navigation: TabNavigation;
}

/** What a page's tab is given (0179): what it shows, as `showPage` was given it. @since shell.tabs 1.0 */
export interface PageTabFrame {
  arg(): Json;
  readonly navigation: TabNavigation;
}

/**
 * A view of a folder in the main area (0096: a corkboard, an outline), offered on a folder's menu, shown in place of
 * the open document until a document is opened. @since shell.tabs 1.0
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
 * label. @since shell.tabs 1.0
 */
export interface PageTab {
  shows: 'page';
  id: string;
  /** What it is, for people: 'An item of your library'. */
  label: string;
  mount(element: HTMLElement, tab: PageTabFrame): () => void;
}

/** What opens in a tab (0417 §1, §2): a folder's view, or a page. @since shell.tabs 1.0 */
export type Tab = FolderTab | PageTab;

/** The shell's tabs (0417 §1), version 1: `contribute(SHELL_TABS, { shows: 'folder', … })`. @since shell.tabs 1.0 */
export const SHELL_TABS = extensionPoint<Tab>('shell.tabs', 1);

// ── shell.providers: the page's slots, one contribution at a time (0417 §7).

/**
 * The workspace's search (0156): navigation's field, and what it finds, drawn where navigation puts it.
 * @since shell.providers 1.0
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

/**
 * What a feature provides the page (0417 §7), each a slot that one contribution fills at a time: until Settings
 * chooses (step 5), the first feature in use that provides it, as before.
 *
 * - `popupMenus`: the page's menus drawn another way (0369: the System's), the chosen item said; null from `draw`:
 *   not this one, the next is asked (the page draws it where none does).
 * - `citing`: what an editor's @ searches and puts in the bibliography (0177).
 * - `search`: the workspace's search (0156).
 * - `openLink`: a link followed in a document, asked before the core opens it; true: taken (each in turn, until one is).
 * - `folderText`: which file in a folder is its text (0147), by its name among `names`; null: none (the next is asked).
 * - `themeEditor`: a theme made or changed (0212), in Settings › You › Theme.
 *
 * @since shell.providers 1.0
 */
export interface ShellProviders {
  popupMenus?: { draw(menu: PopupMenu): Promise<string | null> | null };
  citing?(): EditorReferences;
  search?: ShellSearch;
  openLink?(href: string, from: string | null): boolean;
  folderText?(folder: string, names: readonly string[]): string | null;
  themeEditor?: ThemeEditorPanel;
}

/** The page's slots, by name. @since shell.providers 1.0 */
export type ProviderSlot = keyof ShellProviders;

/** The shell's providers (0417 §1, §7), version 1: `contribute(SHELL_PROVIDERS, { search })`. @since shell.providers 1.0 */
export const SHELL_PROVIDERS = extensionPoint<ShellProviders>('shell.providers', 1);
