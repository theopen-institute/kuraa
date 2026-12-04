// Reading aloud's client half (0254): ⌥⌘R, or the document's ⋯ menu, reads the open document from the cursor;
// again pauses. A PDF is read from a passage selected in it (Read Aloud, beside the selection). The sentence and the
// word being said are marked as they are said, a click on a word goes there, and the player sits at the page's foot
// while it reads.
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext, type FeaturePanelContext, type Json } from '@kuraa/feature-kit/client';
import type { EditorView } from 'prosemirror-view';
import Player from './Player.vue';
import { FileSurface, reader } from './reader.js';
import { S } from './strings.js';

const KEYS = 'Mod-Alt-r';

/** The page's context, for the player's panel. */
let page: FeatureClientContext | null = null;
/** The open document's header, while the player is shown: its language. */
let header: FeaturePanelContext['header'] | null = null;

function read(view: EditorView | null): boolean {
  if (!view) return false;
  reader.toggle(reader.editorSurface(view));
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
  // The system's voices, where the device offers them (0353): a Mac's in the desktop app; else the browser's and the host's.
  uses: ['platform.speech'],
  commands: [{ id: 'read', label: S.menu, keys: KEYS, about: 'editor', help: S.help }],
  documentMenu: (ctx) => (ctx.source ? [] : [{ label: S.menu, keys: KEYS, testid: 'menu-read-aloud', run: () => void read(ctx.view()) }]),
  editor: () => ({
    plugins: () => [reader.plugin()],
    commands: { read: (view) => read(view) },
  }),
  // A file shown as it is that its view can say what of is read (0254, step 3: a PDF): read from a passage selected.
  shown(ctx) {
    if (!ctx.places.speech) return;
    const file = new FileSurface(ctx.places, ctx.layer);
    const forget = reader.fileShown(file);
    return {
      selectionActions: (selection) => [{ label: S.menu, testid: 'read-aloud-selection', run: () => void reader.start(file, selection.from) }],
      stop: forget,
    };
  },
  panels: [{ id: 'player', label: S.player, about: 'document', shown: true, place: 'foot', help: false, mount: mountPlayer }],
  activate(ctx) {
    page = ctx;
    // The host's voices (Kokoro) through this feature's host half, beside the system's.
    reader.use(ctx.platform('speech'), (method, path, body) => ctx.request(method, path, body as Json | undefined));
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

// Its manifest's client module (0333): the feature's client half.
export default readAloudClient;
