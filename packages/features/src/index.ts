// The features that ship with Kuraa (docs/decisions/0082-annotations.md): their
// host halves, for the programs that start a host (the host's command line, the
// desktop app, `pnpm dev`) to pass it, as @kuraa/run-components is for run
// components. The host itself imports none. Their client halves are in
// ./client, for the shells to pass the client.
//
//   @kuraa/sidebar       navigation down the left (0087; on by default)
//   @kuraa/files         the file tree, a navigation view (0087; on by default)
//   @kuraa/compile       any folder compiled into one book, its documents in the file tree's order (0093)
//   @kuraa/composition   composition mode: the page alone, full screen, typewriter scrolling (0120)
//   @kuraa/import        a Word document or a Scrivener project made into a folder of documents (0116)
//   @kuraa/import-notion a Notion export (HTML) made into a folder: pages, databases as sets, links kept (0194; on by default)
//   @kuraa/import-obsidian an Obsidian vault (or a folder of Markdown) made into a folder: [[links]] and embeds kept (0197; on by default)
//   @kuraa/annotations   annotations on documents, kept beside them: the base comments and coding are built on (0299)
//   @kuraa/comments      comments and replies, inline or in the margin, and highlights (0299; on by default)
//   @kuraa/coding        passages and documents coded with a workspace's codebook (0299)
//   @kuraa/preview       the document rendered beside it, and saved (0089; on by default)
//   @kuraa/search        every file searched (0089; on by default)
//   @kuraa/outline       the document's headings, over it (0089; on by default)
//   @kuraa/find          find and replace in the open document, ⌘F (0160, 0313; on by default)
//   @kuraa/history       the open document's versions, and versions saved by name (0317; on by default)
//   @kuraa/publish       a document's pages published for anyone with a link (0268, 0328; on by default)
//   @kuraa/menu-bar      Kuraa's commands in the app's own menu bar, where the device has one (0369; on by default)
//   @kuraa/popup-menus   the page's menus drawn by the system, where the device offers it (0369)
//   @kuraa/haptics       moments felt as the device's taps, where it has them (0369; on by default)
//   @kuraa/notifications what happened while Kuraa was not in front, in the system's notifications (0391; on by default)
//   @kuraa/quickopen     a file opened by a few letters of its title or name, ⌘P (0157; on by default)
//   @kuraa/words         the open document's words, live, and targets (0094; on by default)
//   @kuraa/details       a synopsis, label, status and keywords for each document (0094; on by default)
//   @kuraa/inspector     a column beside the document of sections components give, notes and history (0210; on by default)
//   @kuraa/corkboard     a folder as index cards or an outline, in the main area (0096; on by default)
//   @kuraa/sets          document sets: a folder's documents as a list, with properties from their headers (0142; on by default)
//   @kuraa/subdocuments  documents with documents in them, a folder's own text (index.md); split and merge (0147; on by default)
//   @kuraa/templates     documents to start new ones from: a templates folder's, copied with a title (0200; on by default)
//   @kuraa/onetext       a folder's documents as one text to write in, a folder view (0148; on by default)
//   @kuraa/code          the document's code session in its menu, and the workspace's packages (0092; on by default)
//   @kuraa/library       your reference libraries (Zotero) browsed in the sidebar, to cite from (0177; on by default)
//   @kuraa/links         links between documents by a permanent id, shown as the document's title (0182; on by default)
//   @kuraa/devices       your paired devices (a reMarkable) in the sidebar: what was sent, notebooks, its library (0181; on by default)
//   @kuraa/theme-editor  a theme of your own made or changed in Settings › You › Theme, the app shown in it as you go (0212; on by default)
//   @kuraa/read-aloud    a document read aloud, each word marked as it is said, a click moving the reading (0254; on by default)
import type { HostFeature } from '@kuraa/feature-kit/host';
import { annotationsFeature } from '@kuraa/annotations';
import { commentsFeature } from '@kuraa/comments';
import { codingFeature } from '@kuraa/coding';
import { codeFeature } from '@kuraa/code';
import { filesFeature } from '@kuraa/files';
import { compileFeature } from '@kuraa/compile';
import { compositionFeature } from '@kuraa/composition';
import { importFeature } from '@kuraa/import';
import { notionImportFeature } from '@kuraa/import-notion';
import { obsidianImportFeature } from '@kuraa/import-obsidian';
import { themeEditorFeature } from '@kuraa/theme-editor';
import { sidebarFeature } from '@kuraa/sidebar';
import { outlineFeature } from '@kuraa/outline';
import { findFeature } from '@kuraa/find';
import { historyFeature } from '@kuraa/history';
import { menuBarFeature } from '@kuraa/menu-bar';
import { popupMenusFeature } from '@kuraa/popup-menus';
import { hapticsFeature } from '@kuraa/haptics';
import { notificationsFeature } from '@kuraa/notifications';
import { publishFeature } from '@kuraa/publish';
import { previewFeature } from '@kuraa/preview';
import { searchFeature } from '@kuraa/search';
import { quickOpenFeature } from '@kuraa/quickopen';
import { wordsFeature } from '@kuraa/words';
import { detailsFeature } from '@kuraa/details';
import { inspectorFeature } from '@kuraa/inspector';
import { corkboardFeature } from '@kuraa/corkboard';
import { setsFeature } from '@kuraa/sets';
import { subdocumentsFeature } from '@kuraa/subdocuments';
import { templatesFeature } from '@kuraa/templates';
import { oneTextFeature } from '@kuraa/onetext';
import { libraryFeature } from '@kuraa/library';
import { linksFeature } from '@kuraa/links';
import { devicesFeature } from '@kuraa/devices';
import { readAloudFeature } from '@kuraa/read-aloud';
import sidebarPackage from '@kuraa/sidebar/package.json' with { type: 'json' };
import filesPackage from '@kuraa/files/package.json' with { type: 'json' };
import compilePackage from '@kuraa/compile/package.json' with { type: 'json' };
import compositionPackage from '@kuraa/composition/package.json' with { type: 'json' };
import importPackage from '@kuraa/import/package.json' with { type: 'json' };
import importNotionPackage from '@kuraa/import-notion/package.json' with { type: 'json' };
import importObsidianPackage from '@kuraa/import-obsidian/package.json' with { type: 'json' };
import previewPackage from '@kuraa/preview/package.json' with { type: 'json' };
import searchPackage from '@kuraa/search/package.json' with { type: 'json' };
import quickopenPackage from '@kuraa/quickopen/package.json' with { type: 'json' };
import outlinePackage from '@kuraa/outline/package.json' with { type: 'json' };
import findPackage from '@kuraa/find/package.json' with { type: 'json' };
import historyPackage from '@kuraa/history/package.json' with { type: 'json' };
import publishPackage from '@kuraa/publish/package.json' with { type: 'json' };
import menuBarPackage from '@kuraa/menu-bar/package.json' with { type: 'json' };
import popupMenusPackage from '@kuraa/popup-menus/package.json' with { type: 'json' };
import hapticsPackage from '@kuraa/haptics/package.json' with { type: 'json' };
import notificationsPackage from '@kuraa/notifications/package.json' with { type: 'json' };
import wordsPackage from '@kuraa/words/package.json' with { type: 'json' };
import detailsPackage from '@kuraa/details/package.json' with { type: 'json' };
import inspectorPackage from '@kuraa/inspector/package.json' with { type: 'json' };
import corkboardPackage from '@kuraa/corkboard/package.json' with { type: 'json' };
import setsPackage from '@kuraa/sets/package.json' with { type: 'json' };
import subdocumentsPackage from '@kuraa/subdocuments/package.json' with { type: 'json' };
import templatesPackage from '@kuraa/templates/package.json' with { type: 'json' };
import onetextPackage from '@kuraa/onetext/package.json' with { type: 'json' };
import annotationsPackage from '@kuraa/annotations/package.json' with { type: 'json' };
import commentsPackage from '@kuraa/comments/package.json' with { type: 'json' };
import codingPackage from '@kuraa/coding/package.json' with { type: 'json' };
import codePackage from '@kuraa/code/package.json' with { type: 'json' };
import libraryPackage from '@kuraa/library/package.json' with { type: 'json' };
import linksPackage from '@kuraa/links/package.json' with { type: 'json' };
import devicesPackage from '@kuraa/devices/package.json' with { type: 'json' };
import themeEditorPackage from '@kuraa/theme-editor/package.json' with { type: 'json' };
import readAloudPackage from '@kuraa/read-aloud/package.json' with { type: 'json' };

