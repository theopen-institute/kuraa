// The inspector's page part (0210; 0417 §3): its column, a surface in the shell's `side` region at the right edge, open
// until closed and remembered on the device; its point, `inspector.sections`, which components contribute sections to;
// and its own sections: the document's notes and the workspace's (each a document of its own, edited live where it is,
// by the core's editor: `editor.embed`), and its history.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import InspectorPanel from './InspectorPanel.vue';
import { S } from './strings.js';

// (⌥⌘I is R Markdown's New R chunk; ⇧⌘I, the browser's developer tools on Windows and Linux.)
const KEYS = 'Mod-Alt-Shift-i';

export const inspectorClient = definePage('inspector', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: 'inspector',
      label: S.label,
      place: { region: 'side' },
      opens: { keys: KEYS, help: S.help },
      mount(element, surface) {
        if (!surface.document) return;
        const app = createApp(InspectorPanel, { ctx, doc: surface.document });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    // In the document's ⋯ menu, under Show (its surface's command: `inspector`).
    contribute(SHELL_MENUS, { documentMenu: () => [{ command: 'inspector', testid: 'menu-inspector' }] }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default inspectorClient;
