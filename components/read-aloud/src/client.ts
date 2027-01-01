// Reading aloud's page part (0254; 0417 §3): ⌥⌘R, or the document's ⋯ menu (`shell.menus`), reads the open document
// from the cursor (`editor.plugins`); again pauses. A PDF is read from a passage selected in it, or from its beginning by
// its ⋯ menu (1147: `shown.places`). The sentence and the word being said are marked as they are said, and the player sits at
// the page's foot while it reads (`shell.surfaces`, the foot region). In a document the cursor and the reading are apart
// (0692): a click puts the cursor, ⌥-click moves the reading, and so do Read from the cursor (the player) and Read from
// here (beside a selection, while it reads); in a PDF a click on a word moves the reading. Which voices the player lists
// is its setting for you (0721), on its page in Settings › Components.
//
// Sealed (0426): it imports only the page's kit, the editor's contract and ProseMirror, and its own files; its look is
// its own (`styles`, from styles.css, every class it draws starting "read-aloud-").
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SETTINGS, SHELL_SURFACES_2, type OpenDocumentFields } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS, SHOWN_PLACES } from '@kuraa-writer/editor/contract';
import type { EditorView } from 'prosemirror-view';
import { readListing } from './listing.js';
import { FileSurface, reader } from './reader.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const Player = defineAsyncComponent(() => import('./Player.vue'));
const VoicesSettings = defineAsyncComponent(() => import('./VoicesSettings.vue'));

const KEYS = 'Mod-Alt-r';
const CURSOR_KEYS = 'Mod-Alt-Shift-r';
/** The player's id. */
const PLAYER = 'read-aloud.player';

function read(view: EditorView | null): boolean {
  if (!view) return false;
  reader.toggle(reader.editorSurface(view));
  return true;
}

/** Read from the cursor (1111): the reading moved there, or begun there where this document is not read. */
function fromCursor(view: EditorView | null): boolean {
  if (!view) return false;
  if (reader.readsIn(view)) reader.fromCursor();
  else read(view);
  return true;
}

export const readAloudClient = definePage('read-aloud', (ctx) => {
  /** The open document's header, while the player is shown: its language and its title. */
  let header: (() => OpenDocumentFields | null) | null = null;
  /** The open document's path, while the player is shown: its name, where it has no title. */
  let path: (() => string | null) | null = null;
  /** Until it goes out of use: the player is opened and closed only while it is in use. */
  let inUse = true;
  // The system's voices, where the device offers them (0369): a Mac's in the desktop app; and the host's (Kokoro),
  // through this feature's host half, beside them.
  reader.use(ctx.platform('speech'), ctx.route.bind(ctx));
  reader.language = () => {
    const lang = header?.()?.get('lang');
    return typeof lang === 'string' && lang.trim() ? lang.trim() : navigator.language || 'en';
  };
  // What the lock screen and Control Center call what the app's player reads (0695): the document's title, else its name.
  reader.title = () => {
    const title = header?.()?.get('title');
    if (typeof title === 'string' && title.trim()) return title.trim();
    const name = path?.()?.split('/').pop()?.replace(/\.[^.]+$/, '');
    return name || document.title;
  };
  reader.onError = (e) => {
    const why = e instanceof Error ? e.message : String(e);
    ctx.notify(why === 'no voice' ? S.noVoice : S.failed(why), 'warn');
  };
  // Which voices the player lists (0721): read aloud's setting for you, as it is here (this device's, else yours).
  reader.setListing(readListing(ctx.you.get()));
  const unlisten = ctx.you.onChanged((settings) => reader.setListing(readListing(settings)));
  reader.onActive = (on) => {
    if (!inUse) return;
    if (on) ctx.window.open(PLAYER);
    else ctx.window.close(PLAYER);
  };
  return {
    // Its look (0426 §3): the sentence and the word being said, and the player.
    styles: STYLES,
    contributes: [
      contribute(SHELL_MENUS_2, {
        group: S.label,
        commands: [
          { id: 'read', label: S.menu, keys: KEYS, about: 'editor', help: S.help },
          { id: 'from-cursor', label: S.fromCursor, keys: CURSOR_KEYS, about: 'editor', help: S.fromCursorHelp },
        ],
        documentMenu: (document) => (document.source ? [] : [{ label: S.menu, keys: KEYS, testid: 'menu-read-aloud', run: () => void read(document.view()) }]),
      }),
      contribute(EDITOR_PLUGINS, {
        open: (document) => ({
          plugins: () => [reader.plugin(document.type)],
          commands: { read: (view) => read(view), 'from-cursor': (view) => fromCursor(view) },
          // While this document is read: the reading moved to the selection's start (0692; on a phone, a word held).
          selectionActions: (view) => (reader.readsIn(view) ? [{ label: S.fromHere, testid: 'read-aloud-from-here', run: () => reader.fromCursor() }] : []),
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
            menu: () => [{ label: S.menu, testid: 'menu-read-aloud', run: () => reader.toggle(file) }],
            stop: forget,
          };
        },
      }),
      // Which voices the player lists (0721): yours, and otherwise on this device, whose voices are its own.
      contribute(SHELL_SETTINGS, {
        place: 'you',
        label: S.list.label,
        varies: ['device'],
        mount(element, frame) {
          const app = createApp(VoicesSettings, { you: frame.you ?? ctx.you });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_SURFACES_2, {
        id: PLAYER,
        label: S.player,
        place: { region: 'foot' },
        about: 'document',
        shown: true,
        mount(element, frame) {
          header = () => frame.document?.header() ?? null;
          path = () => frame.document?.path() ?? null;
          const app = createApp(Player, { frame, chooseVoices: () => ctx.window.openSettings({ section: 'components', kind: 'features', id: ctx.status().id }) });
          app.mount(element);
          return () => {
            app.unmount();
            header = null;
            path = null;
          };
        },
      }),
    ],
    close() {
      unlisten();
      reader.stop();
      inUse = false;
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default readAloudClient;
