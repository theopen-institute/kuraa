// The Library's page part (0177, step 2; 0417 §3): a navigation view (`shell.views`), drawn where navigation puts
// views (the sidebar: beside the workspaces, the person's, 0429; its icon for a navigation that offers views as icons). It offers
// the person's reference libraries (References', 0427: each source's reached with the person's own key), to other
// features' page parts as a service (0298: `library.references`, its contract's), uses it itself, and gives the editors their citing (`shell.citing`: what @
// searches, where a cited item goes). Its view is drawn by navigation, so it is started before the host has said how
// features stand (`navigation: true`).
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's and Devices' contracts, Vue) and its own
// files; its look is its own (`styles`, from styles.css, every class it draws starting "library-", beside feature-ui's
// common ones). Its host half imports the kit (`/host`, `/workspace`), References' contract and its own files (zod
// built in). packages/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp } from 'vue';
import { contribute, definePage, offer, SHELL_CITING, SHELL_MENUS_2, SHELL_SURFACES_2, SHELL_TABS_2, SHELL_VIEWS } from '@kuraa-writer/page-kit';
import { SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import LibraryView from './LibraryView.vue';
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
import STYLES from './styles.css?inline';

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
    services: [offer(REFERENCE_SERVICE, references)],
    styles: STYLES,
    contributes: [
      // The editors' citing (0177): what @ searches, where a cited item goes.
      contribute(SHELL_CITING, { citing: () => citing(ctx) }),
      // The view's icon is read by a navigation that offers views as icons (0176); the sidebar offers them by name (0190).
      // The person's (0429): the same libraries whichever workspace is open, offered beside the workspaces.
      contribute(SHELL_VIEWS, { id: 'library', label: S.title, icon: ICON, scope: 'person', mount: (element, nav) => drawn(LibraryView, { ctx, nav })(element) }),
      // A PDF of the workspace (0215): Quote, in the bar above a passage selected in it.
      contribute(SHOWN_PLACES, { open: (file) => quoteIn(ctx, file) }),
      // A note edited in place (0177, step 3): in a window over the page, the core's editor of text that is not a file.
      contribute(SHELL_SURFACES_2, {
        id: NOTE_WINDOW,
        label: S.noteWindow,
        place: { layer: 'dialog' },
        mount: (element, surface) => drawn(NoteEditor, { ctx, surface })(element),
      }),
      // Link to a Zotero note… (0177, step 3): from a document's ⋯ menu, an item and one of its notes, or a new note.
      contribute(SHELL_SURFACES_2, {
        id: LINK_WINDOW,
        label: S.linkWindow,
        about: 'document',
        place: { layer: 'dialog' },
        mount: (element, surface) => drawn(LinkDialog, { ctx, surface })(element),
      }),
      // An item, whole, in the main area (0179): its row clicked in the Library.
      contribute(SHELL_TABS_2, { shows: 'page', id: 'item', label: S.itemPage, mount: (element, tab) => drawn(ItemPage, { ctx, tab })(element) }),
      // One of its files, a PDF or an image, in a tab of its own (0185): opened from the item's page, fetched only then.
      contribute(SHELL_TABS_2, { shows: 'page', id: 'file', label: S.filePage, mount: (element, tab) => drawn(FilePage, { ctx, tab })(element) }),
      // A Markdown document linked to a note in Zotero, from its own menu (only where keys are added here).
      contribute(SHELL_MENUS_2, {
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
