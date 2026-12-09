// Shapes (docs/decisions/0586-shapes.md), the page half: under an open document's title, the fields its shapes put
// there, each edited as its type says, and what the document lacks of them, each with a way to put it right
// (./ShapeLine.vue). Its host half lists the shapes and the documents a link may name (./index.ts).
import { createApp } from 'vue';
import { definePage, contribute } from '@kuraa-writer/page-kit';
import { EDITOR_UNDER_TITLE } from '@kuraa-writer/editor/contract';
import ShapeLine from './ShapeLine.vue';
import { forget, load } from './store.js';
import STYLES from './styles.css?inline';

export const shapesPage = definePage('shapes', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      contribute(EDITOR_UNDER_TITLE, {
        id: 'shape',
        // A document whose type says what its nodes mean and has a header: whether a shape applies is known once drawn,
        // and one with none takes no room.
        shows: (path) => !!ctx.files.typeOf(path)?.semantics && !!ctx.files.typeOf(path)?.header,
        mount(element, document) {
          const app = createApp(ShapeLine, { ctx, document });
          app.mount(element);
          return () => app.unmount();
        },
      }),
    ],
    styles: STYLES,
  };
});

// Its manifest's page module (0333): the page part, as a component from elsewhere gives one.
export default shapesPage;
