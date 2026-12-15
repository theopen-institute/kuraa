// What a feature's page part reaches beyond its context (0417 §3, `kuraa.page` 6.0): the types its contributions are
// drawn and asked with (the shell's points, surfaces, the editor's points in @kuraa-writer/editor/contract), the core's
// services to pages (`kuraa.documents`, `kuraa.renders`, …), the window's primitives (`kuraa.page.window`), and the
// helpers a page part may use (what was dropped from the computer, a file dragged within the page: `kuraa.page.files`). Framework free, as editor modules are
// (0016). A page part is `definePage`'s (page.ts); this entry gives it all, with what both halves share
// (@kuraa-writer/feature-kit and its /storage, re-exported). Its own kit since 0434.
import type { PackageInfo, PackageResult, RenderFormat, SentComment } from '@kuraa-writer/kernel';
import type { Theme } from '@kuraa-writer/theme-kit';
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { Anchor, Json } from '@kuraa-writer/feature-kit';
import type { Room } from './rooms.js';
export * from '@kuraa-writer/feature-kit';
export * from '@kuraa-writer/feature-kit/storage';
export * from './sync.js';
/** The points this kit describes, each at its version (0403, 0434): `kuraa.page`, `kuraa.page.files`, `kuraa.page.window`, `kuraa.drag`, the shell's, the page's services. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';
/**
 * A moment a person may want to feel (0369, step 4: haptics): a menu opened (`menu`), something set down in its place
 * by a drag (`dropped`), something asked for done (`done`), something refused or failed (`refused`).
 */
export type Moment = 'menu' | 'dropped' | 'done' | 'refused';

export type { DeviceFacts, DeviceService, FileBytes, FolderPurpose, HapticNotice, HapticsService, HapticWeight, MenuBarItem, MenuBarMenu, MenuBarService, OpenService, PickedFile, PickService, Platform, PopupMenu, PopupMenuItem, PopupMenuService, PlatformFile, PlatformServiceName, PlatformServiceRef, PlatformServices, SaveService, Shared, ShareService, SpellingService, SpeechService } from '@kuraa-writer/platform-kit';
/** What a file shown as it is names places in it by (0202), for a `shown.places` contribution. */
export type { FilePlaces, FileSelection, ImageToAdd, PageLayer, PassageMark } from '@kuraa-writer/format-kit';
export type { DialogOptions, FeatureWindow, PopoverOptions, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient } from './window.js';
export { definePage, isPage, type DocumentFiles, type DragEdge, type DragHitbox, type DragItem, type DragProgress, type DragTarget, type Dragged, type DropPlace, type EditorCommand, type FileDrag, type FileDropTarget, type PageDrag, type TreeInstruction, type TreeItemMode, type Page, type PageContext, type PageContext5, type PageFiles, type PageFunction, type PageOptions, type PagePart, type PageSettings, type PageWindow, type PageYou } from './page.js';
export { SHELL_SURFACES, SHELL_SURFACES_2, surfaceIdOf, type NavigationRegion, type Surface, type Surface1, type SurfaceFrame, type SurfaceLayer, type SurfaceMount, type SurfaceNarrow, type SurfaceOpens, type SurfacePlace, type SurfaceRegion, type SurfaceDocument } from './surfaces.js';
export { KURAA_FILE_MARKS, type FileMark, type FileMarks, type FileState } from './marks.js';
export { KURAA_BLOCKS, KURAA_FORMATS, type BlockClaim, type BlockDrawn, type BlockEditor, type BlockNeed, type BlocksService, type FormatsService, type FormatsService1 } from './formats.js';
export { foldCase, matchInText, occurrences } from './matches.js';
export { KURAA_BACKUPS, KURAA_CODE, KURAA_DOCUMENTS, KURAA_PUBLICATIONS, KURAA_RENDERS, KURAA_TOOLS, type CoreServicePoint } from './services.js';
export { KURAA_ROOMS, type Room, type RoomPeer, type RoomStanding, type RoomsService, type RoomsService1 } from './rooms.js';
export { SHELL_CITING, SHELL_FOLDER_TEXT, SHELL_MENUS, SHELL_MENUS_2, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_PROVIDERS, SHELL_SEARCH, SHELL_SETTINGS, SHELL_DOCUMENT_SURFACE, SHELL_TABS, SHELL_TABS_2, SHELL_THEME_EDITOR, SHELL_VIEWS, type CitingProvider, type DocumentMenuContext, type DocumentSurface, type DocumentTab, type DocumentTabFrame, type DocumentVersionCommit, type DocumentVersionFrame, type FolderTab, type FolderTabFrame, type FolderTextProvider, type HelpItem, type LinkOpener, type NavigationView, type OpenDocument, type PageTab, type PageTabFrame, type PopupMenusProvider, type ProviderSlot, type Reveal, type SettingsPanel, type SettingsPanelFrame, type SettingsPanelPlace, type ShellCommand, type ShellMenus, type ShellMenus1, type ShellProviders, type ShellSearch, type Tab, type Tab2, type TabNavigation, type ViewNavigation } from './shell.js';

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
 */
