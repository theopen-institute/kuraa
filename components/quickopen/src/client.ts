// Quick open's page part (0157; 0417 §3): a surface in the shell's dialog layer (0417 §2), opened by its keys (⌘P),
// listing the workspace's files as a few typed letters match them; Enter or a click opens one. After `>` (or opened by
// ⇧⌘P, its command, which opens it with `{ commands: true }`), the commands there are, by name (0192); after `#`, the
// open document's headings (0157). On a phone's width, the whole window.
//
// Sealed (0426): it imports only what the page shares (the kit, feature-ui, Vue) and its own files; its look is its own
// (`styles`, from styles.css, every class it draws starting "quickopen-"). dev/tools/component-test/test/sealed.test.ts
// builds and checks it as a component from elsewhere.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2 } from '@kuraa-writer/page-kit';
import QuickOpen from './QuickOpen.vue';
import { KEYS, S } from './strings.js';
import STYLES from './styles.css?inline';

export const quickOpenClient = definePage('quickopen', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS_2, {
      group: S.helpGroup,
      commands: [{
        id: 'commands',
        label: S.commands,
        keys: KEYS.commands,
        help: S.commandsHelp,
        run() {
          ctx.window.open('quickopen', { commands: true });
        },
      }],
    }),
    contribute(SHELL_SURFACES_2, {
      id: 'quickopen',
      label: S.title,
      place: { layer: 'dialog' },
      opens: { command: 'open', keys: KEYS.open, help: S.help },
      narrow: 'full',
      mount(element, surface) {
        const app = createApp(QuickOpen, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default quickOpenClient;
