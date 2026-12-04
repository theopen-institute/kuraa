// The Devices view's client half (0181, the Devices view): a navigation view
// (0087), in the sidebar's workspaces' menu (0190), with its own icon, and a page (0179) for
// a document of a device's library, opened in a tab of its own. It offers the
// person's devices, paired with their own account, and their PDF links (0251) to
// other features' client halves as services (0298: `devices.devices` and
// `devices.pdf-links`, its contract's), and uses them itself.
import { createApp } from 'vue';
import { defineClientFeature, type NavigationContext } from '@kuraa/feature-kit/client';
import DevicesView from './DevicesView.vue';
import DocumentPage from './DocumentPage.vue';
import DevicesSettings from './DevicesSettings.vue';
import { S } from './strings.js';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE } from './contract.js';
import { deviceService } from './device-service.js';
import { pdfLinkService } from './pdf-link-service.js';

/** A tablet with lines written on it, drawn as files' icons are (thin strokes on a 16 by 16 grid). */
const ICON = { paths: ['M4 1.75h8a1.25 1.25 0 0 1 1.25 1.25v10a1.25 1.25 0 0 1-1.25 1.25h-8a1.25 1.25 0 0 1-1.25-1.25v-10a1.25 1.25 0 0 1 1.25-1.25z', 'M5.5 5h5', 'M5.5 7.5h5', 'M5.5 10h3'] };

export const devicesClient = defineClientFeature({
  id: 'devices',
  // The person's devices, and their PDF links (0251): a PDF here linked to a library's, its marks written there.
  uses: [DEVICE_SERVICE, PDF_LINKS_SERVICE, 'platform.save'],
  services: { [DEVICE_SERVICE]: deviceService, [PDF_LINKS_SERVICE]: pdfLinkService },
  // Your devices (0298: the core's before): below each device's pairing in Settings › Components, and as its own panel.
  settings: {
    you: {
      label: S.settingsYou,
      beside: ['devices'],
      mount(element, ctx, at) {
        const app = createApp(DevicesSettings, { ctx, ...(at ? { only: at.component } : {}) });
        app.mount(element);
        return () => app.unmount();
      },
    },
  },
  views: [{
    id: 'devices',
    label: S.title,
    icon: ICON,
    mount(element: HTMLElement, ctx: NavigationContext) {
      const app = createApp(DevicesView, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  // A document of a device's library, whole, in the main area: its row clicked in the view. Read only then.
  pages: [{
    id: 'document',
    label: S.documentPage,
    mount(element, ctx) {
      const app = createApp(DocumentPage, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});

// Its manifest's client module (0333): the feature's client half.
export default devicesClient;
