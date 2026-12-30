// What several of the page's points share (0417 §3): how the open document is connected, navigation's files and menu
// items, where something opened goes, the window's commands and Settings' places, the open document's header fields, a
// match to open, a live document's state for a feature, what a feature puts in a menu, and navigation's search field.
// Apart from index.ts since 0792 R7, which gives them.
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { Anchor, Json } from '@kuraa-writer/feature-kit';

/**
 * A moment a person may want to feel (0369, step 4: haptics): a menu opened (`menu`), something set down in its place
 * by a drag (`dropped`), something asked for done (`done`), something refused or failed (`refused`).
 */
export type Moment = 'menu' | 'dropped' | 'done' | 'refused';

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
   * some, navigation warns of it, and pressed, the warning is the navigation region's `syncTrouble()`.
   */
  trouble: string[];
  /**
   * How the workspace's syncing stands (0662), as navigation's light shows it: good (green), delayed or uneven (yellow,
   * with `trouble` to say why), failing (red, the same), or this computer offline (grey). None while the host does not
   * answer, or where the workspace has nothing to sync with: no light then.
   * @since shell.surfaces 2.4
   */
  sync?: 'good' | 'delayed' | 'failing' | 'offline';
  /**
   * The open workspace not all here yet: a copy still waiting for its history (0846), nothing in it to write in until
   * that has come. A heading and a line saying what it waits for (a device to be online, room on the disk); navigation
   * shows it plainly, where the workspace's name is, until it has come.
   * @since shell.surfaces 2.7
   */
  waiting?: {
    heading: string;
    line: string;
    /**
     * How far it has come (0927), where that is known: the part of it here, 0 to 1, and in words ("120 of 480 MB"),
     * drawn as a bar with its words under the heading. The line then says what it waits for, or that nothing has come
     * for a while.
     * @since shell.surfaces 2.8
     */
    bar?: { part: number; words: string };
  };
  /** Who has the open document open, by name, you marked as you. */
  peers: string[];
}

/**
 * An item of navigation's own in the menu of workspaces the core draws for it (0190: the sidebar's views other than
 * the files). Checked where it is what is shown.
 */
export interface WorkspaceMenuItem {
  label: string;
  run(): void;
  checked?: boolean;
  testid?: string;
}

/**
 * Where something opened goes (0192): in place of what the pane worked in shows (`here`, the way back kept, as a
 * browser's tab keeps it), in a tab of its own (`tab`), or in the pane beside (`beside`). Absent: `here`. Or over the
 * page, without leaving it (0490): in a peek at its right (`side-peek`) or in its middle (`center-peek`), closed by its
 * ×, Esc or a click outside it; or in a peek shown as the person last had one (`peek`, 0596: turned in its bar, kept in
 * the browser; at first at the side). A core from before 0490 opens those in place; one from before 0596, `peek`.
 * Or in a window of its own (`window`, 1016), where the shell can open one; else a tab. Which of these differ in the
 * window as it is now: `ctx.window.waysToOpen()`.
 */
export type OpenIn = 'here' | 'tab' | 'beside' | 'side-peek' | 'center-peek' | 'peek' | 'window';

/**
 * A way a document can be opened in the window as it is now (1016), as the core lists them: a component offers these, so
 * that one the core adds later is offered too.
 * @since kuraa.page.window 1.3
 */
export interface WayToOpen {
  in: OpenIn;
  /** What it is called as a place (*New tab*), and as something to do (*Open in a new tab*). */
  name: string;
  menu: string;
  /** The ways that open as this one does here (on a phone, a peek at the side or in the middle), not listed themselves. */
  also: readonly OpenIn[];
}

/** How something is opened by a click (0192): with ⌘ (Ctrl elsewhere), a tab of its own; with ⌥ (Alt), beside; else here. */
export function openIn(e: { metaKey: boolean; ctrlKey: boolean; altKey: boolean }): 'here' | 'tab' | 'beside' {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  if (e.altKey) return 'beside';
  return (mac ? e.metaKey : e.ctrlKey) ? 'tab' : 'here';
}

/**
 * Something that can be done now, by name (0192: the commands Go to file lists after `>`): the core's own (Back, a pane
 * beside, Source, Save version…) and every component's command and panel that may be used where the person is.
 * @since kuraa.page.window 1.0
 */
export interface PaletteCommand {
  id: string;
  label: string;
  /** Its keys, as key bindings write them, where it has some. */
  keys?: string;
  /** Whose it is, or what it is about: the shortcuts sheet's heading for it. */
  group?: string;
  /**
   * Listed but not to be done now (0909: the open workspace, in Go): the menu bar shows it greyed, without its keys;
   * Go to file leaves it out. `run` does nothing then.
   * @since kuraa.page.window 1.2
   */
  disabled?: boolean;
  run(): void;
}

