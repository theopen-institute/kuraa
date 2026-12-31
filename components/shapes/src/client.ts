// Shapes (docs/decisions/0586-shapes.md), the page half: under an open document's title, the fields its shapes put
// there, each edited as its type says, and what the document lacks of them, each with a way to put it right
// (./ShapeLine.vue); in the text, what its shapes keep guarded, cues, and its answers drawn as inputs (./editor.ts).
// The page of shapes, the components' and the workspace's own (./ShapesPage.vue), shown from Settings and from a
// document's kind (1009). Its host half
// lists the shapes and the documents a link may name (./index.ts).
import { createApp, defineAsyncComponent, type Component } from 'vue';
import { definePage, contribute, SHELL_MENUS_2, SHELL_SETTINGS, SHELL_TABS_2 } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS, EDITOR_UNDER_TITLE } from '@kuraa-writer/editor/contract';
import ShapeLine from './ShapeLine.vue';
import { shapesEditor } from './editor.js';
import { forget, load } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const ShapesPage = defineAsyncComponent(() => import('./ShapesPage.vue'));

/** The page of shapes' id, as `showPage` names it. */
export const SHAPES_PAGE = 'shapes';

/** An item's keys (1137), as other programs move a line of a list: ⌃⌘↑ and ⌃⌘↓ on a Mac, Alt+Shift+↑ and ↓ elsewhere. */
const ITEM_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Ctrl-Mod' : 'Alt-Shift';

function drawn(view: Component, props: Record<string, unknown>, element: HTMLElement): () => void {
  const app = createApp(view, props);
  app.mount(element);
  return () => app.unmount();
}

export const shapesPage = definePage('shapes', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  const showShapes = () => ctx.window.showPage(SHAPES_PAGE, null);
  return {
    contributes: [
      contribute(EDITOR_UNDER_TITLE, {
        id: 'shape',
        // A document whose type says what its nodes mean and has a header: whether a shape applies is known once drawn,
        // and one with none takes no room.
        shows: (path) => !!ctx.files.typeOf(path)?.semantics && !!ctx.files.typeOf(path)?.header,
        mount: (element, document) => drawn(ShapeLine, { ctx, document, showShapes }, element),
      }),
      contribute(SHELL_MENUS_2, {
        group: S.helpGroup,
        commands: [
          { id: 'item-up', label: S.itemUp, keys: `${ITEM_KEYS}-ArrowUp`, about: 'editor', help: S.itemUpHelp },
          { id: 'item-down', label: S.itemDown, keys: `${ITEM_KEYS}-ArrowDown`, about: 'editor', help: S.itemDownHelp },
        ],
      }),
      // In the text: kept as the shape's guard says, cues where something is missing, answers drawn as inputs (0586 §7).
      contribute(EDITOR_PLUGINS, { open: (document) => shapesEditor(ctx, document) }),
      // The page of them (step 4), shown from the component's own line in Settings › Components.
      contribute(SHELL_TABS_2, { shows: 'page', id: SHAPES_PAGE, label: S.pageLabel, mount: (element) => drawn(ShapesPage, { ctx }, element) }),
      contribute(SHELL_SETTINGS, {
        place: 'workspace',
        label: S.pageLabel,
        inline: true,
        mount(element) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'shapes-show';
          button.dataset.testid = 'shapes-show';
          button.textContent = S.showPage;
          button.addEventListener('click', showShapes);
          element.append(button);
          return () => button.remove();
        },
      }),
    ],
    styles: STYLES,
  };
});

// Its manifest's page module (0333): the page part, as a component from elsewhere gives one.
export default shapesPage;
