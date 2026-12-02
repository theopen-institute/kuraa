// Reading aloud's client half (0254): ⌥⌘R, or the document's ⋯ menu, reads the open document from the cursor;
// again pauses. The sentence and the word being said are marked as they are said (the editor plugin), a click on
// a word goes there, and the player sits at the page's foot while it reads.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext, type FeaturePanelContext } from '@kuraa/feature-kit/client';
import type { EditorView } from 'prosemirror-view';
import Player from './Player.vue';
import { reader } from './reader.js';
import { S } from './strings.js';

const KEYS = 'Mod-Alt-r';

/** The page's context, for the player's panel. */
let page: FeatureClientContext | null = null;
/** The open document's header, while the player is shown: its language. */
let header: FeaturePanelContext['header'] | null = null;

function read(view: EditorView | null): boolean {
  if (!view) return false;
  reader.toggle(view);
  return true;
}

function mountPlayer(el: HTMLElement, ctx: FeaturePanelContext): () => void {
  header = () => ctx.header();
  const app = createApp(Player, { ctx });
  app.mount(el);
  return () => {
    app.unmount();
    header = null;
  };
}

export const readAloudClient = defineClientFeature({
  id: 'read-aloud',
  helpGroup: S.label,
  commands: [{ id: 'read', label: S.menu, keys: KEYS, about: 'editor', help: S.help }],
  documentMenu: (ctx) => (ctx.source ? [] : [{ label: S.menu, keys: KEYS, testid: 'menu-read-aloud', run: () => void read(ctx.view()) }]),
  editor: () => ({
    plugins: () => [reader.plugin()],
    commands: { read: (view) => read(view) },
  }),
  panels: [{ id: 'player', label: S.player, about: 'document', place: 'foot', help: false, mount: mountPlayer }],
  activate(ctx) {
    page = ctx;
    reader.use(ctx.systemSpeech());
    reader.language = () => {
      const lang = header?.()?.get('lang');
      return typeof lang === 'string' && lang.trim() ? lang.trim() : navigator.language || 'en';
    };
    reader.onError = (e) => {
      const why = e instanceof Error ? e.message : String(e);
      ctx.notify(why === 'no voice' ? S.noVoice : S.failed(why), 'warn');
    };
    reader.onActive = (on) => (on ? page?.openPanel('player') : page?.closePanel('player'));
    return () => {
      reader.stop();
      page = null;
    };
  },
});
