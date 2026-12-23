// The Sites feature's page part (0873): its panel in Settings, on its page in Settings › Components: your sites, and
// the places of the open workspace linked to one.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_SETTINGS } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const SitesSettings = defineAsyncComponent(() => import('./SitesSettings.vue'));

export const sitesClient = definePage('sites', (ctx) => ({
  // Its look (0426 §3): its own classes, each starting "sites-", from styles.css.
  styles: STYLES,
  contributes: [
    contribute(SHELL_SETTINGS, {
      place: 'you',
      label: S.settings,
      mount(element, frame) {
        const app = createApp(SitesSettings, { ctx, keyHere: frame.keyHere });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
}));

// Its manifest's page module (0333): the feature's page part.
export default sitesClient;
