// The inspector's page part (0210; 0417 §3): its column, a surface in the shell's `side` region at the right edge, open
// until closed and remembered on the device; its point, `inspector.sections`, which components contribute sections to;
// and its own sections: the document's notes and the workspace's (each a document of its own, edited live where it is,
// by the core's editor: `editor.embed`), and its history.
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, the editor's contract, Vue) and its own
// files; its look is its own (`styles`, from styles.css, every class it draws starting "inspector-"). Its sections'
// shared look (`inspector-field`, `inspector-quiet`, `inspector-link`) is its own sections'; a sealed component's
// section draws its own classes. packages/component-test/test/sealed.test.ts builds and checks it as a component from
// elsewhere. It reads the open document as its surface is given it (`SurfaceDocument`: path, header, when it was
// saved), never ProseMirror's view itself: it hands its sections the view (`InspectorHere.view`, inspector.sections
// 1.0) for those that count in it.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import InspectorPanel from './InspectorPanel.vue';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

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
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default inspectorClient;
