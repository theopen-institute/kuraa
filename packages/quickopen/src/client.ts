// Quick open's client half (0156): a dialog over the page (a panel placed as one), opened by its keys (⌘P), listing
// the workspace's files as a few typed letters match them; Enter or a click opens one.
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import QuickOpen from './QuickOpen.vue';
import { KEYS, S } from './strings.js';

export const quickOpenClient = defineClientFeature({
  id: 'quickopen',
  helpGroup: S.helpGroup,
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
