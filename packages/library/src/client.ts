// The Library's page part (0177, step 2; 0417 §3): a navigation view (`sidebar.views`), drawn where navigation puts
// views (the sidebar: in the workspaces' menu, 0190; its icon for a navigation that offers views as icons). It offers
// the person's reference libraries, reached with their own key, to other features' page parts as a service (0298:
// `library.references`, its contract's), uses it itself, and gives the editors their citing (`shell.providers`: what @
// searches, where a cited item goes). Its view is drawn by navigation, so it is started before the host has said how
// features stand (`navigation: true`).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_PROVIDERS, SHELL_SETTINGS, SHELL_SURFACES, SHELL_TABS } from '@kuraa/feature-kit/client';
import { SHOWN_PLACES } from '@kuraa/editor/contract';
import { SIDEBAR_VIEWS } from '@kuraa/sidebar/contract';
import LibraryView from './LibraryView.vue';
import LibrarySettings from './LibrarySettings.vue';
import NoteEditor from './NoteEditor.vue';
import LinkDialog from './LinkDialog.vue';
import ItemPage from './ItemPage.vue';
import FilePage from './FilePage.vue';
import { LINK_WINDOW, linkAsked, NOTE_WINDOW } from './store.js';
import { S } from './strings.js';
import { quoteIn } from './quote.js';
import { REFERENCE_SERVICE } from './contract.js';
import { referenceService } from './reference-service.js';
import { citing } from './citing.js';

/** Books on a shelf, drawn as files' icons are (thin strokes on a 16 by 16 grid). */
const ICON = { paths: ['M2.75 2.75h2.5v10.5h-2.5z', 'M6.25 2.75h2.5v10.5h-2.5z', 'M9.6 3.4l2.4-.65 2.7 10.1-2.4.65z'] };

/** A Vue component drawn into an element with these props; how to take it down. */
const drawn = (component: Parameters<typeof createApp>[0], props: Record<string, unknown>) => (element: HTMLElement) => {
  const app = createApp(component, props);
  app.mount(element);
  return () => app.unmount();
};

export const libraryClient = definePage('library', (ctx) => {
  // The person's reference libraries (0298): the Devices feature's devices and PDF links beside them (0251).
  const references = referenceService(ctx);
  return {
    services: { [REFERENCE_SERVICE]: references },
    contributes: [
      // The editors' citing (0177): what @ searches, where a cited item goes.
      contribute(SHELL_PROVIDERS, { citing: () => citing(ctx) }),
      // Your libraries (0298: the core's before): below each source's key in Settings › Components, and as its own panel.
      contribute(SHELL_SETTINGS, {
        place: 'you',
        label: S.settingsYou,
        beside: ['references'],
        mount: (element, panel) => drawn(LibrarySettings, { ctx, ...(panel.beside ? { only: panel.beside.component } : {}) })(element),
      }),
      // The view's icon is read by a navigation that offers views as icons (0176); the sidebar offers them by name (0190).
      contribute(SIDEBAR_VIEWS, { id: 'library', label: S.title, icon: ICON, mount: (element, nav) => drawn(LibraryView, { ctx, nav })(element) }),
      // A PDF of the workspace (0215): Quote, in the bar above a passage selected in it.
      contribute(SHOWN_PLACES, { open: (file) => quoteIn(ctx, file) }),
      // A note edited in place (0177, step 3): in a window over the page, the core's editor of text that is not a file.
      contribute(SHELL_SURFACES, {
        id: NOTE_WINDOW,
        label: S.noteWindow,
        place: { layer: 'dialog' },
        mount: (element, surface) => drawn(NoteEditor, { ctx, surface })(element),
      }),
      // Link to a Zotero note… (0177, step 3): from a document's ⋯ menu, an item and one of its notes, or a new note.
      contribute(SHELL_SURFACES, {
        id: LINK_WINDOW,
        label: S.linkWindow,
        about: 'document',
        place: { layer: 'dialog' },
        mount: (element, surface) => drawn(LinkDialog, { ctx, surface })(element),
      }),
      // An item, whole, in the main area (0179): its row clicked in the Library.
      contribute(SHELL_TABS, { shows: 'page', id: 'item', label: S.itemPage, mount: (element, tab) => drawn(ItemPage, { ctx, tab })(element) }),
      // One of its files, a PDF or an image, in a tab of its own (0185): opened from the item's page, fetched only then.
      contribute(SHELL_TABS, { shows: 'page', id: 'file', label: S.filePage, mount: (element, tab) => drawn(FilePage, { ctx, tab })(element) }),
      // A Markdown document linked to a note in Zotero, from its own menu (only where keys are added here).
      contribute(SHELL_MENUS, {
        documentMenu: (document) => (/\.(md|markdown)$/i.test(document.path)
          ? [{
              label: S.linkMenu,
              testid: 'menu-link-note',
              run: () => {
                linkAsked.value = document.path;
                ctx.window.open(LINK_WINDOW);
              },
            }]
          : []),
      }),
    ],
  };
}, { navigation: true });

// Its manifest's page module (0333): the feature's page part.
export default libraryClient;