export type OpenIn = 'here' | 'tab' | 'beside' | 'side-peek' | 'center-peek' | 'peek';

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
  run(): void;
}

/** A file as navigation sees it (the core's list: companions folded under their documents, app folders left out by views). */
export interface NavigationFile {
  path: string;
  /** Its type's id; null for a file the app does not open. */
  type: string | null;
  /** A document's title (null: it has none yet); absent for other files. */
  title?: string | null;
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
}

/**
 * Other workspaces this device holds, as a link may import a document of theirs (0415).
 * @since kuraa.page.files 1.0
 */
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

/** The system's voices and what they say (0254), now the platform contract's (0369). */
export type { SpeechPlayer, SpeechReading, SpeechReadingEvent, SpeechService as SystemSpeech, SpokenPassage, SystemVoice } from '@kuraa-writer/platform-kit';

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

/**
 * A format a document renders to (the host's renders, 0041), by its id: Kuraa's own ('html', 'docx', 'pdf', 'epub'),
 * or one a renderer on the host describes (0196, step 9: `acme.slides`). What each is, `RenderInfo.described` says. The
 * kernel's, the same as run-kit's (0792 R7).
 */
export type { RenderFormat };

/** A format as people see it and as its output is named (0196, step 9). */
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
  /** Each of them as people see it and as its output is named (0196, step 9). */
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
  /** A document's pages published (0268, 0328). */
  publications: PublicationService;
  /** Your personal backups of the open workspace (0422). */
  backups: BackupService;
}

/**
 * Your personal backups of the open workspace (0422, `kuraa.backups` 1.0): kept in your settings, so on each of your
 * computers, and copied to by the core, which fetches, merges and pushes. A panel lists them, adds and removes them;
 * the kinds offered are those contributed to the core's point (host-kit's `BACKUPS`, `kuraa.backup-kinds`) by the features on for you. Adding and
 * removing are refused, saying why, where this host keeps no settings of yours (`canManage`).
 */
export interface BackupService {
  /** As last read; null before it is, or while the host does not answer. */
  now(): Backups | null;
  /** Told each time they change, and read again every few seconds while anyone listens. Returns how to stop. */
  onChange(fn: (backups: Backups | null) => void): () => void;
  /** One added, of a kind (`BackupKindView.key`), at an address: kept for this workspace in your settings. */
  add(kind: string, address: string): Promise<Backups>;
  /**
   * One removed, by its name: from your settings, so from each of your computers; what is there stays. With
   * `repository` (@since kuraa.backups 1.1, 0544), where it is one Kuraa made (`BackupView.made`), that repository is
   * deleted on its site first: refused, saying why, and nothing removed, where it could not be.
   */
  remove(name: string, options?: { repository?: boolean }): Promise<Backups>;
  /**
   * The core's row for the credential a backup signs in with (its kind's, for its address's site: a token), drawn in
   * the element; nothing where it signs in with none. What is typed there goes to the core alone. Returns how to stop.
   */
  mountCredential(element: HTMLElement, name: string): () => void;
}

/** Your backups of the open workspace, and the kinds offered (`BackupService`). */
export interface Backups {
  /** This host keeps your settings, and so your backups: they may be added and removed here. */
  canManage: boolean;
  kinds: BackupKindView[];
  backups: BackupView[];
}

