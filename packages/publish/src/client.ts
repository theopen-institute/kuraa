// Publish's page part (0328; 0417 §3): Publish… in the open document's menu (`shell.menus`), where the workspace is
// shared through a server, opening the Publish dialog (0268) over the page (`shell.surfaces`, the dialog layer).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import PublishDialog from './PublishDialog.vue';
import { S } from './strings.js';

/** Its surface's id: the feature's own. */
const SURFACE = 'publish';

export const publishPage = definePage('publish', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: SURFACE,
      label: S.label,
      place: { layer: 'dialog' },
      about: 'document',
      opens: { help: false },
      mount(element, surface) {
        const app = createApp(PublishDialog, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS, {
      documentMenu: () => (ctx.service('kuraa.publications').offered() ? [{ label: S.menu, testid: 'menu-publish', run: () => ctx.window.open(SURFACE) }] : []),
    }),
  ],
}));

export const clients = { publish: publishPage };

// Its manifest's page module (0333): the feature's page part.
export default publishPage;
