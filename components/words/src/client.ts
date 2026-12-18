// Word counts' page part (0094; in the inspector, 0210; 0417 §3): at the foot of the document's ⋯ menu
// (`editor.footer`), below when it was saved, its words and your total today (net, every document), counted as the
// menu opens; clicking it opens the Words panel (`shell.surfaces`, beside the document), for the targets and the days
// before. The document's words and target in the inspector (`inspector.sections`). Today's words come from the
// history: asked as it comes into use, every minute, and as the menu opens.
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, the editor's and the inspector's
// contracts, Vue) and its own files; its look is its own (`styles`, from styles.css, every class it draws starting
// "words-", beside feature-ui's common ones). dev/tools/component-test/test/sealed.test.ts builds and checks it as a
// component from elsewhere. The panel reads the open document's common reads (`OpenDocument`: path, header, and its
// text where its surface has no ProseMirror view); ProseMirror's view is read to count as it is typed, and where a
// point gives nothing else: the ⋯ menu's foot (`editor.footer`'s document) and the inspector's section
// (`inspector.sections`' `here`).
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_SURFACES_2 } from '@kuraa-writer/page-kit';
import { EDITOR_FOOTER } from '@kuraa-writer/editor/contract';
import { SECTIONS } from '@kuraa-writer/inspector/contract';
import WordsSection from './WordsSection.vue';
import { viewWords } from './count.js';
import { day, follow, load, yours } from './session.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const WordsPanel = defineAsyncComponent(() => import('./WordsPanel.vue'));

/** The Words panel's id: the feature's own. */
const SURFACE = 'words';

export const wordsClient = definePage('words', (ctx) => {
  const stop = follow(ctx);
  return {
    contributes: [
      // The document's words and target, in the inspector (0210).
      contribute(SECTIONS, {
        id: 'words',
        label: S.section,
        about: 'document',
        order: 60,
        shows: (path) => !!ctx.files.typeOf(path),
        mount(element, here) {
          const app = createApp(WordsSection, { ctx, here });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_SURFACES_2, {
        id: SURFACE,
        label: S.panel,
        place: { region: 'beside' },
        about: 'document',
        opens: {},
        mount(element, surface) {
          const app = createApp(WordsPanel, { ctx, surface });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(EDITOR_FOOTER, {
        line(document) {
          const words = viewWords(document.view(), document.type);
          if (words === null) return null;
          // Asked again, for the next time the menu opens.
          void load(ctx);
          return { text: S.footer(words, yours(ctx, day()).net), testid: 'words-footer', title: S.footerTitle, run: () => ctx.window.open(SURFACE) };
        },
      }),
    ],
    styles: STYLES,
    close: stop,
  };
});

// Its manifest's page module (0333): the feature's page part.
export default wordsClient;
