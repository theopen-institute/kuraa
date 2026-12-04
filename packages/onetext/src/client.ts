// One text's client half (0148): a folder view, beside the corkboard and the
// outline, offered for every folder: its documents as one text, each written in
// where it stands. Offered for files and folders chosen together in the file
// tree too (0150). Its seams, between one document and the next, take what
// other components offer to do there (`onetext.seams`, 0192).
import { createApp } from 'vue';
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { SEAMS } from './contract.js';
import OneTextView from './OneTextView.vue';
import { S } from './strings.js';

export const oneTextClient = defineClientFeature({
  id: 'onetext',
  provides: [SEAMS],
  folderViews: [{
    id: 'text',
    label: S.view,
    selection: true,
    mount(element, ctx) {
      const app = createApp(OneTextView, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});

// Its manifest's client module (0333): the feature's client half.
export default oneTextClient;