export const standardFeatures: HostFeature[] = [sidebarFeature, filesFeature, compileFeature, compositionFeature, importFeature, notionImportFeature, obsidianImportFeature, previewFeature, searchFeature, quickOpenFeature, outlineFeature, findFeature, historyFeature, publishFeature, menuBarFeature, popupMenusFeature, hapticsFeature, notificationsFeature, wordsFeature, detailsFeature, inspectorFeature, corkboardFeature, setsFeature, subdocumentsFeature, templatesFeature, oneTextFeature, annotationsFeature, commentsFeature, codingFeature, codeFeature, libraryFeature, linksFeature, devicesFeature, themeEditorFeature, readAloudFeature];

/**
 * Their manifests (each package's `kuraa`, 0403), in the list's order: what each brings, requires, uses, provides and may
 * do, for the host to read as it reads any component's, and to give each feature only what its manifest names.
 */
export const standardManifests: readonly { readonly id: string }[] = [sidebarPackage.kuraa, filesPackage.kuraa, compilePackage.kuraa, compositionPackage.kuraa, importPackage.kuraa, importNotionPackage.kuraa, importObsidianPackage.kuraa, previewPackage.kuraa, searchPackage.kuraa, quickopenPackage.kuraa, outlinePackage.kuraa, findPackage.kuraa, historyPackage.kuraa, publishPackage.kuraa, menuBarPackage.kuraa, popupMenusPackage.kuraa, hapticsPackage.kuraa, notificationsPackage.kuraa, wordsPackage.kuraa, detailsPackage.kuraa, inspectorPackage.kuraa, corkboardPackage.kuraa, setsPackage.kuraa, subdocumentsPackage.kuraa, templatesPackage.kuraa, onetextPackage.kuraa, annotationsPackage.kuraa, commentsPackage.kuraa, codingPackage.kuraa, codePackage.kuraa, libraryPackage.kuraa, linksPackage.kuraa, devicesPackage.kuraa, themeEditorPackage.kuraa, readAloudPackage.kuraa];
