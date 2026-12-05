// Its page half: a panel (Panel.vue), which clears the device's notifications (platform.notify 1.1), and asks for
// the window's confirmation as it closes (feature 4.22).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import Panel from './Panel.vue';

export default defineClientFeature({
  id: 'acme.versions',
  panels: [{
    id: 'versions',
    label: 'Versions',
    about: 'workspace',
    mount: (element, ctx) => {
      const app = createApp(Panel, { ctx });
      app.mount(element);
      return () => {
        void ctx.window.confirm('Close Versions?');
        app.unmount();
      };
    },
  }],
});
