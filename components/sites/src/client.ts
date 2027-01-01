// The Sites feature's page part (0873): with your sites in Settings › Connections, a new workspace for one; and in
// Settings › Workspace, the places of the open workspace linked to one (1086).
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_SETTINGS } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const SitesSettings = defineAsyncComponent(() => import('./SitesSettings.vue'));
const YourSites = defineAsyncComponent(() => import('./YourSites.vue'));

export const sitesClient = definePage('sites', (ctx) => ({
  // Its look (0426 §3): its own classes, each starting "sites-", from styles.css.
  styles: STYLES,
  contributes: [
    contribute(SHELL_SETTINGS, {
      place: 'you',
      label: S.settings,
      mount(element) {
        const app = createApp(YourSites, { ctx });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_SETTINGS, {
      place: 'open-workspace',
      label: S.settingsHere,
      mount(element, frame) {
        // Left out until its part is loaded and says there is something.
        frame.show?.(false);
        element.dataset.waiting = '';
        const app = createApp(SitesSettings, { ctx, show: (on: boolean) => {
          delete element.dataset.waiting;
          frame.show?.(on);
        } });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default sitesClient;
