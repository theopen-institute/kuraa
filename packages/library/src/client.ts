// The Library's client half (0177, step 2): a navigation view (0087), drawn
// where the layout puts views (the sidebar: in the workspaces' menu, 0190; its
// icon for a layout that offers views as icons). It offers the person's reference libraries, reached with their
// own key, to other features' client halves as a service (0298: `library.references`, its contract's), uses it
// itself, and gives the editors their citing (`citing`: what @ searches, where a cited item goes).
import { createApp } from 'vue';
import { defineClientFeature, type NavigationContext } from '@kuraa/feature-kit/client';
import LibraryView from './LibraryView.vue';
import LibrarySettings from './LibrarySettings.vue';
import NoteEditor from './NoteEditor.vue';
import LinkDialog from './LinkDialog.vue';
import ItemPage from './ItemPage.vue';
import FilePage from './FilePage.vue';
import { linkAsked } from './store.js';
import { S } from './strings.js';
import { quoteIn } from './quote.js';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE } from '@kuraa/devices/contract';
import { REFERENCE_SERVICE, type ReferenceService } from './contract.js';
import { referenceService } from './reference-service.js';
import { citing } from './citing.js';

/** Books on a shelf, drawn as files' icons are (thin strokes on a 16 by 16 grid). */
const ICON = { paths: ['M2.75 2.75h2.5v10.5h-2.5z', 'M6.25 2.75h2.5v10.5h-2.5z', 'M9.6 3.4l2.4-.65 2.7 10.1-2.4.65z'] };

// The view's icon is read by a layout that offers views as icons (0176); the sidebar now offers them by name (0190).
const view = {
  id: 'library',
  label: S.title,
  icon: ICON,
  mount(element: HTMLElement, ctx: NavigationContext) {
    const app = createApp(LibraryView, { ctx });
    app.mount(element);
    return () => app.unmount();
  },
};

export const libraryClient = defineClientFeature({
  id: 'library',
  // The person's devices and PDF links too (0251, the Devices feature's since 0298): a PDF sent to a device, its marks written back.
  uses: [REFERENCE_SERVICE, DEVICE_SERVICE, PDF_LINKS_SERVICE, 'platform.save'],
  services: { [REFERENCE_SERVICE]: referenceService },
  citing,
  // Your libraries (0298: the core's before): below each source's key in Settings › Components, and as its own panel.
  settings: {
    you: {
      label: S.settingsYou,
      beside: ['references'],
      mount(element, ctx, at) {
        const app = createApp(LibrarySettings, { ctx, ...(at ? { only: at.component } : {}) });
        app.mount(element);
        return () => app.unmount();
      },
    },
  },
  views: [view],
  // A PDF of the workspace (0215): Quote, in the bar above a passage selected in it.
  shown: (ctx) => quoteIn(ctx),
  // A note edited in place (0177, step 3): in a window over the page, the core's editor of text that is not a file.
  panels: [{
    id: 'note',
    label: S.noteWindow,
    about: 'workspace',
    place: 'dialog',
    help: false,
    mount(element, ctx) {
      const app = createApp(NoteEditor, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }, {
    // Link to a Zotero note… (0177, step 3): from a document's ⋯ menu, an item and one of its notes, or a new note.
    id: 'link',
    label: S.linkWindow,
    about: 'document',
    place: 'dialog',
    help: false,
    mount(element, ctx) {
      const app = createApp(LinkDialog, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  // An item, whole, in the main area (0179): its row clicked in the Library.
  pages: [{
    id: 'item',
    label: S.itemPage,
    mount(element, ctx) {
      const app = createApp(ItemPage, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }, {
    // One of its files, a PDF or an image, in a tab of its own (0185): opened from the item's page, fetched only then.
    id: 'file',
    label: S.filePage,
    mount(element, ctx) {
      const app = createApp(FilePage, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  // A Markdown document linked to a note in Zotero, from its own menu (only where keys are added here).
  documentMenu: (ctx) => (/\.(md|markdown)$/i.test(ctx.path) && ctx.service<ReferenceService>(REFERENCE_SERVICE)
    ? [{
        label: S.linkMenu,
        testid: 'menu-link-note',
        run: () => {
          linkAsked.value = ctx.path;
          ctx.openPanel('link');
        },
      }]
    : []),
});

// Its manifest's client module (0333): the feature's client half.
export default libraryClient;
