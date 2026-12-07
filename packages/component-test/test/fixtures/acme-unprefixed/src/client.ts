// Its page part, its class names not kept apart (0426 §3): it draws classes anyone might (Panel.vue), and its styles
// reach what others draw.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SURFACES_2 } from '@kuraa-writer/page-kit';
import Panel from './Panel.vue';
import STYLES from './styles.css?inline';

export default definePage('acme.unprefixed', () => ({
  contributes: [
    contribute(SHELL_SURFACES_2, {
      id: 'acme.unprefixed',
      label: 'Unprefixed',
      place: { region: 'side' },
      mount: (element) => {
        const app = createApp(Panel, { kind: 'plain' });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
  styles: STYLES,
}));
