// Its page half: a panel (Panel.vue), which clears the device's notifications (platform.notify 1.1).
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
      return () => app.unmount();
    },
  }],
});
