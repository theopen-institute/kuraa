// The Devices view's page part (0181, the Devices view; 0417 §3): a navigation view (`shell.views`), in the sidebar's
// person's places beside the workspaces (0429), with its own icon, and a page (`shell.tabs`, 0179) for a document of a device's library,
// opened in a tab of its own. It offers the person's devices, paired with their own account, and their PDF links (0251)
// to other features' page parts as services (0298: `devices.devices` and `devices.pdf-links`, its contract's), and uses
// them itself. Its view is drawn by navigation, so it is started before the host has said how features stand
// (`navigation: true`).
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, offer, SHELL_SETTINGS, SHELL_TABS_2, SHELL_VIEWS } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE } from './contract.js';
import { deviceService } from './device-service.js';
import { pdfLinkService } from './pdf-link-service.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const DevicesView = defineAsyncComponent(() => import('./DevicesView.vue'));
const DocumentPage = defineAsyncComponent(() => import('./DocumentPage.vue'));
const FolderLinksHere = defineAsyncComponent(() => import('./FolderLinksHere.vue'));
const DevicesSettings = defineAsyncComponent(() => import('./DevicesSettings.vue'));

/** A tablet with lines written on it, drawn as files' icons are (thin strokes on a 16 by 16 grid). */
const ICON = { paths: ['M4 1.75h8a1.25 1.25 0 0 1 1.25 1.25v10a1.25 1.25 0 0 1-1.25 1.25h-8a1.25 1.25 0 0 1-1.25-1.25v-10a1.25 1.25 0 0 1 1.25-1.25z', 'M5.5 5h5', 'M5.5 7.5h5', 'M5.5 10h3'] };

export const devicesClient = definePage('devices', (ctx) => ({
  // Its look (0426 §3): its own classes, each starting "devices-", from styles.css.
  styles: STYLES,
  // The person's devices, and their PDF links (0251): a PDF here linked to a library's, its marks written there.
  services: [offer(DEVICE_SERVICE, deviceService(ctx)), offer(PDF_LINKS_SERVICE, pdfLinkService(ctx))],
  contributes: [
    // Your devices (0298: the core's before; 0427 §4: each paired in its provider's row), as its own panel.
    contribute(SHELL_SETTINGS, {
      place: 'you',
      label: S.settingsYou,
      mount(element, frame) {
        const app = createApp(DevicesSettings, { ctx, keyHere: frame.keyHere });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    // The open workspace's folders linked to a tablet's (0465), beside its linked sites (1086).
    contribute(SHELL_SETTINGS, {
      place: 'open-workspace',
      label: S.settingsHere,
      mount(element, frame) {
        // Left out until its part is loaded and says there is something.
        frame.show?.(false);
        element.dataset.waiting = '';
        const app = createApp(FolderLinksHere, { ctx, show: (on: boolean) => {
          delete element.dataset.waiting;
          frame.show?.(on);
        } });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_VIEWS, {
      id: 'devices',
      label: S.title,
      icon: ICON,
      // The person's (0429): the same devices whichever workspace is open, offered beside the workspaces.
      scope: 'person',
      mount(element) {
        const app = createApp(DevicesView, { ctx });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    // A document of a device's library, whole, in the main area: its row clicked in the view. Read only then.
    contribute(SHELL_TABS_2, {
      shows: 'page',
      id: 'document',
      label: S.documentPage,
      mount(element, tab) {
        const app = createApp(DocumentPage, { ctx, tab });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
}), { navigation: true });

// Its manifest's page module (0333): the feature's page part.
export default devicesClient;