/** A kind of backup offered (a contribution to `BACKUPS`), as a panel shows it. */
export interface BackupKindView {
  /** `<feature>.<id>`: `sync-git.git`. */
  key: string;
  label: string;
  description: string;
  placeholder: string;
  help: string;
  /** It signs in with a credential (`BackupKind.credential`). */
  credential?: boolean;
}

/** One backup of the open workspace, and how it stands. */
export interface BackupView {
  /** Its name among the workspace's backups. */
  name: string;
  /** Its kind's key, and what people call it. */
  kind: string;
  label: string;
  /** Where, with no password in it. */
  url: string;
  /** When this device and it last had the same work (ISO), if they have. */
  lastSync: string | null;
  /** Why the last sync with it did not go through, if it did not. */
  error: string | null;
  /**
   * What kind of error that is, as the host tells it (0325: `remote-auth`, `remote-unreachable`, `remote-missing` …),
   * where it is one the page has words for: given with the error to `ctx.explain`, said in those words.
   */
  errorKind?: string;
  /** Syncing with it now. */
  busy: boolean;
  /** Saves here it does not have yet, as far as this device knows; null if unknown. */
  pending?: number | null;
  /**
   * Its repository was made by Kuraa, as the workspace was (0466), and may be deleted with it (0544): the site it is on
   * (`github.com`). Absent for one whose address was given, one made before Kuraa kept which it made, and one whose kind
   * cannot delete.
   * @since kuraa.backups 1.1
   */
  made?: { site: string };
}

/**
 * A document's pages published (0268), for anyone with a link, served by the workspace's servers with a web address
 * (0328: the Publish dialog a feature's, @kuraa-writer/publish). Who may publish, and the signed change to the workspace's
 * policy that publishing is, stay the core's: each call is refused, saying why, where this person may not.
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

/** A document's pages published (PublicationService.list), as its Publish dialog shows them. */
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

/** One page of a document published (0268). */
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
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/kernel';

/** A service of the host's (CoreHost), by name. */
export type CoreService = keyof CoreHost;

/** A service a feature's page part offers (0298, `PagePart.services`), by name: under its feature's id ('devices.pdf-links'). */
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
   * and last changed, and by whom), as its history has them.
   */
  history(path: string): Promise<DocumentVersion[]>;
  /**
   * Keep the document as it is now as a version of its own, by name (its commit's message), as you: what is not yet
   * written is written first.
   */
  saveVersion(path: string, name: string): Promise<void>;
  /**
   * Be told when the workspace's history may have a version more (a save, a version saved by name, a merge, a restore),
   * to ask `history` again. Returns how to stop.
   */
  onHistory(fn: () => void): () => void;
}

/** A version of a document, in its history (DocumentService.history). */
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
   * Notes: Methods, Results (Ada)").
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
   * Word's own, each on the words it quotes (0216: `o.comments`).
   */
  render(path: string, format: RenderFormat, compile?: Json, o?: { comments?: SentComment[] }): Promise<RenderState>;
  /** A document's latest output in a format. */
  output(path: string, format: RenderFormat): Promise<Blob>;
  /** The files a document's latest output was made from, as they were, in a zip (0081). */
  madeFrom(path: string, format: RenderFormat): Promise<Blob>;
  /**
   * Your name as the author of the files you export (0458), which a panel that exports shows and changes (0484): the
   * core puts it in each render it asks for while it is on.
   * @since kuraa.renders 1.1
   */
  nameInFiles: NameInFiles;
}

/**
 * Whether your name is put in the files you export as their author, where the document names none (0458): one of your
 * settings, kept in step among your computers, on unless you turned it off. @since kuraa.renders 1.1
 */
export interface NameInFiles {
  /** Whether it is put in now. */
  on(): boolean;
  /** Put it in, or not, from now on (on your other computers too). */
  set(on: boolean): void;
  /** Be told when it changes, here or from another of your computers. Returns how to stop. */
  onChange(fn: () => void): () => void;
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
   * Returns how to stop drawing.
   */
  drawChunks(draw: (chunk: CodeChunkView) => () => void): () => void;
  /**
   * A document's runner, for the editor that finds and draws its chunks (0423 §4): its room's (`kuraa.rooms`), made by
   * the core with the room, told what the host runs and where (0368) and the runs it reports. Null where the room is not
   * open here, or its document's type runs no code.
   * @since kuraa.code 1.1
   */
  runner(room: Room): DocumentRunner | null;
}

