// Its page part: a surface beside the document (Panel.vue), its look its own (styles.css, every class it draws starting
// "acme-styled-", 0426 §3), with feature-ui's common `sr-only`.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import Panel from './Panel.vue';
import STYLES from './styles.css?inline';

export default definePage('acme.styled', () => ({
  contributes: [
    contribute(SHELL_SURFACES, {
      id: 'acme.styled',
      label: 'Styled',
      place: { region: 'side' },
      mount: (element) => {
        const app = createApp(Panel);
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
  styles: STYLES,
}));
