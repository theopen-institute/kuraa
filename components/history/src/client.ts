// History's page part (0317; 0417 §3): its surface beside the document (`shell.surfaces`), staying while a version is
// shown in the document's place (`versions`), and Save version… in the document's menu (`shell.menus`), by name, as you.
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files; its look is its own (`styles`,
// from styles.css, every class it draws starting "history-"). dev/tools/component-test/test/sealed.test.ts builds and
// checks it as a component from elsewhere.
import { createApp } from 'vue';
import { KURAA_DOCUMENTS, contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2, type PageContext } from '@kuraa-writer/page-kit';
import HistoryPanel from './HistoryPanel.vue';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

/** Its surface's id: the feature's own (and so its command's). */
const SURFACE = 'history';
const SAVE = 'save-version';

/** Keep the document as it is now as a version, by a name asked for (its title and today's date, to start with). */
async function saveVersion(ctx: PageContext, path: string) {
  const file = ctx.files.list().find((f) => f.path === path);
  const title = file?.title || file?.called || path.slice(path.lastIndexOf('/') + 1);
  const name = (await ctx.window.ask(S.namePrompt, S.defaultName(title), S.save))?.trim();
  if (!name) return;
  try {
    await ctx.service(KURAA_DOCUMENTS).saveVersion(path, name);
    // About this document: gone when another is opened, as the core's was (0136).
    ctx.notify(S.savedVersion(name), 'info', { document: true });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}

export const historyPage = definePage('history', (ctx) => ({
  contributes: [
    contribute(SHELL_SURFACES_2, {
      id: SURFACE,
      label: S.title,
      place: { region: 'beside' },
      about: 'document',
      versions: true,
      // A PDF's, a picture's, a Word file's too (1160).
      shown: true,
      opens: {},
      mount(element, surface) {
        const app = createApp(HistoryPanel, { ctx, surface });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    contribute(SHELL_MENUS_2, {
      commands: [{ id: SAVE, label: S.saveVersion, about: 'document', run: (doc) => void (doc && saveVersion(ctx, doc.path)) }],
      documentMenu: () => [{ command: SURFACE, testid: 'menu-history' }, { command: SAVE, testid: 'menu-save-version' }],
      shownMenu: () => [{ command: SURFACE, testid: 'menu-history' }],
    }),
  ],
  styles: STYLES,
}));

export const clients = { history: historyPage };

// Its manifest's page module (0333): the feature's page part.
export default historyPage;