/**
 * A runnable code chunk as an editor finds it in its document (by its type's hints), for its runner
 * (`DocumentRunner.setChunks`). Its code's hash is the runner's to make.
 * @since kuraa.code 1.1
 */
export interface CodeChunkFound {
  /** Where it is in the document (its node's position). */
  pos: number;
  /** Its place among the document's runnable chunks. */
  index: number;
  /** The engine its header names (`r`), its label where it has one, and its header as written. */
  engine: string;
  label: string | null;
  header: string;
  code: string;
}

/** What draws code chunks' run controls and output (`CodeService.drawChunks`' function). @since kuraa.code 1.1 */
export type CodeChunkDrawer = (chunk: CodeChunkView) => () => void;

/**
 * A document's runner (`CodeService.runner`, 0423 §4): which run is which chunk's, how each stands, running them. The
 * editor tells it the chunks it finds, a moment after each edit, and draws each through the component that draws chunks
 * (`drawer`); what the host runs, where, and the outputs kept with the document are the core's.
 * @since kuraa.code 1.1
 */
export interface DocumentRunner {
  /** The document's chunks, as the editor finds them now: the runs the host reported matched to them again. */
  setChunks(chunks: readonly CodeChunkFound[]): void;
  /** The place among the runnable chunks of the chunk at a position, as last set; undefined where none was there. */
  indexAt(pos: number): number | undefined;
  /** Whether chunks of an engine (`r`) run at all, here or on another device for this one (0368), available now or not. */
  canRun(engine: string): boolean;
  /** Why code cannot run now, though an engine would run it, in words; null where it can. */
  unavailable(): string | null;
  /**
   * How the chunk at a position stands, but for what its drawing was refused (`CodeChunkRun.error`, its drawer's): null
   * where it cannot run here. `found`: the chunk there as the editor reads it now, asked only where it is not among those
   * last set (one just made).
   */
  stands(pos: number, found?: () => CodeChunkFound | null): Omit<CodeChunkRun, 'error'> | null;
  /** Run a chunk, or part of it (a line, a selection). Rejects, saying why, where the host refuses. */
  run(chunk: CodeChunkFound, part?: string): Promise<void>;
  /** Run the chunks above the one at a position with these places (`CodeChunkKey.index`), in order. */
  runFirst(pos: number, chunks: number[]): Promise<void>;
  /** Interrupt the document's session on this device, and drop the runs queued there. */
  interrupt(): Promise<unknown>;
  /** Clear the output of the chunk at a position, for everyone. */
  clear(pos: number): Promise<void>;
  /** Be told when how its chunks stand may have changed. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** What draws chunks' run controls and output now (the first component's to say it does), or none. */
  drawer(): CodeChunkDrawer | null;
  /** Be told when what draws chunks may be another. Returns how to stop. */
  onDrawer(fn: () => void): () => void;
}

/**
 * The keys that run a code chunk where a component draws it (CodeService.drawChunks), as key bindings write them:
 * the chunk, and the line or selection in it (as RStudio's). The core handles them, in the chunk's code.
 */
export const CODE_RUN_KEYS = { chunk: 'Mod-Shift-Enter', line: 'Mod-Enter' } as const;

/** Which chunk it is, as runs name chunks (CodeChunkState). */
export interface CodeChunkKey {
  label: string | null;
  /** Its place among the document's runnable chunks. */
  index: number;
  /** The hash of its code as it now reads. */
  codeHash: string;
}

/** A step a session ran: which version of which chunk, and whether in full. */
export interface CodeStep extends CodeChunkKey {
  complete: boolean;
}

/** A code chunk's place among the others, and what ran before its output and in its session (CodeChunkRun.chunk). */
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
 * calls cannot start (the host refuses, say) is said in `state().error` until the next.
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

/** How a code chunk stands (CodeChunkView.state). */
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

