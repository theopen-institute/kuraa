// Side by side's client half (0178): a pane beside the main area (a panel in the `beside` place), a document in it
// written in as the open one is (the core's own editor, `mountEditor`). Shown or put away by its keys (⌥⌘B); a
// document put in it by Open beside, on a file's menu or the open document's ⋯ menu, by dragging one there from the
// file tree, or chosen in it by a few letters of its title.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext } from '@kuraa/feature-kit/client';
import BesidePane from './BesidePane.vue';
import { asked } from './state.js';
import { KEYS, S } from './strings.js';

/** Whether a file can be shown beside: one of a type that opens, where this app can draw a document's editor. */
export const canShow = (ctx: FeatureClientContext, path: string): boolean => !!ctx.mountEditor && !path.endsWith('/') && !!ctx.typeOf(path);

/** A document shown beside: the pane opened (or asked again, open already), and told which. */
function openBeside(ctx: FeatureClientContext, path: string) {
  asked.path = path;
  ctx.openPanel('pane');
}

export const besideClient = defineClientFeature({
  id: 'beside',
  panels: [{
    id: 'pane',
    label: S.pane,
    about: 'workspace',
    place: 'beside',
    keys: KEYS.pane,
    help: S.help,
    mount(element, ctx) {
      const app = createApp(BesidePane, { ctx });
      app.mount(element);
      return () => app.unmount();
    },
  }],
  fileMenu: (path, ctx) => (canShow(ctx, path) ? [{ label: S.openBeside, testid: 'context:open-beside', run: () => openBeside(ctx, path) }] : []),
  // The open document beside itself too: two places in one long text.
  documentMenu: (ctx) => (canShow(ctx, ctx.path) ? [{ label: S.openBeside, testid: 'menu-open-beside', run: () => openBeside(ctx, ctx.path) }] : []),
});
