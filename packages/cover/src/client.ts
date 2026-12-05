// Header art (0414), the page's half: the band over a document's title (`overTitle`: its picture, Change,
// Reposition, Remove; Add cover offered above the title while it has none), and the picker, a dialog (`panels`:
// Upload, In the workspace, Unsplash). The picker is told which document's band opened it, for what it reaches
// through the band (the document's files, the dialog images are added through).
import { createApp, shallowRef } from 'vue';
import { defineClientFeature, type OverTitleContext } from '@kuraa/feature-kit/client';
import CoverBand from './CoverBand.vue';
import CoverPicker from './CoverPicker.vue';
import { S } from './strings.js';

/** The open document's band, while one is drawn: what the picker adds a cover through. */
export const band = shallowRef<OverTitleContext | null>(null);

export const coverClient = defineClientFeature({
  id: 'cover',
  overTitle: [{
    id: 'art',
    mount(element, ctx) {
      band.value = ctx;
      const app = createApp(CoverBand, { ctx, openPicker: () => ctx.openPanel('picker') });
      app.mount(element);
      return () => {
        app.unmount();
        if (band.value === ctx) band.value = null;
      };
    },
  }],
  panels: [{
    id: 'picker',
    label: S.picker.title,
    about: 'document',
    place: 'dialog',
    help: false,
    mount(element, ctx) {
      const app = createApp(CoverPicker, { ctx, band: () => band.value });
      app.mount(element);
      return () => app.unmount();
    },
  }],
});

export default coverClient;