/** A run of a code chunk (CodeChunkRun), as the host reports it. */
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

/** A piece of a chunk's output (CodeRun.outputs). */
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

/**
 * A package as the workspace has it (0014), and what installing or removing packages came to (`log` always there, and
 * `restart`): the kernel's, the same as run-kit's.
 */
export type { PackageInfo, PackageResult };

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
}

/** A theme editor (0212): drawn in Settings › You in the theme chooser's place, under a way back. */
export interface ThemeEditorPanel {
  /** What it is called where it is offered ("Theme editor"). */
  label: string;
  mount(element: HTMLElement, ctx: ThemeEditorContext): () => void;
}

/** A theme a theme editor's theme may be based on (0566): its key, its name, and the group it is listed in. */
export interface ThemeEditorBase {
  key: string;
  label: string;
  group?: string;
}

/**
 * What a theme editor is given (0212): the theme to start from and the core's ways of showing and keeping one. The
 * core keeps the themes, checks each before it is shown or kept (themeProblem), and chooses the one kept.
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
    /**
     * The scheme the page is in as the editor opens (light or dark, as chosen in Settings, else the system's): the one
     * to edit first, so the page stays as it was until the person picks the other (0563).
     * @since shell.theme-editor 1.2
     */
    scheme?: 'light' | 'dark';
    /**
     * The theme it is based on (0566), by its key in `bases` and its name: what the editor shows the theme's changes
     * from, and puts a value back to. Where its key is not in `bases` (gone, or not on this computer), Kuraa's own is
     * shown in its place, saying so. Unsaid: Kuraa's own.
     * @since shell.theme-editor 1.3
     */
    base?: ThemeEditorBase;
  };
  /**
   * The themes it may be based on (0566): Kuraa's own first (key ''), then Kuraa's others, a host's and the person's
   * own (but the one being edited), each with the group the theme chooser lists it in. Unsaid: Kuraa's own alone.
   * @since shell.theme-editor 1.3
   */
  bases?: ThemeEditorBase[];
  /**
   * One of `bases`, by its key: its theme and the fonts it brings (as `start.fonts`), for the editor to take what the
   * person has not changed from it; null where it is gone.
   * @since shell.theme-editor 1.3
   */
  base?(key: string): Promise<{ theme: Theme; fonts(): Promise<ArrayBuffer[]> } | null>;
  /**
   * The page shown in a theme while it is edited, in a scheme (light or dark, whatever the system is in), the fonts it
   * brings from the bytes given (in its `fontFiles`' order); null: as chosen.
   */
  preview(theme: Theme | null, scheme?: 'light' | 'dark', fonts?: ArrayBuffer[]): void;
  /**
   * Keep it as one of the person's own, with the fonts it brings (replacing `start.own`, if given), and choose it; else
   * what is wrong with it, in words. Called as often as it changes (Kuraa's editor saves as it goes, 0405), the
   * fonts written again only when they are other bytes; and as the editor is left, from its dispose, still kept.
   * Where only its colours cannot be read (0559), it is kept all the same: those of each such scheme held back as its
   * draft, which `start.theme` gives again, the version kept last's (or the app's own) in use meanwhile; `held` says
   * why, as the theme check does (since shell.theme-editor 1.1). `base`: the key in `bases` of the theme it is based
   * on now (0566), kept beside it, never in it (since shell.theme-editor 1.3; unsaid, as it was).
   */
  save(theme: Theme, fonts?: ArrayBuffer[], base?: string): Promise<{ id: string; held?: string } | { problem: string }>;
  /**
   * The theme of the person's own that `save` made while this editor was open (`start.own` null: a new theme, or a
   * copy) forgotten, with its fonts, and the theme chosen as the editor opened chosen again: for an editor back where
   * it started (Kuraa's, by Revert or Undo, 0409), as if nothing had been changed. Nothing where `save` made none; a
   * `save` after it makes one anew.
   */
  forget(): Promise<void>;
  /**
   * Whether it has changes it could not keep, and why, in words (`save` refused them: the theme's store not reached,
   * say; colours that cannot be read are kept as a draft, 0559); null once it has none. Told as that changes.
   * Settings' Done does not leave while there are such changes: it says why, beside a way to leave without them
   * (0557). Optional: an older core has none.
   * @since shell.theme-editor 1.1
   */
  unsaved?(why: string | null): void;
  /** Leave the editor: the page shown in the theme chosen, the chooser again. */
  done(): void;
}

