// Header art (0414), the page's part (0417 §3): the band over a document's title (`editor.overTitle`: its picture,
// Change, Reposition, Remove; Add cover offered above the title while it has none), and the picker, a dialog
// (`shell.surfaces`, the dialog layer: Upload, In the workspace, Unsplash). The picker is told which document's band
// opened it, for what it reaches through the band (the document's files).
import { createApp, shallowRef } from 'vue';
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import { EDITOR_OVER_TITLE, type OverTitleDocument } from '@kuraa-writer/editor/contract';
import CoverBand from './CoverBand.vue';
import CoverPicker from './CoverPicker.vue';
import { S } from './strings.js';

/** The open document's band, while one is drawn: what the picker adds a cover through. */
export const band = shallowRef<OverTitleDocument | null>(null);

/** The picker's surface id. */
const PICKER = 'cover.picker';

export const coverPage = definePage('cover', (ctx) => ({
  contributes: [
    contribute(EDITOR_OVER_TITLE, {
      id: 'art',
      mount(element, doc) {
        band.value = doc;
        const app = createApp(CoverBand, { ctx, doc, openPicker: () => ctx.window.open(PICKER) });
        app.mount(element);
        return () => {
          app.unmount();
          if (band.value === doc) band.value = null;
        };
      },
    }),
    contribute(SHELL_SURFACES, {
      id: PICKER,
      label: S.picker.title,
      place: { layer: 'dialog' },
      about: 'document',
      opens: { help: false },
      mount(element, surface) {
        const app = createApp(CoverPicker, { ctx, surface, band: () => band.value });
        app.mount(element);
        return () => app.unmount();
      },
    }),
  ],
}));

export default coverPage;
