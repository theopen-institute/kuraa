// The Devices view's client half (0181, the Devices view): a navigation view
// (0087), in the sidebar's workspaces' menu (0190), with its own icon, and a page (0179) for
// a document of a device's library, opened in a tab of its own. It asks the
// core's devices (`uses: ['devices']`), which are the person's own, paired with
// their own account.
import { createApp } from 'vue';
import { defineClientFeature, type NavigationContext } from '@kuraa/feature-kit/client';
import DevicesView from './DevicesView.vue';
import DocumentPage from './DocumentPage.vue';
import { S } from './strings.js';

/** A tablet with lines written on it, drawn as files' icons are (thin strokes on a 16 by 16 grid). */
const ICON = { paths: ['M4 1.75h8a1.25 1.25 0 0 1 1.25 1.25v10a1.25 1.25 0 0 1-1.25 1.25h-8a1.25 1.25 0 0 1-1.25-1.25v-10a1.25 1.25 0 0 1 1.25-1.25z', 'M5.5 5h5', 'M5.5 7.5h5', 'M5.5 10h3'] };

export const devicesClient = defineClientFeature({
  id: 'devices',
  // And the person's PDF links (0251): a PDF here linked to a library's, its marks written there.
  uses: ['devices', 'pdfLinks'],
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
