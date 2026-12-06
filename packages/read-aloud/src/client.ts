// Reading aloud's page part (0254; 0417 §3): ⌥⌘R, or the document's ⋯ menu (`shell.menus`), reads the open document
// from the cursor (`editor.plugins`); again pauses. A PDF is read from a passage selected in it (Read Aloud, beside the
// selection: `shown.places`). The sentence and the word being said are marked as they are said, a click on a word goes
// there, and the player sits at the page's foot while it reads (`shell.surfaces`, the foot region).
//
// Sealed (0426): it imports only the page's kit, the editor's contract and ProseMirror, and its own files; its look is
// its own (`styles`, from styles.css, every class it draws starting "read-aloud-").
import { createApp } from 'vue';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES, type DocumentHeader } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import type { EditorView } from 'prosemirror-view';
import Player from './Player.vue';
import { FileSurface, reader } from './reader.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

const KEYS = 'Mod-Alt-r';
/** The player's id. */
const PLAYER = 'read-aloud.player';

function read(view: EditorView | null): boolean {
  if (!view) return false;
  reader.toggle(reader.editorSurface(view));
  return true;
}

export const readAloudClient = definePage('read-aloud', (ctx) => {
  /** The open document's header, while the player is shown: its language. */
  let header: (() => DocumentHeader | null) | null = null;
  /** Until it goes out of use: the player is opened and closed only while it is in use. */
  let inUse = true;
  // The system's voices, where the device offers them (0369): a Mac's in the desktop app; and the host's (Kokoro),
  // through this feature's host half, beside them.
  reader.use(ctx.platform('speech'), ctx.route.bind(ctx));
  reader.language = () => {
    const lang = header?.()?.get('lang');
    return typeof lang === 'string' && lang.trim() ? lang.trim() : navigator.language || 'en';
  };
  reader.onError = (e) => {
    const why = e instanceof Error ? e.message : String(e);
    ctx.notify(why === 'no voice' ? S.noVoice : S.failed(why), 'warn');
  };
  reader.onActive = (on) => {
    if (!inUse) return;
    if (on) ctx.window.open(PLAYER);
    else ctx.window.close(PLAYER);
  };
  return {
    // Its look (0426 §3): the sentence and the word being said, and the player.
    styles: STYLES,
    contributes: [
      contribute(SHELL_MENUS, {
        group: S.label,
        commands: [{ id: 'read', label: S.menu, keys: KEYS, about: 'editor', help: S.help }],
        documentMenu: (document) => (document.source ? [] : [{ label: S.menu, keys: KEYS, testid: 'menu-read-aloud', run: () => void read(document.view()) }]),
      }),
      contribute(EDITOR_PLUGINS, {
        open: (document) => ({
          plugins: () => [reader.plugin(document.type)],
          commands: { read: (view) => read(view) },
        }),
      }),
      // A file shown as it is that its view can say what of is read (0254, step 3: a PDF): read from a passage selected.
      contribute(SHOWN_PLACES, {
        open(shown) {
          if (!shown.places.speech) return {};
          const file = new FileSurface(shown.places, shown.layer);
          const forget = reader.fileShown(file);
          return {
            selectionActions: (selection) => [{ label: S.menu, testid: 'read-aloud-selection', run: () => void reader.start(file, selection.from) }],
            stop: forget,
          };
        },
      }),
      contribute(SHELL_SURFACES, {
        id: PLAYER,
        label: S.player,
        place: { region: 'foot' },
        about: 'document',
        shown: true,
        opens: { help: false },
        mount(element, frame) {
          header = () => frame.document?.header() ?? null;
          const app = createApp(Player, { frame });
          app.mount(element);
          return () => {
            app.unmount();
            header = null;
          };
        },
      }),
    ],
    close() {
      reader.stop();
      inUse = false;
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default readAloudClient;
