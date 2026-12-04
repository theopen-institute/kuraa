// Quick open's client half (0157): a dialog over the page (a panel placed as one), opened by its keys (⌘P), listing
// the workspace's files as a few typed letters match them; Enter or a click opens one. After `>` (or opened by ⇧⌘P),
// the commands there are, by name (0192).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import QuickOpen from './QuickOpen.vue';
import { asked } from './ask.js';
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
      asked.commands = true;
      ctx.openPanel('open');
    },
  }],
  panels: [{
    id: 'open',
    label: S.title,
    about: 'workspace',
    place: 'dialog',
    keys: KEYS.open,
    help: S.help,
    mount(element, ctx) {
      const app = createApp(QuickOpen, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});

// Its manifest's client module (0333): the feature's client half.
export default quickOpenClient;
