// The Outline's page part (0089; 0417 §3): a surface over the open document's top left (`shell.surfaces`, the `over`
// layer), opened and closed by its keys (⌥⌘O) or the document's ⋯ menu (`shell.menus`), over the rich view of any
// document whose format lays it out as text (not a line-by-line source file).
//
// Sealed (0426): it imports only what the page shares (the kit, ProseMirror, Vue) and its own files; its look is its own
// (`styles`, from styles.css, every class it draws starting "outline-"). packages/component-test/test/sealed.test.ts
// builds and checks it as a component from elsewhere. It reads the document's headings by its type's meaning
// (`semantics.heading`, outline.ts), over ProseMirror's view (`SurfaceDocument.view()`): `semantics` says what
// ProseMirror's nodes mean, and going to a heading is a selection made there. Its menu is offered by the type's `lines`.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import OutlinePanel from './OutlinePanel.vue';
import { KEYS, S } from './strings.js';
import STYLES from './styles.css?inline';

/** Its surface's id: the feature's own (and so its command's). */
const SURFACE = 'outline';

export const outlinePage = definePage('outline', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: SURFACE,
      label: S.title,
      place: { layer: 'over' },
      about: 'document',
      opens: { keys: KEYS.open },
      mount(element, surface) {
        const app = createApp(OutlinePanel, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS, {
      group: S.helpGroup,
      documentMenu: (document) => (document.type.lines || document.source ? [] : [{ command: SURFACE, testid: 'menu-outline' }]),
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default outlinePage;