/** A file as navigation sees it (the core's list: companions folded under their documents, app folders left out by views). */
export interface NavigationFile {
  path: string;
  /** Its type's id; null for a file the app does not open. */
  type: string | null;
  /** A document's title (null: it has none yet); absent for other files. */
  title?: string | null;
  /**
   * A file that is no document (a PDF, a picture): the title given it in Document settings, which it is shown by, as a
   * document is by its own. Absent where none was.
   * @since kuraa.page.files 1.10
   */
  called?: string;
  /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name): absent where it has none. */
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
  /**
   * A file kept beside a document (a companion's, 0082; one of its own files, 0109) whose document is not there: that
   * document's path (0800). Absent for every other file.
   * @since kuraa.page.files 1.3
   */
  besideGone?: string;
  /**
   * When it last changed on the host's disk, in ms, where the workspace lists its newest first (1108: a notes
   * workspace), as the order reads it (feature-kit's `byShownName`). Absent elsewhere.
   * @since kuraa.page.files 1.8
   */
  modified?: number;
}

/**
 * The kinds of component Settings › Components has a part for (0183): `blocks`, block renderers (0196, step 12). What
 * runs code is in its feature's row (0427 §6).
 */
export type ComponentKind = 'formats' | 'blocks' | 'features';

/**
 * A place in Settings to open it at (0183): one of its sections; in Components, a kind's tab, and one component of
 * it, whose own settings open (a sync's, a reference library's, a device's; a feature's for the workspace, else
 * yours), where it has any. A kind or a component the host does not have: Settings opens at the section.
 * @since kuraa.page.window 1.0
 */
export type SettingsPlace =
  | { section: 'you' | 'device' | 'document' | 'workspace' | 'host' }
  | { section: 'components'; kind?: ComponentKind; id?: string };

/**
 * The open document's header fields (0094), as panels and menus are given them: format-kit's `OpenDocumentHeader`, its
 * fields alone (its text is a header form's). Each field set as one edit, the rest of the header, its comments among
 * it, as it is. Not the kernel's `DocumentHeader` (format-kit gives it), which is a type's header, the one object every
 * reader of a header uses.
 */
export type OpenDocumentFields = Pick<OpenDocumentHeader, 'get' | 'set'>;
/**
 * The open document's header fields, under the name a type's header has (the kernel's `DocumentHeader`, format-kit's).
 * @deprecated Since 0792 R7: `OpenDocumentFields`. Kept until page-kit's next planned major (0434 §2).
 */
export type DocumentHeader = OpenDocumentFields;

/** A match to open a file at (0089). */
export interface MatchTarget {
  /** 1-based line of the file (or of the open document's text) the match was on. */
  line: number;
  /** Where the match starts in that line. */
  at: number;
  query: string;
  caseSensitive: boolean;
}

/** A service a feature's page part offers (0298, `PagePart.services`), by name: under its feature's id ('devices.pdf-links'). */
export type FeatureServiceName = `${string}.${string}`;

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
  /**
   * It makes something new (0571: a folder of a kind, a document from a template): in a folder's menu and the top
   * level's (＋'s), listed with the others that do, under a divider, before what brings files in or sends them out
   * (Import…, Export…). Elsewhere, and in shells before it, nothing.
   * @since shell.menus 2.1
   */
  makes?: boolean;
  /**
   * It adds files from the device to the folder, as they are among what it does (0571: Import…): the core's own Add
   * files… is left out of that folder's menu then, so that there is one way to choose them. Elsewhere, nothing.
   * @since shell.menus 2.1
   */
  addsFiles?: boolean;
  /**
   * It makes the folder one of a kind (0608: a document set, a templates folder, a Khaani project: `'make'`) or an
   * ordinary folder again (`'unmake'`). In a folder's menu these are a group of their own, under a divider after
   * Delete…, before the components' other items (Import…, Export…); a folder that is of a kind already is offered only
   * its way back, never another kind's `'make'`. Elsewhere, and in shells before it, nothing.
   * @since shell.menus 2.2
   */
  folderKind?: 'make' | 'unmake';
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
  /** The command's id: one of the feature's `shell.menus` commands, or one of its surfaces' (`opens.command`). */
  command: string;
  label?: string;
  testid?: string;
}

/** What a feature puts in a menu: an item of its own, or one of its commands. */
export type FeatureMenuEntry = FeatureMenuItem | FeatureCommandItem | FeatureMenuNote;

/** Navigation's search field, as the search sees it. */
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
   * and the cursor back in it. The field is navigation's: one may not give it.
   */
  set?(query: string, caret?: number): void;
  /** Where the cursor is in what is typed (its end, where the field has no cursor). As `set`. */
  caret?(): number;
  /**
   * Told by the search as it answers: whether anything was found for this query, typed as it is. Where nothing is, Return
   * in a field built in above the files makes a document called that (1108); a query that is not a title (a condition,
   * a pattern that could not be read) is said found. The field is navigation's: one may not give it.
   * @since shell.search 1.1
   */
  found?(query: string, any: boolean): void;
  /**
   * The open workspace's id, as navigation has it (`TabNavigation.workspaceId`): what the search keeps for this workspace
   * among its settings for you is kept by it (1117). The field is navigation's: one may not give it.
   * @since shell.search 1.2
   */
  workspaceId?(): string | undefined;
}
