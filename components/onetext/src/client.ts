// One text's page part (0148; 0417 §3): a folder view, beside the corkboard and the outline, offered for every folder
// (`shell.tabs`): its documents as one text, each written in where it stands, by the core's editor (`editor.embed`).
// Offered for files and folders chosen together in the file tree too (0150). Its seams, between one document and the
// next, take what other components offer to do there (`onetext.seams`, 0192).
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`'s order, the editor's contract, Vue) and
// its own files; its look is its own (`styles`, from styles.css, every class it draws starting "onetext-").
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere. It reads a document's
// header by its type's meaning (`header.block`), and ProseMirror's view of each embedded editor only for the arrow keys
// that go on from one document into the next (where its text ends, a view's own question).
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_TABS_2 } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const OneTextView = defineAsyncComponent(() => import('./OneTextView.vue'));

export const oneTextClient = definePage('onetext', (ctx) => ({
  contributes: [contribute(SHELL_TABS_2, {
    shows: 'folder',
    id: 'text',
    label: S.view,
    selection: true,
    mount(element, tab) {
      const app = createApp(OneTextView, { ctx, tab });
      app.mount(element);
      return () => app.unmount();
    },
  })],
  styles: STYLES,
}));

// Its manifest's page module (0333): the feature's page part.
export default oneTextClient;
