// Word counts' page part (0094; in the inspector, 0210; 0417 §3): at the foot of the document's ⋯ menu
// (`editor.footer`), below when it was saved, its words and your total today (net, every document), counted as the
// menu opens; clicking it opens the Words panel (`shell.surfaces`, beside the document), for the targets and the days
// before. The document's words and target in the inspector (`inspector.sections`). Today's words come from the
// history: asked as it comes into use, every minute, and as the menu opens.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SURFACES } from '@kuraa-writer/feature-kit/client';
import { EDITOR_FOOTER } from '@kuraa-writer/editor/contract';
import { SECTIONS } from '@kuraa-writer/inspector/contract';
import WordsPanel from './WordsPanel.vue';
import WordsSection from './WordsSection.vue';
import { liveWords } from './count.js';
import { day, follow, load, yours } from './session.js';
import { S } from './strings.js';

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
      contribute(SHELL_SURFACES, {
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
          const view = document.view();
          if (!view) return null;
          // Asked again, for the next time the menu opens.
          void load(ctx);
          return { text: S.footer(liveWords(view.state.doc, document.type), yours(ctx, day()).net), testid: 'words-footer', title: S.footerTitle, run: () => ctx.window.open(SURFACE) };
        },
      }),
    ],
    close: stop,
  };
});

// Its manifest's page module (0333): the feature's page part.
export default wordsClient;
