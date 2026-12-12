// The features that ship with Kuraa (docs/decisions/0082-annotations.md): their
// host halves, for the programs that start a host (the host's command line, the
// desktop app, `pnpm dev`) to pass it, as @kuraa-writer/run-components is for run
// components, with their manifests. The host itself imports none. A feature whose
// work is all in the page has no host half (0417 §4: the file tree, find, the
// sidebar…): the host knows it by its manifest alone. Their client halves are in
// ./client, for the shells to pass the client.
//
//   @kuraa-writer/sidebar       navigation down the left (0087; on by default)
//   @kuraa-writer/files         the file tree, a navigation view (0087; on by default)
//   @kuraa-writer/compile       any folder compiled into one book, its documents in the file tree's order (0093)
//   @kuraa-writer/composition   composition mode: the page alone, full screen, typewriter scrolling (0120)
//   @kuraa-writer/import        a Word document or a Scrivener project made into a folder of documents (0116)
//   @kuraa-writer/import-notion a Notion export (HTML) made into a folder: pages, databases as sets, links kept (0194; on by default)
//   @kuraa-writer/import-obsidian an Obsidian vault (or a folder of Markdown) made into a folder: [[links]] and embeds kept (0197; on by default)
//   @kuraa-writer/annotations   annotations on documents, kept beside them: the base comments and coding are built on (0299)
//   @kuraa-writer/comments      comments and replies, inline or in the margin, and highlights (0299; on by default)
//   @kuraa-writer/coding        passages and documents coded with a workspace's codebook (0299)
//   @kuraa-writer/preview       the document rendered beside it, and saved (0089; on by default)
//   @kuraa-writer/search        every file searched (0089; on by default)
//   @kuraa-writer/outline       the document's headings, over it (0089; on by default)
//   @kuraa-writer/find          find and replace in the open document, ⌘F (0160, 0313; on by default)
//   @kuraa-writer/history       the open document's versions, and versions saved by name (0317; on by default)
//   @kuraa-writer/publish       a document's pages published for anyone with a link (0268, 0328; on by default)
//   @kuraa-writer/menu-bar      Kuraa's commands in the app's own menu bar, where the device has one (0369; on by default)
//   @kuraa-writer/popup-menus   the page's menus drawn by the system, where the device offers it (0369)
//   @kuraa-writer/haptics       moments felt as the device's taps, where it has them (0369; on by default)
//   @kuraa-writer/notifications what happened while Kuraa was not in front, in the system's notifications (0391; on by default)
//   @kuraa-writer/system-search your documents in the system's own search, Spotlight, where the device has one (0391, 0629; on by default)
//   @kuraa-writer/quickopen     a file opened by a few letters of its title or name, ⌘P (0157; on by default)
//   @kuraa-writer/words         the open document's words, live, and targets (0094; on by default)
//   @kuraa-writer/details       a synopsis, label, status and keywords for each document (0094; on by default)
//   @kuraa-writer/inspector     a column beside the document of sections components give, notes and history (0210; on by default)
//   @kuraa-writer/corkboard     a folder as index cards or an outline, in the main area (0096; on by default)
//   @kuraa-writer/graph         the workspace as a graph of links, or of codes, in the main area (0572; on by default)
//   @kuraa-writer/shapes        what a kind of document holds: its fields under the title, what it lacks (0586; on by default)
//   @kuraa-writer/khaani        Kuraa Khaani: a research method's six kinds of writing, linked, and a project's dashboard (0570)
//   @kuraa-writer/sets          document sets: a folder's documents as a list, with properties from their headers (0142; on by default)
//   @kuraa-writer/subdocuments  documents with documents in them, a folder's own text (index.md); split and merge (0147; on by default)
//   @kuraa-writer/sections      folders grouped under headings in the file tree, a section's folder marked (0685; on by default)
//   @kuraa-writer/templates     documents to start new ones from: a templates folder's, copied with a title (0200; on by default)
//   @kuraa-writer/onetext       a folder's documents as one text to write in, a folder view (0148; on by default)
//   @kuraa-writer/code          the document's code session in its menu, and the workspace's packages (0092; on by default)
//   @kuraa-writer/references    your reference libraries' broker, a person's: Zotero's provider contributes to it (0427; on by default)
//   @kuraa-writer/library       your reference libraries (Zotero) browsed in the sidebar, to cite from (0177; on by default)
//   @kuraa-writer/links         links between documents by a permanent id, shown as the document's title (0182; on by default)
//   @kuraa-writer/devices       your paired devices (a reMarkable) in the sidebar: what was sent, notebooks, its library (0181; on by default)
//   @kuraa-writer/theme-editor  a theme of your own made or changed in Settings › You › Theme, the app shown in it as you go (0212; on by default)
//   @kuraa-writer/read-aloud    a document read aloud, each word marked as it is said, a click moving the reading (0254; on by default)
//   @kuraa-writer/cover         header art: a picture across the top of a document, uploaded or from Unsplash (0414; on by default)
//   @kuraa-writer/sync-git      your personal backup: a kind of backup the core copies each workspace to, a person's (0422; on by default)
import type { HostFeature } from '@kuraa-writer/host-kit';
import { annotationsFeature } from '@kuraa-writer/annotations';
import { commentsFeature } from '@kuraa-writer/comments';
import { codingFeature } from '@kuraa-writer/coding';
import { codeFeature } from '@kuraa-writer/code';
import { compileFeature } from '@kuraa-writer/compile';
import { importFeature } from '@kuraa-writer/import';
import { notionImportFeature } from '@kuraa-writer/import-notion';
import { obsidianImportFeature } from '@kuraa-writer/import-obsidian';
import { outlineFeature } from '@kuraa-writer/outline';
import { publishFeature } from '@kuraa-writer/publish';
import { previewFeature } from '@kuraa-writer/preview';
import { searchFeature } from '@kuraa-writer/search';
import { quickOpenFeature } from '@kuraa-writer/quickopen';
import { wordsFeature } from '@kuraa-writer/words';
import { detailsFeature } from '@kuraa-writer/details';
import { inspectorFeature } from '@kuraa-writer/inspector';
import { corkboardFeature } from '@kuraa-writer/corkboard';
import { graphFeature } from '@kuraa-writer/graph';
import { shapesFeature } from '@kuraa-writer/shapes';
import { khaaniFeature } from '@kuraa-writer/khaani';
import { setsFeature } from '@kuraa-writer/sets';
import { subdocumentsFeature } from '@kuraa-writer/subdocuments';
import { templatesFeature } from '@kuraa-writer/templates';
import { sectionsFeature } from '@kuraa-writer/sections';
import referencesFeature from '@kuraa-writer/references';
import { libraryFeature } from '@kuraa-writer/library';
import { linksFeature } from '@kuraa-writer/links';
import { devicesFeature } from '@kuraa-writer/devices';
import { readAloudFeature } from '@kuraa-writer/read-aloud';
import { coverFeature } from '@kuraa-writer/cover';
import { systemSearchFeature } from '@kuraa-writer/system-search';
import syncGitFeature from '@kuraa-writer/sync-git';
import notificationsFeature from '@kuraa-writer/notifications';

export const standardFeatures: HostFeature[] = [importFeature, notionImportFeature, obsidianImportFeature, compileFeature, previewFeature, searchFeature, quickOpenFeature, outlineFeature, publishFeature, notificationsFeature, wordsFeature, detailsFeature, inspectorFeature, corkboardFeature, graphFeature, setsFeature, sectionsFeature, shapesFeature, subdocumentsFeature, templatesFeature, annotationsFeature, commentsFeature, codingFeature, khaaniFeature, codeFeature, referencesFeature, libraryFeature, linksFeature, devicesFeature, readAloudFeature, coverFeature, syncGitFeature, systemSearchFeature];

// Their manifests (0403), apart: JSON alone, for the host to know Kuraa's own without loading their code.
export { standardManifests } from './manifests.js';
