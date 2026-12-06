// The Outline's page part (0089; 0417 §3): a surface over the open document's top left (`shell.surfaces`, the `over`
// layer), opened and closed by its keys (⌥⌘O) or the document's ⋯ menu (`shell.menus`), over the rich view of any
// document whose format lays it out as text (not a line-by-line source file).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import OutlinePanel from './OutlinePanel.vue';
import { KEYS, S } from './strings.js';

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
      documentMenu: (document) => (document.type.editor?.layout || document.source ? [] : [{ command: SURFACE, testid: 'menu-outline' }]),
    }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default outlinePage;
