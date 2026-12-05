// The client halves of the features that ship with Kuraa (./index has their host
// halves), by id, for the shells to pass the client (mountApp's `features`): feature 5.0's page parts (definePage) among
// them, which the client tells apart (0417 §3).
import type { ClientFeature } from '@kuraa/feature-kit/client';
import { annotationsPage } from '@kuraa/annotations/client';
import { commentsClient } from '@kuraa/comments/client';
import { codingClient } from '@kuraa/coding/client';
import { codeClient } from '@kuraa/code/client';
import { filesClient } from '@kuraa/files/client';
import { compilePage } from '@kuraa/compile/client';
import { compositionPage } from '@kuraa/composition/client';
import { importClient } from '@kuraa/import/client';
import { notionImportPage } from '@kuraa/import-notion/client';
import { obsidianImportClient } from '@kuraa/import-obsidian/client';
import { sidebarClient } from '@kuraa/sidebar/client';
import { outlinePage } from '@kuraa/outline/client';
import { findClient } from '@kuraa/find/client';
import { historyPage } from '@kuraa/history/client';
import { menuBarPage } from '@kuraa/menu-bar/client';
import { popupMenusClient } from '@kuraa/popup-menus/client';
import { hapticsClient } from '@kuraa/haptics/client';
import { notificationsClient } from '@kuraa/notifications/client';
import { publishPage } from '@kuraa/publish/client';
import { previewPage } from '@kuraa/preview/client';
import { searchClient } from '@kuraa/search/client';
import { quickOpenClient } from '@kuraa/quickopen/client';
import { wordsClient } from '@kuraa/words/client';
import { detailsPage } from '@kuraa/details/client';
import { inspectorClient } from '@kuraa/inspector/client';
import { corkboardPage } from '@kuraa/corkboard/client';
import { setsClient } from '@kuraa/sets/client';
import { subdocumentsClient } from '@kuraa/subdocuments/client';
import { templatesClient } from '@kuraa/templates/client';
import { oneTextClient } from '@kuraa/onetext/client';
import { libraryClient } from '@kuraa/library/client';
import { linksClient } from '@kuraa/links/client';
import { devicesClient } from '@kuraa/devices/client';
import { themeEditorClient } from '@kuraa/theme-editor/client';
import { readAloudClient } from '@kuraa/read-aloud/client';
import { coverPage } from '@kuraa/cover/client';

export const standardFeatureClients: Record<string, ClientFeature> = {
  sidebar: sidebarClient,
  files: filesClient,
  compile: compilePage,
  composition: compositionPage,
  import: importClient,
  'import-notion': notionImportPage,
  'import-obsidian': obsidianImportClient,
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
  sets: setsClient,
  subdocuments: subdocumentsClient,
  templates: templatesClient,
  onetext: oneTextClient,
  annotations: annotationsPage,
  comments: commentsClient,
  coding: codingClient,
  code: codeClient,
  library: libraryClient,
  links: linksClient,
  devices: devicesClient,
  'theme-editor': themeEditorClient,
  'read-aloud': readAloudClient,
  cover: coverPage,
};
