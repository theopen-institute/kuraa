// Scrivenings' client half (0148): a folder view, beside the corkboard and the
// outline, offered for every folder: its documents as one text, each written in
// where it stands.
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import ScriveningsView from './ScriveningsView.vue';
import { S } from './strings.js';

export const scriveningsClient = defineClientFeature({
  id: 'scrivenings',
  folderViews: [{
    id: 'text',
    label: S.view,
    mount(element, ctx) {
      const app = createApp(ScriveningsView, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});
