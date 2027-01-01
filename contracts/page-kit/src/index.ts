// What a feature's page part reaches beyond its context (0417 §3, `kuraa.page` 6.0): the types its contributions are
// drawn and asked with (the shell's points, surfaces, the editor's points in @kuraa-writer/editor/contract), the core's
// services to pages (`kuraa.documents`, `kuraa.renders`, …), the window's primitives (`kuraa.page.window`), and the
// helpers a page part may use (what was dropped from the computer, a file dragged within the page: `kuraa.page.files`). Framework free, as editor modules are
// (0016). A page part is `definePage`'s (page.ts); this entry gives it all, with what both halves share
// (@kuraa-writer/feature-kit and its /storage, re-exported). Its own kit since 0434.
//
// A file for each point (0792 R7): the core's services to pages each in its own (documents.ts, renders.ts, tools.ts,
// code.ts, running.ts, publications.ts, backups.ts, rooms.ts, formats.ts, sync.ts, notifications.ts), the shell's
// (shell.ts, surfaces.ts, theme-editor.ts), the files' (files.ts), what several share (shared.ts); this entry gives
// them all.
import type { SentComment } from '@kuraa-writer/kernel';
export * from '@kuraa-writer/feature-kit';
export * from '@kuraa-writer/feature-kit/storage';
export * from './sync.js';
/** The points this kit describes, each at its version (0403, 0434): `kuraa.page`, `kuraa.page.files`, `kuraa.page.window`, `kuraa.drag`, the shell's, the page's services. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';
export * from './shared.js';
export * from './files.js';
export * from './documents.js';
export * from './renders.js';
export * from './tools.js';
export * from './code.js';
export * from './code-1.js';
export * from './running.js';
export * from './publications.js';
export * from './backups.js';
export * from './theme-editor.js';
export * from './notifications.js';

export type { DeviceFacts, DeviceService, FileBytes, FolderPurpose, HapticNotice, HapticsService, HapticWeight, MenuBarItem, MenuBarMenu, MenuBarService, OpenService, PickedFile, PickService, Platform, PopupMenu, PopupMenuItem, PopupMenuService, PlatformFile, PlatformServiceName, PlatformServiceRef, PlatformServices, SaveService, Shared, ShareService, SpellingService, SpeechService } from '@kuraa-writer/platform-kit';
/** What a file shown as it is names places in it by (0202), for a `shown.places` contribution. */
export type { FilePlaces, FileSelection, ImageToAdd, PageLayer, PassageMark } from '@kuraa-writer/format-kit';
export type { DialogOptions, FeatureWindow, PopoverOptions, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient } from './window.js';
export { checkedPagePart, definePage, isPage, type DocumentFiles, type DragEdge, type DragHitbox, type DragItem, type DragProgress, type DragTarget, type Dragged, type DropPlace, type EditorCommand, type FileDrag, type FileDropTarget, type MadeWorkspace, type PageDrag, type TreeInstruction, type TreeItemMode, type Page, type PageContext, type PageContext5, type PageFiles, type PageFunction, type PageOptions, type PagePart, type PageSettings, type PageWindow, type PageYou } from './page.js';
export { SHELL_SURFACES, SHELL_SURFACES_2, surfaceIdOf, type NavigationRegion, type Surface, type Surface1, type SurfaceFrame, type SurfaceLayer, type SurfaceMount, type SurfaceNarrow, type SurfaceOpens, type SurfacePlace, type SurfaceRegion, type SurfaceDocument } from './surfaces.js';
export { KURAA_FILE_MARKS, type FileMark, type FileMarks, type FileState } from './marks.js';
export { KURAA_BLOCKS, KURAA_FORMATS, type BlockClaim, type BlockDrawn, type BlockEditor, type BlockNeed, type BlocksService, type FormatsService, type FormatsService1 } from './formats.js';
export { foldCase, matchInText, occurrences } from './matches.js';
export { KURAA_ROOMS, type Room, type RoomPeer, type RoomStanding, type RoomsService, type RoomsService1 } from './rooms.js';
export { SHELL_CITING, SHELL_FOLDER_TEXT, SHELL_MENUS, SHELL_MENUS_2, SHELL_NEW_DOCUMENT, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_PROVIDERS, SHELL_SEARCH, SHELL_SETTINGS, SHELL_DOCUMENT_SURFACE, SHELL_TABS, SHELL_TABS_2, SHELL_THEME_EDITOR, SHELL_VIEWS, replaceInDocument, splicedText, type CitingProvider, type DocumentMenuContext, type DocumentSurface, type DocumentTab, type DocumentTabFrame, type DocumentVersionCommit, type DocumentVersionFrame, type FolderTab, type FolderTabFrame, type FolderTextProvider, type HelpItem, type LinkOpener, type NavigationView, type NewDocumentProvider, type OpenDocument, type PageTab, type PageTabFrame, type PopupMenusProvider, type ProviderSlot, type Reveal, type SettingsPanel, type SettingsPanelFrame, type SettingsPanelPlace, type ShellCommand, type ShellMenus, type ShellMenus1, type ShellProviders, type ShellSearch, type Tab, type Tab2, type TabNavigation, type ViewNavigation } from './shell.js';
export type { CoreHost, CoreService, CoreServicePoint } from './services.js';

/** The system's voices and what they say (0254), now the platform contract's (0369). */
export type { SpeechPlayer, SpeechReading, SpeechReadingEvent, SpeechService as SystemSpeech, SpokenPassage, SystemVoice } from '@kuraa-writer/platform-kit';

/**
 * A comment to draw into what is sent (0181, step 4): on a passage (as an annotation names it) or the document, by
 * whom, its text, its replies. A highlight kept with nothing written: `highlightOnly`. The kernel's, the same as
 * run-kit's.
 */
export type { SentComment };

/** The workspace's own bibliography (0195: `.kuraa/references.json`), where citing from a library puts entries. */
export { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/kernel';