/**
 * What a drag of a workspace file within the page carries (0161, 0178): `{ kind: FILE_DRAG, path }`, as Pragmatic
 * drag and drop's data, kept in the page. A navigation view's rows carry it; the main area's panes take it (a file
 * dropped on a pane opens there, or in a new pane beside it). A component that drags no rows of its own makes and takes
 * one with `ctx.files.dragFile` and `ctx.files.dropTarget` (0424), as the sidebar's header does (to the top level); a
 * row of its own carries one too with `ctx.drag.item`'s `file` (0426 H4).
 * @since kuraa.page.files 1.0
 */
export const FILE_DRAG = 'kuraa-path';

// ── What was dropped from the computer (0209, 0297, 0301; in the kit since 0407, for any component taking files):
// files on their own, and folders walked to their files, each with its path in the folder dropped (the folder's name
// first). Hidden files and folders (a name starting with a dot: .DS_Store, .git) are left out, as the computer's own
// file manager leaves them unshown. A dropped item says whether it is a folder only while the drop is going on
// (`webkitGetAsEntry`), so the items are taken at once (`droppedItems`) and walked after (`droppedFiles`). The point
// `kuraa.page.files`' (0434 §5), with the files' drags.

/**
 * A dropped file, and its path in the folder dropped ('' for one dropped on its own).
 * @since kuraa.page.files 1.0
 */
export interface DroppedFile {
  file: File;
  path: string;
}

/**
 * An item dropped, as it was while the drop went on: its file, and its entry (a folder's, to walk).
 * @since kuraa.page.files 1.0
 */
export interface DroppedItem {
  file: File | null;
  entry: FileSystemEntry | null;
}

/**
 * The items dropped, taken while the drop is going on (in the drop's own handler, before any await).
 * @since kuraa.page.files 1.0
 */
export function droppedItems(items: Iterable<DataTransferItem>): DroppedItem[] {
  return [...items].filter((i) => i.kind === 'file').map((i) => ({ file: i.getAsFile(), entry: typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null }));
}

/** Files found in dropped folders past which the walk stops: the app adds far fewer at once, and says so. */
const MOST_DROPPED = 10_000;

/**
 * The files dropped: those on their own as they came, and each folder's, walked (at most 10,000 of them).
 * @since kuraa.page.files 1.0
 */
export async function droppedFiles(items: readonly DroppedItem[]): Promise<DroppedFile[]> {
  return (await droppedTree(items)).files;
}

/**
 * What was dropped, folders and all: the files, as `droppedFiles` gives them, and the dropped folders with nothing in
 * them (nothing but hidden files), each by its path from the folder dropped (`Notes`, `Notes/2026`), so that a folder
 * dropped empty, or an empty folder in one, is kept as a folder. A folder whose only contents are empty folders is
 * not among them: its empty folders say it.
 * @since kuraa.page.files 1.1
 */
export async function droppedTree(items: readonly DroppedItem[]): Promise<{ files: DroppedFile[]; emptyFolders: string[] }> {
  const files: DroppedFile[] = [];
  const emptyFolders: string[] = [];
  const walk = async (dir: FileSystemDirectoryEntry, path: string): Promise<void> => {
    let held = false;
    for (const e of await entriesOf(dir)) {
      if (files.length > MOST_DROPPED) return;
      if (e.name.startsWith('.')) continue;
      const at = `${path}/${e.name}`;
      if (e.isDirectory) await walk(e as FileSystemDirectoryEntry, at);
      else if (e.isFile) files.push({ file: await fileOf(e as FileSystemFileEntry), path: at });
      else continue;
      held = true;
    }
    if (!held) emptyFolders.push(path);
  };
  for (const { file, entry } of items) {
    if (entry?.isDirectory) await walk(entry as FileSystemDirectoryEntry, entry.name);
    else if (file) files.push({ file, path: '' });
  }
  return { files, emptyFolders };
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
