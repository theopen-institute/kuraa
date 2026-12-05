// The client halves of the features that ship with Kuraa (./index has their host
// halves), by id, for the shells to pass the client (mountApp's `features`): feature 5.0's page parts (definePage) among
// them, which the client tells apart (0417 §3).
import type { ClientFeature } from '@kuraa/feature-kit/client';
import { annotationsClient } from '@kuraa/annotations/client';
import { commentsClient } from '@kuraa/comments/client';
import { codingClient } from '@kuraa/coding/client';
import { codeClient } from '@kuraa/code/client';
import { filesClient } from '@kuraa/files/client';
import { compileClient } from '@kuraa/compile/client';
import { compositionClient } from '@kuraa/composition/client';
import { importClient } from '@kuraa/import/client';
import { notionImportPage } from '@kuraa/import-notion/client';
import { obsidianImportClient } from '@kuraa/import-obsidian/client';
import { sidebarClient } from '@kuraa/sidebar/client';
import { outlineClient } from '@kuraa/outline/client';
import { findClient } from '@kuraa/find/client';
import { historyClient } from '@kuraa/history/client';
import { menuBarPage } from '@kuraa/menu-bar/client';
import { popupMenusClient } from '@kuraa/popup-menus/client';
import { hapticsClient } from '@kuraa/haptics/client';
import { notificationsClient } from '@kuraa/notifications/client';
import { publishClient } from '@kuraa/publish/client';
import { previewClient } from '@kuraa/preview/client';
import { searchClient } from '@kuraa/search/client';
import { quickOpenClient } from '@kuraa/quickopen/client';
import { wordsClient } from '@kuraa/words/client';
import { detailsClient } from '@kuraa/details/client';
import { inspectorClient } from '@kuraa/inspector/client';
import { corkboardClient } from '@kuraa/corkboard/client';
import { setsClient } from '@kuraa/sets/client';
import { subdocumentsClient } from '@kuraa/subdocuments/client';
import { templatesClient } from '@kuraa/templates/client';
import { oneTextClient } from '@kuraa/onetext/client';
import { libraryClient } from '@kuraa/library/client';
import { linksClient } from '@kuraa/links/client';
import { devicesClient } from '@kuraa/devices/client';
import { themeEditorClient } from '@kuraa/theme-editor/client';
import { readAloudClient } from '@kuraa/read-aloud/client';
import { coverClient } from '@kuraa/cover/client';

export const standardFeatureClients: Record<string, ClientFeature> = {
  sidebar: sidebarClient,
  files: filesClient,
  compile: compileClient,
  composition: compositionClient,
  import: importClient,
  'import-notion': notionImportPage,
  'import-obsidian': obsidianImportClient,
  preview: previewClient,
  search: searchClient,
  quickopen: quickOpenClient,
  outline: outlineClient,
  find: findClient,
  history: historyClient,
  publish: publishClient,
  'menu-bar': menuBarPage,
  'popup-menus': popupMenusClient,
  haptics: hapticsClient,
  notifications: notificationsClient,
  words: wordsClient,
  details: detailsClient,
  inspector: inspectorClient,
  corkboard: corkboardClient,
  sets: setsClient,
  subdocuments: subdocumentsClient,
  templates: templatesClient,
  onetext: oneTextClient,
  annotations: annotationsClient,
  comments: commentsClient,
  coding: codingClient,
  code: codeClient,
  library: libraryClient,
  links: linksClient,
  devices: devicesClient,
  'theme-editor': themeEditorClient,
  'read-aloud': readAloudClient,
  cover: coverClient,
};
