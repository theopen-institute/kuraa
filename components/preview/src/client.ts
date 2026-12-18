// Preview's page part (0089; 0417 §3): Export, a dialog over the page (`shell.surfaces`, the dialog layer: not a
// panel kept open while writing, 0816), opened by its keys (⇧⌘R), which render the document again while it is open;
// and by Export… on the document's ⋯ menu (`shell.menus`), its one item there, which renders it too and puts the focus
// on its formats to export as (PDF, Word, HTML, EPUB) (0100, 0114). Offered for documents laid out as text (not
// line-by-line source files).
//
// Sealed (0426): it imports only what the page shares (the kit, the devices' contract, Vue) and its own files; its look
// is its own (`styles`, from styles.css, every class it draws starting "preview-", beside feature-ui's common ones).
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It reads no document's
// text: the host renders the document as its file has it, and the panel follows where it is written
// (`SurfaceDocument.sync()`).
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2 } from '@kuraa-writer/page-kit';
import { KEYS, S } from './strings.js';
import { askExport } from './exporting.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const PreviewPanel = defineAsyncComponent(() => import('./PreviewPanel.vue'));

/** Its surface's id: the feature's own (and so its command's). */
const SURFACE = 'preview';

export const previewPage = definePage('preview', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES_2, {
      id: SURFACE,
      label: S.title,
      place: { layer: 'dialog' },
      narrow: 'full',
      about: 'document',
      opens: { keys: KEYS.open, toggle: false },
      mount(element, surface) {
        const app = createApp(PreviewPanel, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS_2, {
      group: S.helpGroup,
      // Export… on the ⋯ menu only: the palette has the panel once, as Export (⇧⌘R), not a second command opening it.
      documentMenu: (document) => (document.type.lines ? [] : [{
        label: S.exportMenu,
        testid: 'menu-export',
        run() {
          askExport();
          ctx.window.open(SURFACE);
        },
      }]),
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default previewPage;
