// Preview's page part (0089; 0417 §3): a surface beside the document (`shell.surfaces`), Export, opened by its keys
// (⇧⌘R), which render the document again while it is open; and by Export… on the document's ⋯ menu (`shell.menus`),
// its one item there, which renders it too and puts the focus on its formats to export as (PDF, Word, HTML, EPUB)
// (0100, 0114). Offered for documents laid out as text (not line-by-line source files).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import PreviewPanel from './PreviewPanel.vue';
import { KEYS, S } from './strings.js';
import { askExport } from './exporting.js';

/** Its surface's id: the feature's own (and so its command's). */
const SURFACE = 'preview';

export const previewPage = definePage('preview', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: SURFACE,
      label: S.title,
      place: { region: 'beside' },
      about: 'document',
      opens: { keys: KEYS.open, toggle: false },
      mount(element, surface) {
        const app = createApp(PreviewPanel, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS, {
      group: S.helpGroup,
      commands: [{
        id: 'export',
        label: S.exportMenu,
        about: 'document',
        help: false,
        run() {
          askExport();
          ctx.window.open(SURFACE);
        },
      }],
      documentMenu: (document) => (document.type.editor?.layout ? [] : [{ command: 'export', testid: 'menu-export' }]),
    }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default previewPage;
