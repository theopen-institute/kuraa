// Publish's client half (0328): Publish… in the open document's menu, where the workspace is shared through a server,
// opening the Publish dialog (0268) over the page.
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import PublishDialog from './PublishDialog.vue';
import { S } from './strings.js';

const PANEL = 'publish';

export const publishClient = defineClientFeature({
  id: 'publish',
  uses: ['publications', 'platform.share', 'platform.open'],
  panels: [{
    id: PANEL,
    label: S.label,
    about: 'document',
    place: 'dialog',
    help: false,
    mount(element, ctx) {
      const app = createApp(PublishDialog, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  documentMenu: (ctx) => (ctx.host.publications.offered() ? [{ label: S.menu, testid: 'menu-publish', run: () => ctx.openPanel(PANEL) }] : []),
});

export const clients = { publish: publishClient };

// Its manifest's client module (0333): the feature's client half.
export default publishClient;
