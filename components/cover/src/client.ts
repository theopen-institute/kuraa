// Header art (0414), the page's part (0417 §3): the band over a document's title (`editor.overTitle`: its picture,
// Change, Reposition, Remove; Add cover offered above the title while it has none), and the picker, a dialog
// (`shell.surfaces`, the dialog layer: Upload, In the workspace, Unsplash). The picker is told which document's band
// opened it, for what it reaches through the band (the document's files).
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, the editor's contract, Vue) and its own
// files; its look is its own (`styles`, from styles.css, every class it draws starting "cover-", beside feature-ui's
// common ones). dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It
// reads its document through the band's point (`editor.overTitle`: its path, header, files and who may change it),
// never ProseMirror's view.
import { createApp, defineAsyncComponent, shallowRef } from 'vue';
import { contribute, definePage, SHELL_SURFACES_2 } from '@kuraa-writer/page-kit';
import { EDITOR_OVER_TITLE, type OverTitleDocument } from '@kuraa-writer/editor/contract';
import CoverBand from './CoverBand.vue';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const CoverPicker = defineAsyncComponent(() => import('./CoverPicker.vue'));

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
    contribute(SHELL_SURFACES_2, {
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
  styles: STYLES,
}));

export default coverPage;
