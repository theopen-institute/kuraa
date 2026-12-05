// Quick open's client half (0157): a surface in the shell's dialog layer (0417 §2), opened by its keys (⌘P), listing
// the workspace's files as a few typed letters match them; Enter or a click opens one. After `>` (or opened by ⇧⌘P,
// its command, which opens it with `{ commands: true }`), the commands there are, by name (0192). On a phone's width,
// the whole window.
import { createApp } from 'vue';
import { contribute, defineClientFeature, SHELL_SURFACES } from '@kuraa/feature-kit/client';
import QuickOpen from './QuickOpen.vue';
import { KEYS, S } from './strings.js';

export const quickOpenClient = defineClientFeature({
  id: 'quickopen',
  helpGroup: S.helpGroup,
  commands: [{
    id: 'commands',
    label: S.commands,
    keys: KEYS.commands,
    help: S.commandsHelp,
    run(ctx) {
      ctx.window.open('quickopen', { commands: true });
    },
  }],
  contributes: [contribute(SHELL_SURFACES, {
    id: 'quickopen',
    label: S.title,
    place: { layer: 'dialog' },
    opens: { command: 'open', keys: KEYS.open, help: S.help },
    narrow: 'full',
    mount(element, surface, ctx) {
      const app = createApp(QuickOpen, { ctx, surface });
      app.mount(element);
      return () => app.unmount();
    },
  })],
});

// Its manifest's client module (0333): the feature's client half.
export default quickOpenClient;
