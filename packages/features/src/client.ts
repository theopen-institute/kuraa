// The page parts (definePage, 0417 §3) of the features that ship with Kuraa (./index has their host parts), by id, for
// the shells to pass the client (mountApp's `features`).
import type { Page } from '@kuraa-writer/page-kit';
import { annotationsPage } from '@kuraa-writer/annotations/client';
import { commentsPage } from '@kuraa-writer/comments/client';
import { codingPage } from '@kuraa-writer/coding/client';
import { khaaniPage } from '@kuraa-writer/khaani/client';
import { codeClient } from '@kuraa-writer/code/client';
import { filesClient } from '@kuraa-writer/files/client';
import { compilePage } from '@kuraa-writer/compile/client';
import { compositionPage } from '@kuraa-writer/composition/client';
import { importClient } from '@kuraa-writer/import/client';
import { notionImportPage } from '@kuraa-writer/import-notion/client';
import { obsidianImportClient } from '@kuraa-writer/import-obsidian/client';
import { sidebarClient } from '@kuraa-writer/sidebar/client';
import { outlinePage } from '@kuraa-writer/outline/client';
import { findClient } from '@kuraa-writer/find/client';
import { historyPage } from '@kuraa-writer/history/client';
import { menuBarPage } from '@kuraa-writer/menu-bar/client';
import { popupMenusClient } from '@kuraa-writer/popup-menus/client';
import { hapticsClient } from '@kuraa-writer/haptics/client';
import { notificationsClient } from '@kuraa-writer/notifications/client';
import { publishPage } from '@kuraa-writer/publish/client';
import { previewPage } from '@kuraa-writer/preview/client';
import { searchClient } from '@kuraa-writer/search/client';
import { quickOpenClient } from '@kuraa-writer/quickopen/client';
import { wordsClient } from '@kuraa-writer/words/client';
import { detailsPage } from '@kuraa-writer/details/client';
import { inspectorClient } from '@kuraa-writer/inspector/client';
import { corkboardPage } from '@kuraa-writer/corkboard/client';
import { graphPage } from '@kuraa-writer/graph/client';
import { shapesPage } from '@kuraa-writer/shapes/client';
import { setsClient } from '@kuraa-writer/sets/client';
import { subdocumentsClient } from '@kuraa-writer/subdocuments/client';
import { templatesClient } from '@kuraa-writer/templates/client';
import { sectionsPage } from '@kuraa-writer/sections/client';
import { oneTextClient } from '@kuraa-writer/onetext/client';
import { referencesPage } from '@kuraa-writer/references/client';
import { libraryClient } from '@kuraa-writer/library/client';
import { linksClient } from '@kuraa-writer/links/client';
import { devicesClient } from '@kuraa-writer/devices/client';
import { themeEditorClient } from '@kuraa-writer/theme-editor/client';
import { readAloudClient } from '@kuraa-writer/read-aloud/client';
import { coverPage } from '@kuraa-writer/cover/client';
import { syncGitPage } from '@kuraa-writer/sync-git/client';
import { editorPage } from '@kuraa-writer/text-editor/client';

export const standardFeatureClients: Record<string, Page> = {
  // Kuraa's own editor of text documents (0423 step 4): the surface that opens documents, a component as the rest are.
  editor: editorPage,
  sidebar: sidebarClient,
  files: filesClient,
  composition: compositionPage,
  import: importClient,
  'import-notion': notionImportPage,
  'import-obsidian': obsidianImportClient,
  compile: compilePage,
  preview: previewPage,
  search: searchClient,
  quickopen: quickOpenClient,
  outline: outlinePage,
  find: findClient,
  history: historyPage,
  publish: publishPage,
  'menu-bar': menuBarPage,
  'popup-menus': popupMenusClient,
  haptics: hapticsClient,
  notifications: notificationsClient,
  words: wordsClient,
  details: detailsPage,
  inspector: inspectorClient,
  corkboard: corkboardPage,
  graph: graphPage,
  shapes: shapesPage,
  sets: setsClient,
  subdocuments: subdocumentsClient,
  templates: templatesClient,
  sections: sectionsPage,
  onetext: oneTextClient,
  annotations: annotationsPage,
  comments: commentsPage,
  coding: codingPage,
  khaani: khaaniPage,
  code: codeClient,
  references: referencesPage,
  library: libraryClient,
  links: linksClient,
  devices: devicesClient,
  'theme-editor': themeEditorClient,
  'read-aloud': readAloudClient,
  cover: coverPage,
  'sync-git': syncGitPage,
};
