// Its page part: a surface beside the document (Panel.vue), which clears the device's notifications (platform.notify
// 1.1).
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import Panel from './Panel.vue';

export default definePage('acme.versions', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: 'acme.versions',
      label: 'Versions',
      place: { region: 'side' },
      mount: (element) => {
        const app = createApp(Panel, { ctx });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
}));
